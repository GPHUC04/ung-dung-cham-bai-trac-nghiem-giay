"""
models/omr_template.py — Quản lý Mẫu phiếu OMR chuẩn toàn hệ thống
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class MauPhieuOMR(Base):
    __tablename__ = "MauPhieuOMR"

    MaMauPhieu: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    TenMau: Mapped[str] = mapped_column(String(120), nullable=False)
    MoTa: Mapped[str | None] = mapped_column(String(300), nullable=True)
    SoCau: Mapped[int] = mapped_column(Integer, default=40, nullable=False)
    CoSBD: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    SoCotDapAn: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    PhienBan: Mapped[str] = mapped_column(String(20), default="v1.0", nullable=False)
    CauHinhToaDo_JSON: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    DangBat: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    KhuyenDung: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    NgayCapNhat: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

