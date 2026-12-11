"""
api/v1/auth.py — API xác thực người dùng (GV-01)
Endpoints:
- POST /auth/register  — Đăng ký tài khoản giáo viên
- POST /auth/login     — Đăng nhập, nhận JWT
- GET  /auth/me        — Xem thông tin bản thân
- POST /auth/logout    — Đăng xuất (client-side, invalidate bằng token blacklist nếu cần)
"""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password, verify_password, create_access_token
from app.models.nguoidung import NguoiDung, VaiTroEnum, TrangThaiTaiKhoanEnum, NhatKyHeThong
from app.models.lophoc import Lop, HocSinh
from app.models.nganhang import CauHoiNganHang
from app.models.dethi import DeThi, MaDe
from app.models.chambai import PhieuTraLoi, TrangThaiPhieuEnum
from app.models.support import ThongBaoHeThong, BaoLoiOMR, CauHinhHeThong
from app.schemas.auth import (
    DangKyRequest, DangNhapRequest,
    TokenResponse, NguoiDungPublic, MessageResponse,
    CapNhatHoSoRequest, DoiMatKhauRequest,
)
from app.api.v1.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["🔐 Xác thực"])


@router.post(
    "/register",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Đăng ký tài khoản giáo viên cá nhân",
    description="Tạo tài khoản giáo viên mới và kích hoạt ngay để sử dụng các tiện ích cá nhân.",
)
def dang_ky(request: DangKyRequest, db: Session = Depends(get_db)):
    cfg_rows = {r.Khoa: r.GiaTri for r in db.query(CauHinhHeThong).all()}
    if cfg_rows.get("cho_phep_dang_ky", "true").lower() == "false":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hệ thống hiện đang tạm đóng đăng ký tài khoản mới. Vui lòng liên hệ Quản trị viên.",
        )

    # Kiểm tra tên đăng nhập đã tồn tại chưa
    existing = db.query(NguoiDung).filter(
        NguoiDung.TenDangNhap == request.ten_dang_nhap
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Tên đăng nhập '{request.ten_dang_nhap}' đã được sử dụng",
        )

    # Kiểm tra email nếu có
    if request.email:
        existing_email = db.query(NguoiDung).filter(
            NguoiDung.Email == request.email
        ).first()
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Email này đã được đăng ký",
            )

    auto_activate = cfg_rows.get("tu_dong_kich_hoat", "true").lower() != "false"
    trang_thai_moi = (
        TrangThaiTaiKhoanEnum.DA_KICH_HOAT if auto_activate else TrangThaiTaiKhoanEnum.CHO_DUYET
    )

    # Tạo tài khoản mới theo cấu hình hệ thống
    new_user = NguoiDung(
        HoTen=request.ho_ten.strip(),
        TenDangNhap=request.ten_dang_nhap,
        MatKhau_Hash=hash_password(request.mat_khau),
        VaiTro=VaiTroEnum.GIAO_VIEN,
        TrangThaiTaiKhoan=trang_thai_moi,
        Email=request.email,
        GioiHanLop=int(cfg_rows.get("quota_mac_dinh_lop", "10")),
        GioiHanCauHoi=int(cfg_rows.get("quota_mac_dinh_cau_hoi", "500")),
        GioiHanLuotChamThang=int(cfg_rows.get("quota_mac_dinh_omr_thang", "1000")),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Ghi nhật ký
    log = NhatKyHeThong(
        MaNguoiDung=new_user.MaNguoiDung,
        HanhDong="DANG_KY_TAI_KHOAN",
        DoiTuongTacDong=f"NguoiDung#{new_user.MaNguoiDung}",
    )
    db.add(log)
    db.commit()

    if auto_activate:
        return MessageResponse(
            message=f"Đăng ký thành công! Tài khoản '{request.ten_dang_nhap}' đã sẵn sàng sử dụng.",
        )
    return MessageResponse(
        message=f"Đăng ký thành công! Tài khoản '{request.ten_dang_nhap}' đang chờ quản trị viên phê duyệt.",
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Đăng nhập",
    description="Đăng nhập bằng tên đăng nhập + mật khẩu, nhận JWT access token.",
)
def dang_nhap(request: DangNhapRequest, db: Session = Depends(get_db)):
    # Tìm user theo tên đăng nhập
    user = db.query(NguoiDung).filter(
        NguoiDung.TenDangNhap == request.ten_dang_nhap.lower().strip()
    ).first()

    # Sai tên đăng nhập hoặc mật khẩu (cùng thông báo để tránh enumeration)
    if not user or not verify_password(request.mat_khau, user.MatKhau_Hash):
        uname_tried = request.ten_dang_nhap.lower().strip()[:60]
        fail_log = NhatKyHeThong(
            MaNguoiDung=user.MaNguoiDung if user else None,
            HanhDong="DANG_NHAP_THAT_BAI",
            DoiTuongTacDong=f"NguoiDung#{user.MaNguoiDung}" if user else f"TaiKhoan:{uname_tried}",
        )
        db.add(fail_log)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tên đăng nhập hoặc mật khẩu không đúng",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Kiểm tra trạng thái
    if user.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.CHO_DUYET:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đang chờ quản trị viên phê duyệt. Vui lòng chờ.",
        )
    if user.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_KHOA:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị khóa. Liên hệ quản trị viên để được hỗ trợ.",
        )
    if user.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_TU_CHOI:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản đã bị từ chối đăng ký. Vui lòng liên hệ quản trị viên.",
        )

    # Tạo JWT
    expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = create_access_token(
        data={"sub": str(user.MaNguoiDung), "role": user.VaiTro.value},
        expires_delta=expires,
    )

    # Ghi nhật ký đăng nhập
    log = NhatKyHeThong(
        MaNguoiDung=user.MaNguoiDung,
        HanhDong="DANG_NHAP",
        DoiTuongTacDong=f"NguoiDung#{user.MaNguoiDung}",
    )
    db.add(log)
    db.commit()

    return TokenResponse(
        access_token=token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        nguoi_dung=NguoiDungPublic.model_validate(user),
    )


@router.get(
    "/me",
    response_model=NguoiDungPublic,
    summary="Thông tin tài khoản hiện tại",
)
def lay_thong_tin_ban_than(
    current_user: NguoiDung = Depends(get_current_user),
):
    """Trả về thông tin tài khoản của người đang đăng nhập."""
    return NguoiDungPublic.model_validate(current_user)


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Đăng xuất",
    description="Client xóa token khỏi bộ nhớ. Server ghi nhật ký.",
)
def dang_xuat(
    current_user: NguoiDung = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log = NhatKyHeThong(
        MaNguoiDung=current_user.MaNguoiDung,
        HanhDong="DANG_XUAT",
        DoiTuongTacDong=f"NguoiDung#{current_user.MaNguoiDung}",
    )
    db.add(log)
    db.commit()
    return MessageResponse(message="Đăng xuất thành công")


@router.put(
    "/me",
    response_model=NguoiDungPublic,
    summary="Cập nhật hồ sơ cá nhân",
)
def cap_nhat_ho_so(
    payload: CapNhatHoSoRequest,
    current_user: NguoiDung = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cho phép giáo viên/admin tự cập nhật Họ tên và Email cá nhân."""
    if payload.email and payload.email != current_user.Email:
        dup = (
            db.query(NguoiDung)
            .filter(
                NguoiDung.Email == payload.email,
                NguoiDung.MaNguoiDung != current_user.MaNguoiDung,
            )
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail="Email này đã được sử dụng bởi tài khoản khác.")
        current_user.Email = payload.email
    elif payload.email is None:
        current_user.Email = None

    current_user.HoTen = payload.ho_ten.strip()
    db.commit()
    db.refresh(current_user)
    return NguoiDungPublic.model_validate(current_user)


@router.post(
    "/change-password",
    response_model=MessageResponse,
    summary="Đổi mật khẩu cá nhân",
)
def doi_mat_khau(
    payload: DoiMatKhauRequest,
    current_user: NguoiDung = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Xác thực mật khẩu cũ và cập nhật mật khẩu mới cho tài khoản đang đăng nhập."""
    if not verify_password(payload.mat_khau_cu, current_user.MatKhau_Hash):
        raise HTTPException(status_code=400, detail="Mật khẩu hiện tại không chính xác.")

    current_user.MatKhau_Hash = hash_password(payload.mat_khau_moi)
    log = NhatKyHeThong(
        MaNguoiDung=current_user.MaNguoiDung,
        HanhDong="DOI_MAT_KHAU",
        DoiTuongTacDong=f"NguoiDung#{current_user.MaNguoiDung}",
    )
    db.add(log)
    db.commit()
    return MessageResponse(message="Đổi mật khẩu thành công!")


@router.get(
    "/notifications",
    summary="Thông báo nhanh cho Top Navigation Bar",
)
def lay_thong_bao_nhanh(
    current_user: NguoiDung = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Trả về số phiếu cần xem lại/lỗi và (nếu là Admin) số tài khoản chờ duyệt."""
    issue_statuses = [TrangThaiPhieuEnum.CAN_XEM_LAI, TrangThaiPhieuEnum.XU_LY_LOI]
    issue_query = (
        db.query(PhieuTraLoi)
        .options(
            joinedload(PhieuTraLoi.de_thi),
            joinedload(PhieuTraLoi.lop),
            joinedload(PhieuTraLoi.hoc_sinh),
        )
        .filter(
            PhieuTraLoi.MaNguoiDung == current_user.MaNguoiDung,
            PhieuTraLoi.TrangThai.in_(issue_statuses),
        )
    )
    can_xem_lai_count = issue_query.count()
    recent_rows = issue_query.order_by(PhieuTraLoi.ThoiGianQuet.desc()).limit(6).all()

    recent_issues = [
        {
            "MaPhieu": p.MaPhieu,
            "TrangThai": p.TrangThai.value,
            "TenDeThi": p.TenDeThi,
            "TenLop": p.TenLop,
            "TenHocSinh": p.TenHocSinh,
            "ThoiGianQuet": p.ThoiGianQuet.isoformat() if p.ThoiGianQuet else None,
        }
        for p in recent_rows
    ]

    cho_duyet_count = 0
    omr_errors_new_count = 0
    if current_user.VaiTro == VaiTroEnum.QUAN_TRI:
        cho_duyet_count = (
            db.query(NguoiDung)
            .filter(NguoiDung.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.CHO_DUYET)
            .count()
        )
        omr_errors_new_count = (
            db.query(BaoLoiOMR)
            .filter(BaoLoiOMR.TrangThai == "MOI")
            .count()
        )

    active_announcements = (
        db.query(ThongBaoHeThong)
        .filter(ThongBaoHeThong.DangHienThi.is_(True))
        .order_by(ThongBaoHeThong.NgayTao.desc())
        .limit(5)
        .all()
    )
    system_announcements = [
        {
            "MaThongBao": tb.MaThongBao,
            "TieuDe": tb.TieuDe,
            "NoiDung": tb.NoiDung,
            "LoaiThongBao": tb.LoaiThongBao,
            "NgayTao": tb.NgayTao.isoformat() if tb.NgayTao else None,
        }
        for tb in active_announcements
    ]

    return {
        "can_xem_lai_count": can_xem_lai_count,
        "cho_duyet_count": cho_duyet_count,
        "omr_errors_new_count": omr_errors_new_count,
        "system_announcements": system_announcements,
        "total_badge": can_xem_lai_count + cho_duyet_count + omr_errors_new_count + len(system_announcements),
        "recent_issues": recent_issues,
    }


@router.get(
    "/search",
    summary="Tìm kiếm nhanh toàn cục (SBD, học sinh, lớp học, đề thi, mã đề, phiếu chấm)",
)
def tim_kiem_toan_cuc(
    q: str = Query(..., min_length=1, max_length=100),
    current_user: NguoiDung = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tra cứu nhanh từ thanh tìm kiếm toàn cục trên Top Navigation Bar."""
    kw = q.strip()
    like_kw = f"%{kw}%"
    is_admin = current_user.VaiTro == VaiTroEnum.QUAN_TRI

    # 1. Lớp học
    lop_q = db.query(Lop).filter(Lop.TenLop.ilike(like_kw))
    if not is_admin:
        lop_q = lop_q.filter(Lop.MaNguoiDung == current_user.MaNguoiDung)
    classes = [
        {"MaLop": c.MaLop, "TenLop": c.TenLop}
        for c in lop_q.order_by(Lop.TenLop.asc()).limit(5).all()
    ]

    # 2. Học sinh (SBD hoặc Họ tên)
    hs_q = (
        db.query(HocSinh)
        .join(Lop, HocSinh.MaLop == Lop.MaLop)
        .options(joinedload(HocSinh.lop))
        .filter(or_(HocSinh.HoTen.ilike(like_kw), HocSinh.SoBaoDanh.ilike(like_kw)))
    )
    if not is_admin:
        hs_q = hs_q.filter(Lop.MaNguoiDung == current_user.MaNguoiDung)
    students = [
        {
            "MaHocSinh": s.MaHocSinh,
            "HoTen": s.HoTen,
            "SoBaoDanh": s.SoBaoDanh,
            "MaLop": s.MaLop,
            "TenLop": s.lop.TenLop if s.lop else None,
        }
        for s in hs_q.order_by(HocSinh.HoTen.asc()).limit(6).all()
    ]

    # 3. Đề thi & Mã đề
    exam_q = db.query(DeThi).filter(DeThi.TenDeThi.ilike(like_kw))
    if not is_admin:
        exam_q = exam_q.filter(DeThi.MaNguoiDung == current_user.MaNguoiDung)
    exams = [
        {"MaDeThi": ex.MaDeThi, "TenDeThi": ex.TenDeThi, "SoCau": ex.SoCau}
        for ex in exam_q.order_by(DeThi.NgayTao.desc()).limit(5).all()
    ]

    # Tìm theo số hiệu mã đề nếu chưa đủ
    ma_de_q = (
        db.query(MaDe)
        .join(DeThi, MaDe.MaDeThi == DeThi.MaDeThi)
        .options(joinedload(MaDe.de_thi))
        .filter(MaDe.SoHieuMaDe.ilike(like_kw))
    )
    if not is_admin:
        ma_de_q = ma_de_q.filter(DeThi.MaNguoiDung == current_user.MaNguoiDung)
    ma_de_items = [
        {
            "MaMaDe": md.MaMaDe,
            "SoHieuMaDe": md.SoHieuMaDe,
            "MaDeThi": md.MaDeThi,
            "TenDeThi": md.de_thi.TenDeThi if md.de_thi else None,
        }
        for md in ma_de_q.limit(5).all()
    ]

    # 4. Phiếu bài thi đã chấm (theo #MaPhieu hoặc tên/SBD học sinh)
    phieu_q = (
        db.query(PhieuTraLoi)
        .outerjoin(HocSinh, PhieuTraLoi.MaHocSinh == HocSinh.MaHocSinh)
        .options(
            joinedload(PhieuTraLoi.hoc_sinh),
            joinedload(PhieuTraLoi.de_thi),
            joinedload(PhieuTraLoi.ket_qua),
        )
        .filter(PhieuTraLoi.MaNguoiDung == current_user.MaNguoiDung)
    )
    clean_num = kw.lstrip("#")
    if clean_num.isdigit():
        phieu_q = phieu_q.filter(
            or_(
                PhieuTraLoi.MaPhieu == int(clean_num),
                HocSinh.SoBaoDanh.ilike(like_kw),
            )
        )
    else:
        phieu_q = phieu_q.filter(
            or_(
                HocSinh.HoTen.ilike(like_kw),
                HocSinh.SoBaoDanh.ilike(like_kw),
            )
        )
    sheets = [
        {
            "MaPhieu": p.MaPhieu,
            "TenHocSinh": p.TenHocSinh,
            "SoBaoDanh": p.SoBaoDanh,
            "TenDeThi": p.TenDeThi,
            "Diem": p.ket_qua.Diem if p.ket_qua else None,
            "TrangThai": p.TrangThai.value,
        }
        for p in phieu_q.order_by(PhieuTraLoi.ThoiGianQuet.desc()).limit(5).all()
    ]

    return {
        "students": students,
        "classes": classes,
        "exams": exams,
        "ma_de": ma_de_items,
        "sheets": sheets,
    }


@router.get("/han-muc-cua-toi", summary="Xem mức sử dụng hạn mức (Quota) cá nhân của giáo viên")
def get_my_quota(
    current_user: NguoiDung = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now_utc = datetime.now(timezone.utc)
    month_start = datetime(now_utc.year, now_utc.month, 1, tzinfo=timezone.utc)

    da_dung_lop = (
        db.query(func.count(Lop.MaLop))
        .filter(Lop.MaNguoiDung == current_user.MaNguoiDung)
        .scalar() or 0
    )
    tong_hoc_sinh = (
        db.query(func.count(HocSinh.MaHocSinh))
        .join(Lop, Lop.MaLop == HocSinh.MaLop)
        .filter(Lop.MaNguoiDung == current_user.MaNguoiDung)
        .scalar() or 0
    )
    da_dung_cau_hoi = (
        db.query(func.count(CauHoiNganHang.MaCauHoiNH))
        .filter(CauHoiNganHang.MaNguoiTao == current_user.MaNguoiDung)
        .scalar() or 0
    )
    tong_de_thi = (
        db.query(func.count(DeThi.MaDeThi))
        .filter(DeThi.MaNguoiDung == current_user.MaNguoiDung)
        .scalar() or 0
    )
    da_dung_luot_cham_thang = (
        db.query(func.count(PhieuTraLoi.MaPhieu))
        .filter(
            PhieuTraLoi.MaNguoiDung == current_user.MaNguoiDung,
            PhieuTraLoi.ThoiGianQuet >= month_start,
        )
        .scalar() or 0
    )
    tong_phieu_da_cham = (
        db.query(func.count(PhieuTraLoi.MaPhieu))
        .filter(PhieuTraLoi.MaNguoiDung == current_user.MaNguoiDung)
        .scalar() or 0
    )

    gl = current_user.GioiHanLop or 10
    gch = current_user.GioiHanCauHoi or 500
    gcm = current_user.GioiHanLuotChamThang or 1000

    return {
        "MaNguoiDung": current_user.MaNguoiDung,
        "HoTen": current_user.HoTen,
        "TenDangNhap": current_user.TenDangNhap,
        "Email": current_user.Email,
        "NgayTao": current_user.NgayTao,
        "TrangThaiTaiKhoan": (
            current_user.TrangThaiTaiKhoan.value
            if hasattr(current_user.TrangThaiTaiKhoan, "value")
            else str(current_user.TrangThaiTaiKhoan)
        ),
        "da_dung_lop": da_dung_lop,
        "gioi_han_lop": gl,
        "pct_lop": round((da_dung_lop / gl) * 100, 1) if gl > 0 else 0.0,
        "da_dung_cau_hoi": da_dung_cau_hoi,
        "gioi_han_cau_hoi": gch,
        "pct_cau_hoi": round((da_dung_cau_hoi / gch) * 100, 1) if gch > 0 else 0.0,
        "da_dung_luot_cham_thang": da_dung_luot_cham_thang,
        "gioi_han_luot_cham_thang": gcm,
        "pct_cham_thang": round((da_dung_luot_cham_thang / gcm) * 100, 1) if gcm > 0 else 0.0,
        "tong_hoc_sinh": tong_hoc_sinh,
        "tong_de_thi": tong_de_thi,
        "tong_phieu_da_cham": tong_phieu_da_cham,
    }
