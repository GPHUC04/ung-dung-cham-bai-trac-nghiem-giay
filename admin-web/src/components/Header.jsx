import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Calendar,
  Bell,
  ChevronDown,
  User,
  KeyRound,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  GraduationCap,
  FileSpreadsheet,
  School,
  ClipboardCheck,
  X,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import { useAcademicTerm } from '../context/AcademicTermContext';
import { authApi } from '../api/authApi';
import { ProfileSettingsModal } from './ProfileSettingsModal';

const getInitials = (name) => {
  if (!name) return 'GV';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const Header = ({ title, subtitle }) => {
  const { user, logout } = useAuth();
  const isAdmin = user?.VaiTro === 'QUAN_TRI';
  const { toggleSidebar } = useSidebar();
  const { termId, setTermId, currentTerm, termOptions } = useAcademicTerm();
  const navigate = useNavigate();

  // Global Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchInputRef = useRef(null);
  const searchBoxRef = useRef(null);

  // Popovers
  const [termMenuOpen, setTermMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const termRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  // Notifications
  const [notifData, setNotifData] = useState({
    can_xem_lai_count: 0,
    cho_duyet_count: 0,
    total_badge: 0,
    recent_issues: [],
  });

  // Profile / Change Password Modal
  const [profileModal, setProfileModal] = useState({ isOpen: false, tab: 'profile' });

  const fetchNotifications = async () => {
    try {
      const data = await authApi.getNotifications();
      if (data) setNotifData(data);
    } catch {
      // Bỏ qua lỗi mạng nền
    }
  };

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 60000);
    return () => clearInterval(timer);
  }, []);

  // Phím tắt Ctrl+K / Cmd+K mở tìm kiếm toàn cục
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setTermMenuOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Đóng popover khi click ra ngoài
  useEffect(() => {
    const onClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) setSearchOpen(false);
      if (termRef.current && !termRef.current.contains(e.target)) setTermMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  // Debounce Global Search
  useEffect(() => {
    const kw = searchQuery.trim();
    if (!kw) {
      setSearchResults(null);
      setIsSearching(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setIsSearching(true);
        const res = await authApi.globalSearch(kw);
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      } finally {
        setIsSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const totalSearchHits = searchResults
    ? (searchResults.students?.length || 0) +
      (searchResults.classes?.length || 0) +
      (searchResults.exams?.length || 0) +
      (searchResults.ma_de?.length || 0) +
      (searchResults.sheets?.length || 0)
    : 0;

  const goToResult = (path) => {
    setSearchOpen(false);
    setMobileSearchOpen(false);
    navigate(path);
  };

  return (
    <>
      <header className="h-16 sm:h-18 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-5 lg:px-7 flex items-center justify-between gap-3 sticky top-0 z-30 shadow-2xs">
        {/* LEFT: Mobile Menu + Tiêu đề trang */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 lg:flex-initial lg:max-w-[300px] xl:max-w-[360px]">
          <button
            onClick={toggleSidebar}
            aria-label="Mở menu quản trị"
            className="p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors lg:hidden shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <h2 className="text-sm sm:text-base lg:text-lg font-bold text-slate-900 tracking-tight truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-slate-500 truncate hidden xl:block">{subtitle}</p>
            )}
          </div>
        </div>

        {/* CENTER: Global Search Bar (chỉ hiển thị cho Giáo viên) */}
        {!isAdmin && (
        <div ref={searchBoxRef} className="hidden md:block relative flex-1 max-w-md mx-2">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Tìm SBD, tên học sinh, lớp, mã đề..."
              className="w-full pl-9 pr-14 py-2 text-xs sm:text-sm bg-slate-100/80 hover:bg-slate-100 focus:bg-white border border-slate-200/80 focus:border-blue-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 placeholder-slate-400 transition-all"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults(null);
                }}
                className="absolute right-2.5 p-0.5 text-slate-400 hover:text-slate-600 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white border border-slate-200 rounded-md absolute right-2.5 pointer-events-none">
                ⌘K
              </kbd>
            )}
          </div>

          {/* Dropdown Kết quả tìm kiếm */}
          {searchOpen && searchQuery.trim() && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 max-h-[70vh] overflow-y-auto">
              {isSearching ? (
                <div className="p-4 text-center text-xs text-slate-400">Đang tìm kiếm...</div>
              ) : totalSearchHits === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  Không tìm thấy kết quả nào cho <strong>"{searchQuery}"</strong>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {searchResults.students?.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Học sinh
                      </div>
                      {searchResults.students.map((st) => (
                        <button
                          key={st.MaHocSinh}
                          type="button"
                          onClick={() => goToResult('/lop-hoc')}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center justify-between text-left transition-colors"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-800">
                            <GraduationCap className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{st.HoTen}</span>
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            SBD: {st.SoBaoDanh} • Lớp {st.TenLop}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.classes?.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Lớp học
                      </div>
                      {searchResults.classes.map((cls) => (
                        <button
                          key={cls.MaLop}
                          type="button"
                          onClick={() => goToResult('/lop-hoc')}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center gap-2 text-left font-semibold text-slate-800"
                        >
                          <School className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Lớp {cls.TenLop}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {(searchResults.exams?.length > 0 || searchResults.ma_de?.length > 0) && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Đề thi &amp; Mã đề
                      </div>
                      {searchResults.exams?.map((ex) => (
                        <button
                          key={`ex-${ex.MaDeThi}`}
                          type="button"
                          onClick={() => goToResult('/de-thi')}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center justify-between text-left"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-800 truncate">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span className="truncate">{ex.TenDeThi}</span>
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                            {ex.SoCau} câu
                          </span>
                        </button>
                      ))}
                      {searchResults.ma_de?.map((md) => (
                        <button
                          key={`md-${md.MaMaDe}`}
                          type="button"
                          onClick={() => goToResult('/de-thi')}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center justify-between text-left"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-800 truncate">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>Mã đề {md.SoHieuMaDe}</span>
                          </span>
                          <span className="text-[11px] text-slate-400 truncate max-w-[160px]">
                            {md.TenDeThi}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.sheets?.length > 0 && (
                    <div className="p-2">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Phiếu bài thi đã chấm
                      </div>
                      {searchResults.sheets.map((sh) => (
                        <button
                          key={sh.MaPhieu}
                          type="button"
                          onClick={() => goToResult('/lich-su-cham')}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center justify-between text-left"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-800 truncate">
                            <ClipboardCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              Phiếu #{sh.MaPhieu} {sh.TenHocSinh ? `— ${sh.TenHocSinh}` : ''}
                            </span>
                          </span>
                          <span className="font-mono font-bold text-slate-700 shrink-0 ml-2">
                            {sh.Diem !== null && sh.Diem !== undefined
                              ? `${Number(sh.Diem).toFixed(2)}đ`
                              : '--'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* RIGHT: Mobile Search Btn + Term Switcher + Notifications + Profile Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Nút mở tìm kiếm trên mobile (chỉ cho Giáo viên) */}
          {!isAdmin && (
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl"
              aria-label="Tìm kiếm"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Bộ lọc Năm học / Học kỳ (chỉ cho Giáo viên) */}
          {!isAdmin && (
          <div ref={termRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setTermMenuOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                termId !== 'ALL'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
              title="Lọc ngữ cảnh Năm học / Học kỳ"
            >
              <Calendar className="w-3.5 h-3.5 shrink-0 text-blue-600" />
              <span className="hidden sm:inline">{currentTerm.shortLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {termMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 z-50">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Năm học &amp; Học kỳ
                </div>
                {termOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTermId(opt.id);
                      setTermMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                      termId === opt.id
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {termId === opt.id && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          )}

          {/* Trạng thái hệ thống + Chuông thông báo */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setTermMenuOpen(false);
                setProfileOpen(false);
                fetchNotifications();
              }}
              className="relative p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors"
              title="Trạng thái hệ thống & Thông báo bài cần duyệt"
            >
              <Bell className="w-4 h-4" />
              <span
                className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"
                title="Hệ thống sẵn sàng"
              />
              {notifData.total_badge > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                  {notifData.total_badge > 99 ? '99+' : notifData.total_badge}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Thông báo &amp; Trạng thái</span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Sẵn sàng
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {user?.VaiTro === 'QUAN_TRI' && notifData.cho_duyet_count > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/tai-khoan');
                      }}
                      className="w-full p-3.5 hover:bg-blue-50/60 flex items-start gap-2.5 text-left"
                    >
                      <Users className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-slate-800">
                          {notifData.cho_duyet_count} tài khoản giáo viên chờ duyệt
                        </div>
                        <div className="text-[11px] text-slate-500">Nhấp để mở trang phê duyệt</div>
                      </div>
                    </button>
                  )}

                  {user?.VaiTro === 'QUAN_TRI' && notifData.omr_errors_new_count > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/thong-bao-ho-tro');
                      }}
                      className="w-full p-3.5 hover:bg-rose-50/60 flex items-start gap-2.5 text-left"
                    >
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-slate-800">
                          {notifData.omr_errors_new_count} phiếu báo lỗi OMR mới
                        </div>
                        <div className="text-[11px] text-slate-500">Nhấp để xem &amp; hỗ trợ giáo viên</div>
                      </div>
                    </button>
                  )}

                  {Array.isArray(notifData.system_announcements) &&
                    notifData.system_announcements.map((tb) => (
                      <div key={tb.MaThongBao} className="p-3.5 bg-blue-50/30 space-y-1">
                        <div className="font-bold text-blue-900">{tb.TieuDe}</div>
                        <div className="text-[11px] text-slate-600 line-clamp-2">{tb.NoiDung}</div>
                      </div>
                    ))}

                  {notifData.can_xem_lai_count === 0 ? (
                    <div className="p-5 text-center text-slate-500">
                      <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-1.5" />
                      Tuyệt vời! Không có bài thi nào tô mờ hoặc cần duyệt.
                    </div>
                  ) : (
                    <>
                      <div className="px-3.5 py-2 bg-amber-50/70 text-amber-800 font-semibold flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          <span>{notifData.can_xem_lai_count} phiếu cần xem lại / lỗi</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate('/lich-su-cham');
                          }}
                          className="text-blue-700 hover:underline font-bold"
                        >
                          Xử lý ngay →
                        </button>
                      </div>
                      {notifData.recent_issues.map((item) => (
                        <button
                          key={item.MaPhieu}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate('/lich-su-cham');
                          }}
                          className="w-full px-3.5 py-2.5 hover:bg-slate-50 text-left flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate">
                              Phiếu #{item.MaPhieu} • {item.TenHocSinh || 'Chưa khớp SBD'}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {item.TenDeThi} {item.TenLop ? `• Lớp ${item.TenLop}` : ''}
                            </div>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            Xem lại
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Cụm Thông tin Tài khoản (Profile Dropdown) */}
          <div ref={profileRef} className="relative pl-1 sm:pl-2 border-l border-slate-200">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setTermMenuOpen(false);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 px-2 py-1 rounded-xl hover:bg-slate-100 transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-2xs">
                {getInitials(user?.HoTen)}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-bold text-slate-900 max-w-[130px] truncate">
                  {user?.HoTen || user?.TenDangNhap}
                </div>
                <div className="text-[10px] font-semibold text-blue-600">
                  {user?.VaiTro === 'QUAN_TRI' ? 'Quản trị viên' : 'Giáo viên'}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 p-1.5 z-50 text-xs">
                <div className="px-3 py-2 border-b border-slate-100 mb-1">
                  <div className="font-bold text-slate-900 truncate">{user?.HoTen}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    @{user?.TenDangNhap} {user?.Email ? `• ${user.Email}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setProfileModal({ isOpen: true, tab: 'profile' });
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2"
                >
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  <span>Cài đặt tài khoản</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setProfileModal({ isOpen: true, tab: 'password' });
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2"
                >
                  <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Đổi mật khẩu</span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    logout();
                    navigate('/login');
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Thanh tìm kiếm mở rộng trên Mobile */}
      {mobileSearchOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2.5 sticky top-16 z-20 shadow-sm">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Tìm SBD, tên học sinh, lớp, mã đề..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-100 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="absolute right-2.5 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modal Hồ sơ cá nhân & Đổi mật khẩu */}
      <ProfileSettingsModal
        isOpen={profileModal.isOpen}
        initialTab={profileModal.tab}
        onClose={() => setProfileModal({ isOpen: false, tab: 'profile' })}
      />
    </>
  );
};
