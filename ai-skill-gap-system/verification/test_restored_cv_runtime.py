"""Real HTTP restoration checks using a public QA CV; SELECT-only integrity checks."""
import json,sys,time,subprocess,urllib.request,urllib.error
from pathlib import Path
import q3_2026_skill_deployment as q
from test_chatbot_live_runtime import pdf_bytes
OUT=q.ROOT/'outputs/cv_analysis_restore_20261129'
def write(name,obj):(OUT/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2,default=str),encoding='utf8')
def native():
    db=q.connect()
    try:return q.live_tables(db)[1]
    finally:db.close()
def legacy():
    code='''import json,hashlib
from sqlalchemy import text
from src.database import engine
out={}
with engine.connect() as c:
 for table in ['survey_responses','survey_skill_ratings','skill_catalog','users']:
  rows=[dict(r) for r in c.execute(text('SELECT * FROM '+table+' ORDER BY id')).mappings()]
  out[table]={'count':len(rows),'sha256':hashlib.sha256(json.dumps(rows,sort_keys=True,ensure_ascii=False,default=str).encode()).hexdigest()}
print(json.dumps(out))
'''
    p=subprocess.run(['docker','exec','-i','skillgap_api','python','-'],input=code.encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    return json.loads(p.stdout)
def request(path,body,ctype):
    start=time.perf_counter()
    with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8000'+path,data=body,headers={'Content-Type':ctype}),timeout=180) as r:result=json.load(r)
    return result,round((time.perf_counter()-start)*1000,2)
def main():
    before=native();app_before=legacy();write('integrity_before.json',{'main':before,'legacy':app_before});print('SELECT baseline captured',flush=True)
    fixture='Full name: QA Restore Candidate\nVi tri hien tai: Junior Backend Developer\nSkills: Python, SQL, Git, FastAPI, Docker.\n3 years experience building backend APIs. Public QA fixture, not a real candidate.'
    checks=[]
    cases=[('/api/cv/analyze',json.dumps({'cv_text':fixture,'target_role':'auto','previous_role':'auto'}).encode(),'application/json')]
    boundary='cv_restore_public_test';pdf=pdf_bytes(fixture)
    raw=(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="qa_restore_public.pdf"\r\nContent-Type: application/pdf\r\n\r\n').encode()+pdf+(f'\r\n--{boundary}--\r\n').encode()
    cases.append(('/api/cv/upload',raw,'multipart/form-data; boundary='+boundary))
    for path,body,mime in cases:
        result,ms=request(path,body,mime)
        valid=result.get('candidate_name') not in (None,'Ứng viên','Ứng Viên') and bool(result.get('target_role')) and isinstance(result.get('match_percentage'),(int,float)) and 0<=result['match_percentage']<=100 and len(result.get('learning_roadmap',[]))>=3 and result.get('analytics_persisted') is False and 'Python' in result.get('all_detected_skills',[])
        checks.append({'endpoint':path,'passed':valid,'elapsed_ms':ms,'result':result,'public_fixture_only':True})
        write('runtime_results.json',checks);print(json.dumps({'endpoint':path,'passed':valid,'engine':result.get('ai_engine'),'name':result.get('candidate_name'),'target_role':result.get('target_role'),'phases':len(result.get('learning_roadmap',[])),'elapsed_ms':ms},ensure_ascii=False),flush=True)
    # New chatbot remains independent: no private CV is used for this regression.
    result,ms=request('/api/insights/chat',json.dumps({'message':'Ngành IT quý 3 yêu cầu Python bao nhiêu phần trăm?','context':{'period':'2026_Q3','industry':'IT','location':'all','skill_type':'HARD'}}).encode(),'application/json')
    metric=result['evidence'][0]['value'];expected=next(s for s in q.api('2026_Q3','IT')['all_skills'] if s['skill']=='Python')
    chat_ok=metric==expected;write('chatbot_regression.json',{'passed':chat_ok,'answer':result['answer'],'elapsed_ms':ms})
    after=native();app_after=legacy()
    integrity={'main_unchanged':before==after,'main_tables':len(before),'legacy_unchanged':app_before==app_after,'legacy_tables':len(app_before),'after':{'main':after,'legacy':app_after}}
    write('integrity_after.json',integrity);print(json.dumps({k:v for k,v in integrity.items() if k!='after'}),flush=True)
    assert before==after and app_before==app_after,'Data changed; inspect without writing'
    assert all(r['passed'] for r in checks) and chat_ok,'Restoration requires investigation'
if __name__=='__main__':main()
