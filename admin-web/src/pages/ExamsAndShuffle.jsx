import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Shuffle,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  BookOpen,
  Layers,
  Download,
  Printer,
  Grid3X3,
  ListChecks,
  Sparkles,
  Calendar,
  User,
  Eye,
  Check,
  Upload,
  FileText,
  Table2,
} from 'lucide-react';
import { Header } from '../components/Header';
import { ConfirmModal } from '../components/ConfirmModal';
import { OmrSheetModal } from '../components/OmrSheetModal';
import { ComboSelect } from '../components/ComboSelect';
import { RichText, formatChemAndMathHtml } from '../components/RichText';
import { dethiApi } from '../api/dethiApi';
import { danhmucApi, nganHangApi } from '../api/nganHangApi';

const LEVEL_META = {
  NHAN_BIET: { label: 'Nhận biết', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  THONG_HIEU: { label: 'Thông hiểu', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  VAN_DUNG: { label: 'Vận dụng', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  VAN_DUNG_CAO: { label: 'Vận dụng cao', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const ANSWER_BADGE = {
  A: 'bg-blue-50 text-blue-700 border-blue-200',
  B: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  C: 'bg-amber-50 text-amber-700 border-amber-200',
  D: 'bg-purple-50 text-purple-700 border-purple-200',
};

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export const ExamsAndShuffle = () => {
  // Danh sách gốc
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [grades, setGrades] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(null);

  // Dữ liệu chi tiết đề đang chọn
  const [examDetail, setExamDetail] = useState(null);
  const [matrixData, setMatrixData] = useState(null);
  const [examQuestions, setExamQuestions] = useState([]);
  const [activeTab, setActiveTab] = useState('shuffle'); // 'shuffle' | 'matrix' | 'questions'

  // Bộ lọc cột trái
  const [subjectFilter, setSubjectFilter] = useState('');
  const [examSearch, setExamSearch] = useState('');

  // Form sinh mã đề (Fisher-Yates 2 tầng)
  const [shuffleForm, setShuffleForm] = useState({
    so_luong_ma_de: 4,
    tien_to_ma_de: '10',
    xao_cau_hoi: true,
    xao_dap_an: true,
  });

  // Modal xem nhanh 1 mã đề
  const [previewMaDe, setPreviewMaDe] = useState(null);

  // Modal Phiếu trả lời OMR (PDF)
  const [isOmrModalOpen, setIsOmrModalOpen] = useState(false);

  // Modal Tạo đề thi mới (GV-10)
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createMode, setCreateMode] = useState('matrix'); // 'matrix' | 'manual' | 'upload'
  const [createForm, setCreateForm] = useState({
    TenDeThi: '',
    MaDanhMuc: '',
    TenMonHoc: '',
    SoLuaChon: 4,
  });
  const [bankQuestions, setBankQuestions] = useState([]);
  const [bankTopics, setBankTopics] = useState([]);
  const [bankGradeFilter, setBankGradeFilter] = useState('');
  const [bankTopicFilter, setBankTopicFilter] = useState('');
  const [scopeTopicIds, setScopeTopicIds] = useState([]);
  const [bankLevelFilter, setBankLevelFilter] = useState('');
  const [bankSearch, setBankSearch] = useState('');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState([]);
  const [isLoadingBank, setIsLoadingBank] = useState(false);

  // Ma trận 2 chiều: key = `${MaChuDe}_${MucDo}` -> số câu cần bốc
  const [matrixGrid, setMatrixGrid] = useState({});

  // Bộ bốc ngẫu nhiên theo ma trận độ khó
  const [autoPickCounts, setAutoPickCounts] = useState({
    NHAN_BIET: 5,
    THONG_HIEU: 5,
    VAN_DUNG: 0,
    VAN_DUNG_CAO: 0,
  });

  // Upload / Nhập nhanh câu hỏi & đáp án (Chế độ Upload GV-10)
  const [inlineQuestions, setInlineQuestions] = useState([]);
  const [pasteText, setPasteText] = useState('');
  const [isParsingFile, setIsParsingFile] = useState(false);

  // Trạng thái loading & thông báo
  const [isLoadingExams, setIsLoadingExams] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Confirm Modal
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: null,
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Tải danh sách đề thi & môn học
  const loadExams = async (preserveSelected = true) => {
    try {
      setIsLoadingExams(true);
      setError('');
      const [examRes, subRes, klRes] = await Promise.all([
        dethiApi.getExams(),
        danhmucApi.getMonHoc(),
        danhmucApi.getKhoiLop(),
      ]);
      const list = examRes || [];
      setExams(list);
      setSubjects(subRes || []);
      setGrades(klRes || []);

      if (list.length > 0) {
        if (!preserveSelected || !list.some((e) => e.MaDeThi === selectedExamId)) {
          setSelectedExamId(list[0].MaDeThi);
        }
      } else {
        setSelectedExamId(null);
        setExamDetail(null);
        setMatrixData(null);
        setExamQuestions([]);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách đề thi.');
    } finally {
      setIsLoadingExams(false);
    }
  };

  useEffect(() => {
    loadExams(false);
  }, []);

  // Tải chi tiết đề thi + ma trận + câu hỏi khi chọn đề
  const loadExamWorkspace = async (maDeThi = selectedExamId) => {
    if (!maDeThi) return;
    try {
      setIsLoadingDetail(true);
      setError('');
      const [detailRes, matrixRes, qRes] = await Promise.all([
        dethiApi.getExamDetail(maDeThi),
        dethiApi.getAnswerMatrix(maDeThi),
        dethiApi.getExamQuestions(maDeThi),
      ]);
      setExamDetail(detailRes);
      setMatrixData(matrixRes);
      setExamQuestions(qRes || []);
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết đề thi.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (selectedExamId) {
      loadExamWorkspace(selectedExamId);
    }
  }, [selectedExamId]);

  const subjectMap = useMemo(() => {
    const map = {};
    subjects.forEach((s) => {
      map[s.MaDanhMuc] = s.TenDanhMuc;
    });
    return map;
  }, [subjects]);

  const filteredExams = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    return exams.filter((ex) => {
      const matchSub = !subjectFilter || String(ex.MaDanhMuc) === String(subjectFilter);
      const matchSearch =
        !q ||
        ex.TenDeThi?.toLowerCase().includes(q) ||
        ex.TenGiaoVien?.toLowerCase().includes(q) ||
        (subjectMap[ex.MaDanhMuc] || '').toLowerCase().includes(q);
      return matchSub && matchSearch;
    });
  }, [exams, subjectFilter, examSearch, subjectMap]);

  const totalMaDeAll = useMemo(
    () => exams.reduce((sum, e) => sum + (e.so_luong_ma_de || 0), 0),
    [exams]
  );

  // --- Tạo đề thi mới (GV-10) ---
  const loadBankForSubject = async (maMonHoc) => {
    if (!maMonHoc) {
      setBankQuestions([]);
      setBankTopics([]);
      return;
    }
    try {
      setIsLoadingBank(true);
      const [qRes, topicRes] = await Promise.all([
        nganHangApi.getQuestions({ ma_mon_hoc: maMonHoc, limit: 200 }),
        danhmucApi.getChuDe({ ma_mon_hoc: maMonHoc }),
      ]);
      setBankQuestions(qRes || []);
      setBankTopics(topicRes || []);
    } catch (err) {
      setError(err.message || 'Không thể tải câu hỏi ngân hàng.');
    } finally {
      setIsLoadingBank(false);
    }
  };

  const openCreateExamModal = async () => {
    const defaultSubObj = subjects.length > 0 ? subjects[0] : null;
    const defaultSub = defaultSubObj ? String(defaultSubObj.MaDanhMuc) : '';
    setCreateForm({
      TenDeThi: '',
      MaDanhMuc: defaultSub,
      TenMonHoc: defaultSubObj ? defaultSubObj.TenDanhMuc : 'Toán',
      SoLuaChon: 4,
    });
    setCreateMode('upload');
    setSelectedQuestionIds([]);
    setMatrixGrid({});
    setInlineQuestions([]);
    setPasteText('');
    setBankTopicFilter('');
    setBankLevelFilter('');
    setBankSearch('');
    setCreateModalOpen(true);
    if (defaultSub) {
      await loadBankForSubject(defaultSub);
    }
  };

  const handleSubjectTextChangeInModal = async (tenMon) => {
    const matched = subjects.find(
      (s) => s.TenDanhMuc?.trim().toLowerCase() === tenMon.trim().toLowerCase()
    );
    const maMonHoc = matched ? String(matched.MaDanhMuc) : '';
    setCreateForm((prev) => ({ ...prev, TenMonHoc: tenMon, MaDanhMuc: maMonHoc }));
    setSelectedQuestionIds([]);
    setMatrixGrid({});
    setBankTopicFilter('');
    if (maMonHoc) {
      await loadBankForSubject(maMonHoc);
    } else {
      setBankQuestions([]);
      setBankTopics([]);
    }
  };

  // Thống kê số lượng câu hỏi khả dụng theo từng ô (Chủ đề × Mức độ) cho Ma trận 2D
  const topicLevelCounts = useMemo(() => {
    const map = {};
    bankQuestions.forEach((q) => {
      const key = `${q.MaChuDe}_${q.MucDoNhanThuc}`;
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [bankQuestions]);

  const matrixTotalDesired = useMemo(
    () => Object.values(matrixGrid).reduce((sum, v) => sum + (Number(v) || 0), 0),
    [matrixGrid]
  );

  const handleGenerateFrom2DMatrix = () => {
    const picked = [];
    const warnings = [];

    bankTopics.forEach((topic) => {
      Object.keys(LEVEL_META).forEach((level) => {
        const key = `${topic.MaChuDe}_${level}`;
        const desired = Number(matrixGrid[key]) || 0;
        if (desired <= 0) return;

        const candidates = bankQuestions.filter(
          (q) => String(q.MaChuDe) === String(topic.MaChuDe) && q.MucDoNhanThuc === level
        );
        const shuffled = [...candidates].sort(() => Math.random() - 0.5);
        const chosen = shuffled.slice(0, desired);
        if (chosen.length < desired) {
          warnings.push(`${topic.TenChuDe} (${LEVEL_META[level].label}): ${chosen.length}/${desired}`);
        }
        chosen.forEach((c) => {
          if (!picked.includes(c.MaCauHoiNH)) picked.push(c.MaCauHoiNH);
        });
      });
    });

    if (picked.length === 0) {
      setError('Vui lòng nhập số lượng câu hỏi vào ít nhất 1 ô trong bảng Ma trận.');
      return;
    }

    setSelectedQuestionIds(picked);
    setCreateMode('manual');
    if (warnings.length > 0) {
      showToast(`Đã sinh ${picked.length} câu theo ma trận (Thiếu: ${warnings.join('; ')}).`);
    } else {
      showToast(`Đã chọn ngẫu nhiên ${picked.length} câu đúng theo Ma trận đề thi!`);
    }
  };

  // --- Upload & Nhập nhanh Đề thi (GV-10) ---
  const handleUploadExamFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsParsingFile(true);
      setError('');
      const res = await dethiApi.parseExamFile(file);
      setInlineQuestions(res?.questions || []);
      showToast(
        `Đã đọc ${res?.count || 0} câu (Tự nhận diện ${res?.auto_detected || 0} đáp án${res?.needs_review ? `, ${res.needs_review} câu cần xác nhận` : ''
        }).`
      );
    } catch (err) {
      setError(err.message || 'Không thể bóc tách tệp đề thi.');
    } finally {
      setIsParsingFile(false);
      e.target.value = '';
    }
  };

  const handleParsePastedText = () => {
    if (!pasteText.trim()) return;
    const letterToIdx = { A: 0, B: 1, C: 2, D: 3 };
    const blocks = pasteText.trim().split(/(?:^|\n)\s*(?:câu|bai|bài)\s*\d+\s*[:.)]\s*/i);
    const parsed = [];

    blocks.forEach((blk) => {
      const trimmed = blk.trim();
      if (!trimmed) return;
      const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const qLines = [];
      const opts = ['', '', '', ''];
      let ansIdx = -1;

      lines.forEach((ln) => {
        const mAns = ln.match(/^(?:đáp án|dap an|answer)\s*[:.]?\s*([A-Da-d])/i);
        const mOpt = ln.match(/^([A-Da-d])\s*[.):]\s*(.+)$/);
        if (mAns) {
          ansIdx = letterToIdx[mAns[1].toUpperCase()] ?? -1;
        } else if (mOpt) {
          const idx = letterToIdx[mOpt[1].toUpperCase()];
          if (idx !== undefined) opts[idx] = mOpt[2].trim();
        } else {
          qLines.push(ln);
        }
      });

      if (qLines.length > 0 && opts.some(Boolean)) {
        parsed.push({
          NoiDung: qLines.join(' '),
          lua_chon: opts,
          DapAnDungIndex: ansIdx,
          MucDoNhanThuc: 'NHAN_BIET',
        });
      }
    });

    if (parsed.length === 0) {
      setError('Không đọc được câu hỏi nào. Vui lòng nhập đúng định dạng: Câu 1: ... A. ... B. ... C. ... D. ... Đáp án: A');
      return;
    }

    setInlineQuestions((prev) => [...prev, ...parsed]);
    setPasteText('');
    showToast(`Đã tách thêm ${parsed.length} câu hỏi. Vui lòng kiểm tra các ô đáp án đúng!`);
  };

  const handleAddInlineQuestion = () => {
    setInlineQuestions((prev) => [
      ...prev,
      {
        NoiDung: '',
        lua_chon: ['', '', '', ''],
        DapAnDungIndex: -1,
        MucDoNhanThuc: 'NHAN_BIET',
      },
    ]);
  };

  const updateInlineQuestion = (idx, patch) => {
    setInlineQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateInlineOption = (qIdx, optIdx, val) => {
    setInlineQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.lua_chon];
        nextOpts[optIdx] = val;
        return { ...q, lua_chon: nextOpts };
      })
    );
  };

  const removeInlineQuestion = (idx) => {
    setInlineQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const visibleBankTopics = useMemo(() => {
    if (!bankGradeFilter) return bankTopics;
    return bankTopics.filter(
      (t) => !t.MaKhoiLop || String(t.MaKhoiLop) === String(bankGradeFilter)
    );
  }, [bankTopics, bankGradeFilter]);

  const filteredBankQuestions = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return bankQuestions.filter((item) => {
      const matchGrade = !bankGradeFilter || String(item.MaKhoiLop) === String(bankGradeFilter);
      const matchScope =
        scopeTopicIds.length === 0 || scopeTopicIds.includes(String(item.MaChuDe));
      const matchTopic = !bankTopicFilter || String(item.MaChuDe) === String(bankTopicFilter);
      const matchLevel = !bankLevelFilter || item.MucDoNhanThuc === bankLevelFilter;
      const matchText = !q || item.NoiDung?.toLowerCase().includes(q);
      return matchGrade && matchScope && matchTopic && matchLevel && matchText;
    });
  }, [bankQuestions, bankGradeFilter, scopeTopicIds, bankTopicFilter, bankLevelFilter, bankSearch]);

  const bankStatsByLevel = useMemo(() => {
    const counts = { NHAN_BIET: 0, THONG_HIEU: 0, VAN_DUNG: 0, VAN_DUNG_CAO: 0 };
    bankQuestions.forEach((q) => {
      if (counts[q.MucDoNhanThuc] !== undefined) {
        counts[q.MucDoNhanThuc] += 1;
      }
    });
    return counts;
  }, [bankQuestions]);

  const toggleSelectQuestion = (id) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAutoPickQuestions = () => {
    const pool = bankQuestions.filter((q) => {
      const matchGrade = !bankGradeFilter || String(q.MaKhoiLop) === String(bankGradeFilter);
      const matchScope =
        scopeTopicIds.length === 0 || scopeTopicIds.includes(String(q.MaChuDe));
      const matchTopic = !bankTopicFilter || String(q.MaChuDe) === String(bankTopicFilter);
      return matchGrade && matchScope && matchTopic;
    });

    const picked = [];
    const warnings = [];

    Object.entries(autoPickCounts).forEach(([level, count]) => {
      const desired = Number(count) || 0;
      if (desired <= 0) return;
      const candidates = pool.filter((q) => q.MucDoNhanThuc === level);
      const shuffled = [...candidates].sort(() => Math.random() - 0.5);
      const chosen = shuffled.slice(0, desired);
      if (chosen.length < desired) {
        warnings.push(`${LEVEL_META[level].label}: chỉ có ${chosen.length}/${desired} câu`);
      }
      chosen.forEach((c) => picked.push(c.MaCauHoiNH));
    });

    if (picked.length === 0) {
      setError('Không có câu hỏi phù hợp trong ngân hàng để bốc tự động. Vui lòng kiểm tra lại số lượng.');
      return;
    }

    setSelectedQuestionIds(picked);
    if (warnings.length > 0) {
      showToast(`Đã chọn ${picked.length} câu (Thiếu: ${warnings.join('; ')}).`);
    } else {
      showToast(`Đã bốc ngẫu nhiên ${picked.length} câu theo ma trận độ khó.`);
    }
  };

  const handleCreateExam = async (e) => {
    e.preventDefault();
    const tenClean = createForm.TenDeThi.trim();
    const tenMonClean = (createForm.TenMonHoc || '').trim();
    const matchedSub = subjects.find(
      (s) => s.TenDanhMuc?.trim().toLowerCase() === tenMonClean.toLowerCase()
    );
    if (!tenClean || (!matchedSub && !tenMonClean && !createForm.MaDanhMuc)) {
      setError('Vui lòng nhập Tên đề thi và Môn học.');
      return;
    }

    // Cảnh báo tên đề trùng phía client trước khi gửi
    const isDuplicateName = exams.some(
      (ex) => ex.TenDeThi?.trim().toLowerCase() === tenClean.toLowerCase()
    );
    if (isDuplicateName) {
      setError(`Đề thi "${tenClean}" đã tồn tại. Vui lòng đổi tên khác để tránh nhầm lẫn.`);
      return;
    }

    try {
      setIsSubmitting(true);
      setError('');

      let created;
      if (createMode === 'upload') {
        if (inlineQuestions.length === 0) {
          setError('Vui lòng tải lên tệp đề thi hoặc thêm ít nhất 1 câu hỏi.');
          setIsSubmitting(false);
          return;
        }
        const missingContentIdx = inlineQuestions
          .map((q, i) => (!q.NoiDung?.trim() ? i + 1 : null))
          .filter(Boolean);
        if (missingContentIdx.length > 0) {
          setError(`Các câu số ${missingContentIdx.join(', ')} chưa có nội dung câu hỏi.`);
          setIsSubmitting(false);
          return;
        }
        const missingAnsIdx = inlineQuestions
          .map((q, i) => (q.DapAnDungIndex < 0 ? i + 1 : null))
          .filter(Boolean);
        if (missingAnsIdx.length > 0) {
          setError(`Chưa chọn Đáp án đúng cho câu số: ${missingAnsIdx.join(', ')}. Hệ thống chặn lưu cho đến khi đủ đáp án.`);
          setIsSubmitting(false);
          return;
        }

        const subjectField = matchedSub
          ? { MaDanhMuc: Number(matchedSub.MaDanhMuc) }
          : tenMonClean
            ? { TenMonHoc: tenMonClean }
            : { MaDanhMuc: Number(createForm.MaDanhMuc) };

        created = await dethiApi.importExamInline({
          TenDeThi: tenClean,
          ...subjectField,
          SoLuaChon: Number(createForm.SoLuaChon) || 4,
          danh_sach_cau_hoi_moi: inlineQuestions,
        });
      } else {
        if (selectedQuestionIds.length === 0) {
          setError('Vui lòng sinh câu hỏi từ Ma trận hoặc chọn ít nhất 1 câu hỏi từ Ngân hàng.');
          setIsSubmitting(false);
          return;
        }
        const subjectField = matchedSub
          ? { MaDanhMuc: Number(matchedSub.MaDanhMuc) }
          : tenMonClean
            ? { TenMonHoc: tenMonClean }
            : { MaDanhMuc: Number(createForm.MaDanhMuc) };

        created = await dethiApi.createExam({
          TenDeThi: tenClean,
          ...subjectField,
          SoLuaChon: Number(createForm.SoLuaChon) || 4,
          danh_sach_cau_hoi: selectedQuestionIds.map((id, idx) => ({
            MaCauHoiNH: id,
            SoThuTuGoc: idx + 1,
          })),
        });
      }

      setCreateModalOpen(false);
      setSelectedExamId(created.MaDeThi);
      setActiveTab('shuffle');
      await loadExams(true);
      showToast(`Đã tạo đề thi "${created.TenDeThi}" (${created.SoCau} câu). Hãy bấm Sinh mã đề!`);
    } catch (err) {
      setError(err.message || 'Không thể tạo đề thi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- Sinh mã đề hoán vị (GV-11: Fisher-Yates 2 tầng) ---
  const handleGenerateMaDe = async (e) => {
    e.preventDefault();
    if (!selectedExamId) return;
    try {
      setIsSubmitting(true);
      setError('');
      const payload = {
        so_luong_ma_de: Number(shuffleForm.so_luong_ma_de) || 4,
        tien_to_ma_de: shuffleForm.tien_to_ma_de.trim() || null,
        xao_cau_hoi: Boolean(shuffleForm.xao_cau_hoi),
        xao_dap_an: Boolean(shuffleForm.xao_dap_an),
      };
      const generated = await dethiApi.generateMaDe(selectedExamId, payload);
      await Promise.all([loadExams(true), loadExamWorkspace(selectedExamId)]);
      showToast(`Đã sinh thành công ${generated.length} mã đề hoán vị bằng thuật toán Fisher–Yates!`);
    } catch (err) {
      setError(err.message || 'Không thể sinh mã đề.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMaDe = (md) => {
    setConfirmState({
      isOpen: true,
      title: `Xoá mã đề ${md.SoHieuMaDe}?`,
      message: `Bạn có chắc muốn xoá mã đề ${md.SoHieuMaDe} khỏi đề thi "${examDetail?.TenDeThi}"?`,
      onConfirm: async () => {
        try {
          setIsSubmitting(true);
          await dethiApi.deleteMaDe(selectedExamId, md.MaMaDe);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          await Promise.all([loadExams(true), loadExamWorkspace(selectedExamId)]);
          showToast(`Đã xoá mã đề ${md.SoHieuMaDe}.`);
        } catch (err) {
          setError(err.message || 'Không thể xoá mã đề.');
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  const handleExportMaDeDocx = async (md, withAnswers = false) => {
    try {
      await dethiApi.exportMaDeDocx(selectedExamId, md.MaMaDe, md.SoHieuMaDe, withAnswers);
      showToast(`Đã tải file Word Mã đề ${md.SoHieuMaDe}.`);
    } catch (err) {
      setError(err.message || 'Không thể xuất file Word.');
    }
  };

  const handleExportAllZip = async () => {
    try {
      await dethiApi.exportAllMaDeZip(selectedExamId, false);
      showToast('Đã tải trọn bộ tất cả mã đề (.zip).');
    } catch (err) {
      setError(err.message || 'Không thể xuất file ZIP.');
    }
  };

  const handlePrintMaDePdf = async (md) => {
    try {
      const paper = await dethiApi.getMaDePaperPreview(selectedExamId, md.MaMaDe);
      const esc = (s) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      // Chuyển ^, _, chỉ số Unicode và công thức hóa học (SO2 -> SO₂) thành <sup>/<sub>
      const formatMathHtml = formatChemAndMathHtml;

      const questionsHtml = (paper.questions || [])
        .map((q) => {
          const opts = q.lua_chon || [];
          const maxLen = Math.max(...opts.map((o) => (o.NoiDung || '').length), 0);
          const colsClass =
            maxLen <= 22 && opts.length <= 4
              ? 'opts-4'
              : maxLen <= 48 && opts.length <= 4
                ? 'opts-2'
                : 'opts-1';
          const optsHtml = opts
            .map(
              (o) =>
                `<div class="opt"><strong>${esc(o.nhan)}.</strong> ${formatMathHtml(o.NoiDung)}</div>`
            )
            .join('');
          return `<div class="q-block"><div class="q-title"><strong>Câu ${q.stt}:</strong> ${formatMathHtml(q.NoiDung)}</div><div class="opts ${colsClass}">${optsHtml}</div></div>`;
        })
        .join('');

      const win = window.open('', '_blank', 'width=900,height=700');
      if (!win) {
        setError('Trình duyệt đã chặn cửa sổ in. Vui lòng cho phép popup để in / lưu PDF.');
        return;
      }
      win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${esc(paper.TenDeThi)} - Mã đề ${esc(paper.SoHieuMaDe)}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
  <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
  <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
  <style>
    @page {
      size: A4;
      margin: 15mm 16mm;
      /* Triệt tiêu Header/Footer mặc định của trình duyệt (URL, ngày giờ) */
      @top-left { content: "" !important; }
      @top-center { content: "" !important; }
      @top-right { content: "" !important; }
      @bottom-left { content: "" !important; }
      @bottom-center { content: "" !important; }
      @bottom-right { content: "" !important; }
    }
    @media print {
      html, body {
        width: 210mm;
        margin: 0 !important;
        padding: 0 !important;
        background: #fff !important;
      }
    }
    body { font-family: "Times New Roman", Times, serif; font-size: 12pt; color: #0f172a; line-height: 1.45; margin: 0; }
    .header-grid { display: flex; justify-content: space-between; text-align: center; margin-bottom: 10px; }
    .header-col { width: 48%; }
    .header-col h2 { margin: 0; font-size: 12pt; text-transform: uppercase; }
    .header-col p { margin: 2px 0; font-size: 11pt; }
    .info-row { display: flex; justify-content: space-between; align-items: center; margin: 10px 0 12px; padding-bottom: 10px; border-bottom: 1.5px solid #334155; }
    .student-info { font-size: 11.5pt; line-height: 1.7; }
    .made-box { border: 2px solid #0f172a; padding: 6px 14px; font-weight: bold; font-size: 13pt; text-align: center; }
    .q-block { break-inside: avoid; margin-bottom: 10px; }
    .q-title { margin-bottom: 4px; }
    .opts { padding-left: 16px; display: grid; gap: 3px 16px; }
    .opts-4 { grid-template-columns: repeat(4, 1fr); }
    .opts-2 { grid-template-columns: repeat(2, 1fr); }
    .opts-1 { grid-template-columns: 1fr; }
    .end-line { text-align: center; font-weight: bold; margin-top: 18px; }
  </style>
</head>
<body>
  <div class="header-grid">
    <div class="header-col">
      <h2>ĐỀ KIỂM TRA TRẮC NGHIỆM</h2>
      <p><strong>Môn:</strong> ${esc(paper.TenMonHoc)}</p>
      <p><em>Số lượng: ${paper.SoCau} câu hỏi</em></p>
    </div>
    <div class="header-col">
      <h2>${esc(paper.TenDeThi)}</h2>
      <p><em>Thời gian làm bài: ....... phút</em></p>
    </div>
  </div>
  <div class="info-row">
    <div class="student-info">
      <div>Họ và tên thí sinh: .........................................................</div>
      <div>Lớp: ....................... &nbsp;&nbsp; Số báo danh: ..........................</div>
    </div>
    <div class="made-box">MÃ ĐỀ: ${esc(paper.SoHieuMaDe)}</div>
  </div>
  ${questionsHtml}
  <div class="end-line">----------- HẾT -----------</div>
  <script>
    window.onload = function() {
      if (typeof renderMathInElement === 'function') {
        renderMathInElement(document.body, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false
        });
      }
      setTimeout(function() { window.print(); }, 150);
    };
  </script>
</body>
</html>`);
      win.document.close();
    } catch (err) {
      setError(err.message || 'Không thể mở bản in PDF.');
    }
  };

  const handleDeleteExam = (ex, e) => {
    e.stopPropagation();
    setConfirmState({
      isOpen: true,
      title: `Xoá đề thi "${ex.TenDeThi}"?`,
      message: `Đề thi này hiện có ${ex.SoCau} câu và ${ex.so_luong_ma_de || 0} mã đề đã sinh. Hành động này sẽ xoá toàn bộ mã đề và đáp án đi kèm.`,
      onConfirm: async () => {
        try {
          setIsSubmitting(true);
          await dethiApi.deleteExam(ex.MaDeThi);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          await loadExams(false);
          showToast(`Đã xoá đề thi "${ex.TenDeThi}".`);
        } catch (err) {
          setError(err.message || 'Không thể xoá đề thi.');
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  const handleExportMatrixExcel = async () => {
    if (!examDetail) return;
    try {
      await dethiApi.exportMatrixExcel(examDetail.MaDeThi, examDetail.TenDeThi);
      showToast('Đã tải xuống file Excel Ma trận đáp án.');
    } catch (err) {
      setError(err.message || 'Không thể xuất file Excel.');
    }
  };

  const handlePrintMatrix = () => {
    if (!matrixData || matrixData.MaDeList.length === 0) return;
    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) return;

    const headersHtml = ['<th>Câu</th>', ...matrixData.MaDeList.map((c) => `<th>Mã ${c}</th>`)].join('');
    const rowsHtml = matrixData.Matrix.map(
      (row) =>
        `<tr><td><strong>${row.Cau}</strong></td>${matrixData.MaDeList.map(
          (c) => `<td>${row[c] || '-'}</td>`
        ).join('')}</tr>`
    ).join('');

    printWin.document.write(`
      <html>
        <head>
          <title>Ma trận đáp án - ${examDetail?.TenDeThi || ''}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #0f172a; }
            h2 { margin: 0 0 6px 0; font-size: 18px; }
            p { margin: 0 0 16px 0; font-size: 13px; color: #475569; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: center; }
            th { background: #f1f5f9; font-weight: bold; }
          </style>
        </head>
        <body>
          <h2>MA TRẬN ĐÁP ÁN CHUẨN: ${examDetail?.TenDeThi || ''}</h2>
          <p>Môn: ${examDetail?.TenMonHoc || subjectMap[examDetail?.MaDanhMuc] || ''} • Số câu: ${examDetail?.SoCau || 0}</p>
          <table>
            <thead><tr>${headersHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  const maDeList = examDetail?.ma_de_list || [];

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Đề thi & Trộn mã đề"
        subtitle="Tạo đề thi từ Ngân hàng câu hỏi và sinh mã đề hoán vị tự động (Fisher–Yates 2 tầng)"
      />

      <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 flex-1 w-full">
        {/* Toast */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Alert Error */}
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError('')} className="p-1 hover:bg-rose-100 rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Thanh thao tác nhanh Phiếu OMR */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-2xs">
          <div className="text-xs sm:text-sm text-slate-600">
            Cần giấy tô trắc nghiệm để học sinh làm bài và chấm bằng camera?
          </div>
          <button
            type="button"
            onClick={() => setIsOmrModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Tải / In Mẫu Phiếu OMR (PDF)</span>
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tổng Đề thi gốc</p>
              <p className="text-xl font-bold text-slate-800">{exams.length}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Shuffle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tổng Mã đề đã trộn</p>
              <p className="text-xl font-bold text-slate-800">{totalMaDeAll}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Đề đang chọn</p>
              <p className="text-sm font-bold text-slate-800 truncate max-w-[200px]">
                {examDetail ? `${examDetail.TenDeThi} (${examDetail.SoCau} câu)` : 'Chưa chọn'}
              </p>
            </div>
          </div>
        </div>

        {/* Master-Detail Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* CỘT TRÁI: DANH SÁCH ĐỀ THI */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <h3 className="font-bold text-slate-800 text-sm">Danh sách Đề thi ({filteredExams.length})</h3>
                </div>
                <button
                  type="button"
                  onClick={openCreateExamModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-2xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tạo đề thi</span>
                </button>
              </div>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-700"
              >
                <option value="">Tất cả môn học</option>
                {subjects.map((s) => (
                  <option key={s.MaDanhMuc} value={s.MaDanhMuc}>
                    {s.TenDanhMuc}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm tên đề thi, giáo viên..."
                  value={examSearch}
                  onChange={(e) => setExamSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[580px] overflow-y-auto">
              {isLoadingExams ? (
                <div className="p-8 text-center text-xs text-slate-400">Đang tải danh sách đề thi...</div>
              ) : filteredExams.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Chưa có đề thi nào. Bấm <strong>"Tạo đề thi"</strong> để rút câu hỏi từ Ngân hàng.
                </div>
              ) : (
                filteredExams.map((ex) => {
                  const isActive = ex.MaDeThi === selectedExamId;
                  return (
                    <div
                      key={ex.MaDeThi}
                      onClick={() => setSelectedExamId(ex.MaDeThi)}
                      className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${isActive
                          ? 'bg-blue-50/80 border-l-4 border-l-blue-600'
                          : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                        }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-bold truncate ${isActive ? 'text-blue-700' : 'text-slate-800'}`}>
                          {ex.TenDeThi}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                            {ex.TenMonHoc || subjectMap[ex.MaDanhMuc] || 'Môn học'}
                          </span>
                          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {ex.SoCau} câu
                          </span>
                          <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {ex.so_luong_ma_de || 0} mã đề
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-3">
                          {ex.TenGiaoVien && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <User className="w-3 h-3" />
                              {ex.TenGiaoVien}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Calendar className="w-3 h-3" />
                            {new Date(ex.NgayTao).toLocaleDateString('vi-VN')}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleDeleteExam(ex, e)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-100/60 rounded-lg transition-colors shrink-0"
                        title="Xoá đề thi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* CỘT PHẢI: CHI TIẾT ĐỀ THI, TRỘN ĐỀ & MA TRẬN ĐÁP ÁN */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            {!selectedExamId || !examDetail ? (
              <div className="p-14 text-center text-slate-400 space-y-2">
                <FileSpreadsheet className="w-12 h-12 mx-auto text-slate-300" />
                <p className="text-sm font-medium text-slate-600">Chọn một đề thi ở bên trái để trộn mã đề và xem ma trận đáp án</p>
              </div>
            ) : (
              <div>
                {/* Header chi tiết đề thi */}
                <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-slate-900">{examDetail.TenDeThi}</h3>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                        {examDetail.TenMonHoc || subjectMap[examDetail.MaDanhMuc] || 'Môn học'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Số câu hỏi: <strong>{examDetail.SoCau} câu</strong> • Số lựa chọn/câu: <strong>{examDetail.SoLuaChon}</strong> • Đã sinh: <strong>{maDeList.length} mã đề</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => loadExamWorkspace(selectedExamId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 self-start sm:self-auto"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDetail ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                </div>

                {/* Tabs điều hướng */}
                <div className="flex border-b border-slate-200 bg-slate-50/30 px-4 gap-2 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setActiveTab('shuffle')}
                    className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${activeTab === 'shuffle'
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Trộn mã đề ({maDeList.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('matrix')}
                    className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${activeTab === 'matrix'
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    <Grid3X3 className="w-4 h-4" />
                    <span>Ma trận Đáp án</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('questions')}
                    className={`py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${activeTab === 'questions'
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    <ListChecks className="w-4 h-4" />
                    <span>Câu hỏi đề gốc ({examQuestions.length})</span>
                  </button>
                </div>

                {/* Nội dung Tab */}
                <div className="p-4 sm:p-5">
                  {activeTab === 'shuffle' && (
                    <div className="space-y-5">
                      {/* Form sinh mã đề */}
                      <form
                        onSubmit={handleGenerateMaDe}
                        className="p-4 rounded-xl bg-gradient-to-br from-blue-50/80 to-indigo-50/60 border border-blue-200/80 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-blue-600" />
                              <span>Sinh mã đề hoán vị (Thuật toán Fisher–Yates 2 tầng)</span>
                            </h4>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Đảo ngẫu nhiên thứ tự câu hỏi & phương án A/B/C/D, tự động ghi nhận bảng đáp án đúng để chấm bài OMR.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Số lượng mã đề
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={shuffleForm.so_luong_ma_de}
                              onChange={(e) => setShuffleForm({ ...shuffleForm, so_luong_ma_de: e.target.value })}
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Tiền tố mã đề
                            </label>
                            <input
                              type="text"
                              maxLength={6}
                              placeholder="VD: 10 -> 101, 102"
                              value={shuffleForm.tien_to_ma_de}
                              onChange={(e) => setShuffleForm({ ...shuffleForm, tien_to_ma_de: e.target.value })}
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>

                          <div className="space-y-1.5 py-1">
                            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={shuffleForm.xao_cau_hoi}
                                onChange={(e) => setShuffleForm({ ...shuffleForm, xao_cau_hoi: e.target.checked })}
                                className="rounded text-blue-600 focus:ring-blue-500"
                              />
                              <span>Xáo thứ tự câu hỏi</span>
                            </label>
                            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={shuffleForm.xao_dap_an}
                                onChange={(e) => setShuffleForm({ ...shuffleForm, xao_dap_an: e.target.checked })}
                                className="rounded text-blue-600 focus:ring-blue-500"
                              />
                              <span>Xáo phương án A/B/C/D</span>
                            </label>
                          </div>

                          <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm disabled:opacity-50 transition-colors"
                          >
                            <Shuffle className="w-4 h-4" />
                            <span>{isSubmitting ? 'Đang trộn...' : 'Sinh mã đề'}</span>
                          </button>
                        </div>
                      </form>

                      {/* Danh sách mã đề đã sinh */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                            Các mã đề đã sinh ({maDeList.length})
                          </h4>
                          {maDeList.length > 0 && (
                            <button
                              type="button"
                              onClick={handleExportAllZip}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Tải tất cả mã đề (.zip)</span>
                            </button>
                          )}
                        </div>

                        {maDeList.length === 0 ? (
                          <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                            Đề thi này chưa có mã đề nào. Hãy bấm <strong>"Sinh mã đề"</strong> ở trên để bắt đầu trộn đề.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {maDeList.map((md) => {
                              const sortedAns = [...(md.dap_an_dung || [])].sort(
                                (a, b) => (a.SoThuTuMoi || 0) - (b.SoThuTuMoi || 0)
                              );
                              return (
                                <div
                                  key={md.MaMaDe}
                                  className="border border-slate-200 rounded-xl p-3.5 hover:border-blue-300 transition-colors bg-white shadow-2xs flex flex-col justify-between gap-3"
                                >
                                  <div>
                                    <div className="flex items-center justify-between">
                                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                                        Mã đề {md.SoHieuMaDe}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteMaDe(md)}
                                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                        title="Xoá mã đề"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <div className="mt-2.5 flex flex-wrap gap-1">
                                      {sortedAns.slice(0, 8).map((da) => (
                                        <span
                                          key={da.MaDapAn}
                                          className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
                                        >
                                          {da.SoThuTuMoi}:{da.DapAnDung}
                                        </span>
                                      ))}
                                      {sortedAns.length > 8 && (
                                        <span className="text-[11px] text-slate-400 px-1">
                                          +{sortedAns.length - 8} câu...
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="space-y-1.5">
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleExportMaDeDocx(md, false)}
                                        className="py-1.5 px-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center justify-center gap-1 transition-colors"
                                        title="Tải file Word (.docx) để chỉnh sửa hoặc in"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>Word (.docx)</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handlePrintMaDePdf(md)}
                                        className="py-1.5 px-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg inline-flex items-center justify-center gap-1 transition-colors"
                                        title="Mở bản in A4 / Lưu ra PDF"
                                      >
                                        <Printer className="w-3.5 h-3.5" />
                                        <span>In / PDF</span>
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setPreviewMaDe(md)}
                                      className="w-full py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Xem trọn bộ đáp án</span>
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {activeTab === 'matrix' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-500">
                          Bảng đối soát đáp án đúng cho tất cả mã đề của <strong>{examDetail.TenDeThi}</strong>.
                        </p>
                        {matrixData && matrixData.MaDeList?.length > 0 && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handlePrintMatrix}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>In ma trận</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleExportMatrixExcel}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Xuất Excel (.xlsx)</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {!matrixData || matrixData.MaDeList?.length === 0 ? (
                        <div className="p-10 text-center border-2 border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                          Chưa có mã đề nào để lập ma trận đáp án. Hãy qua tab <strong>Trộn mã đề</strong> để sinh mã đề trước.
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-[520px]">
                          <table className="w-full text-sm text-center border-collapse">
                            <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                              <tr>
                                <th className="py-2.5 px-3 font-bold text-xs uppercase border-b border-slate-200 w-20">
                                  Câu
                                </th>
                                {matrixData.MaDeList.map((code) => (
                                  <th
                                    key={code}
                                    className="py-2.5 px-3 font-bold text-xs uppercase border-b border-l border-slate-200"
                                  >
                                    Mã {code}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {matrixData.Matrix.map((row) => (
                                <tr key={row.Cau} className="hover:bg-slate-50/70">
                                  <td className="py-2 px-3 font-bold text-slate-700 bg-slate-50/40">
                                    Câu {row.Cau}
                                  </td>
                                  {matrixData.MaDeList.map((code) => {
                                    const ans = row[code] || '-';
                                    const badgeCls = ANSWER_BADGE[ans] || 'bg-slate-100 text-slate-500 border-slate-200';
                                    return (
                                      <td key={code} className="py-2 px-3 border-l border-slate-100">
                                        <span
                                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold border ${badgeCls}`}
                                        >
                                          {ans}
                                        </span>
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'questions' && (
                    <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
                      {examQuestions.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">Không có câu hỏi nào.</div>
                      ) : (
                        examQuestions.map((item) => {
                          const q = item.cau_hoi;
                          const lv = LEVEL_META[q?.MucDoNhanThuc] || LEVEL_META.NHAN_BIET;
                          const sortedOpts = [...(q?.lua_chon || [])].sort(
                            (a, b) => a.ThuTuHienThi - b.ThuTuHienThi
                          );
                          return (
                            <div
                              key={item.MaDeThiCauHoi}
                              className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                  Câu gốc #{item.SoThuTuGoc}
                                </span>
                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${lv.cls}`}>
                                  {lv.label}
                                </span>
                              </div>
                              <p className="text-sm font-medium text-slate-800 whitespace-pre-line">
                                <RichText text={q?.NoiDung} />
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                {sortedOpts.map((opt, idx) => (
                                  <div
                                    key={opt.MaLuaChon}
                                    className={`px-3 py-1.5 rounded-lg text-xs border flex items-center gap-2 ${opt.LaDapAnDung
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                                        : 'bg-white border-slate-200 text-slate-700'
                                      }`}
                                  >
                                    <span className="font-bold">{OPTION_LABELS[idx] || idx + 1}.</span>
                                    <span className="flex-1"><RichText text={opt.NoiDungLuaChon} /></span>
                                    {opt.LaDapAnDung && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL TẠO ĐỀ THI MỚI (GV-10) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <div>
                <h3 className="font-bold text-slate-800 text-base">Tạo Đề thi & Ma trận (GV-10)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Xây dựng ma trận 2 chiều (Chương × Độ khó), chọn từ Ngân hàng hoặc Upload/Nhập đề thi mới
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Thông tin chung đề thi */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Tên đề thi <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Kiểm tra Giữa kỳ I - Toán 10"
                    value={createForm.TenDeThi}
                    onChange={(e) => setCreateForm({ ...createForm, TenDeThi: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Môn học <span className="text-rose-500">*</span>
                  </label>
                  <ComboSelect
                    required
                    value={createForm.TenMonHoc}
                    onChange={(val) => handleSubjectTextChangeInModal(val)}
                    options={[
                      ...subjects.map((s) => s.TenDanhMuc),
                      'Toán', 'Vật lí', 'Hóa học', 'Sinh học', 'Ngữ văn', 'Tiếng Anh', 'Lịch sử', 'Địa lí', 'Tin học',
                    ]}
                    customLabel="+ Môn khác (Tự nhập tên môn...)"
                    placeholder="VD: Tiếng Anh IELTS, Python..."
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Số lựa chọn
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={createForm.SoLuaChon}
                    onChange={(e) => setCreateForm({ ...createForm, SoLuaChon: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* 3 Chế độ Tạo đề thi (GV-10) */}
              <div className="flex border-b border-slate-200 gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setCreateMode('matrix')}
                  className={`py-2.5 px-3 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${createMode === 'matrix'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>1. Ma trận 2 chiều (Chương × Độ khó)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCreateMode('manual')}
                  className={`py-2.5 px-3 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${createMode === 'manual'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>2. Chọn từ Ngân hàng ({selectedQuestionIds.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCreateMode('upload')}
                  className={`py-2.5 px-3 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap ${createMode === 'upload'
                      ? 'border-blue-600 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>3. Upload / Nhập nhanh Đề & Đáp án ({inlineQuestions.length})</span>
                </button>
              </div>

              {/* CHẾ ĐỘ 1: MA TRẬN 2 CHIỀU (CHỦ ĐỀ × MỨC ĐỘ) */}
              {createMode === 'matrix' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-blue-900">
                      <p className="font-bold">Bảng Ma trận Đặc tả Đề thi (Tổng đang chọn: {matrixTotalDesired} câu)</p>
                      <p className="text-[11px] text-blue-700 mt-0.5">
                        Nhập số câu cần lấy cho từng Chương/Chủ đề và Mức độ nhận thức, sau đó bấm "Sinh câu hỏi theo Ma trận".
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateFrom2DMatrix}
                      disabled={isLoadingBank || matrixTotalDesired === 0}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Sinh câu hỏi theo Ma trận ({matrixTotalDesired} câu)</span>
                    </button>
                  </div>

                  {isLoadingBank ? (
                    <div className="p-8 text-center text-xs text-slate-400">Đang tải chủ đề & ngân hàng câu hỏi...</div>
                  ) : bankTopics.length === 0 ? (
                    <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                      Môn học này chưa có Chủ đề/Chương nào trong Danh mục. Hãy chuyển sang tab <strong>"3. Upload / Nhập nhanh"</strong> hoặc tạo Chủ đề trước.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-slate-100 text-slate-700">
                          <tr>
                            <th className="py-2.5 px-3 font-bold border-b border-slate-200">Chủ đề / Chương</th>
                            {Object.entries(LEVEL_META).map(([k, m]) => (
                              <th key={k} className="py-2.5 px-3 font-bold text-center border-b border-l border-slate-200">
                                {m.label}
                              </th>
                            ))}
                            <th className="py-2.5 px-3 font-bold text-center border-b border-l border-slate-200 w-20">
                              Tổng
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {bankTopics.map((topic) => {
                            const rowSum = Object.keys(LEVEL_META).reduce(
                              (sum, lv) => sum + (Number(matrixGrid[`${topic.MaChuDe}_${lv}`]) || 0),
                              0
                            );
                            return (
                              <tr key={topic.MaChuDe} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 font-medium text-slate-800">{topic.TenChuDe}</td>
                                {Object.keys(LEVEL_META).map((lv) => {
                                  const cellKey = `${topic.MaChuDe}_${lv}`;
                                  const avail = topicLevelCounts[cellKey] || 0;
                                  return (
                                    <td key={lv} className="py-2 px-3 border-l border-slate-100 text-center">
                                      <div className="flex flex-col items-center gap-1">
                                        <input
                                          type="number"
                                          min={0}
                                          max={avail}
                                          disabled={avail === 0}
                                          value={matrixGrid[cellKey] || ''}
                                          placeholder="0"
                                          onChange={(e) =>
                                            setMatrixGrid({ ...matrixGrid, [cellKey]: e.target.value })
                                          }
                                          className="w-16 px-2 py-1 text-center text-xs border border-slate-300 rounded focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                                        />
                                        <span className="text-[10px] text-slate-400">Có: {avail}</span>
                                      </div>
                                    </td>
                                  );
                                })}
                                <td className="py-2.5 px-3 border-l border-slate-100 text-center font-bold text-blue-700">
                                  {rowSum}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* CHẾ ĐỘ 2: CHỌN THỦ CÔNG TỪ NGÂN HÀNG */}
              {createMode === 'manual' && (
                <div className="space-y-3">
                  {/* Bộ chọn nhanh ngẫu nhiên theo độ khó */}
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600" />
                        <span>Bốc nhanh theo độ khó (Kho môn này có {bankQuestions.length} câu)</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAutoPickQuestions}
                        disabled={isLoadingBank || bankQuestions.length === 0}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg disabled:opacity-50"
                      >
                        Bốc câu hỏi ngẫu nhiên
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {Object.entries(LEVEL_META).map(([key, meta]) => (
                        <div key={key} className="bg-white p-2 rounded-lg border border-amber-200/70">
                          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
                            <span>{meta.label}</span>
                            <span className="text-slate-400">Có: {bankStatsByLevel[key]}</span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={bankStatsByLevel[key]}
                            value={autoPickCounts[key]}
                            onChange={(e) =>
                              setAutoPickCounts({ ...autoPickCounts, [key]: e.target.value })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded focus:outline-none focus:border-amber-500"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bộ lọc danh sách câu hỏi */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Danh sách câu hỏi Ngân hàng (Đã chọn: <span className="text-blue-600">{selectedQuestionIds.length} câu</span>)
                      </h4>
                      {selectedQuestionIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedQuestionIds([])}
                          className="text-xs text-rose-600 hover:underline font-medium"
                        >
                          Bỏ chọn tất cả
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <select
                        value={bankGradeFilter}
                        onChange={(e) => setBankGradeFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Tất cả khối lớp</option>
                        {grades.map((g) => (
                          <option key={g.MaDanhMuc} value={g.MaDanhMuc}>
                            {g.TenDanhMuc}
                          </option>
                        ))}
                      </select>

                      <select
                        value={bankTopicFilter}
                        onChange={(e) => setBankTopicFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Tất cả chủ đề / chương</option>
                        {visibleBankTopics.map((t) => (
                          <option key={t.MaChuDe} value={t.MaChuDe}>
                            {t.TenChuDe}{t.ten_khoi_lop ? ` (${t.ten_khoi_lop})` : ''}
                          </option>
                        ))}
                      </select>

                      <select
                        value={bankLevelFilter}
                        onChange={(e) => setBankLevelFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Tất cả mức độ nhận thức</option>
                        {Object.entries(LEVEL_META).map(([k, m]) => (
                          <option key={k} value={k}>
                            {m.label}
                          </option>
                        ))}
                      </select>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Tìm nội dung câu hỏi..."
                          value={bankSearch}
                          onChange={(e) => setBankSearch(e.target.value)}
                          className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    {/* Phạm vi Chương đã học (tick nhiều chương cho đề giữa kỳ / cuối kỳ) */}
                    {visibleBankTopics.length > 0 && (
                      <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200/80 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-indigo-900">
                            Phạm vi Chương đã học ({scopeTopicIds.length === 0 ? 'Tất cả chương' : `Đã chọn ${scopeTopicIds.length} chương`})
                          </span>
                          {scopeTopicIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setScopeTopicIds([])}
                              className="text-[11px] font-semibold text-indigo-700 hover:underline"
                            >
                              Bỏ giới hạn (lấy tất cả)
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {visibleBankTopics.map((t) => {
                            const tid = String(t.MaChuDe);
                            const active = scopeTopicIds.includes(tid);
                            return (
                              <button
                                key={t.MaChuDe}
                                type="button"
                                onClick={() =>
                                  setScopeTopicIds((prev) =>
                                    prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid]
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                  active
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                                }`}
                              >
                                {active ? '✓ ' : ''}{t.TenChuDe}{t.ten_khoi_lop ? ` (${t.ten_khoi_lop})` : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      {isLoadingBank ? (
                        <div className="p-6 text-center text-xs text-slate-400">Đang tải câu hỏi ngân hàng...</div>
                      ) : filteredBankQuestions.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Không tìm thấy câu hỏi nào thuộc môn học này trong ngân hàng.
                        </div>
                      ) : (
                        filteredBankQuestions.map((q) => {
                          const checked = selectedQuestionIds.includes(q.MaCauHoiNH);
                          const lv = LEVEL_META[q.MucDoNhanThuc] || LEVEL_META.NHAN_BIET;
                          return (
                            <label
                              key={q.MaCauHoiNH}
                              className={`p-3 flex items-start gap-3 cursor-pointer transition-colors ${checked ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                                }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSelectQuestion(q.MaCauHoiNH)}
                                className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                  <span className="text-[11px] font-mono text-slate-400">#{q.MaCauHoiNH}</span>
                                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${lv.cls}`}>
                                    {lv.label}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-sm text-slate-800 line-clamp-2"><RichText text={q.NoiDung} /></p>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* CHẾ ĐỘ 3: UPLOAD FILE / NHẬP NHANH ĐỀ THI & ĐÁP ÁN */}
              {createMode === 'upload' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Upload File Word / Excel / Text */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <Upload className="w-4 h-4 text-blue-600" />
                          <span>Tải lên tệp Đề thi (.docx, .xlsx, .txt)</span>
                        </span>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => dethiApi.downloadTemplateExamWord()}
                            className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Word mẫu (.docx)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => dethiApi.downloadTemplateExamExcel()}
                            className="text-[11px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Excel mẫu</span>
                          </button>
                        </div>
                      </div>
                      <label className="block border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-lg p-3 text-center cursor-pointer bg-white transition-colors">
                        <input
                          type="file"
                          accept=".docx,.doc,.xlsx,.xlsm,.txt"
                          onChange={handleUploadExamFile}
                          className="hidden"
                        />
                        <p className="text-xs font-medium text-slate-700">
                          {isParsingFile ? 'Đang đọc & nhận diện định dạng...' : 'Bấm để chọn file Word (.docx), Excel (.xlsx) hoặc Text'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Tự nhận diện đáp án tô đỏ, highlight, gạch chân hoặc in đậm trong Word
                        </p>
                      </label>
                    </div>

                    {/* Dán văn bản từ Word */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-indigo-600" />
                          <span>Dán nhanh từ Word / Văn bản</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleParsePastedText}
                          disabled={!pasteText.trim()}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded disabled:opacity-50"
                        >
                          Tách câu hỏi
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={pasteText}
                        onChange={(e) => setPasteText(e.target.value)}
                        placeholder={`Câu 1: Thủ đô Việt Nam?\nA. Hà Nội   B. Đà Nẵng   C. Huế   D. TP.HCM\nĐáp án: A`}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500 resize-none font-mono"
                      />
                    </div>
                  </div>

                  {/* Danh sách câu hỏi đã bóc tách + Chọn đáp án đúng */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Kiểm tra câu hỏi & Đáp án đúng ({inlineQuestions.length} câu)
                      </h4>
                      <button
                        type="button"
                        onClick={handleAddInlineQuestion}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm câu thủ công</span>
                      </button>
                    </div>

                    {inlineQuestions.length === 0 ? (
                      <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                        Chưa có câu hỏi nào. Hãy tải tệp lên, dán văn bản hoặc bấm <strong>"Thêm câu thủ công"</strong>.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {inlineQuestions.map((q, qIdx) => {
                          const missingAns = q.DapAnDungIndex < 0;
                          return (
                            <div
                              key={qIdx}
                              className={`p-3 rounded-xl border space-y-2 ${missingAns ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                                }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-700">Câu {qIdx + 1}</span>
                                  {missingAns ? (
                                    <span className="text-[10px] font-semibold text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded">
                                      Cần xác nhận đáp án!
                                    </span>
                                  ) : q.detect_source ? (
                                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                      Nhận diện từ: {q.detect_source}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="flex items-center gap-2">
                                  <select
                                    value={q.MucDoNhanThuc}
                                    onChange={(e) => updateInlineQuestion(qIdx, { MucDoNhanThuc: e.target.value })}
                                    className="px-2 py-0.5 text-[11px] border border-slate-300 rounded bg-white"
                                  >
                                    {Object.entries(LEVEL_META).map(([k, m]) => (
                                      <option key={k} value={k}>
                                        {m.label}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => removeInlineQuestion(qIdx)}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                    title="Xóa câu này"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <input
                                type="text"
                                placeholder="Nhập nội dung câu hỏi..."
                                value={q.NoiDung}
                                onChange={(e) => updateInlineQuestion(qIdx, { NoiDung: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                              />

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {q.lua_chon.map((optText, optIdx) => {
                                  const isCorrect = q.DapAnDungIndex === optIdx;
                                  return (
                                    <div key={optIdx} className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => updateInlineQuestion(qIdx, { DapAnDungIndex: optIdx })}
                                        className={`w-7 h-7 rounded-lg text-xs font-bold shrink-0 border transition-colors ${isCorrect
                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                            : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                                          }`}
                                        title="Đánh dấu là đáp án đúng"
                                      >
                                        {OPTION_LABELS[optIdx]}
                                      </button>
                                      <input
                                        type="text"
                                        placeholder={`Phương án ${OPTION_LABELS[optIdx]}...`}
                                        value={optText}
                                        onChange={(e) => updateInlineOption(qIdx, optIdx, e.target.value)}
                                        className={`flex-1 px-2.5 py-1 text-xs border rounded-lg ${isCorrect ? 'border-emerald-400 bg-emerald-50/50' : 'border-slate-300'
                                          }`}
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (createMode === 'upload' ? inlineQuestions.length === 0 : selectedQuestionIds.length === 0)
                  }
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Đang lưu đề thi...'
                    : `Lưu Đề thi (${createMode === 'upload' ? inlineQuestions.length : selectedQuestionIds.length
                    } câu)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL XEM CHI TIẾT ĐÁP ÁN 1 MÃ ĐỀ */}
      {previewMaDe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
              <div>
                <h3 className="font-bold text-slate-800 text-base">
                  Bảng Đáp án chuẩn — Mã đề {previewMaDe.SoHieuMaDe}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{examDetail?.TenDeThi}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMaDe(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {[...(previewMaDe.dap_an_dung || [])]
                  .sort((a, b) => (a.SoThuTuMoi || 0) - (b.SoThuTuMoi || 0))
                  .map((da) => (
                    <div
                      key={da.MaDapAn}
                      className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70"
                    >
                      <span className="text-xs font-semibold text-slate-600">Câu {da.SoThuTuMoi}</span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded border ${ANSWER_BADGE[da.DapAnDung] || 'bg-slate-100 text-slate-700'
                          }`}
                      >
                        {da.DapAnDung}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM MODAL */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmText="Xác nhận xoá"
        confirmType="danger"
        isLoading={isSubmitting}
        onConfirm={confirmState.onConfirm}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* MODAL PHIẾU TRẢ LỜI TRẮC NGHIỆM OMR (PDF) */}
      <OmrSheetModal
        isOpen={isOmrModalOpen}
        onClose={() => setIsOmrModalOpen(false)}
        defaultExamName={examDetail?.TenDeThi || ''}
        defaultSubjectName={examDetail?.TenMonHoc || ''}
        defaultQuestionCount={examDetail?.SoCau || 50}
      />
    </div>
  );
};

