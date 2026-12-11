import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Printer,
  Star,
  FileCheck2,
  School,
  ArrowRight,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { Header } from '../components/Header';
import { OmrSheetModal, buildOmrSheetSvg } from '../components/OmrSheetModal';
import { omrTemplateApi } from '../api/omrTemplateApi';
import { lophocApi } from '../api/lophocApi';

export const OmrSheetLibrary = () => {
  const [templates, setTemplates] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalState, setModalState] = useState({
    isOpen: false,
    questionCount: 40,
    examName: 'KIỂM TRA TRẮC NGHIỆM',
  });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [tplRes, clRes] = await Promise.all([
          omrTemplateApi.getTemplates(true),
          lophocApi.getClasses(),
        ]);
        setTemplates(Array.isArray(tplRes) ? tplRes : []);
        setClasses(Array.isArray(clRes) ? clRes : clRes?.items || []);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        title="Thư viện & In phiếu OMR"
        subtitle="Chọn mẫu phiếu trắc nghiệm chuẩn hệ thống để tùy chỉnh tiêu đề và in khổ giấy A4"
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
        {/* Thanh mở nhanh trình tùy chỉnh tự do */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Mẫu phiếu chuẩn tương thích 100% OMREngine</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tất cả mẫu phiếu bên dưới đều có sẵn 4 dấu định vị góc đen để máy chấm tự động căn thẳng ảnh và đọc chính xác.
              </p>
            </div>
          </div>
          <button
            onClick={() =>
              setModalState({
                isOpen: true,
                questionCount: 40,
                examName: 'KIỂM TRA TRẮC NGHIỆM',
              })
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Tùy chỉnh số câu tự do
          </button>
        </div>

        {/* Lưới các mẫu phiếu đang bật */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-80 bg-white rounded-xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {templates.map((tpl) => {
              const svgHtml = buildOmrSheetSvg({
                soCau: Math.min(60, Math.max(5, tpl.SoCau || 40)),
                tenKyThi: tpl.TenMau || 'KIỂM TRA TRẮC NGHIỆM',
                coSbd: tpl.CoSBD,
              });
              return (
                <div
                  key={tpl.MaMauPhieu}
                  className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col hover:-translate-y-0.5 hover:shadow-md transition-all"
                >
                  {/* Preview thu nhỏ */}
                  <div className="bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-center relative">
                    {tpl.KhuyenDung && (
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 rounded-full">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> Khuyên dùng
                      </span>
                    )}
                    <div
                      className="w-36 h-48 bg-white shadow-sm border border-slate-200 rounded overflow-hidden pointer-events-none"
                      dangerouslySetInnerHTML={{ __html: svgHtml }}
                    />
                  </div>

                  {/* Thông tin mẫu */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-slate-900 text-sm">{tpl.TenMau}</h3>
                        <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {tpl.PhienBan}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {tpl.MoTa || `Phiếu trắc nghiệm ${tpl.SoCau} câu tiêu chuẩn khổ A4.`}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-3">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                          {tpl.SoCau} câu
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                          {tpl.CoSBD ? 'Có ô tô SBD' : 'Ghi Họ tên'}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setModalState({
                          isOpen: true,
                          questionCount: tpl.SoCau || 40,
                          examName: 'KIỂM TRA TRẮC NGHIỆM',
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Xem trước & In A4
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Mục tiện ích: Chuyển nhanh in Bảng SBD theo lớp */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <School className="w-5 h-5 text-indigo-600" />
              <div>
                <h3 className="font-bold text-slate-900">In Bảng Số Báo Danh (SBD) theo Lớp học</h3>
                <p className="text-xs text-slate-500">
                  Mở lớp học tương ứng để in bảng SBD phát cho học sinh trước giờ kiểm tra
                </p>
              </div>
            </div>
            <Link
              to="/lop-hoc"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
            >
              Mở quản lý Lớp học <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="p-4">
            {classes.length === 0 ? (
              <div className="text-center py-6 text-sm text-slate-400">
                Bạn chưa tạo lớp học nào. Hãy vào mục Lớp học & Học sinh để tạo lớp trước.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {classes.map((cl) => (
                  <Link
                    key={cl.MaLop}
                    to="/lop-hoc"
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/60 hover:border-blue-300 transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{cl.TenLop}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        {cl.SoLuongHocSinh ?? cl.SoHocSinh ?? cl.hoc_sinh?.length ?? 0} học sinh
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <OmrSheetModal
        isOpen={modalState.isOpen}
        onClose={() => setModalState((s) => ({ ...s, isOpen: false }))}
        defaultQuestionCount={modalState.questionCount}
        defaultExamName={modalState.examName}
      />
    </div>
  );
};

export default OmrSheetLibrary;

