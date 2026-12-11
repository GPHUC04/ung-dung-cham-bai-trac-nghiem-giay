"""
api/v1/danhmuc.py — API Quản lý danh mục chung & Chủ đề bài học (AD-03, GV-13)
Endpoints:
- GET  /danhmuc/             — Lấy danh sách danh mục chung (lọc theo LoaiDanhMuc)
- GET  /danhmuc/quan-tri     — [Admin] Danh mục kèm số lượng dữ liệu đang sử dụng
- POST /danhmuc/             — [Admin] Tạo danh mục mới (Môn học, Khối lớp, Năm học)
- PUT  /danhmuc/{id}         — [Admin] Cập nhật danh mục
- DELETE /danhmuc/{id}       — [Admin] Xóa danh mục (chặn nếu đang được sử dụng)
- GET  /danhmuc/chu-de/       — Danh sách chủ đề bài học (cây phân cấp)
- GET  /danhmuc/chu-de/cay    — [Admin] Cây chủ đề của một môn kèm số câu hỏi
- POST /danhmuc/chu-de/       — Tạo chủ đề / chương / bài học mới
- PUT  /danhmuc/chu-de/{id}   — [Admin] Đổi tên chủ đề
- DELETE /danhmuc/chu-de/{id} — [Admin] Xóa chủ đề (chặn nếu còn bài con / câu hỏi)
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.api.v1.deps import get_current_user, get_optional_current_user, require_giao_vien, require_quan_tri
from app.models.nguoidung import NguoiDung, NhatKyHeThong, PhanCongDuyetMon, VaiTroEnum
from app.models.danhmuc import DanhMucChung, LoaiDanhMucEnum
from app.models.nganhang import ChuDe, CauHoiNganHang
from app.models.lophoc import Lop
from app.models.dethi import DeThi
from app.schemas.danhmuc import (
    DanhMucChungCreate, DanhMucChungUpdate, DanhMucChungResponse,
    ChuDeCreate, ChuDeUpdate, ChuDeResponse
)

router = APIRouter(prefix="/danhmuc", tags=["Danh mục chung & Chủ đề"])

TEN_LOAI = {
    LoaiDanhMucEnum.MON_HOC: "môn học",
    LoaiDanhMucEnum.KHOI_LOP: "khối lớp",
    LoaiDanhMucEnum.NAM_HOC: "năm học",
}


# --- Schemas phục vụ màn hình quản trị ---
class DanhMucQuanTriResponse(BaseModel):
    MaDanhMuc: int
    LoaiDanhMuc: LoaiDanhMucEnum
    TenDanhMuc: str
    MaNguoiDung: Optional[int] = None
    SoLopHoc: int = 0
    SoDeThi: int = 0
    SoChuDe: int = 0
    SoGiaoVienDuyet: int = 0
    TongSuDung: int = 0


class ChuDeCayNode(BaseModel):
    MaChuDe: int
    TenChuDe: str
    MaDanhMuc: int
    MaChuDeCha: Optional[int] = None
    MaNguoiDung: Optional[int] = None
    SoCauHoi: int = 0
    chu_de_con: List["ChuDeCayNode"] = []


# --- Helpers ---
def _ghi_nhat_ky(db: Session, user: NguoiDung, hanh_dong: str, doi_tuong: str):
    db.add(NhatKyHeThong(
        MaNguoiDung=user.MaNguoiDung,
        HanhDong=hanh_dong,
        DoiTuongTacDong=doi_tuong[:100],
    ))


def _chuan_hoa_ten(ten: Optional[str]) -> str:
    ten = " ".join((ten or "").split())
    if not ten:
        raise HTTPException(status_code=400, detail="Tên không được để trống.")
    if len(ten) > 100:
        raise HTTPException(status_code=400, detail="Tên không được vượt quá 100 ký tự.")
    return ten


def _dem_su_dung(db: Session, ma_dm: int) -> dict:
    so_lop = db.query(func.count(Lop.MaLop)).filter(Lop.MaDanhMuc == ma_dm).scalar() or 0
    so_de = db.query(func.count(DeThi.MaDeThi)).filter(DeThi.MaDanhMuc == ma_dm).scalar() or 0
    so_cd = db.query(func.count(ChuDe.MaChuDe)).filter(ChuDe.MaDanhMuc == ma_dm).scalar() or 0
    so_gv = (
        db.query(func.count(PhanCongDuyetMon.MaNguoiDung))
        .filter(PhanCongDuyetMon.MaDanhMuc == ma_dm)
        .scalar() or 0
    )
    return {
        "SoLopHoc": so_lop,
        "SoDeThi": so_de,
        "SoChuDe": so_cd,
        "SoGiaoVienDuyet": so_gv,
        "TongSuDung": so_lop + so_de + so_cd + so_gv,
    }


def _kiem_tra_trung_ten(
    db: Session,
    loai: LoaiDanhMucEnum,
    ten: str,
    ma_nguoi_dung: Optional[int] = None,
    bo_qua_id: Optional[int] = None,
):
    query = db.query(DanhMucChung).filter(
        DanhMucChung.LoaiDanhMuc == loai,
        func.lower(DanhMucChung.TenDanhMuc) == ten.lower(),
    )
    if ma_nguoi_dung is None:
        query = query.filter(DanhMucChung.MaNguoiDung.is_(None))
    else:
        query = query.filter(
            or_(
                DanhMucChung.MaNguoiDung.is_(None),
                DanhMucChung.MaNguoiDung == ma_nguoi_dung,
            )
        )
    if bo_qua_id:
        query = query.filter(DanhMucChung.MaDanhMuc != bo_qua_id)
    if query.first():
        raise HTTPException(
            status_code=400,
            detail=f"Tên {TEN_LOAI[loai]} '{ten}' đã tồn tại.",
        )


def _loc_pham_vi_danh_muc(query, user: Optional[NguoiDung]):
    """Lọc danh mục: Mặc định hệ thống (MaNguoiDung IS NULL) + Danh mục cá nhân của user."""
    if user is None or user.VaiTro == VaiTroEnum.QUAN_TRI:
        return query.filter(DanhMucChung.MaNguoiDung.is_(None))
    return query.filter(
        or_(
            DanhMucChung.MaNguoiDung.is_(None),
            DanhMucChung.MaNguoiDung == user.MaNguoiDung,
        )
    )


def _kiem_tra_quyen_sua_danh_muc(dm: DanhMucChung, user: NguoiDung):
    if dm.MaNguoiDung is None and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(
            status_code=403,
            detail="Danh mục mặc định của hệ thống chỉ Quản trị viên mới được phép chỉnh sửa hoặc xóa.",
        )
    if dm.MaNguoiDung is not None and dm.MaNguoiDung != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(
            status_code=403,
            detail="Bạn không có quyền chỉnh sửa danh mục cá nhân của người dùng khác.",
        )


def resolve_danh_muc(
    db: Session,
    user: NguoiDung,
    loai: LoaiDanhMucEnum,
    ma_dm: Optional[int] = None,
    ten_dm: Optional[str] = None,
) -> DanhMucChung:
    """Tìm danh mục theo ID hoặc tên; nếu truyền tên mới thì tự động tạo ngầm cho giáo viên."""
    if ma_dm:
        dm = db.query(DanhMucChung).filter(
            DanhMucChung.MaDanhMuc == ma_dm,
            DanhMucChung.LoaiDanhMuc == loai,
        ).first()
        if not dm:
            raise HTTPException(status_code=400, detail=f"{TEN_LOAI[loai].capitalize()} không hợp lệ.")
        return dm

    ten_clean = " ".join((ten_dm or "").split())
    if not ten_clean:
        raise HTTPException(status_code=400, detail=f"Vui lòng chọn hoặc nhập tên {TEN_LOAI[loai]}.")

    existing = (
        db.query(DanhMucChung)
        .filter(
            DanhMucChung.LoaiDanhMuc == loai,
            func.lower(DanhMucChung.TenDanhMuc) == ten_clean.lower(),
            or_(
                DanhMucChung.MaNguoiDung.is_(None),
                DanhMucChung.MaNguoiDung == user.MaNguoiDung,
            ),
        )
        .first()
    )
    if existing:
        return existing

    owner_id = None if user.VaiTro == VaiTroEnum.QUAN_TRI else user.MaNguoiDung
    dm = DanhMucChung(LoaiDanhMuc=loai, TenDanhMuc=ten_clean[:100], MaNguoiDung=owner_id)
    db.add(dm)
    db.flush()
    return dm


def resolve_chu_de(
    db: Session,
    user: NguoiDung,
    ma_chu_de: Optional[int] = None,
    ma_mon_hoc: Optional[int] = None,
    ten_mon_hoc: Optional[str] = None,
    ten_chu_de: Optional[str] = None,
) -> ChuDe:
    """Tìm chủ đề theo ID; nếu bỏ trống thì tự gán vào chủ đề 'Tổng hợp' của môn học."""
    if ma_chu_de:
        cd = db.query(ChuDe).filter(ChuDe.MaChuDe == ma_chu_de).first()
        if not cd:
            raise HTTPException(status_code=400, detail="Chủ đề không tồn tại.")
        return cd

    mon = resolve_danh_muc(db, user, LoaiDanhMucEnum.MON_HOC, ma_dm=ma_mon_hoc, ten_dm=ten_mon_hoc)
    ten_cd_clean = " ".join((ten_chu_de or "").split()) or "Tổng hợp"

    existing = (
        db.query(ChuDe)
        .filter(
            ChuDe.MaDanhMuc == mon.MaDanhMuc,
            func.lower(ChuDe.TenChuDe) == ten_cd_clean.lower(),
            or_(
                ChuDe.MaNguoiDung == user.MaNguoiDung,
                ChuDe.MaNguoiDung.is_(None),
            ),
        )
        .first()
    )
    if existing:
        return existing

    owner_id = None if user.VaiTro == VaiTroEnum.QUAN_TRI else user.MaNguoiDung
    cd = ChuDe(
        TenChuDe=ten_cd_clean[:255],
        MaDanhMuc=mon.MaDanhMuc,
        MaNguoiDung=owner_id,
    )
    db.add(cd)
    db.flush()
    return cd


# --- DANH MỤC CHUNG (Mặc định hệ thống + Cá nhân hóa) ---
@router.get("/", response_model=List[DanhMucChungResponse])
def get_danh_muc(
    loai: Optional[LoaiDanhMucEnum] = Query(None, description="Lọc theo MON_HOC, KHOI_LOP, NAM_HOC"),
    db: Session = Depends(get_db),
    user: Optional[NguoiDung] = Depends(get_optional_current_user),
):
    query = _loc_pham_vi_danh_muc(db.query(DanhMucChung), user)
    if loai:
        query = query.filter(DanhMucChung.LoaiDanhMuc == loai)
    return query.order_by(DanhMucChung.MaNguoiDung.is_not(None), DanhMucChung.TenDanhMuc).all()


@router.get("/quan-tri", response_model=List[DanhMucQuanTriResponse])
def get_danh_muc_quan_tri(
    loai: LoaiDanhMucEnum = Query(..., description="MON_HOC, KHOI_LOP, NAM_HOC"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    items = (
        _loc_pham_vi_danh_muc(db.query(DanhMucChung), user)
        .filter(DanhMucChung.LoaiDanhMuc == loai)
        .order_by(DanhMucChung.MaNguoiDung.is_not(None), DanhMucChung.TenDanhMuc)
        .all()
    )
    return [
        DanhMucQuanTriResponse(
            MaDanhMuc=dm.MaDanhMuc,
            LoaiDanhMuc=dm.LoaiDanhMuc,
            TenDanhMuc=dm.TenDanhMuc,
            MaNguoiDung=dm.MaNguoiDung,
            **_dem_su_dung(db, dm.MaDanhMuc),
        )
        for dm in items
    ]


@router.post("/", response_model=DanhMucChungResponse, status_code=status.HTTP_201_CREATED)
def create_danh_muc(
    payload: DanhMucChungCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    ten = _chuan_hoa_ten(payload.TenDanhMuc)
    owner_id = None if user.VaiTro == VaiTroEnum.QUAN_TRI else user.MaNguoiDung
    _kiem_tra_trung_ten(db, payload.LoaiDanhMuc, ten, ma_nguoi_dung=owner_id)

    dm = DanhMucChung(LoaiDanhMuc=payload.LoaiDanhMuc, TenDanhMuc=ten, MaNguoiDung=owner_id)
    db.add(dm)
    db.flush()
    _ghi_nhat_ky(db, user, "THEM_DANH_MUC", f"DanhMuc#{dm.MaDanhMuc}: {ten}")
    db.commit()
    db.refresh(dm)
    return dm


@router.put("/{ma_dm}", response_model=DanhMucChungResponse)
def update_danh_muc(
    ma_dm: int,
    payload: DanhMucChungUpdate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    dm = db.query(DanhMucChung).filter(DanhMucChung.MaDanhMuc == ma_dm).first()
    if not dm:
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục.")
    _kiem_tra_quyen_sua_danh_muc(dm, user)

    ten = _chuan_hoa_ten(payload.TenDanhMuc)
    _kiem_tra_trung_ten(db, dm.LoaiDanhMuc, ten, ma_nguoi_dung=dm.MaNguoiDung, bo_qua_id=ma_dm)

    ten_cu = dm.TenDanhMuc
    dm.TenDanhMuc = ten
    _ghi_nhat_ky(db, user, "SUA_DANH_MUC", f"DanhMuc#{ma_dm}: {ten_cu} → {ten}")
    db.commit()
    db.refresh(dm)
    return dm


@router.delete("/{ma_dm}", status_code=status.HTTP_204_NO_CONTENT)
def delete_danh_muc(
    ma_dm: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    dm = db.query(DanhMucChung).filter(DanhMucChung.MaDanhMuc == ma_dm).first()
    if not dm:
        raise HTTPException(status_code=404, detail="Không tìm thấy danh mục.")
    _kiem_tra_quyen_sua_danh_muc(dm, user)

    # Kiểm tra tường minh (SQLite không luôn bật RESTRICT, và PhanCongDuyetMon là CASCADE)
    su_dung = _dem_su_dung(db, ma_dm)
    if su_dung["TongSuDung"] > 0:
        chi_tiet = []
        if su_dung["SoLopHoc"]:
            chi_tiet.append(f"{su_dung['SoLopHoc']} lớp học")
        if su_dung["SoDeThi"]:
            chi_tiet.append(f"{su_dung['SoDeThi']} đề thi")
        if su_dung["SoChuDe"]:
            chi_tiet.append(f"{su_dung['SoChuDe']} chủ đề")
        if su_dung["SoGiaoVienDuyet"]:
            chi_tiet.append(f"{su_dung['SoGiaoVienDuyet']} giáo viên được phân công duyệt")
        raise HTTPException(
            status_code=400,
            detail=f"Không thể xóa '{dm.TenDanhMuc}' vì đang được sử dụng bởi: {', '.join(chi_tiet)}.",
        )

    try:
        ten = dm.TenDanhMuc
        db.delete(dm)
        _ghi_nhat_ky(db, user, "XOA_DANH_MUC", f"DanhMuc#{ma_dm}: {ten}")
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Không thể xóa danh mục đang được gắn liền với Lớp học, Đề thi hoặc Chủ đề.",
        )


# --- CHỦ ĐỀ BÀI HỌC (Cá nhân hóa theo giáo viên) ---
@router.get("/chu-de/", response_model=List[ChuDeResponse])
def get_chu_de(
    ma_mon_hoc: Optional[int] = Query(None, description="Lọc theo mã môn học (DanhMucChung)"),
    only_roots: bool = Query(False, description="Chỉ lấy các chủ đề gốc (Chương)"),
    db: Session = Depends(get_db),
    user: Optional[NguoiDung] = Depends(get_optional_current_user),
):
    query = db.query(ChuDe)
    if user is None or user.VaiTro == VaiTroEnum.QUAN_TRI:
        query = query.filter(ChuDe.MaNguoiDung.is_(None))
    else:
        query = query.filter(
            or_(ChuDe.MaNguoiDung.is_(None), ChuDe.MaNguoiDung == user.MaNguoiDung)
        )
    if ma_mon_hoc:
        query = query.filter(ChuDe.MaDanhMuc == ma_mon_hoc)
    if only_roots:
        query = query.filter(ChuDe.MaChuDeCha.is_(None))
    return query.all()


@router.get("/chu-de/cay", response_model=List[ChuDeCayNode])
def get_cay_chu_de(
    ma_mon_hoc: int = Query(..., description="Mã môn học"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    query = db.query(ChuDe).filter(ChuDe.MaDanhMuc == ma_mon_hoc)
    if user.VaiTro == VaiTroEnum.QUAN_TRI:
        query = query.filter(ChuDe.MaNguoiDung.is_(None))
    else:
        query = query.filter(ChuDe.MaNguoiDung == user.MaNguoiDung)

    nodes = query.order_by(ChuDe.MaChuDe).all()
    cau_hoi_rows = (
        db.query(CauHoiNganHang.MaChuDe, func.count(CauHoiNganHang.MaCauHoiNH))
        .filter(CauHoiNganHang.MaChuDe.in_([n.MaChuDe for n in nodes] or [0]))
        .group_by(CauHoiNganHang.MaChuDe)
        .all()
    )
    dem_cau_hoi = {int(row[0]): int(row[1]) for row in cau_hoi_rows}

    by_id = {
        n.MaChuDe: ChuDeCayNode(
            MaChuDe=n.MaChuDe,
            TenChuDe=n.TenChuDe,
            MaDanhMuc=n.MaDanhMuc,
            MaChuDeCha=n.MaChuDeCha,
            MaNguoiDung=n.MaNguoiDung,
            SoCauHoi=dem_cau_hoi.get(n.MaChuDe, 0),
        )
        for n in nodes
    }
    roots = []
    for node in by_id.values():
        if node.MaChuDeCha and node.MaChuDeCha in by_id:
            by_id[node.MaChuDeCha].chu_de_con.append(node)
        else:
            roots.append(node)
    return roots


@router.post("/chu-de/", response_model=ChuDeResponse, status_code=status.HTTP_201_CREATED)
def create_chu_de(
    payload: ChuDeCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(get_current_user)
):
    ten = _chuan_hoa_ten(payload.TenChuDe)

    mon = db.query(DanhMucChung).filter(
        DanhMucChung.MaDanhMuc == payload.MaDanhMuc,
        DanhMucChung.LoaiDanhMuc == LoaiDanhMucEnum.MON_HOC
    ).first()
    if not mon:
        raise HTTPException(status_code=400, detail="Mã môn học không hợp lệ.")

    if payload.MaChuDeCha:
        parent = db.query(ChuDe).filter(ChuDe.MaChuDe == payload.MaChuDeCha).first()
        if not parent:
            raise HTTPException(status_code=400, detail="Mã chủ đề cha không tồn tại.")
        if parent.MaDanhMuc != payload.MaDanhMuc:
            raise HTTPException(status_code=400, detail="Chương cha không thuộc môn học đã chọn.")

    owner_id = None if user.VaiTro == VaiTroEnum.QUAN_TRI else user.MaNguoiDung
    cd = ChuDe(
        TenChuDe=ten,
        MaDanhMuc=payload.MaDanhMuc,
        MaChuDeCha=payload.MaChuDeCha,
        MaNguoiDung=owner_id,
    )
    db.add(cd)
    db.flush()
    _ghi_nhat_ky(db, user, "THEM_CHU_DE", f"ChuDe#{cd.MaChuDe}: {ten} ({mon.TenDanhMuc})")
    db.commit()
    db.refresh(cd)
    return cd


@router.put("/chu-de/{ma_cd}", response_model=ChuDeResponse)
def update_chu_de(
    ma_cd: int,
    payload: ChuDeUpdate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    cd = db.query(ChuDe).filter(ChuDe.MaChuDe == ma_cd).first()
    if not cd:
        raise HTTPException(status_code=404, detail="Không tìm thấy chủ đề.")
    if cd.MaNguoiDung is None and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Chủ đề mặc định của hệ thống chỉ Quản trị viên mới được xóa.")
    if cd.MaNguoiDung is not None and cd.MaNguoiDung != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa chủ đề cá nhân của giáo viên khác.")
    if cd.MaNguoiDung is None and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Chủ đề mặc định của hệ thống chỉ Quản trị viên mới được sửa.")
    if cd.MaNguoiDung is not None and cd.MaNguoiDung != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền sửa chủ đề cá nhân của giáo viên khác.")

    ten = _chuan_hoa_ten(payload.TenChuDe)
    ten_cu = cd.TenChuDe
    cd.TenChuDe = ten
    _ghi_nhat_ky(db, user, "SUA_CHU_DE", f"ChuDe#{ma_cd}: {ten_cu} → {ten}")
    db.commit()
    db.refresh(cd)
    return cd


@router.delete("/chu-de/{ma_cd}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chu_de(
    ma_cd: int,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    cd = db.query(ChuDe).filter(ChuDe.MaChuDe == ma_cd).first()
    if not cd:
        raise HTTPException(status_code=404, detail="Không tìm thấy chủ đề.")
    if cd.MaNguoiDung is None and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Chủ đề mặc định của hệ thống chỉ Quản trị viên mới được xóa.")
    if cd.MaNguoiDung is not None and cd.MaNguoiDung != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xóa chủ đề cá nhân của giáo viên khác.")
    if cd.MaNguoiDung is None and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Chủ đề mặc định của hệ thống chỉ Quản trị viên mới được sửa.")
    if cd.MaNguoiDung is not None and cd.MaNguoiDung != user.MaNguoiDung and user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=403, detail="Bạn không có quyền sửa chủ đề cá nhân của giáo viên khác.")

    so_con = db.query(func.count(ChuDe.MaChuDe)).filter(ChuDe.MaChuDeCha == ma_cd).scalar() or 0
    if so_con:
        raise HTTPException(
            status_code=400,
            detail=f"Không thể xóa '{cd.TenChuDe}' vì còn {so_con} bài học bên trong. Hãy xóa các bài học trước.",
        )
    so_cau_hoi = (
        db.query(func.count(CauHoiNganHang.MaCauHoiNH))
        .filter(CauHoiNganHang.MaChuDe == ma_cd)
        .scalar() or 0
    )
    if so_cau_hoi:
        raise HTTPException(
            status_code=400,
            detail=f"Không thể xóa '{cd.TenChuDe}' vì đang có {so_cau_hoi} câu hỏi trong ngân hàng thuộc chủ đề này.",
        )

    ten = cd.TenChuDe
    db.delete(cd)
    _ghi_nhat_ky(db, user, "XOA_CHU_DE", f"ChuDe#{ma_cd}: {ten}")
    db.commit()
