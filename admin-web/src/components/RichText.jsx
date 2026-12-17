import React from 'react';

const UNI_SUB_MAP = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
};

const UNI_SUP_MAP = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')',
};

const CHEM_ELEMENTS =
  'He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Sc|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|' +
  'Rb|Sr|Zr|Nb|Mo|Ru|Rh|Pd|Ag|Cd|In|Sn|Sb|Te|Xe|Cs|Ba|La|Ce|Nd|Eu|Gd|Tb|Dy|Ho|Er|' +
  'Tm|Yb|Lu|Hf|Ta|Re|Os|Ir|Pt|Au|Hg|Tl|Pb|Bi|Po|At|Rn|Fr|Ra|Ac|Th|Pa|Np|Pu|Am|Cm|' +
  'H|B|C|N|O|F|P|S|K|V|Y|I|W|U';

const SINGLE_ELEM_MOLECULES = new Set([
  'H2', 'N2', 'O2', 'O3', 'F2', 'Cl2', 'Br2', 'I2', 'P4', 'S8',
]);

const CHEM_UNIT = `(?:(?:${CHEM_ELEMENTS})\\d*|\\((?:(?:${CHEM_ELEMENTS})\\d*)+\\)\\d*)`;
const CHEM_TOKEN_RE = new RegExp(`(^|[^A-Za-z0-9_])(${CHEM_UNIT}+)(?![A-Za-z0-9_])`, 'g');
const CHEM_ELEM_COUNT_RE = new RegExp(`(?:${CHEM_ELEMENTS})`, 'g');
const CHEM_PART_RE = new RegExp(`(${CHEM_ELEMENTS}|\\))(\\d+)`, 'g');

/**
 * Chuẩn hóa chuỗi chứa chỉ số Unicode (SO₂, Fe³⁺) và công thức hóa học viết liền
 * (SO2, H2SO4, Ca(OH)2, Al2(SO4)3, O2...) về cú pháp _{...} và ^{...}.
 */
export const normalizeChemMarkup = (raw) => {
  if (raw === null || raw === undefined) return '';
  let text = String(raw);

  // 1. Đổi chỉ số Unicode sang _{...} / ^{...}
  text = text.replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]+/g, (m) => {
    const ascii = m.split('').map((c) => UNI_SUB_MAP[c] ?? c).join('');
    return `_{${ascii}}`;
  });
  text = text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾]+/g, (m) => {
    const ascii = m.split('').map((c) => UNI_SUP_MAP[c] ?? c).join('');
    return `^{${ascii}}`;
  });

  // 2. Tự nhận diện công thức hóa học viết thường (SO2 -> SO_{2}, H2SO4 -> H_{2}SO_{4})
  text = text.replace(CHEM_TOKEN_RE, (full, prefix, tok) => {
    if (!/\d/.test(tok)) return full;
    const elems = tok.match(CHEM_ELEM_COUNT_RE) || [];
    if (elems.length === 1 && !tok.includes('(')) {
      if (!SINGLE_ELEM_MOLECULES.has(tok)) {
        return full;
      }
    }
    const converted = tok.replace(CHEM_PART_RE, '$1_{$2}');
    return `${prefix}${converted}`;
  });

  return text;
};

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Dùng cho trang In PDF (HTML string) để hiển thị đúng <sub>/<sup> cho công thức hóa học & toán học.
 */
export const formatChemAndMathHtml = (raw) => {
  const text = String(raw ?? '');
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$')) {
        return escapeHtml(part);
      }
      const normalized = normalizeChemMarkup(part);
      let safe = escapeHtml(normalized);
      safe = safe.replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>');
      safe = safe.replace(/\^([a-zA-Z0-9+-]+)/g, '<sup>$1</sup>');
      safe = safe.replace(/_\{([^}]+)\}/g, '<sub>$1</sub>');
      safe = safe.replace(/_([a-zA-Z0-9]+)/g, '<sub>$1</sub>');
      return safe;
    })
    .join('');
};

const MARKUP_TOKEN_RE = /(\^\{[^}]+\}|\^[a-zA-Z0-9+-]+|_\{[^}]+\}|_[a-zA-Z0-9]+)/g;

/**
 * Component React hiển thị văn bản câu hỏi & phương án với chỉ số dưới/trên chuẩn
 * cho công thức hóa học (SO2 -> SO₂, H2SO4 -> H₂SO₄, Ca(OH)2 -> Ca(OH)₂, Fe^3+ -> Fe³⁺).
 */
export const RichText = ({ text, className = '' }) => {
  if (text === null || text === undefined || text === '') return null;
  const normalized = normalizeChemMarkup(String(text));
  const nodes = [];
  let lastIndex = 0;
  let match;

  MARKUP_TOKEN_RE.lastIndex = 0;
  while ((match = MARKUP_TOKEN_RE.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(normalized.slice(lastIndex, match.index));
    }
    const token = match[0];
    const isSup = token.startsWith('^');
    const val = token[1] === '{' ? token.slice(2, -1) : token.slice(1);
    if (isSup) {
      nodes.push(
        <sup key={`sup-${match.index}`} className="text-[0.75em] leading-none">
          {val}
        </sup>
      );
    } else {
      nodes.push(
        <sub key={`sub-${match.index}`} className="text-[0.75em] leading-none">
          {val}
        </sub>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < normalized.length) {
    nodes.push(normalized.slice(lastIndex));
  }

  return <span className={className}>{nodes}</span>;
};

export default RichText;

