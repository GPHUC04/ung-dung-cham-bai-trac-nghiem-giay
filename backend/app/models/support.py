"""
models/support.py — Thông báo hệ thống & Tiếp nhận báo lỗi chấm OMR
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ThongBaoHeThong(Base):
    __tablename__ = "ThongBaoHeThong"

    MaThongBao: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    TieuDe: Mapped[str] = mapped_column(String(160), nullable=False)
    NoiDung: Mapped[str] = mapped_column(Text, nullable=False)
    LoaiThongBao: Mapped[str] = mapped_column(String(30), default="INFO", nullable=False)
    DangHienThi: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    MaNguoiTao: Mapped[int | None] = mapped_column(
        ForeignKey("NguoiDung.MaNguoiDung", ondelete="SET NULL"), nullable=True
    )
    NgayTao: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class BaoLoiOMR(Base):
    __tablename__ = "BaoLoiOMR"

    MaBaoLoi: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    MaPhieu: Mapped[int] = mapped_column(
        ForeignKey("PhieuTraLoi.MaPhieu", ondelete="CASCADE"), nullable=False
    )
    MaNguoiBao: Mapped[int] = mapped_column(
        ForeignKey("NguoiDung.MaNguoiDung", ondelete="CASCADE"), nullable=False
    )
    MoTaLoi: Mapped[str] = mapped_column(Text, nullable=False)
    TrangThai: Mapped[str] = mapped_column(String(30), default="MOI", nullable=False)
    PhanHoiAdmin: Mapped[str | None] = mapped_column(Text, nullable=True)
    NgayTao: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    NgayCapNhat: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )


class CauHinhHeThong(Base):
    __tablename__ = "CauHinhHeThong"

    Khoa: Mapped[str] = mapped_column(String(80), primary_key=True)
    GiaTri: Mapped[str] = mapped_column(String(255), nullable=False)
    NgayCapNhat: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

