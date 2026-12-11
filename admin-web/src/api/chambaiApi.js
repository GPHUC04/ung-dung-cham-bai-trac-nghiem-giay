import axiosClient from './axiosClient';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
const API_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, '');

export const getSheetImageUrl = (duongDanAnhGoc) => {
  if (!duongDanAnhGoc) return '';
  if (/^https?:\/\//i.test(duongDanAnhGoc)) return duongDanAnhGoc;
  const cleanPath = duongDanAnhGoc.replace(/^\/+/, '');
  return `${API_ORIGIN}/${cleanPath}`;
};

export const chambaiApi = {
  // Danh sách phiếu đã chấm
  getSheets: (params = {}) => axiosClient.get('/chambai/phieu', { params }),

  // Tải hàng loạt chi tiết phiếu kèm đáp án từng câu để in Phiếu Báo Điểm cá nhân
  getScoreCards: (params = {}) => axiosClient.get('/chambai/phieu/bao-diem', { params }),

  // Chi tiết 1 phiếu kèm từng câu trả lời
  getSheetDetail: (maPhieu) => axiosClient.get(`/chambai/phieu/${maPhieu}`),

  // Tải ảnh phiếu lên chấm OMR
  uploadSheet: ({ maDeThi, maLop, file, coSbd = true }) => {
    const formData = new FormData();
    formData.append('ma_de_thi', maDeThi);
    if (maLop) formData.append('ma_lop', maLop);
    formData.append('co_sbd', coSbd ? 'true' : 'false');
    formData.append('file', file);
    return axiosClient.post('/chambai/tai-len', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Tải tệp nén .zip chứa nhiều ảnh phiếu lên chấm hàng loạt (fallback phía server)
  uploadZip: ({ maDeThi, maLop, file, coSbd = true }) => {
    const formData = new FormData();
    formData.append('ma_de_thi', maDeThi);
    if (maLop) formData.append('ma_lop', maLop);
    formData.append('co_sbd', coSbd ? 'true' : 'false');
    formData.append('file', file);
    return axiosClient.post('/chambai/tai-len-zip', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });
  },

  // Giáo viên sửa tay đáp án / gán lại Học sinh / gán lại Mã đề (GV-07)
  updateSheetManual: (maPhieu, payload) =>
    axiosClient.put(`/chambai/phieu/${maPhieu}/sua-tay`, payload),

  // Chốt lưu kết quả chính thức (DA_LUU)
  lockSheet: (maPhieu) => axiosClient.post(`/chambai/phieu/${maPhieu}/chot-luu`),

  // Xóa phiếu
  deleteSheet: (maPhieu) => axiosClient.delete(`/chambai/phieu/${maPhieu}`),
};

