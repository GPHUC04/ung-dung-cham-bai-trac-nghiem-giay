import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Download,
  RefreshCw,
  Award,
  Users,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';
import { Header } from '../components/Header';
import { StatCard } from '../components/StatCard';
import { lophocApi } from '../api/lophocApi';
import { chambaiApi } from '../api/chambaiApi';

export const StudentGradebook = () => {
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [students, setStudents] = useState([]);
  const [sheets, setSheets] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);

  const loadClasses = useCallback(async () => {
    try {
      const res = await lophocApi.getClasses();
      const list = Array.isArray(res) ? res : res?.items || [];
      setClasses(list);
      if (list.length > 0 && !selectedClassId) {
        setSelectedClassId(String(list[0].MaLop));
      } else if (list.length === 0) {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  }, [selectedClassId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const loadGradebook = useCallback(async (maLop) => {
    if (!maLop) return;
    setLoading(true);
    try {
      const [detailRes, sheetsRes] = await Promise.all([
        lophocApi.getClassDetail(maLop),
        chambaiApi.getSheets({ ma_lop: maLop }),
      ]);
      const stList = detailRes?.hoc_sinh || detailRes?.HocSinh || [];
      const shList = Array.isArray(sheetsRes) ? sheetsRes : sheetsRes?.items || [];
      setStudents(stList);
      setSheets(shList);
    } catch {
      setStudents([]);
      setSheets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedClassId) {
      loadGradebook(selectedClassId);
    }
  }, [selectedClassId, loadGradebook]);

  // Danh sách các đề thi đã có bài chấm trong lớp
  const examColumns = useMemo(() => {
    const map = new Map();
    sheets.forEach((s) => {
      if (s.MaDeThi && !map.has(s.MaDeThi)) {
        map.set(s.MaDeThi, {
          MaDeThi: s.MaDeThi,
          TenDeThi: s.TenDeThi || `Đề #${s.MaDeThi}`,
        });
      }
    });
    return Array.from(map.values());
  }, [sheets]);

  // Xây dựng ma trận điểm: studentId -> { [examId]: diem }
  const rows = useMemo(() => {
    const scoreMap = new Map();
    sheets.forEach((s) => {
      if (!s.MaHocSinh || !s.MaDeThi) return;
      if (s.Diem === null || s.Diem === undefined) return;
      const key = `${s.MaHocSinh}_${s.MaDeThi}`;
      // Nếu chấm nhiều lần lấy điểm mới nhất / cao nhất
      const val = Number(s.Diem);
      if (!scoreMap.has(key) || val > scoreMap.get(key)) {
        scoreMap.set(key, val);
      }
    });

    const kw = searchText.trim().toLowerCase();
    return students
      .filter((st) => {
        if (!kw) return true;
        return (
          (st.HoTen || '').toLowerCase().includes(kw) ||
          (st.SoBaoDanh || '').toLowerCase().includes(kw)
        );
      })
      .map((st) => {
        const scores = {};
        let sum = 0;
        let cnt = 0;
        examColumns.forEach((ex) => {
          const val = scoreMap.get(`${st.MaHocSinh}_${ex.MaDeThi}`);
          if (val !== undefined) {
            scores[ex.MaDeThi] = val;
            sum += val;
            cnt += 1;
          }
        });
        return {
          ...st,
          scores,
          soBai: cnt,
          diemTB: cnt > 0 ? Number((sum / cnt).toFixed(2)) : null,
        };
      });
  }, [students, sheets, examColumns, searchText]);

  const classAvg = useMemo(() => {
    const valid = rows.filter((r) => r.diemTB !== null);
    if (valid.length === 0) return '—';
    const avg = valid.reduce((acc, r) => acc + r.diemTB, 0) / valid.length;
    return avg.toFixed(2);
  }, [rows]);

  const goodCount = useMemo(
    () => rows.filter((r) => r.diemTB !== null && r.diemTB >= 8).length,
    [rows]
  );

  const selectedClassName =
    classes.find((c) => String(c.MaLop) === String(selectedClassId))?.TenLop || 'Lop';

  const handleExportCsv = () => {
    const headers = [
      'STT',
      'SBD',
      'Họ và tên',
      ...examColumns.map((ex) => ex.TenDeThi),
      'Số bài đã chấm',
      'Điểm trung bình',
    ];
    const csvRows = [headers];
    rows.forEach((r, idx) => {
      csvRows.push([
        idx + 1,
        r.SoBaoDanh || '',
        r.HoTen || '',
        ...examColumns.map((ex) =>
          r.scores[ex.MaDeThi] !== undefined ? r.scores[ex.MaDeThi].toFixed(2) : ''
        ),
        r.soBai,
        r.diemTB !== null ? r.diemTB.toFixed(2) : '',
      ]);
    });
    const csvContent =
      '\ufeff' +
      csvRows
        .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `so_diem_${selectedClassName.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        title="Sổ điểm Học sinh"
        subtitle="Tra cứu tổng hợp điểm của từng học sinh qua nhiều đề thi trong lớp và xuất bảng điểm"
      />

      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1440px] w-full mx-auto">
        {/* KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Sĩ số lớp đang xem"
            value={students.length}
            subtext={`Lớp: ${selectedClassName}`}
            icon={Users}
            color="blue"
          />
          <StatCard
            title="Số đề thi đã chấm"
            value={examColumns.length}
            subtext={`${sheets.length} phiếu bài làm trong lớp`}
            icon={FileSpreadsheet}
            color="indigo"
          />
          <StatCard
            title="Điểm trung bình lớp"
            value={classAvg}
            subtext="Trung bình cộng các học sinh có điểm"
            icon={TrendingUp}
            color="green"
          />
          <StatCard
            title="Học sinh đạt Giỏi (≥ 8.0)"
            value={goodCount}
            subtext={
              students.length > 0
                ? `${Math.round((goodCount / students.length) * 100)}% sĩ số lớp`
                : 'Chưa có dữ liệu'
            }
            icon={Award}
            color="amber"
          />
        </div>

        {/* Bộ lọc lớp & tìm kiếm */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3.5 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 min-w-[200px]"
            >
              {classes.length === 0 ? (
                <option value="">Chưa có lớp học</option>
              ) : (
                classes.map((cl) => (
                  <option key={cl.MaLop} value={cl.MaLop}>
                    Lớp {cl.TenLop} ({cl.SoLuongHocSinh ?? cl.SoHocSinh ?? cl.hoc_sinh?.length ?? 0} HS)
                  </option>
                ))
              )}
            </select>

            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm học sinh theo Họ tên hoặc SBD..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => selectedClassId && loadGradebook(selectedClassId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              onClick={handleExportCsv}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất Sổ điểm CSV
            </button>
          </div>
        </div>

        {/* Ma trận sổ điểm */}
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 font-semibold">
                <tr>
                  <th className="px-3.5 py-3 text-center w-12">STT</th>
                  <th className="px-3.5 py-3 whitespace-nowrap">SBD</th>
                  <th className="px-4 py-3 min-w-[180px]">Họ và tên học sinh</th>
                  {examColumns.map((ex) => (
                    <th key={ex.MaDeThi} className="px-3.5 py-3 text-center min-w-[120px]">
                      <div className="truncate max-w-[150px]" title={ex.TenDeThi}>
                        {ex.TenDeThi}
                      </div>
                    </th>
                  ))}
                  <th className="px-3.5 py-3 text-center whitespace-nowrap">Số bài</th>
                  <th className="px-3.5 py-3 text-center whitespace-nowrap">Điểm TB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={5 + examColumns.length} className="px-4 py-10 text-center text-slate-400">
                      Đang tải sổ điểm lớp...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={5 + examColumns.length} className="px-4 py-10 text-center text-slate-400">
                      Không có học sinh nào trong lớp này.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, idx) => (
                    <tr key={r.MaHocSinh} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-3.5 py-3 text-center text-slate-500">{idx + 1}</td>
                      <td className="px-3.5 py-3 font-mono text-xs text-slate-700">
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                          {r.SoBaoDanh || '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.HoTen}</td>
                      {examColumns.map((ex) => {
                        const val = r.scores[ex.MaDeThi];
                        return (
                          <td key={ex.MaDeThi} className="px-3.5 py-3 text-center tabular-nums">
                            {val !== undefined ? (
                              <span
                                className={`font-semibold ${
                                  val >= 8
                                    ? 'text-emerald-700'
                                    : val >= 5
                                    ? 'text-blue-700'
                                    : 'text-rose-600'
                                }`}
                              >
                                {val.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3.5 py-3 text-center text-slate-600 font-medium">{r.soBai}</td>
                      <td className="px-3.5 py-3 text-center">
                        {r.diemTB !== null ? (
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              r.diemTB >= 8
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : r.diemTB >= 5
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {r.diemTB.toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};

export default StudentGradebook;

