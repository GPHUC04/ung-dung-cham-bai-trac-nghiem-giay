import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  UserPlus,
  Activity,
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HardDrive,
  Database,
  Image as ImageIcon,
  Gauge,
  BookOpen,
  Layers,
  FileSpreadsheet,
  School,
  ShieldAlert,
  ShieldCheck,
  Lock,
  RefreshCw,
  Download,
  ArrowRight,
  Clock,
  FileWarning,
} from 'lucide-react';
import { Header } from '../components/Header';
import { StatCard } from '../components/StatCard';
import { adminApi } from '../api/adminApi';

const SECTION_META = {
  'nguoi-dung': {
    title: 'Thống kê Tăng trưởng Người dùng',
    subtitle: 'Phân tích tốc độ đăng ký mới, cơ cấu trạng thái và tỷ lệ giáo viên hoạt động thực tế',
  },
  'cham-omr': {
    title: 'Thống kê Lưu lượng & Chất lượng OMR',
    subtitle: 'Giám sát sản lượng quét phiếu, tỷ lệ đọc tự động chuẩn và phản hồi lỗi OMR',
  },
  'quota-luu-tru': {
    title: 'Thống kê Quota & Tài nguyên Lưu trữ',
    subtitle: 'Theo dõi tài khoản sắp chạm trần hạn mức và dung lượng ảnh bài làm / CSDL trên máy chủ',
  },
  'noi-dung': {
    title: 'Thống kê Phân bổ Học liệu',
    subtitle: 'Cơ cấu môn học, khối lớp, mức độ nhận thức câu hỏi và mẫu phiếu OMR toàn hệ thống',
  },
  'an-ninh': {
    title: 'Thống kê An ninh & Truy cập',
    subtitle: 'Giám sát đăng nhập thành công / thất bại, cảnh báo truy cập bất thường và phân bổ nhật ký',
  },
};

const PERIOD_OPTIONS = [
  { value: 7, label: '7 ngày' },
  { value: 30, label: '30 ngày' },
  { value: 90, label: '90 ngày' },
  { value: 0, label: 'Toàn thời gian' },
];

const STATUS_BADGE = {
  DA_KICH_HOAT: { label: 'Hoạt động', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CHO_DUYET: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  BI_KHOA: { label: 'Bị khóa', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  BI_TU_CHOI: { label: 'Từ chối', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const ACTION_LABELS = {
  DANG_NHAP: 'Đăng nhập thành công',
  DANG_NHAP_THAT_BAI: 'Đăng nhập thất bại',
  DANG_KY_TAI_KHOAN: 'Đăng ký tài khoản mới',
  PHE_DUYET_TAI_KHOAN: 'Phê duyệt tài khoản',
  KHOA_TAI_KHOAN: 'Khóa tài khoản',
  MO_KHOA_TAI_KHOAN: 'Mở khóa tài khoản',
  CAP_NHAT_HAN_MUC: 'Cập nhật Quota',
  DAT_LAI_MAT_KHAU: 'Đặt lại mật khẩu',
  ADMIN_SUA_LOP_HOC: 'Admin sửa lớp học',
  ADMIN_XOA_LOP_HOC: 'Admin xóa lớp học',
  ADMIN_XOA_BAI_CHAM: 'Admin xóa bài chấm',
  CAP_NHAT_CAU_HINH: 'Cập nhật cấu hình hệ thống',
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const QuotaBar = ({ used, limit, pct }) => {
  const safePct = Math.min(100, Math.max(0, pct || 0));
  const barColor =
    safePct >= 90 ? 'bg-rose-500' : safePct >= 80 ? 'bg-amber-500' : 'bg-blue-600';
  return (
    <div className="min-w-[120px]">
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="font-semibold text-slate-700 tabular-nums">
          {used} / {limit}
        </span>
        <span
          className={`font-semibold tabular-nums ${
            safePct >= 90 ? 'text-rose-600' : safePct >= 80 ? 'text-amber-600' : 'text-slate-500'
          }`}
        >
          {pct}%
        </span>
      </div>
      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${safePct}%` }} />
      </div>
    </div>
  );
};

const SimpleBarChart = ({ items, getPrimary, getSecondary, primaryColor = 'bg-blue-600', secondaryColor = 'bg-amber-400', primaryLabel, secondaryLabel }) => {
  const maxVal = Math.max(
    1,
    ...items.map((it) => (getPrimary(it) || 0) + (getSecondary ? getSecondary(it) || 0 : 0))
  );
  const dense = items.length > 16;

  return (
    <div>
      {(primaryLabel || secondaryLabel) && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mb-4">
          {primaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-sm ${primaryColor}`} />
              {primaryLabel}
            </span>
          )}
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-sm ${secondaryColor}`} />
              {secondaryLabel}
            </span>
          )}
        </div>
      )}

      <div className="h-52 flex items-end gap-1.5 sm:gap-2 pt-6 pb-2 border-b border-slate-200 overflow-x-auto">
        {items.map((it, idx) => {
          const v1 = getPrimary(it) || 0;
          const v2 = getSecondary ? getSecondary(it) || 0 : 0;
          const total = v1 + v2;
          const totalPct = total > 0 ? Math.max(6, Math.round((total / maxVal) * 100)) : 2;
          const v2Pct = total > 0 ? Math.round((v2 / total) * 100) : 0;
          const showLabel = !dense || idx % 3 === 0 || idx === items.length - 1;

          return (
            <div
              key={`${it.nhan}-${idx}`}
              className="flex-1 min-w-[18px] h-full flex flex-col items-center justify-end group relative"
              title={`${it.nhan}: ${total} (${primaryLabel || 'Chính'}: ${v1}${secondaryLabel ? `, ${secondaryLabel}: ${v2}` : ''})`}
            >
              <span className="text-[10px] font-semibold text-slate-600 mb-1 opacity-80 group-hover:opacity-100">
                {total > 0 ? total : ''}
              </span>
              <div className="w-full max-w-[34px] flex-1 flex items-end bg-slate-100 rounded-t-md overflow-hidden">
                <div
                  className="w-full flex flex-col justify-end transition-all rounded-t-md overflow-hidden"
                  style={{ height: `${totalPct}%` }}
                >
                  {v2 > 0 && (
                    <div className={`w-full ${secondaryColor}`} style={{ height: `${v2Pct}%` }} />
                  )}
                  <div
                    className={`w-full ${total > 0 ? primaryColor : 'bg-slate-200'}`}
                    style={{ height: `${100 - v2Pct}%` }}
                  />
                </div>
              </div>
              <span className="text-[10px] text-slate-500 mt-1.5 whitespace-nowrap h-4">
                {showLabel ? it.nhan : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AdminStatistics = ({ section = 'nguoi-dung' }) => {
  const meta = SECTION_META[section] || SECTION_META['nguoi-dung'];
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const fetchStats = useCallback(async (selectedDays) => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getAdminStatistics(selectedDays);
      setData(res);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Không thể tải dữ liệu thống kê hệ thống.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats(days);
  }, [days, fetchStats]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await adminApi.exportAdminStatsCsv(days);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `thong_ke_he_thong_${days === 0 ? 'all' : `${days}ngay`}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Xuất báo cáo CSV thất bại.');
    } finally {
      setExporting(false);
    }
  };

  const periodText = PERIOD_OPTIONS.find((p) => p.value === days)?.label || '30 ngày';

  return (
    <div className="flex flex-col min-h-screen">
      <Header title={meta.title} subtitle={meta.subtitle} />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
        {/* Thanh công cụ lọc khoảng thời gian & xuất CSV */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 mr-1">
              Kỳ thống kê:
            </span>
            <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200/80">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setDays(opt.value)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                    days === opt.value
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchStats(days)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              onClick={handleExportCsv}
              disabled={exporting || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Đang xuất...' : 'Xuất báo cáo CSV'}
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !data ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-white rounded-xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : data ? (
          <>
            {/* ============================================================
                1. TĂNG TRƯỞNG & NGƯỜI DÙNG
               ============================================================ */}
            {section === 'nguoi-dung' && (() => {
              const nd = data.nguoi_dung;
              const total = Math.max(1, nd.tong_giao_vien);
              const statusBreakdown = [
                { label: 'Đang hoạt động', count: nd.dang_hoat_dong, color: 'bg-emerald-500' },
                { label: 'Chờ phê duyệt', count: nd.cho_duyet, color: 'bg-amber-500' },
                { label: 'Bị khóa', count: nd.bi_khoa, color: 'bg-rose-500' },
                { label: 'Từ chối', count: nd.bi_tu_choi, color: 'bg-slate-400' },
              ];
              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                      title="Tổng tài khoản Giáo viên"
                      value={nd.tong_giao_vien}
                      subtext={`${nd.dang_hoat_dong} hoạt động • ${nd.cho_duyet} chờ duyệt`}
                      icon={Users}
                      color="blue"
                    />
                    <StatCard
                      title={`Đăng ký mới (${periodText})`}
                      value={`+${nd.dang_ky_moi_trong_ky}`}
                      subtext="Tài khoản tạo mới trong kỳ lọc"
                      icon={UserPlus}
                      color="indigo"
                    />
                    <StatCard
                      title="Giáo viên hoạt động thực tế"
                      value={nd.giao_vien_hoat_dong_thuc_te}
                      subtext={`Tỷ lệ hoạt động: ${nd.ty_le_hoat_dong_pct}%`}
                      icon={Activity}
                      color="green"
                    />
                    <StatCard
                      title="Tài khoản cần chú ý"
                      value={nd.cho_duyet + nd.bi_khoa}
                      subtext={`${nd.cho_duyet} chờ duyệt • ${nd.bi_khoa} bị khóa`}
                      icon={UserCheck}
                      color={nd.cho_duyet > 0 ? 'amber' : 'slate'}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <h3 className="font-bold text-slate-900">Biểu đồ Giáo viên đăng ký mới</h3>
                          <p className="text-xs text-slate-500">Số lượng tài khoản giáo viên tạo mới theo mốc thời gian</p>
                        </div>
                        <Link
                          to="/tai-khoan"
                          className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                        >
                          Quản lý tài khoản <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                      <SimpleBarChart
                        items={nd.bieu_do_dang_ky}
                        getPrimary={(it) => it.so_luong}
                        primaryColor="bg-blue-600"
                        primaryLabel="Tài khoản đăng ký mới"
                      />
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between">
                      <div>
                        <h3 className="font-bold text-slate-900 mb-1">Cơ cấu trạng thái tài khoản</h3>
                        <p className="text-xs text-slate-500 mb-5">Phân bổ vòng đời toàn bộ tài khoản giáo viên</p>
                        <div className="space-y-4">
                          {statusBreakdown.map((item) => {
                            const pct = Math.round((item.count / total) * 100);
                            return (
                              <div key={item.label}>
                                <div className="flex items-center justify-between text-xs mb-1.5">
                                  <span className="font-medium text-slate-700">{item.label}</span>
                                  <span className="font-semibold text-slate-900 tabular-nums">
                                    {item.count} ({pct}%)
                                  </span>
                                </div>
                                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                        <span>Mức độ tương tác thực tế ({periodText})</span>
                        <span className="font-bold text-emerald-600 text-sm">{nd.ty_le_hoat_dong_pct}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-slate-900">10 Giáo viên đăng ký gần nhất</h3>
                        <p className="text-xs text-slate-500">Theo dõi mức độ bắt đầu sử dụng sau khi tạo tài khoản</p>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                          <tr>
                            <th className="px-4 py-3">Giáo viên</th>
                            <th className="px-4 py-3">Email</th>
                            <th className="px-4 py-3">Trạng thái</th>
                            <th className="px-4 py-3 text-center">Lớp học</th>
                            <th className="px-4 py-3 text-center">Phiếu đã chấm</th>
                            <th className="px-4 py-3 text-center">Hoạt động trong kỳ</th>
                            <th className="px-4 py-3">Ngày tạo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {nd.danh_sach_moi_nhat.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                                Chưa có tài khoản giáo viên nào.
                              </td>
                            </tr>
                          ) : (
                            nd.danh_sach_moi_nhat.map((gv) => {
                              const st = STATUS_BADGE[gv.TrangThaiTaiKhoan] || STATUS_BADGE.DA_KICH_HOAT;
                              return (
                                <tr key={gv.MaNguoiDung} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3">
                                    <div className="font-semibold text-slate-900">{gv.HoTen}</div>
                                    <div className="text-xs text-slate-500 font-mono">@{gv.TenDangNhap}</div>
                                  </td>
                                  <td className="px-4 py-3 text-slate-600">{gv.Email || '—'}</td>
                                  <td className="px-4 py-3">
                                    <span className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full border ${st.cls}`}>
                                      {st.label}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-center font-semibold text-slate-700">{gv.so_lop}</td>
                                  <td className="px-4 py-3 text-center font-semibold text-slate-700">{gv.so_phieu_cham}</td>
                                  <td className="px-4 py-3 text-center">
                                    {gv.co_hoat_dong ? (
                                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                        <CheckCircle2 className="w-3.5 h-3.5" /> Có
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400">Chưa phát sinh</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                                    {formatDateTime(gv.NgayTao)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ============================================================
                2. LƯU LƯỢNG & CHẤT LƯỢNG CHẤM OMR
               ============================================================ */}
            {section === 'cham-omr' && (() => {
              const omr = data.cham_omr;
              const bl = omr.bao_loi;
              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                      title={`Phiếu chấm (${periodText})`}
                      value={omr.tong_phieu_trong_ky}
                      subtext={`Tích lũy toàn hệ thống: ${omr.tong_phieu_toan_bo}`}
                      icon={ScanLine}
                      color="blue"
                    />
                    <StatCard
                      title="Tỷ lệ đọc tự động chuẩn"
                      value={`${omr.ty_le_doc_chuan_pct}%`}
                      subtext={`${omr.doc_chuan} phiếu hoàn thành chuẩn`}
                      icon={CheckCircle2}
                      color="green"
                    />
                    <StatCard
                      title="Cần hậu kiểm / Lỗi OMR"
                      value={omr.can_xem_lai + omr.xu_ly_loi}
                      subtext={`${omr.can_xem_lai} cần xem lại • ${omr.xu_ly_loi} xử lý lỗi`}
                      icon={AlertTriangle}
                      color={omr.can_xem_lai + omr.xu_ly_loi > 0 ? 'amber' : 'slate'}
                    />
                    <StatCard
                      title="Báo lỗi OMR từ Giáo viên"
                      value={bl.tong}
                      subtext={`${bl.moi + bl.dang_xu_ly} đang chờ • ${bl.ty_le_giai_quyet_pct}% đã xử lý`}
                      icon={FileWarning}
                      color={bl.moi > 0 ? 'rose' : 'indigo'}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <h3 className="font-bold text-slate-900">Biểu đồ Lưu lượng Chấm OMR</h3>
                          <p className="text-xs text-slate-500">Số phiếu quét thành công so với phiếu cần hậu kiểm / lỗi theo thời gian</p>
                        </div>
                        <Link
                          to="/du-lieu-he-thong"
                          className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                        >
                          Xem dữ liệu bài chấm <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                      <SimpleBarChart
                        items={omr.bieu_do_luu_luong}
                        getPrimary={(it) => it.doc_chuan}
                        getSecondary={(it) => it.can_xem_lai + it.loi}
                        primaryColor="bg-blue-600"
                        secondaryColor="bg-amber-400"
                        primaryLabel="Đọc tự động chuẩn"
                        secondaryLabel="Cần xem lại / Lỗi"
                      />
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between">
                      <div>
                        <h3 className="font-bold text-slate-900 mb-1">Tình hình xử lý Báo lỗi OMR</h3>
                        <p className="text-xs text-slate-500 mb-5">Phản hồi nhận diện sai do giáo viên gửi lên trong kỳ</p>
                        <div className="grid grid-cols-3 gap-2.5 mb-5">
                          <div className="bg-rose-50 border border-rose-200/80 rounded-xl p-3 text-center">
                            <div className="text-xl font-bold text-rose-700">{bl.moi}</div>
                            <div className="text-[11px] font-medium text-rose-600 mt-0.5">Mới gửi</div>
                          </div>
                          <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3 text-center">
                            <div className="text-xl font-bold text-amber-700">{bl.dang_xu_ly}</div>
                            <div className="text-[11px] font-medium text-amber-600 mt-0.5">Đang xử lý</div>
                          </div>
                          <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl p-3 text-center">
                            <div className="text-xl font-bold text-emerald-700">{bl.da_xu_ly}</div>
                            <div className="text-[11px] font-medium text-emerald-600 mt-0.5">Đã xong</div>
                          </div>
                        </div>
                        <div className="text-xs text-slate-600 space-y-2 bg-slate-50 rounded-xl p-3.5 border border-slate-200/70">
                          <div className="flex justify-between">
                            <span>Phiếu đọc chuẩn:</span>
                            <strong className="text-emerald-700">{omr.doc_chuan}</strong>
                          </div>
                          <div className="flex justify-between">
                            <span>Phiếu cần xem lại:</span>
                            <strong className="text-amber-700">{omr.can_xem_lai}</strong>
                          </div>
                          <div className="flex justify-between">
                            <span>Phiếu xử lý lỗi:</span>
                            <strong className="text-rose-700">{omr.xu_ly_loi}</strong>
                          </div>
                        </div>
                      </div>

                      <Link
                        to="/thong-bao-ho-tro"
                        className="mt-4 inline-flex items-center justify-center gap-1.5 w-full py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                      >
                        Mở Trung tâm Hỗ trợ lỗi OMR <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h3 className="font-bold text-slate-900">Top Đề thi có lưu lượng chấm nhiều nhất ({periodText})</h3>
                      <p className="text-xs text-slate-500">Giúp phát hiện nhanh các đề thi có tỷ lệ phiếu cần xem lại cao</p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                          <tr>
                            <th className="px-4 py-3">Đề thi</th>
                            <th className="px-4 py-3">Môn học</th>
                            <th className="px-4 py-3">Giáo viên tạo</th>
                            <th className="px-4 py-3 text-center">Tổng phiếu</th>
                            <th className="px-4 py-3 text-center">Cần xem lại</th>
                            <th className="px-4 py-3 text-center">Xử lý lỗi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {omr.top_de_thi_cham_nhieu.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                Chưa phát sinh lượt chấm OMR trong kỳ {periodText.toLowerCase()}.
                              </td>
                            </tr>
                          ) : (
                            omr.top_de_thi_cham_nhieu.map((d) => (
                              <tr key={d.MaDeThi} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-4 py-3 font-semibold text-slate-900">{d.TenDeThi}</td>
                                <td className="px-4 py-3 text-slate-600">{d.TenMonHoc}</td>
                                <td className="px-4 py-3 text-slate-600">{d.TenGiaoVien}</td>
                                <td className="px-4 py-3 text-center font-bold text-blue-700">{d.so_phieu}</td>
                                <td className="px-4 py-3 text-center font-semibold text-amber-600">{d.can_xem_lai}</td>
                                <td className="px-4 py-3 text-center font-semibold text-rose-600">{d.loi}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ============================================================
                3. QUOTA & TÀI NGUYÊN LƯU TRỮ
               ============================================================ */}
            {section === 'quota-luu-tru' && (() => {
              const ql = data.quota_luu_tru;
              const dl = ql.dung_luong;
              const totalMb = Math.max(0.01, dl.tong_dung_luong_mb || 0.01);
              const imgPct = Math.round(((dl.anh_bai_lam_mb || 0) / totalMb) * 100);
              const dbPct = 100 - imgPct;

              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                      title="Tổng dung lượng sử dụng"
                      value={`${dl.tong_dung_luong_mb} MB`}
                      subtext="Tổng ảnh bài làm + cơ sở dữ liệu"
                      icon={HardDrive}
                      color="blue"
                    />
                    <StatCard
                      title="Lưu trữ Ảnh bài làm"
                      value={`${dl.anh_bai_lam_mb} MB`}
                      subtext={`${dl.so_file_anh} tệp ảnh OMR trong storage/`}
                      icon={ImageIcon}
                      color="indigo"
                    />
                    <StatCard
                      title="Cơ sở dữ liệu SQLite"
                      value={`${dl.database_mb} MB`}
                      subtext="Tệp cham_bai.db hiện tại"
                      icon={Database}
                      color="green"
                    />
                    <StatCard
                      title="Tài khoản sắp chạm Quota"
                      value={ql.so_tai_khoan_canh_bao}
                      subtext="Đạt mức ≥ 80% ở ít nhất 1 chỉ số"
                      icon={Gauge}
                      color={ql.so_tai_khoan_canh_bao > 0 ? 'amber' : 'slate'}
                    />
                  </div>

                  {/* Thanh phân bổ dung lượng */}
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <div>
                        <h3 className="font-bold text-slate-900">Tỷ trọng Dung lượng Lưu trữ Máy chủ</h3>
                        <p className="text-xs text-slate-500">So sánh dung lượng tệp ảnh quét bài làm và cơ sở dữ liệu</p>
                      </div>
                      <Link
                        to="/nhat-ky"
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                      >
                        Sao lưu CSDL & Cấu hình Quota <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex border border-slate-200">
                      <div className="bg-indigo-600 h-full transition-all" style={{ width: `${imgPct}%` }} />
                      <div className="bg-emerald-500 h-full transition-all" style={{ width: `${dbPct}%` }} />
                    </div>
                    <div className="flex flex-wrap items-center gap-6 mt-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-3 h-3 rounded-sm bg-indigo-600" />
                        Ảnh OMR ({dl.anh_bai_lam_mb} MB — {imgPct}%)
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                        CSDL cham_bai.db ({dl.database_mb} MB — {dbPct}%)
                      </span>
                    </div>
                  </div>

                  {/* Bảng theo dõi mức tiêu thụ Quota */}
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900">Mức tiêu thụ Hạn mức (Quota) theo Giáo viên</h3>
                        <p className="text-xs text-slate-500">Sắp xếp theo tỷ lệ sử dụng cao nhất để Admin chủ động nới hạn mức</p>
                      </div>
                      <Link
                        to="/tai-khoan"
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                      >
                        Điều chỉnh Quota <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                          <tr>
                            <th className="px-4 py-3">Giáo viên</th>
                            <th className="px-4 py-3">Hạn mức Lớp học</th>
                            <th className="px-4 py-3">Hạn mức Câu hỏi</th>
                            <th className="px-4 py-3">Lượt chấm tháng</th>
                            <th className="px-4 py-3 text-center">Tổng HS / Đề</th>
                            <th className="px-4 py-3 text-center">Cảnh báo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {ql.canh_bao_quota.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                Chưa có dữ liệu tài khoản giáo viên.
                              </td>
                            </tr>
                          ) : (
                            ql.canh_bao_quota.map((row) => (
                              <tr key={row.MaNguoiDung} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-slate-900">{row.HoTen}</div>
                                  <div className="text-xs text-slate-500 font-mono">@{row.TenDangNhap}</div>
                                </td>
                                <td className="px-4 py-3">
                                  <QuotaBar used={row.da_dung_lop} limit={row.gioi_han_lop} pct={row.pct_lop} />
                                </td>
                                <td className="px-4 py-3">
                                  <QuotaBar used={row.da_dung_cau_hoi} limit={row.gioi_han_cau_hoi} pct={row.pct_cau_hoi} />
                                </td>
                                <td className="px-4 py-3">
                                  <QuotaBar
                                    used={row.da_dung_luot_cham_thang}
                                    limit={row.gioi_han_luot_cham_thang}
                                    pct={row.pct_cham}
                                  />
                                </td>
                                <td className="px-4 py-3 text-center text-xs text-slate-600 font-medium">
                                  {row.so_hoc_sinh} HS • {row.so_de_thi} đề
                                </td>
                                <td className="px-4 py-3 text-center">
                                  {row.canh_bao ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                      <AlertTriangle className="w-3.5 h-3.5" /> ≥ 80%
                                    </span>
                                  ) : (
                                    <span className="inline-flex px-2.5 py-0.5 text-xs font-medium rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      An toàn
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ============================================================
                4. PHÂN BỔ NỘI DUNG & HỌC LIỆU
               ============================================================ */}
            {section === 'noi-dung' && (() => {
              const ct = data.noi_dung;
              const tq = ct.tong_quan;
              const levelColors = {
                NHAN_BIET: 'bg-emerald-500',
                THONG_HIEU: 'bg-blue-500',
                VAN_DUNG: 'bg-amber-500',
                VAN_DUNG_CAO: 'bg-rose-500',
              };
              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                      title="Lớp học & Học sinh"
                      value={tq.tong_lop}
                      subtext={`${tq.tong_hoc_sinh} học sinh trên toàn hệ thống`}
                      icon={School}
                      color="blue"
                    />
                    <StatCard
                      title="Ngân hàng Câu hỏi"
                      value={tq.tong_cau_hoi}
                      subtext="Tổng câu hỏi giáo viên đã tạo"
                      icon={BookOpen}
                      color="indigo"
                    />
                    <StatCard
                      title="Đề thi & Mã đề trộn"
                      value={tq.tong_de_thi}
                      subtext={`${tq.tong_ma_de} mã đề hoán vị đã sinh`}
                      icon={FileSpreadsheet}
                      color="green"
                    />
                    <StatCard
                      title="Mẫu phiếu OMR"
                      value={`${tq.mau_omr_dang_bat} / ${tq.tong_mau_omr}`}
                      subtext="Số mẫu phiếu đang bật sử dụng"
                      icon={Layers}
                      color="amber"
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Mức độ nhận thức */}
                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
                      <h3 className="font-bold text-slate-900 mb-1">Cơ cấu Câu hỏi theo Mức độ nhận thức</h3>
                      <p className="text-xs text-slate-500 mb-5">Phân bổ Nhận biết / Thông hiểu / Vận dụng / Vận dụng cao</p>
                      <div className="space-y-4">
                        {ct.theo_muc_do.map((md) => (
                          <div key={md.muc_do}>
                            <div className="flex items-center justify-between text-xs mb-1.5">
                              <span className="font-semibold text-slate-700">{md.nhan}</span>
                              <span className="font-semibold text-slate-900 tabular-nums">
                                {md.so_luong} câu ({md.ty_le_pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${levelColors[md.muc_do] || 'bg-blue-500'}`}
                                style={{ width: `${md.ty_le_pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Khối lớp */}
                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200">
                        <h3 className="font-bold text-slate-900">Phân bổ theo Khối lớp</h3>
                        <p className="text-xs text-slate-500">Số lớp và sĩ số học sinh theo từng khối</p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                            <tr>
                              <th className="px-4 py-3">Khối lớp</th>
                              <th className="px-4 py-3 text-center">Số lớp học</th>
                              <th className="px-4 py-3 text-center">Tổng học sinh</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {ct.theo_khoi_lop.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                                  Chưa có dữ liệu khối lớp.
                                </td>
                              </tr>
                            ) : (
                              ct.theo_khoi_lop.map((k) => (
                                <tr key={k.ten_khoi} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3 font-semibold text-slate-900">{k.ten_khoi}</td>
                                  <td className="px-4 py-3 text-center font-semibold text-blue-700">{k.so_lop}</td>
                                  <td className="px-4 py-3 text-center text-slate-700">{k.so_hoc_sinh}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* Môn học & Mẫu phiếu OMR */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200">
                        <h3 className="font-bold text-slate-900">Top Môn học phổ biến trên nền tảng</h3>
                        <p className="text-xs text-slate-500">Tổng hợp số đề thi, câu hỏi và lượt chấm theo tên môn</p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                            <tr>
                              <th className="px-4 py-3">Môn học</th>
                              <th className="px-4 py-3 text-center">Đề thi</th>
                              <th className="px-4 py-3 text-center">Câu hỏi</th>
                              <th className="px-4 py-3 text-center">Phiếu chấm</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {ct.theo_mon_hoc.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                                  Chưa có dữ liệu môn học.
                                </td>
                              </tr>
                            ) : (
                              ct.theo_mon_hoc.map((m) => (
                                <tr key={m.ten_mon} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3 font-semibold text-slate-900">{m.ten_mon}</td>
                                  <td className="px-4 py-3 text-center font-semibold text-blue-700">{m.so_de_thi}</td>
                                  <td className="px-4 py-3 text-center text-slate-700">{m.so_cau_hoi}</td>
                                  <td className="px-4 py-3 text-center text-emerald-700 font-semibold">{m.so_phieu_cham}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-slate-900">Mẫu phiếu OMR đang triển khai</h3>
                          <p className="text-xs text-slate-500">Đối chiếu số đề thi tương ứng với số câu mỗi mẫu phiếu</p>
                        </div>
                        <Link
                          to="/mau-phieu-omr"
                          className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                        >
                          Quản lý mẫu <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                            <tr>
                              <th className="px-4 py-3">Tên mẫu</th>
                              <th className="px-4 py-3 text-center">Số câu</th>
                              <th className="px-4 py-3 text-center">Trạng thái</th>
                              <th className="px-4 py-3 text-center">Đề phù hợp</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {ct.mau_phieu_omr.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                                  Chưa có mẫu phiếu OMR.
                                </td>
                              </tr>
                            ) : (
                              ct.mau_phieu_omr.map((t) => (
                                <tr key={t.MaMauPhieu} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3">
                                    <div className="font-semibold text-slate-900">{t.TenMau}</div>
                                    <div className="text-xs text-slate-500">{t.PhienBan}</div>
                                  </td>
                                  <td className="px-4 py-3 text-center font-semibold text-slate-700">{t.SoCau}</td>
                                  <td className="px-4 py-3 text-center">
                                    {t.DangBat ? (
                                      <span className="inline-flex px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        Đang bật
                                      </span>
                                    ) : (
                                      <span className="inline-flex px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                                        Đang tắt
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-center font-bold text-blue-700">{t.so_de_phu_hop}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ============================================================
                5. AN NINH & TẦN SUẤT TRUY CẬP
               ============================================================ */}
            {section === 'an-ninh' && (() => {
              const an = data.an_ninh;
              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                      title={`Sự kiện Nhật ký (${periodText})`}
                      value={an.tong_su_kien_trong_ky}
                      subtext="Tổng bản ghi audit trong hệ thống"
                      icon={Clock}
                      color="blue"
                    />
                    <StatCard
                      title="Đăng nhập thành công"
                      value={an.dang_nhap_thanh_cong}
                      subtext="Phiên đăng nhập hợp lệ trong kỳ"
                      icon={ShieldCheck}
                      color="green"
                    />
                    <StatCard
                      title="Đăng nhập thất bại"
                      value={an.dang_nhap_that_bai}
                      subtext={`Tỷ lệ lỗi đăng nhập: ${an.ty_le_that_bai_pct}%`}
                      icon={ShieldAlert}
                      color={an.dang_nhap_that_bai > 0 ? 'rose' : 'slate'}
                    />
                    <StatCard
                      title="Tài khoản ghi nhận sai mật khẩu"
                      value={an.canh_bao_dang_nhap_sai.length}
                      subtext="Đối tượng có lượt đăng nhập thất bại"
                      icon={Lock}
                      color={an.canh_bao_dang_nhap_sai.length > 0 ? 'amber' : 'slate'}
                    />
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-bold text-slate-900">Biểu đồ Đăng nhập Thành công vs Thất bại</h3>
                        <p className="text-xs text-slate-500">Phát hiện sớm các đợt thử mật khẩu bất thường theo ngày</p>
                      </div>
                      <Link
                        to="/nhat-ky"
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                      >
                        Xem Nhật ký chi tiết <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                    <SimpleBarChart
                      items={an.bieu_do_dang_nhap}
                      getPrimary={(it) => it.thanh_cong}
                      getSecondary={(it) => it.that_bai}
                      primaryColor="bg-emerald-500"
                      secondaryColor="bg-rose-500"
                      primaryLabel="Đăng nhập thành công"
                      secondaryLabel="Đăng nhập thất bại"
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200">
                        <h3 className="font-bold text-slate-900">Cảnh báo Đăng nhập thất bại nhiều lần</h3>
                        <p className="text-xs text-slate-500">Các tài khoản / đối tượng có lượt nhập sai mật khẩu trong kỳ</p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                            <tr>
                              <th className="px-4 py-3">Đối tượng / Tài khoản</th>
                              <th className="px-4 py-3 text-center">Số lần sai</th>
                              <th className="px-4 py-3">Lần gần nhất</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {an.canh_bao_dang_nhap_sai.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="px-4 py-8 text-center text-emerald-600 font-medium">
                                  Không ghi nhận lượt đăng nhập thất bại nào trong kỳ.
                                </td>
                              </tr>
                            ) : (
                              an.canh_bao_dang_nhap_sai.map((row) => (
                                <tr key={row.doi_tuong} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                                    {row.doi_tuong}
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full ${
                                        row.so_lan >= 5
                                          ? 'bg-rose-100 text-rose-700'
                                          : 'bg-amber-50 text-amber-700'
                                      }`}
                                    >
                                      {row.so_lan >= 5 && <XCircle className="w-3 h-3" />}
                                      {row.so_lan}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                                    {formatDateTime(row.lan_cuoi)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200">
                        <h3 className="font-bold text-slate-900">Phân bổ loại Hành động Hệ thống</h3>
                        <p className="text-xs text-slate-500">Top sự kiện phát sinh nhiều nhất trong nhật ký vận hành</p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                            <tr>
                              <th className="px-4 py-3">Loại hành động</th>
                              <th className="px-4 py-3 text-center">Số lượt</th>
                              <th className="px-4 py-3 text-right">Tỷ trọng</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {an.phan_bo_hanh_dong.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                                  Chưa có dữ liệu nhật ký trong kỳ.
                                </td>
                              </tr>
                            ) : (
                              an.phan_bo_hanh_dong.map((act) => (
                                <tr key={act.hanh_dong} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3">
                                    <div className="font-semibold text-slate-800">
                                      {ACTION_LABELS[act.hanh_dong] || act.hanh_dong}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-400">{act.hanh_dong}</div>
                                  </td>
                                  <td className="px-4 py-3 text-center font-bold text-slate-800">{act.so_luong}</td>
                                  <td className="px-4 py-3 text-right text-xs font-semibold text-slate-600">
                                    {act.ty_le_pct}%
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </>
        ) : null}
      </main>
    </div>
  );
};

export default AdminStatistics;

