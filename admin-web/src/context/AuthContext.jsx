import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi } from '../api/authApi';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('admin_user_info');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('admin_access_token'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const verifyToken = async () => {
      const savedToken = localStorage.getItem('admin_access_token');
      if (savedToken) {
        try {
          const userData = await authApi.getMe();
          if (userData.TrangThaiTaiKhoan !== 'DA_KICH_HOAT') {
            logout();
          } else {
            setUser(userData);
            localStorage.setItem('admin_user_info', JSON.stringify(userData));
          }
        } catch (err) {
          logout();
        }
      }
      setIsLoading(false);
    };

    verifyToken();
  }, []);

  const login = async (ten_dang_nhap, mat_khau) => {
    const res = await authApi.login({ ten_dang_nhap, mat_khau });

    // Kiểm tra trạng thái tài khoản
    if (res.nguoi_dung?.TrangThaiTaiKhoan === 'CHO_DUYET') {
      throw new Error('Tài khoản của bạn đang chờ Quản trị viên phê duyệt!');
    }
    if (res.nguoi_dung?.TrangThaiTaiKhoan === 'BI_KHOA') {
      throw new Error('Tài khoản này hiện đang bị khóa. Vui lòng liên hệ Quản trị viên!');
    }
    if (res.nguoi_dung?.TrangThaiTaiKhoan !== 'DA_KICH_HOAT') {
      throw new Error('Tài khoản chưa được kích hoạt để sử dụng hệ thống.');
    }

    localStorage.setItem('admin_access_token', res.access_token);
    localStorage.setItem('admin_user_info', JSON.stringify(res.nguoi_dung));
    setToken(res.access_token);
    setUser(res.nguoi_dung);
    return res.nguoi_dung;
  };

  const updateUserLocal = (nextUser) => {
    setUser(nextUser);
    localStorage.setItem('admin_user_info', JSON.stringify(nextUser));
  };

  const logout = () => {
    localStorage.removeItem('admin_access_token');
    localStorage.removeItem('admin_user_info');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, updateUserLocal, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

