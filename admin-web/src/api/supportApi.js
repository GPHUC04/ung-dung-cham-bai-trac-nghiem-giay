import axiosClient from './axiosClient';

export const supportApi = {
  getAnnouncements: () => axiosClient.get('/ho-tro/thong-bao'),
  createAnnouncement: (payload) => axiosClient.post('/ho-tro/thong-bao', payload),
  updateAnnouncement: (id, payload) => axiosClient.put(`/ho-tro/thong-bao/${id}`, payload),
  deleteAnnouncement: (id) => axiosClient.delete(`/ho-tro/thong-bao/${id}`),

  reportOmrError: (payload) => axiosClient.post('/ho-tro/bao-loi-omr', payload),
  getMyOmrErrors: () => axiosClient.get('/ho-tro/bao-loi-cua-toi'),
  getOmrErrors: (trangThai = '') =>
    axiosClient.get('/ho-tro/bao-loi-omr', {
      params: trangThai ? { trang_thai: trangThai } : {},
    }),
  updateOmrError: (id, payload) => axiosClient.put(`/ho-tro/bao-loi-omr/${id}`, payload),
};

