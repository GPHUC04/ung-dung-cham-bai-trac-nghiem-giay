import axiosClient from './axiosClient';

export const omrTemplateApi = {
  getTemplates: (chiLayDangBat = false) => {
    return axiosClient.get('/mau-phieu-omr/', {
      params: { chi_lay_dang_bat: chiLayDangBat },
    });
  },
  createTemplate: (payload) => {
    return axiosClient.post('/mau-phieu-omr/', payload);
  },
  updateTemplate: (id, payload) => {
    return axiosClient.put(`/mau-phieu-omr/${id}`, payload);
  },
  deleteTemplate: (id) => {
    return axiosClient.delete(`/mau-phieu-omr/${id}`);
  },
};

