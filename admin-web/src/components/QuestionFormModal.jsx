import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Check,
  Save,
  AlertTriangle,
  BookOpen,
  Tag,
} from 'lucide-react';
import { danhmucApi } from '../api/nganHangApi';
import { ComboSelect } from './ComboSelect';

const DEFAULT_OPTIONS = [
  { NoiDungLuaChon: '', LaDapAnDung: true, ThuTuHienThi: 1 },
  { NoiDungLuaChon: '', LaDapAnDung: false, ThuTuHienThi: 2 },
  { NoiDungLuaChon: '', LaDapAnDung: false, ThuTuHienThi: 3 },
  { NoiDungLuaChon: '', LaDapAnDung: false, ThuTuHienThi: 4 },
];

export const QuestionFormModal = ({
  isOpen,
  question, // null = Thêm mới, object = Chỉnh sửa
  subjects = [],
  grades = [],
  defaultSubjectId = '',
  defaultGradeId = '',
  defaultTopicId = '',
  isLoading = false,
  onSubmit,
  onClose,
}) => {
  const isEditing = Boolean(question);

  const [subjectId, setSubjectId] = useState('');
  const [subjectText, setSubjectText] = useState('');
  const [gradeText, setGradeText] = useState('');
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState('');
  const [level, setLevel] = useState('NHAN_BIET');
  const [content, setContent] = useState('');
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [tagsInput, setTagsInput] = useState('');
  const [formError, setFormError] = useState('');

  // Load topics when subjectId changes
  useEffect(() => {
    const loadTopics = async () => {
      if (!subjectId) {
        setTopics([]);
        return;
      }
      try {
        const res = await danhmucApi.getChuDe({ ma_mon_hoc: subjectId });
        setTopics(res || []);
      } catch (err) {
        console.error('Lỗi nạp chủ đề:', err);
        setTopics([]);
      }
    };
    loadTopics();
  }, [subjectId]);

  // Initialize form state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setFormError('');

    if (question) {
      const qSubId = question.ma_mon_hoc ? String(question.ma_mon_hoc) : '';
      const matchedSub = subjects.find((s) => String(s.MaDanhMuc) === qSubId);
      setSubjectId(qSubId);
      setSubjectText(matchedSub?.TenDanhMuc || '');
      const matchedGrade = grades.find((g) => String(g.MaDanhMuc) === String(question.MaKhoiLop));
      setGradeText(question.ten_khoi_lop || matchedGrade?.TenDanhMuc || '');
      setTopicId(question.MaChuDe ? String(question.MaChuDe) : '');
      setLevel(question.MucDoNhanThuc || 'NHAN_BIET');
      setContent(question.NoiDung || '');

      if (question.lua_chon && question.lua_chon.length >= 2) {
        setOptions(
          question.lua_chon.map((opt, idx) => ({
            NoiDungLuaChon: opt.NoiDungLuaChon,
            LaDapAnDung: Boolean(opt.LaDapAnDung),
            ThuTuHienThi: opt.ThuTuHienThi || idx + 1,
          }))
        );
      } else {
        setOptions(DEFAULT_OPTIONS.map((o) => ({ ...o })));
      }
      setTagsInput(
        Array.isArray(question.tu_khoa) ? question.tu_khoa.join(', ') : ''
      );
    } else {
      const initSub = defaultSubjectId || (subjects[0]?.MaDanhMuc ? String(subjects[0].MaDanhMuc) : '');
      const matchedSub = subjects.find((s) => String(s.MaDanhMuc) === String(initSub));
      setSubjectId(initSub);
      setSubjectText(matchedSub?.TenDanhMuc || '');
      const matchedGrade = grades.find((g) => String(g.MaDanhMuc) === String(defaultGradeId));
      setGradeText(matchedGrade?.TenDanhMuc || '');
      setTopicId(defaultTopicId || '');
      setLevel('NHAN_BIET');
      setContent('');
      setOptions(DEFAULT_OPTIONS.map((o) => ({ ...o })));
      setTagsInput('');
    }
  }, [isOpen, question, defaultSubjectId, defaultTopicId, subjects]);

  if (!isOpen) return null;

  const handleSelectCorrect = (index) => {
    setOptions((prev) =>
      prev.map((opt, idx) => ({
        ...opt,
        LaDapAnDung: idx === index,
      }))
    );
  };

  const handleOptionTextChange = (index, value) => {
    setOptions((prev) =>
      prev.map((opt, idx) =>
        idx === index ? { ...opt, NoiDungLuaChon: value } : opt
      )
    );
  };

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [
      ...prev,
      {
        NoiDungLuaChon: '',
        LaDapAnDung: false,
        ThuTuHienThi: prev.length + 1,
      },
    ]);
  };

  const handleRemoveOption = (index) => {
    if (options.length <= 2) return;
    setOptions((prev) => {
      const next = prev
        .filter((_, idx) => idx !== index)
        .map((opt, idx) => ({ ...opt, ThuTuHienThi: idx + 1 }));
      if (!next.some((o) => o.LaDapAnDung)) {
        next[0].LaDapAnDung = true;
      }
      return next;
    });
  };

  const validateAndBuildPayload = (guiDuyetNgay = false) => {
    if (!subjectId && !subjectText?.trim()) {
      setFormError('Vui lòng chọn hoặc nhập Môn học.');
      return null;
    }
    if (content.trim().length < 5) {
      setFormError('Nội dung câu hỏi phải có ít nhất 5 ký tự.');
      return null;
    }
    const cleanedOptions = options.map((o, idx) => ({
      NoiDungLuaChon: o.NoiDungLuaChon.trim(),
      LaDapAnDung: Boolean(o.LaDapAnDung),
      ThuTuHienThi: idx + 1,
    }));
    if (cleanedOptions.some((o) => !o.NoiDungLuaChon)) {
      setFormError('Vui lòng nhập đầy đủ nội dung cho tất cả phương án.');
      return null;
    }
    if (!cleanedOptions.some((o) => o.LaDapAnDung)) {
      setFormError('Vui lòng chọn ít nhất 1 đáp án đúng.');
      return null;
    }

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const matchedSub = subjects.find(
      (s) => s.TenDanhMuc?.trim().toLowerCase() === subjectText.trim().toLowerCase()
    );
    const matchedGrade = grades.find(
      (g) => g.TenDanhMuc?.trim().toLowerCase() === gradeText.trim().toLowerCase()
    );
    const payload = {
      NoiDung: content.trim(),
      ...(topicId
        ? { MaChuDe: Number(topicId) }
        : matchedSub
          ? { MaDanhMuc: Number(matchedSub.MaDanhMuc) }
          : { TenMonHoc: subjectText.trim() }),
      ...(gradeText.trim()
        ? matchedGrade
          ? { MaKhoiLop: Number(matchedGrade.MaDanhMuc) }
          : { TenKhoiLop: gradeText.trim() }
        : {}),
      MucDoNhanThuc: level,
      lua_chon: cleanedOptions,
      tu_khoa: parsedTags,
    };

    setFormError('');
    return payload;
  };

  const handleSave = () => {
    const payload = validateAndBuildPayload();
    if (!payload) return;
    onSubmit(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isEditing
                  ? `Chỉnh sửa câu hỏi #${question.MaCauHoiNH}`
                  : 'Thêm câu hỏi mới (GV-13)'}
              </h3>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? 'Cập nhật nội dung, phương án trả lời hoặc phân loại câu hỏi'
                  : 'Soạn câu hỏi trắc nghiệm và lưu vào Ngân hàng câu hỏi'}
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
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Cảnh báo nếu câu hỏi đã sử dụng trong đề thi */}
          {isEditing && question.SoLanSuDung > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Câu hỏi này đã được sử dụng trong <strong>{question.SoLanSuDung}</strong> đề thi. Hệ thống sẽ tự động lưu lại lịch sử phiên bản cũ trước khi cập nhật để bảo toàn dữ liệu chấm bài.
              </span>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {formError}
            </div>
          )}

          {/* Hàng 1: Khối lớp, Môn học, Chủ đề, Mức độ nhận thức */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Khối lớp (tùy chọn)
              </label>
              <ComboSelect
                value={gradeText}
                onChange={setGradeText}
                options={grades.map((g) => g.TenDanhMuc)}
                customLabel="+ Khối khác (Tự nhập...)"
                placeholder="VD: Khối 10..."
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Môn học <span className="text-rose-500">*</span>
              </label>
              <ComboSelect
                value={subjectText}
                onChange={(val) => {
                  setSubjectText(val);
                  const m = subjects.find((s) => s.TenDanhMuc?.trim().toLowerCase() === val.trim().toLowerCase());
                  setSubjectId(m ? String(m.MaDanhMuc) : '');
                  setTopicId('');
                }}
                options={[
                  ...subjects.map((s) => s.TenDanhMuc),
                  'Toán', 'Vật lí', 'Hóa học', 'Sinh học', 'Ngữ văn', 'Tiếng Anh', 'Lịch sử', 'Địa lí', 'Tin học',
                ]}
                customLabel="+ Môn khác (Tự nhập...)"
                placeholder="VD: Tiếng Anh IELTS, Python..."
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chủ đề (tùy chọn)
              </label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Mặc định (Tổng hợp)</option>
                {topics.map((top) => (
                  <option key={top.MaChuDe} value={top.MaChuDe}>
                    {top.TenChuDe}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mức độ nhận thức <span className="text-rose-500">*</span>
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="NHAN_BIET">Nhận biết</option>
                <option value="THONG_HIEU">Thông hiểu</option>
                <option value="VAN_DUNG">Vận dụng</option>
                <option value="VAN_DUNG_CAO">Vận dụng cao</option>
              </select>
            </div>
          </div>

          {/* Nội dung câu hỏi */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nội dung câu hỏi <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập nội dung câu hỏi trắc nghiệm..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
            />
          </div>

          {/* Phương án lựa chọn */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-700">
                Các phương án lựa chọn (nhấp chữ cái để chọn đáp án đúng){' '}
                <span className="text-rose-500">*</span>
              </label>
              {options.length < 6 && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm phương án
                </button>
              )}
            </div>

            <div className="space-y-2">
              {options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                      opt.LaDapAnDung
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCorrect(idx)}
                      title="Chọn làm đáp án đúng"
                      className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
                        opt.LaDapAnDung
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white border border-slate-300 text-slate-600 hover:border-emerald-400'
                      }`}
                    >
                      {letter}
                    </button>

                    <input
                      type="text"
                      value={opt.NoiDungLuaChon}
                      onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                      placeholder={`Nhập nội dung phương án ${letter}...`}
                      className="flex-1 bg-transparent text-sm text-slate-800 focus:outline-none px-1"
                    />

                    {opt.LaDapAnDung && (
                      <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 rounded-md shrink-0">
                        <Check className="w-3 h-3" /> Đúng
                      </span>
                    )}

                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        title="Xóa phương án này"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Từ khóa (Tags) */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              Từ khóa / Nhãn (cách nhau bởi dấu phẩy)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="VD: hàm số, cực trị, chương 1"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 p-4 bg-slate-50 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors disabled:opacity-50"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isLoading}
            className="px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 shadow-sm inline-flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>
              {isLoading
                ? 'Đang lưu...'
                : isEditing
                  ? 'Lưu thay đổi'
                  : 'Lưu câu hỏi'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

