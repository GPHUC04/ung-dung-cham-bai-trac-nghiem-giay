import React, { useEffect, useState } from 'react';
import {
  X,
  Upload,
  FileText,
  Download,
  Check,
  AlertTriangle,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { danhmucApi, nganHangApi } from '../api/nganHangApi';
import { dethiApi } from '../api/dethiApi';
import { ComboSelect } from './ComboSelect';
import { RichText } from './RichText';

const DETECT_SOURCE_LABELS = {
  color: 'Tô màu chữ',
  highlight: 'Highlight',
  underline: 'Gạch chân',
  bold: 'In đậm',
  asterisk: 'Dấu *',
  answer_line: 'Dòng Đáp án',
  excel: 'Cột đáp án Excel',
};

export const QuestionImportModal = ({
  isOpen,
  subjects = [],
  grades = [],
  defaultSubjectId = '',
  defaultGradeId = '',
  defaultTopicId = '',
  onSuccess,
  onClose,
}) => {
  const [subjectId, setSubjectId] = useState('');
  const [subjectText, setSubjectText] = useState('');
  const [gradeText, setGradeText] = useState('');
  const [topics, setTopics] = useState([]);
  const [topicId, setTopicId] = useState('');

  const [parsedQuestions, setParsedQuestions] = useState([]);
  const [parseStats, setParseStats] = useState(null);
  const [fileName, setFileName] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const initSub =
      defaultSubjectId || (subjects[0]?.MaDanhMuc ? String(subjects[0].MaDanhMuc) : '');
    const matchedSub = subjects.find((s) => String(s.MaDanhMuc) === String(initSub));
    setSubjectId(initSub);
    setSubjectText(matchedSub?.TenDanhMuc || '');
    const matchedGrade = grades.find((g) => String(g.MaDanhMuc) === String(defaultGradeId));
    setGradeText(matchedGrade?.TenDanhMuc || '');
    setTopicId(defaultTopicId || '');
    setParsedQuestions([]);
    setParseStats(null);
    setFileName('');
    setErrorMsg('');
  }, [isOpen, defaultSubjectId, defaultTopicId, subjects]);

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

  if (!isOpen) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setErrorMsg('');
    setFileName(file.name);

    // Nếu người dùng chọn file PDF -> nhắc mẹo chuyển qua Word .docx
    if (file.name.toLowerCase().endsWith('.pdf')) {
      setParsedQuestions([]);
      setParseStats(null);
      setErrorMsg(
        'Hệ thống chưa hỗ trợ đọc trực tiếp file PDF. Mẹo: bạn hãy mở file PDF bằng Microsoft Word (File → Open), lưu thành .docx rồi tải lên lại để hệ thống tự nhận diện đáp án tô đỏ / highlight / gạch chân / in đậm.'
      );
      return;
    }

    try {
      setIsParsing(true);
      const res = await dethiApi.parseExamFile(file);
      setParsedQuestions(res.questions || []);
      setParseStats({
        count: res.count || 0,
        autoDetected: res.auto_detected || 0,
        needsReview: res.needs_review || 0,
      });
    } catch (err) {
      setParsedQuestions([]);
      setParseStats(null);
      setErrorMsg(err.message || 'Không thể đọc tệp đã chọn.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleChangeAnswer = (qIdx, ansIdx) => {
    setParsedQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIdx ? { ...q, DapAnDungIndex: ansIdx } : q
      )
    );
  };

  const handleChangeLevel = (qIdx, level) => {
    setParsedQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIdx ? { ...q, MucDoNhanThuc: level } : q
      )
    );
  };

  const handleRemoveQuestion = (qIdx) => {
    setParsedQuestions((prev) => prev.filter((_, idx) => idx !== qIdx));
  };

  const handleSaveBatch = async () => {
    if (!subjectId && !subjectText?.trim()) {
      setErrorMsg('Vui lòng chọn hoặc nhập Môn học trước khi lưu.');
      return;
    }
    if (parsedQuestions.length === 0) {
      setErrorMsg('Chưa có câu hỏi nào để lưu.');
      return;
    }
    const missingAnsIdx = parsedQuestions.findIndex(
      (q) => q.DapAnDungIndex === undefined || q.DapAnDungIndex < 0
    );
    if (missingAnsIdx !== -1) {
      setErrorMsg(`Câu số ${missingAnsIdx + 1} chưa được chọn đáp án đúng. Vui lòng chọn trước khi lưu.`);
      return;
    }

    try {
      setIsSaving(true);
      setErrorMsg('');
      const matchedSub = subjects.find(
        (s) => s.TenDanhMuc?.trim().toLowerCase() === subjectText.trim().toLowerCase()
      );
      const matchedGrade = grades.find(
        (g) => g.TenDanhMuc?.trim().toLowerCase() === gradeText.trim().toLowerCase()
      );
      const res = await nganHangApi.importBatchQuestions({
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
        questions: parsedQuestions.map((q) => ({
          NoiDung: q.NoiDung,
          lua_chon: q.lua_chon,
          DapAnDungIndex: q.DapAnDungIndex,
          MucDoNhanThuc: q.MucDoNhanThuc || 'NHAN_BIET',
        })),
      });
      onSuccess && onSuccess(res.inserted_count || parsedQuestions.length);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể lưu danh sách câu hỏi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Import câu hỏi từ File Word / Excel (GV-13)
              </h3>
              <p className="text-xs text-slate-500">
                Tự động nhận diện đáp án tô đỏ, highlight, gạch chân hoặc in đậm trong file Word (.docx)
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
          {/* Chọn hoặc gõ Khối lớp, Môn học & Chủ đề tùy chọn */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                Chủ đề / Chuyên đề (tùy chọn)
              </label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Mặc định (Tổng hợp — không cần phân loại)</option>
                {topics.map((top) => (
                  <option key={top.MaChuDe} value={top.MaChuDe}>
                    {top.TenChuDe}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tải file mẫu & Upload */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Chọn tệp đề thi / câu hỏi (.docx, .xlsx, .txt)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => dethiApi.downloadTemplateExamWord()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Word mẫu (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => dethiApi.downloadTemplateExamExcel()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel mẫu (.xlsx)
                </button>
              </div>
            </div>

            <label className="flex flex-col items-center justify-center gap-1.5 p-5 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl bg-white cursor-pointer transition-colors">
              <FileText className="w-7 h-7 text-blue-500" />
              <span className="text-xs sm:text-sm font-medium text-slate-700">
                {isParsing
                  ? 'Đang phân tích nội dung tệp...'
                  : fileName
                    ? `Đã chọn: ${fileName} (nhấp để đổi tệp khác)`
                    : 'Nhấp để chọn tệp .docx, .xlsx hoặc .txt'}
              </span>
              <span className="text-[11px] text-slate-400">
                Nếu bạn có file PDF, hãy mở bằng Word để lưu sang .docx trước khi tải lên
              </span>
              <input
                type="file"
                accept=".docx,.xlsx,.txt,.pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Thống kê bóc tách */}
          {parseStats && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>
                  Đã bóc tách {parsedQuestions.length} câu hỏi ({parseStats.autoDetected} câu tự nhận diện đáp án)
                </span>
              </div>
              {parseStats.needsReview > 0 && (
                <span className="text-amber-700 font-semibold">
                  {parseStats.needsReview} câu cần bạn chọn đáp án đúng
                </span>
              )}
            </div>
          )}

          {/* Danh sách câu hỏi xem trước */}
          {parsedQuestions.length > 0 && (
            <div className="space-y-3">
              {parsedQuestions.map((q, qIdx) => {
                const needsAns = q.DapAnDungIndex === undefined || q.DapAnDungIndex < 0;
                const sourceLabel = DETECT_SOURCE_LABELS[q.detect_source];
                return (
                  <div
                    key={qIdx}
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      needsAns
                        ? 'bg-amber-50/40 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                          Câu {qIdx + 1}
                        </span>
                        {needsAns ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                            Cần xác nhận đáp án!
                          </span>
                        ) : sourceLabel ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                            Nhận diện từ: {sourceLabel}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={q.MucDoNhanThuc || 'NHAN_BIET'}
                          onChange={(e) => handleChangeLevel(qIdx, e.target.value)}
                          className="text-xs px-2 py-1 rounded-lg border border-slate-200 bg-slate-50"
                        >
                          <option value="NHAN_BIET">Nhận biết</option>
                          <option value="THONG_HIEU">Thông hiểu</option>
                          <option value="VAN_DUNG">Vận dụng</option>
                          <option value="VAN_DUNG_CAO">Vận dụng cao</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(qIdx)}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                          title="Bỏ câu này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm font-medium text-slate-900"><RichText text={q.NoiDung} /></p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.lua_chon.map((opt, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx);
                        const isSelected = q.DapAnDungIndex === optIdx;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handleChangeAnswer(qIdx, optIdx)}
                            className={`text-left p-2 rounded-xl border text-xs flex items-center gap-2 transition-colors ${
                              isSelected
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-md flex items-center justify-center font-bold shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {letter}
                            </span>
                            <span className="flex-1 line-clamp-2"><RichText text={opt} /></span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 p-4 bg-slate-50 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSaveBatch}
            disabled={isSaving || parsedQuestions.length === 0}
            className="px-5 py-2 text-xs sm:text-sm font-semibold rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm inline-flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>
              {isSaving
                ? 'Đang lưu...'
                : `Lưu ${parsedQuestions.length} câu vào Ngân hàng`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

