import React from 'react';
import {
  Check,
  Pencil,
  Trash2,
  Tag,
  FolderOpen,
} from 'lucide-react';
import { RichText } from './RichText';

const MUC_DO_CONFIG = {
  NHAN_BIET: { label: 'Nhận biết', color: 'bg-sky-50 text-sky-700 border-sky-200' },
  THONG_HIEU: { label: 'Thông hiểu', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  VAN_DUNG: { label: 'Vận dụng', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  VAN_DUNG_CAO: { label: 'Vận dụng cao', color: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const QuestionCard = ({
  question,
  currentUser,
  onEdit,
  onDelete,
}) => {
  const mucDo = MUC_DO_CONFIG[question.MucDoNhanThuc] || { label: question.MucDoNhanThuc, color: 'bg-slate-100' };

  const isAdmin = currentUser?.VaiTro === 'QUAN_TRI';
  const isOwner = currentUser && currentUser.MaNguoiDung === question.MaNguoiTao;
  const canEdit = isAdmin || isOwner;

  return (
    <div className="bg-white rounded-2xl border border-slate-300 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4">
      {/* 1. Header: Mã câu, Mức độ nhận thức, Số lần sử dụng */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
              #{question.MaCauHoiNH}
            </span>
            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${mucDo.color}`}>
              {mucDo.label}
            </span>
          </div>

          <span className="text-xs text-slate-500">
            Đã dùng: <strong className="text-slate-700 font-semibold">{question.SoLanSuDung}</strong> lần
          </span>
        </div>

        {/* 2. Khối lớp, Chủ đề & Nội dung câu hỏi */}
        {(question.ten_khoi_lop || question.ten_chu_de) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {question.ten_khoi_lop && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-[11px]">
                {question.ten_khoi_lop}
              </span>
            )}
            {question.ten_chu_de && (
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
                <span>{question.ten_chu_de}</span>
              </span>
            )}
          </div>
        )}

        <div className="mt-2 text-slate-900 font-medium text-sm sm:text-base leading-relaxed">
          <RichText text={question.NoiDung} />
        </div>

        {/* Từ khóa (Tags) */}
        {question.tu_khoa && question.tu_khoa.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Tag className="w-3 h-3 text-slate-400" />
            {question.tu_khoa.map((tag, idx) => (
              <span
                key={idx}
                className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Ảnh đính kèm (nếu có) */}
        {question.tep_dinh_kem && question.tep_dinh_kem.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {question.tep_dinh_kem.map((att, idx) => (
              <img
                key={idx}
                src={att.DuongDanTep}
                alt={`Minh họa ${idx + 1}`}
                className="max-h-48 rounded-xl border border-slate-200 object-contain"
              />
            ))}
          </div>
        )}

        {/* 3. Lưới 4 phương án lựa chọn (A, B, C, D) */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {question.lua_chon && question.lua_chon.map((opt, idx) => {
            const letter = String.fromCharCode(65 + idx);
            const isCorrect = opt.LaDapAnDung;

            return (
              <div
                key={opt.MaLuaChon || idx}
                className={`p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 transition-colors ${isCorrect
                  ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 font-semibold'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${isCorrect ? 'bg-emerald-600 text-white shadow-sm' : 'bg-slate-200 text-slate-700'
                    }`}
                >
                  {letter}
                </span>
                <span className="flex-1 mt-0.5"><RichText text={opt.NoiDungLuaChon} /></span>
                {isCorrect && (
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Footer: Nút thao tác Sửa / Xóa */}
      {canEdit && (
        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            onClick={() => onEdit && onEdit(question)}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            title="Chỉnh sửa câu hỏi"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Sửa</span>
          </button>
          <button
            onClick={() => onDelete && onDelete(question)}
            disabled={question.SoLanSuDung > 0}
            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            title={
              question.SoLanSuDung > 0
                ? 'Không thể xóa câu hỏi đã sử dụng trong đề thi'
                : 'Xóa câu hỏi'
            }
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa</span>
          </button>
        </div>
      )}
    </div>
  );
};
