"""Chatbox-only file reading; the original CV Analyzer utility remains read-only."""
import io,time,os,subprocess,shutil,warnings
from fastapi import HTTPException
from src.services.cv_original import validate_extract,MAX_BYTES

def image_text(content,extension):
    """Process-local OCR settings; never change the original Analyzer's environment."""
    from PIL import Image
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error',Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(content)) as image:
                if extension and image.format!={'.png':'PNG','.jpg':'JPEG','.jpeg':'JPEG','.webp':'WEBP'}[extension]:raise ValueError('MIME')
                if image.width*image.height>20_000_000:raise ValueError('Pixels')
                image.load();image=image.convert('L');image.thumbnail((2000,2600))
                buffer=io.BytesIO();image.save(buffer,format='PNG')
        binary=shutil.which('tesseract')
        if not binary:raise ValueError('OCR unavailable')
        result=subprocess.run([binary,'stdin','stdout','-l','vie+eng','--psm','3'],input=buffer.getvalue(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,env={**os.environ,'OMP_THREAD_LIMIT':'1'},timeout=12,check=True)
        return result.stdout.decode('utf8').strip()
    except Exception:raise HTTPException(422,'Chưa đọc được ảnh CV. Hãy gửi ảnh rõ hơn hoặc PDF có văn bản.')

def read_cv(filename,content,mime=None):
    start=time.perf_counter()
    from pathlib import PurePosixPath
    from src.services.cv_original import TYPES
    extension=PurePosixPath((filename or '').replace('\\','/')).suffix.lower()
    if extension in ('.png','.jpg','.jpeg','.webp'):
        if not content:raise HTTPException(422,'Tệp CV rỗng.')
        if len(content)>MAX_BYTES:raise HTTPException(413,'CV không được vượt quá 5 MB')
        name=PurePosixPath((filename or 'CV').replace('\\','/')).name[:255];actual=TYPES[extension];body=image_text(content,extension)
    else:name,actual,body=validate_extract(filename,content)
    if mime not in (actual,'application/octet-stream',None):raise HTTPException(422,'Loại tệp không khớp nội dung CV.')
    ocr_ms=0
    if actual=='application/pdf' and not body.strip():
        from pypdf import PdfReader
        t=time.perf_counter();chunks=[];size=0
        try:
            for page in PdfReader(io.BytesIO(content)).pages:
                for image in page.images:
                    size+=len(image.data)
                    if size>20*1024*1024:raise ValueError('Scan too large')
                    chunks.append(image_text(image.data,None))
            body='\n'.join(chunks)
        except Exception:raise HTTPException(422,'Chưa đọc được PDF scan này. Hãy gửi ảnh rõ hơn hoặc PDF có văn bản.')
        ocr_ms=round((time.perf_counter()-t)*1000,2)
    elif actual.startswith('image/'):
        ocr_ms=round((time.perf_counter()-start)*1000,2)
    if len(body.strip())<30:raise HTTPException(422,'CV không có đủ nội dung đọc được; hãy chọn tệp rõ hơn.')
    if len(body)>30000:raise HTTPException(422,'CV quá dài để phân tích trong một lượt; giới hạn 30.000 ký tự.')
    return name,body,{'read_ms':round((time.perf_counter()-start)*1000,2),'ocr_ms':ocr_ms}
