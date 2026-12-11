import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Plus, RefreshCw, Check, AlertCircle, X } from 'lucide-react';
import { Header } from '../components/Header';
import { NameFormModal } from '../components/NameFormModal';
import { danhmucApi } from '../api/nganHangApi';
import { useAuth } from '../context/AuthContext';

// Cấu hình 3 nhóm danh mục dùng chung
const CATEGORY_TABS = {
  MON_HOC: {
    label: 'Môn học',
    noun: 'môn học',
    placeholder: 'VD: Toán, Ngữ văn, Tiếng Anh',
    hint: 'Môn học dùng cho đề thi, ngân hàng câu hỏi và phân công duyệt.',
  },
  KHOI_LOP: {
    label: 'Khối lớp',
    noun: 'khối lớp',
    placeholder: 'VD: Khối 10',
    hint: 'Khối lớp dùng khi giáo viên tạo lớp học.',
  },
  NAM_HOC: {
    label: 'Năm học',
    noun: 'năm học',
    placeholder: 'VD: 2025-2026',
    hint: 'Ghi theo định dạng NămBắtĐầu-NămKếtThúc, ví dụ 2025-2026.',
  },
};

const TOPIC_TAB = 'CHU_DE';
const ADMIN_TABS = Object.keys(CATEGORY_TABS);
const ALL_TABS = [...ADMIN_TABS, TOPIC_TAB];

// Mô tả mức độ sử dụng của một danh mục bằng lời
const describeUsage = (item) => {
  const parts = [];
  if (item.SoLopHoc) parts.push(`${item.SoLopHoc} lớp học`);
  if (item.SoDeThi) parts.push(`${item.SoDeThi} đề thi`);
  if (item.SoChuDe) parts.push(`${item.SoChuDe} chủ đề`);
  if (item.SoGiaoVienDuyet) parts.push(`${item.SoGiaoVienDuyet} GV duyệt`);
  return parts;
};

export const Categories = () => {
  const { user } = useAuth();
  const isAdmin = user?.VaiTro === 'QUAN_TRI';
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const defaultTab = isAdmin ? 'MON_HOC' : TOPIC_TAB;
  const activeTab = ALL_TABS.includes(tabParam) ? tabParam : defaultTab;

  const [items, setItems] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [topics, setTopics] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  // Hộp thoại nhập tên: { title, label, placeholder, hint, context, initialValue, submitText, onSubmit }
  const [formModal, setFormModal] = useState(null);
  // Hộp thoại xác nhận xóa: { title, message, onConfirm }
  const [deleteModal, setDeleteModal] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const changeTab = (key) => {
    setSearchQuery('');
    setPageError('');
    setSearchParams(key === defaultTab ? {} : { tab: key });
  };

  // ── Tải dữ liệu ─────────────────────────────────────────────
  const loadCategories = async (loai = activeTab) => {
    try {
      setIsLoading(true);
      setPageError('');
      const data = await danhmucApi.getDanhMucQuanTri(loai);
      setItems(data || []);
    } catch (err) {
      setPageError(err.message || 'Không thể tải danh mục.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadSubjects = async () => {
    try {
      const data = await danhmucApi.getMonHoc();
      setSubjects(data || []);
      if (data?.length && !data.some((s) => String(s.MaDanhMuc) === String(selectedSubject))) {
        setSelectedSubject(String(data[0].MaDanhMuc));
      }
      if (!data?.length) setIsLoading(false);
    } catch (err) {
      setPageError(err.message || 'Không thể tải danh sách môn học.');
      setIsLoading(false);
    }
  };

  const loadTopics = async (maMon = selectedSubject) => {
    if (!maMon) return;
    try {
      setIsLoading(true);
      setPageError('');
      const data = await danhmucApi.getCayChuDe(maMon);
      setTopics(data || []);
    } catch (err) {
      setPageError(err.message || 'Không thể tải chủ đề.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === TOPIC_TAB) {
      loadSubjects();
    } else {
      loadCategories(activeTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === TOPIC_TAB && selectedSubject) loadTopics(selectedSubject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, activeTab]);

  const refresh = () => (activeTab === TOPIC_TAB ? loadTopics() : loadCategories());

  // ── Danh mục: thêm / sửa / xóa ──────────────────────────────
  const tabConfig = CATEGORY_TABS[activeTab];

  const openCreateCategory = () => {
    setFormModal({
      title: `Thêm ${tabConfig.noun}`,
      label: `Tên ${tabConfig.noun}`,
      placeholder: tabConfig.placeholder,
      hint: tabConfig.hint,
      initialValue: '',
      submitText: 'Thêm',
      onSubmit: async (name) => {
        await danhmucApi.createDanhMuc(activeTab, name);
        setFormModal(null);
        showToast(`Đã thêm ${tabConfig.noun} "${name}".`);
        loadCategories();
      },
    });
  };

  const openEditCategory = (item) => {
    setFormModal({
      title: `Sửa tên ${tabConfig.noun}`,
      label: `Tên ${tabConfig.noun}`,
      placeholder: tabConfig.placeholder,
      hint:
        item.TongSuDung > 0
          ? `Tên mới sẽ được áp dụng cho toàn bộ dữ liệu đang sử dụng (${describeUsage(item).join(', ')}).`
          : tabConfig.hint,
      initialValue: item.TenDanhMuc,
      submitText: 'Lưu thay đổi',
      onSubmit: async (name) => {
        await danhmucApi.updateDanhMuc(item.MaDanhMuc, name);
        setFormModal(null);
        showToast(`Đã đổi tên thành "${name}".`);
        loadCategories();
      },
    });
  };

  const openDeleteCategory = (item) => {
    setDeleteModal({
      title: `Xóa ${tabConfig.noun}`,
      message: (
        <>
          Bạn có chắc chắn muốn xóa {tabConfig.noun} <strong>"{item.TenDanhMuc}"</strong>?
          Thao tác này không thể hoàn tác.
        </>
      ),
      onConfirm: async () => {
        await danhmucApi.deleteDanhMuc(item.MaDanhMuc);
        showToast(`Đã xóa ${tabConfig.noun} "${item.TenDanhMuc}".`);
        loadCategories();
      },
    });
  };

  // ── Chủ đề: chương / bài học ────────────────────────────────
  const currentSubject = subjects.find((s) => String(s.MaDanhMuc) === String(selectedSubject));

  const openCreateChapter = () => {
    setFormModal({
      title: 'Thêm chương',
      label: 'Tên chương',
      placeholder: 'VD: Chương 1. Hàm số và đồ thị',
      context: (
        <>Môn học: <strong>{currentSubject?.TenDanhMuc}</strong></>
      ),
      initialValue: '',
      submitText: 'Thêm chương',
      onSubmit: async (name) => {
        await danhmucApi.createChuDe({ TenChuDe: name, MaDanhMuc: Number(selectedSubject) });
        setFormModal(null);
        showToast(`Đã thêm chương "${name}".`);
        loadTopics();
      },
    });
  };

  const openCreateLesson = (chapter) => {
    setFormModal({
      title: 'Thêm bài học',
      label: 'Tên bài học',
      placeholder: 'VD: Bài 1. Tính đơn điệu của hàm số',
      context: (
        <>Thuộc chương: <strong>{chapter.TenChuDe}</strong></>
      ),
      initialValue: '',
      submitText: 'Thêm bài học',
      onSubmit: async (name) => {
        await danhmucApi.createChuDe({
          TenChuDe: name,
          MaDanhMuc: Number(selectedSubject),
          MaChuDeCha: chapter.MaChuDe,
        });
        setFormModal(null);
        showToast(`Đã thêm bài học "${name}".`);
        loadTopics();
      },
    });
  };

  const openEditTopic = (topic, isChapter) => {
    const noun = isChapter ? 'chương' : 'bài học';
    setFormModal({
      title: `Sửa tên ${noun}`,
      label: `Tên ${noun}`,
      initialValue: topic.TenChuDe,
      submitText: 'Lưu thay đổi',
      onSubmit: async (name) => {
        await danhmucApi.updateChuDe(topic.MaChuDe, name);
        setFormModal(null);
        showToast(`Đã đổi tên ${noun}.`);
        loadTopics();
      },
    });
  };

  const openDeleteTopic = (topic, isChapter) => {
    const noun = isChapter ? 'chương' : 'bài học';
    setDeleteModal({
      title: `Xóa ${noun}`,
      message: (
        <>
          Bạn có chắc chắn muốn xóa {noun} <strong>"{topic.TenChuDe}"</strong>?
          Thao tác này không thể hoàn tác.
        </>
      ),
      onConfirm: async () => {
        await danhmucApi.deleteChuDe(topic.MaChuDe);
        showToast(`Đã xóa ${noun} "${topic.TenChuDe}".`);
        loadTopics();
      },
    });
  };

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await deleteModal.onConfirm();
      setDeleteModal(null);
    } catch (err) {
      setDeleteModal((prev) => ({ ...prev, error: err.message || 'Không thể xóa.' }));
    } finally {
      setIsDeleting(false);
    }
  };

  // ── Lọc theo từ khóa ────────────────────────────────────────
  const q = searchQuery.trim().toLowerCase();
  const filteredItems = useMemo(
    () =>
      items
        .filter((i) => isAdmin || i.MaNguoiDung != null)
        .filter((i) => !q || i.TenDanhMuc.toLowerCase().includes(q)),
    [items, isAdmin, q]
  );
  const filteredTopics = useMemo(() => {
    if (!q) return topics;
    return topics
      .map((ch) => {
        const chapterMatch = ch.TenChuDe.toLowerCase().includes(q);
        const lessons = ch.chu_de_con.filter((l) => l.TenChuDe.toLowerCase().includes(q));
        if (chapterMatch) return ch;
        if (lessons.length) return { ...ch, chu_de_con: lessons };
        return null;
      })
      .filter(Boolean);
  }, [topics, q]);

  const totalLessons = topics.reduce((sum, ch) => sum + ch.chu_de_con.length, 0);

  // ── Giao diện ───────────────────────────────────────────────
  const btnText = 'text-sm font-medium px-2 py-1 rounded hover:bg-slate-100';

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Danh mục Mặc định Hệ thống"
        subtitle="Quản trị bộ danh mục gợi ý mặc định (Môn học, Khối lớp, Năm học) dùng chung toàn nền tảng"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-5 flex-1 max-w-[1200px] w-full mx-auto">
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-md shadow-lg flex items-center gap-2 text-sm font-medium">
            <Check className="w-4 h-4" />
            <span>{toast}</span>
          </div>
        )}

        {pageError && (
          <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{pageError}</span>
            <button onClick={() => setPageError('')} aria-label="Đóng">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Thanh chọn nhóm danh mục */}
        <div className="border-b border-slate-200 flex gap-1">
          {(isAdmin ? ADMIN_TABS : ALL_TABS).map((key) => {
            const label = key === TOPIC_TAB ? 'Chương trình bài học' : CATEGORY_TABS[key].label;
            const isActive = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => changeTab(key)}
                className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Thanh công cụ */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {activeTab === TOPIC_TAB && (
            <div className="flex items-center gap-2">
              <label htmlFor="subject-select" className="text-sm font-medium text-slate-700 whitespace-nowrap">
                Môn học:
              </label>
              <select
                id="subject-select"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white min-w-[180px] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                {subjects.length === 0 && <option value="">Chưa có môn học</option>}
                {subjects.map((s) => (
                  <option key={s.MaDanhMuc} value={s.MaDanhMuc}>
                    {s.TenDanhMuc}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === TOPIC_TAB ? 'Tìm chương hoặc bài học...' : `Tìm ${tabConfig.noun}...`}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={refresh}
              disabled={isLoading}
              title="Tải lại"
              className="p-2 text-slate-600 border border-slate-300 rounded-md bg-white hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            {activeTab === TOPIC_TAB ? (
              <button
                onClick={openCreateChapter}
                disabled={!selectedSubject}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Thêm chương
              </button>
            ) : (
              <button
                onClick={openCreateCategory}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {isAdmin ? `Thêm ${tabConfig.noun}` : `Thêm ${tabConfig.noun} cá nhân`}
              </button>
            )}
          </div>
        </div>

        {/* ── Bảng danh mục (Môn học / Khối lớp / Năm học) ── */}
        {activeTab !== TOPIC_TAB && (
          <div className="space-y-3">
            {!isAdmin && (
              <div className="px-4 py-2.5 rounded-lg bg-blue-50/70 border border-blue-200/80 text-xs text-slate-700 flex items-center justify-between gap-3">
                <span>
                  Bạn có thể dùng ngay <strong>danh mục mặc định</strong> của hệ thống hoặc bấm <strong>"Thêm {tabConfig.noun} cá nhân"</strong> để tạo danh mục riêng theo chuyên môn của bạn.
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-medium shrink-0">
                  Mặc định + Cá nhân
                </span>
              </div>
            )}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm table-fixed">
                <colgroup>
                  <col className="w-16" />
                  <col />
                  <col className="w-[34%]" />
                  <col className="w-36" />
                </colgroup>
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 text-center font-semibold">STT</th>
                    <th className="py-3 px-4 text-left font-semibold">Tên {tabConfig.noun}</th>
                    <th className="py-3 px-4 text-left font-semibold">Đang được sử dụng</th>
                    <th className="py-3 px-4 text-right font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400">Đang tải dữ liệu...</td>
                    </tr>
                  ) : filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-500">
                        {q ? 'Không tìm thấy kết quả phù hợp.' : `Chưa có ${tabConfig.noun} nào. Bấm "Thêm ${tabConfig.noun}" để bắt đầu.`}
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item, index) => {
                      const usage = describeUsage(item);
                      const inUse = (item.TongSuDung || 0) > 0;
                      const isDefault = item.MaNguoiDung == null;
                      const canModify = isAdmin || !isDefault;
                      return (
                        <tr key={item.MaDanhMuc} className="hover:bg-slate-50">
                          <td className="py-3 px-4 text-center text-slate-500 tabular-nums">{index + 1}</td>
                          <td className="py-3 px-4 font-medium text-slate-900" title={item.TenDanhMuc}>
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="truncate">{item.TenDanhMuc}</span>
                              {isDefault ? (
                                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-slate-100 text-slate-600 shrink-0">
                                  Mặc định
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-blue-50 text-blue-700 border border-blue-200/60 shrink-0">
                                  Cá nhân
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 truncate" title={usage.join(', ')}>
                            {inUse ? usage.join(' · ') : <span className="text-slate-400">Chưa sử dụng</span>}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {canModify ? (
                              <>
                                <button onClick={() => openEditCategory(item)} className={`${btnText} text-blue-700`}>
                                  Sửa
                                </button>
                                <button
                                  onClick={() => openDeleteCategory(item)}
                                  disabled={inUse}
                                  title={inUse ? 'Không thể xóa vì đang được sử dụng' : 'Xóa'}
                                  className={`${btnText} ml-1 ${
                                    inUse ? 'text-slate-300 cursor-not-allowed hover:bg-transparent' : 'text-rose-600'
                                  }`}
                                >
                                  Xóa
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400" title="Danh mục mặc định do Quản trị viên quản lý">
                                Chỉ xem
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              {!isLoading && items.length > 0 && (
                <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 text-xs text-slate-500">
                  Tổng số: <strong className="text-slate-700">{items.length}</strong> {tabConfig.noun}.
                  Chỉ có thể xóa mục chưa được sử dụng.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Chương trình bài học (Chương → Bài) ── */}
        {activeTab === TOPIC_TAB && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm table-fixed">
              <colgroup>
                <col />
                <col className="w-32" />
                <col className="w-56" />
              </colgroup>
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-left font-semibold">Chương / Bài học</th>
                  <th className="py-3 px-4 text-center font-semibold">Số câu hỏi</th>
                  <th className="py-3 px-4 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {subjects.length === 0 && !isLoading ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-slate-500">
                      Chưa có môn học. Hãy thêm môn học ở thẻ "Môn học" trước.
                    </td>
                  </tr>
                ) : isLoading ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-slate-400">Đang tải dữ liệu...</td>
                  </tr>
                ) : filteredTopics.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-12 text-center text-slate-500">
                      {q
                        ? 'Không tìm thấy kết quả phù hợp.'
                        : `Môn ${currentSubject?.TenDanhMuc || ''} chưa có chương nào. Bấm "Thêm chương" để bắt đầu.`}
                    </td>
                  </tr>
                ) : (
                  filteredTopics.map((chapter, ci) => {
                    const chapterQuestions =
                      chapter.SoCauHoi + chapter.chu_de_con.reduce((s, l) => s + l.SoCauHoi, 0);
                    const canDeleteChapter = chapter.chu_de_con.length === 0 && chapter.SoCauHoi === 0;
                    return (
                      <React.Fragment key={chapter.MaChuDe}>
                        {/* Dòng chương */}
                        <tr className={`bg-slate-50/60 hover:bg-slate-100/70 ${ci > 0 ? 'border-t border-slate-200' : ''}`}>
                          <td className="py-3 px-4 font-semibold text-slate-900 truncate" title={chapter.TenChuDe}>
                            {chapter.TenChuDe}
                            <span className="ml-2 text-xs font-normal text-slate-500">
                              ({chapter.chu_de_con.length} bài)
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center text-slate-700 tabular-nums">{chapterQuestions}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button onClick={() => openCreateLesson(chapter)} className={`${btnText} text-emerald-700`}>
                              + Thêm bài
                            </button>
                            <button onClick={() => openEditTopic(chapter, true)} className={`${btnText} ml-1 text-blue-700`}>
                              Sửa
                            </button>
                            <button
                              onClick={() => openDeleteTopic(chapter, true)}
                              disabled={!canDeleteChapter}
                              title={canDeleteChapter ? 'Xóa' : 'Chỉ xóa được chương không còn bài học và câu hỏi'}
                              className={`${btnText} ml-1 ${
                                canDeleteChapter ? 'text-rose-600' : 'text-slate-300 cursor-not-allowed hover:bg-transparent'
                              }`}
                            >
                              Xóa
                            </button>
                          </td>
                        </tr>

                        {/* Các dòng bài học */}
                        {chapter.chu_de_con.map((lesson) => {
                          const canDeleteLesson = lesson.SoCauHoi === 0 && lesson.chu_de_con.length === 0;
                          return (
                            <tr key={lesson.MaChuDe} className="border-t border-slate-100 hover:bg-slate-50">
                              <td className="py-2.5 pl-10 pr-4 text-slate-700 truncate" title={lesson.TenChuDe}>
                                {lesson.TenChuDe}
                              </td>
                              <td className="py-2.5 px-4 text-center text-slate-600 tabular-nums">{lesson.SoCauHoi}</td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <button onClick={() => openEditTopic(lesson, false)} className={`${btnText} text-blue-700`}>
                                  Sửa
                                </button>
                                <button
                                  onClick={() => openDeleteTopic(lesson, false)}
                                  disabled={!canDeleteLesson}
                                  title={canDeleteLesson ? 'Xóa' : 'Không thể xóa vì đang có câu hỏi thuộc bài này'}
                                  className={`${btnText} ml-1 ${
                                    canDeleteLesson ? 'text-rose-600' : 'text-slate-300 cursor-not-allowed hover:bg-transparent'
                                  }`}
                                >
                                  Xóa
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
            {!isLoading && topics.length > 0 && (
              <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 text-xs text-slate-500">
                Môn <strong className="text-slate-700">{currentSubject?.TenDanhMuc}</strong>:{' '}
                {topics.length} chương, {totalLessons} bài học. Chỉ xóa được chương/bài chưa có câu hỏi.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hộp thoại nhập tên */}
      <NameFormModal
        isOpen={!!formModal}
        {...(formModal || {})}
        onClose={() => setFormModal(null)}
      />

      {/* Hộp thoại xác nhận xóa */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-lg w-full max-w-md shadow-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">{deleteModal.title}</h3>
            </div>
            <div className="px-5 py-4 space-y-3 text-sm text-slate-700">
              <p>{deleteModal.message}</p>
              {deleteModal.error && (
                <p className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700">{deleteModal.error}</p>
              )}
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50 rounded-b-lg">
              <button
                onClick={() => setDeleteModal(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
              >
                {deleteModal.error ? 'Đóng' : 'Hủy'}
              </button>
              {!deleteModal.error && (
                <button
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-md hover:bg-rose-700 disabled:opacity-60"
                >
                  {isDeleting ? 'Đang xóa...' : 'Xóa'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

