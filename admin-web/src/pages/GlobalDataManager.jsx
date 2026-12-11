import React, { useEffect, useState } from 'react';
import {
  School,
  ClipboardCheck,
  Search,
  RefreshCw,
  Trash2,
  Edit3,
  Image as ImageIcon,
  Check,
  AlertCircle,
  X,
} from 'lucide-react';
import { Header } from '../components/Header';
import { StatusBadge } from '../components/StatusBadge';
import { ComboSelect } from '../components/ComboSelect';
import { adminApi } from '../api/adminApi';
import { getSheetImageUrl } from '../api/chambaiApi';

export const GlobalDataManager = () => {
  const [activeTab, setActiveTab] = useState('classes'); // 'classes' | 'sheets'
  const [classes, setClasses] = useState([]);
  const [sheets, setSheets] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sheetStatus, setSheetStatus] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [teachers, setTeachers] = useState([]);
  const [editModal, setEditModal] = useState({
    isOpen: false,
    cls: null,
    TenLop: '',
    TenKhoiLop: '',
    MaNguoiDung: '',
    isSaving: false,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchData = async () => {
    try {
      setIsLoading(true);
      setError('');
      const [clsRes, shRes, accRes] = await Promise.all([
        adminApi.getAllClasses(searchQuery),
        adminApi.getAllSheets({
          ...(sheetStatus ? { trang_thai: sheetStatus } : {}),
          ...(searchQuery ? { q: searchQuery } : {}),
        }),
        adminApi.getAccounts().catch(() => []),
      ]);
      setClasses(clsRes || []);
      setSheets(shRes || []);
      setTeachers(accRes || []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu tổng.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [sheetStatus]);

  const openEditClass = (cls) => {
    setEditModal({
      isOpen: true,
      cls,
      TenLop: cls.TenLop || '',
      TenKhoiLop: cls.TenKhoiLop || '',
      MaNguoiDung: cls.MaNguoiDung ? String(cls.MaNguoiDung) : '',
      isSaving: false,
    });
  };

  const handleSaveEditClass = async (e) => {
    e.preventDefault();
    if (!editModal.cls || !editModal.TenLop.trim()) return;
    try {
      setEditModal((prev) => ({ ...prev, isSaving: true }));
      await adminApi.updateClassAdmin(editModal.cls.MaLop, {
        TenLop: editModal.TenLop.trim(),
        TenKhoiLop: editModal.TenKhoiLop.trim() || undefined,
        MaNguoiDung: editModal.MaNguoiDung ? Number(editModal.MaNguoiDung) : undefined,
      });
      showToast(`Đã cập nhật lớp ${editModal.TenLop.trim()}.`);
      setEditModal((prev) => ({ ...prev, isOpen: false, isSaving: false }));
      await fetchData();
    } catch (err) {
      alert(err.message || 'Không thể cập nhật lớp học.');
      setEditModal((prev) => ({ ...prev, isSaving: false }));
    }
  };

  const handleDeleteClass = async (cls) => {
    if (!window.confirm(`Xóa lớp "${cls.TenLop}" của ${cls.TenGiaoVien}?`)) return;
    try {
      await adminApi.deleteClassAdmin(cls.MaLop);
      showToast(`Đã xóa lớp ${cls.TenLop}.`);
      await fetchData();
    } catch (err) {
      alert(err.message || 'Không thể xóa lớp học (có thể đang gắn với dữ liệu chấm bài).');
    }
  };

  const handleDeleteSheet = async (sh) => {
    if (!window.confirm(`Xóa phiếu chấm #${sh.MaPhieu}?`)) return;
    try {
      await adminApi.deleteSheetAdmin(sh.MaPhieu);
      showToast(`Đã xóa phiếu chấm #${sh.MaPhieu}.`);
      await fetchData();
    } catch (err) {
      alert(err.message || 'Không thể xóa phiếu chấm.');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Quản lý Dữ liệu Tổng"
        subtitle="Giám sát và quản lý toàn bộ Lớp học & Bài chấm OMR trên toàn hệ thống"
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
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('classes')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'classes'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <School className="w-4 h-4" />
              <span>Tất cả Lớp học ({classes.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sheets')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'sheets'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Tất cả Bài chấm OMR ({sheets.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeTab === 'sheets' && (
              <select
                value={sheetStatus}
                onChange={(e) => setSheetStatus(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="">-- Tất cả trạng thái --</option>
                <option value="HOAN_THANH">Hoàn thành</option>
                <option value="CAN_XEM_LAI">Cần xem lại</option>
                <option value="DA_LUU">Đã chốt lưu</option>
              </select>
            )}

            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên lớp, giáo viên, đề thi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchData()}
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              onClick={fetchData}
              disabled={isLoading}
              className="p-2 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-xl"
              title="Tìm / Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Content */}
        {activeTab === 'classes' ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[760px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-3.5 px-5">Lớp học</th>
                    <th className="py-3.5 px-4">Khối</th>
                    <th className="py-3.5 px-4">Giáo viên phụ trách</th>
                    <th className="py-3.5 px-4 text-center">Học sinh</th>
                    <th className="py-3.5 px-4 text-center">Bài đã chấm</th>
                    <th className="py-3.5 px-5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">Đang tải...</td>
                    </tr>
                  ) : classes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">Chưa có lớp học nào</td>
                    </tr>
                  ) : (
                    classes.map((cls) => (
                      <tr key={cls.MaLop} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 font-bold text-slate-900">{cls.TenLop}</td>
                        <td className="py-3.5 px-4 text-slate-600">{cls.TenKhoiLop || '—'}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800">{cls.TenGiaoVien}</div>
                          {cls.TenDangNhap && (
                            <div className="text-[11px] font-mono text-slate-400">@{cls.TenDangNhap}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center font-semibold text-slate-700">{cls.SoHocSinh}</td>
                        <td className="py-3.5 px-4 text-center font-semibold text-emerald-700">{cls.SoPhieuCham}</td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditClass(cls)}
                              className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 border border-blue-200/80"
                              title="Chỉnh sửa lớp học"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClass(cls)}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200/80"
                              title="Xóa lớp học"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[880px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="py-3.5 px-5">Phiếu</th>
                    <th className="py-3.5 px-4">Đề thi &amp; Lớp</th>
                    <th className="py-3.5 px-4">Học sinh</th>
                    <th className="py-3.5 px-4">Giáo viên chấm</th>
                    <th className="py-3.5 px-4 text-center">Điểm</th>
                    <th className="py-3.5 px-4">Trạng thái</th>
                    <th className="py-3.5 px-5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">Đang tải...</td>
                    </tr>
                  ) : sheets.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">Chưa có bài chấm nào</td>
                    </tr>
                  ) : (
                    sheets.map((sh) => (
                      <tr key={sh.MaPhieu} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 font-mono text-xs font-bold text-slate-700">#{sh.MaPhieu}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{sh.TenDeThi}</div>
                          <div className="text-xs text-slate-500">Lớp: {sh.TenLop}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{sh.TenHocSinh}</td>
                        <td className="py-3.5 px-4 text-slate-700">{sh.TenGiaoVien}</td>
                        <td className="py-3.5 px-4 text-center font-bold text-blue-700">
                          {sh.DiemSo !== null && sh.DiemSo !== undefined ? sh.DiemSo.toFixed(2) : '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={sh.TrangThai} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {sh.DuongDanAnhGoc && (
                              <a
                                href={getSheetImageUrl(sh.DuongDanAnhGoc)}
                                target="_blank"
                                rel="noreferrer"
                                className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
                                title="Xem ảnh gốc"
                              >
                                <ImageIcon className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteSheet(sh)}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200/80"
                              title="Xóa phiếu chấm"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modal Chỉnh sửa Lớp học */}
      {editModal.isOpen && editModal.cls && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Chỉnh sửa Lớp #{editModal.cls.MaLop}
              </h3>
              <button
                onClick={() => setEditModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditClass} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên lớp *</label>
                <input
                  type="text"
                  required
                  value={editModal.TenLop}
                  onChange={(e) => setEditModal((prev) => ({ ...prev, TenLop: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Khối / Nhóm lớp</label>
                <ComboSelect
                  value={editModal.TenKhoiLop}
                  onChange={(val) => setEditModal((prev) => ({ ...prev, TenKhoiLop: val }))}
                  options={['Khối 6', 'Khối 7', 'Khối 8', 'Khối 9', 'Khối 10', 'Khối 11', 'Khối 12']}
                  customLabel="+ Khối / Nhóm khác (Tự nhập...)"
                  placeholder="VD: Ôn thi IELTS..."
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Giáo viên phụ trách
                </label>
                <select
                  value={editModal.MaNguoiDung}
                  onChange={(e) => setEditModal((prev) => ({ ...prev, MaNguoiDung: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  {teachers.map((gv) => (
                    <option key={gv.MaNguoiDung} value={gv.MaNguoiDung}>
                      {gv.HoTen} (@{gv.TenDangNhap})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={editModal.isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {editModal.isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

