import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  Plus,
  Star,
  Eye,
  EyeOff,
  Edit3,
  Trash2,
  Printer,
  RefreshCw,
  Check,
  AlertCircle,
  X,
} from 'lucide-react';
import { Header } from '../components/Header';
import { OmrSheetModal } from '../components/OmrSheetModal';
import { omrTemplateApi } from '../api/omrTemplateApi';

export const OmrTemplates = () => {
  const [templates, setTemplates] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Modal tạo/sửa mẫu phiếu
  const [formModal, setFormModal] = useState({
    isOpen: false,
    editingId: null,
    TenMau: '',
    MoTa: '',
    SoCau: 40,
    CoSBD: true,
    SoCotDapAn: 2,
    PhienBan: 'v1.0',
    DangBat: true,
    KhuyenDung: false,
    coordsText: '{\n  "sbd": {"x": 690, "y": 68},\n  "ma_de": {"x": 820, "y": 68},\n  "dap_an": {"x": 50, "y": 420, "cols": 2}\n}',
    formError: '',
    isSaving: false,
  });

  // Preview OMR
  const [previewExam, setPreviewExam] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchTemplates = async () => {
    try {
      setIsLoading(true);
      setError('');
      const data = await omrTemplateApi.getTemplates(false);
      setTemplates(data || []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách mẫu phiếu OMR.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const openCreateModal = () => {
    setFormModal({
      isOpen: true,
      editingId: null,
      TenMau: '',
      MoTa: '',
      SoCau: 40,
      CoSBD: true,
      SoCotDapAn: 2,
      PhienBan: 'v1.0',
      DangBat: true,
      KhuyenDung: false,
      coordsText:
        '{\n  "sbd": {"x": 690, "y": 68},\n  "ma_de": {"x": 820, "y": 68},\n  "dap_an": {"x": 50, "y": 420, "cols": 2}\n}',
      formError: '',
      isSaving: false,
    });
  };

  const openEditModal = (tpl) => {
    setFormModal({
      isOpen: true,
      editingId: tpl.MaMauPhieu,
      TenMau: tpl.TenMau || '',
      MoTa: tpl.MoTa || '',
      SoCau: tpl.SoCau || 40,
      CoSBD: Boolean(tpl.CoSBD),
      SoCotDapAn: tpl.SoCotDapAn || 2,
      PhienBan: tpl.PhienBan || 'v1.0',
      DangBat: Boolean(tpl.DangBat),
      KhuyenDung: Boolean(tpl.KhuyenDung),
      coordsText: JSON.stringify(tpl.CauHinhToaDo_JSON || {}, null, 2),
      formError: '',
      isSaving: false,
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    let parsedCoords = null;
    if (formModal.coordsText.trim()) {
      try {
        parsedCoords = JSON.parse(formModal.coordsText);
      } catch {
        setFormModal((prev) => ({
          ...prev,
          formError: 'Cấu hình tọa độ JSON không hợp lệ. Vui lòng kiểm tra lại dấu ngoặc.',
        }));
        return;
      }
    }

    try {
      setFormModal((prev) => ({ ...prev, isSaving: true, formError: '' }));
      const payload = {
        TenMau: formModal.TenMau.trim(),
        MoTa: formModal.MoTa.trim() || null,
        SoCau: Number(formModal.SoCau),
        CoSBD: Boolean(formModal.CoSBD),
        SoCotDapAn: Number(formModal.SoCotDapAn),
        PhienBan: formModal.PhienBan.trim() || 'v1.0',
        CauHinhToaDo_JSON: parsedCoords,
        DangBat: Boolean(formModal.DangBat),
        KhuyenDung: Boolean(formModal.KhuyenDung),
      };

      if (formModal.editingId) {
        await omrTemplateApi.updateTemplate(formModal.editingId, payload);
        showToast('Đã cập nhật mẫu phiếu OMR.');
      } else {
        await omrTemplateApi.createTemplate(payload);
        showToast('Đã thêm mẫu phiếu OMR mới.');
      }
      setFormModal((prev) => ({ ...prev, isOpen: false, isSaving: false }));
      await fetchTemplates();
    } catch (err) {
      setFormModal((prev) => ({
        ...prev,
        formError: err.message || 'Không thể lưu mẫu phiếu OMR.',
        isSaving: false,
      }));
    }
  };

  const handleToggle = async (tpl, field) => {
    try {
      await omrTemplateApi.updateTemplate(tpl.MaMauPhieu, {
        [field]: !tpl[field],
      });
      showToast(
        field === 'DangBat'
          ? !tpl.DangBat
            ? `Đã bật mẫu "${tpl.TenMau}".`
            : `Đã ẩn mẫu "${tpl.TenMau}".`
          : !tpl.KhuyenDung
            ? `Đã gắn nhãn Khuyên dùng cho "${tpl.TenMau}".`
            : `Đã bỏ nhãn Khuyên dùng.`
      );
      await fetchTemplates();
    } catch (err) {
      alert(err.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleDelete = async (tpl) => {
    if (!window.confirm(`Xác nhận xóa mẫu phiếu "${tpl.TenMau}"?`)) return;
    try {
      await omrTemplateApi.deleteTemplate(tpl.MaMauPhieu);
      showToast(`Đã xóa mẫu "${tpl.TenMau}".`);
      await fetchTemplates();
    } catch (err) {
      alert(err.message || 'Không thể xóa mẫu phiếu.');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Quản lý Mẫu phiếu OMR chuẩn"
        subtitle="Cấu hình tọa độ nhận diện (SBD, Mã đề, Đáp án), bật/tắt phiên bản và gắn nhãn khuyên dùng cho toàn hệ thống"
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

        {/* Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-600">
            Tổng cộng <strong>{templates.length}</strong> mẫu phiếu • Đang bật:{' '}
            <strong className="text-emerald-700">
              {templates.filter((t) => t.DangBat).length}
            </strong>{' '}
            mẫu cho giáo viên sử dụng
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={fetchTemplates}
              disabled={isLoading}
              className="p-2 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
              title="Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm mẫu phiếu OMR</span>
            </button>
          </div>
        </div>

        {/* Grid mẫu phiếu */}
        {isLoading ? (
          <div className="py-16 text-center text-slate-400 text-sm">Đang tải danh sách mẫu phiếu...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {templates.map((tpl) => (
              <div
                key={tpl.MaMauPhieu}
                className={`bg-white rounded-2xl border shadow-sm p-5 flex flex-col justify-between transition-all ${
                  tpl.DangBat ? 'border-slate-200/90' : 'border-slate-200/60 opacity-70 bg-slate-50/50'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
                        <FileCheck2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-slate-900 text-base">{tpl.TenMau}</h3>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            {tpl.PhienBan}
                          </span>
                          {tpl.KhuyenDung && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              Khuyên dùng
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{tpl.MoTa || 'Không có mô tả'}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        tpl.DangBat
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {tpl.DangBat ? 'Đang bật' : 'Đã ẩn'}
                    </span>
                  </div>

                  {/* Thông số kỹ thuật */}
                  <div className="grid grid-cols-3 gap-2.5 mt-4 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Số câu hỏi</span>
                      <strong className="text-slate-800">{tpl.SoCau} câu</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Định danh</span>
                      <strong className="text-slate-800">{tpl.CoSBD ? 'Tô SBD (6 số)' : 'Ghi Họ Tên'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Bố cục đáp án</span>
                      <strong className="text-slate-800">{tpl.SoCotDapAn} cột</strong>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggle(tpl, 'DangBat')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        tpl.DangBat
                          ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      {tpl.DangBat ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{tpl.DangBat ? 'Ẩn mẫu' : 'Bật mẫu'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggle(tpl, 'KhuyenDung')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        tpl.KhuyenDung
                          ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>{tpl.KhuyenDung ? 'Bỏ khuyên dùng' : 'Gắn khuyên dùng'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewExam({
                          TenDeThi: tpl.TenMau,
                          TenMonHoc: `Mẫu chuẩn ${tpl.PhienBan}`,
                          SoCau: Math.min(tpl.SoCau, 50),
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Xem / In PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(tpl)}
                      className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
                      title="Chỉnh sửa cấu hình"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(tpl)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200"
                      title="Xóa mẫu"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa mẫu phiếu */}
      {formModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-slate-900 text-base">
                {formModal.editingId ? 'Cập nhật Mẫu phiếu OMR' : 'Thêm Mẫu phiếu OMR mới'}
              </h3>
              <button
                onClick={() => setFormModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5 overflow-y-auto flex-1">
              {formModal.formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {formModal.formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên mẫu phiếu *</label>
                <input
                  type="text"
                  required
                  value={formModal.TenMau}
                  onChange={(e) => setFormModal((prev) => ({ ...prev, TenMau: e.target.value }))}
                  placeholder="VD: Phiếu 40 câu chuẩn (Tô SBD)"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả</label>
                <input
                  type="text"
                  value={formModal.MoTa}
                  onChange={(e) => setFormModal((prev) => ({ ...prev, MoTa: e.target.value }))}
                  placeholder="Mô tả ngắn gọn mục đích sử dụng..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số câu</label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    required
                    value={formModal.SoCau}
                    onChange={(e) => setFormModal((prev) => ({ ...prev, SoCau: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số cột</label>
                  <select
                    value={formModal.SoCotDapAn}
                    onChange={(e) => setFormModal((prev) => ({ ...prev, SoCotDapAn: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value={1}>1 cột</option>
                    <option value={2}>2 cột</option>
                    <option value={4}>4 cột</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phiên bản</label>
                  <input
                    type="text"
                    value={formModal.PhienBan}
                    onChange={(e) => setFormModal((prev) => ({ ...prev, PhienBan: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formModal.CoSBD}
                    onChange={(e) => setFormModal((prev) => ({ ...prev, CoSBD: e.target.checked }))}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Có khung tô SBD</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formModal.DangBat}
                    onChange={(e) => setFormModal((prev) => ({ ...prev, DangBat: e.target.checked }))}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Bật cho giáo viên dùng</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formModal.KhuyenDung}
                    onChange={(e) =>
                      setFormModal((prev) => ({ ...prev, KhuyenDung: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-amber-600"
                  />
                  <span>Gắn nhãn Khuyên dùng</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cấu hình tọa độ vùng nhận diện (JSON)
                </label>
                <textarea
                  rows={4}
                  value={formModal.coordsText}
                  onChange={(e) => setFormModal((prev) => ({ ...prev, coordsText: e.target.value }))}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl bg-slate-50"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={formModal.isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-60"
                >
                  {formModal.isSaving ? 'Đang lưu...' : 'Lưu mẫu phiếu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview / Print PDF Modal */}
      {previewExam && (
        <OmrSheetModal
          isOpen={Boolean(previewExam)}
          exam={previewExam}
          onClose={() => setPreviewExam(null)}
        />
      )}
    </div>
  );
};

