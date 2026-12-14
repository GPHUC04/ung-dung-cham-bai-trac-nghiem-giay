import React, { useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Lock,
  User,
  Mail,
  UserPlus,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ScanLine,
  FileSpreadsheet,
  Printer,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../api/authApi';

const REMEMBER_KEY = 'omr_remember_username';

const PERSONAL_FEATURES = [
  {
    icon: FileSpreadsheet,
    title: 'Tạo đề & Trộn mã đề từ Word',
    desc: 'Tải trực tiếp file .docx, tự tách câu hỏi và sinh bộ mã đề hoán vị trong vài giây.',
  },
  {
    icon: Printer,
    title: 'In phiếu OMR & Bảng SBD chuẩn A4',
    desc: 'Thư viện mẫu phiếu 20–60 câu tương thích máy in văn phòng và điện thoại.',
  },
  {
    icon: ScanLine,
    title: 'Chấm tự động bằng Ảnh, ZIP & Webcam',
    desc: 'Nhận diện 4 góc phiếu, đọc SBD, mã đề và tính điểm tức thì cho cả lớp.',
  },
  {
    icon: BarChart3,
    title: 'Sổ điểm & Không gian dữ liệu riêng tư',
    desc: 'Lớp học, ngân hàng câu hỏi và bảng điểm được quản lý độc lập theo từng tài khoản.',
  },
];

export const Login = () => {
  const savedUsername = useMemo(() => {
    try {
      return localStorage.getItem(REMEMBER_KEY) || '';
    } catch {
      return '';
    }
  }, []);

  const [mode, setMode] = useState('login'); // 'login' | 'register'

  // Login state
  const [username, setUsername] = useState(savedUsername);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(savedUsername));
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Register state
  const [hoTen, setHoTen] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || '/';
  const isExpired = useMemo(
    () => new URLSearchParams(location.search).get('expired') === 'true',
    [location.search]
  );

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccessMsg('');
  };

  // Đánh giá nhanh độ mạnh mật khẩu khi đăng ký
  const passwordStrength = useMemo(() => {
    if (!regPassword) return null;
    if (regPassword.length < 6) {
      return { label: 'Quá ngắn (tối thiểu 6 ký tự)', pct: 25, cls: 'bg-rose-500', textCls: 'text-rose-600' };
    }
    const hasLetter = /[a-zA-Z]/.test(regPassword);
    const hasNumber = /\d/.test(regPassword);
    const hasSpecialOrLong = regPassword.length >= 9 || /[^a-zA-Z0-9]/.test(regPassword);
    if (hasLetter && hasNumber && hasSpecialOrLong) {
      return { label: 'Mật khẩu mạnh', pct: 100, cls: 'bg-emerald-500', textCls: 'text-emerald-600' };
    }
    if (hasLetter && hasNumber) {
      return { label: 'Mật khẩu khá tốt', pct: 70, cls: 'bg-blue-500', textCls: 'text-blue-600' };
    }
    return { label: 'Mật khẩu trung bình', pct: 50, cls: 'bg-amber-500', textCls: 'text-amber-600' };
  }, [regPassword]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError('');
      await login(cleanUser, password);
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_KEY, cleanUser);
        } else {
          localStorage.removeItem(REMEMBER_KEY);
        }
      } catch {
        // Bỏ qua nếu trình duyệt chặn localStorage
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Tên đăng nhập hoặc mật khẩu chưa chính xác.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanName = hoTen.trim();
    const cleanRegUser = regUsername.trim().toLowerCase();
    const cleanEmail = regEmail.trim();

    if (!cleanName || !cleanRegUser || !regPassword || !regConfirmPassword) {
      setError('Vui lòng điền đầy đủ Họ tên, Tên đăng nhập và Mật khẩu.');
      return;
    }
    if (cleanRegUser.length < 3) {
      setError('Tên đăng nhập phải có ít nhất 3 ký tự.');
      return;
    }
    if (!/^[a-z0-9_.-]+$/.test(cleanRegUser)) {
      setError('Tên đăng nhập chỉ nên gồm chữ không dấu, số và ký tự _ . - (không có khoảng trắng).');
      return;
    }
    if (regPassword.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = {
        ho_ten: cleanName,
        ten_dang_nhap: cleanRegUser,
        mat_khau: regPassword,
        mat_khau_xac_nhan: regConfirmPassword,
        ...(cleanEmail ? { email: cleanEmail } : {}),
      };
      const res = await authApi.register(payload);
      setSuccessMsg(res.message || 'Tạo tài khoản cá nhân thành công!');

      // Tự động đăng nhập ngay nếu tài khoản được kích hoạt tự động
      try {
        await login(cleanRegUser, regPassword);
        try {
          localStorage.setItem(REMEMBER_KEY, cleanRegUser);
        } catch {
          // ignore
        }
        navigate('/', { replace: true });
      } catch {
        setUsername(cleanRegUser);
        setPassword('');
        setMode('login');
      }
    } catch (err) {
      setError(err.message || 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Hiệu ứng ánh sáng nền */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 sm:w-96 h-80 sm:h-96 bg-blue-500/15 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 sm:w-96 h-80 sm:h-96 bg-indigo-500/15 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-4xl my-auto">
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Cột trái: Giới thiệu không gian làm việc cá nhân (hiển thị trên Desktop) */}
          <div className="hidden lg:flex lg:col-span-5 bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 text-white p-8 flex-col justify-between relative overflow-hidden">
            <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-blue-500/20 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="inline-flex items-center gap-3.5 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shadow-lg shadow-black/25 shrink-0">
                  <img
                    src="/logo.png"
                    alt="OMR Portal Logo"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="font-bold text-lg leading-tight">OMR Portal</div>
                  <div className="text-xs text-blue-300 font-medium">Không gian Chấm bài Cá nhân</div>
                </div>
              </div>

              <h2 className="text-xl font-bold leading-snug text-white mb-2">
                Trợ lý chấm trắc nghiệm &amp; quản lý lớp học dành riêng cho bạn
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed mb-6">
                Tự tạo tài khoản cá nhân trong 30 giây để bắt đầu quản lý đề thi, in phiếu OMR và chấm bài tự động mọi lúc.
              </p>

              <div className="space-y-4">
                {PERSONAL_FEATURES.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center shrink-0 mt-0.5 text-blue-300">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-white">{item.title}</div>
                        <div className="text-[11px] text-slate-300/90 leading-relaxed mt-0.5">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-white/10 text-[11px] text-slate-400">
              Dữ liệu lớp học, ngân hàng câu hỏi và kết quả chấm bài được bảo mật độc lập cho từng tài khoản cá nhân.
            </div>
          </div>

          {/* Cột phải: Form Đăng nhập / Đăng ký cá nhân */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
            {/* Header kèm Logo ứng dụng nổi bật ở cả Đăng nhập & Đăng ký */}
            <div className="flex items-center gap-3.5 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200/90 p-1.5 flex items-center justify-center shadow-sm shrink-0">
                <img
                  src="/logo.png"
                  alt="OMR Portal Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                  {mode === 'login' ? 'Chào mừng bạn quay lại' : 'Tạo tài khoản cá nhân mới'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {mode === 'login'
                    ? 'Đăng nhập vào không gian làm việc của bạn để tiếp tục.'
                    : 'Đăng ký miễn phí để quản lý lớp học, trộn đề và chấm phiếu OMR.'}
                </p>
              </div>
            </div>

            {/* Thanh chuyển Tab */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl mb-5 border border-slate-200/70">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                  mode === 'register'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Đăng ký cá nhân
              </button>
            </div>

            {/* Thông báo hết phiên */}
            {isExpired && !error && mode === 'login' && (
              <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-amber-800 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.</span>
              </div>
            )}

            {/* Thông báo lỗi / thành công */}
            {error && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-700 text-xs sm:text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-emerald-700 text-xs sm:text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Tên đăng nhập
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Nhập tên đăng nhập của bạn"
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu"
                      required
                      className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      tabIndex={-1}
                      aria-label={showLoginPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                    >
                      {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Ghi nhớ tên đăng nhập trên thiết bị này</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-semibold text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-70 min-h-[44px]"
                >
                  {isSubmitting ? (
                    <span>Đang đăng nhập...</span>
                  ) : (
                    <>
                      <span>Vào không gian làm việc</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <p className="text-center text-xs text-slate-500 pt-2">
                  Chưa có tài khoản cá nhân?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Đăng ký miễn phí ngay
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Họ và tên hiển thị <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      autoComplete="name"
                      value={hoTen}
                      onChange={(e) => setHoTen(e.target.value)}
                      placeholder="VD: Nguyễn Minh Anh"
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Tên đăng nhập <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        autoComplete="username"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value.replace(/\s+/g, ''))}
                        placeholder="VD: minhanh"
                        required
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Email cá nhân (tùy chọn)
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="ban@email.com"
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Mật khẩu <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        required
                        className="w-full pl-9 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPass((v) => !v)}
                        tabIndex={-1}
                        aria-label={showRegPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                      >
                        {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Nhập lại mật khẩu <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Xác nhận mật khẩu"
                        required
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                      />
                    </div>
                  </div>
                </div>

                {passwordStrength && (
                  <div className="space-y-1">
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${passwordStrength.cls}`}
                        style={{ width: `${passwordStrength.pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-medium ${passwordStrength.textCls}`}>
                        {passwordStrength.label}
                      </span>
                      {regConfirmPassword && (
                        <span
                          className={`font-medium ${
                            regPassword === regConfirmPassword ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {regPassword === regConfirmPassword ? 'Mật khẩu khớp' : 'Chưa khớp mật khẩu'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-semibold text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-70 min-h-[44px]"
                >
                  {isSubmitting ? (
                    <span>Đang khởi tạo không gian cá nhân...</span>
                  ) : (
                    <>
                      <span>Tạo tài khoản &amp; Bắt đầu ngay</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                <p className="text-center text-xs text-slate-500 pt-1">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Đăng nhập ngay
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
