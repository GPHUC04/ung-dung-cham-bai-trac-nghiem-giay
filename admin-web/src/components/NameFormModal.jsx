import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/**
 * Hộp thoại nhập tên đơn giản (dùng cho thêm / sửa danh mục, chương, bài học).
 * Lỗi từ máy chủ được hiển thị ngay trong hộp thoại để người dùng sửa lại.
 */
export const NameFormModal = ({
  isOpen,
  title,
  label,
  placeholder,
  hint,
  context,
  initialValue = '',
  submitText = 'Lưu',
  onSubmit,
  onClose,
}) => {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setValue(initialValue);
      setError('');
      setIsSaving(false);
    }
  }, [isOpen, initialValue]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Vui lòng nhập tên.');
      return;
    }
    try {
      setIsSaving(true);
      setError('');
      await onSubmit(trimmed);
    } catch (err) {
      setError(err.message || 'Không thể lưu. Vui lòng thử lại.');
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg w-full max-w-md shadow-xl border border-slate-200"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          {context && (
            <div className="text-sm text-slate-600">
              {context}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{label}</label>
            <input
              autoFocus
              type="text"
              value={value}
              maxLength={100}
              onChange={(e) => setValue(e.target.value)}
              placeholder={placeholder}
              className={`w-full px-3 py-2 text-sm border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
                error ? 'border-rose-400' : 'border-slate-300'
              }`}
            />
            {hint && !error && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
            {error && <p className="mt-1.5 text-xs text-rose-600 font-medium">{error}</p>}
          </div>
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50 rounded-b-lg">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-60"
          >
            {isSaving ? 'Đang lưu...' : submitText}
          </button>
        </div>
      </form>
    </div>
  );
};

