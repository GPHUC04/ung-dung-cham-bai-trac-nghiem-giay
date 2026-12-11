import React, { useRef } from 'react';
import { X, Printer, Download, Users, School, CheckCircle2 } from 'lucide-react';

export const PrintSbdModal = ({ isOpen, onClose, selectedClass, gradeName, students = [] }) => {
  const printRef = useRef(null);

  if (!isOpen || !selectedClass) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50/80">
          <div>
            <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
              <Printer className="w-4 h-4 text-blue-600" />
              Bảng Số Báo Danh (SBD) Lớp {selectedClass.TenLop}
            </h3>
            <p className="text-xs text-slate-500">
              In ra giấy A4 hoặc lưu PDF để dán bảng tin, phát cho học sinh hoặc gửi nhóm Zalo phụ huynh
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In bảng SBD (A4 / PDF)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Nội dung xem trước & Vùng in */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70">
          {/* Printable Container */}
          <div
            ref={printRef}
            id="printable-sbd-roster"
            className="bg-white mx-auto shadow-sm border border-slate-200 p-8 sm:p-10 rounded-lg text-slate-900 max-w-[210mm] min-h-[297mm] flex flex-col justify-between"
            style={{ width: '100%', boxSizing: 'border-box' }}
          >
            <div>
              {/* Tiêu đề Quốc hiệu hoặc Trường lớp */}
              <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4 mb-5">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Ứng dụng Chấm bài Trắc nghiệm
                  </div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    DANH SÁCH SỐ BÁO DANH HỌC SINH
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Năm học: 2026 - 2027 • Dùng cố định suốt năm học
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-black text-blue-700">LỚP: {selectedClass.TenLop}</div>
                  <div className="text-xs text-slate-600 font-medium">
                    {gradeName ? `Khối: ${gradeName} • ` : ''}Sĩ số: {students.length} học sinh
                  </div>
                  {selectedClass.TenGiaoVien && (
                    <div className="text-xs text-slate-500">GV phụ trách: {selectedClass.TenGiaoVien}</div>
                  )}
                </div>
              </div>

              {/* Hướng dẫn học sinh */}
              <div className="mb-4 p-3 bg-amber-50/80 border border-amber-200/90 rounded-md text-xs text-amber-900 flex items-start gap-2">
                <span className="font-bold text-amber-700 shrink-0">📌 Hướng dẫn tô phiếu OMR:</span>
                <div>
                  Mỗi học sinh có <strong>01 Số báo danh (SBD) cố định</strong> bên dưới. Khi làm bài kiểm tra trắc nghiệm, các em ghi và tô đúng cột số báo danh của mình vào phiếu trả lời (Ví dụ: SBD <strong>05</strong> thì tô cột số 0 và 5).
                </div>
              </div>

              {/* Bảng danh sách */}
              {students.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Lớp này chưa có học sinh nào.
                </div>
              ) : (
                <table className="w-full text-left border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold uppercase tracking-wider">
                      <th className="border border-slate-300 py-2 px-2.5 w-12 text-center">STT</th>
                      <th className="border border-slate-300 py-2 px-3 w-32 text-center bg-blue-50/70 text-blue-900 font-black">
                        Số Báo Danh (SBD)
                      </th>
                      <th className="border border-slate-300 py-2 px-4">Họ và tên học sinh</th>
                      <th className="border border-slate-300 py-2 px-3 w-28 text-center">Mẫu tô 6 ô</th>
                      <th className="border border-slate-300 py-2 px-4 w-32">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((hs, index) => {
                      const sbdPadded = (hs.SoBaoDanh || '').padStart(6, '0');
                      return (
                        <tr key={hs.MaHocSinh} className={index % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                          <td className="border border-slate-300 py-2 px-2 text-center font-medium text-slate-600">
                            {index + 1}
                          </td>
                          <td className="border border-slate-300 py-2 px-3 text-center font-mono font-bold text-sm text-blue-700 bg-blue-50/30">
                            {hs.SoBaoDanh}
                          </td>
                          <td className="border border-slate-300 py-2 px-4 font-semibold text-slate-800">
                            {hs.HoTen}
                          </td>
                          <td className="border border-slate-300 py-2 px-3 text-center font-mono text-[11px] text-slate-600 tracking-wider">
                            {sbdPadded}
                          </td>
                          <td className="border border-slate-300 py-2 px-4 text-slate-400 italic"></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer chân trang */}
            <div className="pt-6 mt-6 border-t border-slate-200 flex justify-between items-end text-xs text-slate-500">
              <div>
                <div>* Học sinh ghi nhớ số báo danh này cho các bài kiểm tra tiếp theo.</div>
                <div>Ngày xuất bảng: {new Date().toLocaleDateString('vi-VN')}</div>
              </div>
              <div className="text-center min-w-[140px]">
                <div className="font-bold text-slate-700">Giáo viên phụ trách</div>
                <div className="h-12"></div>
                <div className="font-semibold text-slate-800">
                  {selectedClass.TenGiaoVien || '................................'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-between items-center text-xs text-slate-500">
          <span>
            Khổ in tối ưu: <strong>A4 Dọc (Portrait)</strong>.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg"
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Print CSS Injection */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-sbd-roster, #printable-sbd-roster * {
            visibility: visible;
          }
          #printable-sbd-roster {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            margin: 0 !important;
            padding: 15mm !important;
            border: none !important;
            box-shadow: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>
    </div>
  );
};

