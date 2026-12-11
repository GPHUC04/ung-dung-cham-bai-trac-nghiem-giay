import axiosClient from './axiosClient';

export const nganHangApi = {
  // Lấy danh sách câu hỏi kèm các bộ lọc
  getQuestions: (params = {}) => {
    return axiosClient.get('/nganhang/cau-hoi', { params });
  },

  // Xem chi tiết một câu hỏi
  getQuestionDetail: (id) => {
    return axiosClient.get(`/nganhang/cau-hoi/${id}`);
  },

  // Tạo câu hỏi mới (GV-13)
  createQuestion: (data) => {
    return axiosClient.post('/nganhang/cau-hoi', data);
  },

  // Nhập hàng loạt câu hỏi từ file Word/Excel/TXT (GV-13)
  importBatchQuestions: (data) => {
    return axiosClient.post('/nganhang/cau-hoi/import-batch', data);
  },

  // Cập nhật câu hỏi (GV-13)
  updateQuestion: (id, data) => {
    return axiosClient.put(`/nganhang/cau-hoi/${id}`, data);
  },

  // Gửi đề xuất duyệt câu hỏi vào Kho chung (GV-13)
  submitQuestionForReview: (id) => {
    return axiosClient.post(`/nganhang/cau-hoi/${id}/gui-duyet`);
  },

  // Phê duyệt hoặc Từ chối câu hỏi (AD-02)
  reviewQuestion: (id, { TrangThaiDuyet, LyDoTuChoi = null }) => {
    return axiosClient.post(`/nganhang/cau-hoi/${id}/duyet`, {
      TrangThaiDuyet,
      LyDoTuChoi,
    });
  },

  // Xóa câu hỏi (nếu chưa được sử dụng trong đề thi)
  deleteQuestion: (id) => {
    return axiosClient.delete(`/nganhang/cau-hoi/${id}`);
  },
};

export const danhmucApi = {
  // Lấy danh mục chung (Lọc chuẩn theo param 'loai': MON_HOC, KHOI_LOP, NAM_HOC)
  getDanhMuc: (params = {}) => {
    return axiosClient.get('/danhmuc/', { params });
  },

  // Lấy riêng danh sách môn học
  getMonHoc: () => {
    return axiosClient.get('/danhmuc/', { params: { loai: 'MON_HOC' } });
  },

  // Lấy riêng danh sách khối lớp
  getKhoiLop: () => {
    return axiosClient.get('/danhmuc/', { params: { loai: 'KHOI_LOP' } });
  },

  // Lấy cây chủ đề / chương bài học theo môn
  getChuDe: (params = {}) => {
    return axiosClient.get('/danhmuc/chu-de/', { params });
  },

  // ── Quản trị danh mục (AD-03) ──────────────────────────────
  getByLoai: (loai) => {
    return axiosClient.get('/danhmuc/', { params: { loai } });
  },

  // Danh mục kèm số lượng dữ liệu đang sử dụng (Admin)
  getDanhMucQuanTri: (loai) => {
    return axiosClient.get('/danhmuc/quan-tri', { params: { loai } });
  },

  createDanhMuc: (LoaiDanhMuc, TenDanhMuc) => {
    return axiosClient.post('/danhmuc/', { LoaiDanhMuc, TenDanhMuc });
  },

  updateDanhMuc: (id, TenDanhMuc) => {
    return axiosClient.put(`/danhmuc/${id}`, { TenDanhMuc });
  },

  deleteDanhMuc: (id) => {
    return axiosClient.delete(`/danhmuc/${id}`);
  },

  // Cây chương / bài học của một môn kèm số câu hỏi
  getCayChuDe: (maMonHoc) => {
    return axiosClient.get('/danhmuc/chu-de/cay', { params: { ma_mon_hoc: maMonHoc } });
  },

  createChuDe: ({ TenChuDe, MaDanhMuc, MaChuDeCha = null }) => {
    return axiosClient.post('/danhmuc/chu-de/', { TenChuDe, MaDanhMuc, MaChuDeCha });
  },

  updateChuDe: (id, TenChuDe) => {
    return axiosClient.put(`/danhmuc/chu-de/${id}`, { TenChuDe });
  },

  deleteChuDe: (id) => {
    return axiosClient.delete(`/danhmuc/chu-de/${id}`);
  },
};

