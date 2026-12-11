import React, { useEffect, useMemo, useState } from 'react';
import { X, Printer, Scissors, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import { chambaiApi } from '../api/chambaiApi';

const chunkArray = (arr, size) => {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
};

export const PrintScoreCardsModal = ({
  isOpen,
  onClose,
  maDeThi = '',
  maLop = '',
  trangThai = '',
  exams = [],
  classes = [],
}) => {
  const [selectedExamId, setSelectedExamId] = useState(maDeThi || '');
  const [selectedClassId, setSelectedClassId] = useState(maLop || '');
  const [cardsPerPage, setCardsPerPage] = useState(4); // 4 phiếu/A4 (2x2) hoặc 2 phiếu/A4 (1x2)
  const [onlyWrongAnswers, setOnlyWrongAnswers] = useState(false);

  const [cards, setCards] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedExamId(maDeThi || (exams[0]?.MaDeThi ? String(exams[0].MaDeThi) : ''));
    setSelectedClassId(maLop || '');
  }, [isOpen, maDeThi, maLop]);

  useEffect(() => {
    if (!isOpen) return;
    fetchCards();
  }, [isOpen, selectedExamId, selectedClassId, trangThai]);

  const fetchCards = async () => {
    try {
      setIsLoading(true);
      setError('');
      const params = { limit: 150 };
      if (selectedExamId) params.ma_de_thi = selectedExamId;
      if (selectedClassId) params.ma_lop = selectedClassId;
      if (trangThai) params.trang_thai = trangThai;
      const data = await chambaiApi.getScoreCards(params);
      setCards(data || []);
    } catch (err) {
      setError(err.message || 'Không thể tải dữ liệu phiếu báo điểm.');
    } finally {
      setIsLoading(false);
    }
  };

  const pages = useMemo(() => chunkArray(cards, cardsPerPage), [cards, cardsPerPage]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-6xl w-full max-h-[94vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/80 shrink-0">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Scissors className="w-4 h-4 text-blue-600" />
              <span>In Phiếu Báo Điểm Cá Nhân (A4 cắt phát học sinh)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động dàn trang {cardsPerPage} phiếu / tờ A4 có đường cắt sẵn để học sinh dán vào vở hoặc gửi phụ huynh
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={cards.length === 0 || isLoading}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>In / Xuất PDF ({cards.length} phiếu)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar tùy chọn */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center gap-3 text-xs shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Đề thi:</span>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Tất cả đề thi</option>
              {exams.map((ex) => (
                <option key={ex.MaDeThi} value={ex.MaDeThi}>
                  {ex.TenDeThi}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Lớp:</span>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value="">Tất cả lớp</option>
              {classes.map((cls) => (
                <option key={cls.MaLop} value={cls.MaLop}>
                  Lớp {cls.TenLop}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Bố cục:</span>
            <select
              value={cardsPerPage}
              onChange={(e) => setCardsPerPage(Number(e.target.value))}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
            >
              <option value={4}>4 phiếu / trang A4 (Tiết kiệm giấy)</option>
              <option value={2}>2 phiếu / trang A4 (Chữ to cho đề 40-50 câu)</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer text-slate-700 font-medium">
            <input
              type="checkbox"
              checked={onlyWrongAnswers}
              onChange={(e) => setOnlyWrongAnswers(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>Chỉ liệt kê câu sai / bỏ trống</span>
          </label>
        </div>

        {/* Vùng xem trước & in */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/70 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoading ? (
            <div className="py-20 text-center text-slate-500 text-sm">
              Đang tổng hợp phiếu báo điểm cá nhân...
            </div>
          ) : cards.length === 0 ? (
            <div className="py-20 text-center text-slate-500 text-sm bg-white rounded-2xl border border-slate-200 max-w-xl mx-auto p-8">
              <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              Không có phiếu bài thi nào khớp bộ lọc để in báo điểm.
            </div>
          ) : (
            <div id="printable-score-cards" className="space-y-6">
              {pages.map((pageCards, pageIdx) => (
                <div
                  key={pageIdx}
                  className="score-a4-page bg-white mx-auto shadow-md border border-slate-300 p-[6mm] box-border"
                  style={{ width: '210mm', minHeight: '297mm' }}
                >
                  <div
                    className={`grid h-full gap-0 ${
                      cardsPerPage === 4 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-1 grid-rows-2'
                    }`}
                    style={{ minHeight: '285mm' }}
                  >
                    {pageCards.map((sheet) => {
                      const details = [...(sheet.chi_tiet_bai_lam || [])].sort(
                        (a, b) => (a.SoThuTuMoi || 0) - (b.SoThuTuMoi || 0)
                      );
                      const visibleDetails = onlyWrongAnswers
                        ? details.filter((d) => !d.LaDung)
                        : details;
                      const scoreStr = sheet.ket_qua
                        ? Number(sheet.ket_qua.Diem).toFixed(2)
                        : '0.00';
                      const gridColsClass =
                        cardsPerPage === 2
                          ? 'grid-cols-5'
                          : details.length > 30
                          ? 'grid-cols-4'
                          : 'grid-cols-3';

                      return (
                        <div
                          key={sheet.MaPhieu}
                          className="border border-dashed border-slate-400 p-3.5 flex flex-col justify-between bg-white overflow-hidden"
                        >
                          <div>
                            {/* Tiêu đề phiếu */}
                            <div className="flex items-start justify-between border-b border-slate-300 pb-2 mb-2 gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                                  Phiếu Báo Điểm Kiểm Tra
                                </div>
                                <div className="text-xs font-extrabold text-slate-900 truncate">
                                  {sheet.TenDeThi || `Đề #${sheet.MaDeThi}`}
                                </div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {sheet.TenLop ? `Lớp: ${sheet.TenLop} • ` : ''}
                                  Mã đề: <strong>{sheet.SoHieuMaDe || '--'}</strong> • Phiếu #{sheet.MaPhieu}
                                </div>
                              </div>

                              {/* Ô điểm nổi bật */}
                              <div className="shrink-0 text-center px-2.5 py-1 rounded-lg bg-slate-900 text-white">
                                <div className="text-[9px] uppercase tracking-wider text-slate-300">
                                  Điểm
                                </div>
                                <div className="text-base font-black leading-tight">{scoreStr}</div>
                              </div>
                            </div>

                            {/* Thông tin học sinh & thống kê câu */}
                            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 mb-2 text-[11px]">
                              <div className="truncate pr-2">
                                <span className="text-slate-500">Học sinh: </span>
                                <strong className="text-slate-900">
                                  {sheet.TenHocSinh || 'Chưa gán tên'}
                                </strong>
                                {sheet.SoBaoDanh && (
                                  <span className="ml-1.5 font-mono text-[10px] text-slate-600">
                                    (SBD: {sheet.SoBaoDanh})
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0 font-mono text-[10px] space-x-1.5">
                                <span className="text-emerald-700 font-bold">
                                  Đúng:{sheet.ket_qua?.SoCauDung ?? 0}
                                </span>
                                <span className="text-rose-600 font-bold">
                                  Sai:{sheet.ket_qua?.SoCauSai ?? 0}
                                </span>
                                <span className="text-slate-500">
                                  Trống:{sheet.ket_qua?.SoCauBoTrong ?? 0}
                                </span>
                              </div>
                            </div>

                            {/* Chi tiết từng câu */}
                            {visibleDetails.length === 0 ? (
                              <div className="py-4 text-center text-[11px] text-emerald-700 font-semibold bg-emerald-50/60 rounded-md border border-emerald-200">
                                <CheckCircle2 className="w-4 h-4 inline mr-1" />
                                Tuyệt vời! Làm đúng toàn bộ {details.length} câu.
                              </div>
                            ) : (
                              <div className={`grid ${gridColsClass} gap-1 text-[10px] leading-tight`}>
                                {visibleDetails.map((d, i) => {
                                  const qNum = d.SoThuTuMoi || i + 1;
                                  const chosen = d.DapAnDaChon;
                                  const correct = d.DapAnDung;
                                  const isRight = Boolean(d.LaDung);

                                  return (
                                    <div
                                      key={d.MaChiTiet || i}
                                      className={`px-1.5 py-0.5 rounded border font-mono flex items-center justify-between ${
                                        isRight
                                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                                          : chosen
                                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                                          : 'bg-amber-50/70 border-amber-200 text-amber-800'
                                      }`}
                                    >
                                      <span>
                                        <strong>C{qNum}:</strong> {chosen || '—'}
                                      </span>
                                      {isRight ? (
                                        <span className="font-bold">✓</span>
                                      ) : (
                                        <span className="text-[9px] font-bold">
                                          ✗{correct ? `(${correct})` : ''}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Chân phiếu */}
                          <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                            <span>Ngày chấm: {new Date(sheet.ThoiGianQuet).toLocaleDateString('vi-VN')}</span>
                            <span>Phụ huynh ký tên: ..............................</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>
            Mẹo: Khi in hãy chọn <strong>Khổ A4</strong>, bỏ tick <em>Headers and footers</em> để cắt phiếu đẹp nhất.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-slate-700 hover:bg-slate-200 font-semibold"
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Print CSS */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-score-cards, #printable-score-cards * {
            visibility: visible;
          }
          #printable-score-cards {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .score-a4-page {
            width: 100% !important;
            min-height: 280mm !important;
            margin: 0 !important;
            padding: 4mm !important;
            border: none !important;
            box-shadow: none !important;
            page-break-after: always;
          }
          .score-a4-page:last-child {
            page-break-after: auto;
          }
          @page {
            size: A4 portrait;
            margin: 6mm;
          }
        }
      `}</style>
    </div>
  );
};

