"""Restore the pre-chat CV workflow from Git without checking out other work."""
import ast,json,subprocess,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/cv_analysis_restore_20261129'
BACK='backend/core-api-backend/src/routers/cv_analyzer.py'
def git_file(path):
    return subprocess.check_output(['git','show','HEAD:ai-skill-gap-system/'+path],cwd=ROOT).decode('utf8')
def main():
    OUT.mkdir(exist_ok=True)
    path=ROOT/BACK
    before=path.read_bytes()
    snapshot=OUT/'cv_analyzer_before_restore.py'
    if not snapshot.exists():snapshot.write_bytes(before)
    original=git_file(BACK);lines=original.splitlines(keepends=True);tree=ast.parse(original)
    replacements=[]
    for node in tree.body:
        if isinstance(node,ast.Try) and 'socket.getaddrinfo =' in ''.join(lines[node.lineno-1:node.end_lineno]):
            replacements.append((node.lineno-1,node.end_lineno,'# Keep the original CV flow without changing process-wide socket resolution.\n'))
        if isinstance(node,(ast.FunctionDef,ast.AsyncFunctionDef)):
            if node.name=='save_cv_to_database':
                replacements.append((node.lineno-1,node.end_lineno,
                    'def save_cv_to_database(db: Session, res: Dict[str, Any], current_user: Optional[User]) -> None:\n'
                    '    """Analysis is ephemeral: never change surveys, skills, workers or user snapshots."""\n'
                    '    if isinstance(res, dict):\n        res["analytics_persisted"] = False\n'))
            if node.name in ('analyze_cv','upload_cv_file'):
                for stmt in node.body:
                    if isinstance(stmt,ast.If) and 'current_user' in ast.unparse(stmt.test) and 'db.commit()' in ast.unparse(stmt):
                        replacements.append((stmt.lineno-1,stmt.end_lineno,'    # No implicit user snapshot or Analytics persistence.\n'))
    for start,end,new in sorted(replacements,reverse=True):lines[start:end]=[new]
    restored=''.join(lines)
    restored=restored.replace('import socket\n','import httpx\n')
    restored=restored.replace('from src.models.survey import SurveyResponse, SurveySkillRating\n','').replace('from src.models.skill import SkillCatalog\n','')
    restored=restored.replace('from datetime import date\n','').replace('import uuid\n','')
    restored=restored.replace(':generateContent?key={GEMINI_API_KEY}',':generateContent')
    restored=restored.replace('client.post(url, json=payload)','client.post(url, json=payload, headers={"x-goog-api-key": GEMINI_API_KEY})')
    restored=restored.replace('    # Lưu snapshot CV cho người dùng đã đăng nhập\n','')
    restored=restored.replace('    # Lưu trực tiếp vào Database của năm 2026 (bảng survey_responses & survey_skill_ratings)','    # Compatibility guard only: no database write.')
    restored=restored.replace('logger.warning(f"Gemini {gm} returned HTTP {resp.status_code}: {resp.text[:120]}")','logger.warning("Gemini %s returned HTTP %s", gm, resp.status_code)')
    restored=restored.replace('logger.warning(f"Groq {qm} returned HTTP {resp.status_code}: {resp.text[:120]}")','logger.warning("Groq %s returned HTTP %s", qm, resp.status_code)')
    # Errors can contain request URLs with credentials. Log only the exception class.
    import re
    restored=re.sub(r'logger.warning\(f"([^"\n]*)\{(ge|qe|vis_err|e|ocr_err|pdf_err|pm_err|pdf_vis_err)\}([^"\n]*)"\)',
                    lambda m:'logger.warning("CV provider/parser error: %s", type('+m[2]+').__name__)',restored)
    restored=restored.replace('return res_json','res_json["analytics_persisted"] = False\n                    return res_json',1)
    # The PDF vision return has a different indentation level.
    marker='                                    return res_json'
    restored=restored.replace(marker,'                                    res_json["analytics_persisted"] = False\n'+marker)
    restored=restored.replace('Nếu đã đăng nhập, tự động lưu kết quả phân tích vào hồ sơ cá nhân.','Kết quả chỉ dùng cho yêu cầu hiện tại; không tự lưu vào thống kê hoặc hồ sơ.')
    # Keep the existing safe parser for DOCX; original PDF/image/Vision paths are restored.
    restored=restored.replace('    content_bytes = await file.read()\n    filename = file.filename.lower()',
        '    from src.services.cv_original import MAX_BYTES, validate_extract\n'
        '    content_bytes = await file.read(MAX_BYTES + 1)\n'
        '    if len(content_bytes) > MAX_BYTES:\n        raise HTTPException(413, "CV không được vượt quá 5 MB")\n'
        '    filename = (file.filename or "CV").lower()\n'
        '    if filename.endswith(".docx"):\n'
        '        _, _, body = validate_extract(file.filename, content_bytes)\n'
        '        if not body.strip():\n            raise HTTPException(422, "Không đọc được nội dung CV")\n'
        '        result = call_multi_provider_llm_analyzer(body) or fallback_local_analyzer(body, target_role or "auto", previous_role or "auto")\n'
        '        save_cv_to_database(db, result, current_user)\n        return result')
    restored=restored.replace('final_text = extracted_text if extracted_text else (cv_text or "Hồ sơ ứng viên")',
        'final_text = extracted_text if extracted_text else (cv_text or "").strip()\n'
        '    if not final_text:\n        raise HTTPException(422, "Không đọc được nội dung CV; vui lòng dùng tệp rõ hơn hoặc dán văn bản CV.")')
    restored=restored.replace('fallback_local_analyzer(final_text, target_role="auto", previous_role="auto")','fallback_local_analyzer(final_text, target_role or "auto", previous_role or "auto")')
    parsed=ast.parse(restored)
    assert 'live_cv_matching' not in restored
    assert not any(isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and isinstance(n.func.value,ast.Name) and n.func.value.id=='db' and n.func.attr in ('add','commit','delete','flush','execute') for n in ast.walk(parsed))
    path.write_text(restored,encoding='utf8',newline='\n')
    # Restore the CV result renderer only, keeping the no-auto-supply guard and all other UI work.
    fe=ROOT/'frontend/admin-web-dashboard/index.html';current=fe.read_bytes();base=git_file('frontend/admin-web-dashboard/index.html').replace('\r\n','\n')
    begin='    function displayCvAnalysisResult(data) {';stop='      // Scroll to result on mobile/desktop'
    b=base.index(begin);e=base.index(stop,b)
    old_begin=current.index(begin.encode());old_end=current.index(stop.encode(),old_begin)
    newline=b'\r\n' if b'\r\n' in current else b'\n'
    original_prefix=base[b:e].encode().replace(b'\n',newline)
    current=current[:old_begin]+original_prefix+current[old_end:]
    # Hide the new company block on the original analysis page; chatbot recommendations remain separate.
    current=current.replace(b'<div class="card" id="resCvCompaniesCard">',b'<div class="card" id="resCvCompaniesCard" hidden>')
    fe.write_bytes(current)
    receipt={'source_commit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
        'restored_from':BACK,'source_sha256':hashlib.sha256(original.encode()).hexdigest(),
        'before_sha256':hashlib.sha256(before).hexdigest(),'restored_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
        'kept_guards':['No automatic database or user snapshot writes','No process-wide socket patch','No exception body/key logging','5MB upload limit','Safe DOCX parser','No invented unreadable CV text'],
        'chatbot_service_untouched':True,'git_mutations':False,'database_writes':False}
    (OUT/'restore_receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(receipt,ensure_ascii=False))
if __name__=='__main__':main()
