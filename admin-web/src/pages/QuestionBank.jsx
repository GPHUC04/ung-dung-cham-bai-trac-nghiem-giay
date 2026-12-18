import React, { useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  AlertCircle,
  Check,
  Plus,
  Upload,
  BookOpen,
} from 'lucide-react';
import { Header } from '../components/Header';
import { QuestionCard } from '../components/QuestionCard';
import { QuestionFormModal } from '../components/QuestionFormModal';
import { QuestionImportModal } from '../components/QuestionImportModal';
import { ImportPpctModal } from '../components/ImportPpctModal';
import { nganHangApi, danhmucApi } from '../api/nganHangApi';
import { useAuth } from '../context/AuthContext';

export const QuestionBank = () => {
  const { user } = useAuth();
  const [questions, setQuestions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [grades, setGrades] = useState([]);
  const [topics, setTopics] = useState([]);

  // Bộ lọc cá nhân
  const [selectedGrade, setSelectedGrade] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Modal Thêm / Sửa (GV-13)
  const [formModal, setFormModal] = useState({
    isOpen: false,
    question: null,
    isLoading: false,
  });

  // Modal Import File Word/Excel/TXT (GV-13)
  const [isImportOpen, setIsImportOpen] = useState(false);
  // Modal Import Phân phối chương trình (PPCT)
  const [isPpctOpen, setIsPpctOpen] = useState(false);

  useEffect(() => {
    fetchInitialCategories();
  }, []);

  useEffect(() => {
    fetchQuestions();
  }, [selectedGrade, selectedSubject, selectedTopic, selectedLevel]);

  const fetchInitialCategories = async () => {
    try {
      const [dmRes, klRes] = await Promise.all([
        danhmucApi.getMonHoc(),
        danhmucApi.getKhoiLop(),
      ]);
      setSubjects(dmRes || []);
      setGrades(klRes || []);
    } catch (err) {
      console.error('Lỗi nạp danh mục môn học:', err);
    }
  };

  const handleSelectSubject = async (subjectId, gradeIdOverride = selectedGrade) => {
    setSelectedSubject(subjectId);
    setSelectedTopic('');
    if (!subjectId) {
      setTopics([]);
      return;
    }
    try {
      const chuDeRes = await danhmucApi.getChuDe({
        ma_mon_hoc: subjectId,
        ...(gradeIdOverride ? { ma_khoi_lop: gradeIdOverride } : {}),
      });
      setTopics(chuDeRes || []);
    } catch (err) {
      console.error('Lỗi nạp chủ đề:', err);
    }
  };

  const fetchQuestions = async () => {
    try {
      setIsLoading(true);
      setError('');

      const params = {};
      if (selectedGrade) params.ma_khoi_lop = selectedGrade;
      if (selectedSubject) params.ma_mon_hoc = selectedSubject;
      if (selectedTopic) params.ma_chu_de = selectedTopic;
      if (selectedLevel) params.muc_do = selectedLevel;

      const data = await nganHangApi.getQuestions(params);
      setQuestions(data || []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách câu hỏi.');
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleOpenCreate = () => {
    setFormModal({ isOpen: true, question: null, isLoading: false });
  };

  const handleOpenEdit = (question) => {
    setFormModal({ isOpen: true, question, isLoading: false });
  };

  const handleSaveQuestion = async (payload) => {
    const editingQuestion = formModal.question;
    try {
      setFormModal((prev) => ({ ...prev, isLoading: true }));
      if (editingQuestion) {
        await nganHangApi.updateQuestion(editingQuestion.MaCauHoiNH, payload);
        showToast(`Đã cập nhật câu hỏi #${editingQuestion.MaCauHoiNH} thành công!`);
      } else {
        const created = await nganHangApi.createQuestion(payload);
        showToast(`Đã thêm câu hỏi #${created.MaCauHoiNH} vào ngân hàng cá nhân!`);
      }
      setFormModal({ isOpen: false, question: null, isLoading: false });
      await fetchQuestions();
    } catch (err) {
      alert(err.message || 'Không thể lưu câu hỏi.');
      setFormModal((prev) => ({ ...prev, isLoading: false }));
    }
  };

  const handleDeleteQuestion = async (question) => {
    if (!window.confirm(`Bạn có chắc muốn xóa câu hỏi #${question.MaCauHoiNH}?`)) return;
    try {
      await nganHangApi.deleteQuestion(question.MaCauHoiNH);
      showToast(`Đã xóa câu hỏi #${question.MaCauHoiNH}.`);
      await fetchQuestions();
    } catch (err) {
      alert(err.message || 'Không thể xóa câu hỏi.');
    }
  };

  const filteredQuestions = questions.filter((q) => {
    if (!searchQuery.trim()) return true;
    const kw = searchQuery.toLowerCase().trim();
    const matchContent = q.NoiDung?.toLowerCase().includes(kw);
    const matchTag = Array.isArray(q.tu_khoa) && q.tu_khoa.some((t) => t.toLowerCase().includes(kw));
    return matchContent || matchTag;
  });

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Ngân hàng Câu hỏi Cá nhân (GV-13)"
        subtitle="Quản lý độc lập kho câu hỏi trắc nghiệm của riêng bạn theo Môn học, Chủ đề và Mức độ nhận thức"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-5 flex-1 max-w-[1600px] w-full mx-auto">
        {toastMessage && (
          <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 bg-emerald-600 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-slide-up text-sm font-semibold">
            <Check className="w-5 h-5 bg-white/20 rounded-full p-0.5 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Toolbar & Bộ lọc */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-slate-600 font-medium">
              Kho câu hỏi cá nhân: <strong className="text-slate-900">{filteredQuestions.length}</strong> câu hỏi
            </div>

            <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
              <button
                onClick={() => setIsPpctOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors active:scale-95"
              >
                <BookOpen className="w-4 h-4" />
                <span>Import Phân phối CT</span>
              </button>
              <button
                onClick={() => setIsImportOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors active:scale-95"
              >
                <Upload className="w-4 h-4" />
                <span>Import File (.docx, .xlsx)</span>
              </button>
              <button
                onClick={handleOpenCreate}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm câu hỏi (GV-13)</span>
              </button>
              <button
                onClick={fetchQuestions}
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors border border-slate-200"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>

          {/* Bộ lọc Khối lớp, Môn học, Chương / Chủ đề, Mức độ nhận thức */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Khối lớp
              </label>
              <select
                value={selectedGrade}
                onChange={(e) => {
                  const nextGrade = e.target.value;
                  setSelectedGrade(nextGrade);
                  if (selectedSubject) {
                    handleSelectSubject(selectedSubject, nextGrade);
                  }
                }}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                <option value="">-- Tất cả khối --</option>
                {grades.map((g) => (
                  <option key={g.MaDanhMuc} value={g.MaDanhMuc}>
                    {g.TenDanhMuc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Môn học
              </label>
              <select
                value={selectedSubject}
                onChange={(e) => handleSelectSubject(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                <option value="">-- Tất cả môn học --</option>
                {subjects.map((sub) => (
                  <option key={sub.MaDanhMuc} value={sub.MaDanhMuc}>
                    {sub.TenDanhMuc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Chương / Chủ đề (PPCT)
              </label>
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                disabled={!selectedSubject}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
              >
                <option value="">{selectedSubject ? '-- Tất cả chương --' : 'Chọn môn học trước'}</option>
                {topics.map((t) => (
                  <option key={t.MaChuDe} value={t.MaChuDe}>
                    {t.TenChuDe}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Mức độ nhận thức
              </label>
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Tất cả mức độ --</option>
                <option value="NHAN_BIET">Nhận biết</option>
                <option value="THONG_HIEU">Thông hiểu</option>
                <option value="VAN_DUNG">Vận dụng</option>
                <option value="VAN_DUNG_CAO">Vận dụng cao</option>
              </select>
            </div>
          </div>

          {/* Tìm kiếm nội dung hoặc từ khóa */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm nội dung câu hỏi hoặc từ khóa (tag)..."
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            />
          </div>
        </div>

        {/* Danh sách câu hỏi */}
        <div>
          {isLoading ? (
            <div className="py-20 text-center text-slate-400 text-sm bg-white rounded-2xl border border-slate-200">
              <div className="inline-block animate-spin rounded-full h-7 w-7 border-2 border-blue-500 border-t-transparent mb-2" />
              <div>Đang tải ngân hàng câu hỏi...</div>
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="py-20 text-center text-slate-400 text-sm bg-white rounded-2xl border border-slate-200">
              Chưa có câu hỏi nào phù hợp với bộ lọc. Hãy nhấn <strong>"+ Thêm câu hỏi (GV-13)"</strong> để tạo mới.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 max-w-full overflow-x-hidden">
              {filteredQuestions.map((q) => (
                <QuestionCard
                  key={q.MaCauHoiNH}
                  question={q}
                  currentUser={user}
                  onEdit={handleOpenEdit}
                  onDelete={handleDeleteQuestion}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <QuestionFormModal
        isOpen={formModal.isOpen}
        question={formModal.question}
        subjects={subjects}
        grades={grades}
        defaultSubjectId={selectedSubject}
        defaultGradeId={selectedGrade}
        defaultTopicId={selectedTopic}
        isLoading={formModal.isLoading}
        onSubmit={handleSaveQuestion}
        onClose={() => setFormModal({ isOpen: false, question: null, isLoading: false })}
      />

      <QuestionImportModal
        isOpen={isImportOpen}
        subjects={subjects}
        grades={grades}
        defaultSubjectId={selectedSubject}
        defaultGradeId={selectedGrade}
        defaultTopicId={selectedTopic}
        onSuccess={async (count) => {
          setIsImportOpen(false);
          showToast(`Đã nhập thành công ${count} câu hỏi vào ngân hàng cá nhân!`);
          await fetchQuestions();
        }}
        onClose={() => setIsImportOpen(false)}
      />

      <ImportPpctModal
        isOpen={isPpctOpen}
        subjects={subjects}
        grades={grades}
        defaultSubjectId={selectedSubject}
        defaultGradeId={selectedGrade}
        onImported={async (res) => {
          await fetchInitialCategories();
          const nextGrade = res?.MaKhoiLop ? String(res.MaKhoiLop) : selectedGrade;
          if (res?.MaKhoiLop) setSelectedGrade(nextGrade);
          if (res?.MaDanhMuc) {
            await handleSelectSubject(String(res.MaDanhMuc), nextGrade);
          }
          showToast(res?.message || 'Đã import Phân phối chương trình thành công!');
        }}
        onClose={() => setIsPpctOpen(false)}
      />
    </div>
  );
};
