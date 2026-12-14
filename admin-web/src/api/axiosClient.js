import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

const axiosClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor đính kèm JWT Bearer Token
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('admin_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor xử lý lỗi 401 Token hết hạn
axiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('admin_access_token');
      localStorage.removeItem('admin_user_info');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login?expired=true';
      }
    }
    const rawDetail = error.response?.data?.detail;
    const message = Array.isArray(rawDetail)
      ? rawDetail.map((item) => item?.msg || JSON.stringify(item)).join('; ')
      : rawDetail || error.message || 'Có lỗi xảy ra';
    return Promise.reject(new Error(message));
  }
);

export default axiosClient;

