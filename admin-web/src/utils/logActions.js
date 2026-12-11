export const ACTION_MAP = {
  DANG_NHAP: {
    label: 'Đăng nhập',
    bg: 'bg-blue-50 text-blue-700 border-blue-400',
  },
  DANG_NHAP_THAT_BAI: {
    label: 'Đăng nhập thất bại',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  DANG_XUAT: {
    label: 'Đăng xuất',
    bg: 'bg-slate-100 text-slate-700 border-slate-400',
  },
  DANG_KY_TAI_KHOAN: {
    label: 'Đăng ký tài khoản',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-400',
  },
  PHE_DUYET_TAI_KHOAN: {
    label: 'Phê duyệt tài khoản',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-400',
  },
  TU_CHOI_TAI_KHOAN: {
    label: 'Từ chối tài khoản',
    bg: 'bg-amber-50 text-amber-700 border-amber-400',
  },
  KHOA_TAI_KHOAN: {
    label: 'Khóa tài khoản',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  MO_KHOA_TAI_KHOAN: {
    label: 'Mở khóa tài khoản',
    bg: 'bg-indigo-50 text-indigo-700 border-indigo-400',
  },
  TAO_TAI_KHOAN_BOI_ADMIN: {
    label: 'Admin tạo tài khoản',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-400',
  },
  DAT_LAI_MAT_KHAU: {
    label: 'Đặt lại mật khẩu',
    bg: 'bg-amber-50 text-amber-700 border-amber-400',
  },
  CAP_NHAT_HAN_MUC: {
    label: 'Cập nhật hạn mức',
    bg: 'bg-indigo-50 text-indigo-700 border-indigo-400',
  },
  PHAN_CONG_DUYET_MON: {
    label: 'Phân công duyệt môn',
    bg: 'bg-purple-50 text-purple-700 border-purple-400',
  },
  PHAN_CONG_MON: {
    label: 'Phân công duyệt môn',
    bg: 'bg-purple-50 text-purple-700 border-purple-400',
  },
  DUYET_CAU_HOI: {
    label: 'Duyệt câu hỏi',
    bg: 'bg-teal-50 text-teal-700 border-teal-400',
  },
  TU_CHOI_CAU_HOI: {
    label: 'Từ chối câu hỏi',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  THEM_DANH_MUC: {
    label: 'Thêm danh mục',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-400',
  },
  SUA_DANH_MUC: {
    label: 'Sửa danh mục',
    bg: 'bg-amber-50 text-amber-700 border-amber-400',
  },
  XOA_DANH_MUC: {
    label: 'Xóa danh mục',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  THEM_CHU_DE: {
    label: 'Thêm chủ đề',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-400',
  },
  SUA_CHU_DE: {
    label: 'Sửa chủ đề',
    bg: 'bg-amber-50 text-amber-700 border-amber-400',
  },
  XOA_CHU_DE: {
    label: 'Xóa chủ đề',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  THEM_MAU_PHIEU_OMR: {
    label: 'Thêm mẫu phiếu OMR',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-400',
  },
  CAP_NHAT_MAU_PHIEU_OMR: {
    label: 'Cập nhật mẫu phiếu OMR',
    bg: 'bg-amber-50 text-amber-700 border-amber-400',
  },
  XOA_MAU_PHIEU_OMR: {
    label: 'Xóa mẫu phiếu OMR',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  GUI_THONG_BAO_HE_THONG: {
    label: 'Gửi thông báo hệ thống',
    bg: 'bg-blue-50 text-blue-700 border-blue-400',
  },
  BAO_LOI_OMR: {
    label: 'Báo lỗi chấm OMR',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  CAP_NHAT_CAU_HINH_HE_THONG: {
    label: 'Cập nhật cấu hình hệ thống',
    bg: 'bg-indigo-50 text-indigo-700 border-indigo-400',
  },
  ADMIN_XOA_LOP_HOC: {
    label: 'Admin xóa lớp học',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
  ADMIN_SUA_LOP_HOC: {
    label: 'Admin sửa lớp học',
    bg: 'bg-amber-50 text-amber-700 border-amber-400',
  },
  ADMIN_XOA_BAI_CHAM: {
    label: 'Admin xóa phiếu chấm',
    bg: 'bg-rose-50 text-rose-700 border-rose-400',
  },
};

export const getActionMeta = (actionCode) => {
  if (!actionCode) {
    return {
      label: 'Thao tác hệ thống',
      bg: 'bg-slate-100 text-slate-700 border-slate-400',
    };
  }
  if (ACTION_MAP[actionCode]) {
    return ACTION_MAP[actionCode];
  }
  const formatted = actionCode
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .join(' ');
  const label = formatted
    ? formatted.charAt(0).toUpperCase() + formatted.slice(1)
    : actionCode;
  return {
    label,
    bg: 'bg-slate-100 text-slate-700 border-slate-400',
  };
};

