"""
api/v1/support.py — Thông báo toàn hệ thống & Tiếp nhận báo lỗi chấm OMR
"""
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.v1.deps import require_giao_vien, require_quan_tri
from app.models.nguoidung import NguoiDung, VaiTroEnum, NhatKyHeThong
from app.models.chambai import PhieuTraLoi
from app.models.support import ThongBaoHeThong, BaoLoiOMR

router = APIRouter(prefix="/ho-tro", tags=["Thông báo & Hỗ trợ"])


class ThongBaoCreate(BaseModel):
    TieuDe: str = Field(..., min_length=2, max_length=160)
    NoiDung: str = Field(..., min_length=3)
    LoaiThongBao: str = Field("INFO", max_length=30)
    DangHienThi: bool = True


class ThongBaoUpdate(BaseModel):
    TieuDe: Optional[str] = Field(None, min_length=2, max_length=160)
    NoiDung: Optional[str] = Field(None, min_length=3)
    LoaiThongBao: Optional[str] = Field(None, max_length=30)
    DangHienThi: Optional[bool] = None


class ThongBaoResponse(BaseModel):
    MaThongBao: int
    TieuDe: str
    NoiDung: str
    LoaiThongBao: str
    DangHienThi: bool
    NgayTao: datetime

    model_config = ConfigDict(from_attributes=True)


class BaoLoiCreate(BaseModel):
    MaPhieu: int
    MoTaLoi: str = Field(..., min_length=3, max_length=1000)


class BaoLoiUpdate(BaseModel):
    TrangThai: str = Field(..., pattern="^(MOI|DANG_XU_LY|DA_XU_LY)$")
    PhanHoiAdmin: Optional[str] = None


@router.get("/thong-bao", response_model=List[ThongBaoResponse])
def list_thong_bao(
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    query = db.query(ThongBaoHeThong)
    if user.VaiTro != VaiTroEnum.QUAN_TRI:
        query = query.filter(ThongBaoHeThong.DangHienThi.is_(True))
    return query.order_by(ThongBaoHeThong.NgayTao.desc()).all()


@router.post("/thong-bao", response_model=ThongBaoResponse, status_code=status.HTTP_201_CREATED)
def create_thong_bao(
    payload: ThongBaoCreate,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    tb = ThongBaoHeThong(
        TieuDe=payload.TieuDe.strip(),
        NoiDung=payload.NoiDung.strip(),
        LoaiThongBao=payload.LoaiThongBao.strip().upper(),
        DangHienThi=payload.DangHienThi,
        MaNguoiTao=admin.MaNguoiDung,
    )
    db.add(tb)
    db.flush()
    db.add(NhatKyHeThong(
        MaNguoiDung=admin.MaNguoiDung,
        HanhDong="GUI_THONG_BAO_HE_THONG",
        DoiTuongTacDong=f"ThongBao#{tb.MaThongBao}: {tb.TieuDe[:60]}",
    ))
    db.commit()
    db.refresh(tb)
    return tb


@router.put("/thong-bao/{ma_tb}", response_model=ThongBaoResponse)
def update_thong_bao(
    ma_tb: int,
    payload: ThongBaoUpdate,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    tb = db.query(ThongBaoHeThong).filter(ThongBaoHeThong.MaThongBao == ma_tb).first()
    if not tb:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông báo.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        if isinstance(val, str):
            val = val.strip()
        setattr(tb, field, val)
    db.commit()
    db.refresh(tb)
    return tb


@router.delete("/thong-bao/{ma_tb}", status_code=status.HTTP_204_NO_CONTENT)
def delete_thong_bao(
    ma_tb: int,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    tb = db.query(ThongBaoHeThong).filter(ThongBaoHeThong.MaThongBao == ma_tb).first()
    if not tb:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông báo.")
    db.delete(tb)
    db.commit()


@router.post("/bao-loi-omr", status_code=status.HTTP_201_CREATED)
def report_omr_error(
    payload: BaoLoiCreate,
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    phieu = db.query(PhieuTraLoi).filter(PhieuTraLoi.MaPhieu == payload.MaPhieu).first()
    if not phieu:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu trả lời.")
    if user.VaiTro != VaiTroEnum.QUAN_TRI and phieu.MaNguoiDung != user.MaNguoiDung:
        raise HTTPException(status_code=403, detail="Bạn không có quyền báo lỗi phiếu của người khác.")

    err_report = BaoLoiOMR(
        MaPhieu=payload.MaPhieu,
        MaNguoiBao=user.MaNguoiDung,
        MoTaLoi=payload.MoTaLoi.strip(),
        TrangThai="MOI",
    )
    db.add(err_report)
    db.flush()
    db.add(NhatKyHeThong(
        MaNguoiDung=user.MaNguoiDung,
        HanhDong="BAO_LOI_OMR",
        DoiTuongTacDong=f"Phieu#{payload.MaPhieu}",
    ))
    db.commit()
    db.refresh(err_report)
    return {"message": "Đã gửi báo lỗi OMR tới Quản trị viên.", "MaBaoLoi": err_report.MaBaoLoi}


@router.get("/bao-loi-cua-toi")
def list_my_omr_errors(
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    items = (
        db.query(BaoLoiOMR)
        .filter(BaoLoiOMR.MaNguoiBao == user.MaNguoiDung)
        .order_by(BaoLoiOMR.NgayTao.desc())
        .all()
    )
    phieu_ids = {i.MaPhieu for i in items}
    phieu_map = {
        p.MaPhieu: p
        for p in db.query(PhieuTraLoi).filter(PhieuTraLoi.MaPhieu.in_(phieu_ids or [0])).all()
    }
    return [
        {
            "MaBaoLoi": i.MaBaoLoi,
            "MaPhieu": i.MaPhieu,
            "MoTaLoi": i.MoTaLoi,
            "TrangThai": i.TrangThai,
            "PhanHoiAdmin": i.PhanHoiAdmin,
            "NgayTao": i.NgayTao,
            "NgayCapNhat": i.NgayCapNhat,
            "TrangThaiPhieu": (
                phieu_map[i.MaPhieu].TrangThai.value
                if i.MaPhieu in phieu_map and hasattr(phieu_map[i.MaPhieu].TrangThai, "value")
                else None
            ),
        }
        for i in items
    ]


@router.get("/bao-loi-omr")
def list_omr_errors(
    trang_thai: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    query = db.query(BaoLoiOMR)
    if trang_thai:
        query = query.filter(BaoLoiOMR.TrangThai == trang_thai)
    items = query.order_by(BaoLoiOMR.NgayTao.desc()).all()

    user_ids = {i.MaNguoiBao for i in items}
    phieu_ids = {i.MaPhieu for i in items}
    users_map = {
        u.MaNguoiDung: u
        for u in db.query(NguoiDung).filter(NguoiDung.MaNguoiDung.in_(user_ids or [0])).all()
    }
    phieu_map = {
        p.MaPhieu: p
        for p in db.query(PhieuTraLoi).filter(PhieuTraLoi.MaPhieu.in_(phieu_ids or [0])).all()
    }

    results = []
    for i in items:
        u = users_map.get(i.MaNguoiBao)
        p = phieu_map.get(i.MaPhieu)
        results.append({
            "MaBaoLoi": i.MaBaoLoi,
            "MaPhieu": i.MaPhieu,
            "MoTaLoi": i.MoTaLoi,
            "TrangThai": i.TrangThai,
            "PhanHoiAdmin": i.PhanHoiAdmin,
            "NgayTao": i.NgayTao,
            "NgayCapNhat": i.NgayCapNhat,
            "GiaoVien": {
                "HoTen": u.HoTen if u else f"GV #{i.MaNguoiBao}",
                "TenDangNhap": u.TenDangNhap if u else "",
            },
            "DuongDanAnh": p.DuongDanAnhGoc if p else None,
            "TrangThaiPhieu": p.TrangThai.value if p and hasattr(p.TrangThai, "value") else None,
        })
    return results


@router.put("/bao-loi-omr/{ma_bao_loi}")
def update_omr_error_status(
    ma_bao_loi: int,
    payload: BaoLoiUpdate,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    item = db.query(BaoLoiOMR).filter(BaoLoiOMR.MaBaoLoi == ma_bao_loi).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo lỗi.")
    item.TrangThai = payload.TrangThai
    if payload.PhanHoiAdmin is not None:
        item.PhanHoiAdmin = payload.PhanHoiAdmin.strip() or None
    db.commit()
    return {"message": "Đã cập nhật trạng thái xử lý báo lỗi."}

