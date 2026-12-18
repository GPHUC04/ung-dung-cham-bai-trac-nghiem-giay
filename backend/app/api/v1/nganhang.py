"""
api/v1/nganhang.py — API Ngân hàng câu hỏi & Duyệt câu hỏi (GV-13, AD-02)
Endpoints:
- GET  /nganhang/cau-hoi              — Tìm kiếm / lọc câu hỏi
- POST /nganhang/cau-hoi              — Tạo câu hỏi mới (đáp án A/B/C/D, tags, ảnh)
- GET  /nganhang/cau-hoi/{id}         — Chi tiết câu hỏi
- PUT  /nganhang/cau-hoi/{id}         — Cập nhật câu hỏi (kiểm tra bất biến dữ liệu)
- POST /nganhang/cau-hoi/{id}/gui-duyet — Gửi đề xuất đưa vào kho chung
- POST /nganhang/cau-hoi/{id}/duyet   — [Admin] Phê duyệt/Từ chối vào kho chung
- DELETE /nganhang/cau-hoi/{id}       — Xóa câu hỏi
"""
from typing import List, Optional
from datetime import datetime , timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import or_


from app.core.database import get_db
from app.api.v1.deps import get_current_user, require_giao_vien, require_quan_tri, check_question_quota
from app.api.v1.danhmuc import resolve_chu_de, resolve_danh_muc
from app.models.danhmuc import DanhMucChung, LoaiDanhMucEnum
from app.models.nguoidung import NguoiDung, VaiTroEnum, PhanCongDuyetMon, NhatKyHeThong
from app.models.nganhang import (
    CauHoiNganHang, LuaChonCauHoi, TuKhoa, CauHoiNH_TuKhoa,
    TepDinhKemCauHoi, LichSuChinhSuaCauHoi,
    MucDoNhanThucEnum, TrangThaiDuyetEnum, ChuDe
)
from app.schemas.nganhang import (
    CauHoiCreate, CauHoiUpdate, CauHoiResponse, CauHoiDuyetRequest,
    CauHoiImportBatchRequest
)

router = APIRouter(prefix="/nganhang", tags=["Ngân hàng câu hỏi"])


@router.get("/cau-hoi", response_model=List[CauHoiResponse])
def get_danh_sach_cau_hoi(
    ma_mon_hoc: Optional[int] = Query(None, description="Lọc theo môn học"),
    ma_khoi_lop: Optional[int] = Query(None, description="Lọc theo khối lớp"),
    ma_chu_de: Optional[int] = Query(None, description="Lọc theo chủ đề"),
    muc_do: Optional[MucDoNhanThucEnum] = Query(None, description="Nhận biết, Thông hiểu..."),
    trang_thai: Optional[TrangThaiDuyetEnum] = Query(None, description="Trạng thái duyệt"),
    search: Optional[str] = Query(None, description="Tìm kiếm từ khóa trong nội dung câu hỏi"),
    kho_chung_only: bool = Query(False, description="Chỉ lấy các câu hỏi đã được Admin duyệt vào kho chung"),
    skip: int = Query(0, ge=0, description="Số bản ghi bỏ qua (phân trang)"),
    limit: int = Query(50, ge=1, le=200, description="Số bản ghi tối đa trả về"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(get_current_user)
):
    """Lấy danh sách câu hỏi trong ngân hàng với bộ lọc phong phú."""
    query = db.query(CauHoiNganHang)

    if ma_mon_hoc:
        query = query.join(ChuDe, CauHoiNganHang.MaChuDe == ChuDe.MaChuDe).filter(ChuDe.MaDanhMuc == ma_mon_hoc)

    if kho_chung_only:
        query = query.filter(CauHoiNganHang.TrangThaiDuyet == TrangThaiDuyetEnum.DA_DUYET)
    elif user.VaiTro != VaiTroEnum.QUAN_TRI:
        # Quản lý độc lập theo từng cá nhân: giáo viên chỉ xem câu hỏi do chính mình tạo
        query = query.filter(CauHoiNganHang.MaNguoiTao == user.MaNguoiDung)

    if ma_khoi_lop:
        query = query.filter(CauHoiNganHang.MaKhoiLop == ma_khoi_lop)
    if ma_chu_de:
        query = query.filter(CauHoiNganHang.MaChuDe == ma_chu_de)
    if muc_do:
        query = query.filter(CauHoiNganHang.MucDoNhanThuc == muc_do)
    if trang_thai:
        query = query.filter(CauHoiNganHang.TrangThaiDuyet == trang_thai)
    if search:
        query = query.filter(CauHoiNganHang.NoiDung.ilike(f"%{search}%"))

    items = query.offset(skip).limit(limit).all()
    khoi_ids = {q.MaKhoiLop for q in items if q.MaKhoiLop}
    khoi_map = {}
    if khoi_ids:
        khoi_map = {
            k.MaDanhMuc: k.TenDanhMuc
            for k in db.query(DanhMucChung).filter(DanhMucChung.MaDanhMuc.in_(khoi_ids)).all()
        }
    results = []
    for q in items:
        dto = CauHoiResponse.model_validate(q)
        if q.MaKhoiLop:
            dto.ten_khoi_lop = khoi_map.get(q.MaKhoiLop)
        results.append(dto)
    return results


@router.post("/cau-hoi", response_model=CauHoiResponse, status_code=status.HTTP_201_CREATED)
def create_cau_hoi(
    payload: CauHoiCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Tạo câu hỏi mới kèm phương án A/B/C/D và tags."""
    check_question_quota(db, user, add_count=1)
    chu_de = resolve_chu_de(
        db, user,
        ma_chu_de=payload.MaChuDe,
        ma_mon_hoc=payload.MaDanhMuc,
        ten_mon_hoc=payload.TenMonHoc,
        ten_chu_de=payload.TenChuDe,
    )

    # Must have at least 1 correct answer
    has_correct = any(opt.LaDapAnDung for opt in payload.lua_chon)
    if not has_correct:
        raise HTTPException(status_code=400, detail="Câu hỏi phải có ít nhất 1 đáp án đúng.")

    ma_khoi_lop = None
    if payload.MaKhoiLop or (payload.TenKhoiLop and payload.TenKhoiLop.strip()):
        khoi = resolve_danh_muc(
            db, user, LoaiDanhMucEnum.KHOI_LOP,
            ma_dm=payload.MaKhoiLop, ten_dm=payload.TenKhoiLop,
        )
        ma_khoi_lop = khoi.MaDanhMuc

    cau_hoi = CauHoiNganHang(
        NoiDung=payload.NoiDung,
        MaChuDe=chu_de.MaChuDe,
        MaKhoiLop=ma_khoi_lop,
        MucDoNhanThuc=payload.MucDoNhanThuc,
        TrangThaiDuyet=TrangThaiDuyetEnum.DA_DUYET,
        MaNguoiTao=user.MaNguoiDung,
        SoLanSuDung=0
    )
    db.add(cau_hoi)
    db.flush()  # Get generated MaCauHoiNH

    # Add options A/B/C/D
    for opt in payload.lua_chon:
        lua_chon = LuaChonCauHoi(
            MaCauHoiNH=cau_hoi.MaCauHoiNH,
            NoiDungLuaChon=opt.NoiDungLuaChon,
            LaDapAnDung=opt.LaDapAnDung,
            ThuTuHienThi=opt.ThuTuHienThi
        )
        db.add(lua_chon)

    # Process tags (TuKhoa)
    if payload.tu_khoa:
        for tag_name in payload.tu_khoa:
            tag_name_clean = tag_name.strip().lower()
            if not tag_name_clean:
                continue
            tag = db.query(TuKhoa).filter(TuKhoa.TenTuKhoa == tag_name_clean).first()
            if not tag:
                tag = TuKhoa(TenTuKhoa=tag_name_clean)
                db.add(tag)
                db.flush()
            link = CauHoiNH_TuKhoa(MaCauHoiNH=cau_hoi.MaCauHoiNH, MaTuKhoa=tag.MaTuKhoa)
            db.add(link)

    # Process attachments
    if payload.tep_dinh_kem:
        for att in payload.tep_dinh_kem:
            tep = TepDinhKemCauHoi(
                MaCauHoiNH=cau_hoi.MaCauHoiNH,
                DuongDanTep=att.DuongDanTep,
                LoaiTep=att.LoaiTep
            )
            db.add(tep)

    db.commit()
    db.refresh(cau_hoi)
    return cau_hoi


@router.post("/cau-hoi/import-batch", status_code=status.HTTP_201_CREATED)
def import_batch_cau_hoi(
    payload: CauHoiImportBatchRequest,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """Nhập hàng loạt câu hỏi đã bóc tách từ file Word/Excel/TXT vào Ngân hàng cá nhân (GV-13)."""
    check_question_quota(db, user, add_count=len(payload.questions))
    chu_de = resolve_chu_de(
        db, user,
        ma_chu_de=payload.MaChuDe,
        ma_mon_hoc=payload.MaDanhMuc,
        ten_mon_hoc=payload.TenMonHoc,
        ten_chu_de=payload.TenChuDe,
    )

    valid_levels = {e.value for e in MucDoNhanThucEnum}
    created_ids = []

    ma_khoi_lop = None
    if payload.MaKhoiLop or (payload.TenKhoiLop and payload.TenKhoiLop.strip()):
        khoi = resolve_danh_muc(
            db, user, LoaiDanhMucEnum.KHOI_LOP,
            ma_dm=payload.MaKhoiLop, ten_dm=payload.TenKhoiLop,
        )
        ma_khoi_lop = khoi.MaDanhMuc

    for idx, item in enumerate(payload.questions, start=1):
        if item.DapAnDungIndex < 0 or item.DapAnDungIndex >= len(item.lua_chon):
            raise HTTPException(
                status_code=400,
                detail=f"Câu {idx} chưa chọn đáp án đúng hợp lệ.",
            )
        level_val = item.MucDoNhanThuc if item.MucDoNhanThuc in valid_levels else "NHAN_BIET"
        cau_hoi = CauHoiNganHang(
            NoiDung=item.NoiDung.strip(),
            MaChuDe=chu_de.MaChuDe,
            MaKhoiLop=ma_khoi_lop,
            MucDoNhanThuc=MucDoNhanThucEnum(level_val),
            TrangThaiDuyet=TrangThaiDuyetEnum.DA_DUYET,
            MaNguoiTao=user.MaNguoiDung,
            SoLanSuDung=0,
        )
        db.add(cau_hoi)
        db.flush()

        for opt_idx, opt_text in enumerate(item.lua_chon):
            db.add(LuaChonCauHoi(
                MaCauHoiNH=cau_hoi.MaCauHoiNH,
                NoiDungLuaChon=opt_text.strip() or f"Phương án {opt_idx + 1}",
                LaDapAnDung=(opt_idx == item.DapAnDungIndex),
                ThuTuHienThi=opt_idx + 1,
            ))
        created_ids.append(cau_hoi.MaCauHoiNH)

    db.commit()
    return {
        "inserted_count": len(created_ids),
        "created_ids": created_ids,
    }


@router.get("/cau-hoi/{ma_cau_hoi}", response_model=CauHoiResponse)
def get_chi_tiet_cau_hoi(
    ma_cau_hoi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(get_current_user)
):
    """Chi tiết một câu hỏi."""
    q = db.query(CauHoiNganHang).filter(CauHoiNganHang.MaCauHoiNH == ma_cau_hoi).first()
    if not q:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi.")
    if q.MaNguoiTao != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xem câu hỏi này.")
    return q


@router.put("/cau-hoi/{ma_cau_hoi}", response_model=CauHoiResponse)
def update_cau_hoi(
    ma_cau_hoi: int,
    payload: CauHoiUpdate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """
    Cập nhật câu hỏi.
    QUY TẮC BẤT BIẾN:
    Nếu SoLanSuDung > 0, hệ thống tự động ghi nhật ký sửa đổi vào LichSuChinhSuaCauHoi
    trước khi cập nhật để bảo toàn lịch sử chấm bài.
    """
    q = db.query(CauHoiNganHang).filter(CauHoiNganHang.MaCauHoiNH == ma_cau_hoi).first()
    if not q:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi.")

    if q.MaNguoiTao != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền sửa câu hỏi này.")

    # Save audit diff if used in existing exams
    if q.SoLanSuDung > 0:
        diff = {
            "NoiDung_old": q.NoiDung,
            "MucDoNhanThuc_old": q.MucDoNhanThuc.value if q.MucDoNhanThuc else None,
            "NgaySua": datetime.now(timezone.utc).isoformat()
        }
        history = LichSuChinhSuaCauHoi(
            MaCauHoiNH=q.MaCauHoiNH,
            MaNguoiChinhSua=user.MaNguoiDung,
            NoiDungTruoc=diff
        )
        db.add(history)

    if payload.NoiDung:
        q.NoiDung = payload.NoiDung
    if payload.MaChuDe:
        q.MaChuDe = payload.MaChuDe
    if payload.MaKhoiLop or (payload.TenKhoiLop and payload.TenKhoiLop.strip()):
        khoi = resolve_danh_muc(
            db, user, LoaiDanhMucEnum.KHOI_LOP,
            ma_dm=payload.MaKhoiLop, ten_dm=payload.TenKhoiLop,
        )
        q.MaKhoiLop = khoi.MaDanhMuc
    if payload.MucDoNhanThuc:
        q.MucDoNhanThuc = payload.MucDoNhanThuc

    # Cập nhật lựa chọn đáp án (A/B/C/D) nếu được gửi lên
    if payload.lua_chon is not None:
        # Xóa tất cả lựa chọn cũ rồi tạo lại
        db.query(LuaChonCauHoi).filter(LuaChonCauHoi.MaCauHoiNH == ma_cau_hoi).delete()
        # Phải có ít nhất 1 đáp án đúng
        has_correct = any(opt.LaDapAnDung for opt in payload.lua_chon)
        if not has_correct:
            raise HTTPException(status_code=400, detail="Câu hỏi phải có ít nhất 1 đáp án đúng.")
        for opt in payload.lua_chon:
            db.add(LuaChonCauHoi(
                MaCauHoiNH=q.MaCauHoiNH,
                NoiDungLuaChon=opt.NoiDungLuaChon,
                LaDapAnDung=opt.LaDapAnDung,
                ThuTuHienThi=opt.ThuTuHienThi
            ))

    # Cập nhật từ khóa nếu được gửi lên
    if payload.tu_khoa is not None:
        # Xóa liên kết từ khóa cũ
        db.query(CauHoiNH_TuKhoa).filter(CauHoiNH_TuKhoa.MaCauHoiNH == ma_cau_hoi).delete()
        for tag_name in payload.tu_khoa:
            tag_name_clean = tag_name.strip().lower()
            if not tag_name_clean:
                continue
            tag = db.query(TuKhoa).filter(TuKhoa.TenTuKhoa == tag_name_clean).first()
            if not tag:
                tag = TuKhoa(TenTuKhoa=tag_name_clean)
                db.add(tag)
                db.flush()
            db.add(CauHoiNH_TuKhoa(MaCauHoiNH=q.MaCauHoiNH, MaTuKhoa=tag.MaTuKhoa))

    q.NgayCapNhat = datetime.now(timezone.utc)
    db.commit()
    db.refresh(q)
    return q


@router.post("/cau-hoi/{ma_cau_hoi}/gui-duyet", response_model=CauHoiResponse)
def gui_duyet_cau_hoi(
    ma_cau_hoi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Giáo viên đề xuất đưa câu hỏi vào Kho dùng chung (GV-13)."""
    q = db.query(CauHoiNganHang).filter(CauHoiNganHang.MaCauHoiNH == ma_cau_hoi).first()
    if not q:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi.")
    if q.MaNguoiTao != user.MaNguoiDung:
        raise HTTPException(status_code=403, detail="Chỉ tác giả mới có quyền gửi duyệt.")

    q.TrangThaiDuyet = TrangThaiDuyetEnum.CHO_DUYET
    db.commit()
    db.refresh(q)
    return q


@router.post("/cau-hoi/{ma_cau_hoi}/duyet", response_model=CauHoiResponse)
def duyet_cau_hoi(
    ma_cau_hoi: int,
    payload: CauHoiDuyetRequest,
    db: Session = Depends(get_db),
    current_user: NguoiDung = Depends(get_current_user)
):
    """
    Phê duyệt hoặc Từ chối câu hỏi đưa vào Kho chung (AD-02 / Thẩm định chuyên môn).
    Quyền thực hiện:
    - Admin (Toàn quyền hệ thống).
    - HOẶC Giáo viên được phân công thẩm định chuyên môn môn học tương ứng.
    - Không được tự duyệt câu hỏi do chính mình tạo ra.
    """
    q = db.query(CauHoiNganHang).filter(CauHoiNganHang.MaCauHoiNH == ma_cau_hoi).first()
    if not q:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi.")

    if payload.TrangThaiDuyet not in [TrangThaiDuyetEnum.DA_DUYET, TrangThaiDuyetEnum.TU_CHOI]:
        raise HTTPException(status_code=400, detail="Trạng thái phê duyệt không hợp lệ.")

    # 1. Kiểm tra quyền kiểm duyệt
    if current_user.VaiTro != VaiTroEnum.QUAN_TRI:
        # Nếu là giáo viên:
        # a) Không được tự duyệt câu hỏi của chính mình
        if q.MaNguoiTao == current_user.MaNguoiDung:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn không thể tự thẩm định/phê duyệt câu hỏi do chính mình tạo ra."
            )

        # b) Kiểm tra môn học của câu hỏi này
        mon_hoc_id = q.chu_de.MaDanhMuc if q.chu_de else None
        if not mon_hoc_id:
            raise HTTPException(status_code=400, detail="Câu hỏi chưa thuộc chủ đề môn học hợp lệ.")

        # c) Kiểm tra xem giáo viên có được phân công duyệt môn này không
        phan_cong = db.query(PhanCongDuyetMon).filter(
            PhanCongDuyetMon.MaNguoiDung == current_user.MaNguoiDung,
            PhanCongDuyetMon.MaDanhMuc == mon_hoc_id
        ).first()

        if not phan_cong:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn không có quyền thẩm định chuyên môn cho môn học của câu hỏi này."
            )

    # 2. Cập nhật trạng thái duyệt
    q.TrangThaiDuyet = payload.TrangThaiDuyet
    q.NgayCapNhat = datetime.now(timezone.utc)

    # 3. Ghi vết kiểm duyệt (Audit Log)
    hanh_dong = "DUYET_CAU_HOI" if payload.TrangThaiDuyet == TrangThaiDuyetEnum.DA_DUYET else "TU_CHOI_CAU_HOI"
    chi_tiet_log = f"CauHoi#{q.MaCauHoiNH}"
    if payload.LyDoTuChoi:
        chi_tiet_log += f" | Lý do: {payload.LyDoTuChoi}"

    log = NhatKyHeThong(
        MaNguoiDung=current_user.MaNguoiDung,
        HanhDong=hanh_dong,
        DoiTuongTacDong=chi_tiet_log,
    )
    db.add(log)
    db.commit()
    db.refresh(q)
    return q


@router.delete("/cau-hoi/{ma_cau_hoi}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cau_hoi(
    ma_cau_hoi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xóa câu hỏi khỏi ngân hàng (nếu chưa được sử dụng)."""
    q = db.query(CauHoiNganHang).filter(CauHoiNganHang.MaCauHoiNH == ma_cau_hoi).first()
    if not q:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi.")

    if q.MaNguoiTao != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa câu hỏi này.")

    if q.SoLanSuDung > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Không thể xóa câu hỏi đã được đưa vào {q.SoLanSuDung} đề thi."
        )

    db.delete(q)
    db.commit()
