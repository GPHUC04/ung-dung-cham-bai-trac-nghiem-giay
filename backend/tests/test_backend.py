import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.nguoidung import NguoiDung, VaiTroEnum
from app.core.security import create_access_token

client = TestClient(app)


@pytest.fixture(scope="module")
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture(scope="module")
def auth_tokens(db):
    admin = db.query(NguoiDung).filter(NguoiDung.VaiTro == VaiTroEnum.QUAN_TRI).first()
    gv = db.query(NguoiDung).filter(NguoiDung.VaiTro == VaiTroEnum.GIAO_VIEN).first()
    
    admin_token = create_access_token({"sub": str(admin.MaNguoiDung), "role": admin.VaiTro.value}) if admin else ""
    gv_token = create_access_token({"sub": str(gv.MaNguoiDung), "role": gv.VaiTro.value}) if gv else ""
    
    return {
        "admin": {"Authorization": f"Bearer {admin_token}"},
        "gv": {"Authorization": f"Bearer {gv_token}"}
    }


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_root():
    res = client.get("/")
    assert res.status_code == 200
    assert "message" in res.json()


def test_auth_me(auth_tokens):
    res = client.get("/api/v1/auth/me", headers=auth_tokens["gv"])
    assert res.status_code == 200
    data = res.json()
    assert data["VaiTro"] == "GIAO_VIEN"

    notif_res = client.get("/api/v1/auth/notifications", headers=auth_tokens["gv"])
    assert notif_res.status_code == 200
    assert "total_badge" in notif_res.json()

    search_res = client.get("/api/v1/auth/search?q=1", headers=auth_tokens["gv"])
    assert search_res.status_code == 200
    assert "students" in search_res.json() and "exams" in search_res.json()


def test_auth_register_and_login():
    import uuid
    uname = f"gv_reg_{uuid.uuid4().hex[:8]}"
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "ho_ten": "Giáo Viên Mới",
            "ten_dang_nhap": uname,
            "mat_khau": "123456",
            "mat_khau_xac_nhan": "123456",
        },
    )
    assert reg_res.status_code == 201
    assert "sẵn sàng sử dụng" in reg_res.json()["message"]

    # Đăng nhập được ngay lập tức (kích hoạt ngay cho tiện ích cá nhân)
    login_res = client.post(
        "/api/v1/auth/login",
        json={"ten_dang_nhap": uname, "mat_khau": "123456"},
    )
    assert login_res.status_code == 200
    assert "access_token" in login_res.json()


def test_admin_tai_khoan(auth_tokens):
    import uuid
    res = client.get("/api/v1/admin/tai-khoan", headers=auth_tokens["admin"])
    assert res.status_code == 200
    assert isinstance(res.json(), list)

    # 1. Admin cấp tài khoản mới với hạn mức lớp = 1
    uname = f"gv_quota_{uuid.uuid4().hex[:8]}"
    create_res = client.post(
        "/api/v1/admin/tai-khoan",
        headers=auth_tokens["admin"],
        json={
            "ho_ten": "Giáo Viên Quota",
            "ten_dang_nhap": uname,
            "mat_khau": "123456",
            "gioi_han_lop": 1,
            "gioi_han_cau_hoi": 50,
            "gioi_han_luot_cham_thang": 100,
        },
    )
    assert create_res.status_code == 201
    uid = create_res.json()["MaNguoiDung"]

    # 2. Admin đặt lại mật khẩu tạm thời
    reset_res = client.post(
        f"/api/v1/admin/tai-khoan/{uid}/dat-lai-mat-khau",
        headers=auth_tokens["admin"],
        json={},
    )
    assert reset_res.status_code == 200
    temp_pw = reset_res.json()["mat_khau_tam"]
    assert len(temp_pw) >= 6

    # 3. Đăng nhập bằng mật khẩu tạm & kiểm tra chặn vượt Quota lớp
    login_res = client.post(
        "/api/v1/auth/login",
        json={"ten_dang_nhap": uname, "mat_khau": temp_pw},
    )
    assert login_res.status_code == 200
    gv_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    lop1 = client.post(
        "/api/v1/lophoc/",
        headers=gv_headers,
        json={"TenLop": "10Q1", "TenKhoiLop": "Khối 10"},
    )
    assert lop1.status_code == 201

    lop2_blocked = client.post(
        "/api/v1/lophoc/",
        headers=gv_headers,
        json={"TenLop": "10Q2", "TenKhoiLop": "Khối 10"},
    )
    assert lop2_blocked.status_code == 403

    # 4. Admin nâng hạn mức lên 3 lớp -> tạo lớp thứ 2 thành công
    upd_q = client.put(
        f"/api/v1/admin/tai-khoan/{uid}/han-muc",
        headers=auth_tokens["admin"],
        json={"gioi_han_lop": 3, "gioi_han_cau_hoi": 100, "gioi_han_luot_cham_thang": 200},
    )
    assert upd_q.status_code == 200
    assert upd_q.json()["GioiHanLop"] == 3

    lop2_ok = client.post(
        "/api/v1/lophoc/",
        headers=gv_headers,
        json={"TenLop": "10Q2", "TenKhoiLop": "Khối 10"},
    )
    assert lop2_ok.status_code == 201


def test_admin_nhat_ky(auth_tokens):
    # Thử đăng nhập sai để kiểm tra ghi nhận cảnh báo bảo mật DANG_NHAP_THAT_BAI
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"ten_dang_nhap": "giaovien1", "mat_khau": "sai_mat_khau_123"},
    )
    assert bad_login.status_code == 401

    res = client.get("/api/v1/admin/nhat-ky", headers=auth_tokens["admin"])
    assert res.status_code == 200
    logs = res.json()
    assert isinstance(logs, list)
    assert any(lg["HanhDong"] == "DANG_NHAP_THAT_BAI" for lg in logs)

    ov_res = client.get("/api/v1/admin/thong-ke-he-thong", headers=auth_tokens["admin"])
    assert ov_res.status_code == 200
    ov = ov_res.json()
    assert "tai_khoan" in ov and "tai_nguyen" in ov and "top_giao_vien" in ov
    assert "dung_luong" in ov and "canh_bao" in ov and "luu_luong_7_ngay" in ov
    assert len(ov["luu_luong_7_ngay"]) == 7
    assert ov["canh_bao"]["dang_nhap_sai_24h"] >= 1


def test_danhmuc(auth_tokens):
    res = client.get("/api/v1/danhmuc/", headers=auth_tokens["gv"])
    assert res.status_code == 200
    assert len(res.json()) > 0

    # Giáo viên được phép xem cây chương trình bài học & thêm/sửa/xóa chương/bài
    mon_res = client.get("/api/v1/danhmuc/?loai=MON_HOC")
    mon_id = mon_res.json()[0]["MaDanhMuc"]
    tree_res = client.get(f"/api/v1/danhmuc/chu-de/cay?ma_mon_hoc={mon_id}", headers=auth_tokens["gv"])
    assert tree_res.status_code == 200

    create_cd = client.post(
        "/api/v1/danhmuc/chu-de/",
        headers=auth_tokens["gv"],
        json={"TenChuDe": "Chương Test GV", "MaDanhMuc": mon_id},
    )
    assert create_cd.status_code == 201
    ma_cd = create_cd.json()["MaChuDe"]

    upd_cd = client.put(
        f"/api/v1/danhmuc/chu-de/{ma_cd}",
        headers=auth_tokens["gv"],
        json={"TenChuDe": "Chương Test GV (Đã sửa)"},
    )
    assert upd_cd.status_code == 200
    assert upd_cd.json()["TenChuDe"] == "Chương Test GV (Đã sửa)"

    del_cd = client.delete(f"/api/v1/danhmuc/chu-de/{ma_cd}", headers=auth_tokens["gv"])
    assert del_cd.status_code == 204

    # Giáo viên xem được danh mục mặc định + danh mục cá nhân
    qt_res = client.get("/api/v1/danhmuc/quan-tri?loai=MON_HOC", headers=auth_tokens["gv"])
    assert qt_res.status_code == 200

    # Giáo viên KHÔNG được sửa danh mục mặc định hệ thống (MaNguoiDung = None)
    gv_edit_default = client.put(
        f"/api/v1/danhmuc/{mon_id}",
        headers=auth_tokens["gv"],
        json={"TenDanhMuc": "Sửa bậy mặc định"},
    )
    assert gv_edit_default.status_code == 403

    # Giáo viên ĐƯỢC phép tạo, sửa, xóa danh mục cá nhân theo chuyên môn riêng
    gv_create_dm = client.post(
        "/api/v1/danhmuc/",
        headers=auth_tokens["gv"],
        json={"LoaiDanhMuc": "MON_HOC", "TenDanhMuc": "Tiếng Anh IELTS Cá Nhân"},
    )
    assert gv_create_dm.status_code == 201
    ma_dm_gv = gv_create_dm.json()["MaDanhMuc"]
    assert gv_create_dm.json()["MaNguoiDung"] is not None

    gv_upd_dm = client.put(
        f"/api/v1/danhmuc/{ma_dm_gv}",
        headers=auth_tokens["gv"],
        json={"TenDanhMuc": "Tiếng Anh IELTS (Cá nhân)"},
    )
    assert gv_upd_dm.status_code == 200

    gv_del_dm = client.delete(f"/api/v1/danhmuc/{ma_dm_gv}", headers=auth_tokens["gv"])
    assert gv_del_dm.status_code == 204

    # Admin toàn quyền thêm/sửa/xóa danh mục mặc định toàn hệ thống
    create_dm = client.post(
        "/api/v1/danhmuc/",
        headers=auth_tokens["admin"],
        json={"LoaiDanhMuc": "MON_HOC", "TenDanhMuc": "Môn Mặc Định Test"},
    )
    assert create_dm.status_code == 201
    assert create_dm.json()["MaNguoiDung"] is None
    ma_dm = create_dm.json()["MaDanhMuc"]

    upd_dm = client.put(
        f"/api/v1/danhmuc/{ma_dm}",
        headers=auth_tokens["admin"],
        json={"TenDanhMuc": "Môn Mặc Định Test 2"},
    )
    assert upd_dm.status_code == 200

    del_dm = client.delete(f"/api/v1/danhmuc/{ma_dm}", headers=auth_tokens["admin"])
    assert del_dm.status_code == 204


def test_lophoc_list(auth_tokens):
    res = client.get("/api/v1/lophoc/", headers=auth_tokens["gv"])
    assert res.status_code == 200
    assert isinstance(res.json(), list)


def test_nganhang_cauhoi(auth_tokens):
    res = client.get("/api/v1/nganhang/cau-hoi", headers=auth_tokens["gv"])
    assert res.status_code == 200
    assert len(res.json()) > 0


def test_nganhang_gv13_crud_and_submit(auth_tokens):
    # 1. Lấy 1 chủ đề hợp lệ
    chude_res = client.get("/api/v1/danhmuc/chu-de/", headers=auth_tokens["gv"])
    assert chude_res.status_code == 200
    chu_de_id = chude_res.json()[0]["MaChuDe"]

    # 2. Tạo câu hỏi cá nhân (GV-13) - sẵn sàng sử dụng ngay
    payload = {
        "NoiDung": "Câu hỏi kiểm thử GV-13: 2 + 2 bằng mấy?",
        "MaChuDe": chu_de_id,
        "MucDoNhanThuc": "NHAN_BIET",
        "lua_chon": [
            {"NoiDungLuaChon": "3", "LaDapAnDung": False, "ThuTuHienThi": 1},
            {"NoiDungLuaChon": "4", "LaDapAnDung": True, "ThuTuHienThi": 2},
            {"NoiDungLuaChon": "5", "LaDapAnDung": False, "ThuTuHienThi": 3},
            {"NoiDungLuaChon": "6", "LaDapAnDung": False, "ThuTuHienThi": 4},
        ],
        "tu_khoa": ["toan", "gv13"],
    }
    create_res = client.post("/api/v1/nganhang/cau-hoi", json=payload, headers=auth_tokens["gv"])
    assert create_res.status_code == 201
    created = create_res.json()
    q_id = created["MaCauHoiNH"]
    assert created["TrangThaiDuyet"] == "DA_DUYET"
    assert "toan" in created["tu_khoa"]
    assert created["ten_chu_de"] is not None

    # 3. Cập nhật câu hỏi
    update_res = client.put(
        f"/api/v1/nganhang/cau-hoi/{q_id}",
        json={"NoiDung": "Câu hỏi kiểm thử GV-13 (đã sửa): 2 + 3 = ?"},
        headers=auth_tokens["gv"],
    )
    assert update_res.status_code == 200
    assert "(đã sửa)" in update_res.json()["NoiDung"]

    # 4. Xóa câu hỏi chưa dùng
    del_res = client.delete(f"/api/v1/nganhang/cau-hoi/{q_id}", headers=auth_tokens["gv"])
    assert del_res.status_code == 204

    # 5. Kiểm thử import hàng loạt vào Ngân hàng câu hỏi (GV-13)
    batch_res = client.post(
        "/api/v1/nganhang/cau-hoi/import-batch",
        json={
            "MaChuDe": chu_de_id,
            "questions": [
                {
                    "NoiDung": "Câu batch 1: Thủ đô của Việt Nam là?",
                    "lua_chon": ["TP.HCM", "Hà Nội", "Đà Nẵng", "Huế"],
                    "DapAnDungIndex": 1,
                    "MucDoNhanThuc": "NHAN_BIET",
                }
            ],
        },
        headers=auth_tokens["gv"],
    )
    assert batch_res.status_code == 201
    batch_data = batch_res.json()
    assert batch_data["inserted_count"] == 1
    for cid in batch_data["created_ids"]:
        client.delete(f"/api/v1/nganhang/cau-hoi/{cid}", headers=auth_tokens["gv"])


def test_dethi_detail_and_ma_de(auth_tokens):
    res = client.get("/api/v1/dethi/1", headers=auth_tokens["gv"])
    assert res.status_code == 200
    data = res.json()
    assert data["MaDeThi"] == 1
    assert "ma_de_list" in data
    assert len(data["ma_de_list"]) > 0
    # Kiểm tra mỗi mã đề có danh sách đáp án đúng kèm SoThuTuMoi
    first_ma_de = data["ma_de_list"][0]
    assert len(first_ma_de["dap_an_dung"]) > 0
    assert first_ma_de["dap_an_dung"][0]["SoThuTuMoi"] is not None


def test_export_ma_de_docx_and_preview(auth_tokens):
    detail = client.get("/api/v1/dethi/1", headers=auth_tokens["gv"]).json()
    ma_ma_de = detail["ma_de_list"][0]["MaMaDe"]

    # 1. Xem trước JSON đề đã trộn
    prev_res = client.get(f"/api/v1/dethi/1/ma-de/{ma_ma_de}/paper-preview", headers=auth_tokens["gv"])
    assert prev_res.status_code == 200
    paper = prev_res.json()
    assert len(paper["questions"]) > 0
    for q in paper["questions"]:
        correct_opts = [o for o in q["lua_chon"] if o["LaDapAnDung"]]
        assert len(correct_opts) == 1
        assert correct_opts[0]["nhan"] == q["DapAnDung"]

    # 2. Xuất Word (.docx) 1 mã đề
    docx_res = client.get(f"/api/v1/dethi/1/ma-de/{ma_ma_de}/export-docx", headers=auth_tokens["gv"])
    assert docx_res.status_code == 200
    assert docx_res.content[:2] == b"PK"

    # 3. Xuất tất cả mã đề (.zip)
    zip_res = client.get("/api/v1/dethi/1/export-all-docx", headers=auth_tokens["gv"])
    assert zip_res.status_code == 200
    assert zip_res.content[:2] == b"PK"


def test_ma_tran_dap_an(auth_tokens):
    res = client.get("/api/v1/dethi/1/ma-tran-dap-an", headers=auth_tokens["gv"])
    assert res.status_code == 200
    data = res.json()
    assert "Matrix" in data
    assert len(data["Matrix"]) == 20


def test_dethi_cau_hoi_and_export_matrix(auth_tokens):
    res_q = client.get("/api/v1/dethi/1/cau-hoi", headers=auth_tokens["admin"])
    assert res_q.status_code == 200
    questions = res_q.json()
    assert len(questions) == 20
    assert "cau_hoi" in questions[0]

    res_xlsx = client.get("/api/v1/dethi/1/export-matrix-excel", headers=auth_tokens["admin"])
    assert res_xlsx.status_code == 200
    assert res_xlsx.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    res_tpl = client.get("/api/v1/dethi/template-import-excel", headers=auth_tokens["gv"])
    assert res_tpl.status_code == 200
    assert res_tpl.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    res_word_tpl = client.get("/api/v1/dethi/template-import-word", headers=auth_tokens["gv"])
    assert res_word_tpl.status_code == 200
    assert "wordprocessingml" in res_word_tpl.headers["content-type"]

    # Kiểm tra parse chính file Word mẫu (có tô đỏ, highlight, gạch chân, in đậm)
    res_parse = client.post(
        "/api/v1/dethi/parse-file",
        headers=auth_tokens["gv"],
        files={"file": ("Mau_Nhap_De_Thi.docx", res_word_tpl.content, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert res_parse.status_code == 200
    parsed = res_parse.json()
    assert parsed["count"] == 4
    assert parsed["auto_detected"] == 4
    assert parsed["needs_review"] == 0
    assert [q["DapAnDungIndex"] for q in parsed["questions"]] == [0, 1, 2, 3]


def test_chambai_list(auth_tokens):
    res = client.get("/api/v1/chambai/phieu", headers=auth_tokens["gv"])
    assert res.status_code == 200
    items = res.json()
    assert isinstance(items, list)
    if items:
        ma_phieu = items[0]["MaPhieu"]
        det = client.get(f"/api/v1/chambai/phieu/{ma_phieu}", headers=auth_tokens["gv"])
        assert det.status_code == 200
        assert "chi_tiet_bai_lam" in det.json()

    bao_diem_res = client.get("/api/v1/chambai/phieu/bao-diem", headers=auth_tokens["gv"])
    assert bao_diem_res.status_code == 200
    assert isinstance(bao_diem_res.json(), list)


def test_chambai_upload_che_do_ghi_ho_ten(auth_tokens):
    """Chế độ A: phiếu không có ô SBD -> không tự gán học sinh, chờ giáo viên chọn tên."""
    import cv2
    import numpy as np

    img = np.full((1400, 1000, 3), 255, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok

    res = client.post(
        "/api/v1/chambai/tai-len",
        headers=auth_tokens["gv"],
        data={"ma_de_thi": "1", "co_sbd": "false"},
        files={"file": ("phieu_trang.png", buf.tobytes(), "image/png")},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["MaHocSinh"] is None
    assert data["TrangThai"] == "CAN_XEM_LAI"

    # Dọn dữ liệu kiểm thử
    del_res = client.delete(f"/api/v1/chambai/phieu/{data['MaPhieu']}", headers=auth_tokens["gv"])
    assert del_res.status_code == 204


def test_chambai_upload_zip(auth_tokens, db):
    """Chấm hàng loạt qua tệp .zip: bỏ qua __MACOSX, chấm tiếp nếu 1 ảnh lỗi."""
    import io
    import zipfile
    import cv2
    import numpy as np
    from app.models.chambai import PhieuTraLoi, TrangThaiPhieuEnum

    img = np.full((1400, 1000, 3), 255, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("01_hs_a.png", buf.tobytes())
        zf.writestr("__MACOSX/._01_hs_a.png", b"junk")
        zf.writestr("02_corrupt.jpg", b"not-an-image")

    res = client.post(
        "/api/v1/chambai/tai-len-zip",
        headers=auth_tokens["gv"],
        data={"ma_de_thi": "1", "co_sbd": "false"},
        files={"file": ("lop_test.zip", zip_buf.getvalue(), "application/zip")},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["total"] == 2
    assert data["warning_count"] == 1
    assert data["error_count"] == 1
    assert data["results"][0]["filename"] == "01_hs_a.png"
    assert data["results"][0]["status"] == "warning"
    assert data["results"][1]["filename"] == "02_corrupt.jpg"
    assert data["results"][1]["status"] == "error"

    # Dọn dữ liệu kiểm thử
    ma_phieu = data["results"][0]["phieu"]["MaPhieu"]
    client.delete(f"/api/v1/chambai/phieu/{ma_phieu}", headers=auth_tokens["gv"])
    err_sheets = (
        db.query(PhieuTraLoi)
        .filter(PhieuTraLoi.TrangThai == TrangThaiPhieuEnum.XU_LY_LOI)
        .order_by(PhieuTraLoi.MaPhieu.desc())
        .limit(1)
        .all()
    )
    for es in err_sheets:
        client.delete(f"/api/v1/chambai/phieu/{es.MaPhieu}", headers=auth_tokens["gv"])


def test_thongke_lop(auth_tokens):
    res = client.get("/api/v1/thongke/dethi/1/lop", headers=auth_tokens["gv"])
    assert res.status_code == 200
    data = res.json()
    assert data["MaDeThi"] == 1


def test_export_excel(auth_tokens):
    res = client.get("/api/v1/thongke/dethi/1/export/excel", headers=auth_tokens["gv"])
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def test_export_csv(auth_tokens):
    res = client.get("/api/v1/thongke/dethi/1/export/csv", headers=auth_tokens["gv"])
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
