"""Live Analytics chat and ephemeral CV upload; legacy documents remain isolated."""
import os,uuid,json
from typing import Optional,List,Dict,Any
from fastapi import APIRouter,HTTPException,UploadFile,File,Form
from fastapi.responses import FileResponse
from pydantic import BaseModel,Field
from starlette.concurrency import run_in_threadpool
from sqlalchemy.exc import SQLAlchemyError
from src.services.live_chatbot import chat
from src.services.live_cv_matching import analyze_text
from src.services.cv_original import validate_extract,MAX_BYTES
router=APIRouter()

class ChatMessage(BaseModel):
    role:str='user'
    content:str=Field(max_length=2000)
class DashboardContext(BaseModel):
    page:Optional[str]='dashboard'
    industry:Optional[str]=None
    location:Optional[str]='all'
    period:Optional[str]='2026_ALL'
    skill_type:Optional[str]='ALL'
    data_source:Optional[str]='crawler'
class InsightChatRequest(BaseModel):
    message:str=Field(min_length=1,max_length=2000)
    conversation_id:Optional[str]=Field(default=None,max_length=128)
    context:Optional[DashboardContext]=None
    conversation_context:Optional[Dict[str,Any]]=None
    history:List[ChatMessage]=Field(default_factory=list,max_length=10)

@router.post('/chat')
async def interactive_insights_chat(payload:InsightChatRequest):
    try:
        result=await run_in_threadpool(chat,payload.message,payload.context.model_dump() if payload.context else {},payload.conversation_context)
    except ValueError as exc:raise HTTPException(422,str(exc)) from exc
    except (SQLAlchemyError,TimeoutError):
        result={'answer':'Chưa truy xuất được dữ liệu MySQL hiện tại. Vui lòng thử lại; tôi không dùng số liệu cũ để thay thế.','data_status':'insufficient','evidence':[],'limitations':['Nguồn dữ liệu tạm thời không khả dụng.'],'ai_engine':'Live Analytics — unavailable'}
    return dict(result,conversation_id=payload.conversation_id or str(uuid.uuid4()))

@router.post('/cv')
async def analyze_chat_cv(file:UploadFile=File(...),target_role:str=Form('auto'),location:str=Form('all'),period:str=Form('2026_ALL'),allow_external_llm:bool=Form(False)):
    content=await file.read(MAX_BYTES+1)
    filename,mime,body=await run_in_threadpool(validate_extract,file.filename,content)
    if file.content_type not in (mime,'application/octet-stream',None):raise HTTPException(422,'MIME không khớp định dạng CV')
    if not body.strip():raise HTTPException(422,'Chưa đọc được văn bản CV; hãy dùng PDF có văn bản hoặc ảnh rõ hơn.')
    if len(target_role)>160 or len(location)>150:raise HTTPException(422,'Bộ lọc quá dài')
    try:result=await run_in_threadpool(analyze_text,body,target_role,location,period,allow_external_llm)
    except ValueError as exc:raise HTTPException(422,str(exc)) from exc
    return dict(result,filename=filename,privacy={'persisted':False,'external_llm_used':result['external_llm_used'],'external_llm_attempted':result['external_llm_attempted'],'external_llm_consent':allow_external_llm,'purpose':'Chỉ phân tích trong yêu cầu hiện tại; không dùng làm dữ liệu Analytics hoặc huấn luyện.'})

# These public document endpoints belong to shared modules. They do not enter chat retrieval.
def _legacy_documents_registry():
    from src.services.trend_evidence_engine import DOCUMENT_REGISTRY
    return DOCUMENT_REGISTRY

def _resolve_document_file_path(filename: str) -> Optional[str]:
    """Tìm đường dẫn tệp tài liệu thực tế trên hệ thống mà không để lộ cấu trúc ổ đĩa nội bộ."""
    candidates = [
        # Thư mục static backend bên trong container
        os.path.join(os.path.dirname(__file__), "..", "static", "documents", filename),
        os.path.join("/app", "src", "static", "documents", filename),
        os.path.join("/usr", "share", "nginx", "html", "documents", filename),
        # Đường dẫn tương đối từ workspace
        os.path.join("services", "core-api-backend", "src", "static", "documents", filename),
        os.path.join("apps", "admin-web-dashboard", "documents", filename),
        os.path.join("ai-skill-gap-system", "services", "core-api-backend", "src", "static", "documents", filename),
        os.path.join("ai-skill-gap-system", "apps", "admin-web-dashboard", "documents", filename)
    ]
    for p in candidates:
        try:
            abs_p = os.path.abspath(p)
            if os.path.exists(abs_p) and os.path.isfile(abs_p):
                return abs_p
        except Exception:
            continue
    return None


@router.get("/documents", tags=["Insights Documents"])
def list_insight_documents():
    """Danh sách các tài liệu nghiên cứu chứng minh xu hướng được chứng thực (4 ngành trọng điểm)."""
    return {
        "status": "success",
        "total": len(_legacy_documents_registry()),
        "documents": list(_legacy_documents_registry().values())
    }


@router.api_route("/documents/{doc_key}/download", methods=["GET", "HEAD"], tags=["Insights Documents"])
def download_insight_document(doc_key: str):
    """
    Tải file Word (.docx) tài liệu chứng minh gốc.
    Hỗ trợ doc_key: it, logistics, tourism, finance (hoặc tên file).
    TUYỆT ĐỐI chặn So_Lieu_Bieu_do.docx hoặc các file không được cấp phép.
    """
    norm_key = doc_key.lower().replace("-", "_").replace(" ", "_")

    # Loại bỏ hoàn toàn số liệu biểu đồ khỏi tải về
    if any(k in norm_key for k in ["so_lieu", "solieu", "bieu_do", "bieudo", "chart"]):
        raise HTTPException(status_code=404, detail="Tài liệu số liệu biểu đồ chỉ dùng cho tính toán nội bộ, không hỗ trợ tải trực tiếp.")

    target_doc = None
    if norm_key in _legacy_documents_registry():
        target_doc = _legacy_documents_registry()[norm_key]
    else:
        for key, doc in _legacy_documents_registry().items():
            if norm_key == doc["filename"].lower() or norm_key == doc["filename"].lower().replace(".docx", ""):
                target_doc = doc
                break
            if norm_key in [doc["id"], doc["industry_key"].lower()]:
                target_doc = doc
                break
            if norm_key in ["du_lich", "dulich", "tourism"] and key == "tourism":
                target_doc = doc
                break
            if norm_key in ["kinh_te", "kinhte", "finance", "ke_toan"] and key == "finance":
                target_doc = doc
                break
            if norm_key in ["xnk", "logistics_xnk"] and key == "logistics":
                target_doc = doc
                break

    if not target_doc:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tài liệu chứng minh cho mã: {doc_key}")

    filename = target_doc["filename"]
    file_path = _resolve_document_file_path(filename)
    if not file_path:
        raise HTTPException(status_code=404, detail="File tài liệu hiện chưa sẵn sàng trên máy chủ.")

    return FileResponse(
        path=file_path,
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )


@router.get("/documents/{doc_key}/preview", tags=["Insights Documents"])
def preview_insight_document(doc_key: str):
    """
    Xem trước tóm tắt có cấu trúc & các luận điểm chứng minh từ tài liệu ngành.
    Hỗ trợ hiển thị modal xem trực tiếp trên AI Chatbox mà không cần tải file lớn.
    """
    norm_key = doc_key.lower().replace("-", "_").replace(" ", "_")

    if any(k in norm_key for k in ["so_lieu", "solieu", "bieu_do", "bieudo", "chart"]):
        raise HTTPException(status_code=404, detail="Tài liệu số liệu biểu đồ không hỗ trợ xem trước.")

    target_doc = None
    if norm_key in _legacy_documents_registry():
        target_doc = _legacy_documents_registry()[norm_key]
    else:
        for key, doc in _legacy_documents_registry().items():
            if norm_key == doc["filename"].lower() or norm_key == doc["filename"].lower().replace(".docx", ""):
                target_doc = doc
                break
            if norm_key in [doc["id"], doc["industry_key"].lower()]:
                target_doc = doc
                break
            if norm_key in ["du_lich", "dulich", "tourism"] and key == "tourism":
                target_doc = doc
                break
            if norm_key in ["kinh_te", "kinhte", "finance", "ke_toan"] and key == "finance":
                target_doc = doc
                break
            if norm_key in ["xnk", "logistics_xnk"] and key == "logistics":
                target_doc = doc
                break

    if not target_doc:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tài liệu chứng minh cho mã: {doc_key}")

    return {
        "status": "success",
        "document": target_doc
    }
