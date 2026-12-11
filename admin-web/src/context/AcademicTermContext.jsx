import React, { createContext, useContext, useMemo, useState } from 'react';

export const TERM_OPTIONS = [
  { id: 'ALL', label: 'Tất cả kỳ học', shortLabel: 'Tất cả kỳ', year: 'ALL', semester: 'ALL' },
  { id: '2026-2027_HK1', label: 'HK1 • 2026–2027', shortLabel: 'HK1 2026-2027', year: '2026-2027', semester: 'HK1' },
  { id: '2026-2027_HK2', label: 'HK2 • 2026–2027', shortLabel: 'HK2 2026-2027', year: '2026-2027', semester: 'HK2' },
  { id: '2025-2026_HK2', label: 'HK2 • 2025–2026', shortLabel: 'HK2 2025-2026', year: '2025-2026', semester: 'HK2' },
  { id: '2025-2026_HK1', label: 'HK1 • 2025–2026', shortLabel: 'HK1 2025-2026', year: '2025-2026', semester: 'HK1' },
];

export const inferExamYear = (exam) => {
  if (!exam) return '2026-2027';
  const name = exam.TenDeThi || '';
  const match = name.match(/20\d{2}[-/]20\d{2}/) || name.match(/20\d{2}-\d{2}/);
  if (match) {
    let raw = match[0].replace('/', '-');
    if (raw.length === 7) {
      const parts = raw.split('-');
      raw = `${parts[0]}-20${parts[1]}`;
    }
    return raw;
  }
  if (exam.NgayTao) {
    const d = new Date(exam.NgayTao);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
  }
  return '2026-2027';
};

export const inferExamSemester = (exam) => {
  if (!exam) return 'HK1';
  const name = (exam.TenDeThi || '').toLowerCase();
  if (
    name.includes('kỳ 2') ||
    name.includes('kỳ ii') ||
    name.includes('hk2') ||
    name.includes('hk 2') ||
    name.includes('hkii') ||
    name.includes('học kỳ 2') ||
    name.includes('học kì 2')
  ) {
    return 'HK2';
  }
  if (
    name.includes('kỳ 1') ||
    name.includes('kỳ i') ||
    name.includes('hk1') ||
    name.includes('hk 1') ||
    name.includes('hki') ||
    name.includes('học kỳ 1') ||
    name.includes('học kì 1')
  ) {
    return 'HK1';
  }
  if (exam.NgayTao) {
    const month = new Date(exam.NgayTao).getMonth() + 1;
    if (month >= 2 && month <= 6) return 'HK2';
  }
  return 'HK1';
};

const AcademicTermContext = createContext(null);

export const AcademicTermProvider = ({ children }) => {
  const [termId, setTermIdState] = useState(() => {
    return localStorage.getItem('selected_academic_term') || 'ALL';
  });

  const setTermId = (nextId) => {
    setTermIdState(nextId);
    localStorage.setItem('selected_academic_term', nextId);
  };

  const currentTerm = useMemo(
    () => TERM_OPTIONS.find((t) => t.id === termId) || TERM_OPTIONS[0],
    [termId]
  );

  const matchesExamTerm = (exam) => {
    if (!currentTerm || currentTerm.id === 'ALL') return true;
    return (
      inferExamYear(exam) === currentTerm.year &&
      inferExamSemester(exam) === currentTerm.semester
    );
  };

  return (
    <AcademicTermContext.Provider
      value={{ termId, setTermId, currentTerm, termOptions: TERM_OPTIONS, matchesExamTerm }}
    >
      {children}
    </AcademicTermContext.Provider>
  );
};

export const useAcademicTerm = () => {
  const ctx = useContext(AcademicTermContext);
  if (!ctx) {
    throw new Error('useAcademicTerm must be used within AcademicTermProvider');
  }
  return ctx;
};

