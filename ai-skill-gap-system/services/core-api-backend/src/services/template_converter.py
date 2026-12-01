"""Single-source notification template converter & renderer (.txt, .docx, .pdf).

Storage format (body_template): lightweight plain-text markup:
  - **bold**           -> <strong>bold</strong>
  - • item / 1. item   -> list lines (preserving indentation)
  - [label](url)       -> <a href="url">label</a>
  - blank lines        -> preserved 1:1
  - Tab                -> 4 spaces ("    ")

HTML is ALWAYS generated on-the-fly from body_template via render_body_html()
for both preview and Gmail delivery, and sanitized with nh3.
"""
from __future__ import annotations

import html
import io
import re
import zipfile
import xml.etree.ElementTree as ET
from typing import Dict, List, Tuple

import nh3

ALLOWED_TAGS = {
    "p", "br", "strong", "b", "em", "u",
    "ul", "ol", "li", "a", "h1", "h2", "h3",
    "table", "thead", "tbody", "tr", "th", "td",
}
ALLOWED_ATTRIBUTES = {
    "a": {"href", "style"},
    "p": {"style"},
    "strong": {"style"},
    "b": {"style"},
    "em": {"style"},
    "u": {"style"},
    "ul": {"style"},
    "ol": {"style"},
    "li": {"style"},
    "h1": {"style"},
    "h2": {"style"},
    "h3": {"style"},
    "table": {"style"},
    "thead": {"style"},
    "tbody": {"style"},
    "tr": {"style"},
    "th": {"style"},
    "td": {"style"},
}
ALLOWED_URL_SCHEMES = {"http", "https", "mailto", "tel"}
SAFE_URL_RE = re.compile(r"^(?:https?://|mailto:|tel:)", re.IGNORECASE)
MD_LINK_RE = re.compile(r"\[([^\[\]\n]+)\]\(((?:https?://|mailto:|tel:)[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)", re.IGNORECASE)
BARE_URL_RE = re.compile(r"(?<!['\"=(])(https?://[^\s<>\"']+)", re.IGNORECASE)
BOLD_RE = re.compile(r"\*\*([^\n*]+(?:\*(?!\*)[^\n*]*)*)\*\*")
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS = {"w": W_NS, "r": R_NS}


def sanitize_html(raw_html: str) -> str:
    """Sanitize generated HTML with nh3 strict allowlist."""
    return nh3.clean(
        raw_html,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        url_schemes=ALLOWED_URL_SCHEMES,
        link_rel="noopener noreferrer",
    )


def extract_txt_template(data: bytes) -> str:
    """Decode .txt preserving every newline and converting Tabs to 4 spaces."""
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("cp1258", errors="replace")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\t", "    ")
    return text


def _is_truthy_toggle(elem) -> bool:
    if elem is None:
        return False
    val = elem.attrib.get(f"{{{W_NS}}}val")
    if val is None:
        return True
    return val.lower() not in ("0", "false", "off", "none")


def _parse_docx_rels(zf: zipfile.ZipFile) -> Dict[str, str]:
    rels: Dict[str, str] = {}
    if "word/_rels/document.xml.rels" not in zf.namelist():
        return rels
    root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
    for rel in root:
        rid = rel.attrib.get("Id", "")
        target = (rel.attrib.get("Target") or "").strip()
        if rid and target and SAFE_URL_RE.match(target):
            rels[rid] = target
    return rels


def _parse_docx_styles(zf: zipfile.ZipFile) -> Tuple[set, set]:
    """Return (heading_style_ids, bold_style_ids)."""
    headings, bolds = set(), set()
    if "word/styles.xml" not in zf.namelist():
        return headings, bolds
    root = ET.fromstring(zf.read("word/styles.xml"))
    for st in root.findall("w:style", NS):
        sid = st.attrib.get(f"{{{W_NS}}}styleId", "")
        name_el = st.find("w:name", NS)
        sname = (name_el.attrib.get(f"{{{W_NS}}}val", "") if name_el is not None else "").lower()
        if sname.startswith("heading") or sname == "title" or sid.lower().startswith("heading") or sid.lower() == "title":
            headings.add(sid)
        rpr = st.find("w:rPr", NS)
        if rpr is not None and _is_truthy_toggle(rpr.find("w:b", NS)):
            bolds.add(sid)
    return headings, bolds


def _parse_docx_numbering(zf: zipfile.ZipFile) -> Dict[Tuple[str, int], str]:
    """Map (numId, ilvl) -> numFmt ('bullet', 'decimal', etc.)."""
    result: Dict[Tuple[str, int], str] = {}
    if "word/numbering.xml" not in zf.namelist():
        return result
    root = ET.fromstring(zf.read("word/numbering.xml"))
    abstract_fmts: Dict[Tuple[str, int], str] = {}
    for ab in root.findall("w:abstractNum", NS):
        ab_id = ab.attrib.get(f"{{{W_NS}}}abstractNumId", "")
        for lvl in ab.findall("w:lvl", NS):
            ilvl = int(lvl.attrib.get(f"{{{W_NS}}}ilvl", "0"))
            nf = lvl.find("w:numFmt", NS)
            fmt = nf.attrib.get(f"{{{W_NS}}}val", "bullet") if nf is not None else "bullet"
            abstract_fmts[(ab_id, ilvl)] = fmt
    for num in root.findall("w:num", NS):
        num_id = num.attrib.get(f"{{{W_NS}}}numId", "")
        ab_ref = num.find("w:abstractNumId", NS)
        if ab_ref is None:
            continue
        ab_id = ab_ref.attrib.get(f"{{{W_NS}}}val", "")
        for (aid, ilvl), fmt in abstract_fmts.items():
            if aid == ab_id:
                result[(num_id, ilvl)] = fmt
    return result


def _run_text(run_el) -> str:
    parts: List[str] = []
    for child in run_el:
        tag = child.tag.split("}")[-1]
        if tag == "t" and child.text:
            parts.append(child.text)
        elif tag == "tab":
            parts.append("    ")
        elif tag in ("br", "cr"):
            parts.append("\n")
    return "".join(parts)


def _run_is_bold(run_el, style_bold: bool) -> bool:
    rpr = run_el.find("w:rPr", NS)
    if rpr is not None:
        b_el = rpr.find("w:b", NS)
        if b_el is not None:
            return _is_truthy_toggle(b_el)
    return style_bold


def _format_bold_segment(text: str) -> str:
    if not text.strip():
        return text
    m = re.match(r"^(\s*)([\s\S]*?)(\s*)$", text)
    if not m:
        return f"**{text}**"
    lead, core, trail = m.groups()
    if core.startswith("**") and core.endswith("**") and len(core) > 4:
        return text
    return f"{lead}**{core}**{trail}"


def _fix_split_placeholders(text: str) -> str:
    """Repair {{placeholder}} accidentally split by ** markers across Word runs."""
    return re.sub(r"\{\{([^{}\n]*?)\*\*[^{}\n]*?\}\}", lambda m: m.group(0).replace("**", ""), text)


def _extract_docx_paragraph(
    p_el,
    rels: Dict[str, str],
    heading_styles: set,
    bold_styles: set,
    num_fmts: Dict[Tuple[str, int], str],
    list_counters: Dict[Tuple[str, int], int],
) -> str:
    ppr = p_el.find("w:pPr", NS)
    style_id = ""
    is_heading = False
    style_bold = False
    prefix = ""

    if ppr is not None:
        pstyle = ppr.find("w:pStyle", NS)
        if pstyle is not None:
            style_id = pstyle.attrib.get(f"{{{W_NS}}}val", "")
            is_heading = style_id in heading_styles or style_id.lower().startswith("heading") or style_id.lower() == "title"
            style_bold = style_id in bold_styles

        numpr = ppr.find("w:numPr", NS)
        if numpr is not None:
            ilvl_el = numpr.find("w:ilvl", NS)
            numid_el = numpr.find("w:numId", NS)
            ilvl = int(ilvl_el.attrib.get(f"{{{W_NS}}}val", "0")) if ilvl_el is not None else 0
            num_id = numid_el.attrib.get(f"{{{W_NS}}}val", "") if numid_el is not None else ""
            if num_id and num_id != "0":
                fmt = num_fmts.get((num_id, ilvl), "bullet")
                indent = "    " * ilvl
                if fmt == "bullet":
                    prefix = f"{indent}• "
                else:
                    key = (num_id, ilvl)
                    list_counters[key] = list_counters.get(key, 0) + 1
                    prefix = f"{indent}{list_counters[key]}. "

    # Collect segments (text, is_bold, url)
    raw_segments: List[Tuple[str, bool, str]] = []
    for child in p_el:
        tag = child.tag.split("}")[-1]
        if tag == "r":
            txt = _run_text(child)
            if txt:
                raw_segments.append((txt, _run_is_bold(child, style_bold), ""))
        elif tag == "hyperlink":
            rid = child.attrib.get(f"{{{R_NS}}}id", "")
            url = rels.get(rid, "")
            h_texts = []
            h_bold = False
            for r_el in child.findall(".//w:r", NS):
                rt = _run_text(r_el)
                if rt:
                    h_texts.append(rt)
                    if _run_is_bold(r_el, style_bold):
                        h_bold = True
            joined = "".join(h_texts)
            if joined:
                raw_segments.append((joined, h_bold, url))

    if not raw_segments:
        return ""

    # Merge adjacent runs with identical (is_bold, url) BEFORE formatting
    merged: List[Tuple[str, bool, str]] = []
    for txt, b, url in raw_segments:
        if merged and merged[-1][1] == b and merged[-1][2] == url:
            prev_t, prev_b, prev_u = merged[-1]
            merged[-1] = (prev_t + txt, prev_b, prev_u)
        else:
            merged.append((txt, b, url))

    # Build paragraph text; if heading, wrap whole heading cleanly in **...**
    if is_heading:
        plain = "".join(
            f"[{t.strip()}]({u})" if (u and t.strip() != u) else t
            for t, _, u in merged
        )
        plain = _fix_split_placeholders(plain)
        return prefix + _format_bold_segment(plain) if plain.strip() else ""

    out_parts: List[str] = []
    for txt, is_bold, url in merged:
        if url:
            label = txt.strip()
            if not label:
                out_parts.append(txt)
            elif label == url:
                out_parts.append(_format_bold_segment(txt) if is_bold else txt)
            else:
                lead = txt[: len(txt) - len(txt.lstrip())]
                trail = txt[len(txt.rstrip()) :]
                link_md = f"[{label}]({url})"
                out_parts.append(lead + (f"**{link_md}**" if is_bold else link_md) + trail)
        else:
            out_parts.append(_format_bold_segment(txt) if is_bold else txt)

    result = _fix_split_placeholders("".join(out_parts))
    return (prefix + result) if result.strip() else ""


def extract_docx_template(data: bytes) -> str:
    """Convert .docx into single-source markup text preserving blank lines, bold, headings, lists, tabs, links, tables."""
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        if "word/document.xml" not in zf.namelist():
            raise ValueError("Tệp Word không hợp lệ")
        rels = _parse_docx_rels(zf)
        heading_styles, bold_styles = _parse_docx_styles(zf)
        num_fmts = _parse_docx_numbering(zf)
        root = ET.fromstring(zf.read("word/document.xml"))

    body = root.find("w:body", NS)
    if body is None:
        return ""

    list_counters: Dict[Tuple[str, int], int] = {}
    lines: List[str] = []
    for child in body:
        tag = child.tag.split("}")[-1]
        if tag == "p":
            lines.append(_extract_docx_paragraph(child, rels, heading_styles, bold_styles, num_fmts, list_counters))
        elif tag == "tbl":
            for tr in child.findall("./w:tr", NS):
                cells: List[str] = []
                for tc in tr.findall("./w:tc", NS):
                    cell_lines = [
                        _extract_docx_paragraph(p, rels, heading_styles, bold_styles, num_fmts, list_counters).strip()
                        for p in tc.findall("./w:p", NS)
                    ]
                    cell_text = " ".join(cl for cl in cell_lines if cl)
                    if cell_text:
                        cells.append(cell_text)
                if cells:
                    lines.append("  •  ".join(cells) if len(cells) > 2 else ": ".join(cells))
    return "\n".join(lines)


def split_title_and_body(markup_text: str, filename: str) -> Tuple[str, str]:
    """Extract clean title (without **) and preserve all blank lines in body."""
    raw_lines = markup_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    non_empty = [(i, ln.strip()) for i, ln in enumerate(raw_lines) if ln.strip()]
    if not non_empty:
        return filename.rsplit(".", 1)[0][:250], ""

    title = ""
    title_idx = -1
    for idx, ln in non_empty[:10]:
        clean_ln = BOLD_RE.sub(r"\1", ln)
        m = re.match(r"^(?:tiêu đề|subject)\s*[:\-]\s*(.+)$", clean_ln, re.IGNORECASE)
        if m:
            title = m.group(1).strip()
            title_idx = idx
            break
    if not title:
        for idx, ln in non_empty[:10]:
            clean_ln = BOLD_RE.sub(r"\1", ln)
            if (
                8 <= len(clean_ln) <= 120
                and "{{" not in clean_ln
                and not clean_ln.lower().startswith(("số:", "ngày:", "bộ phận", "kính gửi", "chào "))
                and clean_ln == clean_ln.upper()
                and any(ch.isalpha() for ch in clean_ln)
            ):
                title = clean_ln
                title_idx = idx
                break
    if not title:
        title = filename.rsplit(".", 1)[0].replace("_", " ").strip() or BOLD_RE.sub(r"\1", non_empty[0][1])

    title = re.sub(r"[\r\n]+", " ", BOLD_RE.sub(r"\1", title)).strip()[:280]
    if title_idx >= 0:
        body_lines = [ln for i, ln in enumerate(raw_lines) if i != title_idx]
        # Strip only leading blank lines before the first content line, preserving all internal blank lines
        while body_lines and not body_lines[0].strip():
            body_lines.pop(0)
    else:
        body_lines = list(raw_lines)
        while body_lines and not body_lines[0].strip():
            body_lines.pop(0)
    while body_lines and not body_lines[-1].strip():
        body_lines.pop()

    body = "\n".join(body_lines)
    if len(body) > 5900:
        body = body[:5900]
    return title, body


def render_body_plain(markup_text: str) -> str:
    """Produce text/plain fallback: [label](url) -> 'label (url)', strip **bold** markers."""
    text = (markup_text or "").replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    ")
    text = MD_LINK_RE.sub(lambda m: m.group(2) if m.group(1).strip() == m.group(2).strip() else f"{m.group(1)} ({m.group(2)})", text)
    text = BOLD_RE.sub(r"\1", text)
    return text


def _preserve_spaces_html(segment: str) -> str:
    """Preserve Tab (4 spaces) and multi-space indentation in HTML without breaking tags."""
    segment = segment.replace("\t", "    ")
    return re.sub(r" {2,}", lambda m: "&nbsp;" * len(m.group(0)), segment)


def _format_inline_html(raw_line: str) -> str:
    """Escape raw HTML first (XSS-safe), then convert [text](url), bare URLs, **bold**, and spaces."""
    escaped = html.escape(raw_line, quote=False)
    tokens: Dict[str, str] = {}

    def _stash(html_fragment: str) -> str:
        key = f"\x00LINK{len(tokens)}\x00"
        tokens[key] = html_fragment
        return key

    # 1. Markdown links [label](url) (url was escaped for & -> &amp;, unescape before re-escaping in href)
    def _md_link_sub(m):
        label_esc = m.group(1)
        url_raw = html.unescape(m.group(2))
        if not SAFE_URL_RE.match(url_raw):
            return m.group(0)
        href = html.escape(url_raw, quote=True)
        label_html = BOLD_RE.sub(r"<strong>\1</strong>", label_esc)
        return _stash(f'<a href="{href}" style="color:#1a73e8;text-decoration:underline">{label_html}</a>')

    escaped = MD_LINK_RE.sub(_md_link_sub, escaped)

    # 2. Bare URLs https://...
    def _bare_url_sub(m):
        url_esc = m.group(1)
        trail = ""
        while url_esc and url_esc[-1] in ".,;:!?)":
            trail = url_esc[-1] + trail
            url_esc = url_esc[:-1]
        url_raw = html.unescape(url_esc)
        href = html.escape(url_raw, quote=True)
        return _stash(f'<a href="{href}" style="color:#1a73e8;text-decoration:underline">{url_esc}</a>') + trail

    escaped = BARE_URL_RE.sub(_bare_url_sub, escaped)

    # 3. Bold **...**
    escaped = BOLD_RE.sub(r"<strong>\1</strong>", escaped)

    # 4. Preserve tabs / multiple spaces outside tags
    parts = re.split(r"(<[^>]+>)", escaped)
    escaped = "".join(p if p.startswith("<") else _preserve_spaces_html(p) for p in parts)

    # 5. Restore stashed links
    for key, frag in tokens.items():
        escaped = escaped.replace(key, frag)
    return escaped


def render_body_html(markup_text: str) -> str:
    """Shared single-source renderer: body_template -> Gmail-compatible inline-styled sanitized HTML."""
    text = (markup_text or "").replace("\r\n", "\n").replace("\r", "\n")
    lines = text.split("\n")
    html_parts: List[str] = []
    for ln in lines:
        if ln.strip() == "":
            html_parts.append('<p style="margin:0;line-height:1.68">&nbsp;</p>')
        else:
            formatted = _format_inline_html(ln)
            html_parts.append(f'<p style="margin:0;line-height:1.68;color:#202124">{formatted}</p>')
    return sanitize_html("".join(html_parts))
