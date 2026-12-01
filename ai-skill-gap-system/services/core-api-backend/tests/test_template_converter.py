"""Automated tests for single-source template converter (.txt and .docx — Phase 1)."""
import io
import zipfile
from src.services.template_converter import (
    extract_txt_template,
    extract_docx_template,
    split_title_and_body,
    render_body_html,
    render_body_plain,
)


def _build_sample_docx() -> bytes:
    """Create a realistic mau_tuyen_dung.docx covering blank lines, bold, heading,
    split-run {{candidate_name}}, bullets (level 0 & 1), Tab, hyperlink, emoji, special chars, and XSS."""
    rels_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLink1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://careers.techviet-demo.com/jobs/backend-developer" TargetMode="External"/>
  <Relationship Id="rIdBad" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>
</Relationships>"""
    styles_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/></w:rPr></w:style>
</w:styles>"""
    numbering_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl>
    <w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>"""
    doc_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>THÔNG BÁO TUYỂN DỤNG</w:t></w:r></w:p>
    <w:p><w:r><w:t>Kính gửi </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>{{</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>candidate</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>_name}}</w:t></w:r><w:r><w:t>,</w:t></w:r></w:p>
    <w:p/>
    <w:p/>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Công ty TNHH TechViet Demo</w:t></w:r><w:r><w:t> đang tìm kiếm Backend Developer.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>1. Mô tả công việc</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Thiết kế và phát triển RESTful API.</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Viết unit test (cấp 2 thụt lề)</w:t></w:r></w:p>
    <w:p><w:r><w:t>Dòng có</w:t><w:tab/><w:t>ký tự Tab ở giữa.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Ký tự đặc biệt: &amp; &lt; &gt; © ™ 😀 🚀</w:t></w:r></w:p>
    <w:p><w:r><w:t>&lt;script&gt;alert('xss')&lt;/script&gt;</w:t></w:r></w:p>
    <w:p><w:r><w:t>Nộp CV tại: </w:t></w:r><w:hyperlink r:id="rIdLink1"><w:r><w:t>Trang tuyển dụng</w:t></w:r></w:hyperlink></w:p>
    <w:p><w:r><w:t>Link dài: https://forms.gle/AbCdEf123456?utm_source=gmail&amp;utm_medium=email&amp;ref=test%20link</w:t></w:r></w:p>
    <w:p><w:hyperlink r:id="rIdBad"><w:r><w:t>Link xấu</w:t></w:r></w:hyperlink></w:p>
  </w:body>
</w:document>"""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("word/document.xml", doc_xml.encode("utf-8"))
        zf.writestr("word/_rels/document.xml.rels", rels_xml.encode("utf-8"))
        zf.writestr("word/styles.xml", styles_xml.encode("utf-8"))
        zf.writestr("word/numbering.xml", numbering_xml.encode("utf-8"))
    return buf.getvalue()


def test_txt_conversion_and_rendering():
    sample_txt = (
        "THÔNG BÁO TUYỂN DỤNG\n"
        "Kính gửi {{candidate_name}},\n"
        "\n"
        "\n"
        "**Công ty TNHH TechViet Demo** cần tuyển **Backend Developer**.\n"
        "• Thiết kế RESTful API\n"
        "Dòng có\tký tự Tab ở giữa.\n"
        "Nộp CV tại: [Trang tuyển dụng](https://careers.techviet-demo.com/jobs/backend-developer)\n"
        "Link dài: https://forms.gle/AbCdEf?utm_source=gmail&ref=test%20link\n"
        "Đặc biệt: & < > © ™ 😀 🚀\n"
        "<script>alert('xss')</script>\n"
    ).encode("utf-8")

    raw = extract_txt_template(sample_txt)
    title, body = split_title_and_body(raw, "mau_tuyen_dung.txt")
    assert title == "THÔNG BÁO TUYỂN DỤNG", title

    # Exact 2 blank lines preserved
    assert "\n\n\n" in body, f"Lost blank lines in txt body: {body!r}"
    # Tab converted to 4 spaces (not deleted)
    assert "Dòng có    ký tự Tab ở giữa." in body
    assert "Dòng cóký tự Tab" not in body

    rendered_html = render_body_html(body)
    assert rendered_html.count(">&nbsp;</p>") == 2, f"Expected 2 blank lines in HTML: {rendered_html}"
    assert "<strong>Công ty TNHH TechViet Demo</strong>" in rendered_html
    assert "<strong>Backend Developer</strong>" in rendered_html
    assert "Dòng có&nbsp;&nbsp;&nbsp;&nbsp;ký tự Tab ở giữa." in rendered_html or "Dòng có\u00a0\u00a0\u00a0\u00a0ký tự Tab ở giữa." in rendered_html
    assert 'href="https://careers.techviet-demo.com/jobs/backend-developer"' in rendered_html
    assert ">Trang tuyển dụng</a>" in rendered_html
    assert "utm_source=gmail&amp;ref=test%20link" in rendered_html
    assert "<script>" not in rendered_html.lower()
    assert "&lt;script&gt;alert('xss')&lt;/script&gt;" in rendered_html
    assert "😀 🚀" in rendered_html and "©" in rendered_html

    plain = render_body_plain(body)
    assert "Trang tuyển dụng (https://careers.techviet-demo.com/jobs/backend-developer)" in plain
    assert "**" not in plain
    assert "Dòng có    ký tự Tab ở giữa." in plain


def test_docx_conversion_and_rendering():
    docx_bytes = _build_sample_docx()
    raw = extract_docx_template(docx_bytes)
    title, body = split_title_and_body(raw, "mau_tuyen_dung.docx")
    assert title == "THÔNG BÁO TUYỂN DỤNG", title

    # Split-run {{candidate_name}} preserved intact!
    assert "{{candidate_name}}" in body, f"Broken placeholder: {body!r}"
    # 2 consecutive empty paragraphs preserved as 2 blank lines!
    assert "\n\n\n" in body, f"Lost blank lines in docx: {body!r}"
    # Bold & Heading preserved as **...**
    assert "**Công ty TNHH TechViet Demo**" in body
    assert "**1. Mô tả công việc**" in body
    # Bullets preserved (level 0 & indented level 1)
    assert "• Thiết kế và phát triển RESTful API." in body
    assert "    • Viết unit test (cấp 2 thụt lề)" in body
    # Tab preserved as 4 spaces
    assert "Dòng có    ký tự Tab ở giữa." in body
    # Hyperlink preserved as [Trang tuyển dụng](URL), javascript: stripped
    assert "[Trang tuyển dụng](https://careers.techviet-demo.com/jobs/backend-developer)" in body
    assert "javascript:" not in body

    rendered_html = render_body_html(body)
    assert rendered_html.count(">&nbsp;</p>") == 2, f"Expected 2 blank lines: {rendered_html}"
    assert "<strong>Công ty TNHH TechViet Demo</strong>" in rendered_html
    assert "<strong>1. Mô tả công việc</strong>" in rendered_html
    assert 'href="https://careers.techviet-demo.com/jobs/backend-developer"' in rendered_html
    assert ">Trang tuyển dụng</a>" in rendered_html
    assert "utm_source=gmail&amp;utm_medium=email&amp;ref=test%20link" in rendered_html
    assert "<script>" not in rendered_html.lower()
    assert "&lt;script&gt;alert('xss')&lt;/script&gt;" in rendered_html
    assert "😀 🚀" in rendered_html and "©" in rendered_html

    plain = render_body_plain(body)
    assert "Trang tuyển dụng (https://careers.techviet-demo.com/jobs/backend-developer)" in plain
    assert "**" not in plain


def test_legacy_plain_template_backward_compat():
    old_body = "Chào Nguyễn Văn A,\nMekong Tech đã nhận hồ sơ của bạn cho vị trí Python Developer."
    html_out = render_body_html(old_body)
    plain_out = render_body_plain(old_body)
    assert "Chào Nguyễn Văn A," in html_out
    assert "Mekong Tech đã nhận hồ sơ" in html_out
    assert plain_out == old_body


def test_variable_xss_escaping_and_gmail_html():
    from src.services.notification_delivery import render_preview_body_html, _build_gmail_html

    title = "Thư mời <script>alert('xss')</script>"
    body = (
        "Kính gửi **<script>alert('xss')</script>**,\n"
        "\n"
        "\n"
        "Công ty **A & B <img src=x onerror=alert(1)>** mời bạn ứng tuyển."
    )
    html_body = render_preview_body_html(body)
    full_html = _build_gmail_html(
        title=title,
        body=body,
        sender_name="HR",
        sender_email="hr@test.com",
        recipient_email="cand@test.com",
    )
    plain = render_body_plain(body)

    assert "<script>" not in html_body.lower()
    assert "<img" not in html_body.lower()
    assert "&lt;script&gt;alert('xss')&lt;/script&gt;" in html_body
    assert "&lt;img src=x onerror=alert(1)&gt;" in html_body
    assert "<script>" not in full_html.lower()
    assert "<img" not in full_html.lower()
    assert html_body.count(">&nbsp;</p>") == 2
    assert "**" not in plain


if __name__ == "__main__":
    test_txt_conversion_and_rendering()
    test_docx_conversion_and_rendering()
    test_legacy_plain_template_backward_compat()
    test_variable_xss_escaping_and_gmail_html()
    print("ALL PHASE 1 (.txt + .docx + legacy + xss) TESTS PASSED!")
