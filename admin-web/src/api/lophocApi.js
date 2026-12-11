import axiosClient from './axiosClient';

const triggerBlobDownload = (blobData, fallbackFilename) => {
  const blob = blobData instanceof Blob ? blobData : new Blob([blobData]);
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fallbackFilename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const lophocApi = {
  // Danh sách lớp & khối
  getClasses: () => axiosClient.get('/lophoc/'),

  getGrades: () => axiosClient.get('/danhmuc/', { params: { loai: 'KHOI_LOP' } }),

  getTeachers: () => axiosClient.get('/admin/taikhoan'),

  getClassDetail: (maLop) => axiosClient.get(`/lophoc/${maLop}`),

  createClass: (payload) => axiosClient.post('/lophoc/', payload),

  updateClass: (maLop, payload) => axiosClient.put(`/lophoc/${maLop}`, payload),

  deleteClass: (maLop) => axiosClient.delete(`/lophoc/${maLop}`),

  // Học sinh
  addStudent: (maLop, payload) => axiosClient.post(`/lophoc/${maLop}/hocsinh`, payload),

  bulkAddStudents: (maLop, danhSach) =>
    axiosClient.post(`/lophoc/${maLop}/hocsinh/bulk`, { danh_sach: danhSach }),

  importStudentsExcel: (maLop, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post(`/lophoc/${ma_lop_safe(maLop)}/hocsinh/import-excel`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  downloadTemplateExcel: async () => {
    const data = await axiosClient.get('/lophoc/hocsinh/template-excel', {
      responseType: 'blob',
    });
    triggerBlobDownload(data, 'Mau_Danh_Sach_Hoc_Sinh.xlsx');
  },

  updateStudent: (maLop, maHs, payload) =>
    axiosClient.put(`/lophoc/${maLop}/hocsinh/${maHs}`, payload),

  deleteStudent: (maLop, maHs) => axiosClient.delete(`/lophoc/${maLop}/hocsinh/${maHs}`),
};

const ma_lop_safe = (id) => encodeURIComponent(id);

