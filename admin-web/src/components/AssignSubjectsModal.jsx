import React, { useEffect, useState } from 'react';
import { BookOpen, X, Check, Shield } from 'lucide-react';
import { danhmucApi } from '../api/nganHangApi';

export const AssignSubjectsModal = ({
  isOpen,
  account,
  isLoading,
  onConfirm,
  onClose,
}) => {
  const [allSubjects, setAllSubjects] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isFetchingSubjects, setIsFetchingSubjects] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchSubjects();
      // Nạp danh sách các môn đã được phân công từ trước
      const currentIds = account?.cac_mon_duyet?.map((m) => m.MaDanhMuc) || [];
      setSelectedIds(currentIds);
    }
  }, [isOpen, account]);

  const fetchSubjects = async () => {
    try {
      setIsFetchingSubjects(true);
      const res = await danhmucApi.getMonHoc();
      setAllSubjects(res || []);
    } catch (err) {
      console.error('Lỗi nạp môn học:', err);
    } finally {
      setIsFetchingSubjects(false);
    }
  };

  if (!isOpen || !account) return null;

  const handleToggleSubject = (subjectId) => {
    setSelectedIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId]
    );
  };

  const handleSave = () => {
    onConfirm(account.MaNguoiDung, selectedIds);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-50 text-indigo-600 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Phân công Thẩm định Môn (AD-04)
              </h3>
              <p className="text-xs text-slate-500 font-medium truncate max-w-[240px]">
                Giáo viên: <strong>{account.HoTen}</strong> (@{account.TenDangNhap})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Chọn các môn học mà giáo viên này có thẩm quyền <strong>kiểm duyệt và phê duyệt câu hỏi</strong> đưa vào ngân hàng đề thi chung toàn trường:
          </p>

          {isFetchingSubjects ? (
            <div className="py-8 text-center text-slate-400 text-xs">Đang tải danh sách môn...</div>
          ) : allSubjects.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">Chưa có môn học nào trong hệ thống.</div>
          ) : (
            <div className="space-y-2">
              {allSubjects.map((sub) => {
                const isChecked = selectedIds.includes(sub.MaDanhMuc);
                return (
                  <div
                    key={sub.MaDanhMuc}
                    onClick={() => handleToggleSubject(sub.MaDanhMuc)}
                    className={`p-3 rounded-2xl border cursor-pointer flex items-center justify-between transition-all select-none ${
                      isChecked
                        ? 'bg-indigo-50/80 border-indigo-300 text-indigo-900 shadow-sm'
                        : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors ${
                          isChecked
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                      <span className="text-xs sm:text-sm font-semibold">{sub.TenDanhMuc}</span>
                    </div>

                    <span className="text-[10px] font-mono text-slate-400">ID #{sub.MaDanhMuc}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isLoading}
            className="px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-all active:scale-95 disabled:opacity-50"
          >
            {isLoading ? 'Đang lưu...' : 'Lưu phân công'}
          </button>
        </div>
      </div>
    </div>
  );
};

