import axiosClient from './axiosClient';

export const authApi = {
  login: (credentials) => {
    return axiosClient.post('/auth/login', credentials);
  },
  register: (payload) => {
    return axiosClient.post('/auth/register', payload);
  },
  getMe: () => {
    return axiosClient.get('/auth/me');
  },
  updateProfile: (payload) => {
    return axiosClient.put('/auth/me', payload);
  },
  changePassword: (payload) => {
    return axiosClient.post('/auth/change-password', payload);
  },
  getNotifications: () => {
    return axiosClient.get('/auth/notifications');
  },
  globalSearch: (q) => {
    return axiosClient.get('/auth/search', { params: { q } });
  },
  getMyQuota: () => {
    return axiosClient.get('/auth/han-muc-cua-toi');
  },
};

