"""
api/v1/chambai.py — API Chấm bài, Xem lại kết quả & Sửa tay (GV-03 đến GV-08)
Endpoints:
- POST /chambai/tai-len              — Tải ảnh phiếu trả lời lên chấm (chạy OMR OpenCV Engine)
- POST /chambai/tai-len-zip          — Tải tệp .zip chứa nhiều ảnh phiếu lên chấm hàng loạt
- GET  /chambai/phieu                — Danh sách phiếu đã chấm (lọc theo đề thi, lớp, trạng thái)
- GET  /chambai/phieu/{ma_phieu}      — Xem chi tiết kết quả chấm 1 phiếu
- PUT  /chambai/phieu/{ma_phieu}/sua-tay — Giáo viên sửa tay đáp án / gán SBD / gán Mã đề (GV-07)
- POST /chambai/phieu/{ma_phieu}/chot-luu — Chốt lưu kết quả chính thức (DA_LUU)
"""
import io
import os
import re
import time
import uuid
import zipfile
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.api.v1.deps import require_giao_vien, check_monthly_omr_quota
from app.models.nguoidung import NguoiDung
from app.models.dethi import DeThi, DeThi_CauHoi, MaDe, DapAnDung
from app.models.lophoc import Lop, HocSinh
from app.models.chambai import PhieuTraLoi, ChiTietBaiLam, KetQua, TrangThaiPhieuEnum
from app.schemas.chambai import (
    PhieuTraLoiResponse, PhieuTraLoiDetailResponse,
    CapNhatBaiLamRequest, KetQuaResponse,
    BatchZipItemResult, BatchZipResultResponse,
)
from app.services.omr import omr_engine

router = APIRouter(prefix="/chambai", tags=["Chấm bài OMR & Kết quả"])

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}


def _recalculate_score(db: Session, phieu: PhieuTraLoi) -> KetQua:
    """Hàm hỗ trợ tính lại điểm số dựa trên ChiTietBaiLam & DapAnDung."""
    if not phieu.MaMaDe:
        # Nếu chưa có mã đề thì chưa tính điểm chuẩn được
        so_dung = 0
        so_sai = 0
        so_trong = db.query(ChiTietBaiLam).filter(
            ChiTietBaiLam.MaPhieu == phieu.MaPhieu,
            ChiTietBaiLam.DapAnDaChon.is_(None)
        ).count()
        tong_cau = db.query(ChiTietBaiLam).filter(ChiTietBaiLam.MaPhieu == phieu.MaPhieu).count() or 1
    else:
        # Lấy bản đồ đáp án đúng của MaDe này
        dap_an_map = {
            da.MaDeThiCauHoi: da.DapAnDung
            for da in db.query(DapAnDung).filter(DapAnDung.MaMaDe == phieu.MaMaDe).all()
        }
        details = db.query(ChiTietBaiLam).filter(ChiTietBaiLam.MaPhieu == phieu.MaPhieu).all()

        so_dung = 0
        so_sai = 0
        so_trong = 0
        tong_cau = len(details) or 1

        for dt in details:
            correct_ans = dap_an_map.get(dt.MaDeThiCauHoi)
            if not dt.DapAnDaChon:
                so_trong += 1
            elif dt.DapAnDaChon == correct_ans:
                so_dung += 1
            else:
                so_sai += 1

    diem = round((so_dung / tong_cau) * 10.0, 2)

    ket_qua = db.query(KetQua).filter(KetQua.MaPhieu == phieu.MaPhieu).first()
    if not ket_qua:
        ket_qua = KetQua(
            MaPhieu=phieu.MaPhieu,
            SoCauDung=so_dung,
            SoCauSai=so_sai,
            SoCauBoTrong=so_trong,
            Diem=diem,
            DaChinhSuaThuCong=False
        )
        db.add(ket_qua)
    else:
        ket_qua.SoCauDung = so_dung
        ket_qua.SoCauSai = so_sai
        ket_qua.SoCauBoTrong = so_trong
        ket_qua.Diem = diem

    db.commit()
    db.refresh(ket_qua)
    return ket_qua


def _natural_sort_key(text: str):
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", text.lower())]


def _process_and_save_sheet(
    *,
    db: Session,
    user: NguoiDung,
    de_thi: DeThi,
    ma_lop: Optional[int],
    co_sbd: bool,
    filename: str,
    contents: bytes,
) -> tuple[PhieuTraLoi, dict, list[str]]:
    """
    Xử lý 1 ảnh phiếu OMR, lưu file gốc xuống storage/phieu, lưu PhieuTraLoi + ChiTietBaiLam và tính điểm.
    Trả về (phieu, omr_result, warnings). Ném ValueError nếu ảnh lỗi / OpenCV không đọc được.
    """
    if not contents:
        raise ValueError("Tệp ảnh rỗng.")

    safe_name = re.sub(r"[^a-zA-Z0-9._-]+", "_", os.path.basename(filename or "phieu.jpg")) or "phieu.jpg"
    saved_filename = f"{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}_{safe_name}"
    storage_rel = f"storage/phieu/{saved_filename}"
    os.makedirs(os.path.join("storage", "phieu"), exist_ok=True)
    with open(storage_rel, "wb") as img_out:
        img_out.write(contents)

    try:
        omr_result = omr_engine.process_sheet(contents, so_cau_hoi=de_thi.SoCau, doc_sbd=co_sbd)
    except Exception as e:
        phieu_err = PhieuTraLoi(
            MaDeThi=de_thi.MaDeThi,
            MaLop=ma_lop,
            MaNguoiDung=user.MaNguoiDung,
            DuongDanAnhGoc=storage_rel,
            TrangThai=TrangThaiPhieuEnum.XU_LY_LOI,
        )
        db.add(phieu_err)
        db.commit()
        raise ValueError(f"Không thể xử lý ảnh phiếu: {str(e)}") from e

    # Tìm mã đề từ số hiệu mã đề OMR phát hiện được
    recognized_md_str = (omr_result["ma_de"] or "").strip()
    ma_de_obj = (
        db.query(MaDe)
        .filter(MaDe.MaDeThi == de_thi.MaDeThi, MaDe.SoHieuMaDe == recognized_md_str)
        .first()
    )
    if not ma_de_obj and recognized_md_str.isdigit():
        rec_md_num = int(recognized_md_str)
        for cand_md in db.query(MaDe).filter(MaDe.MaDeThi == de_thi.MaDeThi).all():
            cand_code = (cand_md.SoHieuMaDe or "").strip()
            if cand_code.isdigit() and int(cand_code) == rec_md_num:
                ma_de_obj = cand_md
                break

    # Tìm học sinh từ SBD OMR phát hiện được
    recognized_sbd = (omr_result["so_bao_danh"] or "").strip()
    hoc_sinh_obj = None
    if ma_lop and co_sbd and recognized_sbd:
        hoc_sinh_obj = (
            db.query(HocSinh)
            .filter(HocSinh.MaLop == ma_lop, HocSinh.SoBaoDanh == recognized_sbd)
            .first()
        )
        # Nếu không khớp chính xác chuỗi (VD HS tô 000005 còn trong DB lưu 05 hoặc 5)
        if not hoc_sinh_obj and recognized_sbd.isdigit():
            rec_num = int(recognized_sbd)
            for cand in db.query(HocSinh).filter(HocSinh.MaLop == ma_lop).all():
                cand_sbd = (cand.SoBaoDanh or "").strip()
                if cand_sbd.isdigit() and int(cand_sbd) == rec_num:
                    hoc_sinh_obj = cand
                    break

    abnormal_count = sum(1 for v in omr_result["co_bat_thuong"].values() if v)
    warnings: list[str] = []
    if not hoc_sinh_obj:
        if co_sbd:
            warnings.append(f"Chưa khớp SBD (nhận diện: {recognized_sbd or 'trống'})")
        else:
            warnings.append("Chưa gán học sinh (chế độ tự ghi họ tên)")
    if not ma_de_obj:
        warnings.append(f"Chưa khớp mã đề (nhận diện: {recognized_md_str or 'trống'})")
    if abnormal_count > 0:
        warnings.append(f"Có {abnormal_count} câu tô mờ hoặc tô đè nhiều ô")

    has_anomaly = omr_result["has_any_abnormal"] or (not ma_de_obj) or (not hoc_sinh_obj)
    trang_thai_init = TrangThaiPhieuEnum.CAN_XEM_LAI if has_anomaly else TrangThaiPhieuEnum.DA_CHAM_XONG

    phieu = PhieuTraLoi(
        MaDeThi=de_thi.MaDeThi,
        MaHocSinh=hoc_sinh_obj.MaHocSinh if hoc_sinh_obj else None,
        MaMaDe=ma_de_obj.MaMaDe if ma_de_obj else None,
        MaLop=ma_lop,
        MaNguoiDung=user.MaNguoiDung,
        DuongDanAnhGoc=storage_rel,
        TrangThai=trang_thai_init,
    )
    db.add(phieu)
    db.flush()

    cau_hoi_in_exam = (
        db.query(DeThi_CauHoi)
        .filter(DeThi_CauHoi.MaDeThi == de_thi.MaDeThi)
        .order_by(DeThi_CauHoi.SoThuTuGoc)
        .all()
    )
    thu_tu_map = ma_de_obj.ThuTuCauHoi_JSON if (ma_de_obj and ma_de_obj.ThuTuCauHoi_JSON) else {}

    for idx in range(1, de_thi.SoCau + 1):
        dt_ch_id = thu_tu_map.get(str(idx))
        if not dt_ch_id and idx <= len(cau_hoi_in_exam):
            dt_ch_id = cau_hoi_in_exam[idx - 1].MaDeThiCauHoi
        if not dt_ch_id:
            continue

        dt_bl = ChiTietBaiLam(
            MaPhieu=phieu.MaPhieu,
            MaDeThiCauHoi=dt_ch_id,
            DapAnDaChon=omr_result["dap_an_da_chon"].get(idx),
            DoTinCay=omr_result["do_tin_cay"].get(idx, 1.0),
            CoBatThuong=omr_result["co_bat_thuong"].get(idx, False),
        )
        db.add(dt_bl)

    db.commit()
    _recalculate_score(db, phieu)
    db.refresh(phieu)
    return phieu, omr_result, warnings


@router.post("/tai-len", response_model=PhieuTraLoiDetailResponse, status_code=status.HTTP_201_CREATED)
async def cham_phieu_anh(
    ma_de_thi: int = Form(...),
    ma_lop: Optional[int] = Form(None),
    co_sbd: bool = Form(False, description="True nếu phiếu có ô tô SBD; False nếu học sinh chỉ ghi họ tên"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """
    Tải ảnh phiếu trả lời lên hệ thống:
    1. Chạy OMR Engine phát hiện SBD, Mã đề và Đáp án
    2. So khớp cơ sở dữ liệu để tìm Học sinh và Mã đề tương ứng
    3. Tự động chấm điểm và cảnh báo nếu có ô bất thường
    """
    check_monthly_omr_quota(db, user, add_count=1)
    de_thi = db.query(DeThi).filter(DeThi.MaDeThi == ma_de_thi).first()
    if not de_thi:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi.")

    contents = await file.read()
    try:
        phieu, _, _ = _process_and_save_sheet(
            db=db,
            user=user,
            de_thi=de_thi,
            ma_lop=ma_lop,
            co_sbd=co_sbd,
            filename=file.filename or "phieu.jpg",
            contents=contents,
        )
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))

    return phieu


@router.post("/tai-len-zip", response_model=BatchZipResultResponse, status_code=status.HTTP_201_CREATED)
async def cham_phieu_zip(
    ma_de_thi: int = Form(...),
    ma_lop: Optional[int] = Form(None),
    co_sbd: bool = Form(True, description="True nếu phiếu có ô tô SBD; False nếu học sinh chỉ ghi họ tên"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """
    Tải tệp nén (.zip) chứa nhiều ảnh phiếu trả lời của cả lớp lên để giải nén và chấm hàng loạt.
    """
    check_monthly_omr_quota(db, user, add_count=1)
    de_thi = db.query(DeThi).filter(DeThi.MaDeThi == ma_de_thi).first()
    if not de_thi:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi.")

    zip_bytes = await file.read()
    if not zip_bytes:
        raise HTTPException(status_code=400, detail="Tệp ZIP tải lên trống.")

    buf = io.BytesIO(zip_bytes)
    if not zipfile.is_zipfile(buf):
        raise HTTPException(status_code=400, detail="Tệp tải lên không đúng định dạng nén .zip.")

    results: list[BatchZipItemResult] = []
    success_count = 0
    warning_count = 0
    error_count = 0

    with zipfile.ZipFile(buf, "r") as zf:
        valid_entries = []
        for info in zf.infolist():
            if info.is_dir():
                continue
            name = info.filename
            if "__MACOSX/" in name:
                continue
            base = os.path.basename(name)
            if not base or base.startswith(".") or base.startswith("._"):
                continue
            _, ext = os.path.splitext(base)
            if ext.lower() not in IMAGE_EXTENSIONS:
                continue
            valid_entries.append((info, base))

        if not valid_entries:
            raise HTTPException(
                status_code=400,
                detail="Không tìm thấy tệp ảnh hợp lệ (.jpg, .png, .webp...) bên trong tệp .zip.",
            )

        if len(valid_entries) > 200:
            raise HTTPException(
                status_code=400,
                detail="Tệp .zip chứa quá nhiều ảnh (tối đa 200 ảnh mỗi lần).",
            )

        valid_entries.sort(key=lambda item: _natural_sort_key(item[1]))

        for info, base in valid_entries:
            try:
                img_bytes = zf.read(info)
                phieu, _, warnings = _process_and_save_sheet(
                    db=db,
                    user=user,
                    de_thi=de_thi,
                    ma_lop=ma_lop,
                    co_sbd=co_sbd,
                    filename=base,
                    contents=img_bytes,
                )
                phieu_resp = PhieuTraLoiDetailResponse.model_validate(phieu)
                if phieu.TrangThai == TrangThaiPhieuEnum.DA_CHAM_XONG:
                    item_status = "success"
                    success_count += 1
                else:
                    item_status = "warning"
                    warning_count += 1
                results.append(
                    BatchZipItemResult(
                        filename=base,
                        status=item_status,
                        warnings=warnings,
                        phieu=phieu_resp,
                    )
                )
            except Exception as err:
                error_count += 1
                results.append(
                    BatchZipItemResult(
                        filename=base,
                        status="error",
                        error=str(err),
                        warnings=[],
                        phieu=None,
                    )
                )

    return BatchZipResultResponse(
        total=len(results),
        success_count=success_count,
        warning_count=warning_count,
        error_count=error_count,
        results=results,
    )


@router.get("/phieu", response_model=List[PhieuTraLoiResponse])
def get_danh_sach_phieu(
    ma_de_thi: Optional[int] = Query(None),
    ma_lop: Optional[int] = Query(None),
    trang_thai: Optional[TrangThaiPhieuEnum] = Query(None),
    skip: int = Query(0, ge=0, description="Số bản ghi bỏ qua"),
    limit: int = Query(50, ge=1, le=200, description="Số bản ghi tối đa"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Lấy danh sách phiếu trả lời đã chụp/chấm."""
    query = (
        db.query(PhieuTraLoi)
        .options(
            joinedload(PhieuTraLoi.hoc_sinh),
            joinedload(PhieuTraLoi.ma_de),
            joinedload(PhieuTraLoi.lop),
            joinedload(PhieuTraLoi.de_thi),
            joinedload(PhieuTraLoi.ket_qua),
        )
        .filter(PhieuTraLoi.MaNguoiDung == user.MaNguoiDung)
    )
    if ma_de_thi:
        query = query.filter(PhieuTraLoi.MaDeThi == ma_de_thi)
    if ma_lop:
        query = query.filter(PhieuTraLoi.MaLop == ma_lop)
    if trang_thai:
        query = query.filter(PhieuTraLoi.TrangThai == trang_thai)
    return query.order_by(PhieuTraLoi.ThoiGianQuet.desc()).offset(skip).limit(limit).all()


@router.get("/phieu/bao-diem", response_model=List[PhieuTraLoiDetailResponse])
def get_phieu_bao_diem_hang_loat(
    ma_de_thi: Optional[int] = Query(None),
    ma_lop: Optional[int] = Query(None),
    trang_thai: Optional[TrangThaiPhieuEnum] = Query(None),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """Lấy danh sách chi tiết từng câu làm đúng/sai của hàng loạt phiếu để in Phiếu Báo Điểm cá nhân."""
    query = (
        db.query(PhieuTraLoi)
        .options(
            joinedload(PhieuTraLoi.hoc_sinh),
            joinedload(PhieuTraLoi.ma_de).joinedload(MaDe.dap_an_dung),
            joinedload(PhieuTraLoi.lop),
            joinedload(PhieuTraLoi.de_thi),
            joinedload(PhieuTraLoi.ket_qua),
            joinedload(PhieuTraLoi.chi_tiet_bai_lam).joinedload(ChiTietBaiLam.de_thi_cau_hoi),
        )
        .filter(PhieuTraLoi.MaNguoiDung == user.MaNguoiDung)
    )
    if ma_de_thi:
        query = query.filter(PhieuTraLoi.MaDeThi == ma_de_thi)
    if ma_lop:
        query = query.filter(PhieuTraLoi.MaLop == ma_lop)
    if trang_thai:
        query = query.filter(PhieuTraLoi.TrangThai == trang_thai)

    items = query.order_by(PhieuTraLoi.ThoiGianQuet.desc()).limit(limit).all()
    # Sắp xếp ưu tiên theo SBD học sinh tăng dần để giáo viên dễ phát theo danh sách lớp
    items.sort(key=lambda p: (int(p.SoBaoDanh) if (p.SoBaoDanh and p.SoBaoDanh.isdigit()) else 999999, p.SoBaoDanh or "", p.MaPhieu))
    return items


@router.get("/phieu/{ma_phieu}", response_model=PhieuTraLoiDetailResponse)
def get_chi_tiet_phieu(
    ma_phieu: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xem chi tiết phiếu trả lời, đáp án từng câu và điểm số."""
    phieu = (
        db.query(PhieuTraLoi)
        .options(
            joinedload(PhieuTraLoi.hoc_sinh),
            joinedload(PhieuTraLoi.ma_de).joinedload(MaDe.dap_an_dung),
            joinedload(PhieuTraLoi.lop),
            joinedload(PhieuTraLoi.de_thi),
            joinedload(PhieuTraLoi.ket_qua),
            joinedload(PhieuTraLoi.chi_tiet_bai_lam),
        )
        .filter(
            PhieuTraLoi.MaPhieu == ma_phieu,
            PhieuTraLoi.MaNguoiDung == user.MaNguoiDung
        )
        .first()
    )
    if not phieu:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu trả lời.")
    return phieu


@router.put("/phieu/{ma_phieu}/sua-tay", response_model=PhieuTraLoiDetailResponse)
def sua_tay_ket_qua(
    ma_phieu: int,
    payload: CapNhatBaiLamRequest,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """
    Giáo viên điều chỉnh đáp án ô mờ hoặc gán lại Mã đề / Học sinh (GV-07).
    Hệ thống tự động cập nhật lại điểm số ngay lập tức!
    """
    phieu = db.query(PhieuTraLoi).filter(
        PhieuTraLoi.MaPhieu == ma_phieu,
        PhieuTraLoi.MaNguoiDung == user.MaNguoiDung
    ).first()
    if not phieu:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu trả lời.")

    if payload.MaHocSinh:
        phieu.MaHocSinh = payload.MaHocSinh
    if payload.MaMaDe:
        phieu.MaMaDe = payload.MaMaDe

    if payload.dap_an_dieu_chinh:
        for item in payload.dap_an_dieu_chinh:
            dt = db.query(ChiTietBaiLam).filter(
                ChiTietBaiLam.MaPhieu == ma_phieu,
                ChiTietBaiLam.MaDeThiCauHoi == item.MaDeThiCauHoi
            ).first()
            if dt:
                dt.DapAnDaChon = item.DapAnMoi
                dt.CoBatThuong = False  # Đã được GV xác nhận sửa

    phieu.TrangThai = TrangThaiPhieuEnum.DA_CHINH_SUA
    db.commit()

    # Recalculate score
    kq = _recalculate_score(db, phieu)
    kq.DaChinhSuaThuCong = True  # type: ignore[assignment]
    db.commit()
    db.refresh(phieu)
    return phieu


@router.post("/phieu/{ma_phieu}/chot-luu", response_model=PhieuTraLoiResponse)
def chot_luu_ket_qua(
    ma_phieu: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Chốt kết quả chấm bài chính thức (chuyển sang trạng thái DA_LUU)."""
    phieu = db.query(PhieuTraLoi).filter(
        PhieuTraLoi.MaPhieu == ma_phieu,
        PhieuTraLoi.MaNguoiDung == user.MaNguoiDung
    ).first()
    if not phieu:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu trả lời.")

    if not phieu.MaHocSinh or not phieu.MaMaDe:
        raise HTTPException(
            status_code=400,
            detail="Vui lòng gán đầy đủ Mã Học Sinh và Mã Đề Thi trước khi chốt lưu kết quả."
        )

    phieu.TrangThai = TrangThaiPhieuEnum.DA_LUU
    db.commit()
    db.refresh(phieu)
    return phieu


@router.delete("/phieu/{ma_phieu}", status_code=status.HTTP_204_NO_CONTENT)
def delete_phieu(
    ma_phieu: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xóa phiếu trả lời (nếu quét nhầm hoặc trùng lặp)."""
    phieu = db.query(PhieuTraLoi).filter(
        PhieuTraLoi.MaPhieu == ma_phieu,
        PhieuTraLoi.MaNguoiDung == user.MaNguoiDung
    ).first()
    if not phieu:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu trả lời.")
    db.delete(phieu)
    db.commit()
