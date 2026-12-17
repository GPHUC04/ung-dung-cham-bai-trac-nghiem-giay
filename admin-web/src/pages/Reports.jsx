import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  RefreshCw,
  AlertCircle,
  Search,
  BarChart3,
  CheckCircle2,
  Award,
  TrendingUp,
  TrendingDown,
  FileCheck2,
  Filter,
  BookOpen,
  X,
  Calendar,
} from 'lucide-react';
import { Header } from '../components/Header';
import { RichText } from '../components/RichText';
import { thongkeApi } from '../api/thongkeApi';
import { useAcademicTerm } from '../context/AcademicTermContext';

const getDifficultyMeta = (tiLeDung, soLuotLam) => {
  if (!soLuotLam) {
    return {
      label: 'Chưa có dữ liệu',
      badge: 'bg-slate-100 text-slate-500 border-slate-200',
      bar: 'bg-slate-300',
    };
  }
  if (tiLeDung >= 75) {
    return {
      label: 'Dễ',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      bar: 'bg-emerald-500',
    };
  }
  if (tiLeDung >= 40) {
    return {
      label: 'Trung bình',
      badge: 'bg-blue-50 text-blue-700 border-blue-200',
      bar: 'bg-blue-500',
    };
  }
  return {
    label: 'Khó',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    bar: 'bg-rose-500',
  };
};

/**
 * Tự động phân loại đề thi theo Niên khoá (Năm học):
 * 1. Dựa trên chuỗi năm học trong tên đề (VD: 2024-2025, 2025-2026, 2026-2027)
 * 2. Hoặc theo mốc thời gian tạo NgayTao:
 *    - Tháng 9 -> 12 năm Y: Niên khoá Y-(Y+1) (VD: Tháng 10/2026 -> 2026-2027)
 *    - Tháng 1 -> 8 năm Y: Niên khoá (Y-1)-Y (VD: Tháng 3/2026 -> 2025-2026)
 */
export const getExamAcademicYear = (exam) => {
  if (!exam) return '2026-2027';
  const name = exam.TenDeThi || '';
  const match = name.match(/20\d{2}[-\/]20\d{2}/) || name.match(/20\d{2}-\d{2}/);
  if (match) {
    let raw = match[0].replace('/', '-');
    if (raw.length === 7) {
      const parts = raw.split('-');
      raw = `${parts[0]}-20${parts[1]}`;
    }
    return raw;
  }
  if (exam.NgayTao) {
    const d = new Date(exam.NgayTao);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    if (m >= 9) {
      return `${y}-${y + 1}`;
    } else {
      return `${y - 1}-${y}`;
    }
  }
  return '2026-2027';
};

/**
 * Tự động phân loại đề thi theo Học kỳ I hoặc Học kỳ II:
 * 1. Dựa trên từ khóa trong tên đề (Kỳ I, HK1, Giữa kỳ 1, HK2, Kỳ II...)
 * 2. Hoặc theo tháng tạo (Tháng 9 - 1: HK1, Tháng 2 - 6: HK2)
 */
export const getExamSemester = (exam) => {
  if (!exam) return 'HK1';
  const name = (exam.TenDeThi || '').toLowerCase();
  if (
    name.includes('kỳ 2') ||
    name.includes('kỳ ii') ||
    name.includes('hk2') ||
    name.includes('hk 2') ||
    name.includes('hkii') ||
    name.includes('học kỳ 2') ||
    name.includes('học kì 2')
  ) {
    return 'HK2';
  }
  if (
    name.includes('kỳ 1') ||
    name.includes('kỳ i') ||
    name.includes('hk1') ||
    name.includes('hk 1') ||
    name.includes('hki') ||
    name.includes('học kỳ 1') ||
    name.includes('học kì 1')
  ) {
    return 'HK1';
  }
  if (exam.NgayTao) {
    const month = new Date(exam.NgayTao).getMonth() + 1;
    if (month >= 2 && month <= 6) {
      return 'HK2';
    }
  }
  return 'HK1';
};

export const Reports = () => {
  const { currentTerm } = useAcademicTerm();
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  // Bộ lọc phân tầng cho đề thi: Niên khoá, Học kỳ, Môn học, Tìm kiếm
  const [selectedYearFilter, setSelectedYearFilter] = useState('');
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState('');

  // Đồng bộ khi người dùng chuyển Năm học / Học kỳ ở Top Navigation Bar
  useEffect(() => {
    if (!currentTerm || currentTerm.id === 'ALL') {
      setSelectedYearFilter('');
      setSelectedSemesterFilter('');
    } else {
      setSelectedYearFilter(currentTerm.year);
      setSelectedSemesterFilter(currentTerm.semester);
    }
  }, [currentTerm]);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('');
  const [examSearchQuery, setExamSearchQuery] = useState('');

  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');

  const [classStats, setClassStats] = useState(null);
  const [questionStats, setQuestionStats] = useState([]);

  const [questionSearch, setQuestionSearch] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');

  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [exportingType, setExportingType] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    const loadMetadata = async () => {
      try {
        setIsLoadingMeta(true);
        setError('');
        const [examRes, classRes, subjectRes, yearRes] = await Promise.all([
          thongkeApi.getExams(),
          thongkeApi.getClasses(),
          thongkeApi.getSubjects(),
          thongkeApi.getAcademicYears().catch(() => []),
        ]);
        const examList = examRes || [];
        setExams(examList);
        setClasses(classRes || []);
        setSubjects(subjectRes || []);

        // Tập hợp danh sách Niên khoá tự động (từ DB + từ các đề thi thực tế)
        const yearSet = new Set((yearRes || []).map((y) => y.TenDanhMuc));
        examList.forEach((e) => {
          const yr = getExamAcademicYear(e);
          if (yr) yearSet.add(yr);
        });
        const sortedYears = Array.from(yearSet).sort().reverse();
        setAcademicYears(sortedYears);

        if (examList.length > 0) {
          setSelectedExamId(String(examList[0].MaDeThi));
        }
      } catch (err) {
        setError(err.message || 'Không thể tải danh sách đề thi và lớp học.');
      } finally {
        setIsLoadingMeta(false);
      }
    };
    loadMetadata();
  }, []);

  const fetchStats = async (examId = selectedExamId, classId = selectedClassId) => {
    if (!examId) return;
    try {
      setIsLoadingStats(true);
      setError('');
      const [lopRes, cauHoiRes] = await Promise.all([
        thongkeApi.getClassStats(examId, classId || null),
        thongkeApi.getQuestionStats(examId),
      ]);
      setClassStats(lopRes);
      setQuestionStats(cauHoiRes || []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu thống kê cho đề thi này.');
    } finally {
      setIsLoadingStats(false);
    }
  };

  useEffect(() => {
    if (selectedExamId) {
      fetchStats(selectedExamId, selectedClassId);
    }
  }, [selectedExamId, selectedClassId]);

  const subjectMap = useMemo(() => {
    const map = {};
    subjects.forEach((s) => {
      map[s.MaDanhMuc] = s.TenDanhMuc;
    });
    return map;
  }, [subjects]);

  const filteredExams = useMemo(() => {
    const q = examSearchQuery.trim().toLowerCase();
    return exams.filter((ex) => {
      if (selectedYearFilter) {
        const yr = getExamAcademicYear(ex);
        if (yr !== selectedYearFilter) {
          return false;
        }
      }
      if (selectedSemesterFilter) {
        const sem = getExamSemester(ex);
        if (sem !== selectedSemesterFilter) {
          return false;
        }
      }
      if (selectedSubjectFilter && String(ex.MaDanhMuc) !== String(selectedSubjectFilter)) {
        return false;
      }
      if (q) {
        const nameMatch = ex.TenDeThi?.toLowerCase().includes(q);
        const idMatch = String(ex.MaDeThi).includes(q);
        const subjectName = subjectMap[ex.MaDanhMuc]?.toLowerCase() || '';
        const subjectMatch = subjectName.includes(q);
        if (!nameMatch && !idMatch && !subjectMatch) return false;
      }
      return true;
    });
  }, [exams, selectedYearFilter, selectedSemesterFilter, selectedSubjectFilter, examSearchQuery, subjectMap]);

  const groupedExams = useMemo(() => {
    const groups = {};
    filteredExams.forEach((ex) => {
      const subName = subjectMap[ex.MaDanhMuc] || 'Môn khác';
      if (!groups[subName]) {
        groups[subName] = [];
      }
      groups[subName].push(ex);
    });
    return groups;
  }, [filteredExams, subjectMap]);

  // Tự động đồng bộ đề thi đang chọn khi bộ lọc thay đổi
  useEffect(() => {
    if (filteredExams.length > 0) {
      const exists = filteredExams.some((e) => String(e.MaDeThi) === String(selectedExamId));
      if (!exists) {
        setSelectedExamId(String(filteredExams[0].MaDeThi));
      }
    } else if (exams.length > 0) {
      setSelectedExamId('');
    }
  }, [filteredExams]);

  const selectedExam = useMemo(
    () => exams.find((e) => String(e.MaDeThi) === String(selectedExamId)),
    [exams, selectedExamId]
  );

  const maxBucketCount = useMemo(() => {
    if (!classStats?.PhoDiem?.length) return 1;
    return Math.max(1, ...classStats.PhoDiem.map((b) => b.SoLuong));
  }, [classStats]);

  const filteredQuestions = useMemo(() => {
    const q = questionSearch.trim().toLowerCase();
    return questionStats.filter((item) => {
      if (q) {
        const matchText =
          item.NoiDungCauHoi?.toLowerCase().includes(q) ||
          String(item.SoThuTuGoc).includes(q);
        if (!matchText) return false;
      }
      if (difficultyFilter === 'HARD') {
        return item.SoLuotLam > 0 && item.TiLeDung < 40;
      }
      if (difficultyFilter === 'MEDIUM') {
        return item.SoLuotLam > 0 && item.TiLeDung >= 40 && item.TiLeDung < 75;
      }
      if (difficultyFilter === 'EASY') {
        return item.SoLuotLam > 0 && item.TiLeDung >= 75;
      }
      return true;
    });
  }, [questionStats, questionSearch, difficultyFilter]);

  const handleExport = async (type) => {
    if (!selectedExamId) return;
    try {
      setExportingType(type);
      setError('');
      if (type === 'excel') {
        await thongkeApi.exportExcel(selectedExamId, selectedClassId || null);
        showToast('Đã tải xuống bảng điểm Excel (.xlsx).');
      } else {
        await thongkeApi.exportCsv(selectedExamId, selectedClassId || null);
        showToast('Đã tải xuống bảng điểm CSV (.csv).');
      }
    } catch (err) {
      setError(err.message || 'Không thể xuất tệp báo cáo.');
    } finally {
      setExportingType('');
    }
  };

  const performanceTiers = classStats
    ? [
      {
        label: 'Giỏi (≥ 8.0)',
        value: classStats.TiLeGioi,
        barColor: 'bg-emerald-500',
        textColor: 'text-emerald-700',
      },
      {
        label: 'Khá (6.5 – 7.9)',
        value: classStats.TiLeKha,
        barColor: 'bg-blue-500',
        textColor: 'text-blue-700',
      },
      {
        label: 'Trung bình (5.0 – 6.4)',
        value: classStats.TiLeTrungBinh,
        barColor: 'bg-amber-500',
        textColor: 'text-amber-700',
      },
      {
        label: 'Yếu / Kém (< 5.0)',
        value: classStats.TiLeYeu,
        barColor: 'bg-rose-500',
        textColor: 'text-rose-700',
      },
    ]
    : [];

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Thống kê & Báo cáo (AD-06, AD-07)"
        subtitle="Phân tích phổ điểm, tỉ lệ học lực, độ khó câu hỏi và xuất bảng điểm Excel / CSV chuẩn nhà trường"
      />

      <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 flex-1 w-full">
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Thanh điều khiển chọn Đề thi & Bộ lọc phân tầng (Phục vụ số lượng lớn đề thi) */}
        <div className="bg-white rounded-xl border border-slate-300 shadow-xs p-4 sm:p-5 space-y-3.5">
          {/* Header thanh lọc & Chỉ số tìm thấy */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-md bg-blue-50 text-blue-600">
                <Filter className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold text-slate-800">Bộ lọc Phân tầng & Chọn Đề thi</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 font-medium text-slate-600 border border-slate-200">
                Tìm thấy {filteredExams.length} / {exams.length} đề thi
              </span>
              {(selectedYearFilter || selectedSemesterFilter || selectedSubjectFilter || examSearchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYearFilter('');
                    setSelectedSemesterFilter('');
                    setSelectedSubjectFilter('');
                    setExamSearchQuery('');
                  }}
                  className="text-blue-600 hover:text-blue-800 font-medium hover:underline text-xs"
                >
                  Xoá bộ lọc
                </button>
              )}
            </div>
          </div>

          {/* 4 tiêu chí lọc phân tầng: Niên khoá, Học kỳ, Môn học, Lớp học */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. Lọc theo Niên khoá */}
            <div>
              <label
                htmlFor="year-filter"
                className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1"
              >
                1. Niên khoá (Năm học)
              </label>
              <select
                id="year-filter"
                value={selectedYearFilter}
                onChange={(e) => setSelectedYearFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 font-medium"
              >
                <option value="">Tất cả niên khoá</option>
                {academicYears.map((yr) => {
                  const countInYr = exams.filter((e) => getExamAcademicYear(e) === yr).length;
                  return (
                    <option key={yr} value={yr}>
                      Niên khoá {yr} ({countInYr} đề)
                    </option>
                  );
                })}
              </select>
            </div>

            {/* 2. Lọc theo Học kỳ */}
            <div>
              <label
                htmlFor="semester-filter"
                className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1"
              >
                2. Học kỳ
              </label>
              <select
                id="semester-filter"
                value={selectedSemesterFilter}
                onChange={(e) => setSelectedSemesterFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 font-medium"
              >
                <option value="">Tất cả học kỳ</option>
                <option value="HK1">Học kỳ I (HK1)</option>
                <option value="HK2">Học kỳ II (HK2)</option>
              </select>
            </div>

            {/* 3. Lọc theo Môn học */}
            <div>
              <label
                htmlFor="subject-filter"
                className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1"
              >
                3. Môn học
              </label>
              <select
                id="subject-filter"
                value={selectedSubjectFilter}
                onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
              >
                <option value="">Tất cả các môn ({subjects.length} môn)</option>
                {subjects.map((sub) => {
                  const countInSub = exams.filter((e) => e.MaDanhMuc === sub.MaDanhMuc).length;
                  return (
                    <option key={sub.MaDanhMuc} value={sub.MaDanhMuc}>
                      {sub.TenDanhMuc} ({countInSub} đề)
                    </option>
                  );
                })}
              </select>
            </div>

            {/* 4. Phạm vi Lớp học */}
            <div>
              <label
                htmlFor="class-select"
                className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1"
              >
                4. Phạm vi Lớp học
              </label>
              <select
                id="class-select"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                disabled={isLoadingMeta || !selectedExamId}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
              >
                <option value="">Tất cả các lớp (Toàn trường)</option>
                {classes.map((lop) => (
                  <option key={lop.MaLop} value={lop.MaLop}>
                    Lớp {lop.TenLop} ({lop.SoLuongHocSinh || 0} học sinh)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Hàng tìm kiếm, chọn Đề thi & Nút xuất file */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pt-1">
            {/* Ô tìm kiếm đề thi */}
            <div className="w-full lg:w-72 shrink-0">
              <label
                htmlFor="exam-search"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                Tìm nhanh (Tên / Mã )
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="exam-search"
                  type="text"
                  placeholder="Gõ từ khóa, mã đề ..."
                  value={examSearchQuery}
                  onChange={(e) => setExamSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 placeholder-slate-400"
                />
                {examSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setExamSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    title="Xoá tìm kiếm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Menu chọn Đề thi */}
            <div className="flex-1 w-full">
              <label
                htmlFor="exam-select"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                Đề thi  ({filteredExams.length} )
              </label>
              <select
                id="exam-select"
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                disabled={isLoadingMeta || filteredExams.length === 0}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 font-medium disabled:bg-slate-50 disabled:text-slate-400"
              >
                {filteredExams.length === 0 ? (
                  <option value="">Không có đề thi nào phù hợp với bộ lọc hiện tại</option>
                ) : (
                  Object.entries(groupedExams).map(([groupName, groupList]) => (
                    <optgroup key={groupName} label={`Môn: ${groupName} (${groupList.length} đề)`}>
                      {groupList.map((ex) => (
                        <option key={ex.MaDeThi} value={ex.MaDeThi}>
                          #{ex.MaDeThi} — {ex.TenDeThi} ({ex.SoCau} câu)
                        </option>
                      ))}
                    </optgroup>
                  ))
                )}
              </select>
            </div>

            {/* Nhóm nút thao tác & Xuất file (AD-06) */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fetchStats()}
                disabled={!selectedExamId || isLoadingStats}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors disabled:opacity-50"
                title="Tải lại số liệu mới nhất"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingStats ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('excel')}
                disabled={!selectedExamId || !!exportingType}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-2xs disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{exportingType === 'excel' ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('csv')}
                disabled={!selectedExamId || !!exportingType}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors disabled:opacity-50"
              >
                <FileText className="w-4 h-4 text-slate-500" />
                <span>{exportingType === 'csv' ? 'Đang xuất...' : 'Xuất CSV'}</span>
              </button>
            </div>
          </div>

          {/* Banner tóm tắt đề thi đang chọn */}
          {selectedExam && (
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                  #{selectedExam.MaDeThi}
                </span>
                <strong className="text-slate-800">{selectedExam.TenDeThi}</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  NK {getExamAcademicYear(selectedExam)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                  {getExamSemester(selectedExam) === 'HK1' ? 'Học kỳ I' : 'Học kỳ II'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                Môn: <strong className="text-slate-700">{subjectMap[selectedExam.MaDanhMuc] || 'Chung'}</strong>
              </span>
              <span>
                Quy mô: <strong className="text-slate-700">{selectedExam.SoCau} câu</strong> ({selectedExam.SoLuaChon || 4} phương án)
              </span>
              <span>
                Mã đề: <strong className="text-slate-700">{selectedExam.so_luong_ma_de || 0} mã hoán vị</strong>
              </span>
              {selectedExam.NgayTao && (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Ngày tạo: <strong className="text-slate-700">{new Date(selectedExam.NgayTao).toLocaleDateString('vi-VN')}</strong>
                </span>
              )}
              <span className="text-blue-600 font-medium">
                • Phạm vi: {classStats?.TenLop || 'Toàn trường (Tất cả các lớp)'}
              </span>
            </div>
          )}
        </div>

        {isLoadingMeta || isLoadingStats ? (
          <div className="bg-white rounded-xl border border-slate-300 p-12 text-center text-slate-400 text-sm">
            <div className="inline-block animate-spin rounded-full h-7 w-7 border-2 border-blue-600 border-t-transparent mb-2.5" />
            <div>Đang tổng hợp số liệu thống kê...</div>
          </div>
        ) : !selectedExamId ? (
          <div className="bg-white rounded-xl border border-slate-300 p-12 text-center text-slate-500 text-sm">
            Chưa có đề thi nào để thống kê. Giáo viên cần tạo đề thi và chấm bài trên ứng dụng di động trước.
          </div>
        ) : (
          <>
            {/* 4 Thẻ chỉ số tổng quan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Tổng số phiếu đã chấm</span>
                  <FileCheck2 className="w-4 h-4 text-blue-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {classStats?.TongSoPhieu ?? 0}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {classStats?.TenLop || 'Tất cả các lớp'}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Điểm trung bình</span>
                  <Award className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-indigo-700 tabular-nums">
                  {classStats?.TongSoPhieu ? classStats.DiemTrungBinh.toFixed(2) : '—'}
                </div>
                <div className="mt-1 text-xs text-slate-500">Thang điểm 10</div>
              </div>

              <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Điểm cao nhất</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                  {classStats?.TongSoPhieu ? classStats.DiemCaoNhat.toFixed(2) : '—'}
                </div>
                <div className="mt-1 text-xs text-slate-500">Mức điểm cao nhất đạt được</div>
              </div>

              <div className="bg-white rounded-xl border border-slate-300 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Điểm thấp nhất</span>
                  <TrendingDown className="w-4 h-4 text-rose-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-rose-700 tabular-nums">
                  {classStats?.TongSoPhieu ? classStats.DiemThapNhat.toFixed(2) : '—'}
                </div>
                <div className="mt-1 text-xs text-slate-500">Mức điểm thấp nhất ghi nhận</div>
              </div>
            </div>

            {/* Phổ điểm & Phân loại học lực */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Biểu đồ Phổ điểm */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-300 shadow-xs p-5 flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">Phổ điểm bài thi (Thang 10)</h3>
                  </div>
                  <span className="text-xs text-slate-500">Đơn vị: Số bài thi</span>
                </div>

                {!classStats?.TongSoPhieu ? (
                  <div className="flex-1 flex items-center justify-center py-14 text-sm text-slate-400">
                    Đề thi này chưa có phiếu trả lời nào được chấm.
                  </div>
                ) : (
                  <div className="mt-5 flex-1 flex flex-col justify-end">
                    <div className="grid grid-cols-10 gap-2 items-end h-52 pt-6 border-b border-slate-200 pb-2">
                      {classStats.PhoDiem.map((bucket) => {
                        const heightPct = Math.round((bucket.SoLuong / maxBucketCount) * 100);
                        return (
                          <div
                            key={bucket.KhoangDiem}
                            className="flex flex-col items-center justify-end h-full group"
                            title={`Khoảng ${bucket.KhoangDiem}: ${bucket.SoLuong} bài`}
                          >
                            <span className="text-[11px] font-mono font-semibold text-slate-700 mb-1">
                              {bucket.SoLuong > 0 ? bucket.SoLuong : ''}
                            </span>
                            <div className="w-full flex items-end justify-center flex-1">
                              <div
                                className={`w-full max-w-[34px] rounded-t transition-all ${bucket.SoLuong > 0
                                  ? 'bg-blue-600 group-hover:bg-blue-700'
                                  : 'bg-slate-100'
                                  }`}
                                style={{ height: bucket.SoLuong > 0 ? `${Math.max(heightPct, 6)}%` : '3px' }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-10 gap-2 pt-2 text-center">
                      {classStats.PhoDiem.map((bucket) => (
                        <span
                          key={bucket.KhoangDiem}
                          className="text-[10px] font-mono text-slate-500 leading-tight"
                        >
                          {bucket.KhoangDiem.replace('.0', '').replace('.0', '').replace(' ', '')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Tỉ lệ xếp loại học lực */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-300 shadow-xs p-5 flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Phân loại Học lực</h3>
                  <span className="text-xs text-slate-500">Tỉ lệ (%)</span>
                </div>

                {!classStats?.TongSoPhieu ? (
                  <div className="flex-1 flex items-center justify-center py-14 text-sm text-slate-400">
                    Chưa có dữ liệu xếp loại học lực.
                  </div>
                ) : (
                  <div className="mt-5 space-y-4 flex-1 flex flex-col justify-center">
                    {performanceTiers.map((tier) => (
                      <div key={tier.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{tier.label}</span>
                          <span className={`font-mono font-bold ${tier.textColor}`}>
                            {tier.value.toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
                          <div
                            className={`h-full rounded-full transition-all ${tier.barColor}`}
                            style={{ width: `${Math.min(100, Math.max(0, tier.value))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Bảng phân tích độ khó câu hỏi (Item Analysis) */}
            <div className="bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Phân tích Độ khó Câu hỏi (Item Analysis)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thống kê tỉ lệ làm đúng và phân bố chọn phương án A/B/C/D cho từng câu trong đề gốc
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={questionSearch}
                      onChange={(e) => setQuestionSearch(e.target.value)}
                      placeholder="Tìm câu số hoặc nội dung..."
                      className="pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 w-full sm:w-56"
                    />
                  </div>

                  <select
                    value={difficultyFilter}
                    onChange={(e) => setDifficultyFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-700"
                  >
                    <option value="ALL">Tất cả mức độ</option>
                    <option value="HARD">Câu khó (&lt; 40%)</option>
                    <option value="MEDIUM">Trung bình (40% – 74%)</option>
                    <option value="EASY">Câu dễ (≥ 75%)</option>
                  </select>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-300 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4 w-16 text-center whitespace-nowrap">Câu</th>
                      <th className="py-3 px-4">Nội dung câu hỏi</th>
                      <th className="py-3 px-3 w-28 text-center whitespace-nowrap">Đúng / Tổng</th>
                      <th className="py-3 px-4 w-48 whitespace-nowrap">Tỉ lệ đúng (Độ khó)</th>
                      <th className="py-3 px-4 w-64 whitespace-nowrap">Phân bố chọn đáp án</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredQuestions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400 text-sm">
                          Không có câu hỏi nào phù hợp với bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      filteredQuestions.map((item) => {
                        const meta = getDifficultyMeta(item.TiLeDung, item.SoLuotLam);
                        const dist = item.PhanBoiDapAn || {};
                        return (
                          <tr key={item.MaDeThiCauHoi} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-4 text-center font-mono font-bold text-slate-700 align-middle">
                              {item.SoThuTuGoc}
                            </td>
                            <td className="py-3 px-4 align-middle">
                              <p className="text-slate-800 text-xs sm:text-sm line-clamp-2" title={item.NoiDungCauHoi}>
                                <RichText text={item.NoiDungCauHoi} />
                              </p>
                            </td>
                            <td className="py-3 px-3 text-center font-mono text-xs text-slate-700 align-middle whitespace-nowrap">
                              <strong className="text-slate-900">{item.SoLuotDung}</strong> / {item.SoLuotLam}
                            </td>
                            <td className="py-3 px-4 align-middle">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-xs font-semibold text-slate-800">
                                    {item.SoLuotLam > 0 ? `${item.TiLeDung.toFixed(1)}%` : '—'}
                                  </span>
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${meta.badge}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${meta.bar}`}
                                    style={{ width: `${item.SoLuotLam > 0 ? item.TiLeDung : 0}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                                {['A', 'B', 'C', 'D'].map((opt) => (
                                  <span
                                    key={opt}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                                  >
                                    {opt}: <strong>{dist[opt] ?? 0}</strong>
                                  </span>
                                ))}
                                {(dist.BO_TRONG ?? 0) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                    Trống: <strong>{dist.BO_TRONG}</strong>
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-3 bg-slate-50 border-t border-slate-300 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
                <div>
                  Hiển thị <strong className="text-slate-800">{filteredQuestions.length}</strong> /{' '}
                  <strong className="text-slate-800">{questionStats.length}</strong> câu hỏi trong đề thi
                </div>
                <div className="text-[11px] text-slate-500">
                  Câu có tỉ lệ đúng &lt; 40% được đánh dấu là <strong>Khó</strong> để giáo viên rà soát lại nội dung hoặc đáp án
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

