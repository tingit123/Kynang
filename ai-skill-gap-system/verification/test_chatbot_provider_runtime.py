"""Live provider smoke test with public QA text, no personal CV or fabricated model output."""
import json,uuid,time,urllib.request
from pathlib import Path
OUT=Path(__file__).resolve().parents[1]/'outputs/chatbot_live_dashboard_cv_matching'
def main():
    b=uuid.uuid4().hex;fixture=b'QA PUBLIC FIXTURE NOT A REAL CANDIDATE. Backend Developer. Skills: Python, SQL, Docker, Git. 5 years experience.'
    body=(f'--{b}\r\nContent-Disposition: form-data; name="allow_external_llm"\r\n\r\ntrue\r\n--{b}\r\nContent-Disposition: form-data; name="file"; filename="qa_public_llm_fixture.txt"\r\nContent-Type: text/plain\r\n\r\n').encode()+fixture+(f'\r\n--{b}--\r\n').encode();start=time.perf_counter()
    with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8000/api/insights/cv',data=body,headers={'Content-Type':'multipart/form-data; boundary='+b}),timeout=90) as r:a=json.load(r)
    cv={'public_fixture_only':True,'http_status':200,'elapsed_ms':round((time.perf_counter()-start)*1000,2),'llm_used':a['external_llm_used'],'llm_attempted':a['external_llm_attempted'],'provider':a['llm_provider'],'analytics_persisted':a['analytics_persisted'],'detected_skills':a['all_detected_skills']}
    rows=[]
    for i in range(4):
        req={'message':'Tại sao Docker có Gap cao trong ngành IT năm 2026?','context':{'period':'2026_ALL','location':'all','industry':'IT','skill_type':'ALL'}};start=time.perf_counter()
        with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8000/api/insights/chat',data=json.dumps(req,ensure_ascii=False).encode(),headers={'Content-Type':'application/json'}),timeout=30) as r:c=json.load(r)
        rows.append({'http_status':200,'elapsed_ms':round((time.perf_counter()-start)*1000,2),'engine':c['ai_engine'],'timings':c.get('timings'),'answer':c['answer']})
    result={'cv':cv,'chat':rows,'no_private_cv_sent':True,'model_change_scope':'Only CHATBOT_GROQ_MODEL / CHATBOT_GEMINI_MODEL defaults; existing EVIDENCE_* and crawler settings unchanged'}
    path=OUT/'real_llm_verification.json'
    if path.exists() and not (OUT/'before_chat_models_real_llm_verification.json').exists():path.rename(OUT/'before_chat_models_real_llm_verification.json')
    path.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'cv':cv,'chat_timings':[r['timings'] for r in rows]},ensure_ascii=False),flush=True)
if __name__=='__main__':main()
