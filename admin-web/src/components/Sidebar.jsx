import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  BookOpen,
  BarChart3,
  GraduationCap,
  School,
  FileSpreadsheet,
  ClipboardCheck,
  UserPlus,
  Activity,
  HardDrive,
  Layers,
  ShieldAlert,
  ScanLine,
  Printer,
  Award,
  Bell,
  Gauge,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';

export const Sidebar = () => {
  const { user, logout } = useAuth();
  const { isOpen, closeSidebar } = useSidebar();

  const isTeacher = user?.VaiTro === 'GIAO_VIEN';

  const NAV_ITEMS = !isTeacher
    ? [
        {
          label: 'Tổng quan Hệ thống',
          path: '/',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          label: 'Quản lý Tài khoản',
          path: '/tai-khoan',
          icon: Users,
          badge: null,
        },
        {
          label: 'Quản lý Dữ liệu Tổng',
          path: '/du-lieu-he-thong',
          icon: School,
          badge: null,
        },
        {
          label: 'Mẫu phiếu OMR',
          path: '/mau-phieu-omr',
          icon: FileSpreadsheet,
          badge: null,
        },
        {
          label: 'Thông báo & Hỗ trợ',
          path: '/thong-bao-ho-tro',
          icon: ClipboardCheck,
          badge: null,
        },
        {
          label: 'Nhật ký & Cấu hình',
          path: '/nhat-ky',
          icon: ShieldCheck,
          badge: null,
        },
      ]
    : [
        {
          label: 'Tổng quan (KPI)',
          path: '/',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          label: 'Lớp học & Học sinh',
          path: '/lop-hoc',
          icon: School,
          badge: null,
        },
        {
          label: 'Ngân hàng câu hỏi',
          path: '/ngan-hang',
          icon: BookOpen,
          badge: null,
        },
        {
          label: 'Đề thi & Trộn mã đề',
          path: '/de-thi',
          icon: FileSpreadsheet,
          badge: null,
        },
      ];

  const TEACHER_GRADING_ITEMS = [
    {
      label: 'Chấm bài OMR nhanh',
      path: '/cham-bai',
      icon: ScanLine,
    },
    {
      label: 'Lịch sử chấm & Hậu kiểm',
      path: '/lich-su-cham',
      icon: ClipboardCheck,
    },
    {
      label: 'Thư viện & In phiếu OMR',
      path: '/in-phieu-omr',
      icon: Printer,
    },
  ];

  const TEACHER_UTILITY_ITEMS = [
    {
      label: 'Thống kê & Báo cáo',
      path: '/bao-cao',
      icon: BarChart3,
    },
    {
      label: 'Sổ điểm Học sinh',
      path: '/so-diem',
      icon: Award,
    },
    {
      label: 'Thông báo & Phản hồi',
      path: '/ho-tro',
      icon: Bell,
    },
    {
      label: 'Hạn mức & Hồ sơ',
      path: '/han-muc',
      icon: Gauge,
    },
  ];

  const ADMIN_STATS_ITEMS = [
    {
      label: 'Tăng trưởng Người dùng',
      path: '/thong-ke/nguoi-dung',
      icon: UserPlus,
      badge: null,
    },
    {
      label: 'Lưu lượng & Chất lượng OMR',
      path: '/thong-ke/cham-omr',
      icon: Activity,
      badge: null,
    },
    {
      label: 'Quota & Lưu trữ',
      path: '/thong-ke/quota-luu-tru',
      icon: HardDrive,
      badge: null,
    },
    {
      label: 'Phân bổ Học liệu',
      path: '/thong-ke/noi-dung',
      icon: Layers,
      badge: null,
    },
    {
      label: 'An ninh & Truy cập',
      path: '/thong-ke/an-ninh',
      icon: ShieldAlert,
      badge: null,
    },
  ];

  // Nội dung menu dùng chung cho cả desktop và mobile
  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-300">
      {/* Brand Logo & Header */}
      <div className="p-5 sm:p-6 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/20 shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-white text-base leading-tight">OMR Portal</h1>
            <span className="text-xs text-blue-400 font-medium">
              {isTeacher ? 'Cổng Giáo viên' : 'Quản trị Hệ thống'}
            </span>
          </div>
        </div>

        {/* Nút đóng drawer trên mobile */}
        {isMobile && (
          <button
            onClick={closeSidebar}
            aria-label="Đóng menu"
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation menu */}
      <div className="flex-1 px-3 py-5 sm:py-6 space-y-1 overflow-y-auto">
        <div className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {isTeacher ? 'Không gian Giảng dạy' : 'Quản trị Hệ thống'}
        </div>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;

          if (item.disabled) {
            return (
              <div
                key={item.label}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-500 cursor-not-allowed opacity-60"
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-5 h-5 text-slate-500 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full border border-slate-700 shrink-0">
                    {item.badge}
                  </span>
                )}
              </div>
            );
          }

          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => {
                if (isMobile) closeSidebar();
              }}
              className={({ isActive }) =>
                `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`
              }
            >
              <div className="flex items-center gap-3">
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge && (
                <span className="text-[10px] bg-slate-800/80 text-blue-300 px-2 py-0.5 rounded-full font-mono shrink-0">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}

        {isTeacher && (
          <>
            <div className="pt-4 mt-3 border-t border-slate-800/80 space-y-1">
              <div className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Chấm bài & In ấn OMR
              </div>
              {TEACHER_GRADING_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => {
                      if (isMobile) closeSidebar();
                    }}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                      }`
                    }
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </NavLink>
                );
              })}
            </div>

            <div className="pt-4 mt-3 border-t border-slate-800/80 space-y-1">
              <div className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Phân tích & Tiện ích
              </div>
              {TEACHER_UTILITY_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => {
                      if (isMobile) closeSidebar();
                    }}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                      }`
                    }
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-5 h-5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </NavLink>
                );
              })}
            </div>
          </>
        )}

        {!isTeacher && (
          <div className="pt-5 mt-4 border-t border-slate-800/80 space-y-1">
            <div className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Thống kê Hệ thống
            </div>
            {ADMIN_STATS_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => {
                    if (isMobile) closeSidebar();
                  }}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                    }`
                  }
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                </NavLink>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin User info footer */}

    </div>
  );

  return (
    <>
      {/* ── 1. Desktop Persistent Sidebar (>= 1024px) ───────────────────────── */}
      <aside className="hidden lg:flex w-64 shrink-0 min-h-screen sticky top-0 h-screen border-r border-slate-800 flex-col">
        {renderSidebarContent(false)}
      </aside>

      {/* ── 2. Mobile/Tablet Off-canvas Drawer (< 1024px) ──────────────────── */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-all duration-300 ${isOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
          }`}
      >
        {/* Backdrop mờ phía sau */}
        <div
          onClick={closeSidebar}
          className={`absolute inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300 ease-in-out ${isOpen ? 'opacity-100' : 'opacity-0'
            }`}
        />

        {/* Drawer slide-out */}
        <div
          className={`relative w-72 max-w-[85vw] h-full shadow-2xl transition-transform duration-300 ease-in-out flex flex-col ${isOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
        >
          {renderSidebarContent(true)}
        </div>
      </div>
    </>
  );
};
