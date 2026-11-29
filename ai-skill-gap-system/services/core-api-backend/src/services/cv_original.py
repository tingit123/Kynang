"""Validate original CV bytes and extract text locally; never invent missing text."""
import io
import warnings
from pathlib import PurePosixPath
from fastapi import HTTPException

MAX_BYTES = 5 * 1024 * 1024
TYPES = {".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".txt": "text/plain"}


def validate_extract(filename, content):
    filename = PurePosixPath((filename or "CV").replace("\\", "/")).name
    extension = PurePosixPath(filename).suffix.lower()
    if extension not in TYPES: raise HTTPException(422, "Chỉ nhận CV PDF, DOCX, PNG, JPG, WEBP hoặc TXT")
    if not content: raise HTTPException(422, "Tệp CV rỗng")
    if len(content) > MAX_BYTES: raise HTTPException(413, "CV không được vượt quá 5 MB")
    text = ""
    try:
        if extension == ".pdf":
            from pypdf import PdfReader
            # Some PDF exporters put whitespace before the header. Normalize only
            # the parsing buffer; the original uploaded bytes are kept unchanged.
            pdf_content = content.lstrip(b" \t\r\n\f")
            if len(content) - len(pdf_content) > 1024 or not pdf_content.startswith(b"%PDF-"):
                raise ValueError()
            reader = PdfReader(io.BytesIO(pdf_content), strict=True)
            if reader.is_encrypted: raise HTTPException(422, "Hãy mở khóa PDF trước khi tải lên")
            if not 1 <= len(reader.pages) <= 30: raise HTTPException(422, "PDF phải có từ 1 đến 30 trang")
            text = "\n".join((page.extract_text() or "") for page in reader.pages)
        elif extension == ".docx":
            import zipfile
            import xml.etree.ElementTree as ET
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                infos=archive.infolist()
                if len(infos)>1000 or sum(i.file_size for i in infos)>20*1024*1024:raise ValueError()
                if any(i.file_size>max(i.compress_size,1)*200 for i in infos):raise ValueError()
                if '[Content_Types].xml' not in archive.namelist() or 'word/document.xml' not in archive.namelist():raise ValueError()
                types_xml=archive.read('[Content_Types].xml')
                if b'<!DOCTYPE' in types_xml.upper() or b'<!ENTITY' in types_xml.upper():raise ValueError()
                types_root=ET.fromstring(types_xml)
                if not any(e.attrib.get('PartName')=='/word/document.xml' and e.attrib.get('ContentType')=='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml' for e in types_root):raise ValueError()
                relationships=archive.read('_rels/.rels')
                if b'<!DOCTYPE' in relationships.upper() or b'<!ENTITY' in relationships.upper():raise ValueError()
                if not any(e.attrib.get('Type','').endswith('/officeDocument') and e.attrib.get('Target')=='word/document.xml' and e.attrib.get('TargetMode')!='External' for e in ET.fromstring(relationships)):raise ValueError()
                if any('vbaproject' in i.filename.lower() for i in infos):raise ValueError()
                xml=archive.read('word/document.xml')
                if b'<!DOCTYPE' in xml.upper() or b'<!ENTITY' in xml.upper():raise ValueError()
                root=ET.fromstring(xml)
                text='\n'.join(''.join(p.itertext()) for p in root.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p'))
                if 'docProps/app.xml' in archive.namelist():
                    app_xml=archive.read('docProps/app.xml')
                    if b'<!DOCTYPE' in app_xml.upper() or b'<!ENTITY' in app_xml.upper():raise ValueError()
                    props=ET.fromstring(app_xml)
                    for item in props.iter():
                        if item.tag.endswith('}Pages') and int(item.text or 0)>30:raise HTTPException(422,'DOCX không được vượt quá 30 trang')
        elif extension == ".txt":
            text = content.decode("utf-8-sig")
            if "\x00" in text: raise ValueError()
        else:
            from PIL import Image
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                image = Image.open(io.BytesIO(content))
                expected = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP"}[extension]
                if image.format != expected or image.width * image.height > 20_000_000: raise ValueError()
                image.verify()
            import pytesseract
            try:
                with Image.open(io.BytesIO(content)) as image:
                    text = pytesseract.image_to_string(image, lang="vie+eng", timeout=15).strip()
            except (pytesseract.TesseractError, pytesseract.TesseractNotFoundError, RuntimeError):
                text = ""
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Tệp hỏng hoặc nội dung không đúng định dạng đã chọn")
    if len(text) > 500_000: raise HTTPException(422, "Nội dung CV vượt giới hạn xử lý")
    return filename[:255], TYPES[extension], text
