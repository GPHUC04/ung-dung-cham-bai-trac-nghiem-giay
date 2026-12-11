"""
api/v1/admin.py — API quản trị hệ thống (AD-01 đến AD-05)
Endpoints:
- GET  /admin/tai-khoan          — Danh sách tài khoản (lọc theo trạng thái)
- POST /admin/tai-khoan/{id}/phe-duyet  — Phê duyệt tài khoản
- POST /admin/tai-khoan/{id}/tu-choi   — Từ chối tài khoản
- POST /admin/tai-khoan/{id}/khoa      — Khóa tài khoản
- POST /admin/tai-khoan/{id}/mo-khoa   — Mở khóa tài khoản
- GET  /admin/nhat-ky            — Xem nhật ký hệ thống (AD-05)
"""
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from pathlib import Path
import csv
import io
import os
import re
import secrets
import string

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import hash_password
from app.models.nguoidung import (
    NguoiDung, NhatKyHeThong,
    TrangThaiTaiKhoanEnum, VaiTroEnum, PhanCongDuyetMon
)
from app.models.support import CauHinhHeThong, BaoLoiOMR
from app.models.omr_template import MauPhieuOMR
from app.models.danhmuc import DanhMucChung, LoaiDanhMucEnum
from app.models.lophoc import Lop, HocSinh
from app.models.nganhang import CauHoiNganHang, ChuDe, MucDoNhanThucEnum
from app.models.dethi import DeThi, MaDe
from app.models.chambai import PhieuTraLoi, TrangThaiPhieuEnum, KetQua
from app.schemas.auth import NguoiDungPublic, MessageResponse, PhanCongDuyetMonRequest, MonDuyetItem
from app.api.v1.deps import require_quan_tri
from app.api.v1.danhmuc import resolve_danh_muc

router = APIRouter(prefix="/admin", tags=["👑 Quản trị"])


class NguoiThucHienLog(BaseModel):
    MaNguoiDung: int
    HoTen: str
    TenDangNhap: str
    Email: Optional[str] = None
    VaiTro: str

    model_config = ConfigDict(from_attributes=True)


class DoiTuongChiTiet(BaseModel):
    LoaiDoiTuong: str  # 'NGUOI_DUNG' | 'CAU_HOI' | 'KHAC'
    Id: Optional[int] = None
    HoTen: Optional[str] = None
    TenDangNhap: Optional[str] = None
    Email: Optional[str] = None
    VaiTro: Optional[str] = None
    MoTa: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class NhatKyPublic(BaseModel):
    MaNhatKy: int
    MaNguoiDung: Optional[int] = None
    HanhDong: str
    DoiTuongTacDong: Optional[str] = None
    ThoiGian: datetime
    NguoiThucHien: Optional[NguoiThucHienLog] = None
    ThongTinDoiTuong: Optional[DoiTuongChiTiet] = None

    model_config = ConfigDict(from_attributes=True)


def _ghi_nhat_ky(db: Session, ma_nguoi_dung: int, hanh_dong: str, doi_tuong: str):
    """Helper ghi nhật ký hệ thống"""
    log = NhatKyHeThong(
        MaNguoiDung=ma_nguoi_dung,
        HanhDong=hanh_dong,
        DoiTuongTacDong=doi_tuong,
    )
    db.add(log)


@router.get(
    "/tai-khoan",
    response_model=List[NguoiDungPublic],
    summary="Danh sách tài khoản giáo viên kèm mức sử dụng & hạn mức (AD-01)",
)
def lay_danh_sach_tai_khoan(
    trang_thai: Optional[TrangThaiTaiKhoanEnum] = Query(
        None, description="Lọc theo trạng thái: CHO_DUYET, DA_KICH_HOAT, BI_KHOA, BI_TU_CHOI"
    ),
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    query = db.query(NguoiDung).filter(NguoiDung.VaiTro == VaiTroEnum.GIAO_VIEN)
    if trang_thai:
        query = query.filter(NguoiDung.TrangThaiTaiKhoan == trang_thai)
    users = query.order_by(NguoiDung.MaNguoiDung.desc()).all()

    now_utc = datetime.now(timezone.utc)
    month_start = datetime(now_utc.year, now_utc.month, 1, tzinfo=timezone.utc)

    lop_map = {
        uid: cnt
        for uid, cnt in db.query(Lop.MaNguoiDung, func.count(Lop.MaLop)).group_by(Lop.MaNguoiDung).all()
        if uid is not None
    }
    ch_map = {
        uid: cnt
        for uid, cnt in db.query(CauHoiNganHang.MaNguoiTao, func.count(CauHoiNganHang.MaCauHoiNH))
        .group_by(CauHoiNganHang.MaNguoiTao)
        .all()
        if uid is not None
    }
    phieu_thang_map = {
        uid: cnt
        for uid, cnt in db.query(PhieuTraLoi.MaNguoiDung, func.count(PhieuTraLoi.MaPhieu))
        .filter(PhieuTraLoi.ThoiGianQuet >= month_start)
        .group_by(PhieuTraLoi.MaNguoiDung)
        .all()
        if uid is not None
    }

    result = []
    for u in users:
        user_dto = NguoiDungPublic.model_validate(u)
        user_dto.da_dung_lop = lop_map.get(u.MaNguoiDung, 0)
        user_dto.da_dung_cau_hoi = ch_map.get(u.MaNguoiDung, 0)
        user_dto.da_dung_luot_cham_thang = phieu_thang_map.get(u.MaNguoiDung, 0)
        user_dto.cac_mon_duyet = [
            MonDuyetItem(MaDanhMuc=pc.mon_hoc.MaDanhMuc, TenDanhMuc=pc.mon_hoc.TenDanhMuc)
            for pc in u.mon_duyet_list if pc.mon_hoc
        ]
        result.append(user_dto)
    return result


class TaoTaiKhoanAdminRequest(BaseModel):
    ho_ten: str = Field(..., min_length=2, max_length=100)
    ten_dang_nhap: str = Field(..., min_length=3, max_length=50)
    mat_khau: str = Field(..., min_length=6, max_length=100)
    email: Optional[str] = None
    gioi_han_lop: int = Field(10, ge=1, le=500)
    gioi_han_cau_hoi: int = Field(500, ge=10, le=100000)
    gioi_han_luot_cham_thang: int = Field(1000, ge=10, le=500000)


class ResetMatKhauAdminRequest(BaseModel):
    mat_khau_moi: Optional[str] = Field(None, description="Để trống nếu muốn hệ thống tự sinh mật khẩu tạm 8 ký tự")


class CapNhatHanMucRequest(BaseModel):
    gioi_han_lop: int = Field(..., ge=1, le=500)
    gioi_han_cau_hoi: int = Field(..., ge=10, le=100000)
    gioi_han_luot_cham_thang: int = Field(..., ge=10, le=500000)


@router.post(
    "/tai-khoan",
    response_model=NguoiDungPublic,
    status_code=status.HTTP_201_CREATED,
    summary="Admin tạo tài khoản giáo viên mới (kích hoạt ngay kèm hạn mức)",
)
def tao_tai_khoan_boi_admin(
    payload: TaoTaiKhoanAdminRequest,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    uname = payload.ten_dang_nhap.strip().lower()
    if db.query(NguoiDung).filter(NguoiDung.TenDangNhap == uname).first():
        raise HTTPException(status_code=409, detail=f"Tên đăng nhập '{uname}' đã tồn tại.")

    email_clean = payload.email.strip() if payload.email and payload.email.strip() else None
    if email_clean and db.query(NguoiDung).filter(NguoiDung.Email == email_clean).first():
        raise HTTPException(status_code=409, detail="Email này đã được sử dụng.")

    new_user = NguoiDung(
        HoTen=payload.ho_ten.strip(),
        TenDangNhap=uname,
        MatKhau_Hash=hash_password(payload.mat_khau),
        VaiTro=VaiTroEnum.GIAO_VIEN,
        TrangThaiTaiKhoan=TrangThaiTaiKhoanEnum.DA_KICH_HOAT,
        Email=email_clean,
        GioiHanLop=payload.gioi_han_lop,
        GioiHanCauHoi=payload.gioi_han_cau_hoi,
        GioiHanLuotChamThang=payload.gioi_han_luot_cham_thang,
    )
    db.add(new_user)
    db.flush()
    _ghi_nhat_ky(db, current_admin.MaNguoiDung, "TAO_TAI_KHOAN_BOI_ADMIN", f"NguoiDung#{new_user.MaNguoiDung}")
    db.commit()
    db.refresh(new_user)
    return NguoiDungPublic.model_validate(new_user)


@router.post(
    "/tai-khoan/{ma_nguoi_dung}/dat-lai-mat-khau",
    summary="Admin đặt lại mật khẩu / cấp mật khẩu tạm cho giáo viên",
)
def dat_lai_mat_khau_giao_vien(
    ma_nguoi_dung: int,
    payload: ResetMatKhauAdminRequest,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    user = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == ma_nguoi_dung).first()
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")
    if user.VaiTro == VaiTroEnum.QUAN_TRI and user.MaNguoiDung != current_admin.MaNguoiDung:
        raise HTTPException(status_code=400, detail="Không thể đặt lại mật khẩu của quản trị viên khác.")

    raw_pw = (payload.mat_khau_moi or "").strip()
    if raw_pw:
        if len(raw_pw) < 6:
            raise HTTPException(status_code=400, detail="Mật khẩu mới phải có ít nhất 6 ký tự.")
    else:
        alphabet = string.ascii_letters + string.digits
        raw_pw = "".join(secrets.choice(alphabet) for _ in range(8))

    user.MatKhau_Hash = hash_password(raw_pw)
    _ghi_nhat_ky(db, current_admin.MaNguoiDung, "DAT_LAI_MAT_KHAU", f"NguoiDung#{ma_nguoi_dung}")
    db.commit()

    return {
        "success": True,
        "message": f"Đã đặt lại mật khẩu cho tài khoản @{user.TenDangNhap}.",
        "ten_dang_nhap": user.TenDangNhap,
        "ho_ten": user.HoTen,
        "mat_khau_tam": raw_pw,
    }


@router.put(
    "/tai-khoan/{ma_nguoi_dung}/han-muc",
    response_model=NguoiDungPublic,
    summary="Cập nhật hạn mức (Quota) tài nguyên cho giáo viên",
)
def cap_nhat_han_muc_giao_vien(
    ma_nguoi_dung: int,
    payload: CapNhatHanMucRequest,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    user = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == ma_nguoi_dung).first()
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")
    if user.VaiTro == VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=400, detail="Tài khoản Admin không áp dụng hạn mức.")

    user.GioiHanLop = payload.gioi_han_lop
    user.GioiHanCauHoi = payload.gioi_han_cau_hoi
    user.GioiHanLuotChamThang = payload.gioi_han_luot_cham_thang
    _ghi_nhat_ky(
        db,
        current_admin.MaNguoiDung,
        "CAP_NHAT_HAN_MUC",
        f"NguoiDung#{ma_nguoi_dung} | Lop:{payload.gioi_han_lop},CH:{payload.gioi_han_cau_hoi},OMR:{payload.gioi_han_luot_cham_thang}",
    )
    db.commit()
    db.refresh(user)
    return NguoiDungPublic.model_validate(user)


def _doi_trang_thai(
    ma_nguoi_dung: int,
    trang_thai_moi: TrangThaiTaiKhoanEnum,
    hanh_dong: str,
    current_admin: NguoiDung,
    db: Session,
    thong_bao: str,
) -> MessageResponse:
    """Helper chung cho các thao tác thay đổi trạng thái tài khoản"""
    user = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == ma_nguoi_dung).first()
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản")
    if user.VaiTro == VaiTroEnum.QUAN_TRI:
        raise HTTPException(status_code=400, detail="Không thể thay đổi trạng thái tài khoản admin")

    user.TrangThaiTaiKhoan = trang_thai_moi
    _ghi_nhat_ky(db, current_admin.MaNguoiDung, hanh_dong, f"NguoiDung#{ma_nguoi_dung}")
    db.commit()
    return MessageResponse(message=thong_bao)


@router.post(
    "/tai-khoan/{ma_nguoi_dung}/phe-duyet",
    response_model=MessageResponse,
    summary="Phê duyệt tài khoản giáo viên (AD-01)",
)
def phe_duyet_tai_khoan(
    ma_nguoi_dung: int,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    return _doi_trang_thai(
        ma_nguoi_dung, TrangThaiTaiKhoanEnum.DA_KICH_HOAT,
        "PHE_DUYET_TAI_KHOAN", current_admin, db,
        "Tài khoản đã được phê duyệt. Giáo viên có thể đăng nhập."
    )


@router.post(
    "/tai-khoan/{ma_nguoi_dung}/tu-choi",
    response_model=MessageResponse,
    summary="Từ chối đăng ký tài khoản (AD-01)",
)
def tu_choi_tai_khoan(
    ma_nguoi_dung: int,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    return _doi_trang_thai(
        ma_nguoi_dung, TrangThaiTaiKhoanEnum.BI_TU_CHOI,
        "TU_CHOI_TAI_KHOAN", current_admin, db,
        "Đã từ chối đăng ký tài khoản."
    )


@router.post(
    "/tai-khoan/{ma_nguoi_dung}/khoa",
    response_model=MessageResponse,
    summary="Khóa tài khoản đang hoạt động (AD-01)",
)
def khoa_tai_khoan(
    ma_nguoi_dung: int,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    # Lưu ý: token hiện tại của user sẽ bị từ chối ở deps.get_current_user khi họ gọi API tiếp theo
    return _doi_trang_thai(
        ma_nguoi_dung, TrangThaiTaiKhoanEnum.BI_KHOA,
        "KHOA_TAI_KHOAN", current_admin, db,
        "Tài khoản đã bị khóa. Mọi phiên đăng nhập sẽ bị từ chối ở lần gọi API tiếp theo."
    )


@router.post(
    "/tai-khoan/{ma_nguoi_dung}/mo-khoa",
    response_model=MessageResponse,
    summary="Mở khóa tài khoản (AD-01)",
)
def mo_khoa_tai_khoan(
    ma_nguoi_dung: int,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    return _doi_trang_thai(
        ma_nguoi_dung, TrangThaiTaiKhoanEnum.DA_KICH_HOAT,
        "MO_KHOA_TAI_KHOAN", current_admin, db,
        "Tài khoản đã được mở khóa."
    )


@router.put(
    "/tai-khoan/{ma_nguoi_dung}/phan-cong-mon",
    response_model=MessageResponse,
    summary="Phân công chuyên môn duyệt câu hỏi theo môn học (AD-02 / AD-04)",
)
def phan_cong_mon_duyet(
    ma_nguoi_dung: int,
    payload: PhanCongDuyetMonRequest,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    """
    Gán danh sách môn học mà giáo viên này có thẩm quyền kiểm duyệt câu hỏi.
    Chỉ Admin mới có quyền phân công.
    """
    user = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == ma_nguoi_dung).first()
    if not user:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản giáo viên")

    # Xóa các phân công cũ của giáo viên này
    db.query(PhanCongDuyetMon).filter(PhanCongDuyetMon.MaNguoiDung == ma_nguoi_dung).delete()

    # Thêm các phân công môn mới
    if payload.danh_sach_ma_mon:
        # Kiểm tra tính hợp lệ của các môn học gửi lên
        mon_hocs = (
            db.query(DanhMucChung)
            .filter(
                DanhMucChung.MaDanhMuc.in_(payload.danh_sach_ma_mon),
                DanhMucChung.LoaiDanhMuc == LoaiDanhMucEnum.MON_HOC
            )
            .all()
        )
        valid_mon_ids = {m.MaDanhMuc for m in mon_hocs}

        for mon_id in payload.danh_sach_ma_mon:
            if mon_id in valid_mon_ids:
                db.add(PhanCongDuyetMon(MaNguoiDung=ma_nguoi_dung, MaDanhMuc=mon_id))

    _ghi_nhat_ky(
        db, current_admin.MaNguoiDung, "PHAN_CONG_DUYET_MON",
        f"NguoiDung#{ma_nguoi_dung}: {payload.danh_sach_ma_mon}"
    )
    db.commit()
    return MessageResponse(message=f"Đã cập nhật phân công môn duyệt cho giáo viên {user.HoTen}.")



@router.get(
    "/nhat-ky",
    response_model=List[NhatKyPublic],
    summary="Xem nhật ký hệ thống (AD-05)",
)
def xem_nhat_ky(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    hanh_dong: Optional[str] = Query(None, description="Lọc theo loại hành động"),
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    query = (
        db.query(NhatKyHeThong)
        .options(joinedload(NhatKyHeThong.nguoi_dung))
        .order_by(NhatKyHeThong.ThoiGian.desc())
    )
    if hanh_dong:
        query = query.filter(NhatKyHeThong.HanhDong.ilike(f"%{hanh_dong}%"))
    logs = query.offset(skip).limit(limit).all()

    # Thu thập tất cả ID người dùng xuất hiện trong DoiTuongTacDong để batch query
    target_user_ids = set()
    for log in logs:
        if log.DoiTuongTacDong:
            match = re.search(r"NguoiDung#(\d+)", log.DoiTuongTacDong)
            if match:
                target_user_ids.add(int(match.group(1)))

    target_users_map = {}
    if target_user_ids:
        target_users = (
            db.query(NguoiDung)
            .filter(NguoiDung.MaNguoiDung.in_(target_user_ids))
            .all()
        )
        target_users_map = {u.MaNguoiDung: u for u in target_users}

    results = []
    for log in logs:
        # 1. Người thực hiện
        nguoi_thuc_hien = None
        if log.nguoi_dung:
            vai_tro_val = (
                log.nguoi_dung.VaiTro.value
                if hasattr(log.nguoi_dung.VaiTro, "value")
                else str(log.nguoi_dung.VaiTro)
            )
            nguoi_thuc_hien = NguoiThucHienLog(
                MaNguoiDung=log.nguoi_dung.MaNguoiDung,
                HoTen=log.nguoi_dung.HoTen,
                TenDangNhap=log.nguoi_dung.TenDangNhap,
                Email=log.nguoi_dung.Email,
                VaiTro=vai_tro_val,
            )

        # 2. Đối tượng tác động dạng người dùng/thực thể
        thong_tin_doi_tuong = None
        if log.DoiTuongTacDong:
            nd_match = re.search(r"NguoiDung#(\d+)(.*)", log.DoiTuongTacDong)
            if nd_match:
                t_id = int(nd_match.group(1))
                extra_text = nd_match.group(2).strip().lstrip(":").strip()
                t_user = target_users_map.get(t_id)
                if t_user:
                    t_vai_tro = (
                        t_user.VaiTro.value
                        if hasattr(t_user.VaiTro, "value")
                        else str(t_user.VaiTro)
                    )
                    thong_tin_doi_tuong = DoiTuongChiTiet(
                        LoaiDoiTuong="NGUOI_DUNG",
                        Id=t_id,
                        HoTen=t_user.HoTen,
                        TenDangNhap=t_user.TenDangNhap,
                        Email=t_user.Email,
                        VaiTro=t_vai_tro,
                        MoTa=extra_text or None,
                    )
                else:
                    thong_tin_doi_tuong = DoiTuongChiTiet(
                        LoaiDoiTuong="NGUOI_DUNG",
                        Id=t_id,
                        HoTen=f"Tài khoản #{t_id}",
                        MoTa=extra_text or None,
                    )
            else:
                ch_match = re.search(r"CauHoi#(\d+)(.*)", log.DoiTuongTacDong)
                if ch_match:
                    ch_id = int(ch_match.group(1))
                    ch_note = ch_match.group(2).strip().lstrip("|").strip()
                    thong_tin_doi_tuong = DoiTuongChiTiet(
                        LoaiDoiTuong="CAU_HOI",
                        Id=ch_id,
                        MoTa=ch_note or None,
                    )
                else:
                    thong_tin_doi_tuong = DoiTuongChiTiet(
                        LoaiDoiTuong="KHAC",
                        MoTa=log.DoiTuongTacDong,
                    )

        results.append(
            NhatKyPublic(
                MaNhatKy=log.MaNhatKy,
                MaNguoiDung=log.MaNguoiDung,
                HanhDong=log.HanhDong,
                DoiTuongTacDong=log.DoiTuongTacDong,
                ThoiGian=log.ThoiGian,
                NguoiThucHien=nguoi_thuc_hien,
                ThongTinDoiTuong=thong_tin_doi_tuong,
            )
        )

    return results


def _tinh_dung_luong_he_thong() -> dict:
    """Đo dung lượng thực tế của thư mục lưu trữ ảnh OMR (storage/) và file cơ sở dữ liệu."""
    backend_root = Path(__file__).resolve().parents[3]
    storage_dir = backend_root / "storage"
    db_file = backend_root / "cham_bai.db"

    total_img_bytes = 0
    total_img_files = 0
    if storage_dir.exists():
        for root, _, files in os.walk(storage_dir):
            for fname in files:
                fpath = Path(root) / fname
                try:
                    total_img_bytes += fpath.stat().st_size
                    total_img_files += 1
                except OSError:
                    pass

    db_bytes = 0
    if db_file.exists():
        try:
            db_bytes = db_file.stat().st_size
        except OSError:
            pass

    return {
        "so_tep_anh": total_img_files,
        "dung_luong_anh_mb": round(total_img_bytes / (1024 * 1024), 2),
        "dung_luong_db_mb": round(db_bytes / (1024 * 1024), 2),
        "tong_dung_luong_mb": round((total_img_bytes + db_bytes) / (1024 * 1024), 2),
    }


@router.get(
    "/thong-ke-he-thong",
    summary="Tổng quan vận hành toàn hệ thống dành cho Admin",
)
def thong_ke_he_thong(
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    """Trả về số liệu sức khỏe nền tảng: tài khoản, lưu lượng OMR 7 ngày, dung lượng ổ cứng, cảnh báo bảo mật."""
    teachers = db.query(NguoiDung).filter(NguoiDung.VaiTro == VaiTroEnum.GIAO_VIEN).all()
    tai_khoan = {
        "tong": len(teachers),
        "hoat_dong": sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.DA_KICH_HOAT),
        "cho_duyet": sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.CHO_DUYET),
        "bi_khoa": sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_KHOA),
        "bi_tu_choi": sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_TU_CHOI),
    }

    tong_lop = db.query(func.count(Lop.MaLop)).scalar() or 0
    tong_hs = db.query(func.count(HocSinh.MaHocSinh)).scalar() or 0
    tong_cau_hoi = db.query(func.count(CauHoiNganHang.MaCauHoiNH)).scalar() or 0
    tong_de_thi = db.query(func.count(DeThi.MaDeThi)).scalar() or 0
    tong_ma_de = db.query(func.count(MaDe.MaMaDe)).scalar() or 0
    tong_phieu = db.query(func.count(PhieuTraLoi.MaPhieu)).scalar() or 0
    phieu_can_xem_lai = (
        db.query(func.count(PhieuTraLoi.MaPhieu))
        .filter(PhieuTraLoi.TrangThai == TrangThaiPhieuEnum.CAN_XEM_LAI)
        .scalar() or 0
    )
    ty_le_chinh_xac_omr = (
        round(((tong_phieu - phieu_can_xem_lai) / tong_phieu) * 100, 1)
        if tong_phieu > 0
        else 100.0
    )

    # Thống kê theo từng giáo viên (Top 6 sử dụng tài nguyên nhiều nhất)
    lop_by_gv = {
        uid: cnt
        for uid, cnt in db.query(Lop.MaNguoiDung, func.count(Lop.MaLop)).group_by(Lop.MaNguoiDung).all()
        if uid is not None
    }
    cau_hoi_by_gv = {
        uid: cnt
        for uid, cnt in db.query(CauHoiNganHang.MaNguoiTao, func.count(CauHoiNganHang.MaCauHoiNH))
        .group_by(CauHoiNganHang.MaNguoiTao)
        .all()
        if uid is not None
    }
    de_by_gv = {
        uid: cnt
        for uid, cnt in db.query(DeThi.MaNguoiDung, func.count(DeThi.MaDeThi)).group_by(DeThi.MaNguoiDung).all()
        if uid is not None
    }
    phieu_by_gv = {
        uid: cnt
        for uid, cnt in db.query(PhieuTraLoi.MaNguoiDung, func.count(PhieuTraLoi.MaPhieu))
        .group_by(PhieuTraLoi.MaNguoiDung)
        .all()
        if uid is not None
    }

    top_giao_vien = []
    for u in teachers:
        so_lop = lop_by_gv.get(u.MaNguoiDung, 0)
        so_cau_hoi = cau_hoi_by_gv.get(u.MaNguoiDung, 0)
        so_de = de_by_gv.get(u.MaNguoiDung, 0)
        so_phieu = phieu_by_gv.get(u.MaNguoiDung, 0)
        top_giao_vien.append({
            "MaNguoiDung": u.MaNguoiDung,
            "HoTen": u.HoTen,
            "TenDangNhap": u.TenDangNhap,
            "TrangThaiTaiKhoan": u.TrangThaiTaiKhoan.value if hasattr(u.TrangThaiTaiKhoan, "value") else str(u.TrangThaiTaiKhoan),
            "so_lop": so_lop,
            "so_cau_hoi": so_cau_hoi,
            "so_de_thi": so_de,
            "so_phieu_cham": so_phieu,
            "tong_hoat_dong": so_lop * 2 + so_de * 2 + so_phieu + (so_cau_hoi // 10),
        })
    top_giao_vien.sort(key=lambda x: x["tong_hoat_dong"], reverse=True)

    now_utc = datetime.now(timezone.utc)
    cutoff_24h = now_utc - timedelta(hours=24)
    cutoff_7d = now_utc - timedelta(days=7)

    logs_24h = (
        db.query(func.count(NhatKyHeThong.MaNhatKy))
        .filter(NhatKyHeThong.ThoiGian >= cutoff_24h)
        .scalar() or 0
    )
    logs_7d = (
        db.query(func.count(NhatKyHeThong.MaNhatKy))
        .filter(NhatKyHeThong.ThoiGian >= cutoff_7d)
        .scalar() or 0
    )
    dang_nhap_sai_24h = (
        db.query(func.count(NhatKyHeThong.MaNhatKy))
        .filter(
            NhatKyHeThong.HanhDong == "DANG_NHAP_THAT_BAI",
            NhatKyHeThong.ThoiGian >= cutoff_24h,
        )
        .scalar() or 0
    )

    # Phát hiện tài khoản gọi chấm OMR tần suất cao bất thường trong 24h (> 300 bài/24h)
    high_vol_rows = (
        db.query(PhieuTraLoi.MaNguoiDung, func.count(PhieuTraLoi.MaPhieu))
        .filter(PhieuTraLoi.ThoiGianQuet >= cutoff_24h)
        .group_by(PhieuTraLoi.MaNguoiDung)
        .all()
    )
    tai_khoan_cham_nhieu_24h = sum(1 for _, cnt in high_vol_rows if cnt > 300)

    # Biểu đồ lưu lượng chấm OMR 7 ngày gần nhất
    start_7d_date = (now_utc - timedelta(days=6)).date()
    recent_sheets = (
        db.query(PhieuTraLoi.ThoiGianQuet, PhieuTraLoi.TrangThai)
        .filter(PhieuTraLoi.ThoiGianQuet >= datetime.combine(start_7d_date, datetime.min.time(), tzinfo=timezone.utc))
        .all()
    )
    day_buckets = {
        (start_7d_date + timedelta(days=i)): {"tong_phieu": 0, "phieu_loi": 0}
        for i in range(7)
    }
    for ts, st in recent_sheets:
        if not ts:
            continue
        d_key = ts.astimezone(timezone.utc).date() if ts.tzinfo else ts.date()
        if d_key in day_buckets:
            day_buckets[d_key]["tong_phieu"] += 1
            if st == TrangThaiPhieuEnum.CAN_XEM_LAI:
                day_buckets[d_key]["phieu_loi"] += 1

    luu_luong_7_ngay = [
        {
            "ngay": d.strftime("%d/%m"),
            "tong_phieu": vals["tong_phieu"],
            "phieu_loi": vals["phieu_loi"],
        }
        for d, vals in day_buckets.items()
    ]

    return {
        "tai_khoan": tai_khoan,
        "tai_nguyen": {
            "tong_lop_hoc": tong_lop,
            "tong_hoc_sinh": tong_hs,
            "tong_cau_hoi": tong_cau_hoi,
            "tong_de_thi": tong_de_thi,
            "tong_ma_de": tong_ma_de,
            "tong_phieu_da_cham": tong_phieu,
            "phieu_can_xem_lai": phieu_can_xem_lai,
            "ty_le_chinh_xac_omr": ty_le_chinh_xac_omr,
        },
        "dung_luong": _tinh_dung_luong_he_thong(),
        "canh_bao": {
            "dang_nhap_sai_24h": dang_nhap_sai_24h,
            "tai_khoan_cham_nhieu_24h": tai_khoan_cham_nhieu_24h,
            "phieu_can_xem_lai": phieu_can_xem_lai,
        },
        "luu_luong_7_ngay": luu_luong_7_ngay,
        "top_giao_vien": top_giao_vien[:6],
        "hoat_dong": {
            "trong_24h": logs_24h,
            "trong_7_ngay": logs_7d,
        },
    }


class CauHinhHeThongPayload(BaseModel):
    cho_phep_dang_ky: bool = True
    tu_dong_kich_hoat: bool = True
    quota_mac_dinh_lop: int = Field(10, ge=1, le=500)
    quota_mac_dinh_cau_hoi: int = Field(500, ge=10, le=100000)
    quota_mac_dinh_omr_thang: int = Field(1000, ge=10, le=500000)


@router.get("/cau-hinh", summary="Lấy cấu hình vận hành hệ thống")
def lay_cau_hinh_he_thong(
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    rows = {r.Khoa: r.GiaTri for r in db.query(CauHinhHeThong).all()}
    return {
        "cho_phep_dang_ky": rows.get("cho_phep_dang_ky", "true").lower() != "false",
        "tu_dong_kich_hoat": rows.get("tu_dong_kich_hoat", "true").lower() != "false",
        "quota_mac_dinh_lop": int(rows.get("quota_mac_dinh_lop", "10")),
        "quota_mac_dinh_cau_hoi": int(rows.get("quota_mac_dinh_cau_hoi", "500")),
        "quota_mac_dinh_omr_thang": int(rows.get("quota_mac_dinh_omr_thang", "1000")),
    }


@router.put("/cau-hinh", summary="Cập nhật cấu hình vận hành hệ thống")
def cap_nhat_cau_hinh_he_thong(
    payload: CauHinhHeThongPayload,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    updates = {
        "cho_phep_dang_ky": "true" if payload.cho_phep_dang_ky else "false",
        "tu_dong_kich_hoat": "true" if payload.tu_dong_kich_hoat else "false",
        "quota_mac_dinh_lop": str(payload.quota_mac_dinh_lop),
        "quota_mac_dinh_cau_hoi": str(payload.quota_mac_dinh_cau_hoi),
        "quota_mac_dinh_omr_thang": str(payload.quota_mac_dinh_omr_thang),
    }
    for k, v in updates.items():
        row = db.query(CauHinhHeThong).filter(CauHinhHeThong.Khoa == k).first()
        if row:
            row.GiaTri = v
        else:
            db.add(CauHinhHeThong(Khoa=k, GiaTri=v))

    _ghi_nhat_ky(
        db,
        current_admin.MaNguoiDung,
        "CAP_NHAT_CAU_HINH_HE_THONG",
        f"DangKy:{updates['cho_phep_dang_ky']},Auto:{updates['tu_dong_kich_hoat']}",
    )
    db.commit()
    return {"message": "Đã lưu cấu hình hệ thống.", **payload.model_dump()}


@router.get("/nhat-ky/export-csv", summary="Xuất toàn bộ nhật ký hệ thống ra CSV")
def export_nhat_ky_csv(
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    logs = (
        db.query(NhatKyHeThong)
        .options(joinedload(NhatKyHeThong.nguoi_dung))
        .order_by(NhatKyHeThong.ThoiGian.desc())
        .limit(1000)
        .all()
    )
    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(["MaNhatKy", "ThoiGian", "NguoiThucHien", "TenDangNhap", "HanhDong", "DoiTuongTacDong"])
    for lg in logs:
        writer.writerow([
            lg.MaNhatKy,
            lg.ThoiGian.isoformat() if lg.ThoiGian else "",
            lg.nguoi_dung.HoTen if lg.nguoi_dung else f"ID#{lg.MaNguoiDung or ''}",
            lg.nguoi_dung.TenDangNhap if lg.nguoi_dung else "",
            lg.HanhDong,
            lg.DoiTuongTacDong or "",
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="nhat_ky_he_thong.csv"'},
    )


@router.get("/sao-luu-db", summary="Tải bản sao lưu cơ sở dữ liệu SQLite (.db)")
def sao_luu_database(
    current_admin: NguoiDung = Depends(require_quan_tri),
):
    db_file = Path(__file__).resolve().parents[3] / "cham_bai.db"
    if not db_file.exists():
        raise HTTPException(status_code=404, detail="Không tìm thấy tệp cơ sở dữ liệu cham_bai.db.")
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    return FileResponse(
        path=str(db_file),
        media_type="application/octet-stream",
        filename=f"omr_backup_{stamp}.db",
    )


@router.get("/lop-hoc", summary="Admin xem toàn bộ lớp học trên hệ thống")
def admin_list_all_classes(
    q: Optional[str] = Query(None),
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    lops = (
        db.query(Lop)
        .options(joinedload(Lop.giao_vien), joinedload(Lop.khoi_lop))
        .order_by(Lop.MaLop.desc())
        .all()
    )
    hs_counts = {
        ma_lop: cnt
        for ma_lop, cnt in db.query(HocSinh.MaLop, func.count(HocSinh.MaHocSinh))
        .group_by(HocSinh.MaLop)
        .all()
        if ma_lop is not None
    }
    phieu_counts = {
        ma_lop: cnt
        for ma_lop, cnt in db.query(PhieuTraLoi.MaLop, func.count(PhieuTraLoi.MaPhieu))
        .filter(PhieuTraLoi.MaLop.is_not(None))
        .group_by(PhieuTraLoi.MaLop)
        .all()
        if ma_lop is not None
    }

    kw = (q or "").strip().lower()
    results = []
    for lp in lops:
        gv_name = lp.giao_vien.HoTen if lp.giao_vien else f"GV #{lp.MaNguoiDung}"
        gv_user = lp.giao_vien.TenDangNhap if lp.giao_vien else ""
        khoi_name = lp.khoi_lop.TenDanhMuc if lp.khoi_lop else ""
        if kw and kw not in lp.TenLop.lower() and kw not in gv_name.lower() and kw not in gv_user.lower() and kw not in khoi_name.lower():
            continue
        results.append({
            "MaLop": lp.MaLop,
            "TenLop": lp.TenLop,
            "TenKhoiLop": khoi_name,
            "MaNguoiDung": lp.MaNguoiDung,
            "TenGiaoVien": gv_name,
            "TenDangNhap": gv_user,
            "SoHocSinh": hs_counts.get(lp.MaLop, 0),
            "SoPhieuCham": phieu_counts.get(lp.MaLop, 0),
        })
    return results


class AdminUpdateClassRequest(BaseModel):
    TenLop: Optional[str] = Field(None, min_length=1, max_length=50)
    TenKhoiLop: Optional[str] = Field(None, min_length=1, max_length=100)
    MaNguoiDung: Optional[int] = None


@router.put("/lop-hoc/{ma_lop}", summary="Admin chỉnh sửa thông tin lớp học (tên lớp, khối, chuyển giáo viên)")
def admin_update_class(
    ma_lop: int,
    payload: AdminUpdateClassRequest,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    lp = db.query(Lop).filter(Lop.MaLop == ma_lop).first()
    if not lp:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học.")

    if payload.TenLop is not None:
        ten_clean = payload.TenLop.strip()
        if not ten_clean:
            raise HTTPException(status_code=400, detail="Tên lớp không được để trống.")
        lp.TenLop = ten_clean

    if payload.TenKhoiLop is not None and payload.TenKhoiLop.strip():
        khoi = resolve_danh_muc(
            db, current_admin, LoaiDanhMucEnum.KHOI_LOP, ten_dm=payload.TenKhoiLop.strip()
        )
        lp.MaDanhMuc = khoi.MaDanhMuc

    if payload.MaNguoiDung is not None:
        gv = db.query(NguoiDung).filter(NguoiDung.MaNguoiDung == payload.MaNguoiDung).first()
        if not gv:
            raise HTTPException(status_code=400, detail="Giáo viên phụ trách không tồn tại.")
        lp.MaNguoiDung = gv.MaNguoiDung

    _ghi_nhat_ky(db, current_admin.MaNguoiDung, "ADMIN_SUA_LOP_HOC", f"Lop#{ma_lop}: {lp.TenLop}")
    db.commit()
    return {"message": f"Đã cập nhật lớp {lp.TenLop}.", "MaLop": lp.MaLop, "TenLop": lp.TenLop}


@router.delete("/lop-hoc/{ma_lop}", status_code=status.HTTP_204_NO_CONTENT, summary="Admin xóa lớp học")
def admin_delete_class(
    ma_lop: int,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    lp = db.query(Lop).filter(Lop.MaLop == ma_lop).first()
    if not lp:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học.")
    ten = lp.TenLop
    db.delete(lp)
    _ghi_nhat_ky(db, current_admin.MaNguoiDung, "ADMIN_XOA_LOP_HOC", f"Lop#{ma_lop}: {ten}")
    db.commit()


@router.get("/bai-cham", summary="Admin xem toàn bộ bài chấm OMR trên hệ thống")
def admin_list_all_sheets(
    trang_thai: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    limit: int = Query(150, ge=1, le=500),
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    query = (
        db.query(PhieuTraLoi)
        .options(
            joinedload(PhieuTraLoi.giao_vien_cham),
            joinedload(PhieuTraLoi.de_thi),
            joinedload(PhieuTraLoi.lop),
            joinedload(PhieuTraLoi.hoc_sinh),
            joinedload(PhieuTraLoi.ket_qua),
        )
    )
    if trang_thai:
        query = query.filter(PhieuTraLoi.TrangThai == trang_thai)
    sheets = query.order_by(PhieuTraLoi.ThoiGianQuet.desc()).limit(limit).all()

    kw = (q or "").strip().lower()
    results = []
    for p in sheets:
        gv_name = p.giao_vien_cham.HoTen if p.giao_vien_cham else f"GV #{p.MaNguoiDung}"
        ten_de = p.de_thi.TenDeThi if p.de_thi else f"Đề #{p.MaDeThi}"
        ten_lop = p.lop.TenLop if p.lop else "—"
        ten_hs = p.hoc_sinh.HoTen if p.hoc_sinh else "Chưa gán HS"
        if kw and kw not in gv_name.lower() and kw not in ten_de.lower() and kw not in ten_lop.lower() and kw not in ten_hs.lower():
            continue
        diem = p.ket_qua.Diem if p.ket_qua else None
        results.append({
            "MaPhieu": p.MaPhieu,
            "TenDeThi": ten_de,
            "TenLop": ten_lop,
            "TenHocSinh": ten_hs,
            "TenGiaoVien": gv_name,
            "TrangThai": p.TrangThai.value if hasattr(p.TrangThai, "value") else str(p.TrangThai),
            "DiemSo": float(diem) if diem is not None else None,
            "ThoiGianQuet": p.ThoiGianQuet,
            "DuongDanAnhGoc": p.DuongDanAnhGoc,
        })
    return results


@router.delete("/bai-cham/{ma_phieu}", status_code=status.HTTP_204_NO_CONTENT, summary="Admin xóa phiếu chấm")
def admin_delete_sheet(
    ma_phieu: int,
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    p = db.query(PhieuTraLoi).filter(PhieuTraLoi.MaPhieu == ma_phieu).first()
    if not p:
        raise HTTPException(status_code=404, detail="Không tìm thấy phiếu chấm.")
    db.delete(p)
    _ghi_nhat_ky(db, current_admin.MaNguoiDung, "ADMIN_XOA_BAI_CHAM", f"Phieu#{ma_phieu}")
    db.commit()


# ============================================================
# THỐNG KÊ HỆ THỐNG CHUYÊN SÂU DÀNH CHO ADMIN (5 MỤC RIÊNG)
# ============================================================

def _to_utc_date(dt: Optional[datetime]):
    if not dt:
        return None
    return dt.astimezone(timezone.utc).date() if dt.tzinfo else dt.date()


def _build_date_buckets(days: int, now_utc: datetime):
    """Tạo danh sách ngày (hoặc gom tuần nếu days=90) để vẽ biểu đồ gọn gàng."""
    span = days if days in (7, 30, 90) else 30
    end_date = now_utc.date()
    start_date = end_date - timedelta(days=span - 1)
    if span <= 30:
        buckets = []
        for i in range(span):
            d = start_date + timedelta(days=i)
            buckets.append({
                "key": d.isoformat(),
                "nhan": d.strftime("%d/%m"),
                "start": d,
                "end": d,
            })
        return buckets, start_date

    # 90 ngày -> gom theo 13 tuần (~7 ngày/cột)
    buckets = []
    cur = start_date
    while cur <= end_date:
        b_end = min(cur + timedelta(days=6), end_date)
        buckets.append({
            "key": cur.isoformat(),
            "nhan": f"{cur.strftime('%d/%m')}",
            "start": cur,
            "end": b_end,
        })
        cur = b_end + timedelta(days=1)
    return buckets, start_date


def _find_bucket_idx(d, buckets):
    if d is None:
        return -1
    for idx, b in enumerate(buckets):
        if b["start"] <= d <= b["end"]:
            return idx
    return -1


def _compute_admin_statistics(db: Session, days: int = 30) -> dict:
    now_utc = datetime.now(timezone.utc)
    cutoff_dt = (now_utc - timedelta(days=days)) if days > 0 else None
    month_start = datetime(now_utc.year, now_utc.month, 1, tzinfo=timezone.utc)
    buckets, chart_start_date = _build_date_buckets(days if days > 0 else 30, now_utc)
    chart_start_dt = datetime.combine(chart_start_date, datetime.min.time(), tzinfo=timezone.utc)

    # ------------------------------------------------------------
    # 1. TĂNG TRƯỞNG & NGƯỜI DÙNG
    # ------------------------------------------------------------
    teachers = (
        db.query(NguoiDung)
        .filter(NguoiDung.VaiTro == VaiTroEnum.GIAO_VIEN)
        .order_by(NguoiDung.NgayTao.desc())
        .all()
    )
    tong_gv = len(teachers)
    dang_hoat_dong = sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.DA_KICH_HOAT)
    cho_duyet = sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.CHO_DUYET)
    bi_khoa = sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_KHOA)
    bi_tu_choi = sum(1 for u in teachers if u.TrangThaiTaiKhoan == TrangThaiTaiKhoanEnum.BI_TU_CHOI)

    reg_counts = [0] * len(buckets)
    dang_ky_moi_trong_ky = 0
    for u in teachers:
        u_date = _to_utc_date(u.NgayTao)
        if cutoff_dt is None or (u.NgayTao and (u.NgayTao.replace(tzinfo=timezone.utc) if u.NgayTao.tzinfo is None else u.NgayTao) >= cutoff_dt):
            dang_ky_moi_trong_ky += 1
        b_idx = _find_bucket_idx(u_date, buckets)
        if b_idx >= 0:
            reg_counts[b_idx] += 1

    # Active teachers: có tạo đề, thêm câu hỏi hoặc chấm bài trong kỳ
    active_ids = set()
    q_de_act = db.query(DeThi.MaNguoiDung).distinct()
    q_ch_act = db.query(CauHoiNganHang.MaNguoiTao).distinct()
    q_ph_act = db.query(PhieuTraLoi.MaNguoiDung).distinct()
    if cutoff_dt is not None:
        q_de_act = q_de_act.filter(DeThi.NgayTao >= cutoff_dt)
        q_ch_act = q_ch_act.filter(CauHoiNganHang.NgayTao >= cutoff_dt)
        q_ph_act = q_ph_act.filter(PhieuTraLoi.ThoiGianQuet >= cutoff_dt)
    for (uid,) in q_de_act.all():
        if uid is not None:
            active_ids.add(uid)
    for (uid,) in q_ch_act.all():
        if uid is not None:
            active_ids.add(uid)
    for (uid,) in q_ph_act.all():
        if uid is not None:
            active_ids.add(uid)
    teacher_id_set = {u.MaNguoiDung for u in teachers}
    gv_hoat_dong_thuc_te = len(active_ids.intersection(teacher_id_set))
    ty_le_hoat_dong_pct = round((gv_hoat_dong_thuc_te / tong_gv) * 100, 1) if tong_gv > 0 else 0.0

    # Counts per teacher
    lop_by_gv = {
        uid: cnt
        for uid, cnt in db.query(Lop.MaNguoiDung, func.count(Lop.MaLop)).group_by(Lop.MaNguoiDung).all()
        if uid is not None
    }
    hs_by_gv = {
        uid: cnt
        for uid, cnt in db.query(Lop.MaNguoiDung, func.count(HocSinh.MaHocSinh))
        .join(HocSinh, HocSinh.MaLop == Lop.MaLop)
        .group_by(Lop.MaNguoiDung)
        .all()
        if uid is not None
    }
    ch_by_gv = {
        uid: cnt
        for uid, cnt in db.query(CauHoiNganHang.MaNguoiTao, func.count(CauHoiNganHang.MaCauHoiNH))
        .group_by(CauHoiNganHang.MaNguoiTao)
        .all()
        if uid is not None
    }
    de_by_gv = {
        uid: cnt
        for uid, cnt in db.query(DeThi.MaNguoiDung, func.count(DeThi.MaDeThi)).group_by(DeThi.MaNguoiDung).all()
        if uid is not None
    }
    phieu_by_gv = {
        uid: cnt
        for uid, cnt in db.query(PhieuTraLoi.MaNguoiDung, func.count(PhieuTraLoi.MaPhieu))
        .group_by(PhieuTraLoi.MaNguoiDung)
        .all()
        if uid is not None
    }
    phieu_thang_by_gv = {
        uid: cnt
        for uid, cnt in db.query(PhieuTraLoi.MaNguoiDung, func.count(PhieuTraLoi.MaPhieu))
        .filter(PhieuTraLoi.ThoiGianQuet >= month_start)
        .group_by(PhieuTraLoi.MaNguoiDung)
        .all()
        if uid is not None
    }

    danh_sach_moi_nhat = [
        {
            "MaNguoiDung": u.MaNguoiDung,
            "HoTen": u.HoTen,
            "TenDangNhap": u.TenDangNhap,
            "Email": u.Email or "",
            "TrangThaiTaiKhoan": u.TrangThaiTaiKhoan.value if hasattr(u.TrangThaiTaiKhoan, "value") else str(u.TrangThaiTaiKhoan),
            "NgayTao": u.NgayTao.isoformat() if u.NgayTao else None,
            "so_lop": lop_by_gv.get(u.MaNguoiDung, 0),
            "so_phieu_cham": phieu_by_gv.get(u.MaNguoiDung, 0),
            "co_hoat_dong": u.MaNguoiDung in active_ids,
        }
        for u in teachers[:10]
    ]

    # ------------------------------------------------------------
    # 2. LƯU LƯỢNG & CHẤT LƯỢNG CHẤM OMR
    # ------------------------------------------------------------
    q_sheets = db.query(PhieuTraLoi.ThoiGianQuet, PhieuTraLoi.TrangThai, PhieuTraLoi.MaDeThi)
    if cutoff_dt is not None:
        q_sheets = q_sheets.filter(PhieuTraLoi.ThoiGianQuet >= cutoff_dt)
    sheets_period = q_sheets.all()
    tong_phieu_toan_bo = db.query(func.count(PhieuTraLoi.MaPhieu)).scalar() or 0

    good_states = {
        TrangThaiPhieuEnum.DA_CHAM_XONG,
        TrangThaiPhieuEnum.DA_CHINH_SUA,
        TrangThaiPhieuEnum.DA_LUU,
    }
    doc_chuan = 0
    can_xem_lai = 0
    xu_ly_loi = 0
    dang_xu_ly = 0
    exam_sheet_stats: dict[int, dict[str, int]] = {}

    for ts, st, ma_de in sheets_period:
        if st in good_states:
            doc_chuan += 1
        elif st == TrangThaiPhieuEnum.CAN_XEM_LAI:
            can_xem_lai += 1
        elif st == TrangThaiPhieuEnum.XU_LY_LOI:
            xu_ly_loi += 1
        else:
            dang_xu_ly += 1

        if ma_de is not None:
            entry = exam_sheet_stats.setdefault(ma_de, {"tong": 0, "can_xem_lai": 0, "loi": 0})
            entry["tong"] += 1
            if st == TrangThaiPhieuEnum.CAN_XEM_LAI:
                entry["can_xem_lai"] += 1
            elif st == TrangThaiPhieuEnum.XU_LY_LOI:
                entry["loi"] += 1

    tong_phieu_trong_ky = len(sheets_period)
    ty_le_doc_chuan_pct = (
        round((doc_chuan / tong_phieu_trong_ky) * 100, 1)
        if tong_phieu_trong_ky > 0
        else 100.0
    )

    # Chart buckets for OMR
    omr_chart_rows = (
        db.query(PhieuTraLoi.ThoiGianQuet, PhieuTraLoi.TrangThai)
        .filter(PhieuTraLoi.ThoiGianQuet >= chart_start_dt)
        .all()
    )
    omr_buckets = [{"tong": 0, "doc_chuan": 0, "can_xem_lai": 0, "loi": 0} for _ in buckets]
    for ts, st in omr_chart_rows:
        b_idx = _find_bucket_idx(_to_utc_date(ts), buckets)
        if b_idx >= 0:
            omr_buckets[b_idx]["tong"] += 1
            if st in good_states:
                omr_buckets[b_idx]["doc_chuan"] += 1
            elif st == TrangThaiPhieuEnum.CAN_XEM_LAI:
                omr_buckets[b_idx]["can_xem_lai"] += 1
            elif st == TrangThaiPhieuEnum.XU_LY_LOI:
                omr_buckets[b_idx]["loi"] += 1

    # Báo lỗi OMR
    q_bl = db.query(BaoLoiOMR.TrangThai)
    if cutoff_dt is not None:
        q_bl = q_bl.filter(BaoLoiOMR.NgayTao >= cutoff_dt)
    bl_rows = [st for (st,) in q_bl.all()]
    bl_tong = len(bl_rows)
    bl_moi = sum(1 for st in bl_rows if st == "MOI")
    bl_dang_xl = sum(1 for st in bl_rows if st == "DANG_XU_LY")
    bl_da_xl = sum(1 for st in bl_rows if st == "DA_XU_LY")
    bl_pct = round((bl_da_xl / bl_tong) * 100, 1) if bl_tong > 0 else 100.0

    # Top đề thi chấm nhiều
    top_de_ids = sorted(exam_sheet_stats.keys(), key=lambda k: exam_sheet_stats[k]["tong"], reverse=True)[:8]
    top_de_thi_cham_nhieu = []
    if top_de_ids:
        de_objs = (
            db.query(DeThi)
            .options(joinedload(DeThi.mon_hoc), joinedload(DeThi.giao_vien))
            .filter(DeThi.MaDeThi.in_(top_de_ids))
            .all()
        )
        de_map = {d.MaDeThi: d for d in de_objs}
        for mid in top_de_ids:
            d = de_map.get(mid)
            st_info = exam_sheet_stats[mid]
            top_de_thi_cham_nhieu.append({
                "MaDeThi": mid,
                "TenDeThi": d.TenDeThi if d else f"Đề #{mid}",
                "TenMonHoc": d.mon_hoc.TenDanhMuc if d and d.mon_hoc else "Chưa phân loại",
                "TenGiaoVien": d.giao_vien.HoTen if d and d.giao_vien else "—",
                "so_phieu": st_info["tong"],
                "can_xem_lai": st_info["can_xem_lai"],
                "loi": st_info["loi"],
            })

    # ------------------------------------------------------------
    # 3. HẠN MỨC (QUOTA) & TÀI NGUYÊN LƯU TRỮ
    # ------------------------------------------------------------
    quota_rows = []
    for u in teachers:
        gl = u.GioiHanLop or 10
        gch = u.GioiHanCauHoi or 500
        gcm = u.GioiHanLuotChamThang or 1000
        dl = lop_by_gv.get(u.MaNguoiDung, 0)
        dch = ch_by_gv.get(u.MaNguoiDung, 0)
        dcm = phieu_thang_by_gv.get(u.MaNguoiDung, 0)
        pct_lop = round((dl / gl) * 100, 1) if gl > 0 else 0.0
        pct_ch = round((dch / gch) * 100, 1) if gch > 0 else 0.0
        pct_cm = round((dcm / gcm) * 100, 1) if gcm > 0 else 0.0
        max_pct = max(pct_lop, pct_ch, pct_cm)
        quota_rows.append({
            "MaNguoiDung": u.MaNguoiDung,
            "HoTen": u.HoTen,
            "TenDangNhap": u.TenDangNhap,
            "TrangThaiTaiKhoan": u.TrangThaiTaiKhoan.value if hasattr(u.TrangThaiTaiKhoan, "value") else str(u.TrangThaiTaiKhoan),
            "da_dung_lop": dl,
            "gioi_han_lop": gl,
            "pct_lop": pct_lop,
            "da_dung_cau_hoi": dch,
            "gioi_han_cau_hoi": gch,
            "pct_cau_hoi": pct_ch,
            "da_dung_luot_cham_thang": dcm,
            "gioi_han_luot_cham_thang": gcm,
            "pct_cham": pct_cm,
            "max_pct": max_pct,
            "canh_bao": max_pct >= 80.0,
            "so_hoc_sinh": hs_by_gv.get(u.MaNguoiDung, 0),
            "so_de_thi": de_by_gv.get(u.MaNguoiDung, 0),
            "so_phieu_tong": phieu_by_gv.get(u.MaNguoiDung, 0),
        })

    so_tai_khoan_canh_bao = sum(1 for r in quota_rows if r["canh_bao"])
    canh_bao_quota = sorted(quota_rows, key=lambda x: x["max_pct"], reverse=True)[:12]
    top_su_dung = sorted(
        quota_rows,
        key=lambda x: (x["so_phieu_tong"] * 2 + x["da_dung_cau_hoi"] + x["da_dung_lop"] * 5 + x["so_de_thi"] * 3),
        reverse=True,
    )[:12]

    # ------------------------------------------------------------
    # 4. PHÂN BỔ NỘI DUNG & HỌC LIỆU
    # ------------------------------------------------------------
    tong_lop = db.query(func.count(Lop.MaLop)).scalar() or 0
    tong_hs = db.query(func.count(HocSinh.MaHocSinh)).scalar() or 0
    tong_de_thi = db.query(func.count(DeThi.MaDeThi)).scalar() or 0
    tong_ma_de = db.query(func.count(MaDe.MaMaDe)).scalar() or 0
    tong_cau_hoi = db.query(func.count(CauHoiNganHang.MaCauHoiNH)).scalar() or 0

    # Phân bổ theo Môn học (gộp theo tên môn đã chuẩn hóa để tránh trùng tên giữa GV)
    mon_stats: dict[str, dict[str, int]] = {}
    for ten_mon, cnt in (
        db.query(DanhMucChung.TenDanhMuc, func.count(DeThi.MaDeThi))
        .join(DeThi, DeThi.MaDanhMuc == DanhMucChung.MaDanhMuc)
        .group_by(DanhMucChung.TenDanhMuc)
        .all()
    ):
        key = (ten_mon or "Khác").strip()
        mon_stats.setdefault(key, {"so_de_thi": 0, "so_cau_hoi": 0, "so_phieu_cham": 0})
        mon_stats[key]["so_de_thi"] += cnt

    for ten_mon, cnt in (
        db.query(DanhMucChung.TenDanhMuc, func.count(CauHoiNganHang.MaCauHoiNH))
        .join(ChuDe, ChuDe.MaDanhMuc == DanhMucChung.MaDanhMuc)
        .join(CauHoiNganHang, CauHoiNganHang.MaChuDe == ChuDe.MaChuDe)
        .group_by(DanhMucChung.TenDanhMuc)
        .all()
    ):
        key = (ten_mon or "Khác").strip()
        mon_stats.setdefault(key, {"so_de_thi": 0, "so_cau_hoi": 0, "so_phieu_cham": 0})
        mon_stats[key]["so_cau_hoi"] += cnt

    for ten_mon, cnt in (
        db.query(DanhMucChung.TenDanhMuc, func.count(PhieuTraLoi.MaPhieu))
        .join(DeThi, DeThi.MaDanhMuc == DanhMucChung.MaDanhMuc)
        .join(PhieuTraLoi, PhieuTraLoi.MaDeThi == DeThi.MaDeThi)
        .group_by(DanhMucChung.TenDanhMuc)
        .all()
    ):
        key = (ten_mon or "Khác").strip()
        mon_stats.setdefault(key, {"so_de_thi": 0, "so_cau_hoi": 0, "so_phieu_cham": 0})
        mon_stats[key]["so_phieu_cham"] += cnt

    theo_mon_hoc = [
        {"ten_mon": k, **v}
        for k, v in sorted(
            mon_stats.items(),
            key=lambda item: (item[1]["so_de_thi"] * 10 + item[1]["so_cau_hoi"] + item[1]["so_phieu_cham"]),
            reverse=True,
        )[:12]
    ]

    # Phân bổ theo Khối lớp
    khoi_stats: dict[str, dict[str, int]] = {}
    for ten_khoi, cnt in (
        db.query(DanhMucChung.TenDanhMuc, func.count(Lop.MaLop))
        .join(Lop, Lop.MaDanhMuc == DanhMucChung.MaDanhMuc)
        .group_by(DanhMucChung.TenDanhMuc)
        .all()
    ):
        key = (ten_khoi or "Chưa phân khối").strip()
        khoi_stats.setdefault(key, {"so_lop": 0, "so_hoc_sinh": 0})
        khoi_stats[key]["so_lop"] += cnt

    for ten_khoi, cnt in (
        db.query(DanhMucChung.TenDanhMuc, func.count(HocSinh.MaHocSinh))
        .join(Lop, Lop.MaDanhMuc == DanhMucChung.MaDanhMuc)
        .join(HocSinh, HocSinh.MaLop == Lop.MaLop)
        .group_by(DanhMucChung.TenDanhMuc)
        .all()
    ):
        key = (ten_khoi or "Chưa phân khối").strip()
        khoi_stats.setdefault(key, {"so_lop": 0, "so_hoc_sinh": 0})
        khoi_stats[key]["so_hoc_sinh"] += cnt

    theo_khoi_lop = [
        {"ten_khoi": k, **v}
        for k, v in sorted(khoi_stats.items(), key=lambda item: item[1]["so_lop"], reverse=True)
    ]

    # Phân bổ theo Mức độ nhận thức
    muc_do_labels = {
        MucDoNhanThucEnum.NHAN_BIET: "Nhận biết",
        MucDoNhanThucEnum.THONG_HIEU: "Thông hiểu",
        MucDoNhanThucEnum.VAN_DUNG: "Vận dụng",
        MucDoNhanThucEnum.VAN_DUNG_CAO: "Vận dụng cao",
    }
    md_counts = {
        md: cnt
        for md, cnt in db.query(CauHoiNganHang.MucDoNhanThuc, func.count(CauHoiNganHang.MaCauHoiNH))
        .group_by(CauHoiNganHang.MucDoNhanThuc)
        .all()
    }
    theo_muc_do = []
    for md_enum, nhan in muc_do_labels.items():
        cnt = md_counts.get(md_enum, 0)
        theo_muc_do.append({
            "muc_do": md_enum.value,
            "nhan": nhan,
            "so_luong": cnt,
            "ty_le_pct": round((cnt / tong_cau_hoi) * 100, 1) if tong_cau_hoi > 0 else 0.0,
        })

    # Mẫu phiếu OMR
    templates = db.query(MauPhieuOMR).order_by(MauPhieuOMR.SoCau.asc()).all()
    de_by_socau = {
        sc: cnt
        for sc, cnt in db.query(DeThi.SoCau, func.count(DeThi.MaDeThi)).group_by(DeThi.SoCau).all()
    }
    mau_phieu_omr = [
        {
            "MaMauPhieu": t.MaMauPhieu,
            "TenMau": t.TenMau,
            "SoCau": t.SoCau,
            "PhienBan": t.PhienBan,
            "DangBat": t.DangBat,
            "KhuyenDung": t.KhuyenDung,
            "so_de_phu_hop": de_by_socau.get(t.SoCau, 0),
        }
        for t in templates
    ]

    # ------------------------------------------------------------
    # 5. AN NINH & TẦN SUẤT TRUY CẬP
    # ------------------------------------------------------------
    q_logs = db.query(NhatKyHeThong.HanhDong, NhatKyHeThong.DoiTuongTacDong, NhatKyHeThong.ThoiGian)
    if cutoff_dt is not None:
        q_logs = q_logs.filter(NhatKyHeThong.ThoiGian >= cutoff_dt)
    logs_period = q_logs.all()

    tong_su_kien = len(logs_period)
    dn_thanh_cong = 0
    dn_that_bai = 0
    action_counts: dict[str, int] = {}
    failed_targets: dict[str, dict] = {}

    for hanh_dong, doi_tuong, ts in logs_period:
        action_counts[hanh_dong] = action_counts.get(hanh_dong, 0) + 1
        if hanh_dong == "DANG_NHAP":
            dn_thanh_cong += 1
        elif hanh_dong == "DANG_NHAP_THAT_BAI":
            dn_that_bai += 1
            t_key = (doi_tuong or "Không rõ").strip()
            entry = failed_targets.setdefault(t_key, {"doi_tuong": t_key, "so_lan": 0, "lan_cuoi": None})
            entry["so_lan"] += 1
            if ts and (entry["lan_cuoi"] is None or ts > entry["lan_cuoi"]):
                entry["lan_cuoi"] = ts

    tong_dn = dn_thanh_cong + dn_that_bai
    ty_le_that_bai_pct = round((dn_that_bai / tong_dn) * 100, 1) if tong_dn > 0 else 0.0

    login_chart_rows = (
        db.query(NhatKyHeThong.HanhDong, NhatKyHeThong.ThoiGian)
        .filter(
            NhatKyHeThong.HanhDong.in_(["DANG_NHAP", "DANG_NHAP_THAT_BAI"]),
            NhatKyHeThong.ThoiGian >= chart_start_dt,
        )
        .all()
    )
    login_buckets = [{"thanh_cong": 0, "that_bai": 0} for _ in buckets]
    for hd, ts in login_chart_rows:
        b_idx = _find_bucket_idx(_to_utc_date(ts), buckets)
        if b_idx >= 0:
            if hd == "DANG_NHAP":
                login_buckets[b_idx]["thanh_cong"] += 1
            elif hd == "DANG_NHAP_THAT_BAI":
                login_buckets[b_idx]["that_bai"] += 1

    canh_bao_dang_nhap_sai = [
        {
            "doi_tuong": v["doi_tuong"],
            "so_lan": v["so_lan"],
            "lan_cuoi": v["lan_cuoi"].isoformat() if v["lan_cuoi"] else None,
        }
        for v in sorted(failed_targets.values(), key=lambda x: x["so_lan"], reverse=True)[:10]
    ]

    phan_bo_hanh_dong = [
        {
            "hanh_dong": hd,
            "so_luong": cnt,
            "ty_le_pct": round((cnt / tong_su_kien) * 100, 1) if tong_su_kien > 0 else 0.0,
        }
        for hd, cnt in sorted(action_counts.items(), key=lambda x: x[1], reverse=True)[:10]
    ]

    return {
        "khoang_thoi_gian_ngay": days,
        "nguoi_dung": {
            "tong_giao_vien": tong_gv,
            "dang_hoat_dong": dang_hoat_dong,
            "cho_duyet": cho_duyet,
            "bi_khoa": bi_khoa,
            "bi_tu_choi": bi_tu_choi,
            "dang_ky_moi_trong_ky": dang_ky_moi_trong_ky,
            "giao_vien_hoat_dong_thuc_te": gv_hoat_dong_thuc_te,
            "ty_le_hoat_dong_pct": ty_le_hoat_dong_pct,
            "bieu_do_dang_ky": [
                {"nhan": b["nhan"], "so_luong": reg_counts[i]} for i, b in enumerate(buckets)
            ],
            "danh_sach_moi_nhat": danh_sach_moi_nhat,
        },
        "cham_omr": {
            "tong_phieu_trong_ky": tong_phieu_trong_ky,
            "tong_phieu_toan_bo": tong_phieu_toan_bo,
            "doc_chuan": doc_chuan,
            "can_xem_lai": can_xem_lai,
            "xu_ly_loi": xu_ly_loi,
            "dang_xu_ly": dang_xu_ly,
            "ty_le_doc_chuan_pct": ty_le_doc_chuan_pct,
            "bieu_do_luu_luong": [
                {"nhan": b["nhan"], **omr_buckets[i]} for i, b in enumerate(buckets)
            ],
            "bao_loi": {
                "tong": bl_tong,
                "moi": bl_moi,
                "dang_xu_ly": bl_dang_xl,
                "da_xu_ly": bl_da_xl,
                "ty_le_giai_quyet_pct": bl_pct,
            },
            "top_de_thi_cham_nhieu": top_de_thi_cham_nhieu,
        },
        "quota_luu_tru": {
            "dung_luong": _tinh_dung_luong_he_thong(),
            "so_tai_khoan_canh_bao": so_tai_khoan_canh_bao,
            "canh_bao_quota": canh_bao_quota,
            "top_su_dung": top_su_dung,
        },
        "noi_dung": {
            "tong_quan": {
                "tong_lop": tong_lop,
                "tong_hoc_sinh": tong_hs,
                "tong_de_thi": tong_de_thi,
                "tong_ma_de": tong_ma_de,
                "tong_cau_hoi": tong_cau_hoi,
                "tong_mau_omr": len(templates),
                "mau_omr_dang_bat": sum(1 for t in templates if t.DangBat),
            },
            "theo_mon_hoc": theo_mon_hoc,
            "theo_khoi_lop": theo_khoi_lop,
            "theo_muc_do": theo_muc_do,
            "mau_phieu_omr": mau_phieu_omr,
        },
        "an_ninh": {
            "tong_su_kien_trong_ky": tong_su_kien,
            "dang_nhap_thanh_cong": dn_thanh_cong,
            "dang_nhap_that_bai": dn_that_bai,
            "ty_le_that_bai_pct": ty_le_that_bai_pct,
            "bieu_do_dang_nhap": [
                {"nhan": b["nhan"], **login_buckets[i]} for i, b in enumerate(buckets)
            ],
            "canh_bao_dang_nhap_sai": canh_bao_dang_nhap_sai,
            "phan_bo_hanh_dong": phan_bo_hanh_dong,
        },
    }


@router.get(
    "/thong-ke-chi-tiet",
    summary="Thống kê vận hành chuyên sâu dành riêng cho Admin (5 nhóm)",
)
def thong_ke_chi_tiet_admin(
    days: int = Query(30, description="Khoảng thời gian thống kê (7, 30, 90, hoặc 0 = toàn thời gian)"),
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    valid_days = days if days in (0, 7, 30, 90) else 30
    return _compute_admin_statistics(db, valid_days)


@router.get(
    "/thong-ke-chi-tiet/export-csv",
    summary="Xuất báo cáo thống kê vận hành Admin ra CSV",
)
def export_thong_ke_admin_csv(
    days: int = Query(30),
    current_admin: NguoiDung = Depends(require_quan_tri),
    db: Session = Depends(get_db),
):
    valid_days = days if days in (0, 7, 30, 90) else 30
    data = _compute_admin_statistics(db, valid_days)
    period_label = "Toan thoi gian" if valid_days == 0 else f"{valid_days} ngay gan nhat"

    buf = io.StringIO()
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(["BÁO CÁO THỐNG KÊ VẬN HÀNH HỆ THỐNG OMR", period_label])
    writer.writerow([])

    nd = data["nguoi_dung"]
    writer.writerow(["=== 1. TĂNG TRƯỞNG & NGƯỜI DÙNG ==="])
    writer.writerow(["Chỉ số", "Giá trị"])
    writer.writerow(["Tổng tài khoản giáo viên", nd["tong_giao_vien"]])
    writer.writerow(["Đang hoạt động", nd["dang_hoat_dong"]])
    writer.writerow(["Chờ duyệt", nd["cho_duyet"]])
    writer.writerow(["Bị khóa", nd["bi_khoa"]])
    writer.writerow(["Đăng ký mới trong kỳ", nd["dang_ky_moi_trong_ky"]])
    writer.writerow(["Giáo viên hoạt động thực tế trong kỳ", nd["giao_vien_hoat_dong_thuc_te"]])
    writer.writerow(["Tỷ lệ hoạt động thực tế (%)", nd["ty_le_hoat_dong_pct"]])
    writer.writerow([])

    omr = data["cham_omr"]
    writer.writerow(["=== 2. LƯU LƯỢNG & CHẤT LƯỢNG CHẤM OMR ==="])
    writer.writerow(["Tổng phiếu chấm trong kỳ", omr["tong_phieu_trong_ky"]])
    writer.writerow(["Tổng phiếu tích lũy toàn hệ thống", omr["tong_phieu_toan_bo"]])
    writer.writerow(["Đọc tự động chuẩn", omr["doc_chuan"]])
    writer.writerow(["Cần hậu kiểm (CAN_XEM_LAI)", omr["can_xem_lai"]])
    writer.writerow(["Xử lý lỗi (XU_LY_LOI)", omr["xu_ly_loi"]])
    writer.writerow(["Tỷ lệ đọc chuẩn (%)", omr["ty_le_doc_chuan_pct"]])
    writer.writerow(["Phiếu báo lỗi OMR trong kỳ", omr["bao_loi"]["tong"]])
    writer.writerow(["Tỷ lệ giải quyết báo lỗi (%)", omr["bao_loi"]["ty_le_giai_quyet_pct"]])
    writer.writerow([])

    ql = data["quota_luu_tru"]
    dl = ql["dung_luong"]
    writer.writerow(["=== 3. QUOTA & TÀI NGUYÊN LƯU TRỮ ==="])
    writer.writerow(["Dung lượng ảnh bài làm (MB)", dl["anh_bai_lam_mb"]])
    writer.writerow(["Số file ảnh bài làm", dl["so_file_anh"]])
    writer.writerow(["Dung lượng cơ sở dữ liệu (MB)", dl["database_mb"]])
    writer.writerow(["Tổng dung lượng (MB)", dl["tong_dung_luong_mb"]])
    writer.writerow(["Tài khoản chạm ngưỡng Quota >= 80%", ql["so_tai_khoan_canh_bao"]])
    writer.writerow([])
    writer.writerow(["Giáo viên", "Tên đăng nhập", "Lớp (đã dùng/giới hạn)", "Câu hỏi (đã dùng/giới hạn)", "Chấm tháng (đã dùng/giới hạn)", "Mức cao nhất (%)"])
    for r in ql["canh_bao_quota"]:
        writer.writerow([
            r["HoTen"],
            r["TenDangNhap"],
            f"{r['da_dung_lop']}/{r['gioi_han_lop']}",
            f"{r['da_dung_cau_hoi']}/{r['gioi_han_cau_hoi']}",
            f"{r['da_dung_luot_cham_thang']}/{r['gioi_han_luot_cham_thang']}",
            r["max_pct"],
        ])
    writer.writerow([])

    an = data["an_ninh"]
    writer.writerow(["=== 4. AN NINH & TRUY CẬP ==="])
    writer.writerow(["Tổng sự kiện nhật ký trong kỳ", an["tong_su_kien_trong_ky"]])
    writer.writerow(["Đăng nhập thành công", an["dang_nhap_thanh_cong"]])
    writer.writerow(["Đăng nhập thất bại", an["dang_nhap_that_bai"]])
    writer.writerow(["Tỷ lệ đăng nhập thất bại (%)", an["ty_le_that_bai_pct"]])

    buf.seek(0)
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="thong_ke_he_thong_{stamp}.csv"'},
    )
