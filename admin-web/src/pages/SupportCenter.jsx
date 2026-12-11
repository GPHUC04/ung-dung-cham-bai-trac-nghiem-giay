import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  Bug,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  MessageSquare,
  X,
} from 'lucide-react';
import { Header } from '../components/Header';
import { supportApi } from '../api/supportApi';
import { getSheetImageUrl } from '../api/chambaiApi';

const TYPE_META = {
  INFO: { label: 'Thông báo chung', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  BAO_TRI: { label: 'Bảo trì hệ thống', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  HUONG_DAN: { label: 'Mẹo / Hướng dẫn', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  TINH_NANG: { label: 'Tính năng mới', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
};

const ERR_STATUS = {
  MOI: { label: 'Mới tiếp nhận', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  DANG_XU_LY: { label: 'Đang kiểm tra', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  DA_XU_LY: { label: 'Đã xử lý', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const SupportCenter = () => {
  const [activeTab, setActiveTab] = useState('announcements'); // 'announcements' | 'omr-errors'
  const [announcements, setAnnouncements] = useState([]);
  const [omrErrors, setOmrErrors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Modal tạo thông báo mới
  const [tbModal, setTbModal] = useState({
    isOpen: false,
    TieuDe: '',
    NoiDung: '',
    LoaiThongBao: 'INFO',
    DangHienThi: true,
    isSaving: false,
  });

  // Modal xử lý báo lỗi OMR
  const [replyModal, setReplyModal] = useState({
    isOpen: false,
    item: null,
    TrangThai: 'DA_XU_LY',
    PhanHoiAdmin: '',
    isSaving: false,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchAll = async () => {
    try {
      setIsLoading(true);
      setError('');
      const [tbRes, errRes] = await Promise.all([
        supportApi.getAnnouncements(),
        supportApi.getOmrErrors(),
      ]);
      setAnnouncements(tbRes || []);
      setOmrErrors(errRes || []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu Thông báo & Hỗ trợ.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleCreateAnnouncement = async (e) => {
    e.preventDefault();
    try {
      setTbModal((prev) => ({ ...prev, isSaving: true }));
      await supportApi.createAnnouncement({
        TieuDe: tbModal.TieuDe.trim(),
        NoiDung: tbModal.NoiDung.trim(),
        LoaiThongBao: tbModal.LoaiThongBao,
        DangHienThi: tbModal.DangHienThi,
      });
      showToast('Đã phát thông báo tới toàn bộ giáo viên!');
      setTbModal({
        isOpen: false,
        TieuDe: '',
        NoiDung: '',
        LoaiThongBao: 'INFO',
        DangHienThi: true,
        isSaving: false,
      });
      await fetchAll();
    } catch (err) {
      alert(err.message || 'Không thể gửi thông báo.');
      setTbModal((prev) => ({ ...prev, isSaving: false }));
    }
  };

  const handleToggleAnnouncement = async (tb) => {
    try {
      await supportApi.updateAnnouncement(tb.MaThongBao, { DangHienThi: !tb.DangHienThi });
      showToast(!tb.DangHienThi ? 'Đã bật hiển thị thông báo.' : 'Đã ẩn thông báo.');
      await fetchAll();
    } catch (err) {
      alert(err.message || 'Không thể cập nhật thông báo.');
    }
  };

  const handleDeleteAnnouncement = async (tb) => {
    if (!window.confirm(`Xóa thông báo "${tb.TieuDe}"?`)) return;
    try {
      await supportApi.deleteAnnouncement(tb.MaThongBao);
      showToast('Đã xóa thông báo.');
      await fetchAll();
    } catch (err) {
      alert(err.message || 'Không thể xóa thông báo.');
    }
  };

  const handleUpdateError = async (e) => {
    e.preventDefault();
    if (!replyModal.item) return;
    try {
      setReplyModal((prev) => ({ ...prev, isSaving: true }));
      await supportApi.updateOmrError(replyModal.item.MaBaoLoi, {
        TrangThai: replyModal.TrangThai,
        PhanHoiAdmin: replyModal.PhanHoiAdmin,
      });
      showToast('Đã cập nhật trạng thái xử lý báo lỗi OMR.');
      setReplyModal({ isOpen: false, item: null, TrangThai: 'DA_XU_LY', PhanHoiAdmin: '', isSaving: false });
      await fetchAll();
    } catch (err) {
      alert(err.message || 'Không thể cập nhật.');
      setReplyModal((prev) => ({ ...prev, isSaving: false }));
    }
  };

  const newErrorCount = omrErrors.filter((e) => e.TrangThai === 'MOI').length;

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Thông báo & Hỗ trợ người dùng"
        subtitle="Phát thông báo toàn hệ thống tới chuông giáo viên và tiếp nhận xử lý các phiếu bị lỗi nhận diện OMR"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-5 flex-1 max-w-[1600px] w-full mx-auto">
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-2.5 text-sm font-semibold">
            <Check className="w-5 h-5" />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Tabs & Actions */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('announcements')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'announcements'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Megaphone className="w-4 h-4" />
              <span>Thông báo hệ thống ({announcements.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('omr-errors')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'omr-errors'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Bug className="w-4 h-4" />
              <span>Báo lỗi chấm OMR</span>
              {newErrorCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500 text-white">
                  {newErrorCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchAll}
              disabled={isLoading}
              className="p-2 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-xl"
              title="Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            {activeTab === 'announcements' && (
              <button
                onClick={() => setTbModal((prev) => ({ ...prev, isOpen: true }))}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Gửi thông báo mới</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab 1: Thông báo hệ thống */}
        {activeTab === 'announcements' ? (
          <div className="space-y-3">
            {isLoading ? (
              <div className="py-12 text-center text-slate-400 text-sm">Đang tải thông báo...</div>
            ) : announcements.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-sm">
                Chưa có thông báo hệ thống nào. Bấm "Gửi thông báo mới" để phát thông báo lên chuông giáo viên.
              </div>
            ) : (
              announcements.map((tb) => {
                const meta = TYPE_META[tb.LoaiThongBao] || TYPE_META.INFO;
                return (
                  <div
                    key={tb.MaThongBao}
                    className={`bg-white rounded-2xl border p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      tb.DangHienThi ? 'border-slate-200' : 'border-slate-200/60 opacity-65'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm sm:text-base">{tb.TieuDe}</h4>
                        <span className="text-[11px] text-slate-400">
                          • {new Date(tb.NgayTao).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 whitespace-pre-line">{tb.NoiDung}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleAnnouncement(tb)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 hover:bg-slate-50 text-slate-700"
                      >
                        {tb.DangHienThi ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{tb.DangHienThi ? 'Ẩn' : 'Hiện'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnouncement(tb)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200"
                        title="Xóa thông báo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Tab 2: Báo lỗi chấm OMR */
          <div className="space-y-3">
            {isLoading ? (
              <div className="py-12 text-center text-slate-400 text-sm">Đang tải danh sách báo lỗi...</div>
            ) : omrErrors.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 text-sm">
                Chưa có báo lỗi nhận diện OMR nào từ giáo viên.
              </div>
            ) : (
              omrErrors.map((errItem) => {
                const st = ERR_STATUS[errItem.TrangThai] || ERR_STATUS.MOI;
                return (
                  <div
                    key={errItem.MaBaoLoi}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.cls}`}>
                          {st.label}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">
                          Phiếu #{errItem.MaPhieu}
                        </span>
                        <span className="text-xs text-slate-500">
                          bởi <strong>{errItem.GiaoVien?.HoTen}</strong> (@{errItem.GiaoVien?.TenDangNhap})
                        </span>
                        <span className="text-[11px] text-slate-400">
                          • {new Date(errItem.NgayTao).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        {errItem.MoTaLoi}
                      </p>
                      {errItem.PhanHoiAdmin && (
                        <p className="text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-100">
                          <strong>Phản hồi Admin:</strong> {errItem.PhanHoiAdmin}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {errItem.DuongDanAnh && (
                        <a
                          href={getSheetImageUrl(errItem.DuongDanAnh)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Xem ảnh phiếu</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setReplyModal({
                            isOpen: true,
                            item: errItem,
                            TrangThai: errItem.TrangThai === 'MOI' ? 'DA_XU_LY' : errItem.TrangThai,
                            PhanHoiAdmin: errItem.PhanHoiAdmin || '',
                            isSaving: false,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Xử lý / Phản hồi</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Modal gửi thông báo */}
      {tbModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Gửi Thông báo Toàn Hệ thống</h3>
              <button
                onClick={() => setTbModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAnnouncement} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Loại thông báo</label>
                <select
                  value={tbModal.LoaiThongBao}
                  onChange={(e) => setTbModal((prev) => ({ ...prev, LoaiThongBao: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  <option value="INFO">Thông báo chung</option>
                  <option value="BAO_TRI">Bảo trì hệ thống</option>
                  <option value="HUONG_DAN">Mẹo / Hướng dẫn chụp OMR</option>
                  <option value="TINH_NANG">Cập nhật tính năng mới</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tiêu đề *</label>
                <input
                  type="text"
                  required
                  value={tbModal.TieuDe}
                  onChange={(e) => setTbModal((prev) => ({ ...prev, TieuDe: e.target.value }))}
                  placeholder="VD: Cập nhật mẫu phiếu OMR 40 câu v2.1"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung *</label>
                <textarea
                  rows={4}
                  required
                  value={tbModal.NoiDung}
                  onChange={(e) => setTbModal((prev) => ({ ...prev, NoiDung: e.target.value }))}
                  placeholder="Nhập nội dung gửi lên chuông thông báo của giáo viên..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTbModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={tbModal.isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {tbModal.isSaving ? 'Đang gửi...' : 'Phát thông báo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xử lý báo lỗi OMR */}
      {replyModal.isOpen && replyModal.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Xử lý Báo lỗi Phiếu #{replyModal.item.MaPhieu}
              </h3>
              <button
                onClick={() => setReplyModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateError} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái xử lý</label>
                <select
                  value={replyModal.TrangThai}
                  onChange={(e) => setReplyModal((prev) => ({ ...prev, TrangThai: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  <option value="MOI">Mới tiếp nhận</option>
                  <option value="DANG_XU_LY">Đang kiểm tra</option>
                  <option value="DA_XU_LY">Đã xử lý xong</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú / Phản hồi</label>
                <textarea
                  rows={3}
                  value={replyModal.PhanHoiAdmin}
                  onChange={(e) => setReplyModal((prev) => ({ ...prev, PhanHoiAdmin: e.target.value }))}
                  placeholder="VD: Ảnh bị mờ góc dưới phải, đã ghi nhận để tối ưu ngưỡng nhận diện..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={replyModal.isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {replyModal.isSaving ? 'Đang lưu...' : 'Lưu cập nhật'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

