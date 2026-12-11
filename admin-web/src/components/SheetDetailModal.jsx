import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Save,
  Image as ImageIcon,
  UserCheck,
  FileSpreadsheet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { chambaiApi, getSheetImageUrl } from '../api/chambaiApi';
import { dethiApi } from '../api/dethiApi';
import { lophocApi } from '../api/lophocApi';
import { supportApi } from '../api/supportApi';

const OPTIONS = ['A', 'B', 'C', 'D'];

export const SheetDetailModal = ({
  isOpen,
  maPhieu,
  onUpdated,
  onNext,
  hasNext = false,
  onClose,
}) => {
  const [sheet, setSheet] = useState(null);
  const [students, setStudents] = useState([]);
  const [maDeList, setMaDeList] = useState([]);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedMaDeId, setSelectedMaDeId] = useState('');
  const [editedAnswers, setEditedAnswers] = useState({}); // { MaDeThiCauHoi: 'A' | 'B' | 'C' | 'D' | null }

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [imgZoom, setImgZoom] = useState(1);
  const [error, setError] = useState('');
  const [allSheets, setAllSheets] = useState([]); // các phiếu cùng đề + lớp, để biết ai đã có bài
  const [studentFilter, setStudentFilter] = useState('');
  const [showMissing, setShowMissing] = useState(false);

  useEffect(() => {
    if (!isOpen || !maPhieu) return;
    loadDetail();
  }, [isOpen, maPhieu]);

  const loadDetail = async () => {
    try {
      setIsLoading(true);
      setError('');
      setImgError(false);
      setImgZoom(1);

      const detail = await chambaiApi.getSheetDetail(maPhieu);
      setSheet(detail);
      setSelectedStudentId(detail.MaHocSinh ? String(detail.MaHocSinh) : '');
      setSelectedMaDeId(detail.MaMaDe ? String(detail.MaMaDe) : '');
      setEditedAnswers({});

      // Nạp song song danh sách mã đề của đề thi và danh sách học sinh của lớp (nếu có)
      const promises = [
        detail.MaDeThi ? dethiApi.getExamDetail(detail.MaDeThi).catch(() => null) : Promise.resolve(null),
        detail.MaLop ? lophocApi.getClassDetail(detail.MaLop).catch(() => null) : Promise.resolve(null),
      ];
      const [examDetail, classDetail] = await Promise.all(promises);
      setMaDeList(examDetail?.ma_de_list || []);
      setStudents(classDetail?.hoc_sinh || classDetail?.hoc_sinh_list || []);
      setStudentFilter('');

      if (detail.MaLop) {
        const sameClassSheets = await chambaiApi
          .getSheets({ ma_de_thi: detail.MaDeThi, ma_lop: detail.MaLop, limit: 200 })
          .catch(() => []);
        setAllSheets(sameClassSheets || []);
      } else {
        setAllSheets([]);
      }
    } catch (err) {
      setError(err.message || 'Không thể tải chi tiết phiếu trả lời.');
    } finally {
      setIsLoading(false);
    }
  };

  const sortedDetails = useMemo(() => {
    if (!sheet?.chi_tiet_bai_lam) return [];
    return [...sheet.chi_tiet_bai_lam].sort(
      (a, b) => (a.SoThuTuMoi || 0) - (b.SoThuTuMoi || 0)
    );
  }, [sheet]);

  // Học sinh nào đã có phiếu (không tính phiếu đang xem): { MaHocSinh: MaPhieu }
  const assignedMap = useMemo(() => {
    const map = {};
    allSheets.forEach((s) => {
      if (s.MaHocSinh && s.MaPhieu !== maPhieu) map[s.MaHocSinh] = s.MaPhieu;
    });
    return map;
  }, [allSheets, maPhieu]);

  // Học sinh trong lớp chưa có bài (tính cả lựa chọn đang chọn ở phiếu này)
  const missingStudents = useMemo(() => {
    return students.filter(
      (st) => !assignedMap[st.MaHocSinh] && String(st.MaHocSinh) !== selectedStudentId
    );
  }, [students, assignedMap, selectedStudentId]);

  const filteredStudents = useMemo(() => {
    const kw = studentFilter.trim().toLowerCase();
    if (!kw) return students;
    return students.filter(
      (st) =>
        (st.HoTen || '').toLowerCase().includes(kw) ||
        (st.SoBaoDanh || '').toLowerCase().includes(kw) ||
        String(st.MaHocSinh) === selectedStudentId
    );
  }, [students, studentFilter, selectedStudentId]);

  if (!isOpen) return null;

  const isLocked = sheet?.TrangThai === 'DA_LUU';
  const hasPendingEdits =
    Object.keys(editedAnswers).length > 0 ||
    String(sheet?.MaHocSinh || '') !== selectedStudentId ||
    String(sheet?.MaMaDe || '') !== selectedMaDeId;

  const handleToggleAnswer = (maDeThiCauHoi, val) => {
    if (isLocked) return;
    setEditedAnswers((prev) => ({
      ...prev,
      [maDeThiCauHoi]: val,
    }));
  };

  const handleSaveManual = async (goNext = false) => {
    if (!sheet) return;
    try {
      setIsSaving(true);
      setError('');
      const dapAnDieuChinh = Object.entries(editedAnswers).map(([k, v]) => ({
        MaDeThiCauHoi: Number(k),
        DapAnMoi: v,
      }));
      const updated = await chambaiApi.updateSheetManual(sheet.MaPhieu, {
        MaHocSinh: selectedStudentId ? Number(selectedStudentId) : null,
        MaMaDe: selectedMaDeId ? Number(selectedMaDeId) : null,
        dap_an_dieu_chinh: dapAnDieuChinh,
      });
      setSheet(updated);
      setEditedAnswers({});
      onUpdated && onUpdated(`Đã lưu chỉnh sửa và tính lại điểm cho Phiếu #${sheet.MaPhieu}!`, updated);
      if (goNext === true && onNext) onNext();
    } catch (err) {
      setError(err.message || 'Không thể lưu chỉnh sửa.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLockResult = async () => {
    if (!sheet) return;
    try {
      setIsSaving(true);
      setError('');
      await chambaiApi.lockSheet(sheet.MaPhieu);
      const lockedDetail = await chambaiApi.getSheetDetail(sheet.MaPhieu);
      setSheet(lockedDetail);
      onUpdated && onUpdated(`Đã chốt lưu kết quả chính thức cho Phiếu #${sheet.MaPhieu}!`, lockedDetail);
    } catch (err) {
      setError(err.message || 'Không thể chốt lưu phiếu.');
    } finally {
      setIsSaving(false);
    }
  };

  const imageUrl = getSheetImageUrl(sheet?.DuongDanAnhGoc);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-6xl w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Chi tiết Phiếu chấm #{maPhieu}
              </h3>
              {sheet?.TrangThai === 'DA_LUU' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <Lock className="w-3 h-3" /> Đã chốt lưu
                </span>
              )}
              {sheet?.TrangThai === 'CAN_XEM_LAI' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                  <AlertTriangle className="w-3 h-3" /> Cần xem lại
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {sheet?.TenDeThi || `Đề #${sheet?.MaDeThi || '...'}`}
              {sheet?.TenLop ? ` • Lớp ${sheet.TenLop}` : ''}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {isLoading ? (
          <div className="py-24 text-center text-slate-400 text-sm">
            Đang tải chi tiết bài làm...
          </div>
        ) : (
          <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto flex-1">
            {/* CỘT TRÁI: ẢNH PHIẾU + THÔNG TIN + ĐIỂM */}
            <div className="lg:col-span-5 space-y-4">
              {/* Thẻ điểm tổng hợp */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-300 font-medium">Điểm số hiện tại</div>
                  <div className="text-3xl font-extrabold mt-0.5">
                    {sheet?.ket_qua ? Number(sheet.ket_qua.Diem).toFixed(2) : '0.00'}
                    <span className="text-sm font-normal text-slate-400 ml-1">/ 10</span>
                  </div>
                  {sheet?.ket_qua?.DaChinhSuaThuCong && (
                    <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                      Đã chỉnh sửa thủ công
                    </span>
                  )}
                </div>

                <div className="text-right text-xs space-y-1">
                  <div className="text-emerald-400 font-semibold">
                    Đúng: {sheet?.ket_qua?.SoCauDung ?? 0} câu
                  </div>
                  <div className="text-rose-400 font-semibold">
                    Sai: {sheet?.ket_qua?.SoCauSai ?? 0} câu
                  </div>
                  <div className="text-slate-400">
                    Bỏ trống: {sheet?.ket_qua?.SoCauBoTrong ?? 0} câu
                  </div>
                </div>
              </div>

              {/* Gán Học sinh & Mã đề */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                    <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                    Học sinh (SBD)
                  </label>
                  {students.length > 0 ? (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={studentFilter}
                        disabled={isLocked}
                        onChange={(e) => setStudentFilter(e.target.value)}
                        placeholder="Gõ tên hoặc SBD để tìm nhanh..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                      />
                      <select
                        value={selectedStudentId}
                        disabled={isLocked}
                        onChange={(e) => setSelectedStudentId(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl disabled:opacity-60"
                      >
                        <option value="">-- Chưa xác định học sinh --</option>
                        {filteredStudents.map((st) => (
                          <option key={st.MaHocSinh} value={st.MaHocSinh}>
                            {st.SoBaoDanh ? `[${st.SoBaoDanh}] ` : ''}{st.HoTen}
                            {assignedMap[st.MaHocSinh] ? ` — đã có bài (Phiếu #${assignedMap[st.MaHocSinh]})` : ''}
                          </option>
                        ))}
                      </select>
                      {selectedStudentId && assignedMap[selectedStudentId] && (
                        <div className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                          Học sinh này đã có Phiếu #{assignedMap[selectedStudentId]}. Hãy kiểm tra xem có chọn nhầm hoặc quét trùng không.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-600 bg-white px-3 py-2 rounded-xl border border-slate-200">
                      {sheet?.TenHocSinh
                        ? `${sheet.TenHocSinh} (SBD: ${sheet.SoBaoDanh || 'N/A'})`
                        : 'Chưa khớp học sinh (cần chọn lớp có học sinh)'}
                    </div>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
                    Mã đề thi
                  </label>
                  <select
                    value={selectedMaDeId}
                    disabled={isLocked}
                    onChange={(e) => setSelectedMaDeId(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl disabled:opacity-60"
                  >
                    <option value="">-- Chưa xác định mã đề --</option>
                    {maDeList.map((md) => (
                      <option key={md.MaMaDe} value={md.MaMaDe}>
                        Mã đề {md.SoHieuMaDe}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Học sinh trong lớp chưa có bài (tránh bỏ sót) */}
              {students.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowMissing((v) => !v)}
                    className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <span>
                      Học sinh chưa có bài:{' '}
                      <strong className={missingStudents.length > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                        {missingStudents.length}/{students.length}
                      </strong>
                    </span>
                    <span className="text-slate-400">{showMissing ? 'Ẩn' : 'Xem'}</span>
                  </button>
                  {showMissing && (
                    <div className="px-3.5 pb-3 max-h-40 overflow-y-auto">
                      {missingStudents.length === 0 ? (
                        <div className="text-xs text-emerald-700">Tất cả học sinh trong lớp đều đã có bài.</div>
                      ) : (
                        <ul className="text-xs text-slate-600 space-y-0.5">
                          {missingStudents.map((st) => (
                            <li key={st.MaHocSinh}>
                              {st.SoBaoDanh ? `[${st.SoBaoDanh}] ` : ''}{st.HoTen}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Ảnh phiếu bài làm gốc */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                <div className="px-3.5 py-2 border-b border-slate-200 flex items-center justify-between bg-white">
                  <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                    Ảnh phiếu gốc đã chụp
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setImgZoom((z) => Math.max(0.8, z - 0.25))}
                      className="p-1 rounded hover:bg-slate-100 text-slate-600"
                      title="Thu nhỏ"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImgZoom((z) => Math.min(2.5, z + 0.25))}
                      className="p-1 rounded hover:bg-slate-100 text-slate-600"
                      title="Phóng to"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3 max-h-[340px] overflow-auto flex items-center justify-center bg-slate-100">
                  {imageUrl && !imgError ? (
                    <img
                      src={imageUrl}
                      alt={`Phiếu #${maPhieu}`}
                      onError={() => setImgError(true)}
                      style={{ transform: `scale(${imgZoom})`, transformOrigin: 'top center' }}
                      className="max-w-full rounded-lg shadow transition-transform"
                    />
                  ) : (
                    <div className="py-12 text-center text-xs text-slate-400 space-y-1">
                      <ImageIcon className="w-8 h-8 mx-auto text-slate-300" />
                      <div>Chưa có tệp ảnh lưu cục bộ cho phiếu này</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {sheet?.DuongDanAnhGoc || ''}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* CỘT PHẢI: CHI TIẾT TỪNG CÂU & SỬA TAY */}
            <div className="lg:col-span-7 flex flex-col">
              {error && (
                <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between mb-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Chi tiết bài làm từng câu ({sortedDetails.length} câu)
                </h4>
                {!isLocked && (
                  <span className="text-[11px] text-slate-500">
                    Nhấp trực tiếp A / B / C / D để sửa đáp án tô bị mờ
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1 max-h-[540px]">
                {sortedDetails.map((item, idx) => {
                  const stt = item.SoThuTuMoi || idx + 1;
                  const currentVal =
                    item.MaDeThiCauHoi in editedAnswers
                      ? editedAnswers[item.MaDeThiCauHoi]
                      : item.DapAnDaChon;
                  const isCorrect = currentVal && item.DapAnDung && currentVal === item.DapAnDung;
                  const isWrong = currentVal && item.DapAnDung && currentVal !== item.DapAnDung;

                  return (
                    <div
                      key={item.MaChiTiet}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        item.CoBatThuong
                          ? 'bg-amber-50/70 border-amber-300'
                          : isCorrect
                            ? 'bg-emerald-50/50 border-emerald-200'
                            : isWrong
                              ? 'bg-rose-50/50 border-rose-200'
                              : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800">Câu {stt}</span>
                          {item.CoBatThuong && (
                            <span
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800"
                              title={`Độ tin cậy OMR: ${Math.round((item.DoTinCay || 0) * 100)}%`}
                            >
                              Bất thường ({Math.round((item.DoTinCay || 0) * 100)}%)
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600">
                          Đáp án đúng:{' '}
                          <strong className="text-emerald-700">{item.DapAnDung || '?'}</strong>
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {OPTIONS.map((opt) => {
                          const selected = currentVal === opt;
                          const isKey = item.DapAnDung === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={isLocked}
                              onClick={() => handleToggleAnswer(item.MaDeThiCauHoi, opt)}
                              className={`flex-1 py-1 rounded-lg text-xs font-bold border transition-all ${
                                selected
                                  ? isKey
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-rose-600 text-white border-rose-600'
                                  : isKey
                                    ? 'bg-white text-emerald-700 border-emerald-400'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              } disabled:cursor-default`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => handleToggleAnswer(item.MaDeThiCauHoi, null)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                            !currentVal
                              ? 'bg-slate-700 text-white border-slate-700'
                              : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                          } disabled:cursor-default`}
                          title="Đặt là bỏ trống"
                        >
                          Trống
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100 shrink-0">
          <div className="text-xs text-slate-500">
            {isLocked
              ? 'Phiếu này đã được chốt lưu chính thức và không thể chỉnh sửa.'
              : 'Sau khi sửa tay đáp án hoặc gán SBD/Mã đề, bấm Lưu để hệ thống tự tính lại điểm.'}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                const desc = window.prompt(
                  `Mô tả ngắn lỗi nhận diện OMR trên phiếu #${sheet?.MaPhieu} (VD: Đọc nhầm câu 12, không nhận được SBD...):`
                );
                if (!desc || !desc.trim()) return;
                try {
                  await supportApi.reportOmrError({
                    MaPhieu: sheet.MaPhieu,
                    MoTaLoi: desc.trim(),
                  });
                  alert('Đã gửi báo lỗi OMR tới Quản trị viên hệ thống!');
                } catch (err) {
                  alert(err.message || 'Không thể gửi báo lỗi.');
                }
              }}
              className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors"
            >
              Báo lỗi OMR cho Admin
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              Đóng
            </button>

            {!isLocked && (
              <>
                <button
                  type="button"
                  onClick={() => handleSaveManual(false)}
                  disabled={isSaving || !hasPendingEdits}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl text-white bg-blue-600 hover:bg-blue-700 shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Đang lưu...' : 'Lưu sửa & Tính điểm'}</span>
                </button>

                {hasNext && (
                  <button
                    type="button"
                    onClick={() => handleSaveManual(true)}
                    disabled={isSaving || !hasPendingEdits}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all"
                  >
                    <span>Lưu &amp; phiếu tiếp theo →</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLockResult}
                  disabled={isSaving || hasPendingEdits || !sheet?.MaHocSinh || !sheet?.MaMaDe}
                  title={
                    hasPendingEdits
                      ? 'Hãy lưu các thay đổi trước khi chốt'
                      : !sheet?.MaHocSinh || !sheet?.MaMaDe
                        ? 'Cần gán đủ Học sinh và Mã đề trước khi chốt'
                        : 'Chốt lưu kết quả chính thức'
                  }
                  className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm inline-flex items-center gap-1.5 disabled:opacity-50 transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Chốt lưu (DA_LUU)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

