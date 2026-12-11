import React, { useEffect, useState } from 'react';
import { X, Printer, FileCheck2 } from 'lucide-react';

const QUESTION_PRESETS = [10, 15, 20, 25, 30, 40, 50];

/**
 * Tạo chuỗi SVG chuẩn kích thước 1000x1400 khớp 100% tọa độ của OMREngine (backend/app/services/omr.py):
 * - Khung viền ngoài + 4 dấu định vị góc (Fiducial Markers)
 * - SBD (6 cột x 10 hàng): x=500..800, y=100..350
 * - Mã đề (3 cột x 10 hàng): x=820..970, y=100..350
 * - Vùng đáp án 2 cột (Câu 1-25 tại x=60..460; Câu 26-50 tại x=520..920; y=420..1270)
 */
export const buildOmrSheetSvg = ({
  soCau = 50,
  tenKyThi = 'KIỂM TRA TRẮC NGHIỆM',
  tenMon = '',
  coSbd = true,
}) => {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const elements = [];

  // 1. Khung viền ngoài chuẩn để align_document() phát hiện 4 góc
  elements.push(
    `<rect x="10" y="10" width="980" height="1380" fill="#ffffff" stroke="#0f172a" stroke-width="3" />`
  );

  // 4 dấu định vị góc (Fiducial Corner Markers)
  const corners = [
    [18, 18],
    [960, 18],
    [18, 1360],
    [960, 1360],
  ];
  corners.forEach(([cx, cy]) => {
    elements.push(`<rect x="${cx}" y="${cy}" width="22" height="22" fill="#0f172a" />`);
  });

  // 2. Vùng tiêu đề & Thông tin thí sinh
  // - Có ô tô SBD: khung rộng 432 (x=42..474)
  // - Không có SBD (học sinh chỉ ghi họ tên): khung mở rộng 748 (x=42..790)
  const boxW = coSbd ? 432 : 748;
  const midX = 42 + boxW / 2;
  const rightX = 42 + boxW;
  elements.push(
    `<rect x="42" y="48" width="${boxW}" height="306" rx="8" fill="#ffffff" stroke="#334155" stroke-width="1.8" />`
  );
  elements.push(
    `<text x="${midX}" y="82" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#0f172a">PHIẾU TRẢ LỜI TRẮC NGHIỆM</text>`
  );
  elements.push(
    `<text x="${midX}" y="108" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1e293b">${esc(tenKyThi.toUpperCase()).slice(0, 42)}</text>`
  );
  if (tenMon) {
    elements.push(
      `<text x="${midX}" y="130" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#334155">Môn: ${esc(tenMon)}</text>`
    );
  }
  elements.push(
    `<line x1="58" y1="145" x2="${rightX - 16}" y2="145" stroke="#cbd5e1" stroke-width="1.2" />`
  );

  const infoLines = [
    { label: 'Họ và tên:', y: 178 },
    { label: 'Lớp:', y: 214 },
    { label: 'Ngày thi:', y: 250 },
    { label: 'Chữ ký HS:', y: 286 },
  ];
  infoLines.forEach(({ label, y }) => {
    elements.push(
      `<text x="58" y="${y}" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#1e293b">${label}</text>`
    );
    elements.push(
      `<line x1="138" y1="${y + 3}" x2="${rightX - 20}" y2="${y + 3}" stroke="#64748b" stroke-width="1" stroke-dasharray="3,3" />`
    );
  });

  // Ô chấm điểm
  elements.push(
    `<rect x="${rightX - 144}" y="302" width="128" height="40" rx="6" fill="#f8fafc" stroke="#334155" stroke-width="1.5" />`
  );
  elements.push(
    `<text x="${rightX - 132}" y="326" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">ĐIỂM:</text>`
  );
  elements.push(
    `<text x="58" y="326" font-family="Arial, sans-serif" font-size="11" fill="#475569">Tô kín tròn, đậm (bút chì 2B)</text>`
  );

  // Helper vẽ lưới số 0-9 (cho SBD và Mã đề)
  const renderDigitGrid = ({ title, x0, y0, w, h, cols }) => {
    const cellW = w / cols;
    const cellH = h / 10;

    // Tiêu đề + 6 ô viết tay phía trên
    elements.push(
      `<text x="${x0 + w / 2}" y="${y0 - 38}" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#0f172a">${title}</text>`
    );
    for (let c = 0; c < cols; c++) {
      const bx = x0 + c * cellW + 4;
      elements.push(
        `<rect x="${bx}" y="${y0 - 30}" width="${cellW - 8}" height="24" fill="#ffffff" stroke="#334155" stroke-width="1.3" />`
      );
    }

    // Khung bao vùng tô
    elements.push(
      `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#ffffff" stroke="#334155" stroke-width="1.5" />`
    );

    for (let c = 0; c < cols; c++) {
      if (c > 0) {
        const lx = x0 + c * cellW;
        elements.push(
          `<line x1="${lx}" y1="${y0}" x2="${lx}" y2="${y0 + h}" stroke="#e2e8f0" stroke-width="1" />`
        );
      }
      for (let d = 0; d < 10; d++) {
        const cx = x0 + c * cellW + cellW / 2;
        const cy = y0 + d * cellH + cellH / 2;
        elements.push(
          `<circle cx="${cx}" cy="${cy}" r="9.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.3" />`
        );
        elements.push(
          `<text x="${cx}" y="${cy + 3.5}" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#334155">${d}</text>`
        );
      }
    }
  };

  // 3. Vùng Số báo danh (6 cột x 10 hàng): x=500, y=100, w=300, h=250 (chỉ vẽ khi bật chế độ tô SBD)
  if (coSbd) renderDigitGrid({
    title: 'SỐ BÁO DANH',
    x0: 500,
    y0: 100,
    w: 300,
    h: 250,
    cols: 6,
  });

  // 4. Vùng Mã đề (3 cột x 10 hàng): x=820, y=100, w=150, h=250
  renderDigitGrid({
    title: 'MÃ ĐỀ',
    x0: 820,
    y0: 100,
    w: 150,
    h: 250,
    cols: 3,
  });

  // 5. Đường phân cách vùng thông tin và vùng đáp án
  elements.push(
    `<line x1="36" y1="376" x2="964" y2="376" stroke="#334155" stroke-width="1.5" />`
  );
  elements.push(
    `<text x="500" y="402" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">PHẦN TRẢ LỜI TRẮC NGHIỆM (${soCau} CÂU)</text>`
  );

  // 6. Vùng đáp án tự động cân đối:
  // - Nếu soCau <= 15: gom gọn thành 1 cột căn giữa (x=275..725)
  // - Nếu soCau > 15: chia đều 2 cột thông minh (Cột 1 có Math.ceil(soCau / 2) câu, Cột 2 có phần còn lại)
  const isSingleCol = soCau <= 15;
  const colHeight = 850;
  const startY = 420;
  const letters = ['A', 'B', 'C', 'D'];

  let columns = [];
  let colWidth = 400;
  let maxPerCol = 25;

  if (isSingleCol) {
    colWidth = 450;
    maxPerCol = soCau;
    columns = [{ x: 275, startQ: 1, count: soCau }];
  } else {
    colWidth = 400;
    const half = Math.ceil(soCau / 2);
    maxPerCol = Math.max(half, 20); // độ cao hàng tối thiểu giãn đều đẹp
    columns = [
      { x: 96, startQ: 1, count: half },
      { x: 536, startQ: half + 1, count: soCau - half },
    ];
  }

  const qH = Math.min(36, Math.floor(colHeight / Math.max(maxPerCol, 15)));
  const optW = Math.floor(colWidth / 4);

  columns.forEach(({ x, startQ, count }) => {
    if (count <= 0) return;

    // Khung cột
    const boxH = count * qH;
    elements.push(
      `<rect x="${x - 32}" y="${startY}" width="${colWidth + 32}" height="${boxH}" rx="4" fill="#ffffff" stroke="#334155" stroke-width="1.5" />`
    );

    for (let i = 0; i < count; i++) {
      const qNum = startQ + i;
      const qY = startY + i * qH;
      const cy = qY + qH / 2;

      if (i > 0) {
        const bgOpacity = i % 5 === 0 ? '#94a3b8' : '#e2e8f0';
        const sw = i % 5 === 0 ? 1.2 : 0.8;
        elements.push(
          `<line x1="${x - 32}" y1="${qY}" x2="${x + colWidth}" y2="${qY}" stroke="${bgOpacity}" stroke-width="${sw}" />`
        );
      }

      // Số thứ tự câu
      elements.push(
        `<text x="${x - 16}" y="${cy + 4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#0f172a">${qNum}</text>`
      );

      // 4 ô tròn A, B, C, D
      for (let optIdx = 0; optIdx < 4; optIdx++) {
        const cx = x + optIdx * optW + optW / 2;
        elements.push(
          `<circle cx="${cx}" cy="${cy}" r="11.5" fill="#ffffff" stroke="#1e293b" stroke-width="1.4" />`
        );
        elements.push(
          `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11.5" font-weight="bold" fill="#334155">${letters[optIdx]}</text>`
        );
      }
    }
  });

  // Footer nhỏ hướng dẫn căn lề khi chụp ảnh
  elements.push(
    `<text x="500" y="1360" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#64748b">Lưu ý: Giữ phẳng phiếu và chụp rõ đủ 4 góc vuông màu đen khi chấm bằng camera.</text>`
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1400" preserveAspectRatio="xMidYMid meet" width="100%" height="100%">${elements.join('')}</svg>`;
};

export const OmrSheetModal = ({
  isOpen,
  onClose,
  defaultExamName = '',
  defaultSubjectName = '',
  defaultQuestionCount = 50,
}) => {
  const [soCau, setSoCau] = useState(50);
  const [tenKyThi, setTenKyThi] = useState('KIỂM TRA TRẮC NGHIỆM');
  const [tenMon, setTenMon] = useState('');
  // false = Chế độ A: học sinh chỉ ghi họ tên, giáo viên gán học sinh khi chấm (mặc định)
  // true  = Chế độ B: học sinh tô SBD 6 số
  const [coSbd, setCoSbd] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const initialCount = defaultQuestionCount && defaultQuestionCount >= 5 ? defaultQuestionCount : 50;
    setSoCau(Math.min(60, Math.max(5, initialCount)));
    setTenKyThi(defaultExamName || 'KIỂM TRA TRẮC NGHIỆM');
    setTenMon(defaultSubjectName || '');
  }, [isOpen, defaultExamName, defaultSubjectName, defaultQuestionCount]);

  if (!isOpen) return null;

  const svgMarkup = buildOmrSheetSvg({ soCau, tenKyThi, tenMon, coSbd });

  const handlePrintPdf = () => {
    const win = window.open('', '_blank', 'width=850,height=950');
    if (!win) {
      alert('Trình duyệt đã chặn cửa sổ in. Vui lòng cho phép popup để in / lưu PDF.');
      return;
    }
    win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phieu_OMR_${soCau}_Cau</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 5mm;
      @top-left { content: "" !important; }
      @top-center { content: "" !important; }
      @top-right { content: "" !important; }
      @bottom-left { content: "" !important; }
      @bottom-center { content: "" !important; }
      @bottom-right { content: "" !important; }
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
    }
    .sheet-wrap {
      width: 182mm;
      height: 254.8mm;
      margin: 0 auto;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
  <div class="sheet-wrap">${svgMarkup}</div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 100); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Mẫu Phiếu Trả Lời Trắc Nghiệm (OMR Answer Sheet)
              </h3>
              <p className="text-xs text-slate-500">
                Chuẩn tọa độ 4 điểm định vị, SBD (6 số), Mã đề (3 số) tương thích máy chấm camera
              </p>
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
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto flex-1">
          {/* Cột cấu hình */}
          <div className="lg:col-span-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Số lượng câu hỏi (tùy chỉnh 5 - 60 câu)
              </label>

              {/* Ô nhập số tự do */}
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={soCau}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setSoCau(val);
                  }}
                  onBlur={() => {
                    setSoCau((prev) => Math.min(60, Math.max(5, Number(prev) || 5)));
                  }}
                  className="w-24 px-3 py-1.5 text-sm font-bold text-slate-800 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="text-xs text-slate-500 font-medium">câu hỏi</span>
              </div>

              {/* Các nút chọn nhanh */}
              <div className="grid grid-cols-4 gap-1.5">
                {QUESTION_PRESETS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setSoCau(num)}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${soCau === num
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                  >
                    {num} câu
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {soCau <= 15
                  ? 'Gom gọn 1 cột ở giữa tờ giấy'
                  : `Tự động chia đều 2 cột (${Math.ceil(soCau / 2)} câu + ${soCau - Math.ceil(soCau / 2)} câu)`}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Cách định danh học sinh
              </label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setCoSbd(false)}
                  className={`text-left p-2.5 rounded-xl border text-xs transition-all ${!coSbd
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                >
                  <div className="font-bold">A. Ghi họ tên (khuyên dùng)</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Học sinh viết họ tên, giáo viên chọn tên trong danh sách khi chấm. Không cần nhớ SBD.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCoSbd(true)}
                  className={`text-left p-2.5 rounded-xl border text-xs transition-all ${coSbd
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                >
                  <div className="font-bold">B. Tô Số báo danh (6 số)</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Hệ thống tự khớp học sinh theo SBD. Dùng khi thi tập trung và đã thông báo SBD.
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên kỳ thi (in trên phiếu)
              </label>
              <input
                type="text"
                value={tenKyThi}
                onChange={(e) => setTenKyThi(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Môn học (tùy chọn)
              </label>
              <input
                type="text"
                value={tenMon}
                onChange={(e) => setTenMon(e.target.value)}
                placeholder="VD: Toán học, Vật lý..."
                className="w-full px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
              <div className="font-semibold text-slate-800">Hướng dẫn in chuẩn OMR:</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>Chọn khổ giấy <strong>A4</strong>, tỷ lệ <strong>100% (Actual Size)</strong>.</li>
                <li>Bỏ chọn <em>Headers and footers</em> để không dính chữ thừa ở mép giấy.</li>
                <li>Giữ nguyên 4 ô vuông đen ở 4 góc khi photo cho học sinh.</li>
              </ul>
            </div>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm inline-flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <Printer className="w-4 h-4" />
              <span>In / Lưu PDF Phiếu OMR</span>
            </button>
          </div>

          {/* Cột xem trước SVG */}
          <div className="lg:col-span-8 bg-slate-100 rounded-2xl p-4 flex items-center justify-center border border-slate-200 overflow-auto max-h-[65vh]">
            <div
              className="bg-white shadow-lg w-full max-w-[440px] aspect-[1000/1400]"
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

