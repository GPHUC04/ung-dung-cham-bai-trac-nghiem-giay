import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Upload,
  FolderArchive,
  CheckCircle2,
  AlertTriangle,
  Eye,
  ArrowRight,
  RefreshCw,
  ScanLine,
  Scissors,
} from 'lucide-react';
import { Header } from '../components/Header';
import { StatCard } from '../components/StatCard';
import { BatchGradingModal } from '../components/BatchGradingModal';
import { SheetDetailModal } from '../components/SheetDetailModal';
import { PrintScoreCardsModal } from '../components/PrintScoreCardsModal';
import { chambaiApi } from '../api/chambaiApi';
import { dethiApi } from '../api/dethiApi';
import { lophocApi } from '../api/lophocApi';

const STATUS_BADGE = {
  DA_LUU: { label: 'Đã chốt lưu', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  DA_CHAM_XONG: { label: 'Đã chấm xong', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  DA_CHINH_SUA: { label: 'Đã sửa tay', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  CAN_XEM_LAI: { label: 'Cần xem lại', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  XU_LY_LOI: { label: 'Xử lý lỗi', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const QuickGrading = () => {
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [recentSheets, setRecentSheets] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [loading, setLoading] = useState(true);

  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchInitialTab, setBatchInitialTab] = useState('batch');
  const [detailModal, setDetailModal] = useState({ isOpen: false, maPhieu: null });
  const [latestUpdatedSheet, setLatestUpdatedSheet] = useState(null);
  const [scoreCardsOpen, setScoreCardsOpen] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [exRes, clRes, shRes] = await Promise.all([
        dethiApi.getExams(),
        lophocApi.getClasses(),
        chambaiApi.getSheets({}),
      ]);
      const exList = Array.isArray(exRes) ? exRes : exRes?.items || [];
      const clList = Array.isArray(clRes) ? clRes : clRes?.items || [];
      const shList = Array.isArray(shRes) ? shRes : shRes?.items || [];
      setExams(exList);
      setClasses(clList);
      setRecentSheets(shList);
      if (!selectedExamId && exList.length > 0) {
        setSelectedExamId(String(exList[0].MaDeThi));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedExamId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const openGrading = (tab) => {
    setBatchInitialTab(tab);
    setBatchModalOpen(true);
  };

  const totalCount = recentSheets.length;
  const needReviewCount = recentSheets.filter((s) => s.TrangThai === 'CAN_XEM_LAI').length;
  const lockedCount = recentSheets.filter((s) => s.TrangThai === 'DA_LUU').length;

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        title="Chấm bài OMR nhanh"
        subtitle="Chọn đề thi & lớp học để tải ảnh phiếu, tệp ZIP hoặc quét trực tiếp qua Webcam"
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* KPI nhanh */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title="Tổng phiếu đã chấm"
            value={totalCount}
            subtext={`${exams.length} đề thi • ${classes.length} lớp học`}
            icon={ScanLine}
            color="blue"
          />
          <StatCard
            title="Phiếu cần hậu kiểm"
            value={needReviewCount}
            subtext="Cần kiểm tra SBD / mã đề / ô tô mờ"
            icon={AlertTriangle}
            color={needReviewCount > 0 ? 'amber' : 'slate'}
          />
          <StatCard
            title="Phiếu đã chốt điểm"
            value={lockedCount}
            subtext="Sẵn sàng in phiếu báo điểm cá nhân"
            icon={CheckCircle2}
            color="green"
          />
        </div>

        {/* Bộ chọn Đề thi & Lớp mặc định cho phiên chấm */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Chọn Đề thi & Lớp học cho đợt chấm</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Thông tin này sẽ được điền sẵn khi bạn mở trình tải ảnh, ZIP hoặc Webcam bên dưới
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Đề thi cần chấm <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                <option value="">-- Chọn đề thi --</option>
                {exams.map((ex) => (
                  <option key={ex.MaDeThi} value={ex.MaDeThi}>
                    {ex.TenDeThi} ({ex.SoCau} câu)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lớp học (khuyến nghị chọn để tự động khớp học sinh)
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                <option value="">-- Tất cả / Chọn sau --</option>
                {classes.map((cl) => (
                  <option key={cl.MaLop} value={cl.MaLop}>
                    {cl.TenLop} ({cl.SoLuongHocSinh ?? cl.SoHocSinh ?? cl.hoc_sinh?.length ?? 0} HS)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 3 phương thức chấm */}
          <div>
            <h2 className="text-base font-bold text-slate-900 mb-3">2. Chọn phương thức chấm bài</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => openGrading('batch')}
                className="text-left p-5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 hover:border-blue-300 hover:-translate-y-0.5 hover:shadow-md transition-all group"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-3.5 shadow-sm">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="font-bold text-slate-900 group-hover:text-blue-700">
                  Tải Ảnh phiếu hàng loạt
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Kéo thả hoặc chọn nhiều ảnh JPG/PNG cùng lúc. Tự động nhận diện 4 góc, SBD, mã đề và chấm điểm tức thì.
                </p>
              </button>

              <button
                type="button"
                onClick={() => openGrading('batch')}
                className="text-left p-5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-indigo-50/60 hover:border-indigo-300 hover:-translate-y-0.5 hover:shadow-md transition-all group"
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center mb-3.5 shadow-sm">
                  <FolderArchive className="w-5 h-5" />
                </div>
                <div className="font-bold text-slate-900 group-hover:text-indigo-700">
                  Tải tệp nén (.ZIP) cả lớp
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Phù hợp khi scan cả chồng bài bằng máy scan trường học rồi nén lại thành 1 tệp ZIP duy nhất.
                </p>
              </button>

              <button
                type="button"
                onClick={() => openGrading('webcam')}
                className="text-left p-5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-emerald-300 hover:-translate-y-0.5 hover:shadow-md transition-all group"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center mb-3.5 shadow-sm">
                  <Camera className="w-5 h-5" />
                </div>
                <div className="font-bold text-slate-900 group-hover:text-emerald-700">
                  Quét Camera Toàn màn hình
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Mở khung quét toàn màn hình trên điện thoại (hoặc Webcam laptop) để căn 4 góc phiếu và chấm điểm liên tục.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* 10 bài chấm gần nhất */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900">10 Bài chấm gần nhất</h3>
              <p className="text-xs text-slate-500">Kiểm tra nhanh kết quả vừa quét hoặc in phiếu báo điểm Mini</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setScoreCardsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
              >
                <Scissors className="w-3.5 h-3.5" />
                In Phiếu báo điểm
              </button>
              <button
                onClick={fetchAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
              <Link
                to="/lich-su-cham"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
              >
                Xem toàn bộ <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Học sinh</th>
                  <th className="px-4 py-3">Đề thi</th>
                  <th className="px-4 py-3">Lớp</th>
                  <th className="px-4 py-3 text-center">Điểm</th>
                  <th className="px-4 py-3 text-center">Trạng thái</th>
                  <th className="px-4 py-3 text-center">Xem / Sửa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentSheets.slice(0, 10).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      Chưa có bài chấm nào. Hãy chọn một phương thức chấm ở trên để bắt đầu!
                    </td>
                  </tr>
                ) : (
                  recentSheets.slice(0, 10).map((s) => {
                    const st = STATUS_BADGE[s.TrangThai] || {
                      label: s.TrangThai,
                      cls: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    return (
                      <tr key={s.MaPhieu} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {s.TenHocSinh || 'Chưa gán học sinh'}
                          </div>
                          {s.SoBaoDanh && (
                            <div className="text-xs font-mono text-slate-500">SBD: {s.SoBaoDanh}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{s.TenDeThi || `Đề #${s.MaDeThi}`}</td>
                        <td className="px-4 py-3 text-slate-600">{s.TenLop || '—'}</td>
                        <td className="px-4 py-3 text-center font-bold text-blue-700">
                          {s.Diem !== null && s.Diem !== undefined ? Number(s.Diem).toFixed(2) : '—'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full border ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setDetailModal({ isOpen: true, maPhieu: s.MaPhieu })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" /> Chi tiết
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <BatchGradingModal
        isOpen={batchModalOpen}
        initialTab={batchInitialTab}
        exams={exams}
        classes={classes}
        defaultExamId={selectedExamId}
        defaultClassId={selectedClassId}
        latestUpdatedSheet={latestUpdatedSheet}
        onOpenSheetDetail={(maPhieu) => setDetailModal({ isOpen: true, maPhieu })}
        onGraded={fetchAll}
        onClose={() => setBatchModalOpen(false)}
      />

      <SheetDetailModal
        isOpen={detailModal.isOpen}
        maPhieu={detailModal.maPhieu}
        onUpdated={async (msg, updatedSheet) => {
          showToast(msg || 'Đã cập nhật phiếu chấm.');
          if (updatedSheet) setLatestUpdatedSheet(updatedSheet);
          await fetchAll();
        }}
        hasNext={false}
        onNext={() => {}}
        onClose={() => setDetailModal({ isOpen: false, maPhieu: null })}
      />

      <PrintScoreCardsModal
        isOpen={scoreCardsOpen}
        onClose={() => setScoreCardsOpen(false)}
        maDeThi={selectedExamId}
        maLop={selectedClassId}
        trangThai=""
        exams={exams}
        classes={classes}
      />
    </div>
  );
};

export default QuickGrading;

