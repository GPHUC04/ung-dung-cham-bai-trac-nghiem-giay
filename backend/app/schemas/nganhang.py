"""
schemas/nganhang.py — Pydantic schemas cho Ngân hàng câu hỏi (GV-13, AD-02)
Hỗ trợ:
- Đáp án A/B/C/D (LuaChonCauHoi)
- Mức độ nhận thức (Bloom)
- Trạng thái kiểm duyệt (NHAP, CHO_DUYET, DA_DUYET, TU_CHOI)
- Từ khóa (tags) & tệp đính kèm (ảnh minh họa)
"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field
from app.models.nganhang import MucDoNhanThucEnum, TrangThaiDuyetEnum, LoaiTepEnum


# --- Options (LuaChonCauHoi) ---
class LuaChonCreate(BaseModel):
    NoiDungLuaChon: str = Field(..., description="Nội dung phương án chọn")
    LaDapAnDung: bool = Field(False, description="Đánh dấu đáp án đúng")
    ThuTuHienThi: int = Field(..., ge=1, le=10, description="Thứ tự 1=A, 2=B, 3=C, 4=D")


class LuaChonResponse(LuaChonCreate):
    MaLuaChon: int
    MaCauHoiNH: int

    model_config = ConfigDict(from_attributes=True)


# --- Attachments (TepDinhKem) ---
class TepDinhKemCreate(BaseModel):
    DuongDanTep: str
    LoaiTep: LoaiTepEnum = LoaiTepEnum.HINH_ANH


class TepDinhKemResponse(TepDinhKemCreate):
    MaTep: int
    MaCauHoiNH: int

    model_config = ConfigDict(from_attributes=True)


# --- Tags (TuKhoa) ---
class TuKhoaResponse(BaseModel):
    MaTuKhoa: int
    TenTuKhoa: str

    model_config = ConfigDict(from_attributes=True)


# --- Main Question Schemas (CauHoiNganHang) ---
class CauHoiCreate(BaseModel):
    NoiDung: str = Field(..., min_length=5, description="Toàn văn nội dung câu hỏi")
    MaChuDe: Optional[int] = Field(None, description="Mã chủ đề / bài học (tùy chọn)")
    MaDanhMuc: Optional[int] = Field(None, description="Mã môn học nếu bỏ trống MaChuDe")
    TenMonHoc: Optional[str] = Field(None, description="Hoặc nhập tên môn học trực tiếp")
    TenChuDe: Optional[str] = Field(None, description="Tên chủ đề tùy chọn (mặc định 'Tổng hợp')")
    MaKhoiLop: Optional[int] = Field(None, description="Mã khối lớp (KHOI_LOP, tùy chọn)")
    TenKhoiLop: Optional[str] = Field(None, description="Hoặc nhập tên khối lớp (VD: Khối 10)")
    MucDoNhanThuc: MucDoNhanThucEnum = Field(MucDoNhanThucEnum.NHAN_BIET, description="Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao")
    lua_chon: List[LuaChonCreate] = Field(..., min_length=2, description="Danh sách phương án lựa chọn")
    tu_khoa: Optional[List[str]] = Field(default=[], description="Danh sách tên từ khóa (tags)")
    tep_dinh_kem: Optional[List[TepDinhKemCreate]] = Field(default=[], description="Ảnh/tệp đính kèm")
    gui_duyet_ngay: bool = Field(False, description="Nếu true, chuyển thẳng sang CHO_DUYET thay vì NHAP")


class CauHoiUpdate(BaseModel):
    NoiDung: Optional[str] = None
    MaChuDe: Optional[int] = None
    MaKhoiLop: Optional[int] = None
    TenKhoiLop: Optional[str] = None
    MucDoNhanThuc: Optional[MucDoNhanThucEnum] = None
    lua_chon: Optional[List[LuaChonCreate]] = None
    tu_khoa: Optional[List[str]] = None
    TrangThaiDuyet: Optional[TrangThaiDuyetEnum] = None


class CauHoiDuyetRequest(BaseModel):
    TrangThaiDuyet: TrangThaiDuyetEnum  # DA_DUYET hoặc TU_CHOI
    LyDoTuChoi: Optional[str] = None


class CauHoiResponse(BaseModel):
    MaCauHoiNH: int
    NoiDung: str
    MaChuDe: int
    MucDoNhanThuc: MucDoNhanThucEnum
    TrangThaiDuyet: TrangThaiDuyetEnum
    MaNguoiTao: int
    SoLanSuDung: int
    NgayTao: datetime
    NgayCapNhat: Optional[datetime] = None

    lua_chon: List[LuaChonResponse] = []
    tep_dinh_kem: List[TepDinhKemResponse] = []
    tu_khoa: List[str] = []
    ten_chu_de: Optional[str] = None
    ma_mon_hoc: Optional[int] = None
    MaKhoiLop: Optional[int] = None
    ten_khoi_lop: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# --- Batch Import (GV-13 từ file Word/Excel/TXT) ---
class CauHoiImportItem(BaseModel):
    NoiDung: str = Field(..., min_length=3)
    lua_chon: List[str] = Field(..., min_length=2)
    DapAnDungIndex: int = Field(..., ge=0)
    MucDoNhanThuc: str = "NHAN_BIET"


class CauHoiImportBatchRequest(BaseModel):
    MaChuDe: Optional[int] = None
    MaDanhMuc: Optional[int] = None
    TenMonHoc: Optional[str] = None
    TenChuDe: Optional[str] = None
    MaKhoiLop: Optional[int] = None
    TenKhoiLop: Optional[str] = None
    questions: List[CauHoiImportItem] = Field(..., min_length=1)
