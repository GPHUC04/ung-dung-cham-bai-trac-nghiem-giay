"""
api/v1/dethi.py — API Quản lý Đề thi & Sinh mã đề hoán vị (GV-10, GV-11)
Endpoints:
- GET  /dethi/                       — Danh sách đề thi do GV tạo
- POST /dethi/                       — Tạo đề thi mới từ Ngân hàng câu hỏi
- GET  /dethi/{ma_de_thi}            — Chi tiết đề thi & danh sách mã đề
- GET  /dethi/{ma_de_thi}/cau-hoi    — Danh sách câu hỏi gốc của đề thi
- POST /dethi/{ma_de_thi}/sinh-ma-de — Sinh N mã đề hoán vị
- DELETE /dethi/{ma_de_thi}/ma-de/{ma_ma_de} — Xóa một mã đề đã sinh
- GET  /dethi/{ma_de_thi}/ma-tran-dap-an — Xem ma trận đáp án đúng của tất cả mã đề
- GET  /dethi/{ma_de_thi}/export-matrix-excel — Xuất file Excel ma trận đáp án
- DELETE /dethi/{ma_de_thi}          — Xóa đề thi
"""
import io
import re
from typing import List, Dict, Any, cast
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.core.database import get_db
from app.api.v1.deps import require_giao_vien, check_question_quota
from app.api.v1.danhmuc import resolve_danh_muc, resolve_chu_de
from app.models.nguoidung import NguoiDung, VaiTroEnum
from app.models.danhmuc import DanhMucChung, LoaiDanhMucEnum
from app.models.dethi import DeThi, DeThi_CauHoi, MaDe, DapAnDung
from app.models.chambai import PhieuTraLoi
from app.models.nganhang import (
    CauHoiNganHang, LuaChonCauHoi, ChuDe,
    MucDoNhanThucEnum, TrangThaiDuyetEnum
)
from app.schemas.dethi import (
    DeThiCreate, DeThiResponse, DeThiDetailResponse,
    SinhMaDeRequest, MaDeResponse, DeThiCauHoiDetailResponse,
    DeThiImportInlineRequest
)
from app.services.dethi import tao_danh_sach_ma_de
from app.services.word_parser import parse_docx_exam, build_sample_exam_docx
from app.services.exam_exporter import (
    build_ma_de_paper_data,
    build_exam_paper_docx,
    build_all_ma_de_zip,
)

router = APIRouter(prefix="/dethi", tags=["Quản lý Đề thi & Mã đề"])


def _check_de_thi_owner(db: Session, ma_de_thi: int, user: NguoiDung) -> DeThi:
    dt = db.query(DeThi).filter(DeThi.MaDeThi == ma_de_thi).first()
    if not dt:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề thi.")
    if user.VaiTro != VaiTroEnum.QUAN_TRI and dt.MaNguoiDung != user.MaNguoiDung:
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập đề thi này.")
    return dt


def _build_de_thi_response(db: Session, dt: DeThi, so_ma_de: int | None = None) -> DeThiResponse:
    if so_ma_de is None:
        so_ma_de = db.query(MaDe).filter(MaDe.MaDeThi == dt.MaDeThi).count()
    mon = db.query(DanhMucChung.TenDanhMuc).filter(DanhMucChung.MaDanhMuc == dt.MaDanhMuc).first()
    gv = db.query(NguoiDung.HoTen).filter(NguoiDung.MaNguoiDung == dt.MaNguoiDung).first()
    return DeThiResponse.model_validate(dt).model_copy(update={
        "so_luong_ma_de": so_ma_de,
        "TenMonHoc": mon[0] if mon else None,
        "TenGiaoVien": gv[0] if gv else None,
    })


@router.get("/", response_model=List[DeThiResponse])
def get_danh_sach_de_thi(
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Lấy danh sách đề thi (Admin xem toàn trường, Giáo viên xem đề thi của mình)."""
    query = db.query(DeThi)
    if user.VaiTro != VaiTroEnum.QUAN_TRI:
        query = query.filter(DeThi.MaNguoiDung == user.MaNguoiDung)
    de_this = query.order_by(DeThi.MaDeThi.desc()).all()
    return [_build_de_thi_response(db, dt) for dt in de_this]


@router.post("/", response_model=DeThiResponse, status_code=status.HTTP_201_CREATED)
def create_de_thi(
    payload: DeThiCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Tạo đề thi gốc chọn câu hỏi từ Ngân hàng câu hỏi."""
    ten_clean = payload.TenDeThi.strip()
    dup = (
        db.query(DeThi)
        .filter(
            DeThi.MaNguoiDung == user.MaNguoiDung,
            func.lower(DeThi.TenDeThi) == ten_clean.lower(),
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=400,
            detail=f"Bạn đã có đề thi tên '{ten_clean}'. Vui lòng đổi tên khác để tránh nhầm lẫn.",
        )

    # Check all questions exist
    mon = resolve_danh_muc(
        db, user, LoaiDanhMucEnum.MON_HOC,
        ma_dm=payload.MaDanhMuc, ten_dm=payload.TenMonHoc,
    )
    ch_ids = [ch.MaCauHoiNH for ch in payload.danh_sach_cau_hoi]
    existing_count = db.query(CauHoiNganHang).filter(CauHoiNganHang.MaCauHoiNH.in_(ch_ids)).count()
    if existing_count != len(ch_ids):
        raise HTTPException(status_code=400, detail="Một hoặc nhiều mã câu hỏi không tồn tại trong ngân hàng.")

    de_thi = DeThi(
        TenDeThi=ten_clean,
        MaDanhMuc=mon.MaDanhMuc,
        SoCau=len(payload.danh_sach_cau_hoi),
        SoLuaChon=payload.SoLuaChon,
        MaNguoiDung=user.MaNguoiDung
    )
    db.add(de_thi)
    db.flush()

    for item in payload.danh_sach_cau_hoi:
        dt_ch = DeThi_CauHoi(
            MaDeThi=de_thi.MaDeThi,
            MaCauHoiNH=item.MaCauHoiNH,
            SoThuTuGoc=item.SoThuTuGoc
        )
        db.add(dt_ch)

    db.commit()
    db.refresh(de_thi)

    return _build_de_thi_response(db, de_thi, so_ma_de=0)


@router.get("/template-import-excel")
def download_template_exam_excel(
    user: NguoiDung = Depends(require_giao_vien),
):
    """Tải tệp Excel mẫu để nhập nhanh đề thi kèm đáp án đúng (GV-10)."""
    wb = openpyxl.Workbook()
    ws = cast(Worksheet, wb.active)
    ws.title = "DeThiMau"
    ws.append(["STT", "NoiDung", "A", "B", "C", "D", "DapAnDung", "MucDo"])
    ws.append([1, "Thủ đô của Việt Nam là gì?", "Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Huế", "A", "NHAN_BIET"])
    ws.append([2, "Kết quả của phép tính 2 + 2 * 3 là:", "12", "8", "10", "6", "B", "THONG_HIEU"])

    ws.column_dimensions["A"].width = 8
    ws.column_dimensions["B"].width = 42
    ws.column_dimensions["C"].width = 18
    ws.column_dimensions["D"].width = 18
    ws.column_dimensions["E"].width = 18
    ws.column_dimensions["F"].width = 18
    ws.column_dimensions["G"].width = 14
    ws.column_dimensions["H"].width = 16

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)

    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="Mau_Nhap_De_Thi.xlsx"'},
    )


@router.get("/template-import-word")
def download_template_exam_word(
    user: NguoiDung = Depends(require_giao_vien),
):
    """Tải tệp Word (.docx) mẫu minh họa cách tô đỏ/highlight/gạch chân/in đậm đáp án đúng."""
    doc_bytes = build_sample_exam_docx()
    return StreamingResponse(
        io.BytesIO(doc_bytes),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": 'attachment; filename="Mau_Nhap_De_Thi.docx"'},
    )


@router.post("/parse-file")
async def parse_exam_file(
    file: UploadFile = File(...),
    user: NguoiDung = Depends(require_giao_vien),
):
    """
    Đọc và bóc tách tệp đề thi (.docx, .xlsx hoặc .txt) thành danh sách câu hỏi + đáp án để giáo viên kiểm tra trước khi lưu.
    """
    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Tệp tải lên rỗng.")

    parsed_questions: List[Dict[str, Any]] = []
    letter_to_idx = {"A": 0, "B": 1, "C": 2, "D": 3}
    valid_levels = {e.value for e in MucDoNhanThucEnum}

    if filename.endswith(".doc"):
        raise HTTPException(
            status_code=400,
            detail="Định dạng .doc cũ chưa hỗ trợ đọc trực tiếp định dạng. Vui lòng mở bằng Word, chọn Save As -> .docx rồi tải lên lại.",
        )
    elif filename.endswith(".docx"):
        try:
            parsed_questions = parse_docx_exam(raw_bytes)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Không thể đọc tệp Word (.docx): {str(exc)}")
    elif filename.endswith(".xlsx") or filename.endswith(".xlsm"):
        try:
            wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
            ws = cast(Worksheet, wb.active)
            rows = []
            for r in ws.iter_rows(values_only=True):
                cleaned = [str(c).strip() if c is not None else "" for c in r]
                if any(cleaned):
                    rows.append(cleaned)
        except Exception:
            raise HTTPException(status_code=400, detail="Không thể đọc tệp Excel. Vui lòng kiểm tra định dạng .xlsx.")

        if not rows:
            raise HTTPException(status_code=400, detail="Tệp Excel không có dữ liệu.")

        # Bỏ qua dòng tiêu đề nếu chứa NoiDung / A / B
        start_idx = 1 if ("noidung" in rows[0][1].lower().replace(" ", "") or "nội dung" in rows[0][1].lower()) else 0
        for r in rows[start_idx:]:
            if len(r) < 6 or not r[1]:
                continue
            ans_letter = (r[6] if len(r) > 6 else "").strip().upper()
            ans_idx = letter_to_idx.get(ans_letter, -1)
            level = (r[7] if len(r) > 7 else "NHAN_BIET").strip().upper()
            if level not in valid_levels:
                level = "NHAN_BIET"
            parsed_questions.append({
                "NoiDung": r[1],
                "lua_chon": [r[2], r[3], r[4], r[5]],
                "DapAnDungIndex": ans_idx,
                "MucDoNhanThuc": level,
            })
    elif filename.endswith(".txt"):
        try:
            text = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw_bytes.decode("latin-1")

        blocks = re.split(r"(?im)^(?:câu|bai|bài)\s*\d+\s*[:.)]\s*", text.strip())
        for blk in blocks:
            blk = blk.strip()
            if not blk:
                continue
            lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
            q_lines = []
            opts = ["", "", "", ""]
            ans_idx = -1
            for ln in lines:
                m_opt = re.match(r"^([A-Da-d])\s*[.):]\s*(.+)$", ln)
                m_ans = re.match(r"^(?:đáp án|dap an|answer)\s*[:.]?\s*([A-Da-d])", ln, re.IGNORECASE)
                if m_ans:
                    ans_idx = letter_to_idx.get(m_ans.group(1).upper(), -1)
                elif m_opt:
                    idx = letter_to_idx[m_opt.group(1).upper()]
                    opts[idx] = m_opt.group(2).strip()
                else:
                    q_lines.append(ln)
            if q_lines and any(opts):
                parsed_questions.append({
                    "NoiDung": " ".join(q_lines),
                    "lua_chon": opts,
                    "DapAnDungIndex": ans_idx,
                    "MucDoNhanThuc": "NHAN_BIET",
                })
    elif filename.endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Hệ thống chưa hỗ trợ đọc trực tiếp file PDF. Mẹo: mở file PDF bằng Microsoft Word (File → Open) để chuyển sang .docx rồi tải lên lại để giữ nguyên màu chữ/in đậm/highlight.",
        )
    else:
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ tệp định dạng .docx, .xlsx hoặc .txt.")

    if not parsed_questions:
        raise HTTPException(status_code=400, detail="Không bóc tách được câu hỏi hợp lệ nào từ tệp.")

    auto_detected = sum(1 for q in parsed_questions if q.get("DapAnDungIndex", -1) >= 0)
    needs_review = len(parsed_questions) - auto_detected
    return {
        "questions": parsed_questions,
        "count": len(parsed_questions),
        "auto_detected": auto_detected,
        "needs_review": needs_review,
    }


@router.post("/import-inline", response_model=DeThiResponse, status_code=status.HTTP_201_CREATED)
def import_de_thi_inline(
    payload: DeThiImportInlineRequest,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """
    Tạo đề thi trực tiếp từ danh sách câu hỏi và đáp án mới nhập/upload (GV-10).
    Đồng thời lưu các câu hỏi mới vào Ngân hàng cá nhân của giáo viên.
    """
    ten_clean = payload.TenDeThi.strip()
    dup = (
        db.query(DeThi)
        .filter(
            DeThi.MaNguoiDung == user.MaNguoiDung,
            func.lower(DeThi.TenDeThi) == ten_clean.lower(),
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=400,
            detail=f"Bạn đã có đề thi tên '{ten_clean}'. Vui lòng đổi tên khác.",
        )

    check_question_quota(db, user, add_count=len(payload.danh_sach_cau_hoi_moi))
    mon = resolve_danh_muc(
        db, user, LoaiDanhMucEnum.MON_HOC,
        ma_dm=payload.MaDanhMuc, ten_dm=payload.TenMonHoc,
    )
    cd = resolve_chu_de(
        db, user,
        ma_chu_de=payload.MaChuDe,
        ma_mon_hoc=mon.MaDanhMuc,
        ten_chu_de=payload.TenChuDe,
    )
    chu_de_id = cd.MaChuDe

    valid_levels = {e.value for e in MucDoNhanThucEnum}
    de_thi = DeThi(
        TenDeThi=ten_clean,
        MaDanhMuc=mon.MaDanhMuc,
        SoCau=len(payload.danh_sach_cau_hoi_moi),
        SoLuaChon=payload.SoLuaChon,
        MaNguoiDung=user.MaNguoiDung,
    )
    db.add(de_thi)
    db.flush()

    for idx, q_item in enumerate(payload.danh_sach_cau_hoi_moi, start=1):
        if q_item.DapAnDungIndex < 0 or q_item.DapAnDungIndex >= len(q_item.lua_chon):
            raise HTTPException(
                status_code=400,
                detail=f"Câu {idx} chưa chọn đáp án đúng hợp lệ.",
            )
        level_val = q_item.MucDoNhanThuc if q_item.MucDoNhanThuc in valid_levels else "NHAN_BIET"
        cau_hoi = CauHoiNganHang(
            NoiDung=q_item.NoiDung.strip(),
            MaChuDe=chu_de_id,
            MucDoNhanThuc=MucDoNhanThucEnum(level_val),
            TrangThaiDuyet=TrangThaiDuyetEnum.DA_DUYET,
            MaNguoiTao=user.MaNguoiDung,
            SoLanSuDung=0,
        )
        db.add(cau_hoi)
        db.flush()

        for opt_idx, opt_text in enumerate(q_item.lua_chon):
            db.add(LuaChonCauHoi(
                MaCauHoiNH=cau_hoi.MaCauHoiNH,
                NoiDungLuaChon=opt_text.strip() or f"Phương án {opt_idx + 1}",
                LaDapAnDung=(opt_idx == q_item.DapAnDungIndex),
                ThuTuHienThi=opt_idx + 1,
            ))

        db.add(DeThi_CauHoi(
            MaDeThi=de_thi.MaDeThi,
            MaCauHoiNH=cau_hoi.MaCauHoiNH,
            SoThuTuGoc=idx,
        ))

    db.commit()
    db.refresh(de_thi)
    return _build_de_thi_response(db, de_thi, so_ma_de=0)


@router.get("/{ma_de_thi}", response_model=DeThiDetailResponse)
def get_chi_tiet_de_thi(
    ma_de_thi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Chi tiết đề thi kèm danh sách mã đề."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    mon = db.query(DanhMucChung.TenDanhMuc).filter(DanhMucChung.MaDanhMuc == dt.MaDanhMuc).first()
    gv = db.query(NguoiDung.HoTen).filter(NguoiDung.MaNguoiDung == dt.MaNguoiDung).first()
    detail = DeThiDetailResponse.model_validate(dt)
    return detail.model_copy(update={
        "so_luong_ma_de": len(dt.ma_de_list),
        "TenMonHoc": mon[0] if mon else None,
        "TenGiaoVien": gv[0] if gv else None,
    })


@router.get("/{ma_de_thi}/cau-hoi", response_model=List[DeThiCauHoiDetailResponse])
def get_cau_hoi_de_thi(
    ma_de_thi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Lấy danh sách câu hỏi gốc và đáp án của đề thi."""
    _check_de_thi_owner(db, ma_de_thi, user)
    items = (
        db.query(DeThi_CauHoi)
        .filter(DeThi_CauHoi.MaDeThi == ma_de_thi)
        .order_by(DeThi_CauHoi.SoThuTuGoc.asc())
        .all()
    )
    return items


@router.post("/{ma_de_thi}/sinh-ma-de", response_model=List[MaDeResponse])
def sinh_ma_de(
    ma_de_thi: int,
    payload: SinhMaDeRequest,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Sinh ra N mã đề hoán vị ngẫu nhiên (GV-11)."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    ma_de_list = tao_danh_sach_ma_de(db, dt, payload)
    return ma_de_list


@router.delete("/{ma_de_thi}/ma-de/{ma_ma_de}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ma_de(
    ma_de_thi: int,
    ma_ma_de: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xóa một mã đề đã sinh (chỉ xóa khi chưa có bài chấm)."""
    _check_de_thi_owner(db, ma_de_thi, user)
    md = db.query(MaDe).filter(MaDe.MaMaDe == ma_ma_de, MaDe.MaDeThi == ma_de_thi).first()
    if not md:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đề.")
    has_phieu = db.query(PhieuTraLoi).filter(PhieuTraLoi.MaMaDe == ma_ma_de).first()
    if has_phieu:
        raise HTTPException(status_code=400, detail="Mã đề này đã có bài thi được chấm, không thể xóa.")
    db.delete(md)
    db.commit()


def _build_matrix_payload(db: Session, dt: DeThi) -> Dict[str, Any]:
    ma_des = db.query(MaDe).filter(MaDe.MaDeThi == dt.MaDeThi).order_by(MaDe.SoHieuMaDe.asc()).all()
    ma_de_names = [m.SoHieuMaDe for m in ma_des]
    matrix_data = []

    for c_idx in range(1, dt.SoCau + 1):
        row: Dict[str, Any] = {"Cau": c_idx}
        str_idx = str(c_idx)
        for md in ma_des:
            dt_ch_id = md.ThuTuCauHoi_JSON.get(str_idx)
            if dt_ch_id:
                da = db.query(DapAnDung).filter(
                    DapAnDung.MaMaDe == md.MaMaDe,
                    DapAnDung.MaDeThiCauHoi == dt_ch_id
                ).first()
                row[md.SoHieuMaDe] = da.DapAnDung if da else "-"
            else:
                row[md.SoHieuMaDe] = "-"
        matrix_data.append(row)

    return {
        "MaDeThi": dt.MaDeThi,
        "TenDeThi": dt.TenDeThi,
        "MaDeList": ma_de_names,
        "Matrix": matrix_data
    }


@router.get("/{ma_de_thi}/ma-tran-dap-an")
def get_ma_tran_dap_an(
    ma_de_thi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
) -> Dict[str, Any]:
    """
    Trả về ma trận đáp án chuẩn để giáo viên xem/in ấn đối soát.
    """
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    return _build_matrix_payload(db, dt)


@router.get("/{ma_de_thi}/export-matrix-excel")
def export_matrix_excel(
    ma_de_thi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xuất file Excel ma trận đáp án chuẩn của tất cả mã đề."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    data = _build_matrix_payload(db, dt)

    wb = openpyxl.Workbook()
    ws = cast(Worksheet, wb.active)
    ws.title = "MaTranDapAn"

    headers = ["Câu"] + data["MaDeList"]
    ws.append([f"MA TRẬN ĐÁP ÁN: {dt.TenDeThi}"])
    ws.append(headers)

    header_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=2, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")

    for row_data in data["Matrix"]:
        ws.append([row_data["Cau"]] + [row_data.get(code, "-") for code in data["MaDeList"]])

    for row_idx in range(3, len(data["Matrix"]) + 3):
        for col_idx in range(1, len(headers) + 1):
            ws.cell(row=row_idx, column=col_idx).alignment = Alignment(horizontal="center")

    ws.column_dimensions["A"].width = 10
    for idx in range(2, len(headers) + 1):
        col_letter = get_column_letter(idx)
        ws.column_dimensions[col_letter].width = 12

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)

    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="MaTranDapAn_De{ma_de_thi}.xlsx"'},
    )


@router.get("/{ma_de_thi}/ma-de/{ma_ma_de}/paper-preview")
def preview_ma_de_paper(
    ma_de_thi: int,
    ma_ma_de: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
) -> Dict[str, Any]:
    """Trả về toàn bộ nội dung câu hỏi & phương án đã hoán vị của 1 Mã đề để xem trước / in PDF."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    md = db.query(MaDe).filter(MaDe.MaMaDe == ma_ma_de, MaDe.MaDeThi == ma_de_thi).first()
    if not md:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đề.")
    return build_ma_de_paper_data(db, dt, md)


@router.get("/{ma_de_thi}/ma-de/{ma_ma_de}/export-docx")
def export_ma_de_docx(
    ma_de_thi: int,
    ma_ma_de: int,
    with_answers: bool = Query(False, description="Đánh dấu đáp án đúng (dành cho giáo viên)"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """Xuất 1 Mã đề đã trộn ra file Word (.docx) chuẩn in ấn A4."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    md = db.query(MaDe).filter(MaDe.MaMaDe == ma_ma_de, MaDe.MaDeThi == ma_de_thi).first()
    if not md:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đề.")
    paper_data = build_ma_de_paper_data(db, dt, md)
    docx_bytes = build_exam_paper_docx(paper_data, include_answer_key=with_answers)
    suffix = "_DapAn" if with_answers else ""
    return StreamingResponse(
        io.BytesIO(docx_bytes),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={
            "Content-Disposition": f'attachment; filename="De_{ma_de_thi}_MaDe_{md.SoHieuMaDe}{suffix}.docx"'
        },
    )


@router.get("/{ma_de_thi}/export-all-docx")
def export_all_ma_de_zip(
    ma_de_thi: int,
    with_answers: bool = Query(False, description="Đánh dấu đáp án đúng"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """Đóng gói toàn bộ các mã đề của đề thi thành 1 file .zip chứa các file Word (.docx)."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    ma_des = db.query(MaDe).filter(MaDe.MaDeThi == ma_de_thi).order_by(MaDe.SoHieuMaDe.asc()).all()
    if not ma_des:
        raise HTTPException(status_code=400, detail="Đề thi chưa có mã đề nào được sinh.")
    zip_bytes = build_all_ma_de_zip(db, dt, ma_des, include_answer_key=with_answers)
    return StreamingResponse(
        io.BytesIO(zip_bytes),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="BoDeThi_{ma_de_thi}_TatCaMaDe.zip"'},
    )


@router.delete("/{ma_de_thi}", status_code=status.HTTP_204_NO_CONTENT)
def delete_de_thi(
    ma_de_thi: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xóa đề thi và tất cả các mã đề sinh ra."""
    dt = _check_de_thi_owner(db, ma_de_thi, user)
    has_phieu = db.query(PhieuTraLoi).filter(PhieuTraLoi.MaDeThi == ma_de_thi).first()
    if has_phieu:
        raise HTTPException(
            status_code=400,
            detail="Đề thi này đã có bài làm được chấm điểm, không thể xóa."
        )
    db.delete(dt)
    db.commit()
