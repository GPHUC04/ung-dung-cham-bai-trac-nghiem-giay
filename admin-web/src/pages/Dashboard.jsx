import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Clock,
  CheckCircle2,
  Lock,
  ArrowRight,
  ShieldCheck,
  Activity,
  AlertTriangle,
  School,
  BookOpen,
  BarChart3,
  FileSpreadsheet,
  HardDrive,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { Header } from '../components/Header';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { adminApi } from '../api/adminApi';
import { lophocApi } from '../api/lophocApi';
import { thongkeApi } from '../api/thongkeApi';
import { useAuth } from '../context/AuthContext';
import { getActionMeta } from '../utils/logActions';

export const Dashboard = () => {
  const { user } = useAuth();
  const isTeacher = user?.VaiTro === 'GIAO_VIEN';

  // Stats cho Admin
  const [stats, setStats] = useState({
    totalTeachers: 0,
    pendingTeachers: 0,
    activeTeachers: 0,
    lockedTeachers: 0,
  });
  const [sysResources, setSysResources] = useState({
    tong_lop_hoc: 0,
    tong_hoc_sinh: 0,
    tong_cau_hoi: 0,
    tong_de_thi: 0,
    tong_ma_de: 0,
    tong_phieu_da_cham: 0,
    phieu_can_xem_lai: 0,
    ty_le_chinh_xac_omr: 100,
  });
  const [sysStorage, setSysStorage] = useState({
    so_tep_anh: 0,
    dung_luong_anh_mb: 0,
    dung_luong_db_mb: 0,
    tong_dung_luong_mb: 0,
  });
  const [sysAlerts, setSysAlerts] = useState({
    dang_nhap_sai_24h: 0,
    tai_khoan_cham_nhieu_24h: 0,
    phieu_can_xem_lai: 0,
  });
  const [traffic7d, setTraffic7d] = useState([]);
  const [sysActivity, setSysActivity] = useState({ trong_24h: 0, trong_7_ngay: 0 });
  const [topTeachers, setTopTeachers] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);

  // Stats cho Giáo viên
  const [teacherStats, setTeacherStats] = useState({
    totalClasses: 0,
    totalStudents: 0,
    totalExams: 0,
  });
  const [teacherClasses, setTeacherClasses] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isTeacher) {
      fetchTeacherDashboard();
    } else {
      fetchAdminDashboard();
    }
  }, [isTeacher]);

  const fetchAdminDashboard = async () => {
    try {
      setIsLoading(true);
      setError('');

      const [overviewRes, logsRes] = await Promise.all([
        adminApi.getSystemOverview(),
        adminApi.getLogs({ limit: 8, offset: 0 }),
      ]);

      const tk = overviewRes?.tai_khoan || {};
      setStats({
        totalTeachers: tk.tong || 0,
        pendingTeachers: tk.cho_duyet || 0,
        activeTeachers: tk.hoat_dong || 0,
        lockedTeachers: tk.bi_khoa || 0,
      });
      setSysResources(overviewRes?.tai_nguyen || {});
      setSysStorage(overviewRes?.dung_luong || {});
      setSysAlerts(overviewRes?.canh_bao || {});
      setTraffic7d(overviewRes?.luu_luong_7_ngay || []);
      setSysActivity(overviewRes?.hoat_dong || { trong_24h: 0, trong_7_ngay: 0 });
      setTopTeachers(overviewRes?.top_giao_vien || []);
      setRecentLogs(logsRes || []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu Tổng quan Hệ thống.');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTeacherDashboard = async () => {
    try {
      setIsLoading(true);
      setError('');

      const [classesRes, examsRes] = await Promise.all([
        lophocApi.getClasses().catch(() => []),
        thongkeApi.getExams().catch(() => []),
      ]);

      const clsList = classesRes || [];
      const totalStudents = clsList.reduce((sum, c) => sum + (c.SoLuongHocSinh || 0), 0);

      setTeacherStats({
        totalClasses: clsList.length,
        totalStudents: totalStudents,
        totalExams: (examsRes || []).length,
      });
      setTeacherClasses(clsList.slice(0, 5));
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu Giáo viên.');
    } finally {
      setIsLoading(false);
    }
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (isTeacher) {
    return (
      <div className="flex-1 flex flex-col min-h-screen">
        <Header
          title={`Chào mừng Thầy/Cô ${user?.HoTen || ''}`}
          subtitle="Cổng làm việc giáo viên: Quản lý lớp học, tra cứu bài thi và xuất bảng điểm cho vnEdu / SMAS"
        />

        <div className="p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 flex-1 max-w-[1600px] w-full mx-auto">
          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </div>
              <button onClick={fetchTeacherDashboard} className="text-xs font-semibold underline hover:text-rose-800">
                Thử lại
              </button>
            </div>
          )}

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
            <StatCard
              title="Lớp học phụ trách"
              value={isLoading ? '...' : teacherStats.totalClasses}
              subtitle="Lớp được phân công"
              icon={School}
              color="blue"
            />
            <StatCard
              title="Tổng số Học sinh"
              value={isLoading ? '...' : teacherStats.totalStudents}
              subtitle="Học sinh có mã SBD"
              icon={Users}
              color="emerald"
            />
            <StatCard
              title="Đề thi khả dụng"
              value={isLoading ? '...' : teacherStats.totalExams}
              subtitle="Đề thi có thể chấm & xem điểm"
              icon={BookOpen}
              color="purple"
            />
          </div>

          {/* 3 Quick Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Link
              to="/lop-hoc"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <School className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-800 text-base mb-1">Quản lý Lớp & Học sinh</h4>
                <p className="text-xs text-slate-500">
                  Xem danh sách lớp phụ trách, thêm học sinh hoặc nhập hàng loạt từ Excel.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-600">
                <span>Vào quản lý lớp</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>

            <Link
              to="/bao-cao"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-800 text-base mb-1">Thống kê & Xuất Excel vnEdu</h4>
                <p className="text-xs text-slate-500">
                  Phân tích phổ điểm, xem độ khó câu hỏi và tải file Excel điểm để nộp vào vnEdu/SMAS.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-emerald-600">
                <span>Xem báo cáo điểm</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>

            <Link
              to="/ngan-hang"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 hover:shadow-md transition-all group flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-slate-800 text-base mb-1">Ngân hàng Câu hỏi</h4>
                <p className="text-xs text-slate-500">
                  Đóng góp câu hỏi trắc nghiệm, phân loại theo mức độ nhận thức (Dễ, Trung bình, Khó).
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-indigo-600">
                <span>Khám phá ngân hàng</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          </div>

          {/* Danh sách lớp phụ trách */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <School className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-800 text-base">Lớp học Thầy/Cô đang phụ trách</h3>
              </div>
              <Link to="/lop-hoc" className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1">
                <span>Xem toàn bộ</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="mt-4 overflow-x-auto">
              {isLoading ? (
                <div className="py-8 text-center text-slate-400 text-sm">Đang tải danh sách...</div>
              ) : teacherClasses.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-sm">
                  Thầy/Cô chưa có lớp học nào. Hãy vào mục <strong>"Lớp học & Học sinh"</strong> để tạo lớp mới!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {teacherClasses.map((cls) => (
                    <div key={cls.MaLop} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-800 text-sm">Lớp {cls.TenLop}</div>
                        <div className="text-xs text-slate-500 mt-0.5 font-medium text-emerald-700">
                          {cls.SoLuongHocSinh || 0} học sinh
                        </div>
                      </div>
                      <Link
                        to="/lop-hoc"
                        className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors text-xs font-medium"
                      >
                        Quản lý
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const maxTrafficDay = Math.max(1, ...traffic7d.map((d) => d.tong_phieu || 0));
  const hasSecurityWarning =
    (sysAlerts.dang_nhap_sai_24h || 0) >= 3 || (sysAlerts.tai_khoan_cham_nhieu_24h || 0) > 0;

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-slate-200/70">
      <Header
        title="Tổng quan Hệ thống"
        subtitle="Giám sát lưu lượng chấm OMR, dung lượng lưu trữ máy chủ, tài khoản giáo viên và cảnh báo bảo mật"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-6 flex-1 max-w-[1600px] w-full mx-auto">
        {/* Top Action Bar */}
        <div className="bg-white rounded-xl border border-slate-300/80 shadow-[0_6px_18px_-3px_rgba(15,23,42,0.10),0_2px_6px_-2px_rgba(15,23,42,0.06)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Trạng thái máy chủ OMR &amp; Cơ sở dữ liệu: <strong className="text-emerald-700">Hoạt động ổn định</strong></span>
          </div>
          <button
            type="button"
            onClick={fetchAdminDashboard}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Làm mới số liệu</span>
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={fetchAdminDashboard}
              className="text-xs font-semibold underline hover:text-rose-800 self-end sm:self-auto"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Cảnh báo Bảo mật / Bất thường */}
        {hasSecurityWarning && (
          <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-600 text-white shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-rose-900 leading-tight">
                  Phát hiện hoạt động cần chú ý trong 24 giờ qua
                </h4>
                <p className="text-xs text-rose-700 mt-1">
                  Ghi nhận <strong>{sysAlerts.dang_nhap_sai_24h || 0}</strong> lần đăng nhập thất bại
                  {sysAlerts.tai_khoan_cham_nhieu_24h > 0 &&
                    ` và ${sysAlerts.tai_khoan_cham_nhieu_24h} tài khoản gọi API chấm OMR vượt ngưỡng`}.
                </p>
              </div>
            </div>
            <Link
              to="/nhat-ky"
              className="w-full sm:w-auto text-center px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-sm shrink-0 flex items-center justify-center gap-1.5"
            >
              <span>Kiểm tra Nhật ký</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Pending Notice Banner (if any) */}
        {stats.pendingTeachers > 0 && (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500 text-white shrink-0 mt-0.5 sm:mt-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-amber-900 leading-tight">
                  Có {stats.pendingTeachers} tài khoản giáo viên đang chờ phê duyệt
                </h4>
                <p className="text-xs text-amber-700 mt-1">
                  Vui lòng xác minh thông tin để mở quyền sử dụng cho giáo viên.
                </p>
              </div>
            </div>
            <Link
              to="/tai-khoan?filter=CHO_DUYET"
              className="w-full sm:w-auto text-center px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-sm shrink-0 flex items-center justify-center gap-1.5"
            >
              <span>Xem danh sách duyệt</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Hàng 1: 4 Thẻ Giám sát Sức khỏe Nền tảng (Core SaaS Metrics) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          <StatCard
            title="Giáo viên trên nền tảng"
            value={isLoading ? '...' : stats.totalTeachers}
            subtitle={`${stats.activeTeachers} hoạt động • ${stats.lockedTeachers} đang khóa`}
            icon={Users}
            color="blue"
          />
          <StatCard
            title="Lưu lượng Chấm OMR"
            value={isLoading ? '...' : `${sysResources.tong_phieu_da_cham || 0} bài`}
            subtitle={`Độ nhận diện chuẩn: ${sysResources.ty_le_chinh_xac_omr ?? 100}% (${sysResources.phieu_can_xem_lai || 0} cần xem lại)`}
            icon={BarChart3}
            color="emerald"
          />
          <StatCard
            title="Dung lượng Lưu trữ"
            value={isLoading ? '...' : `${sysStorage.tong_dung_luong_mb || 0} MB`}
            subtitle={`Ảnh OMR: ${sysStorage.dung_luong_anh_mb || 0} MB (${sysStorage.so_tep_anh || 0} tệp) • DB: ${sysStorage.dung_luong_db_mb || 0} MB`}
            icon={HardDrive}
            color="purple"
          />
          <StatCard
            title="An ninh & Nhật ký (24h)"
            value={isLoading ? '...' : `${sysActivity.trong_24h || 0} sự kiện`}
            subtitle={`${sysAlerts.dang_nhap_sai_24h || 0} đăng nhập sai • ${sysActivity.trong_7_ngay || 0} sự kiện/7 ngày`}
            icon={ShieldCheck}
            color={sysAlerts.dang_nhap_sai_24h >= 3 ? 'amber' : 'blue'}
          />
        </div>

        {/* Hàng 2: Biểu đồ Lưu lượng OMR 7 ngày & Quy mô tài nguyên nền tảng */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Biểu đồ 7 ngày (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-300/80 shadow-[0_6px_18px_-3px_rgba(15,23,42,0.10),0_2px_6px_-2px_rgba(15,23,42,0.06)] p-5 sm:p-6 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                  Tải xử lý Chấm OMR (7 ngày gần nhất)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Số lượng phiếu ảnh quét qua máy chủ mỗi ngày và số phiếu cần hậu kiểm
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
                  Hoàn thành
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                  Cần xem lại
                </span>
              </div>
            </div>

            <div className="pt-6 pb-2 grid grid-cols-7 gap-2 sm:gap-4 items-end h-48">
              {traffic7d.map((item) => {
                const total = item.tong_phieu || 0;
                const errCount = item.phieu_loi || 0;
                const okCount = Math.max(0, total - errCount);
                const barHeightPct = total > 0 ? Math.max(12, Math.round((total / maxTrafficDay) * 100)) : 4;
                const errPct = total > 0 ? Math.round((errCount / total) * 100) : 0;

                return (
                  <div key={item.ngay} className="flex flex-col items-center h-full justify-end group">
                    <span className="text-[11px] font-bold text-slate-700 mb-1.5 tabular-nums">
                      {total}
                    </span>
                    <div className="w-full max-w-[38px] bg-slate-100 rounded-t-lg h-32 flex items-end overflow-hidden">
                      <div
                        style={{ height: `${barHeightPct}%` }}
                        title={`${item.ngay}: ${okCount} chuẩn, ${errCount} cần xem lại`}
                        className="w-full flex flex-col justify-end rounded-t-lg overflow-hidden transition-all"
                      >
                        {errCount > 0 && (
                          <div style={{ height: `${errPct}%` }} className="w-full bg-amber-400 min-h-[4px]" />
                        )}
                        <div className="w-full flex-1 bg-blue-500 group-hover:bg-blue-600 transition-colors" />
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium mt-2 tabular-nums">
                      {item.ngay}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tóm tắt Quy mô Dữ liệu (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-300/80 shadow-[0_6px_18px_-3px_rgba(15,23,42,0.10),0_2px_6px_-2px_rgba(15,23,42,0.06)] p-5 sm:p-6 flex flex-col justify-between">
            <div className="pb-4 border-b border-slate-200/70">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                Quy mô Dữ liệu Toàn Hệ thống
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tổng tài nguyên đang lưu trữ của tất cả tài khoản giáo viên
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 my-4">
              <div className="p-3.5 rounded-xl bg-slate-100/90 border border-slate-200 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200">
                <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                  <School className="w-4 h-4 text-blue-600" />
                  <span>Lớp học</span>
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {sysResources.tong_lop_hoc || 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {sysResources.tong_hoc_sinh || 0} học sinh
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-100/90 border border-slate-200 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200">
                <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  <span>Câu hỏi</span>
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {sysResources.tong_cau_hoi || 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Ngân hàng cá nhân
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-100/90 border border-slate-200 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200">
                <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                  <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                  <span>Đề thi gốc</span>
                </div>
                <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {sysResources.tong_de_thi || 0}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {sysResources.tong_ma_de || 0} mã đề trộn
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-100/90 border border-slate-200 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200">
                <div className="flex items-center gap-2 text-slate-600 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Độ ổn định OMR</span>
                </div>
                <div className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {sysResources.ty_le_chinh_xac_omr ?? 100}%
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Tỷ lệ đọc tự động chuẩn
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Chờ phê duyệt: <strong className="text-amber-700">{stats.pendingTeachers}</strong></span>
              <Link to="/tai-khoan" className="font-semibold text-blue-600 hover:underline flex items-center gap-1">
                <span>Quản lý hạn mức người dùng</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Hàng 3: Mức sử dụng Tài nguyên theo Giáo viên & Nhật ký Hệ thống */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* Left: Resource Usage per Teacher (7 cols on lg) */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-300/80 shadow-[0_6px_18px_-3px_rgba(15,23,42,0.10),0_2px_6px_-2px_rgba(15,23,42,0.06)] p-4 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-600 shrink-0" />
                  <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                    Mức sử dụng Tài nguyên theo Giáo viên
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Theo dõi các tài khoản sử dụng nhiều tài nguyên nhất trên hệ thống
                </p>
              </div>
              <Link
                to="/tai-khoan"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 shrink-0"
              >
                <span>Tất cả ({stats.totalTeachers})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex-1 overflow-x-auto mt-4 -mx-4 sm:mx-0 px-4 sm:px-0">
              {isLoading ? (
                <div className="py-12 text-center text-slate-400 text-sm">Đang nạp dữ liệu...</div>
              ) : topTeachers.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">Chưa có giáo viên nào</div>
              ) : (
                <table className="w-full text-left text-sm min-w-[520px]">
                  <thead>
                    <tr className="text-xs font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                      <th className="pb-3">Giáo viên</th>
                      <th className="pb-3 text-center">Lớp</th>
                      <th className="pb-3 text-center">Câu hỏi</th>
                      <th className="pb-3 text-center">Đề thi</th>
                      <th className="pb-3 text-center">Lượt chấm</th>
                      <th className="pb-3 text-right">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {topTeachers.map((acc) => (
                      <tr key={acc.MaNguoiDung} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3">
                          <div className="font-medium text-slate-900">{acc.HoTen}</div>
                          <div className="text-slate-400 font-mono text-[11px]">@{acc.TenDangNhap}</div>
                        </td>
                        <td className="py-3 text-center font-semibold text-slate-700 tabular-nums">{acc.so_lop}</td>
                        <td className="py-3 text-center font-semibold text-slate-700 tabular-nums">{acc.so_cau_hoi || 0}</td>
                        <td className="py-3 text-center font-semibold text-slate-700 tabular-nums">{acc.so_de_thi}</td>
                        <td className="py-3 text-center font-semibold text-emerald-700 tabular-nums">{acc.so_phieu_cham}</td>
                        <td className="py-3 text-right">
                          <StatusBadge status={acc.TrangThaiTaiKhoan} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Right: Recent Audit Logs (5 cols on lg) */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-300/80 shadow-[0_6px_18px_-3px_rgba(15,23,42,0.10),0_2px_6px_-2px_rgba(15,23,42,0.06)] p-4 sm:p-6 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Activity className="w-5 h-5 text-indigo-600 shrink-0" />
                <h3 className="font-bold text-slate-800 text-sm sm:text-base">Nhật ký Hệ thống</h3>
              </div>
              <Link
                to="/nhat-ky"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
              >
                <span>Xem chi tiết</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex-1 mt-4 space-y-3 overflow-y-auto max-h-[380px]">
              {isLoading ? (
                <div className="py-12 text-center text-slate-400 text-sm">Đang nạp nhật ký...</div>
              ) : recentLogs.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">Chưa có nhật ký ghi nhận</div>
              ) : (
                recentLogs.map((log) => {
                  const actionMeta = getActionMeta(log.HanhDong);
                  return (
                    <div
                      key={log.MaNhatKy}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition-colors text-xs flex items-start gap-3"
                    >
                      <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 shrink-0 mt-0.5">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border ${actionMeta.bg} whitespace-nowrap`}
                          >
                            {actionMeta.label}
                          </span>
                          <span className="text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                            {formatDateTime(log.ThoiGian)}
                          </span>
                        </div>
                        <p className="text-slate-500 mt-1.5 truncate">
                          Tác động: <span className="font-mono text-slate-700">{log.DoiTuongTacDong || 'N/A'}</span>
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
