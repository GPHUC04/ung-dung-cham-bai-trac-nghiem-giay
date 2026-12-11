import React, { useState } from 'react';
import { CheckCircle2, XCircle, AlertCircle, X } from 'lucide-react';

export const ReviewQuestionModal = ({
  isOpen,
  question,
  actionType, // 'APPROVE' | 'REJECT'
  isLoading,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState('');

  if (!isOpen || !question) return null;

  const isApprove = actionType === 'APPROVE';

  const handleConfirm = () => {
    onConfirm({
      TrangThaiDuyet: isApprove ? 'DA_DUYET' : 'TU_CHOI',
      LyDoTuChoi: isApprove ? null : reason.trim(),
    });
    setReason('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                isApprove ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'
              }`}
            >
              {isApprove ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {isApprove ? 'Duyệt câu hỏi vào Kho chung' : 'Từ chối câu hỏi đề xuất'}
              </h3>
              <p className="text-xs text-slate-500 font-mono">Mã câu hỏi: #{question.MaCauHoiNH}</p>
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
        <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto">
          {/* Tóm tắt câu hỏi */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1">
            <span className="font-semibold text-slate-500 uppercase tracking-wider text-[10px]">Nội dung xem trước:</span>
            <p className="font-medium line-clamp-3 text-slate-900">{question.NoiDung}</p>
          </div>

          {isApprove ? (
            <p className="text-sm text-slate-600">
              Bạn đang xác nhận câu hỏi này <strong>đã đạt chuẩn kiến thức chuyên môn</strong> và sẵn sàng để tất cả giáo viên trong trường sử dụng để tạo đề thi.
            </p>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Lý do từ chối <span className="text-rose-500">* (Bắt buộc)</span>
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập nhận xét / lỗi sai để giáo viên biết và chỉnh sửa lại (VD: Thiếu điều kiện ẩn, đáp án chưa chính xác...)"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent resize-none"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isLoading || (!isApprove && !reason.trim())}
            className={`px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-xl text-white shadow-sm flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50 ${
              isApprove ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {isLoading ? (
              <span>Đang xử lý...</span>
            ) : isApprove ? (
              <span>Xác nhận Duyệt</span>
            ) : (
              <span>Xác nhận Từ chối</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

