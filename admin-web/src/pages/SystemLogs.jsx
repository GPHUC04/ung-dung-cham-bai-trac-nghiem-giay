import React, { useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Clock,
  AlertCircle,
  Download,
  Database,
  Sliders,
  ShieldCheck,
  Save,
  Check,
} from 'lucide-react';
import { Header } from '../components/Header';
import { adminApi } from '../api/adminApi';
import { getActionMeta } from '../utils/logActions';

export const SystemLogs = () => {
  const [activeTab, setActiveTab] = useState('logs'); // 'logs' | 'config'
  const [logs, setLogs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Cấu hình hệ thống
  const [sysConfig, setSysConfig] = useState({
    cho_phep_dang_ky: true,
    tu_dong_kich_hoat: true,
    quota_mac_dinh_lop: 10,
    quota_mac_dinh_cau_hoi: 500,
    quota_mac_dinh_omr_thang: 1000,
  });
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    fetchLogs();
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const cfg = await adminApi.getSystemConfig();
      if (cfg) setSysConfig(cfg);
    } catch {
      // ignore
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      setIsSavingConfig(true);
      await adminApi.updateSystemConfig({
        cho_phep_dang_ky: Boolean(sysConfig.cho_phep_dang_ky),
        tu_dong_kich_hoat: Boolean(sysConfig.tu_dong_kich_hoat),
        quota_mac_dinh_lop: Number(sysConfig.quota_mac_dinh_lop),
        quota_mac_dinh_cau_hoi: Number(sysConfig.quota_mac_dinh_cau_hoi),
        quota_mac_dinh_omr_thang: Number(sysConfig.quota_mac_dinh_omr_thang),
      });
      showToast('Đã lưu cấu hình vận hành hệ thống!');
      await fetchLogs();
    } catch (err) {
      alert(err.message || 'Không thể lưu cấu hình.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const blob = await adminApi.exportLogsCsv();
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nhat_ky_he_thong.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message || 'Không thể xuất CSV.');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const blob = await adminApi.downloadDbBackup();
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `omr_backup_${new Date().toISOString().slice(0, 10)}.db`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('Đã tải xuống bản sao lưu cơ sở dữ liệu (.db)!');
    } catch (err) {
      alert(err.message || 'Không thể tải bản sao lưu.');
    }
  };

  const fetchLogs = async () => {
    try {
      setIsLoading(true);
      setError('');
      const data = await adminApi.getLogs({ limit: 100, offset: 0 });
      setLogs(data || []);
    } catch (err) {
      setError(err.message || 'Không thể tải nhật ký hệ thống.');
    } finally {
      setIsLoading(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const actionLabel = getActionMeta(log.HanhDong).label.toLowerCase();
    return (
      actionLabel.includes(q) ||
      log.HanhDong?.toLowerCase().includes(q) ||
      log.DoiTuongTacDong?.toLowerCase().includes(q) ||
      String(log.MaNguoiDung || '').includes(q) ||
      log.NguoiThucHien?.HoTen?.toLowerCase().includes(q) ||
      log.NguoiThucHien?.TenDangNhap?.toLowerCase().includes(q) ||
      log.ThongTinDoiTuong?.HoTen?.toLowerCase().includes(q) ||
      log.ThongTinDoiTuong?.TenDangNhap?.toLowerCase().includes(q)
    );
  });

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  // Render người thực hiện chuẩn quản trị hành chính (không icon rườm rà)
  const renderUserEntity = (user, fallbackId) => {
    if (user) {
      const isTeacher = user.VaiTro === 'GIAO_VIEN';
      return (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="font-semibold text-slate-900 text-xs sm:text-sm truncate block"
              title={user.HoTen}
            >
              {user.HoTen}
            </span>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border font-medium shrink-0 ${
                isTeacher
                  ? 'bg-slate-100 text-slate-700 border-slate-200'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200'
              }`}
            >
              {user.VaiTro === 'QUAN_TRI' ? 'Admin' : 'Giáo viên'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
            @{user.TenDangNhap}
            {user.MaNguoiDung ? ` (ID: #${user.MaNguoiDung})` : ''}
          </div>
        </div>
      );
    }

    if (fallbackId) {
      return (
        <div className="min-w-0">
          <span className="font-semibold text-xs text-slate-900 block">Tài khoản #{fallbackId}</span>
          <span className="text-[11px] font-mono text-slate-400">ID: #{fallbackId}</span>
        </div>
      );
    }

    return (
      <div className="min-w-0">
        <span className="font-semibold text-xs text-slate-800 block">Hệ thống</span>
        <span className="text-[11px] font-mono text-slate-400">Tác vụ tự động</span>
      </div>
    );
  };

  // Render đối tượng tác động chuẩn quản trị hành chính (không icon rườm rà)
  const renderTargetEntity = (targetInfo, rawTargetStr) => {
    if (targetInfo?.LoaiDoiTuong === 'NGUOI_DUNG') {
      return (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="font-semibold text-slate-900 text-xs sm:text-sm truncate block"
              title={targetInfo.HoTen}
            >
              {targetInfo.HoTen}
            </span>
            {targetInfo.VaiTro && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border font-medium shrink-0 bg-slate-100 text-slate-700 border-slate-200">
                {targetInfo.VaiTro === 'GIAO_VIEN' ? 'Giáo viên' : targetInfo.VaiTro}
              </span>
            )}
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-0.5 flex items-center gap-1.5 truncate">
            {targetInfo.TenDangNhap && <span>@{targetInfo.TenDangNhap}</span>}
            {targetInfo.Id && <span>(ID: #{targetInfo.Id})</span>}
            {targetInfo.MoTa && (
              <span className="inline-block px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200/80 rounded text-[10px] font-sans font-medium truncate">
                {targetInfo.MoTa}
              </span>
            )}
          </div>
        </div>
      );
    }

    if (targetInfo?.LoaiDoiTuong === 'CAU_HOI') {
      return (
        <div className="min-w-0">
          <div className="font-semibold text-slate-900 text-xs sm:text-sm truncate">
            Câu hỏi ngân hàng #{targetInfo.Id}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={targetInfo.MoTa || ''}>
            {targetInfo.MoTa || 'Dữ liệu câu hỏi trắc nghiệm'}
          </div>
        </div>
      );
    }

    // Fallback nếu rawTargetStr có NguoiDung#
    if (rawTargetStr && rawTargetStr.startsWith('NguoiDung#')) {
      const rawId = rawTargetStr.replace('NguoiDung#', '');
      return (
        <div className="min-w-0">
          <span className="font-semibold text-xs text-slate-900 block">Tài khoản #{rawId}</span>
          <span className="text-[11px] font-mono text-slate-400">ID: #{rawId}</span>
        </div>
      );
    }

    return (
      <div className="text-xs text-slate-700 font-mono truncate" title={rawTargetStr}>
        {rawTargetStr || '—'}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Nhật ký & Cấu hình Hệ thống"
        subtitle="Giám sát lịch sử bảo mật, thiết lập chính sách đăng ký, hạn mức mặc định và sao lưu dữ liệu"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 flex-1 max-w-[1600px] w-full mx-auto">
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-2.5 text-sm font-semibold">
            <Check className="w-5 h-5" />
            <span>{toast}</span>
          </div>
        )}

        {/* Thanh chuyển Tab */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('logs')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'logs'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Nhật ký Bảo mật ({logs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('config')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'config'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>Cấu hình &amp; Sao lưu</span>
            </button>
          </div>

          {activeTab === 'logs' && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Xuất CSV Nhật ký</span>
            </button>
          )}
        </div>

        {activeTab === 'config' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveConfig}
              className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-5"
            >
              <div>
                <h3 className="font-bold text-slate-900 text-base">Chính sách Đăng ký &amp; Hạn mức mặc định</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Áp dụng tự động cho các tài khoản giáo viên mới đăng ký trên nền tảng
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100">
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">Cho phép đăng ký tài khoản mới</div>
                    <div className="text-xs text-slate-500">Tắt công tắc này khi cần bảo trì hoặc ngừng nhận người dùng mới</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={sysConfig.cho_phep_dang_ky}
                    onChange={(e) =>
                      setSysConfig((prev) => ({ ...prev, cho_phep_dang_ky: e.target.checked }))
                    }
                    className="w-5 h-5 rounded border-slate-300 text-blue-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">Tự động kích hoạt ngay sau khi đăng ký</div>
                    <div className="text-xs text-slate-500">
                      Nếu tắt, tài khoản mới sẽ ở trạng thái "Chờ duyệt" để Admin xác minh thủ công
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={sysConfig.tu_dong_kich_hoat}
                    onChange={(e) =>
                      setSysConfig((prev) => ({ ...prev, tu_dong_kich_hoat: e.target.checked }))
                    }
                    className="w-5 h-5 rounded border-slate-300 text-blue-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quota Lớp mặc định</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={sysConfig.quota_mac_dinh_lop}
                    onChange={(e) =>
                      setSysConfig((prev) => ({ ...prev, quota_mac_dinh_lop: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quota Câu hỏi mặc định</label>
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    value={sysConfig.quota_mac_dinh_cau_hoi}
                    onChange={(e) =>
                      setSysConfig((prev) => ({ ...prev, quota_mac_dinh_cau_hoi: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quota Chấm OMR / tháng</label>
                  <input
                    type="number"
                    min={10}
                    max={500000}
                    value={sysConfig.quota_mac_dinh_omr_thang}
                    onChange={(e) =>
                      setSysConfig((prev) => ({ ...prev, quota_mac_dinh_omr_thang: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingConfig ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Database className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">Sao lưu Cơ sở dữ liệu (Backup)</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tải toàn bộ tệp cơ sở dữ liệu <code className="px-1.5 py-0.5 bg-slate-100 rounded">cham_bai.db</code> về máy để lưu trữ an toàn định kỳ.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Tải bản sao lưu Database (.db)</span>
              </button>
            </div>
          </div>
        ) : (
          <>
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3 font-medium">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Toolbar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
          <div className="relative flex-1 w-full">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên người thực hiện, đối tượng, hành động (VD: Đăng nhập, Duyệt...)..."
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:text-slate-400 font-normal"
            />
          </div>

          <div className="flex items-center justify-between sm:justify-start gap-3 shrink-0">
            <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
              Tổng số: <strong className="text-slate-800">{filteredLogs.length}</strong> bản ghi
            </span>
            <button
              onClick={fetchLogs}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* ── MOBILE VIEW: Card List (< 768px) ─────────────────────────────── */}
        <div className="block md:hidden space-y-3">
          {isLoading ? (
            <div className="p-8 text-center text-slate-400 text-sm bg-white rounded-xl border border-slate-200">
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-indigo-500 border-t-transparent mb-2" />
              <div>Đang tải dữ liệu nhật ký...</div>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm bg-white rounded-xl border border-slate-200">
              Không có bản ghi nhật ký nào.
            </div>
          ) : (
            filteredLogs.map((log) => {
              const actionMeta = getActionMeta(log.HanhDong);

              return (
                <div
                  key={log.MaNhatKy}
                  className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-md text-xs font-medium border ${actionMeta.bg}`}
                    >
                      {actionMeta.label}
                    </span>
                    <span className="font-mono text-xs text-slate-400">#{log.MaNhatKy}</span>
                  </div>

                  <div className="space-y-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-400 text-[11px] block mb-1">Người thực hiện:</span>
                      {renderUserEntity(log.NguoiThucHien, log.MaNguoiDung)}
                    </div>
                    <div className="pt-2 border-t border-slate-200/60">
                      <span className="text-slate-400 text-[11px] block mb-1">Đối tượng tác động:</span>
                      {renderTargetEntity(log.ThongTinDoiTuong, log.DoiTuongTacDong)}
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{formatDateTime(log.ThoiGian)}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* ── DESKTOP/TABLET VIEW: Data Table (>= 768px) ──────────────────── */}
        <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <table className="w-full text-left text-sm table-fixed">
            <colgroup>
              <col className="w-[18%]" />
              <col className="w-[18%]" />
              <col className="w-[32%]" />
              <col className="w-[32%]" />
            </colgroup>
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 whitespace-nowrap">Mã & Thời gian</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Hành động</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Người thực hiện</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Đối tượng tác động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400 text-sm">
                    <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-indigo-500 border-t-transparent mb-2" />
                    <div>Đang tải dữ liệu nhật ký...</div>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400 text-sm">
                    Không có bản ghi nhật ký nào.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const actionMeta = getActionMeta(log.HanhDong);

                  return (
                    <tr
                      key={log.MaNhatKy}
                      className="group/row hover:bg-blue-50/40 transition-colors"
                    >
                      {/* 1. Mã Log & Thời gian */}
                      <td className="py-3.5 px-4 align-middle">
                        <div className="font-mono text-xs font-semibold text-slate-700">
                          #{log.MaNhatKy}
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-400 font-mono tabular-nums mt-0.5 whitespace-nowrap">
                          <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{formatDateTime(log.ThoiGian)}</span>
                        </div>
                      </td>

                      {/* 2. Hành động */}
                      <td className="py-3.5 px-4 align-middle">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-md text-xs font-medium border ${actionMeta.bg} shadow-2xs whitespace-nowrap`}
                        >
                          {actionMeta.label}
                        </span>
                      </td>

                      {/* 3. Người thực hiện (Dạng người dùng chuẩn hành chính) */}
                      <td className="py-3.5 px-4 align-middle overflow-hidden">
                        {renderUserEntity(log.NguoiThucHien, log.MaNguoiDung)}
                      </td>

                      {/* 4. Đối tượng tác động (Dạng người dùng/thực thể chuẩn hành chính) */}
                      <td className="py-3.5 px-4 align-middle overflow-hidden">
                        {renderTargetEntity(log.ThongTinDoiTuong, log.DoiTuongTacDong)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
          </>
        )}
      </div>
    </div>
  );
};
