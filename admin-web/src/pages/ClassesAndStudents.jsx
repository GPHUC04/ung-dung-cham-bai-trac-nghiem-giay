import React, { useEffect, useMemo, useState } from 'react';
import {
  School,
  Users,
  Plus,
  Search,
  Edit2,
  Trash2,
  Upload,
  Download,
  FileSpreadsheet,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  X,
  RefreshCw,
  GraduationCap,
  Layers,
  ClipboardPaste,
  Printer,
} from 'lucide-react';
import { Header } from '../components/Header';
import { ConfirmModal } from '../components/ConfirmModal';
import { PrintSbdModal } from '../components/PrintSbdModal';
import { ComboSelect } from '../components/ComboSelect';
import { lophocApi } from '../api/lophocApi';

export const ClassesAndStudents = () => {
  // Dữ liệu gốc
  const [classes, setClasses] = useState([]);
  const [grades, setGrades] = useState([]);
  const [teachers, setTeachers] = useState([]);

  // Lớp đang chọn & danh sách học sinh
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [students, setStudents] = useState([]);

  // Bộ lọc
  const [gradeFilter, setGradeFilter] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  // Loading & Thông báo
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Modal Tạo/Sửa Lớp
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [classForm, setClassForm] = useState({ TenLop: '', MaDanhMuc: '', TenKhoiLop: '', MaNguoiDung: '' });

  // Modal Thêm/Sửa Học sinh
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [studentForm, setStudentForm] = useState({ SoBaoDanh: '', HoTen: '' });

  // Modal In Bảng SBD Lớp học
  const [printSbdModalOpen, setPrintSbdModalOpen] = useState(false);

  // Modal Import Excel / Nhập nhanh
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importTab, setImportTab] = useState('excel'); // 'excel' | 'paste'
  const [selectedFile, setSelectedFile] = useState(null);
  const [pasteText, setPasteText] = useState('');
  const [importResult, setImportResult] = useState(null);

  // Confirm Modal (Xoá lớp / Xoá học sinh)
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

  // Tải danh sách Lớp, Khối, Giáo viên
  const loadMetadata = async (preserveSelected = true) => {
    try {
      setIsLoadingMeta(true);
      setError('');
      const [classRes, gradeRes, teacherRes] = await Promise.all([
        lophocApi.getClasses(),
        lophocApi.getGrades(),
        lophocApi.getTeachers().catch(() => []),
      ]);
      const clsList = classRes || [];
      setClasses(clsList);
      setGrades(gradeRes || []);
      setTeachers(teacherRes || []);

      if (clsList.length > 0) {
        if (!preserveSelected || !clsList.some((c) => c.MaLop === selectedClassId)) {
          setSelectedClassId(clsList[0].MaLop);
        }
      } else {
        setSelectedClassId(null);
        setStudents([]);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách lớp học.');
    } finally {
      setIsLoadingMeta(false);
    }
  };

  useEffect(() => {
    loadMetadata(false);
  }, []);

  // Tải danh sách học sinh khi selectedClassId thay đổi
  const loadStudents = async (maLop = selectedClassId) => {
    if (!maLop) {
      setStudents([]);
      return;
    }
    try {
      setIsLoadingStudents(true);
      setError('');
      const detail = await lophocApi.getClassDetail(maLop);
      setStudents(detail?.hoc_sinh || []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách học sinh.');
      setStudents([]);
    } finally {
      setIsLoadingStudents(false);
    }
  };

  useEffect(() => {
    if (selectedClassId) {
      loadStudents(selectedClassId);
    }
  }, [selectedClassId]);

  // Maps tiện ích
  const gradeMap = useMemo(() => {
    const map = {};
    grades.forEach((g) => {
      map[g.MaDanhMuc] = g.TenDanhMuc;
    });
    return map;
  }, [grades]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.MaLop === selectedClassId) || null,
    [classes, selectedClassId]
  );

  // Lọc danh sách lớp
  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return classes.filter((c) => {
      if (gradeFilter && String(c.MaDanhMuc) !== String(gradeFilter)) return false;
      if (q) {
        const matchName = c.TenLop?.toLowerCase().includes(q);
        const matchTeacher = c.TenGiaoVien?.toLowerCase().includes(q);
        if (!matchName && !matchTeacher) return false;
      }
      return true;
    });
  }, [classes, gradeFilter, classSearch]);

  // Lọc danh sách học sinh
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (hs) =>
        hs.HoTen?.toLowerCase().includes(q) ||
        hs.SoBaoDanh?.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  // Thống kê tổng quan
  const totalStudentsAll = useMemo(
    () => classes.reduce((sum, c) => sum + (c.SoLuongHocSinh || 0), 0),
    [classes]
  );

  // --- Handlers cho Lớp học ---
  const openCreateClassModal = () => {
    setEditingClass(null);
    setClassForm({
      TenLop: '',
      MaDanhMuc: grades.length > 0 ? String(grades[0].MaDanhMuc) : '',
      TenKhoiLop: grades.length > 0 ? grades[0].TenDanhMuc : 'Khối 10',
      MaNguoiDung: '',
    });
    setClassModalOpen(true);
  };

  const openEditClassModal = (cls, e) => {
    e.stopPropagation();
    setEditingClass(cls);
    setClassForm({
      TenLop: cls.TenLop || '',
      MaDanhMuc: String(cls.MaDanhMuc || ''),
      TenKhoiLop: gradeMap[cls.MaDanhMuc] || '',
      MaNguoiDung: cls.MaNguoiDung ? String(cls.MaNguoiDung) : '',
    });
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    const tenKhoi = (classForm.TenKhoiLop || '').trim();
    const matchedGrade = grades.find(
      (g) => g.TenDanhMuc?.trim().toLowerCase() === tenKhoi.toLowerCase()
    );
    if (!classForm.TenLop.trim() || (!matchedGrade && !tenKhoi && !classForm.MaDanhMuc)) {
      setError('Vui lòng nhập Tên lớp và Khối lớp.');
      return;
    }
    try {
      setIsSubmitting(true);
      setError('');
      const payload = {
        TenLop: classForm.TenLop.trim(),
        ...(matchedGrade
          ? { MaDanhMuc: Number(matchedGrade.MaDanhMuc) }
          : tenKhoi
            ? { TenKhoiLop: tenKhoi }
            : { MaDanhMuc: Number(classForm.MaDanhMuc) }),
        ...(classForm.MaNguoiDung ? { MaNguoiDung: Number(classForm.MaNguoiDung) } : {}),
      };

      if (editingClass) {
        await lophocApi.updateClass(editingClass.MaLop, payload);
        showToast(`Đã cập nhật lớp ${payload.TenLop}.`);
      } else {
        const created = await lophocApi.createClass(payload);
        setSelectedClassId(created.MaLop);
        showToast(`Đã tạo lớp ${payload.TenLop} thành công.`);
      }
      setClassModalOpen(false);
      await loadMetadata(true);
    } catch (err) {
      setError(err.message || 'Không thể lưu thông tin lớp học.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClass = (cls, e) => {
    e.stopPropagation();
    setConfirmState({
      isOpen: true,
      title: `Xoá lớp ${cls.TenLop}?`,
      message: `Lớp ${cls.TenLop} hiện có ${cls.SoLuongHocSinh || 0} học sinh. Hành động này sẽ xoá lớp và toàn bộ danh sách học sinh thuộc lớp.`,
      onConfirm: async () => {
        try {
          setIsSubmitting(true);
          await lophocApi.deleteClass(cls.MaLop);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          showToast(`Đã xoá lớp ${cls.TenLop}.`);
          await loadMetadata(false);
        } catch (err) {
          setError(err.message || 'Không thể xoá lớp học.');
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  // --- Handlers cho Học sinh ---
  const openAddStudentModal = () => {
    setEditingStudent(null);
    setStudentForm({ SoBaoDanh: '', HoTen: '' });
    setStudentModalOpen(true);
  };

  const openEditStudentModal = (hs) => {
    setEditingStudent(hs);
    setStudentForm({ SoBaoDanh: hs.SoBaoDanh, HoTen: hs.HoTen });
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    if (!selectedClassId) return;
    if (!studentForm.HoTen.trim()) {
      setError('Vui lòng nhập Họ tên học sinh.');
      return;
    }
    try {
      setIsSubmitting(true);
      setError('');
      const payload = {
        HoTen: studentForm.HoTen.trim(),
        ...(studentForm.SoBaoDanh.trim() ? { SoBaoDanh: studentForm.SoBaoDanh.trim() } : {}),
      };
      if (editingStudent) {
        await lophocApi.updateStudent(selectedClassId, editingStudent.MaHocSinh, payload);
        showToast(`Đã cập nhật học sinh ${payload.HoTen}.`);
      } else {
        await lophocApi.addStudent(selectedClassId, payload);
        showToast(`Đã thêm học sinh ${payload.HoTen} vào lớp.`);
      }
      setStudentModalOpen(false);
      await Promise.all([loadStudents(selectedClassId), loadMetadata(true)]);
    } catch (err) {
      setError(err.message || 'Không thể lưu thông tin học sinh.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteStudent = (hs) => {
    setConfirmState({
      isOpen: true,
      title: `Xoá học sinh ${hs.HoTen}?`,
      message: `Xác nhận xoá học sinh ${hs.HoTen} (SBD: ${hs.SoBaoDanh}) khỏi lớp ${selectedClass?.TenLop}?`,
      onConfirm: async () => {
        try {
          setIsSubmitting(true);
          await lophocApi.deleteStudent(selectedClassId, hs.MaHocSinh);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          showToast(`Đã xoá học sinh ${hs.HoTen}.`);
          await Promise.all([loadStudents(selectedClassId), loadMetadata(true)]);
        } catch (err) {
          setError(err.message || 'Không thể xoá học sinh.');
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  // --- Handlers Import Excel & Nhập nhanh ---
  const openImportModal = () => {
    setImportTab('excel');
    setSelectedFile(null);
    setPasteText('');
    setImportResult(null);
    setImportModalOpen(true);
  };

  const handleImportExcel = async (e) => {
    e.preventDefault();
    if (!selectedClassId || !selectedFile) return;
    try {
      setIsSubmitting(true);
      setError('');
      const res = await lophocApi.importStudentsExcel(selectedClassId, selectedFile);
      setImportResult(res);
      setStudents(res?.danh_sach || []);
      await loadMetadata(true);
      showToast(`Đã import thành công ${res?.added_count || 0} học sinh.`);
    } catch (err) {
      setError(err.message || 'Lỗi khi import tệp Excel.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasteImport = async (e) => {
    e.preventDefault();
    if (!selectedClassId || !pasteText.trim()) return;

    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = [];
    for (const line of lines) {
      // Hỗ trợ phân tách bằng Tab (copy từ Excel), dấu phẩy (,), chấm phẩy (;), hoặc dấu gạch ngang (|)
      const parts = line.split(/\t|,|;|\|/).map((p) => p.trim());
      if (parts.length >= 2 && parts[0] && parts[1]) {
        parsed.push({ SoBaoDanh: parts[0], HoTen: parts[1] });
      } else if (parts.length === 1 && parts[0]) {
        // Nếu chỉ dán danh sách họ tên -> hệ thống tự cấp SBD cố định
        parsed.push({ HoTen: parts[0] });
      }
    }

    if (parsed.length === 0) {
      setError('Không đọc được dòng hợp lệ nào. Định dạng mỗi dòng: SBD [Tab hoặc dấu phẩy] Họ và tên.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError('');
      const updated = await lophocApi.bulkAddStudents(selectedClassId, parsed);
      setStudents(updated || []);
      await loadMetadata(true);
      setImportModalOpen(false);
      showToast(`Đã thêm hàng loạt ${parsed.length} học sinh vào lớp.`);
    } catch (err) {
      setError(err.message || 'Không thể lưu danh sách học sinh (có thể trùng SBD).');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await lophocApi.downloadTemplateExcel();
      showToast('Đã tải xuống tệp Excel mẫu.');
    } catch (err) {
      setError(err.message || 'Không thể tải xuống tệp mẫu.');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Quản lý Lớp học & Học sinh"
        subtitle="Tổ chức lớp học theo khối, phân công giáo viên phụ trách và import danh sách học sinh (SBD) từ Excel"
      />

      <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 flex-1 w-full">
        {/* Toast */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Alert Error */}
        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError('')} className="p-1 hover:bg-rose-100 rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-xl border border-slate-300 p-4 flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
              <School className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Tổng số Lớp học</div>
              <div className="text-xl font-bold text-slate-800">{classes.length}</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-300 p-4 flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Tổng số Học sinh</div>
              <div className="text-xl font-bold text-slate-800">{totalStudentsAll}</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-300 p-4 flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Số Khối lớp</div>
              <div className="text-xl font-bold text-slate-800">{grades.length}</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-300 p-4 flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">Lớp đang xem</div>
              <div className="text-lg font-bold text-slate-800 truncate">
                {selectedClass ? `${selectedClass.TenLop} (${students.length} HS)` : 'Chưa chọn'}
              </div>
            </div>
          </div>
        </div>

        {/* Master-Detail Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT PANEL: DANH SÁCH LỚP HỌC (4/12) */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
              <div>
                <h2 className="text-sm font-bold text-slate-800">Danh sách Lớp học</h2>
                <p className="text-xs text-slate-500">{filteredClasses.length} lớp học</p>
              </div>
              <button
                type="button"
                onClick={openCreateClassModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo lớp</span>
              </button>
            </div>

            {/* Bộ lọc lớp */}
            <div className="p-3 border-b border-slate-200 space-y-2.5 bg-white">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-700"
              >
                <option value="">Tất cả khối lớp</option>
                {grades.map((g) => (
                  <option key={g.MaDanhMuc} value={g.MaDanhMuc}>
                    {g.TenDanhMuc}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Tìm tên lớp, giáo viên..."
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                />
              </div>
            </div>

            {/* Danh sách các lớp */}
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {isLoadingMeta ? (
                <div className="p-8 text-center text-xs text-slate-400">Đang tải danh sách lớp...</div>
              ) : filteredClasses.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Chưa có lớp học nào phù hợp. Hãy bấm <strong>"Tạo lớp"</strong> để thêm mới.
                </div>
              ) : (
                filteredClasses.map((cls) => {
                  const isActive = cls.MaLop === selectedClassId;
                  return (
                    <div
                      key={cls.MaLop}
                      onClick={() => setSelectedClassId(cls.MaLop)}
                      className={`p-3.5 cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-blue-50/80 border-l-4 border-l-blue-600'
                          : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-bold ${isActive ? 'text-blue-700' : 'text-slate-800'}`}>
                            Lớp {cls.TenLop}
                          </span>
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            {gradeMap[cls.MaDanhMuc] || 'Khối'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3">
                          <span className="font-medium text-emerald-700">
                            {cls.SoLuongHocSinh || 0} học sinh
                          </span>
                          {cls.TenGiaoVien && (
                            <span className="truncate max-w-[160px]" title={cls.TenGiaoVien}>
                              GV: {cls.TenGiaoVien}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openEditClassModal(cls, e)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-100/60 rounded-lg transition-colors"
                          title="Chỉnh sửa lớp"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteClass(cls, e)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-100/60 rounded-lg transition-colors"
                          title="Xoá lớp"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT PANEL: DANH SÁCH HỌC SINH (8/12) */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-300 shadow-xs overflow-hidden flex flex-col">
            {!selectedClass ? (
              <div className="p-12 text-center text-slate-500 text-sm">
                Vui lòng chọn hoặc tạo một lớp học ở cột bên trái để quản lý danh sách học sinh.
              </div>
            ) : (
              <>
                {/* Header lớp đang chọn */}
                <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-800">
                        Danh sách Học sinh — Lớp {selectedClass.TenLop}
                      </h2>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        {gradeMap[selectedClass.MaDanhMuc] || ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sĩ số: <strong className="text-slate-700">{students.length}</strong> học sinh
                      {selectedClass.TenGiaoVien && (
                        <>
                          {' '}• Giáo viên phụ trách: <strong className="text-slate-700">{selectedClass.TenGiaoVien}</strong>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Nhóm nút thao tác */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPrintSbdModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                      title="In hoặc xuất PDF Bảng Số Báo Danh dán lớp / gửi Zalo"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>In Bảng SBD Lớp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => loadStudents(selectedClassId)}
                      disabled={isLoadingStudents}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
                      title="Làm mới danh sách"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStudents ? 'animate-spin' : ''}`} />
                      <span>Làm mới</span>
                    </button>

                    <button
                      type="button"
                      onClick={openImportModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Import Excel / Nhập nhanh</span>
                    </button>

                    <button
                      type="button"
                      onClick={openAddStudentModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-2xs"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Thêm học sinh</span>
                    </button>
                  </div>
                </div>

                {/* Thanh tìm kiếm học sinh */}
                <div className="p-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Tìm theo Họ tên hoặc Số báo danh (SBD)..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="w-full pl-9 pr-8 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800"
                    />
                    {studentSearch && (
                      <button
                        type="button"
                        onClick={() => setStudentSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    Hiển thị <strong className="text-slate-700">{filteredStudents.length}</strong> / {students.length} học sinh
                  </div>
                </div>

                {/* Bảng danh sách học sinh */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4 w-16 text-center">STT</th>
                        <th className="py-3 px-4 w-40">Số báo danh (SBD)</th>
                        <th className="py-3 px-4">Họ và tên học sinh</th>
                        <th className="py-3 px-4 w-28 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {isLoadingStudents ? (
                        <tr>
                          <td colSpan={4} className="py-10 text-center text-slate-400 text-xs">
                            Đang tải danh sách học sinh...
                          </td>
                        </tr>
                      ) : filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-12 text-center text-slate-500 text-sm">
                            {students.length === 0
                              ? 'Lớp học này chưa có học sinh nào. Bấm "Import Excel" hoặc "Thêm học sinh" để nhập danh sách.'
                              : 'Không tìm thấy học sinh nào khớp với từ khóa.'}
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((hs, idx) => (
                          <tr key={hs.MaHocSinh} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 px-4 text-center text-xs text-slate-500 font-medium">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono text-xs font-semibold border border-slate-200">
                                {hs.SoBaoDanh}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-800">
                              {hs.HoTen}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditStudentModal(hs)}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                  title="Sửa thông tin"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStudent(hs)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                  title="Xoá học sinh"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* MODAL TẠO / SỬA LỚP HỌC */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 text-base">
                {editingClass ? `Cập nhật lớp ${editingClass.TenLop}` : 'Tạo Lớp học mới'}
              </h3>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Tên lớp học *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: 10A1, 11B2, 12C3..."
                  value={classForm.TenLop}
                  onChange={(e) => setClassForm({ ...classForm, TenLop: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Khối lớp / Nhóm lớp *
                </label>
                <ComboSelect
                  required
                  value={classForm.TenKhoiLop}
                  onChange={(val) => setClassForm({ ...classForm, TenKhoiLop: val })}
                  options={[
                    ...grades.map((g) => g.TenDanhMuc),
                    'Khối 6', 'Khối 7', 'Khối 8', 'Khối 9',
                    'Khối 10', 'Khối 11', 'Khối 12',
                  ]}
                  customLabel="+ Khối / Nhóm khác (Tự nhập...)"
                  placeholder="VD: Ôn thi IELTS, Lớp Lập trình..."
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Giáo viên phụ trách / Chủ nhiệm
                </label>
                <select
                  value={classForm.MaNguoiDung}
                  onChange={(e) => setClassForm({ ...classForm, MaNguoiDung: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">Mặc định (Tài khoản đang tạo)</option>
                  {teachers.map((gv) => (
                    <option key={gv.MaNguoiDung} value={gv.MaNguoiDung}>
                      {gv.HoTen} (@{gv.TenDangNhap})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClassModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang lưu...' : editingClass ? 'Lưu thay đổi' : 'Tạo lớp học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL THÊM / SỬA HỌC SINH */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-800 text-base">
                {editingStudent ? 'Cập nhật Học sinh' : `Thêm Học sinh — Lớp ${selectedClass?.TenLop}`}
              </h3>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Số báo danh (SBD)
                </label>
                <input
                  type="text"
                  placeholder="Để trống hệ thống sẽ tự cấp số tiếp theo (01, 02...)"
                  value={studentForm.SoBaoDanh}
                  onChange={(e) => setStudentForm({ ...studentForm, SoBaoDanh: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  SBD cố định dùng suốt năm học để học sinh tô trên phiếu OMR. Nếu để trống, hệ thống tự động sinh số tiếp theo.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Họ và tên học sinh *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Nguyễn Văn An"
                  value={studentForm.HoTen}
                  onChange={(e) => setStudentForm({ ...studentForm, HoTen: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang lưu...' : editingStudent ? 'Lưu thay đổi' : 'Thêm học sinh'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL IMPORT EXCEL / NHẬP NHANH */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-800 text-base">
                  Import Danh sách Học sinh — Lớp {selectedClass?.TenLop}
                </h3>
                <p className="text-xs text-slate-500">Hỗ trợ tải tệp Excel (.xlsx, .csv) hoặc dán trực tiếp</p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-2 gap-2">
              <button
                type="button"
                onClick={() => setImportTab('excel')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                  importTab === 'excel'
                    ? 'border-blue-600 text-blue-600 bg-white rounded-t-lg'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Tải tệp Excel / CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setImportTab('paste')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                  importTab === 'paste'
                    ? 'border-blue-600 text-blue-600 bg-white rounded-t-lg'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Dán nhanh từ Excel</span>
              </button>
            </div>

            {importTab === 'excel' ? (
              <form onSubmit={handleImportExcel} className="p-5 space-y-4">
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 flex items-center justify-between gap-3">
                  <div className="text-xs text-blue-800">
                    <strong>Chưa có mẫu tệp?</strong> Tải xuống tệp Excel mẫu có sẵn cột <code>SoBaoDanh</code> và <code>HoTen</code>.
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 rounded-lg shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải file mẫu</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">
                    Chọn tệp (.xlsx hoặc .csv)
                  </label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-6 cursor-pointer transition-colors bg-slate-50/50">
                    <Upload className="w-7 h-7 text-slate-400 mb-2" />
                    <span className="text-sm font-medium text-slate-700">
                      {selectedFile ? selectedFile.name : 'Nhấn để chọn tệp Excel hoặc CSV'}
                    </span>
                    <span className="text-xs text-slate-400 mt-1">
                      Định dạng hỗ trợ: .xlsx, .csv
                    </span>
                    <input
                      type="file"
                      accept=".xlsx,.xlsm,.csv"
                      onChange={(e) => {
                        setSelectedFile(e.target.files?.[0] || null);
                        setImportResult(null);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {importResult && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-1">
                    <div>
                      <strong>Kết quả import:</strong> Đã thêm mới <strong>{importResult.added_count}</strong> học sinh, bỏ qua <strong>{importResult.skipped_count}</strong> dòng.
                    </div>
                    {importResult.errors?.length > 0 && (
                      <ul className="list-disc pl-4 text-amber-700 space-y-0.5 max-h-24 overflow-y-auto">
                        {importResult.errors.map((errLine, idx) => (
                          <li key={idx}>{errLine}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={!selectedFile || isSubmitting}
                    className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang nhập...' : 'Bắt đầu Import'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handlePasteImport} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                    Dán danh sách học sinh (Mỗi dòng 1 em)
                  </label>
                  <p className="text-xs text-slate-500 mb-2">
                    Copy 2 cột <strong>SBD</strong> và <strong>Họ tên</strong> từ Excel dán vào đây (hoặc gõ cách nhau bằng dấu phẩy <code>,</code>).
                  </p>
                  <textarea
                    rows={7}
                    placeholder={'100001\tNguyễn Văn An\n100002\tTrần Thị Bình\n100003, Lê Hoàng Cường'}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={!pasteText.trim() || isSubmitting}
                    className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                  >
                    {isSubmitting ? 'Đang lưu...' : 'Lưu danh sách'}
                  </button>
                </div>
              </form>
            )}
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

      {/* MODAL IN BẢNG SỐ BÁO DANH (SBD) LỚP */}
      <PrintSbdModal
        isOpen={printSbdModalOpen}
        onClose={() => setPrintSbdModalOpen(false)}
        selectedClass={selectedClass}
        gradeName={selectedClass ? gradeMap[selectedClass.MaDanhMuc] : ''}
        students={students}
      />
    </div>
  );
};

