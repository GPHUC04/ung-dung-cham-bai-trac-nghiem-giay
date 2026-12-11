import React from 'react';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export const NotFound = () => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center">
      <div className="text-6xl font-black text-slate-300 mb-2">404</div>
      <h2 className="text-xl font-bold text-slate-800 mb-2">Không tìm thấy trang</h2>
      <p className="text-sm text-slate-500 max-w-sm mb-6">
        Trang bạn đang tìm kiếm không tồn tại hoặc bạn không có quyền truy cập.
      </p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-colors shadow-sm"
      >
        <Home className="w-4 h-4" />
        <span>Về Trang chủ</span>
      </Link>
    </div>
  );
};

