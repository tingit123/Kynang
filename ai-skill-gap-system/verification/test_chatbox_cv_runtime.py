"""Real LLM/HTTP benchmark and SELECT-only checks. Public fixtures only."""
import json,time,math,sys,io,zipfile,uuid,urllib.request,urllib.error
from pathlib import Path
from test_chatbot_live_runtime import pdf_bytes
import q3_2026_skill_deployment as q
OUT=q.ROOT/'outputs/chatbox_cv_employer_matching';FIX=OUT/'public_fixtures'
def write(name,value):(OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2,default=str),encoding='utf8')
def request(path,data=None,ctype='application/json'):
    start=time.perf_counter()
    if isinstance(data,dict):data=json.dumps(data,ensure_ascii=False).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8000'+path,data=data,headers={'Content-Type':ctype}),timeout=90) as r:status=r.status;body=json.load(r)
    except urllib.error.HTTPError as e:status=e.code;body=json.loads(e.read())
    return status,body,round((time.perf_counter()-start)*1000,2)
def upload(name,content,mime,consent=True,message='Phân tích CV và tư vấn doanh nghiệp phù hợp.'):
    boundary=uuid.uuid4().hex;parts=[]
    for key,value in {'allow_external_llm':str(consent).lower(),'message':message,'period':'2026_ALL','location':'all'}.items():parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\nContent-Type: {mime}\r\n\r\n'.encode()+content+b'\r\n');parts.append(f'--{boundary}--\r\n'.encode())
    return request('/api/insights/cv',b''.join(parts),'multipart/form-data; boundary='+boundary)
def fixtures():
    FIX.mkdir(exist_ok=True)
    if (FIX/'backend_scan.pdf').exists() and (FIX/'backend.docx').exists():return
    from PIL import Image,ImageDraw,ImageFont
    rows={
      'backend':'PUBLIC QA FIXTURE, NOT A REAL CANDIDATE.\nCurrent role: Senior Software Developer.\nExperience: 5 years experience in software development.\nSkills: Python, SQL, Git, Docker, PHP, Java, Node.js, JavaScript, React, TypeScript, MySQL, PostgreSQL, MongoDB.\nProject: built a Python order API using PostgreSQL and Docker; developed a React web interface using JavaScript, TypeScript and Git.\nTarget role: Software Developer.',
      'frontend':'PUBLIC QA FIXTURE, NOT A REAL CANDIDATE.\nCurrent role: Frontend Developer Intern.\nExperience: 0 years experience.\nSkills: React, JavaScript, TypeScript, HTML, CSS, Git.\nProject: built a React shopping interface using TypeScript, HTML and CSS, with source control in Git.\nTarget role: Frontend Developer Intern.',
      'accounting':'PUBLIC QA FIXTURE, NOT A REAL CANDIDATE.\nCurrent role: Junior Accountant.\nExperience: 2 years experience in accounting.\nSkills: Excel, MISA.\nProject: used MISA and Excel to prepare monthly financial statements and tax reports.\nTarget role: Accountant.'}
    images={}
    fontpath=next((p for p in [Path('C:/Windows/Fonts/consola.ttf'),Path('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf')] if p.exists()),None)
    font=ImageFont.truetype(str(fontpath),23) if fontpath else ImageFont.load_default(size=23)
    for key,body in rows.items():
        im=Image.new('RGB',(1400,700),'white');draw=ImageDraw.Draw(im);lines=[]
        import textwrap
        for line in body.splitlines():lines.extend(textwrap.wrap(line,90))
        draw.multiline_text((25,25),'\n'.join(lines),fill='black',font=font,spacing=10)
        images[key]=im
        im.save(FIX/(key+'.png'));im.save(FIX/(key+'.jpg'),quality=95);(FIX/(key+'.pdf')).write_bytes(pdf_bytes(body));(FIX/(key+'.txt')).write_text(body,encoding='utf8')
    images['backend'].save(FIX/'backend_scan.pdf','PDF',resolution=100)
    z=io.BytesIO()
    with zipfile.ZipFile(z,'w') as archive:
        archive.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        archive.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        archive.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+''.join('<w:p><w:r><w:t>'+line+'</w:t></w:r></w:p>' for line in rows['backend'].splitlines())+'</w:body></w:document>')
    (FIX/'backend.docx').write_bytes(z.getvalue())
    return rows
def main():
    fixtures();checks=[];results=[]
    def check(name,ok):checks.append({'test':name,'passed':bool(ok)});write('runtime_checks.json',checks)
    for name,content,mime,status in [('no_consent.txt',b'Public QA fixture content, not personal.', 'text/plain',428),('broken.pdf',b'not PDF','application/pdf',422),('oversize.txt',b'a'*(5*1024*1024+1),'text/plain',413)]:
        code,r,ms=upload(name,content,mime,consent=name!='no_consent.txt');check(name,code==status)
    cases=[('backend.pdf','application/pdf'),('frontend.png','image/png'),('backend.png','image/png'),('accounting.txt','text/plain'),('backend.jpg','image/jpeg'),('backend.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'),('backend_scan.pdf','application/pdf'),('backend.pdf','application/pdf'),('frontend.png','image/png'),('backend.pdf','application/pdf')]
    for i,(name,mime) in enumerate(cases):
        code,r,ms=upload(name,(FIX/name).read_bytes(),mime,message='Phân tích CV. Tôi muốn ứng tuyển Software Developer.' if name.startswith('backend') else 'Phân tích CV và tìm doanh nghiệp phù hợp.')
        ok=code==200 and r.get('external_llm_used') is True and r.get('analytics_persisted') is False and len(r.get('cv_profile',{}).get('assessment',[]))>0
        check('Real LLM upload '+name+'/'+str(i),ok);results.append({'case':name,'status':code,'elapsed_ms':ms,'result':r});write('real_llm_samples.json',results)
        print(json.dumps({'case':name,'status':code,'ms':ms,'role':r.get('target_role'),'companies':len(r.get('companies',[])),'timings':r.get('timings')},ensure_ascii=False),flush=True)
        if ok:
            check('No score without formula '+str(i),r['match_percentage'] is None)
            check('Initial distinct companies '+str(i),len(r['companies'])<=3 and len({c['company_key'] for c in r['companies']})==len(r['companies']))
            check('References clearly labelled '+str(i),all(c['source_kind']!='DOCUMENT_REFERENCE' or 'Chưa xác minh' in c['recruitment_status'] for c in r['companies']))
            check('No fake verified benefits '+str(i),all(c['verified_benefits']==[] for c in r['companies']))
    usable=next((x['result'] for x in results if x['status']==200 and len(x['result']['companies'])==3),None)
    follow=[]
    if usable:
        token=usable['cv_session_token'];code,more,ms=request('/api/insights/chat',{'message':'Cho tôi xem thêm 4 công ty.','cv_session_token':token})
        check('More companies keeps session without LLM',code==200 and more['timings']['llm_calls']==0)
        check('More companies do not repeat',not ({c['company_key'] for c in usable['companies']}&{c['company_key'] for c in more['companies']}))
        follow.append({'kind':'more','elapsed_ms':ms,'response':more})
        if len(more['companies'])>=2:
            code,detail,ms=request('/api/insights/chat',{'message':'Công ty thứ 5 có lợi ích gì?','cv_session_token':token});check('Company fifth identity',code==200 and detail['companies'][0]['company_key']==more['companies'][1]['company_key']);follow.append({'kind':'fifth','response':detail})
        code,changed,ms=request('/api/insights/chat',{'message':'Tôi muốn chuyển sang Backend Developer.','cv_session_token':token});check('Target change without reanalysis',code==200 and changed['target_role']=='Backend Developer' and changed['timings']['llm_calls']==0);follow.append({'kind':'target_change','response':changed})
        request('/api/insights/cv/forget',{'cv_session_token':token});code,_,_=request('/api/insights/chat',{'message':'Cho tôi xem thêm công ty.','cv_session_token':token});check('Forget removes session',code==410)
    write('session_followups.json',follow)
    for period in ['2026_Q2','2026_Q3']:
        code,r,ms=request('/api/insights/chat',{'message':'Python ngành IT '+period.replace('2026_Q','quý ')+' có Demand Supply thế nào?','context':{'period':period,'industry':'IT','location':'all','skill_type':'HARD'}})
        expected=next(s for s in q.api(period,'IT')['all_skills'] if s['skill']=='Python');check('Dashboard unchanged '+period,code==200 and r['evidence'][0]['value']==expected)
    good=sorted(x['elapsed_ms'] for x in results if x['status']==200)
    def pct(p):
        rank=(len(good)-1)*p;lo=int(rank);hi=math.ceil(rank);return round(good[lo]+(good[hi]-good[lo])*(rank-lo),2) if good else None
    summary={'requests':len(results),'success':len(good),'p50_ms':pct(.5),'p95_ms':pct(.95),'over_9s_rate':sum(x['elapsed_ms']>9000 for x in results)/len(results),'provider_error_rate':sum(x['status']!=200 for x in results)/len(results),'all_measured_latencies_ms':[x['elapsed_ms'] for x in results],'fixture_policy':'Public, isolated QA fixtures; never inserted into MySQL; no provider result mocked in this benchmark'}
    write('performance_summary.json',summary)
    c=q.connect()
    try:_,after=q.live_tables(c)
    finally:c.close()
    before=json.loads((OUT/'data_before.json').read_text(encoding='utf8'));integrity={'all_unchanged':before==after,'tables':len(after),'changes':[k for k in before if before[k]!=after.get(k)]};write('data_integrity.json',integrity)
    print(json.dumps({'performance':summary,'integrity':integrity,'checks_passed':sum(c['passed'] for c in checks),'checks_total':len(checks)}),flush=True)
if __name__=='__main__':main()
