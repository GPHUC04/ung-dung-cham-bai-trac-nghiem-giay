import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Search,
  RefreshCw,
  Eye,
  Trash2,
  Lock,
  Upload,
  Camera,
  Scissors,
  AlertTriangle,
  AlertCircle,
  Check,
} from 'lucide-react';
import { Header } from '../components/Header';
import { SheetDetailModal } from '../components/SheetDetailModal';
import { BatchGradingModal } from '../components/BatchGradingModal';
import { PrintScoreCardsModal } from '../components/PrintScoreCardsModal';
import { chambaiApi } from '../api/chambaiApi';
import { dethiApi } from '../api/dethiApi';
import { lophocApi } from '../api/lophocApi';

const STATUS_META = {
  MOI_CHUP: { label: 'Mới chụp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  DANG_XU_LY: { label: 'Đang xử lý', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  XU_LY_LOI: { label: 'Xử lý lỗi', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  CAN_XEM_LAI: { label: 'Cần xem lại', cls: 'bg-amber-100 text-amber-800 border-amber-300' },
  DA_CHAM_XONG: { label: 'Đã chấm xong', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  DA_CHINH_SUA: { label: 'Đã sửa tay', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  DA_LUU: { label: 'Đã chốt lưu', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
};

export const GradingHistory = () => {
  const [sheets, setSheets] = useState([]);
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);

  // Bộ lọc
  const [filterExamId, setFilterExamId] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchText, setSearchText] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Modal chi tiết / sửa tay
  const [detailModal, setDetailModal] = useState({ isOpen: false, maPhieu: null });
  const [latestUpdatedSheet, setLatestUpdatedSheet] = useState(null);

  // Modal chấm bài trực tiếp trên Web (Upload nhiều ảnh & Webcam dự phòng)
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchInitialTab, setBatchInitialTab] = useState('batch');
  const [scoreCardsModalOpen, setScoreCardsModalOpen] = useState(false);
  const [uploadExamId, setUploadExamId] = useState('');
  const [uploadClassId, setUploadClassId] = useState('');

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    fetchSheets();
  }, [filterExamId, filterClassId, filterStatus]);

  const loadInitialData = async () => {
    try {
      const [exRes, clsRes] = await Promise.all([
        dethiApi.getExams().catch(() => []),
        lophocApi.getClasses().catch(() => []),
      ]);
      setExams(exRes || []);
      setClasses(clsRes || []);
      if (exRes?.length > 0) setUploadExamId(String(exRes[0].MaDeThi));
      if (clsRes?.length > 0) setUploadClassId(String(clsRes[0].MaLop));
    } catch (err) {
      console.error('Lỗi tải danh mục bài thi/lớp:', err);
    }
  };

  const fetchSheets = async () => {
    try {
      setIsLoading(true);
      setError('');
      const params = { limit: 200 };
      if (filterExamId) params.ma_de_thi = filterExamId;
      if (filterClassId) params.ma_lop = filterClassId;
      if (filterStatus) params.trang_thai = filterStatus;
      const data = await chambaiApi.getSheets(params);
      setSheets(data || []);
    } catch (err) {
      setError(err.message || 'Không thể tải lịch sử chấm bài.');
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleLock = async (sheet) => {
    try {
      await chambaiApi.lockSheet(sheet.MaPhieu);
      showToast(`Đã chốt lưu kết quả Phiếu #${sheet.MaPhieu}.`);
      await fetchSheets();
    } catch (err) {
      alert(err.message || 'Không thể chốt lưu.');
    }
  };

  const handleDelete = async (sheet) => {
    if (!window.confirm(`Bạn có chắc muốn xóa Phiếu chấm #${sheet.MaPhieu}?`)) return;
    try {
      await chambaiApi.deleteSheet(sheet.MaPhieu);
      showToast(`Đã xóa Phiếu #${sheet.MaPhieu}.`);
      await fetchSheets();
    } catch (err) {
      alert(err.message || 'Không thể xóa phiếu.');
    }
  };

  const openBatchModal = (tab = 'batch') => {
    setBatchInitialTab(tab);
    setBatchModalOpen(true);
  };

  const filteredSheets = useMemo(() => {
    if (!searchText.trim()) return sheets;
    const kw = searchText.toLowerCase().trim();
    return sheets.filter(
      (s) =>
        String(s.MaPhieu).includes(kw) ||
        (s.TenHocSinh || '').toLowerCase().includes(kw) ||
        (s.SoBaoDanh || '').toLowerCase().includes(kw) ||
        (s.SoHieuMaDe || '').toLowerCase().includes(kw) ||
        (s.TenDeThi || '').toLowerCase().includes(kw)
    );
  }, [sheets, searchText]);

  const kpi = useMemo(() => {
    const total = filteredSheets.length;
    const needReview = filteredSheets.filter((s) => s.TrangThai === 'CAN_XEM_LAI' || s.TrangThai === 'XU_LY_LOI').length;
    const locked = filteredSheets.filter((s) => s.TrangThai === 'DA_LUU').length;
    const scores = filteredSheets.map((s) => s.ket_qua?.Diem).filter((d) => typeof d === 'number');
    const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '0.00';
    return { total, needReview, locked, avg };
  }, [filteredSheets]);

  // Phiếu kế tiếp cần gán học sinh / xem lại (dùng cho nút "Lưu & phiếu tiếp theo")
  const nextSheetId = useMemo(() => {
    if (!detailModal.isOpen || !detailModal.maPhieu) return null;
    const idx = filteredSheets.findIndex((s) => s.MaPhieu === detailModal.maPhieu);
    for (let i = idx + 1; i < filteredSheets.length; i += 1) {
      const s = filteredSheets[i];
      if (!s.MaHocSinh || s.TrangThai === 'CAN_XEM_LAI') return s.MaPhieu;
    }
    return null;
  }, [filteredSheets, detailModal]);

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Quản lý Bài thi & Lịch sử chấm (GV-06 / GV-07)"
        subtitle="Xem lại bài thi đã chấm từ camera hoặc tải ảnh quét lên, chỉnh sửa ô tô mờ và chốt điểm chính thức"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-5 flex-1 max-w-[1600px] w-full mx-auto">
        {toast && (
          <div className="fixed bottom-4 right-4 z-50 bg-emerald-600 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-sm font-semibold">
            <Check className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Tổng phiếu bài thi</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpi.total}</div>
          </div>
          <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-amber-700">Cần xem lại / Bất thường</div>
            <div className="text-2xl font-extrabold text-amber-600 mt-1">{kpi.needReview}</div>
          </div>
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-emerald-700">Đã chốt lưu chính thức</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">{kpi.locked}</div>
          </div>
          <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-blue-700">Điểm trung bình</div>
            <div className="text-2xl font-extrabold text-blue-600 mt-1">{kpi.avg}</div>
          </div>
        </div>

        {/* Bộ lọc & Thanh công cụ */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <ClipboardCheck className="w-5 h-5 text-blue-600" />
              <span>Danh sách bài làm đã chấm</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openBatchModal('batch')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Tải ảnh phiếu</span>
              </button>
              <button
                type="button"
                onClick={() => openBatchModal('webcam')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors"
                title="Dùng tạm camera máy tính khi cần chấm lẻ 1-2 bài"
              >
                <Camera className="w-4 h-4 text-slate-500" />
                <span>Webcam (Dự phòng)</span>
              </button>
              <button
                type="button"
                onClick={() => setScoreCardsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors"
                title="In phiếu báo điểm mini (4 phiếu/tờ A4) cắt phát học sinh dán vở"
              >
                <Scissors className="w-4 h-4" />
                <span>In Phiếu Báo Điểm</span>
              </button>
              <button
                type="button"
                onClick={fetchSheets}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={filterExamId}
              onChange={(e) => setFilterExamId(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="">-- Tất cả đề thi --</option>
              {exams.map((ex) => (
                <option key={ex.MaDeThi} value={ex.MaDeThi}>
                  {ex.TenDeThi}
                </option>
              ))}
            </select>

            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="">-- Tất cả lớp học --</option>
              {classes.map((cls) => (
                <option key={cls.MaLop} value={cls.MaLop}>
                  {cls.TenLop}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="">-- Tất cả trạng thái --</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm tên HS, SBD, mã đề..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Bảng danh sách */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              Đang tải dữ liệu bài chấm...
            </div>
          ) : filteredSheets.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              Chưa có phiếu bài thi nào được chấm. Hãy chấm từ ứng dụng di động hoặc bấm{' '}
              <strong>"Tải ảnh phiếu chấm (OMR)"</strong> ở trên.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Phiếu</th>
                    <th className="py-3 px-4">Học sinh / SBD</th>
                    <th className="py-3 px-4">Đề thi &amp; Lớp</th>
                    <th className="py-3 px-4">Mã đề</th>
                    <th className="py-3 px-4 text-center">Đúng / Sai</th>
                    <th className="py-3 px-4 text-center">Điểm</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {filteredSheets.map((s) => {
                    const st = STATUS_META[s.TrangThai] || {
                      label: s.TrangThai,
                      cls: 'bg-slate-100 text-slate-700',
                    };
                    const timeStr = s.ThoiGianQuet
                      ? new Date(s.ThoiGianQuet).toLocaleString('vi-VN')
                      : '';
                    return (
                      <tr key={s.MaPhieu} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-slate-800">#{s.MaPhieu}</div>
                          <div className="text-[11px] text-slate-400">{timeStr}</div>
                        </td>
                        <td className="py-3 px-4">
                          {s.TenHocSinh ? (
                            <>
                              <div className="font-semibold text-slate-900">{s.TenHocSinh}</div>
                              <div className="text-[11px] font-mono text-slate-500">
                                SBD: {s.SoBaoDanh || 'N/A'}
                              </div>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" /> Chưa khớp SBD
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">
                            {s.TenDeThi || `Đề #${s.MaDeThi}`}
                          </div>
                          {s.TenLop && (
                            <div className="text-[11px] text-slate-500">Lớp: {s.TenLop}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {s.SoHieuMaDe ? (
                            <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {s.SoHieuMaDe}
                            </span>
                          ) : (
                            <span className="text-xs text-rose-600 font-semibold">Chưa rõ</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-mono text-xs">
                          <span className="text-emerald-700 font-bold">
                            {s.ket_qua?.SoCauDung ?? 0}
                          </span>
                          {' / '}
                          <span className="text-rose-600">{s.ket_qua?.SoCauSai ?? 0}</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="inline-block font-extrabold text-sm px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                            {s.ket_qua ? Number(s.ket_qua.Diem).toFixed(2) : '0.00'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailModal({ isOpen: true, maPhieu: s.MaPhieu })}
                              className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Xem &amp; Sửa</span>
                            </button>
                            {s.TrangThai !== 'DA_LUU' && s.MaHocSinh && s.MaMaDe && (
                              <button
                                type="button"
                                onClick={() => handleLock(s)}
                                className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                                title="Chốt lưu chính thức"
                              >
                                <Lock className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(s)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Xóa phiếu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Chấm bài trực tiếp (Upload hàng loạt Ảnh/ZIP & Webcam) */}
      <BatchGradingModal
        isOpen={batchModalOpen}
        initialTab={batchInitialTab}
        exams={exams}
        classes={classes}
        defaultExamId={filterExamId || uploadExamId}
        defaultClassId={filterClassId || uploadClassId}
        latestUpdatedSheet={latestUpdatedSheet}
        onOpenSheetDetail={(maPhieu) => setDetailModal({ isOpen: true, maPhieu })}
        onGraded={fetchSheets}
        onClose={() => setBatchModalOpen(false)}
      />

      {/* Modal Chi tiết & Sửa tay (z-50 đặt trên BatchGradingModal để xử lý cảnh báo ngay) */}
      <SheetDetailModal
        isOpen={detailModal.isOpen}
        maPhieu={detailModal.maPhieu}
        onUpdated={async (msg, updatedSheet) => {
          showToast(msg);
          if (updatedSheet) setLatestUpdatedSheet(updatedSheet);
          await fetchSheets();
        }}
        hasNext={Boolean(nextSheetId)}
        onNext={() => setDetailModal({ isOpen: true, maPhieu: nextSheetId })}
        onClose={() => setDetailModal({ isOpen: false, maPhieu: null })}
      />

      {/* Modal In Phiếu Báo Điểm Cá Nhân (4 phiếu / trang A4) */}
      <PrintScoreCardsModal
        isOpen={scoreCardsModalOpen}
        onClose={() => setScoreCardsModalOpen(false)}
        maDeThi={filterExamId}
        maLop={filterClassId}
        trangThai={filterStatus}
        exams={exams}
        classes={classes}
      />
    </div>
  );
};

