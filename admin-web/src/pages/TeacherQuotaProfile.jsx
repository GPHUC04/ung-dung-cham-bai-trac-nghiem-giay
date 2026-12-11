import React, { useCallback, useEffect, useState } from 'react';
import {
  School,
  BookOpen,
  ScanLine,
  User,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileSpreadsheet,
  Users,
} from 'lucide-react';
import { Header } from '../components/Header';
import { authApi } from '../api/authApi';
import { useAuth } from '../context/AuthContext';

const QuotaCard = ({ title, icon: Icon, used, limit, pct, unit, colorClass = 'text-blue-600 bg-blue-50' }) => {
  const safePct = Math.min(100, Math.max(0, pct || 0));
  const barColor =
    safePct >= 90 ? 'bg-rose-500' : safePct >= 80 ? 'bg-amber-500' : 'bg-blue-600';

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5 hover:-translate-y-0.5 hover:shadow-md transition-all">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colorClass}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {used} <span className="text-sm font-medium text-slate-400">/ {limit} {unit}</span>
            </div>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 text-xs font-bold rounded-full border ${
            safePct >= 90
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : safePct >= 80
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {pct}%
        </span>
      </div>

      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${safePct}%` }} />
      </div>

      <div className="mt-2.5 text-xs text-slate-500 flex items-center justify-between">
        <span>Còn lại: <strong>{Math.max(0, limit - used)}</strong> {unit}</span>
        {safePct >= 80 && (
          <span className="text-amber-700 font-semibold inline-flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Sắp đạt trần
          </span>
        )}
      </div>
    </div>
  );
};

export const TeacherQuotaProfile = () => {
  const { user, refreshUser } = useAuth();
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(true);

  // Profile form
  const [hoTen, setHoTen] = useState(user?.HoTen || '');
  const [email, setEmail] = useState(user?.Email || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form
  const [matKhauCu, setMatKhauCu] = useState('');
  const [matKhauMoi, setMatKhauMoi] = useState('');
  const [xacNhanMatKhau, setXacNhanMatKhau] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setError('');
    setTimeout(() => setToast(''), 3500);
  };

  const loadQuota = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authApi.getMyQuota();
      setQuota(res);
      if (res?.HoTen) setHoTen(res.HoTen);
      if (res?.Email !== undefined) setEmail(res.Email || '');
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuota();
  }, [loadQuota]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');
    try {
      await authApi.updateProfile({
        ho_ten: hoTen.trim(),
        email: email.trim() || null,
      });
      if (refreshUser) await refreshUser();
      await loadQuota();
      showToast('Đã cập nhật thông tin hồ sơ cá nhân.');
    } catch (err) {
      setError(err?.response?.data?.detail || 'Cập nhật hồ sơ thất bại.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    if (matKhauMoi.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (matKhauMoi !== xacNhanMatKhau) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setSavingPass(true);
    try {
      await authApi.changePassword({
        mat_khau_cu: matKhauCu,
        mat_khau_moi: matKhauMoi,
      });
      setMatKhauCu('');
      setMatKhauMoi('');
      setXacNhanMatKhau('');
      showToast('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setError(err?.response?.data?.detail || 'Đổi mật khẩu thất bại.');
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        title="Hạn mức (Quota) & Hồ sơ"
        subtitle="Theo dõi mức sử dụng tài nguyên cá nhân và quản lý thông tin tài khoản giáo viên"
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Thanh tiêu đề phần Quota */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Hạn mức tài nguyên cá nhân (Quota)</h2>
            <p className="text-xs text-slate-500">
              Nếu cần mở rộng giới hạn lớp học, câu hỏi hoặc lượt chấm tháng, hãy liên hệ Quản trị viên
            </p>
          </div>
          <button
            onClick={loadQuota}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>

        {/* 3 thẻ Quota chính */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <QuotaCard
            title="Hạn mức Lớp học"
            icon={School}
            used={quota?.da_dung_lop ?? 0}
            limit={quota?.gioi_han_lop ?? 10}
            pct={quota?.pct_lop ?? 0}
            unit="lớp"
            colorClass="text-blue-600 bg-blue-50"
          />
          <QuotaCard
            title="Ngân hàng Câu hỏi"
            icon={BookOpen}
            used={quota?.da_dung_cau_hoi ?? 0}
            limit={quota?.gioi_han_cau_hoi ?? 500}
            pct={quota?.pct_cau_hoi ?? 0}
            unit="câu"
            colorClass="text-indigo-600 bg-indigo-50"
          />
          <QuotaCard
            title="Lượt chấm OMR tháng này"
            icon={ScanLine}
            used={quota?.da_dung_luot_cham_thang ?? 0}
            limit={quota?.gioi_han_luot_cham_thang ?? 1000}
            pct={quota?.pct_cham_thang ?? 0}
            unit="phiếu"
            colorClass="text-emerald-600 bg-emerald-50"
          />
        </div>

        {/* Thống kê tích lũy nhỏ */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <Users className="w-5 h-5 text-blue-600" />
            <div>
              <div className="text-xs text-slate-500">Tổng học sinh đang quản lý</div>
              <div className="text-lg font-bold text-slate-900">{quota?.tong_hoc_sinh ?? 0}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            <div>
              <div className="text-xs text-slate-500">Tổng đề thi gốc đã tạo</div>
              <div className="text-lg font-bold text-slate-900">{quota?.tong_de_thi ?? 0}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <ScanLine className="w-5 h-5 text-emerald-600" />
            <div>
              <div className="text-xs text-slate-500">Tổng phiếu OMR đã chấm (tích lũy)</div>
              <div className="text-lg font-bold text-slate-900">{quota?.tong_phieu_da_cham ?? 0}</div>
            </div>
          </div>
        </div>

        {/* 2 Form: Cập nhật hồ sơ & Đổi mật khẩu */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Thông tin Hồ sơ Giáo viên</h3>
                <p className="text-xs text-slate-500">Tên đăng nhập: <span className="font-mono font-semibold">@{quota?.TenDangNhap || user?.TenDangNhap}</span></p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Họ và tên hiển thị</label>
                <input
                  type="text"
                  value={hoTen}
                  onChange={(e) => setHoTen(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email liên hệ</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="giaovien@example.com"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors disabled:opacity-60"
              >
                {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi hồ sơ'}
              </button>
            </form>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Đổi mật khẩu đăng nhập</h3>
                <p className="text-xs text-slate-500">Nên đặt mật khẩu tối thiểu 6 ký tự để bảo vệ tài khoản</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  value={matKhauCu}
                  onChange={(e) => setMatKhauCu(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mật khẩu mới</label>
                  <input
                    type="password"
                    value={matKhauMoi}
                    onChange={(e) => setMatKhauMoi(e.target.value)}
                    required
                    minLength={6}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nhập lại mật khẩu mới</label>
                  <input
                    type="password"
                    value={xacNhanMatKhau}
                    onChange={(e) => setXacNhanMatKhau(e.target.value)}
                    required
                    minLength={6}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPass}
                className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition-colors disabled:opacity-60"
              >
                {savingPass ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};

export default TeacherQuotaProfile;

