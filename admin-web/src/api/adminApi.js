import axiosClient from './axiosClient';

export const adminApi = {
  // Quản lý tài khoản (AD-01)
  getAccounts: (params = {}) => {
    return axiosClient.get('/admin/tai-khoan', { params });
  },

  approveAccount: (id) => {
    return axiosClient.post(`/admin/tai-khoan/${id}/phe-duyet`);
  },

  rejectAccount: (id, ly_do = '') => {
    return axiosClient.post(`/admin/tai-khoan/${id}/tu-choi`, null, {
      params: ly_do ? { ly_do } : {},
    });
  },

  lockAccount: (id, ly_do = '') => {
    return axiosClient.post(`/admin/tai-khoan/${id}/khoa`, null, {
      params: ly_do ? { ly_do } : {},
    });
  },

  unlockAccount: (id) => {
    return axiosClient.post(`/admin/tai-khoan/${id}/mo-khoa`);
  },

  createAccount: (payload) => {
    return axiosClient.post('/admin/tai-khoan', payload);
  },

  resetPassword: (id, mat_khau_moi = '') => {
    return axiosClient.post(`/admin/tai-khoan/${id}/dat-lai-mat-khau`, {
      mat_khau_moi: mat_khau_moi || null,
    });
  },

  updateQuota: (id, payload) => {
    return axiosClient.put(`/admin/tai-khoan/${id}/han-muc`, payload);
  },

  // Phân công chuyên môn duyệt môn học (AD-02 / AD-04)
  assignReviewSubjects: (userId, subjectIds) => {
    return axiosClient.put(`/admin/tai-khoan/${userId}/phan-cong-mon`, {
      danh_sach_ma_mon: subjectIds,
    });
  },

  // Nhật ký hệ thống (AD-05)
  getLogs: (params = { limit: 100, offset: 0 }) => {
    return axiosClient.get('/admin/nhat-ky', { params });
  },

  // Tổng quan vận hành hệ thống
  getSystemOverview: () => {
    return axiosClient.get('/admin/thong-ke-he-thong');
  },

  // Thống kê chuyên sâu Admin (5 nhóm) + Xuất CSV
  getAdminStatistics: (days = 30) => {
    return axiosClient.get('/admin/thong-ke-chi-tiet', { params: { days } });
  },
  exportAdminStatsCsv: async (days = 30) => {
    const res = await axiosClient.get('/admin/thong-ke-chi-tiet/export-csv', {
      params: { days },
      responseType: 'blob',
    });
    return res;
  },

  // Cấu hình hệ thống & Sao lưu
  getSystemConfig: () => axiosClient.get('/admin/cau-hinh'),
  updateSystemConfig: (payload) => axiosClient.put('/admin/cau-hinh', payload),
  exportLogsCsv: async () => {
    const res = await axiosClient.get('/admin/nhat-ky/export-csv', { responseType: 'blob' });
    return res;
  },
  downloadDbBackup: async () => {
    const res = await axiosClient.get('/admin/sao-luu-db', { responseType: 'blob' });
    return res;
  },

  // Quản lý Dữ liệu Tổng (Lớp học & Bài chấm toàn hệ thống)
  getAllClasses: (q = '') => axiosClient.get('/admin/lop-hoc', { params: q ? { q } : {} }),
  updateClassAdmin: (id, payload) => axiosClient.put(`/admin/lop-hoc/${id}`, payload),
  deleteClassAdmin: (id) => axiosClient.delete(`/admin/lop-hoc/${id}`),
  getAllSheets: (params = {}) => axiosClient.get('/admin/bai-cham', { params }),
  deleteSheetAdmin: (id) => axiosClient.delete(`/admin/bai-cham/${id}`),
};

