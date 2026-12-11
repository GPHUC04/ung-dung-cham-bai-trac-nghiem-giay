import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Send,
  RefreshCw,
  Clock,
  MessageSquare,
  Info,
} from 'lucide-react';
import { Header } from '../components/Header';
import { supportApi } from '../api/supportApi';
import { chambaiApi } from '../api/chambaiApi';

const ANNOUNCE_STYLE = {
  URGENT: {
    badge: 'Khẩn cấp',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
    border: 'border-l-4 border-l-rose-500',
  },
  WARNING: {
    badge: 'Lưu ý',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    border: 'border-l-4 border-l-amber-500',
  },
  INFO: {
    badge: 'Thông báo',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
    border: 'border-l-4 border-l-blue-500',
  },
};

const ERROR_STATUS = {
  MOI: { label: 'Mới gửi', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  DANG_XU_LY: { label: 'Đang xử lý', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  DA_XU_LY: { label: 'Đã xử lý', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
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

export const TeacherSupport = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [myErrors, setMyErrors] = useState([]);
  const [mySheets, setMySheets] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedPhieuId, setSelectedPhieuId] = useState('');
  const [moTaLoi, setMoTaLoi] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [annRes, errRes, shRes] = await Promise.all([
        supportApi.getAnnouncements(),
        supportApi.getMyOmrErrors(),
        chambaiApi.getSheets({}),
      ]);
      setAnnouncements(Array.isArray(annRes) ? annRes : []);
      setMyErrors(Array.isArray(errRes) ? errRes : []);
      const shList = Array.isArray(shRes) ? shRes : shRes?.items || [];
      setMySheets(shList.slice(0, 50));
      if (!selectedPhieuId && shList.length > 0) {
        setSelectedPhieuId(String(shList[0].MaPhieu));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [selectedPhieuId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitError = async (e) => {
    e.preventDefault();
    setErrMsg('');
    if (!selectedPhieuId) {
      setErrMsg('Vui lòng chọn một phiếu bài làm cần báo lỗi.');
      return;
    }
    if (moTaLoi.trim().length < 5) {
      setErrMsg('Vui lòng mô tả ngắn gọn lỗi nhận diện OMR (ít nhất 5 ký tự).');
      return;
    }
    setSubmitting(true);
    try {
      await supportApi.reportOmrError({
        MaPhieu: Number(selectedPhieuId),
        MoTaLoi: moTaLoi.trim(),
      });
      setMoTaLoi('');
      setToast('Đã gửi báo lỗi OMR tới Quản trị viên.');
      setTimeout(() => setToast(''), 3500);
      await loadData();
    } catch (err) {
      setErrMsg(err?.response?.data?.detail || 'Không thể gửi báo lỗi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        title="Thông báo & Phản hồi OMR"
        subtitle="Cập nhật thông báo từ Quản trị hệ thống và theo dõi tiến độ xử lý các phiếu báo lỗi OMR"
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cột trái: Thông báo từ Admin */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-blue-600" />
                <div>
                  <h3 className="font-bold text-slate-900">Thông báo từ Quản trị Hệ thống</h3>
                  <p className="text-xs text-slate-500">Lịch bảo trì, cập nhật mẫu phiếu OMR và hướng dẫn sử dụng</p>
                </div>
              </div>
              <button
                onClick={loadData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
            </div>

            <div className="p-5 space-y-3">
              {loading ? (
                <div className="text-center py-8 text-sm text-slate-400">Đang tải thông báo...</div>
              ) : announcements.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400 flex flex-col items-center gap-2">
                  <Info className="w-8 h-8 text-slate-300" />
                  <span>Hiện chưa có thông báo mới nào từ Quản trị viên.</span>
                </div>
              ) : (
                announcements.map((tb) => {
                  const st = ANNOUNCE_STYLE[tb.LoaiThongBao] || ANNOUNCE_STYLE.INFO;
                  return (
                    <div
                      key={tb.MaThongBao}
                      className={`p-4 rounded-xl border border-slate-200 bg-slate-50/50 ${st.border}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${st.cls}`}>
                            {st.badge}
                          </span>
                          <h4 className="font-bold text-slate-900 text-sm">{tb.TieuDe}</h4>
                        </div>
                        <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {formatDateTime(tb.NgayTao)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                        {tb.NoiDung}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Cột phải: Form gửi báo lỗi OMR nhanh */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Gửi Báo lỗi nhận diện OMR</h3>
                <p className="text-xs text-slate-500">Báo Admin khi máy đọc sai SBD hoặc đáp án</p>
              </div>
            </div>

            <form onSubmit={handleSubmitError} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Chọn phiếu bài làm gặp lỗi
                </label>
                <select
                  value={selectedPhieuId}
                  onChange={(e) => setSelectedPhieuId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                >
                  {mySheets.length === 0 ? (
                    <option value="">Bạn chưa có phiếu chấm nào</option>
                  ) : (
                    mySheets.map((s) => (
                      <option key={s.MaPhieu} value={s.MaPhieu}>
                        Phiếu #{s.MaPhieu} — {s.TenHocSinh || 'Chưa gán HS'} ({s.TenDeThi || `Đề #${s.MaDeThi}`})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mô tả chi tiết lỗi
                </label>
                <textarea
                  rows={4}
                  value={moTaLoi}
                  onChange={(e) => setMoTaLoi(e.target.value)}
                  placeholder="VD: Câu 12 học sinh tô đậm đáp án B nhưng hệ thống nhận diện là C..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>

              {errMsg && (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                  {errMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || mySheets.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Đang gửi...' : 'Gửi báo lỗi tới Admin'}
              </button>
            </form>
          </div>
        </div>

        {/* Danh sách các báo lỗi OMR đã gửi */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
            <MessageSquare className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="font-bold text-slate-900">Lịch sử Báo lỗi OMR của tôi</h3>
              <p className="text-xs text-slate-500">Theo dõi trạng thái xử lý và phản hồi trực tiếp từ Quản trị viên</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Mã phiếu</th>
                  <th className="px-4 py-3">Mô tả lỗi đã gửi</th>
                  <th className="px-4 py-3 text-center">Trạng thái</th>
                  <th className="px-4 py-3">Phản hồi từ Admin</th>
                  <th className="px-4 py-3">Thời gian gửi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {myErrors.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Bạn chưa gửi phiếu báo lỗi OMR nào.
                    </td>
                  </tr>
                ) : (
                  myErrors.map((item) => {
                    const st = ERROR_STATUS[item.TrangThai] || ERROR_STATUS.MOI;
                    return (
                      <tr key={item.MaBaoLoi} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono font-semibold text-blue-700">
                          #{item.MaPhieu}
                        </td>
                        <td className="px-4 py-3 text-slate-800 max-w-md">{item.MoTaLoi}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full border ${st.cls}`}>
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {item.PhanHoiAdmin ? (
                            <span className="text-emerald-700 font-medium">{item.PhanHoiAdmin}</span>
                          ) : (
                            <span className="text-slate-400 italic">Đang chờ Admin phản hồi...</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(item.NgayTao)}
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
    </div>
  );
};

export default TeacherSupport;

