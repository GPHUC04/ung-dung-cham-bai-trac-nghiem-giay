"""
services/exam_exporter.py — Xuất đề thi đã trộn (Mã đề) ra file Word (.docx) chuẩn in ấn
và dựng cấu trúc đề thi hoàn chỉnh cho xem trước / in PDF.
"""
import io
import random
import re
import zipfile
from typing import Any, Dict, List

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from sqlalchemy.orm import Session

from app.models.dethi import DapAnDung, DeThi, DeThi_CauHoi, MaDe
from app.models.nganhang import CauHoiNganHang, LuaChonCauHoi


from typing import cast
from docx.styles.style import ParagraphStyle
from docx.shared import Pt

OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"]
LETTER_TO_IDX = {ch: idx for idx, ch in enumerate(OPTION_LETTERS)}


def _set_cell_border_none(cell) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_borders = OxmlElement("w:tcBorders")
    for border_name in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = OxmlElement(f"w:{border_name}")
        border.set(qn("w:val"), "none")
        tc_borders.append(border)
    tc_pr.append(tc_borders)


def clean_question_text(text: str) -> str:
    """Loại bỏ tiền tố 'Câu X:', 'Bài X.', 'Question X:' còn sót lại trong nội dung câu hỏi."""
    if not text:
        return ""
    cleaned = text.strip()
    # Lặp lại nếu có nhiều lớp tiền tố như 'Câu 1: Câu 6: ...'
    while True:
        m = re.match(r"^(?:câu|cau|bài|bai|question)\s*\d+\s*[:.)-]\s*", cleaned, flags=re.IGNORECASE)
        if m:
            cleaned = cleaned[m.end():].strip()
        else:
            break
    # Viết hoa chữ cái đầu tiên nếu có
    if cleaned and cleaned[0].islower():
        cleaned = cleaned[0].upper() + cleaned[1:]
    return cleaned


def clean_option_text(text: str) -> str:
    """Loại bỏ tiền tố 'A.', 'B:', '1.' nếu có trong nội dung phương án lựa chọn."""
    if not text:
        return ""
    cleaned = text.strip()
    m = re.match(r"^[A-Ha-h0-9]\s*[:.)-]\s*", cleaned)
    if m:
        cleaned = cleaned[m.end():].strip()
    return cleaned


def _set_cell_box_border(cell) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_borders = OxmlElement("w:tcBorders")
    for border_name in ("top", "left", "bottom", "right"):
        border = OxmlElement(f"w:{border_name}")
        border.set(qn("w:val"), "single")
        border.set(qn("w:sz"), "8")
        border.set(qn("w:color"), "1E293B")
        tc_borders.append(border)
    tc_pr.append(tc_borders)


def build_ma_de_paper_data(db: Session, de_thi: DeThi, ma_de: MaDe) -> Dict[str, Any]:
    """
    Dựng lại danh sách câu hỏi và phương án A/B/C/D cho một Mã đề cụ thể,
    đảm bảo:
    - Thứ tự câu hỏi khớp 100% với MaDe.ThuTuCauHoi_JSON.
    - Phương án đúng nằm tại đúng chữ cái lưu trong bảng DapAnDung.
    - Các phương án nhiễu được sắp xếp nhất quán theo (MaMaDe, MaDeThiCauHoi).
    """
    dt_ch_map: Dict[int, DeThi_CauHoi] = {
        item.MaDeThiCauHoi: item
        for item in db.query(DeThi_CauHoi)
        .filter(DeThi_CauHoi.MaDeThi == de_thi.MaDeThi)
        .all()
    }

    dap_an_map: Dict[int, str] = {
        da.MaDeThiCauHoi: da.DapAnDung
        for da in db.query(DapAnDung)
        .filter(DapAnDung.MaMaDe == ma_de.MaMaDe)
        .all()
    }

    thu_tu = ma_de.ThuTuCauHoi_JSON or {}
    sorted_positions = sorted(thu_tu.keys(), key=lambda k: int(k))

    questions_out: List[Dict[str, Any]] = []
    for pos_key in sorted_positions:
        dt_ch_id = thu_tu[pos_key]
        dt_ch = dt_ch_map.get(dt_ch_id)
        if not dt_ch:
            continue

        ch = (
            db.query(CauHoiNganHang)
            .filter(CauHoiNganHang.MaCauHoiNH == dt_ch.MaCauHoiNH)
            .first()
        )
        if not ch:
            continue

        raw_options: List[LuaChonCauHoi] = (
            db.query(LuaChonCauHoi)
            .filter(LuaChonCauHoi.MaCauHoiNH == ch.MaCauHoiNH)
            .order_by(LuaChonCauHoi.ThuTuHienThi)
            .all()
        )

        target_letter = dap_an_map.get(dt_ch_id, "A")
        target_idx = LETTER_TO_IDX.get(target_letter, 0)

        correct_opts = [o for o in raw_options if o.LaDapAnDung]
        wrong_opts = [o for o in raw_options if not o.LaDapAnDung]

        # Xáo các phương án nhiễu ổn định theo (MaMaDe, MaDeThiCauHoi)
        rng = random.Random(ma_de.MaMaDe * 1000003 + dt_ch_id)
        rng.shuffle(wrong_opts)

        ordered_opts: List[LuaChonCauHoi] = []
        total_opts = len(raw_options)
        target_idx = min(target_idx, max(total_opts - 1, 0))

        wrong_iter = iter(wrong_opts)
        correct_iter = iter(correct_opts)
        for i in range(total_opts):
            if i == target_idx:
                opt = next(correct_iter, None) or next(wrong_iter, None)
            else:
                opt = next(wrong_iter, None) or next(correct_iter, None)
            if opt is not None:
                ordered_opts.append(opt)

        cleaned_noi_dung = clean_question_text(ch.NoiDung)

        questions_out.append({
            "stt": int(pos_key),
            "NoiDung": cleaned_noi_dung,
            "DapAnDung": target_letter,
            "lua_chon": [
                {
                    "nhan": OPTION_LETTERS[idx] if idx < len(OPTION_LETTERS) else str(idx + 1),
                    "NoiDung": clean_option_text(opt.NoiDungLuaChon),
                    "LaDapAnDung": opt.LaDapAnDung,
                }
                for idx, opt in enumerate(ordered_opts)
            ],
        })

    ten_mon = de_thi.mon_hoc.TenDanhMuc if de_thi.mon_hoc else "Trắc nghiệm"
    return {
        "MaDeThi": de_thi.MaDeThi,
        "TenDeThi": de_thi.TenDeThi,
        "TenMonHoc": ten_mon,
        "SoCau": len(questions_out),
        "MaMaDe": ma_de.MaMaDe,
        "SoHieuMaDe": ma_de.SoHieuMaDe,
        "questions": questions_out,
    }


_UNI_SUB_TO_ASCII = str.maketrans("₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎", "0123456789+-=()")
_UNI_SUP_TO_ASCII = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾", "0123456789+-=()")

# Ký hiệu các nguyên tố hóa học (2 chữ cái đứng trước 1 chữ cái để khớp tham lam đúng)
_CHEM_ELEMENTS = (
    "He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Sc|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|"
    "Rb|Sr|Zr|Nb|Mo|Ru|Rh|Pd|Ag|Cd|In|Sn|Sb|Te|Xe|Cs|Ba|La|Ce|Nd|Eu|Gd|Tb|Dy|Ho|Er|"
    "Tm|Yb|Lu|Hf|Ta|Re|Os|Ir|Pt|Au|Hg|Tl|Pb|Bi|Po|At|Rn|Fr|Ra|Ac|Th|Pa|Np|Pu|Am|Cm|"
    "H|B|C|N|O|F|P|S|K|V|Y|I|W|U"
)
# Đơn chất phổ biến 1 nguyên tố kèm chỉ số (VD: O2, H2, N2, Cl2, Br2, I2, F2, O3, P4, S8)
_SINGLE_ELEM_MOLECULES = {"H2", "N2", "O2", "O3", "F2", "Cl2", "Br2", "I2", "P4", "S8"}
_CHEM_UNIT = rf"(?:(?:{_CHEM_ELEMENTS})\d*|\((?:(?:{_CHEM_ELEMENTS})\d*)+\)\d*)"
_CHEM_TOKEN_RE = re.compile(rf"(?<![A-Za-z0-9_])({_CHEM_UNIT}+)(?![A-Za-z0-9_])")
_CHEM_PART_RE = re.compile(rf"({_CHEM_ELEMENTS}|\))(\d+)")


def _normalize_chem_and_unicode(text: str) -> str:
    """
    Chuẩn hóa chỉ số dưới/trên Unicode (SO₂, Fe³⁺) và công thức hóa học viết thường
    (SO2, H2SO4, Ca(OH)2, Al2(SO4)3, O2...) thành cú pháp _{...} / ^{...} để xuất Word chuẩn.
    """
    # 1. Chuyển chuỗi chỉ số Unicode sang _{...} / ^{...}
    out = re.sub(
        r"[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]+",
        lambda m: f"_{{{m.group(0).translate(_UNI_SUB_TO_ASCII)}}}",
        text,
    )
    out = re.sub(
        r"[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾]+",
        lambda m: f"^{{{m.group(0).translate(_UNI_SUP_TO_ASCII)}}}",
        out,
    )

    # 2. Nhận diện công thức hóa học viết liền không có dấu _ (VD: SO2, H2SO4, Ca(OH)2)
    def _repl_chem(m: re.Match) -> str:
        tok = m.group(1)
        if not any(ch.isdigit() for ch in tok):
            return tok
        # Nếu là đơn chất 1 nguyên tố (VD: O2, Cl2) -> chỉ nhận danh sách phân tử hóa học thực tế
        elem_matches = re.findall(rf"(?:{_CHEM_ELEMENTS})", tok)
        if len(elem_matches) == 1 and "(" not in tok:
            if tok not in _SINGLE_ELEM_MOLECULES:
                return tok
        return _CHEM_PART_RE.sub(r"\1_{\2}", tok)

    return _CHEM_TOKEN_RE.sub(_repl_chem, out)


def _add_formatted_runs(paragraph, text: str, bold: bool = False, underline: bool = False, color: RGBColor | None = None) -> None:
    """Thêm text vào paragraph Word, tự động chuyển ^, _, chỉ số Unicode và công thức hóa học (SO2 -> SO₂)."""
    if not text:
        return
    # Bỏ dấu $ bao quanh công thức nếu có để hiển thị sạch trong Word
    cleaned = _normalize_chem_and_unicode(text.replace("$$", "").replace("$", ""))
    pattern = re.compile(r"(\^\{[^}]+\}|\^[a-zA-Z0-9+-]+|_\{[^}]+\}|_[a-zA-Z0-9]+)")
    pos = 0
    for m in pattern.finditer(cleaned):
        if m.start() > pos:
            r = paragraph.add_run(cleaned[pos:m.start()])
            r.bold = bold
            r.underline = underline
            if color:
                r.font.color.rgb = color
        token = m.group(0)
        is_sup = token.startswith("^")
        val = token[2:-1] if token[1] == "{" else token[1:]
        r_math = paragraph.add_run(val)
        r_math.bold = bold
        r_math.underline = underline
        if color:
            r_math.font.color.rgb = color
        if is_sup:
            r_math.font.superscript = True
        else:
            r_math.font.subscript = True
        pos = m.end()
    if pos < len(cleaned):
        r = paragraph.add_run(cleaned[pos:])
        r.bold = bold
        r.underline = underline
        if color:
            r.font.color.rgb = color


def build_exam_paper_docx(paper_data: Dict[str, Any], include_answer_key: bool = False) -> bytes:
    """
    Tạo tệp Word (.docx) chuẩn in ấn A4 cho một Mã đề.
    """
    doc = Document()

    # Căn lề chuẩn in ấn (0.65 inch)
    for section in doc.sections:
        section.top_margin = Inches(0.6)
        section.bottom_margin = Inches(0.6)
        section.left_margin = Inches(0.7)
        section.right_margin = Inches(0.7)

    normal_style = cast(ParagraphStyle, doc.styles["Normal"])

    normal_style.font.name = "Times New Roman"
    normal_style.font.size = Pt(12)
    # Bảng tiêu đề 2 cột
    header_table = doc.add_table(rows=1, cols=2)
    header_table.autofit = False
    header_table.columns[0].width = Inches(3.8)
    header_table.columns[1].width = Inches(3.2)

    left_cell = header_table.cell(0, 0)
    right_cell = header_table.cell(0, 1)
    _set_cell_border_none(left_cell)
    _set_cell_border_none(right_cell)

    p_left = left_cell.paragraphs[0]
    p_left.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_left.paragraph_format.space_after = Pt(2)
    r1 = p_left.add_run("ĐỀ KIỂM TRA TRẮC NGHIỆM\n")
    r1.bold = True
    r1.font.size = Pt(12)
    r2 = p_left.add_run(f"Môn: {paper_data['TenMonHoc']}\n")
    r2.bold = True
    r2.font.size = Pt(12)
    r3 = p_left.add_run(f"Số lượng: {paper_data['SoCau']} câu hỏi")
    r3.italic = True
    r3.font.size = Pt(11)

    p_right = right_cell.paragraphs[0]
    p_right.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_right.paragraph_format.space_after = Pt(2)
    rt1 = p_right.add_run(f"{paper_data['TenDeThi'].upper()}\n")
    rt1.bold = True
    rt1.font.size = Pt(12)
    rt2 = p_right.add_run("Thời gian làm bài: ....... phút\n")
    rt2.italic = True
    rt2.font.size = Pt(11)

    # Khung Mã đề nổi bật
    code_box = doc.add_table(rows=1, cols=2)
    code_box.autofit = False
    code_box.columns[0].width = Inches(5.3)
    code_box.columns[1].width = Inches(1.7)

    info_cell = code_box.cell(0, 0)
    _set_cell_border_none(info_cell)
    p_info = info_cell.paragraphs[0]
    p_info.paragraph_format.space_before = Pt(6)
    p_info.paragraph_format.space_after = Pt(6)
    p_info.add_run("Họ và tên thí sinh: .........................................................\n")
    p_info.add_run("Lớp: .........................   Số báo danh: ............................")

    ma_de_cell = code_box.cell(0, 1)
    _set_cell_box_border(ma_de_cell)
    p_md = ma_de_cell.paragraphs[0]
    p_md.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_md.paragraph_format.space_before = Pt(6)
    p_md.paragraph_format.space_after = Pt(6)
    rmd = p_md.add_run(f"MÃ ĐỀ: {paper_data['SoHieuMaDe']}")
    rmd.bold = True
    rmd.font.size = Pt(13)

    # Đường kẻ phân cách
    p_sep = doc.add_paragraph()
    p_sep.paragraph_format.space_before = Pt(4)
    p_sep.paragraph_format.space_after = Pt(8)
    p_sep.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_sep = p_sep.add_run("─" * 58)
    r_sep.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    # Danh sách câu hỏi
    for q in paper_data["questions"]:
        p_q = doc.add_paragraph()
        p_q.paragraph_format.space_before = Pt(4)
        p_q.paragraph_format.space_after = Pt(2)
        p_q.paragraph_format.keep_with_next = True

        r_num = p_q.add_run(f"Câu {q['stt']}: ")
        r_num.bold = True
        _add_formatted_runs(p_q, q["NoiDung"])

        opts = q["lua_chon"]
        max_len = max((len(o["NoiDung"]) for o in opts), default=0)

        # Nếu phương án ngắn (< 24 ký tự) -> xếp 4 phương án trên 1 dòng; trung bình (< 48) -> 2 cột; dài -> mỗi dòng 1 phương án
        if max_len <= 22 and len(opts) <= 4:
            p_opt = doc.add_paragraph()
            p_opt.paragraph_format.left_indent = Inches(0.25)
            p_opt.paragraph_format.space_after = Pt(4)
            for idx, opt in enumerate(opts):
                if idx > 0:
                    p_opt.add_run("      ")
                r_lbl = p_opt.add_run(f"{opt['nhan']}. ")
                r_lbl.bold = True
                if include_answer_key and opt["LaDapAnDung"]:
                    r_lbl.underline = True
                is_ans = include_answer_key and opt["LaDapAnDung"]
                _add_formatted_runs(
                    p_opt,
                    opt["NoiDung"],
                    bold=is_ans,
                    color=RGBColor(0x05, 0x96, 0x69) if is_ans else None,
                )
        elif max_len <= 48 and len(opts) <= 4:
            for row_start in range(0, len(opts), 2):
                p_opt = doc.add_paragraph()
                p_opt.paragraph_format.left_indent = Inches(0.25)
                p_opt.paragraph_format.space_after = Pt(2)
                for idx in range(row_start, min(row_start + 2, len(opts))):
                    opt = opts[idx]
                    if idx > row_start:
                        p_opt.add_run("          ")
                    r_lbl = p_opt.add_run(f"{opt['nhan']}. ")
                    r_lbl.bold = True
                    if include_answer_key and opt["LaDapAnDung"]:
                        r_lbl.underline = True
                    is_ans = include_answer_key and opt["LaDapAnDung"]
                    _add_formatted_runs(
                        p_opt,
                        opt["NoiDung"],
                        bold=is_ans,
                        color=RGBColor(0x05, 0x96, 0x69) if is_ans else None,
                    )
        else:
            for opt in opts:
                p_opt = doc.add_paragraph()
                p_opt.paragraph_format.left_indent = Inches(0.25)
                p_opt.paragraph_format.space_after = Pt(2)
                r_lbl = p_opt.add_run(f"{opt['nhan']}. ")
                r_lbl.bold = True
                if include_answer_key and opt["LaDapAnDung"]:
                    r_lbl.underline = True
                is_ans = include_answer_key and opt["LaDapAnDung"]
                _add_formatted_runs(
                    p_opt,
                    opt["NoiDung"],
                    bold=is_ans,
                    color=RGBColor(0x05, 0x96, 0x69) if is_ans else None,
                )

    p_end = doc.add_paragraph()
    p_end.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_end.paragraph_format.space_before = Pt(12)
    r_end = p_end.add_run("----------- HẾT -----------")
    r_end.bold = True

    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf.read()


def build_all_ma_de_zip(
    db: Session, de_thi: DeThi, ma_de_list: List[MaDe], include_answer_key: bool = False
) -> bytes:
    """Đóng gói tất cả mã đề (.docx) thành 1 file .zip để giáo viên tải 1 lần."""
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for md in ma_de_list:
            paper_data = build_ma_de_paper_data(db, de_thi, md)
            docx_bytes = build_exam_paper_docx(paper_data, include_answer_key=include_answer_key)
            zf.writestr(f"De_{de_thi.MaDeThi}_MaDe_{md.SoHieuMaDe}.docx", docx_bytes)
    zip_buf.seek(0)
    return zip_buf.read()

