import React, { useState } from 'react';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { danhmucApi } from '../api/nganHangApi';
import { ComboSelect } from './ComboSelect';

export const ImportPpctModal = ({
  isOpen,
  subjects = [],
  grades = [],
  defaultSubjectId = '',
  defaultGradeId = '',
  onImported,
  onClose,
}) => {
  const [subjectName, setSubjectName] = useState(() => {
    const found = subjects.find((s) => String(s.MaDanhMuc) === String(defaultSubjectId));
    return found ? found.TenDanhMuc : '';
  });
  const [gradeName, setGradeName] = useState(() => {
    const found = grades.find((g) => String(g.MaDanhMuc) === String(defaultGradeId));
    return found ? found.TenDanhMuc : '';
  });
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'text'
  const [file, setFile] = useState(null);
  const [textList, setTextList] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  if (!isOpen) return null;

  const handleDownloadTemplate = async () => {
    try {
      const blob = await danhmucApi.downloadMauPpct();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Mau_Phan_Phoi_Chuong_Trinh.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Không thể tải file mẫu PPCT.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);

    if (!subjectName.trim()) {
      setError('Vui lòng chọn hoặc nhập tên Môn học áp dụng Phân phối chương trình.');
      return;
    }
    if (inputMode === 'file' && !file) {
      setError('Vui lòng chọn tệp Phân phối chương trình (.xlsx, .docx hoặc .txt).');
      return;
    }
    if (inputMode === 'text' && !textList.trim()) {
      setError('Vui lòng nhập danh sách các chương (mỗi chương một dòng).');
      return;
    }

    try {
      setIsSubmitting(true);
      const matched = subjects.find(
        (s) => s.TenDanhMuc.trim().toLowerCase() === subjectName.trim().toLowerCase()
      );
      const matchedGrade = grades.find(
        (g) => g.TenDanhMuc.trim().toLowerCase() === gradeName.trim().toLowerCase()
      );
      const res = await danhmucApi.importPpct({
        ma_danh_muc: matched ? matched.MaDanhMuc : null,
        ten_mon_hoc: subjectName.trim(),
        ma_khoi_lop: matchedGrade ? matchedGrade.MaDanhMuc : null,
        ten_khoi_lop: gradeName.trim() || null,
        file: inputMode === 'file' ? file : null,
        danh_sach_text: inputMode === 'text' ? textList : null,
      });
      setResult(res);
      if (onImported) onImported(res);
    } catch (err) {
      setError(err.message || 'Import Phân phối chương trình thất bại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Import Phân phối chương trình (PPCT)</h3>
              <p className="text-xs text-slate-500">
                Nhập danh sách Chương học riêng theo Sở/Trường từ file Excel, Word hoặc dán văn bản
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Khối lớp (tùy chọn)
              </label>
              <ComboSelect
                value={gradeName}
                onChange={setGradeName}
                options={grades.map((g) => g.TenDanhMuc)}
                placeholder="VD: Khối 10, Khối 11..."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Môn học <span className="text-rose-500">*</span>
              </label>
              <ComboSelect
                value={subjectName}
                onChange={setSubjectName}
                options={subjects.map((s) => s.TenDanhMuc)}
                placeholder="Chọn hoặc gõ tên môn (VD: Toán, Hóa học...)"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200/70">
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                inputMode === 'file' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Tải tệp Excel / Word
            </button>
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                inputMode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Dán nhanh danh sách
            </button>
          </div>

          {inputMode === 'file' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">
                  Hỗ trợ <strong>.xlsx</strong>, <strong>.docx</strong> (tự nhận dòng bắt đầu bằng Chương / Chủ đề / Bài)
                </span>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  <Download className="w-3.5 h-3.5" /> Tải file mẫu Excel
                </button>
              </div>
              <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 hover:border-indigo-400 cursor-pointer transition-colors">
                <FileSpreadsheet className="w-8 h-8 text-indigo-600 mb-2" />
                <span className="text-sm font-semibold text-slate-800">
                  {file ? file.name : 'Chọn tệp Phân phối chương trình...'}
                </span>
                <span className="text-xs text-slate-400 mt-0.5">.xlsx, .docx hoặc .txt</span>
                <input
                  type="file"
                  accept=".xlsx,.xlsm,.docx,.txt"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Danh sách Chương / Chủ đề (mỗi chương 1 dòng)
              </label>
              <textarea
                rows={6}
                value={textList}
                onChange={(e) => setTextList(e.target.value)}
                placeholder={'Chương 1: Cấu tạo nguyên tử\nChương 2: Bảng tuần hoàn các nguyên tố hóa học\nChương 3: Liên kết hóa học\nChương 4: Phản ứng oxi hóa - khử'}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{result.message}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl border border-slate-200"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              {isSubmitting ? 'Đang import...' : 'Import Chương học'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ImportPpctModal;

