"""
api/v1/lophoc.py — API Quản lý Lớp học & Danh sách học sinh (GV-12)
Endpoints:
- GET  /lophoc/                    — Danh sách lớp do GV quản lý
- POST /lophoc/                    — Tạo lớp học mới
- GET  /lophoc/{ma_lop}            — Xem chi tiết lớp + danh sách học sinh
- PUT  /lophoc/{ma_lop}            — Cập nhật tên lớp / khối lớp
- DELETE /lophoc/{ma_lop}          — Xóa lớp học
- POST /lophoc/{ma_lop}/hocsinh    — Thêm 1 học sinh
- POST /lophoc/{ma_lop}/hocsinh/bulk — Import danh sách học sinh hàng loạt
- PUT  /lophoc/{ma_lop}/hocsinh/{ma_hs} — Sửa họ tên / SBD học sinh
- DELETE /lophoc/{ma_lop}/hocsinh/{ma_hs} — Xóa học sinh khỏi lớp
"""
import io
import csv
from typing import List, Optional, cast
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
import openpyxl
from openpyxl.worksheet.worksheet import Worksheet

from app.core.database import get_db
from app.api.v1.deps import require_giao_vien, check_class_quota
from app.api.v1.danhmuc import resolve_danh_muc
from app.models.nguoidung import NguoiDung, VaiTroEnum, TrangThaiTaiKhoanEnum
from app.models.lophoc import Lop, HocSinh
from app.models.danhmuc import DanhMucChung, LoaiDanhMucEnum
from app.schemas.lophoc import (
    LopCreate, LopUpdate, LopResponse, LopDetailResponse,
    HocSinhCreate, HocSinhUpdate, HocSinhResponse, HocSinhBulkCreate,
    ImportExcelResult,
)

router = APIRouter(prefix="/lophoc", tags=["Quản lý Lớp học & Học sinh"])


def _check_lop_owner(db: Session, ma_lop: int, user: NguoiDung) -> Lop:
    lop = db.query(Lop).filter(Lop.MaLop == ma_lop).first()
    if not lop:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học.")
    if user.VaiTro != VaiTroEnum.QUAN_TRI and lop.MaNguoiDung != user.MaNguoiDung:
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập lớp học này.")
    return lop


def _get_teacher_name(db: Session, ma_nguoi_dung: int) -> Optional[str]:
    gv = db.query(NguoiDung.HoTen).filter(NguoiDung.MaNguoiDung == ma_nguoi_dung).first()
    return gv[0] if gv else None


@router.get("/hocsinh/template-excel")
def download_template_excel(
    user: NguoiDung = Depends(require_giao_vien),
):
    """Tải tệp Excel mẫu để nhập danh sách học sinh hàng loạt."""
    wb = openpyxl.Workbook()
    ws = cast(Worksheet, wb.active)
    ws.title = "DanhSachHocSinh"
    ws.append(["STT", "SoBaoDanh", "HoTen"])
    ws.append([1, "100001", "Nguyễn Văn An"])
    ws.append([2, "100002", "Trần Thị Bình"])
    ws.append([3, "100003", "Lê Hoàng Cường"])

    ws.column_dimensions["A"].width = 8
    ws.column_dimensions["B"].width = 18
    ws.column_dimensions["C"].width = 32

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)

    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="Mau_Danh_Sach_Hoc_Sinh.xlsx"'},
    )


@router.get("/", response_model=List[LopResponse])
def get_danh_sach_lop(
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Lấy danh sách các lớp (Admin xem toàn trường, Giáo viên xem lớp của mình), kèm số học sinh."""
    query = (
        db.query(
            Lop,
            func.count(HocSinh.MaHocSinh).label("SoLuongHocSinh"),
            NguoiDung.HoTen.label("TenGiaoVien"),
        )
        .outerjoin(HocSinh, Lop.MaLop == HocSinh.MaLop)
        .outerjoin(NguoiDung, Lop.MaNguoiDung == NguoiDung.MaNguoiDung)
    )
    if user.VaiTro != VaiTroEnum.QUAN_TRI:
        query = query.filter(Lop.MaNguoiDung == user.MaNguoiDung)
    results = query.group_by(Lop.MaLop, NguoiDung.HoTen).order_by(Lop.TenLop).all()
    res = []
    for lop, count, ten_gv in results:
        res.append(LopResponse(
            MaLop=lop.MaLop,
            TenLop=lop.TenLop,
            MaDanhMuc=lop.MaDanhMuc,
            MaNguoiDung=lop.MaNguoiDung,
            SoLuongHocSinh=count,
            TenGiaoVien=ten_gv,
        ))
    return res


@router.post("/", response_model=LopResponse, status_code=status.HTTP_201_CREATED)
def create_lop(
    payload: LopCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Tạo lớp học mới."""
    check_class_quota(db, user)
    khoi = resolve_danh_muc(
        db, user, LoaiDanhMucEnum.KHOI_LOP,
        ma_dm=payload.MaDanhMuc, ten_dm=payload.TenKhoiLop,
    )

    owner_id = user.MaNguoiDung
    if payload.MaNguoiDung and user.VaiTro == VaiTroEnum.QUAN_TRI:
        gv = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == payload.MaNguoiDung).first()
        if not gv:
            raise HTTPException(status_code=400, detail="Giáo viên phụ trách không tồn tại.")
        owner_id = gv.MaNguoiDung

    lop = Lop(
        TenLop=payload.TenLop.strip(),
        MaDanhMuc=khoi.MaDanhMuc,
        MaNguoiDung=owner_id,
    )
    db.add(lop)
    db.commit()
    db.refresh(lop)

    return LopResponse(
        MaLop=lop.MaLop,
        TenLop=lop.TenLop,
        MaDanhMuc=lop.MaDanhMuc,
        MaNguoiDung=lop.MaNguoiDung,
        SoLuongHocSinh=0,
        TenGiaoVien=_get_teacher_name(db, lop.MaNguoiDung),
    )


@router.get("/{ma_lop}", response_model=LopDetailResponse)
def get_chi_tiet_lop(
    ma_lop: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xem thông tin chi tiết lớp học và toàn bộ danh sách học sinh."""
    lop = _check_lop_owner(db, ma_lop, user)
    hoc_sinh_list = (
        db.query(HocSinh)
        .filter(HocSinh.MaLop == ma_lop)
        .order_by(HocSinh.SoBaoDanh.asc(), HocSinh.HoTen.asc())
        .all()
    )
    return LopDetailResponse(
        MaLop=lop.MaLop,
        TenLop=lop.TenLop,
        MaDanhMuc=lop.MaDanhMuc,
        MaNguoiDung=lop.MaNguoiDung,
        SoLuongHocSinh=len(hoc_sinh_list),
        TenGiaoVien=_get_teacher_name(db, lop.MaNguoiDung),
        hoc_sinh=[HocSinhResponse.model_validate(hs) for hs in hoc_sinh_list],
    )


@router.put("/{ma_lop}", response_model=LopResponse)
def update_lop(
    ma_lop: int,
    payload: LopUpdate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Cập nhật tên lớp, khối lớp hoặc giáo viên phụ trách."""
    lop = _check_lop_owner(db, ma_lop, user)

    if payload.TenLop:
        lop.TenLop = payload.TenLop.strip()
    if payload.MaDanhMuc or payload.TenKhoiLop:
        khoi = resolve_danh_muc(
            db, user, LoaiDanhMucEnum.KHOI_LOP,
            ma_dm=payload.MaDanhMuc, ten_dm=payload.TenKhoiLop,
        )
        lop.MaDanhMuc = khoi.MaDanhMuc
    if payload.MaNguoiDung and user.VaiTro == VaiTroEnum.QUAN_TRI:
        gv = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == payload.MaNguoiDung).first()
        if not gv:
            raise HTTPException(status_code=400, detail="Giáo viên phụ trách không tồn tại.")
        lop.MaNguoiDung = gv.MaNguoiDung

    db.commit()
    db.refresh(lop)
    count = db.query(HocSinh).filter(HocSinh.MaLop == ma_lop).count()
    return LopResponse(
        MaLop=lop.MaLop,
        TenLop=lop.TenLop,
        MaDanhMuc=lop.MaDanhMuc,
        MaNguoiDung=lop.MaNguoiDung,
        SoLuongHocSinh=count,
        TenGiaoVien=_get_teacher_name(db, lop.MaNguoiDung),
    )


@router.delete("/{ma_lop}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lop(
    ma_lop: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xóa lớp học và tự động xóa danh sách học sinh thuộc lớp."""
    lop = _check_lop_owner(db, ma_lop, user)
    try:
        db.delete(lop)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Không thể xóa lớp học này vì đã có phiếu chấm bài liên kết với lớp.",
        )


def _generate_next_sbd(db: Session, ma_lop: int, count: int = 1) -> list[str]:
    """
    Sinh danh sách SBD tự động không trùng lặp cho lớp.
    Quy tắc:
    Tìm các SBD hiện có có dạng số nguyên (ví dụ '01', '02', '12',...).
    Tìm max_id, sau đó cấp phát các số tiếp theo: max_id + 1, max_id + 2,...
    Định dạng tối thiểu 2 chữ số (VD: '01', '02', ..., '36', '37',...).
    """
    existing_sbds = [hs[0] for hs in db.query(HocSinh.SoBaoDanh).filter(HocSinh.MaLop == ma_lop).all()]
    existing_nums = []
    for s in existing_sbds:
        if s.isdigit():
            existing_nums.append(int(s))
    max_num = max(existing_nums) if existing_nums else 0

    allocated = []
    curr = max_num
    existing_set = set(existing_sbds)
    while len(allocated) < count:
        curr += 1
        sbd_str = f"{curr:02d}"
        if sbd_str not in existing_set and sbd_str not in allocated:
            allocated.append(sbd_str)
    return allocated


# --- QUẢN LÝ HỌC SINH HÀNG LOẠT & ĐƠN LẺ ---
@router.post("/{ma_lop}/hocsinh", response_model=HocSinhResponse, status_code=status.HTTP_201_CREATED)
def add_hoc_sinh(
    ma_lop: int,
    payload: HocSinhCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Thêm một học sinh vào lớp (Nếu SBD để trống, hệ thống tự cấp SBD cố định)."""
    _check_lop_owner(db, ma_lop, user)

    ho_ten = payload.HoTen.strip()
    sbd = (payload.SoBaoDanh or "").strip()
    if not sbd:
        auto_sbds = _generate_next_sbd(db, ma_lop, count=1)
        sbd = auto_sbds[0]
    else:
        dup = db.query(HocSinh).filter(HocSinh.MaLop == ma_lop, HocSinh.SoBaoDanh == sbd).first()
        if dup:
            raise HTTPException(status_code=400, detail=f"Số báo danh '{sbd}' đã tồn tại trong lớp này.")

    hs = HocSinh(
        HoTen=ho_ten,
        SoBaoDanh=sbd,
        MaLop=ma_lop
    )
    db.add(hs)
    db.commit()
    db.refresh(hs)
    return hs


@router.post("/{ma_lop}/hocsinh/bulk", response_model=List[HocSinhResponse], status_code=status.HTTP_201_CREATED)
def bulk_add_hoc_sinh(
    ma_lop: int,
    payload: HocSinhBulkCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Import danh sách nhiều học sinh cùng lúc vào lớp (tự cấp SBD nếu trống)."""
    _check_lop_owner(db, ma_lop, user)

    existing_sbds = {hs.SoBaoDanh for hs in db.query(HocSinh.SoBaoDanh).filter(HocSinh.MaLop == ma_lop).all()}

    # Đếm số lượng học sinh không có SBD để cấp tự động
    empty_count = sum(1 for item in payload.danh_sach if not (item.SoBaoDanh or "").strip())
    auto_sbds = _generate_next_sbd(db, ma_lop, count=empty_count) if empty_count > 0 else []
    auto_idx = 0

    new_objects = []
    added_sbds_in_batch = set()

    for item in payload.danh_sach:
        ho_ten = item.HoTen.strip()
        sbd = (item.SoBaoDanh or "").strip()
        if not sbd:
            sbd = auto_sbds[auto_idx]
            auto_idx += 1

        if sbd in existing_sbds or sbd in added_sbds_in_batch:
            raise HTTPException(
                status_code=400,
                detail=f"Trùng lặp Số báo danh '{sbd}' trong danh sách học sinh."
            )
        added_sbds_in_batch.add(sbd)
        new_objects.append(HocSinh(
            HoTen=ho_ten,
            SoBaoDanh=sbd,
            MaLop=ma_lop
        ))

    db.bulk_save_objects(new_objects)
    db.commit()

    return (
        db.query(HocSinh)
        .filter(HocSinh.MaLop == ma_lop)
        .order_by(HocSinh.SoBaoDanh.asc(), HocSinh.HoTen.asc())
        .all()
    )


def _extract_sbd_name_indices(header_row: list[str]) -> tuple[int, int]:
    """Xác định vị trí cột Số báo danh và Họ tên từ dòng tiêu đề."""
    sbd_idx = -1
    name_idx = -1
    for i, cell in enumerate(header_row):
        norm = (cell or "").strip().lower()
        if norm in {"sobaodanh", "sbd", "so bao danh", "số báo danh", "mã hs", "ma hs", "mahs"}:
            sbd_idx = i
        elif norm in {"hoten", "ho ten", "họ tên", "họ và tên", "ho va ten", "ten", "tên học sinh"}:
            name_idx = i
    return sbd_idx, name_idx


@router.post("/{ma_lop}/hocsinh/import-excel", response_model=ImportExcelResult)
async def import_hoc_sinh_excel(
    ma_lop: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    """Import danh sách học sinh từ file Excel (.xlsx) hoặc CSV (.csv)."""
    _check_lop_owner(db, ma_lop, user)

    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Tệp tải lên rỗng.")

    rows: list[list[str]] = []
    if filename.endswith(".csv"):
        try:
            text = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw_bytes.decode("latin-1")
        reader = csv.reader(io.StringIO(text))
        rows = [[(c or "").strip() for c in r] for r in reader if any((c or "").strip() for c in r)]
    elif filename.endswith(".xlsx") or filename.endswith(".xlsm"):
        try:
            wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
            ws = cast(Worksheet, wb.active)
            for r in ws.iter_rows(values_only=True):
                cleaned = [str(c).strip() if c is not None else "" for c in r]
                if any(cleaned):
                    rows.append(cleaned)
        except Exception:
            raise HTTPException(status_code=400, detail="Không thể đọc tệp Excel. Vui lòng kiểm tra định dạng .xlsx.")
    else:
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ tệp định dạng .xlsx hoặc .csv.")

    if not rows:
        raise HTTPException(status_code=400, detail="Tệp không có dữ liệu học sinh.")

    sbd_idx, name_idx = _extract_sbd_name_indices(rows[0])
    start_row = 1 if (sbd_idx != -1 and name_idx != -1) else 0

    if sbd_idx == -1 or name_idx == -1:
        # Fallback:
        # Nếu có >= 3 cột (STT, SBD, Họ tên) -> col 1 = SBD, col 2 = Họ tên
        if len(rows[0]) >= 3:
            sbd_idx, name_idx = 1, 2
        elif len(rows[0]) == 2:
            sbd_idx, name_idx = 0, 1
        elif len(rows[0]) == 1:
            # Chỉ có 1 cột danh sách Họ tên -> tự động cấp SBD
            sbd_idx, name_idx = -1, 0
        else:
            raise HTTPException(
                status_code=400,
                detail="Tệp phải có ít nhất cột Họ tên (HoTen).",
            )

    existing_sbds = {hs.SoBaoDanh for hs in db.query(HocSinh.SoBaoDanh).filter(HocSinh.MaLop == ma_lop).all()}
    added_sbds_in_batch = set()
    new_objects = []
    skipped_count = 0
    errors: list[str] = []

    for row_num, r in enumerate(rows[start_row:], start=start_row + 1):
        if name_idx >= len(r):
            skipped_count += 1
            continue
        ho_ten = r[name_idx].strip()
        if not ho_ten:
            skipped_count += 1
            continue

        sbd = ""
        if sbd_idx != -1 and sbd_idx < len(r):
            sbd = r[sbd_idx].strip()

        if not sbd:
            auto_sbds = _generate_next_sbd(db, ma_lop, count=1)
            # Nếu đã có trong batch thì tìm tiếp
            curr_allocated = auto_sbds[0]
            curr_val = int(curr_allocated) if curr_allocated.isdigit() else 1
            while curr_allocated in existing_sbds or curr_allocated in added_sbds_in_batch:
                curr_val += 1
                curr_allocated = f"{curr_val:02d}"
            sbd = curr_allocated

        if len(sbd) > 20:
            errors.append(f"Dòng {row_num}: SBD '{sbd}' quá dài (>20 ký tự).")
            skipped_count += 1
            continue
        if sbd in existing_sbds or sbd in added_sbds_in_batch:
            errors.append(f"Dòng {row_num}: SBD '{sbd}' bị trùng lặp, đã bỏ qua.")
            skipped_count += 1
            continue

        added_sbds_in_batch.add(sbd)
        new_objects.append(HocSinh(HoTen=ho_ten, SoBaoDanh=sbd, MaLop=ma_lop))

    if new_objects:
        db.bulk_save_objects(new_objects)
        db.commit()

    all_students = (
        db.query(HocSinh)
        .filter(HocSinh.MaLop == ma_lop)
        .order_by(HocSinh.SoBaoDanh.asc(), HocSinh.HoTen.asc())
        .all()
    )
    return ImportExcelResult(
        added_count=len(new_objects),
        skipped_count=skipped_count,
        errors=errors[:20],
        danh_sach=[HocSinhResponse.model_validate(hs) for hs in all_students],
    )


@router.put("/{ma_lop}/hocsinh/{ma_hs}", response_model=HocSinhResponse)
def update_hoc_sinh(
    ma_lop: int,
    ma_hs: int,
    payload: HocSinhUpdate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Cập nhật thông tin học sinh (Họ tên, SBD)."""
    _check_lop_owner(db, ma_lop, user)
    hs = db.query(HocSinh).filter(HocSinh.MaHocSinh == ma_hs, HocSinh.MaLop == ma_lop).first()
    if not hs:
        raise HTTPException(status_code=404, detail="Không tìm thấy học sinh trong lớp này.")

    if payload.SoBaoDanh and payload.SoBaoDanh.strip() != hs.SoBaoDanh:
        new_sbd = payload.SoBaoDanh.strip()
        dup = db.query(HocSinh).filter(HocSinh.MaLop == ma_lop, HocSinh.SoBaoDanh == new_sbd).first()
        if dup:
            raise HTTPException(status_code=400, detail=f"Số báo danh '{new_sbd}' đã tồn tại.")
        hs.SoBaoDanh = new_sbd

    if payload.HoTen:
        hs.HoTen = payload.HoTen.strip()

    db.commit()
    db.refresh(hs)
    return hs


@router.delete("/{ma_lop}/hocsinh/{ma_hs}", status_code=status.HTTP_204_NO_CONTENT)
def delete_hoc_sinh(
    ma_lop: int,
    ma_hs: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien)
):
    """Xóa học sinh khỏi lớp."""
    _check_lop_owner(db, ma_lop, user)
    hs = db.query(HocSinh).filter(HocSinh.MaHocSinh == ma_hs, HocSinh.MaLop == ma_lop).first()
    if not hs:
        raise HTTPException(status_code=404, detail="Không tìm thấy học sinh trong lớp này.")
    db.delete(hs)
    db.commit()
