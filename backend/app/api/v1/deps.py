"""
api/v1/deps.py — Dependencies dùng chung cho tất cả API routes
Cung cấp: get_current_user, require_giao_vien, require_quan_tri
"""
from datetime import datetime, timezone
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.nguoidung import NguoiDung, VaiTroEnum, TrangThaiTaiKhoanEnum
from app.models.lophoc import Lop
from app.models.nganhang import CauHoiNganHang
from app.models.chambai import PhieuTraLoi

# Bearer token extractor
security = HTTPBearer()
optional_security = HTTPBearer(auto_error=False)


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(optional_security),
    db: Session = Depends(get_db),
) -> Optional[NguoiDung]:
    """Trả về NguoiDung nếu có Bearer token hợp lệ, ngược lại trả về None."""
    if not credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload:
        return None
    ma_raw = payload.get("sub")
    if ma_raw is None:
        return None
    try:
        ma_id = int(ma_raw)
    except (ValueError, TypeError):
        return None
    user = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == ma_id).first()
    if not user or user.TrangThaiTaiKhoan in (
        TrangThaiTaiKhoanEnum.CHO_DUYET,
        TrangThaiTaiKhoanEnum.BI_KHOA,
        TrangThaiTaiKhoanEnum.BI_TU_CHOI,
    ):
        return None
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> NguoiDung:
    """
    Dependency: Xác thực JWT và trả về NguoiDung hiện tại.
    Ném 401 nếu token không hợp lệ.
    Ném 403 nếu tài khoản bị khóa hoặc chưa được duyệt.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token không hợp lệ hoặc đã hết hạn",
        headers={"WWW-Authenticate": "Bearer"},
    )

    payload = decode_access_token(credentials.credentials)
    if payload is None:
        raise credentials_exception

    ma_nguoi_dung_raw: Optional[str] = payload.get("sub")
    if ma_nguoi_dung_raw is None:
        raise credentials_exception

    try:
        ma_nguoi_dung = int(ma_nguoi_dung_raw)
    except (ValueError, TypeError):
        raise credentials_exception

    user = db.query(NguoiDung).filter(
        NguoiDung.MaNguoiDung == ma_nguoi_dung
    ).first()
    if user is None:
        raise credentials_exception

    # Kiểm tra trạng thái tài khoản
    if user.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.CHO_DUYET:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đang chờ quản trị viên phê duyệt",
        )
    if user.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_KHOA:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị khóa. Liên hệ quản trị viên.",
        )
    if user.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_TU_CHOI:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị từ chối. Vui lòng đăng ký lại.",
        )

    return user


def require_giao_vien(
    current_user: NguoiDung = Depends(get_current_user),
) -> NguoiDung:
    """
    Dependency: Chỉ cho phép GIAO_VIEN hoặc QUAN_TRI truy cập.
    Admin được phép xem/giám sát tất cả tài nguyên của giáo viên.
    """
    if current_user.VaiTro not in (VaiTroEnum.GIAO_VIEN, VaiTroEnum.QUAN_TRI):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chức năng này chỉ dành cho Giáo viên hoặc Quản trị viên",
        )
    return current_user


def require_quan_tri(
    current_user: NguoiDung = Depends(get_current_user),
) -> NguoiDung:
    """Dependency: Chỉ cho phép QUAN_TRI truy cập"""
    if current_user.VaiTro != VaiTroEnum.QUAN_TRI:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chức năng này chỉ dành cho Quản trị viên",
        )
    return current_user


def check_class_quota(db: Session, user: NguoiDung) -> None:
    """Kiểm tra hạn mức số lớp tối đa của tài khoản Giáo viên."""
    if user.VaiTro != VaiTroEnum.GIAO_VIEN:
        return
    used = db.query(func.count(Lop.MaLop)).filter(Lop.MaNguoiDung == user.MaNguoiDung).scalar() or 0
    limit = user.GioiHanLop or 10
    if used >= limit:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Bạn đã đạt hạn mức tối đa {limit} lớp học ({used}/{limit}). Vui lòng xóa lớp cũ hoặc liên hệ Admin nâng hạn mức.",
        )


def check_question_quota(db: Session, user: NguoiDung, add_count: int = 1) -> None:
    """Kiểm tra hạn mức số câu hỏi ngân hàng của tài khoản Giáo viên."""
    if user.VaiTro != VaiTroEnum.GIAO_VIEN:
        return
    used = (
        db.query(func.count(CauHoiNganHang.MaCauHoiNH))
        .filter(CauHoiNganHang.MaNguoiTao == user.MaNguoiDung)
        .scalar() or 0
    )
    limit = user.GioiHanCauHoi or 500
    if used + add_count > limit:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Vượt hạn mức Ngân hàng câu hỏi ({used}/{limit} câu, cần thêm {add_count}). Vui lòng liên hệ Admin nâng hạn mức.",
        )


def check_monthly_omr_quota(db: Session, user: NguoiDung, add_count: int = 1) -> None:
    """Kiểm tra hạn mức lượt chấm OMR trong tháng hiện tại của Giáo viên."""
    if user.VaiTro != VaiTroEnum.GIAO_VIEN:
        return
    now_utc = datetime.now(timezone.utc)
    month_start = datetime(now_utc.year, now_utc.month, 1, tzinfo=timezone.utc)
    used = (
        db.query(func.count(PhieuTraLoi.MaPhieu))
        .filter(
            PhieuTraLoi.MaNguoiDung == user.MaNguoiDung,
            PhieuTraLoi.ThoiGianQuet >= month_start,
        )
        .scalar() or 0
    )
    limit = user.GioiHanLuotChamThang or 1000
    if used + add_count > limit:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Bạn đã hết hạn mức lượt chấm OMR trong tháng này ({used}/{limit} bài). Vui lòng liên hệ Admin nâng hạn mức.",
        )
