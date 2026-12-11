"""
api/v1/omr_templates.py — API Quản lý Mẫu phiếu OMR chuẩn (Admin) & đọc mẫu đang bật (Giáo viên)
"""
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.api.v1.deps import require_giao_vien, require_quan_tri
from app.models.nguoidung import NguoiDung, NhatKyHeThong
from app.models.omr_template import MauPhieuOMR

router = APIRouter(prefix="/mau-phieu-omr", tags=["Mẫu phiếu OMR"])


class MauPhieuCreate(BaseModel):
    TenMau: str = Field(..., min_length=2, max_length=120)
    MoTa: Optional[str] = Field(None, max_length=300)
    SoCau: int = Field(40, ge=5, le=120)
    CoSBD: bool = True
    SoCotDapAn: int = Field(2, ge=1, le=4)
    PhienBan: str = Field("v1.0", max_length=20)
    CauHinhToaDo_JSON: Optional[Dict[str, Any]] = None
    DangBat: bool = True
    KhuyenDung: bool = False


class MauPhieuUpdate(BaseModel):
    TenMau: Optional[str] = Field(None, min_length=2, max_length=120)
    MoTa: Optional[str] = Field(None, max_length=300)
    SoCau: Optional[int] = Field(None, ge=5, le=120)
    CoSBD: Optional[bool] = None
    SoCotDapAn: Optional[int] = Field(None, ge=1, le=4)
    PhienBan: Optional[str] = Field(None, max_length=20)
    CauHinhToaDo_JSON: Optional[Dict[str, Any]] = None
    DangBat: Optional[bool] = None
    KhuyenDung: Optional[bool] = None


class MauPhieuResponse(BaseModel):
    MaMauPhieu: int
    TenMau: str
    MoTa: Optional[str] = None
    SoCau: int
    CoSBD: bool
    SoCotDapAn: int
    PhienBan: str
    CauHinhToaDo_JSON: Optional[Dict[str, Any]] = None
    DangBat: bool
    KhuyenDung: bool
    NgayCapNhat: datetime

    model_config = ConfigDict(from_attributes=True)


@router.get("/", response_model=List[MauPhieuResponse])
def list_omr_templates(
    chi_lay_dang_bat: bool = Query(False, description="True để chỉ lấy các mẫu đang bật"),
    db: Session = Depends(get_db),
    user: NguoiDung = Depends(require_giao_vien),
):
    query = db.query(MauPhieuOMR)
    if chi_lay_dang_bat:
        query = query.filter(MauPhieuOMR.DangBat.is_(True))
    return query.order_by(MauPhieuOMR.KhuyenDung.desc(), MauPhieuOMR.SoCau.asc()).all()


@router.post("/", response_model=MauPhieuResponse, status_code=status.HTTP_201_CREATED)
def create_omr_template(
    payload: MauPhieuCreate,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    tpl = MauPhieuOMR(
        TenMau=payload.TenMau.strip(),
        MoTa=payload.MoTa.strip() if payload.MoTa else None,
        SoCau=payload.SoCau,
        CoSBD=payload.CoSBD,
        SoCotDapAn=payload.SoCotDapAn,
        PhienBan=payload.PhienBan.strip(),
        CauHinhToaDo_JSON=payload.CauHinhToaDo_JSON,
        DangBat=payload.DangBat,
        KhuyenDung=payload.KhuyenDung,
    )
    db.add(tpl)
    db.flush()
    db.add(NhatKyHeThong(
        MaNguoiDung=admin.MaNguoiDung,
        HanhDong="THEM_MAU_PHIEU_OMR",
        DoiTuongTacDong=f"MauPhieuOMR#{tpl.MaMauPhieu}: {tpl.TenMau}",
    ))
    db.commit()
    db.refresh(tpl)
    return tpl


@router.put("/{ma_mau}", response_model=MauPhieuResponse)
def update_omr_template(
    ma_mau: int,
    payload: MauPhieuUpdate,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    tpl = db.query(MauPhieuOMR).filter(MauPhieuOMR.MaMauPhieu == ma_mau).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Không tìm thấy mẫu phiếu OMR.")

    for field, val in payload.model_dump(exclude_unset=True).items():
        if isinstance(val, str):
            val = val.strip()
        setattr(tpl, field, val)

    db.add(NhatKyHeThong(
        MaNguoiDung=admin.MaNguoiDung,
        HanhDong="CAP_NHAT_MAU_PHIEU_OMR",
        DoiTuongTacDong=f"MauPhieuOMR#{ma_mau}: {tpl.TenMau}",
    ))
    db.commit()
    db.refresh(tpl)
    return tpl


@router.delete("/{ma_mau}", status_code=status.HTTP_204_NO_CONTENT)
def delete_omr_template(
    ma_mau: int,
    db: Session = Depends(get_db),
    admin: NguoiDung = Depends(require_quan_tri),
):
    tpl = db.query(MauPhieuOMR).filter(MauPhieuOMR.MaMauPhieu == ma_mau).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Không tìm thấy mẫu phiếu OMR.")
    ten = tpl.TenMau
    db.delete(tpl)
    db.add(NhatKyHeThong(
        MaNguoiDung=admin.MaNguoiDung,
        HanhDong="XOA_MAU_PHIEU_OMR",
        DoiTuongTacDong=f"MauPhieuOMR#{ma_mau}: {ten}",
    ))
    db.commit()

