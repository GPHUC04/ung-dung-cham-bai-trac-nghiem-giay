"""
services/word_parser.py — Bóc tách đề thi trắc nghiệm từ file Word (.docx) (GV-10 Giai đoạn 1)
Hỗ trợ nhận diện đáp án đúng bằng:
- Dòng "Đáp án: A" hoặc dấu "*" (*A. / A*.)
- Highlight (tô nền vàng/màu)
- Tô màu chữ (đỏ, xanh...)
- Gạch chân (underline)
- In đậm (bold)
Áp dụng nguyên tắc "phương án khác biệt" (bỏ qua phần nhãn A./B./C./D.) để tránh nhầm lẫn khi giáo viên in đậm cả nhãn.
"""
import io
import re
from dataclasses import dataclass
from typing import List, Dict, Any, Tuple
from docx import Document
from docx.document import Document as DocxDocument
from docx.shared import RGBColor
from docx.enum.text import WD_COLOR_INDEX
from docx.oxml.ns import qn


@dataclass
class CharFmt:
    bold: bool = False
    underline: bool = False
    color: str = ""
    highlight: bool = False


def _extract_run_fmt(run) -> CharFmt:
    bold = bool(run.bold)
    underline = bool(run.underline)

    color = ""
    try:
        if run.font.color and run.font.color.rgb:
            rgb_str = str(run.font.color.rgb).upper()
            if rgb_str not in ("000000", "AUTO", "NONE"):
                color = rgb_str
    except Exception:
        pass

    if not color:
        rPr = run._element.find(qn("w:rPr"))
        if rPr is not None:
            c_el = rPr.find(qn("w:color"))
            if c_el is not None:
                val = (c_el.get(qn("w:val")) or "").upper()
                if val and val not in ("000000", "AUTO", "NONE"):
                    color = val

    highlight = bool(run.font.highlight_color)
    if not highlight:
        rPr = run._element.find(qn("w:rPr"))
        if rPr is not None:
            hl_el = rPr.find(qn("w:highlight"))
            shd_el = rPr.find(qn("w:shd"))
            if hl_el is not None and (hl_el.get(qn("w:val")) or "").lower() != "none":
                highlight = True
            elif shd_el is not None:
                fill = (shd_el.get(qn("w:fill")) or "").upper()
                if fill and fill not in ("AUTO", "FFFFFF", "NONE"):
                    highlight = True

    return CharFmt(bold=bold, underline=underline, color=color, highlight=highlight)


_SUBSCRIPT_MAP = str.maketrans("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")
_SUPERSCRIPT_MAP = str.maketrans("0123456789+-=()", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾")


def _get_run_vert_align(run) -> str:
    """Trả về 'subscript', 'superscript', hoặc '' từ thuộc tính font hoặc XML w:vertAlign."""
    try:
        if run.font.subscript:
            return "subscript"
        if run.font.superscript:
            return "superscript"
    except Exception:
        pass
    rPr = run._element.find(qn("w:rPr"))
    if rPr is not None:
        va = rPr.find(qn("w:vertAlign"))
        if va is not None:
            val = (va.get(qn("w:val")) or "").lower()
            if val in ("subscript", "superscript"):
                return val
    return ""


def _extract_paragraph_lines(paragraph) -> List[Tuple[str, List[CharFmt]]]:
    """Trả về danh sách các dòng (text, list CharFmt từng ký tự) trong 1 paragraph."""
    full_text_parts: List[str] = []
    full_fmts: List[CharFmt] = []

    for run in paragraph.runs:
        txt = run.text or ""
        if not txt:
            continue
        vert = _get_run_vert_align(run)
        if vert == "subscript":
            txt = txt.translate(_SUBSCRIPT_MAP)
        elif vert == "superscript":
            txt = txt.translate(_SUPERSCRIPT_MAP)
        fmt = _extract_run_fmt(run)
        for ch in txt:
            full_text_parts.append(ch)
            full_fmts.append(fmt)

    if not full_text_parts:
        raw = paragraph.text or ""
        if raw.strip():
            return [(raw.strip(), [CharFmt() for _ in raw.strip()])]
        return []

    full_str = "".join(full_text_parts)
    # Tách theo \n hoặc \r nếu trong 1 paragraph có soft-break (Shift+Enter)
    lines: List[Tuple[str, List[CharFmt]]] = []
    start = 0
    for idx, ch in enumerate(full_str):
        if ch in ("\n", "\r"):
            seg = full_str[start:idx].strip()
            if seg:
                lead = len(full_str[start:idx]) - len(full_str[start:idx].lstrip())
                s_idx = start + lead
                e_idx = s_idx + len(seg)
                lines.append((seg, full_fmts[s_idx:e_idx]))
            start = idx + 1

    tail = full_str[start:].strip()
    if tail:
        lead = len(full_str[start:]) - len(full_str[start:].lstrip())
        s_idx = start + lead
        e_idx = s_idx + len(tail)
        lines.append((tail, full_fmts[s_idx:e_idx]))

    return lines


def _iter_all_lines(doc: DocxDocument) -> List[Tuple[str, List[CharFmt]]]:
    """Lấy tất cả dòng từ paragraphs và tables theo thứ tự xuất hiện."""
    lines: List[Tuple[str, List[CharFmt]]] = []
    body = doc.element.body
    para_map = {p._element: p for p in doc.paragraphs}
    table_map = {t._element: t for t in doc.tables}

    for child in body:
        if child in para_map:
            lines.extend(_extract_paragraph_lines(para_map[child]))
        elif child in table_map:
            tbl = table_map[child]
            for row in tbl.rows:
                for cell in row.cells:
                    for p in cell.paragraphs:
                        lines.extend(_extract_paragraph_lines(p))
    return lines


def _calc_option_signature(fmts: List[CharFmt], text: str) -> Dict[str, Any]:
    """Tính tỷ lệ định dạng nổi bật trên phần nội dung (bỏ qua khoảng trắng)."""
    non_space = [f for ch, f in zip(text, fmts) if not ch.isspace()]
    total = len(non_space) or 1

    bold_ratio = sum(1 for f in non_space if f.bold) / total
    under_ratio = sum(1 for f in non_space if f.underline) / total
    hl_ratio = sum(1 for f in non_space if f.highlight) / total
    colors = [f.color for f in non_space if f.color]
    color_ratio = len(colors) / total

    return {
        "has_highlight": hl_ratio >= 0.3,
        "has_color": color_ratio >= 0.3,
        "main_color": colors[0] if colors else "",
        "has_underline": under_ratio >= 0.3,
        "has_bold": bold_ratio >= 0.5,
    }


def _detect_correct_option(
    opt_sigs: List[Dict[str, Any]],
    explicit_idx: int,
    star_idx: int,
) -> Tuple[int, str]:
    """
    Xác định đáp án đúng theo thứ tự ưu tiên:
    Dòng đáp án > Dấu * > Highlight > Tô màu chữ > Gạch chân > In đậm.
    Chỉ nhận diện khi duy nhất 1 phương án khác biệt so với các phương án còn lại.
    """
    if explicit_idx >= 0:
        return explicit_idx, "Dòng đáp án"
    if star_idx >= 0:
        return star_idx, "Dấu *"

    checks = [
        ("has_highlight", "Highlight"),
        ("has_color", "Tô màu chữ"),
        ("has_underline", "Gạch chân"),
        ("has_bold", "In đậm"),
    ]
    for key, label in checks:
        matched = [i for i, sig in enumerate(opt_sigs) if sig.get(key)]
        if len(matched) == 1:
            return matched[0], label

    return -1, "Cần xác nhận"


def parse_docx_exam(raw_bytes: bytes) -> List[Dict[str, Any]]:
    """Đọc file .docx và bóc tách danh sách câu hỏi + 4 lựa chọn + đáp án đúng."""
    doc = Document(io.BytesIO(raw_bytes))
    all_lines = _iter_all_lines(doc)

    letter_to_idx = {"A": 0, "B": 1, "C": 2, "D": 3}
    q_start_re = re.compile(r"^(?:câu|bài|bai)\s*\d+\s*[:.)]\s*(.*)$", re.IGNORECASE)
    ans_line_re = re.compile(r"^(?:đáp\s*án|dap\s*an|answer)\s*[:.]?\s*([A-Da-d])\b", re.IGNORECASE)
    solution_line_re = re.compile(
        r"^(?:lời\s*giải|loi\s*giai|giải\s*thích|giai\s*thich|hướng\s*dẫn|huong\s*dan)\s*[:.]?\s*(.*)$",
        re.IGNORECASE,
    )
    solution_pick_re = re.compile(r"(?:chọn|chon|đáp\s*án|dap\s*an)\s*([A-Da-d])\b", re.IGNORECASE)
    opt_token_re = re.compile(r"(?:^|\s)(\*?[A-Da-d]\*?\s*[.):])\s*")

    questions_raw: List[Dict[str, Any]] = []
    current_q: Dict[str, Any] | None = None

    def _extract_difficulty(text: str) -> tuple[str, str]:
        tag_map = [
            (r"\[\s*VDC\s*\]|\(\s*vận\s*dụng\s*cao\s*\)", "VAN_DUNG_CAO"),
            (r"\[\s*VD\s*\]|\(\s*vận\s*dụng\s*\)", "VAN_DUNG"),
            (r"\[\s*TH\s*\]|\(\s*thông\s*hiểu\s*\)", "THONG_HIEU"),
            (r"\[\s*NB\s*\]|\(\s*nhận\s*biết\s*\)", "NHAN_BIET"),
        ]
        level = "NHAN_BIET"
        cleaned = text
        for pattern, mapped_level in tag_map:
            m = re.search(pattern, cleaned, flags=re.IGNORECASE)
            if m:
                level = mapped_level
                cleaned = re.sub(pattern, "", cleaned, flags=re.IGNORECASE)
                break
        cleaned = " ".join(cleaned.split()).strip()
        return cleaned, level

    def finalize_question(q: Dict[str, Any]):
        if not q["q_texts"] or not any(q["opts"]):
            return
        ans_idx, source = _detect_correct_option(
            q["opt_sigs"],
            q["explicit_idx"],
            q["star_idx"],
        )
        raw_noi_dung = " ".join(q["q_texts"]).strip()
        noi_dung, muc_do = _extract_difficulty(raw_noi_dung)
        questions_raw.append({
            "NoiDung": noi_dung,
            "lua_chon": [t.strip() for t in q["opts"]],
            "DapAnDungIndex": ans_idx,
            "MucDoNhanThuc": muc_do,
            "detect_source": source,
        })

    for line_text, line_fmts in all_lines:
        m_q = q_start_re.match(line_text)
        if m_q:
            if current_q is not None:
                finalize_question(current_q)
            q_body = m_q.group(1).strip()
            current_q = {
                "q_texts": [q_body] if q_body else [],
                "opts": ["", "", "", ""],
                "opt_sigs": [{}, {}, {}, {}],
                "explicit_idx": -1,
                "star_idx": -1,
            }
            continue

        if current_q is None:
            continue

        m_ans = ans_line_re.match(line_text)
        if m_ans:
            current_q["explicit_idx"] = letter_to_idx[m_ans.group(1).upper()]
            continue

        m_sol = solution_line_re.match(line_text)
        if m_sol:
            if current_q["explicit_idx"] == -1:
                m_pick = solution_pick_re.search(m_sol.group(1))
                if m_pick:
                    current_q["explicit_idx"] = letter_to_idx[m_pick.group(1).upper()]
            continue

        # Tìm các nhãn A. B. C. D. trong cùng 1 dòng (hỗ trợ cả 1 phương án/dòng hoặc nhiều phương án/dòng)
        matches = list(opt_token_re.finditer(line_text))
        if matches:
            # Nếu trước A. còn chữ thuộc câu hỏi
            prefix_text = line_text[: matches[0].start()].strip()
            if prefix_text and not any(current_q["opts"]):
                current_q["q_texts"].append(prefix_text)

            for m_idx, m in enumerate(matches):
                marker = m.group(1)
                letter_match = re.search(r"([A-Da-d])", marker)
                if not letter_match:
                    continue
                opt_idx = letter_to_idx[letter_match.group(1).upper()]
                if "*" in marker:
                    current_q["star_idx"] = opt_idx

                content_start = m.end()
                content_end = matches[m_idx + 1].start() if m_idx + 1 < len(matches) else len(line_text)
                opt_text = line_text[content_start:content_end].strip()
                opt_fmts = line_fmts[content_start:content_end]

                current_q["opts"][opt_idx] = opt_text
                current_q["opt_sigs"][opt_idx] = _calc_option_signature(opt_fmts, opt_text)
        else:
            # Dòng văn bản tiếp theo của câu hỏi (chưa gặp phương án nào)
            if not any(current_q["opts"]):
                current_q["q_texts"].append(line_text)

    if current_q is not None:
        finalize_question(current_q)

    return questions_raw


def build_sample_exam_docx() -> bytes:
    """Tạo file Word (.docx) mẫu minh họa 4 cách đánh dấu đáp án đúng."""
    doc = Document()
    title = doc.add_heading("ĐỀ THI TRẮC NGHIỆM MẪU (IMPORT WORD)", level=2)
    intro = doc.add_paragraph(
        "Hướng dẫn: Giữ cấu trúc Câu 1:, A. B. C. D. và đánh dấu đáp án đúng bằng 1 trong các cách: "
        "Tô màu chữ (đỏ), Highlight vàng, Gạch chân, hoặc In đậm phần nội dung đáp án đúng."
    )
    intro.runs[0].italic = True

    # Câu 1: Tô đỏ + In đậm
    doc.add_paragraph("Câu 1: Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là thành phố nào?")
    p1_a = doc.add_paragraph("A. ")
    r1 = p1_a.add_run("Hà Nội")
    r1.bold = True
    r1.font.color.rgb = RGBColor(0xFF, 0x00, 0x00)
    doc.add_paragraph("B. TP. Hồ Chí Minh")
    doc.add_paragraph("C. Đà Nẵng")
    doc.add_paragraph("D. Hải Phòng")

    # Câu 2: Highlight vàng
    doc.add_paragraph("Câu 2: Kết quả của phép tính 2 + 2 × 3 bằng bao nhiêu?")
    doc.add_paragraph("A. 12")
    p2_b = doc.add_paragraph("B. ")
    r2 = p2_b.add_run("8")
    r2.font.highlight_color = WD_COLOR_INDEX.YELLOW
    doc.add_paragraph("C. 10")
    doc.add_paragraph("D. 6")

    # Câu 3: Gạch chân
    doc.add_paragraph("Câu 3: Ngôn ngữ lập trình nào được sử dụng cho FastAPI ở Backend?")
    doc.add_paragraph("A. Java")
    doc.add_paragraph("B. C#")
    p3_c = doc.add_paragraph("C. ")
    r3 = p3_c.add_run("Python")
    r3.underline = True
    doc.add_paragraph("D. Ruby")

    # Câu 4: In đậm
    doc.add_paragraph("Câu 4: Thuật toán nào được dùng để hoán vị ngẫu nhiên mã đề thi?")
    doc.add_paragraph("A. Quick Sort")
    doc.add_paragraph("B. Binary Search")
    doc.add_paragraph("C. Bubble Sort")
    p4_d = doc.add_paragraph("D. ")
    r4 = p4_d.add_run("Fisher–Yates Shuffle")
    r4.bold = True

    stream = io.BytesIO()
    doc.save(stream)
    stream.seek(0)
    return stream.read()

