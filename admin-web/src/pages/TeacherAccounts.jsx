import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Users,
  Search,
  CheckCircle,
  XCircle,
  Lock,
  Unlock,
  RefreshCw,
  Mail,
  Calendar,
  AlertCircle,
  Check,
  KeyRound,
  Sliders,
  UserPlus,
  Copy,
  X,
  MoreVertical,
} from 'lucide-react';
import { Header } from '../components/Header';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmModal } from '../components/ConfirmModal';
import { adminApi } from '../api/adminApi';

const QUOTA_PRESETS = [
  {
    label: 'Cơ bản (Mặc định)',
    gioi_han_lop: 10,
    gioi_han_cau_hoi: 500,
    gioi_han_luot_cham_thang: 1000,
  },
  {
    label: 'Mở rộng (Chuyên cần)',
    gioi_han_lop: 30,
    gioi_han_cau_hoi: 2500,
    gioi_han_luot_cham_thang: 5000,
  },
  {
    label: 'VIP (Trung tâm / Luyện thi)',
    gioi_han_lop: 100,
    gioi_han_cau_hoi: 10000,
    gioi_han_luot_cham_thang: 20000,
  },
];

const QuotaBar = ({ label, used = 0, limit = 1 }) => {
  const safeLimit = Math.max(1, limit);
  const pct = Math.min(100, Math.round((used / safeLimit) * 100));
  const barColor =
    pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-blue-500';
  const textColor =
    pct >= 100 ? 'text-rose-700 font-bold' : pct >= 80 ? 'text-amber-700 font-semibold' : 'text-slate-700';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-500">{label}</span>
        <span className={`tabular-nums ${textColor}`}>
          {used}/{limit}
        </span>
      </div>
      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div style={{ width: `${pct}%` }} className={`h-full rounded-full transition-all ${barColor}`} />
      </div>
    </div>
  );
};

export const TeacherAccounts = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilter = searchParams.get('filter') || 'ALL';

  const [accounts, setAccounts] = useState([]);
  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [successToast, setSuccessToast] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (!e.target.closest('.account-action-menu')) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, []);

  // Confirm Modal (Duyệt / Từ chối / Khóa / Mở khóa)
  const [modalState, setModalState] = useState({
    isOpen: false,
    type: null,
    account: null,
    title: '',
    message: '',
    confirmText: '',
    confirmType: 'primary',
    requireReason: false,
    reasonPlaceholder: '',
    isLoading: false,
  });

  // Modal Chỉnh hạn mức (Quota)
  const [quotaModal, setQuotaModal] = useState({
    isOpen: false,
    account: null,
    gioi_han_lop: 10,
    gioi_han_cau_hoi: 500,
    gioi_han_luot_cham_thang: 1000,
    isSaving: false,
  });

  // Modal Đặt lại mật khẩu
  const [resetModal, setResetModal] = useState({
    isOpen: false,
    account: null,
    customPassword: '',
    resultPassword: '',
    copied: false,
    isSaving: false,
  });

  // Modal Cấp tài khoản mới
  const [createModal, setCreateModal] = useState({
    isOpen: false,
    ho_ten: '',
    ten_dang_nhap: '',
    email: '',
    mat_khau: '',
    gioi_han_lop: 10,
    gioi_han_cau_hoi: 500,
    gioi_han_luot_cham_thang: 1000,
    formError: '',
    isSaving: false,
  });

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    const filterParam = searchParams.get('filter');
    if (filterParam && filterParam !== activeFilter) {
      setActiveFilter(filterParam);
    }
  }, [searchParams]);

  const fetchAccounts = async () => {
    try {
      setIsLoading(true);
      setError('');
      const data = await adminApi.getAccounts();
      setAccounts(data || []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách tài khoản.');
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(''), 3500);
  };

  // --- Handlers Duyệt / Khóa / Mở khóa ---
  const openApproveModal = (account) => {
    setModalState({
      isOpen: true,
      type: 'APPROVE',
      account,
      title: 'Phê duyệt & Kích hoạt tài khoản',
      message: `Xác nhận kích hoạt tài khoản "${account.HoTen}" (@${account.TenDangNhap})? Giáo viên sẽ đăng nhập và sử dụng theo hạn mức hiện tại.`,
      confirmText: 'Kích hoạt ngay',
      confirmType: 'primary',
      requireReason: false,
      isLoading: false,
    });
  };

  const openRejectModal = (account) => {
    setModalState({
      isOpen: true,
      type: 'REJECT',
      account,
      title: 'Từ chối đăng ký tài khoản',
      message: `Từ chối yêu cầu đăng ký của "${account.HoTen}". Nhập lý do (nếu có):`,
      confirmText: 'Từ chối tài khoản',
      confirmType: 'danger',
      requireReason: true,
      reasonPlaceholder: 'Ví dụ: Tài khoản trùng lặp hoặc thông tin chưa hợp lệ...',
      isLoading: false,
    });
  };

  const openLockModal = (account) => {
    setModalState({
      isOpen: true,
      type: 'LOCK',
      account,
      title: 'Khóa tài khoản người dùng',
      message: `Tạm khóa tài khoản "${account.HoTen}" (@${account.TenDangNhap}). Người dùng sẽ bị chặn đăng nhập cho đến khi mở khóa lại.`,
      confirmText: 'Khóa tài khoản',
      confirmType: 'danger',
      requireReason: true,
      reasonPlaceholder: 'Nhập lý do khóa (spam, quá tải bất thường, vi phạm chính sách...)...',
      isLoading: false,
    });
  };

  const openUnlockModal = (account) => {
    setModalState({
      isOpen: true,
      type: 'UNLOCK',
      account,
      title: 'Mở khóa tài khoản',
      message: `Khôi phục quyền truy cập cho tài khoản "${account.HoTen}" (@${account.TenDangNhap})?`,
      confirmText: 'Mở khóa',
      confirmType: 'primary',
      requireReason: false,
      isLoading: false,
    });
  };

  const handleConfirmAction = async (reason) => {
    const { type, account } = modalState;
    if (!account) return;

    try {
      setModalState((prev) => ({ ...prev, isLoading: true }));
      if (type === 'APPROVE') {
        await adminApi.approveAccount(account.MaNguoiDung);
        showToast(`Đã kích hoạt tài khoản "${account.HoTen}"!`);
      } else if (type === 'REJECT') {
        await adminApi.rejectAccount(account.MaNguoiDung, reason);
        showToast(`Đã từ chối tài khoản "${account.HoTen}".`);
      } else if (type === 'LOCK') {
        await adminApi.lockAccount(account.MaNguoiDung, reason);
        showToast(`Đã khóa tài khoản "${account.HoTen}".`);
      } else if (type === 'UNLOCK') {
        await adminApi.unlockAccount(account.MaNguoiDung);
        showToast(`Đã mở khóa tài khoản "${account.HoTen}".`);
      }
      setModalState((prev) => ({ ...prev, isOpen: false }));
      await fetchAccounts();
    } catch (err) {
      alert(err.message || 'Thao tác không thành công.');
    } finally {
      setModalState((prev) => ({ ...prev, isLoading: false }));
    }
  };

  // --- Handlers Chỉnh hạn mức (Quota) ---
  const openQuotaModal = (acc) => {
    setQuotaModal({
      isOpen: true,
      account: acc,
      gioi_han_lop: acc.GioiHanLop ?? 10,
      gioi_han_cau_hoi: acc.GioiHanCauHoi ?? 500,
      gioi_han_luot_cham_thang: acc.GioiHanLuotChamThang ?? 1000,
      isSaving: false,
    });
  };

  const handleSaveQuota = async (e) => {
    e.preventDefault();
    if (!quotaModal.account) return;
    try {
      setQuotaModal((prev) => ({ ...prev, isSaving: true }));
      await adminApi.updateQuota(quotaModal.account.MaNguoiDung, {
        gioi_han_lop: Number(quotaModal.gioi_han_lop),
        gioi_han_cau_hoi: Number(quotaModal.gioi_han_cau_hoi),
        gioi_han_luot_cham_thang: Number(quotaModal.gioi_han_luot_cham_thang),
      });
      showToast(`Đã cập nhật hạn mức cho @${quotaModal.account.TenDangNhap}!`);
      setQuotaModal((prev) => ({ ...prev, isOpen: false, isSaving: false }));
      await fetchAccounts();
    } catch (err) {
      alert(err.message || 'Không thể lưu hạn mức.');
      setQuotaModal((prev) => ({ ...prev, isSaving: false }));
    }
  };

  // --- Handlers Đặt lại mật khẩu ---
  const openResetPasswordModal = (acc) => {
    setResetModal({
      isOpen: true,
      account: acc,
      customPassword: '',
      resultPassword: '',
      copied: false,
      isSaving: false,
    });
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetModal.account) return;
    try {
      setResetModal((prev) => ({ ...prev, isSaving: true }));
      const res = await adminApi.resetPassword(
        resetModal.account.MaNguoiDung,
        resetModal.customPassword.trim()
      );
      setResetModal((prev) => ({
        ...prev,
        resultPassword: res.mat_khau_tam || resetModal.customPassword.trim(),
        isSaving: false,
      }));
      showToast(`Đã cấp lại mật khẩu mới cho @${resetModal.account.TenDangNhap}!`);
    } catch (err) {
      alert(err.message || 'Không thể đặt lại mật khẩu.');
      setResetModal((prev) => ({ ...prev, isSaving: false }));
    }
  };

  const copyTempCredentials = () => {
    if (!resetModal.account || !resetModal.resultPassword) return;
    const text = `Tài khoản OMR Portal:\n- Tên đăng nhập: ${resetModal.account.TenDangNhap}\n- Mật khẩu tạm thời: ${resetModal.resultPassword}`;
    navigator.clipboard?.writeText(text);
    setResetModal((prev) => ({ ...prev, copied: true }));
    setTimeout(() => setResetModal((prev) => ({ ...prev, copied: false })), 2500);
  };

  // --- Handlers Tạo tài khoản mới ---
  const openCreateModal = () => {
    setCreateModal({
      isOpen: true,
      ho_ten: '',
      ten_dang_nhap: '',
      email: '',
      mat_khau: '',
      gioi_han_lop: 10,
      gioi_han_cau_hoi: 500,
      gioi_han_luot_cham_thang: 1000,
      formError: '',
      isSaving: false,
    });
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    if (
      !createModal.ho_ten.trim() ||
      !createModal.ten_dang_nhap.trim() ||
      createModal.mat_khau.length < 6
    ) {
      setCreateModal((prev) => ({
        ...prev,
        formError: 'Vui lòng nhập đầy đủ Họ tên, Tên đăng nhập và Mật khẩu (tối thiểu 6 ký tự).',
      }));
      return;
    }
    try {
      setCreateModal((prev) => ({ ...prev, isSaving: true, formError: '' }));
      await adminApi.createAccount({
        ho_ten: createModal.ho_ten.trim(),
        ten_dang_nhap: createModal.ten_dang_nhap.trim(),
        mat_khau: createModal.mat_khau,
        email: createModal.email.trim() || null,
        gioi_han_lop: Number(createModal.gioi_han_lop),
        gioi_han_cau_hoi: Number(createModal.gioi_han_cau_hoi),
        gioi_han_luot_cham_thang: Number(createModal.gioi_han_luot_cham_thang),
      });
      showToast(`Đã tạo tài khoản @${createModal.ten_dang_nhap.trim()} thành công!`);
      setCreateModal((prev) => ({ ...prev, isOpen: false, isSaving: false }));
      await fetchAccounts();
    } catch (err) {
      setCreateModal((prev) => ({
        ...prev,
        formError: err.message || 'Không thể tạo tài khoản.',
        isSaving: false,
      }));
    }
  };

  // Thống kê theo trạng thái
  const counts = {
    ALL: accounts.length,
    DA_KICH_HOAT: accounts.filter((a) => a.TrangThaiTaiKhoan === 'DA_KICH_HOAT').length,
    CHO_DUYET: accounts.filter((a) => a.TrangThaiTaiKhoan === 'CHO_DUYET').length,
    BI_KHOA: accounts.filter((a) => a.TrangThaiTaiKhoan === 'BI_KHOA').length,
    BI_TU_CHOI: accounts.filter((a) => a.TrangThaiTaiKhoan === 'BI_TU_CHOI').length,
  };

  const filteredAccounts = accounts.filter((acc) => {
    if (activeFilter !== 'ALL' && acc.TrangThaiTaiKhoan !== activeFilter) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      acc.HoTen?.toLowerCase().includes(q) ||
      acc.TenDangNhap?.toLowerCase().includes(q) ||
      acc.Email?.toLowerCase().includes(q)
    );
  });

  const FILTER_TABS = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'DA_KICH_HOAT', label: 'Hoạt động' },
    { key: 'CHO_DUYET', label: 'Chờ duyệt' },
    { key: 'BI_KHOA', label: 'Đang khóa' },
    { key: 'BI_TU_CHOI', label: 'Từ chối' },
  ];

  const handleTabChange = (key) => {
    setActiveFilter(key);
    setSearchParams(key === 'ALL' ? {} : { filter: key });
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <Header
        title="Quản lý Giáo viên & Hạn mức"
        subtitle="Xác minh tài khoản, khóa/mở khóa, hỗ trợ đặt lại mật khẩu và thiết lập hạn mức (Quota) cho từng giáo viên"
      />

      <div className="p-4 sm:p-6 lg:p-8 space-y-5 flex-1 max-w-[1600px] w-full mx-auto">
        {successToast && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-2.5 text-sm font-semibold">
            <Check className="w-5 h-5" />
            <span>{successToast}</span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Thanh công cụ & Bộ lọc */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => handleTabChange(tab.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                    }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                      }`}
                  >
                    {counts[tab.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm họ tên, @username, email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={fetchAccounts}
              disabled={isLoading}
              title="Làm mới danh sách"
              className="p-2 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>Cấp tài khoản GV</span>
            </button>
          </div>
        </div>

        {/* Bảng danh sách Giáo viên & Hạn mức */}
        <div className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-visible">
          <div className="overflow-x-auto xl:overflow-visible">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b-2 border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-5 border-r border-slate-200">Giáo viên &amp; Định danh</th>
                  <th className="py-3.5 px-4 w-36 whitespace-nowrap border-r border-slate-200">Trạng thái</th>
                  <th className="py-3.5 px-4 w-[340px] whitespace-nowrap border-r border-slate-200">Đã dùng / Hạn mức (Quota)</th>
                  <th className="py-3.5 px-5 w-36 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={4} className="py-16 text-center text-slate-400">
                      Đang tải danh sách giáo viên...
                    </td>
                  </tr>
                ) : filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-16 text-center text-slate-400">
                      Không tìm thấy tài khoản nào phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((acc) => (
                    <tr key={acc.MaNguoiDung} className="hover:bg-slate-50/80 transition-colors">
                      {/* Cột 1: Thông tin định danh */}
                      <td className="py-4 px-5 align-top border-r border-slate-200">
                        <div className="font-bold text-slate-900 text-sm">{acc.HoTen}</div>
                        <div className="text-xs font-mono text-blue-600 mt-0.5">@{acc.TenDangNhap}</div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                          {acc.Email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              {acc.Email}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            Đăng ký: {formatDate(acc.NgayTao)}
                          </span>
                        </div>
                      </td>

                      {/* Cột 2: Trạng thái */}
                      <td className="py-4 px-4 align-top border-r border-slate-200">
                        <StatusBadge status={acc.TrangThaiTaiKhoan} />
                      </td>

                      {/* Cột 3: Mức sử dụng / Hạn mức */}
                      <td className="py-4 px-4 align-top border-r border-slate-200">
                        <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                          <QuotaBar
                            label="Lớp học"
                            used={acc.da_dung_lop || 0}
                            limit={acc.GioiHanLop || 10}
                          />
                          <QuotaBar
                            label="Câu hỏi"
                            used={acc.da_dung_cau_hoi || 0}
                            limit={acc.GioiHanCauHoi || 500}
                          />
                          <QuotaBar
                            label="Chấm/tháng"
                            used={acc.da_dung_luot_cham_thang || 0}
                            limit={acc.GioiHanLuotChamThang || 1000}
                          />
                        </div>
                      </td>

                      {/* Cột 4: Menu dấu 3 chấm */}
                      <td className="py-4 px-5 align-top text-right">
                        <div className="relative inline-block text-left account-action-menu">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((prev) =>
                                prev === acc.MaNguoiDung ? null : acc.MaNguoiDung
                              )
                            }
                            aria-label="Thao tác tài khoản"
                            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition-colors"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {openMenuId === acc.MaNguoiDung && (
                            <div className="absolute right-0 mt-1.5 w-52 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-30 text-left">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  openQuotaModal(acc);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2.5 transition-colors"
                              >
                                <Sliders className="w-4 h-4 text-indigo-600" />
                                <span>Điều chỉnh hạn mức</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  openResetPasswordModal(acc);
                                }}
                                className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-800 flex items-center gap-2.5 transition-colors"
                              >
                                <KeyRound className="w-4 h-4 text-amber-600" />
                                <span>Đặt lại mật khẩu</span>
                              </button>

                              <div className="my-1 border-t border-slate-100" />

                              {acc.TrangThaiTaiKhoan === 'CHO_DUYET' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      openApproveModal(acc);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 transition-colors"
                                  >
                                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                                    <span>Duyệt &amp; Kích hoạt</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      openRejectModal(acc);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                                  >
                                    <XCircle className="w-4 h-4 text-rose-600" />
                                    <span>Từ chối tài khoản</span>
                                  </button>
                                </>
                              )}

                              {acc.TrangThaiTaiKhoan === 'DA_KICH_HOAT' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    openLockModal(acc);
                                  }}
                                  className="w-full px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                                >
                                  <Lock className="w-4 h-4 text-rose-600" />
                                  <span>Khóa tài khoản</span>
                                </button>
                              )}

                              {(acc.TrangThaiTaiKhoan === 'BI_KHOA' ||
                                acc.TrangThaiTaiKhoan === 'BI_TU_CHOI') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      openUnlockModal(acc);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 transition-colors"
                                  >
                                    <Unlock className="w-4 h-4 text-emerald-600" />
                                    <span>Mở khóa tài khoản</span>
                                  </button>
                                )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 1. Confirm Modal (Duyệt / Từ chối / Khóa / Mở khóa) */}
      <ConfirmModal
        isOpen={modalState.isOpen}
        title={modalState.title}
        message={modalState.message}
        confirmText={modalState.confirmText}
        confirmType={modalState.confirmType}
        requireReason={modalState.requireReason}
        reasonPlaceholder={modalState.reasonPlaceholder}
        isLoading={modalState.isLoading}
        onConfirm={handleConfirmAction}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* 2. Modal Cấu hình Hạn mức (Quota) */}
      {quotaModal.isOpen && quotaModal.account && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Thiết lập Hạn mức (Quota)</h3>
                  <p className="text-xs text-slate-500">
                    {quotaModal.account.HoTen} (@{quotaModal.account.TenDangNhap})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setQuotaModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuota} className="p-5 space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
                  Chọn nhanh gói hạn mức:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {QUOTA_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setQuotaModal((prev) => ({
                          ...prev,
                          gioi_han_lop: preset.gioi_han_lop,
                          gioi_han_cau_hoi: preset.gioi_han_cau_hoi,
                          gioi_han_luot_cham_thang: preset.gioi_han_luot_cham_thang,
                        }))
                      }
                      className="p-2.5 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-left transition-all"
                    >
                      <div className="text-xs font-bold text-slate-800">{preset.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {preset.gioi_han_lop} lớp • {preset.gioi_han_luot_cham_thang} bài/th
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số lớp tối đa
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={quotaModal.gioi_han_lop}
                    onChange={(e) => setQuotaModal((prev) => ({ ...prev, gioi_han_lop: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="text-[11px] text-slate-400 mt-1">
                    Đang dùng: {quotaModal.account.da_dung_lop || 0}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngân hàng câu hỏi
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    required
                    value={quotaModal.gioi_han_cau_hoi}
                    onChange={(e) => setQuotaModal((prev) => ({ ...prev, gioi_han_cau_hoi: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="text-[11px] text-slate-400 mt-1">
                    Đang dùng: {quotaModal.account.da_dung_cau_hoi || 0}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lượt chấm / tháng
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={500000}
                    required
                    value={quotaModal.gioi_han_luot_cham_thang}
                    onChange={(e) =>
                      setQuotaModal((prev) => ({ ...prev, gioi_han_luot_cham_thang: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="text-[11px] text-slate-400 mt-1">
                    Tháng này: {quotaModal.account.da_dung_luot_cham_thang || 0}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuotaModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={quotaModal.isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-60"
                >
                  {quotaModal.isSaving ? 'Đang lưu...' : 'Lưu hạn mức'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Modal Đặt lại mật khẩu / Hỗ trợ đăng nhập */}
      {resetModal.isOpen && resetModal.account && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Đặt lại Mật khẩu</h3>
                  <p className="text-xs text-slate-500">
                    {resetModal.account.HoTen} (@{resetModal.account.TenDangNhap})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setResetModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {resetModal.resultPassword ? (
              <div className="p-5 space-y-4">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="text-xs font-bold text-emerald-800">
                    Đã cấp mật khẩu tạm thời thành công!
                  </div>
                  <div className="text-xs text-slate-700 space-y-1 bg-white p-3 rounded-xl border border-emerald-100 font-mono">
                    <div>Tài khoản: <strong>{resetModal.account.TenDangNhap}</strong></div>
                    <div>Mật khẩu mới: <strong className="text-emerald-700 text-sm">{resetModal.resultPassword}</strong></div>
                  </div>
                  <p className="text-[11px] text-emerald-700">
                    Hãy sao chép thông tin trên gửi cho giáo viên. Giáo viên có thể tự đổi lại mật khẩu sau khi đăng nhập.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={copyTempCredentials}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{resetModal.copied ? 'Đã sao chép!' : 'Sao chép gửi GV'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetModal((prev) => ({ ...prev, isOpen: false }))}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu mới (bỏ trống để tự sinh ngẫu nhiên 8 ký tự)
                  </label>
                  <input
                    type="text"
                    placeholder="VD: Gv@123456 (hoặc để trống)"
                    value={resetModal.customPassword}
                    onChange={(e) =>
                      setResetModal((prev) => ({ ...prev, customPassword: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setResetModal((prev) => ({ ...prev, isOpen: false }))}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={resetModal.isSaving}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm disabled:opacity-60"
                  >
                    {resetModal.isSaving ? 'Đang xử lý...' : 'Cấp lại mật khẩu'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 4. Modal Admin Cấp tài khoản Giáo viên mới */}
      {createModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Cấp Tài khoản Giáo viên mới</h3>
                  <p className="text-xs text-slate-500">
                    Tài khoản sẽ được kích hoạt ngay kèm hạn mức tài nguyên ban đầu
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCreateModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="p-5 space-y-3.5">
              {createModal.formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {createModal.formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên giáo viên *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Nguyễn Thị Lan"
                  value={createModal.ho_ten}
                  onChange={(e) => setCreateModal((prev) => ({ ...prev, ho_ten: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên đăng nhập *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="lannguyen_gv"
                    value={createModal.ten_dang_nhap}
                    onChange={(e) =>
                      setCreateModal((prev) => ({ ...prev, ten_dang_nhap: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu ban đầu *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Tối thiểu 6 ký tự"
                    value={createModal.mat_khau}
                    onChange={(e) =>
                      setCreateModal((prev) => ({ ...prev, mat_khau: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email liên hệ (tùy chọn)
                </label>
                <input
                  type="email"
                  placeholder="gv@truong.edu.vn"
                  value={createModal.email}
                  onChange={(e) => setCreateModal((prev) => ({ ...prev, email: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hạn mức Lớp
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={createModal.gioi_han_lop}
                    onChange={(e) =>
                      setCreateModal((prev) => ({ ...prev, gioi_han_lop: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hạn mức Câu hỏi
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={createModal.gioi_han_cau_hoi}
                    onChange={(e) =>
                      setCreateModal((prev) => ({ ...prev, gioi_han_cau_hoi: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Chấm / tháng
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={createModal.gioi_han_luot_cham_thang}
                    onChange={(e) =>
                      setCreateModal((prev) => ({
                        ...prev,
                        gioi_han_luot_cham_thang: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreateModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createModal.isSaving}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-60"
                >
                  {createModal.isSaving ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
