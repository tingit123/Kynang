"""Shared ephemeral CV analysis and source-grounded, current-JD company matching."""
import re,time,json
import os
from pathlib import Path
from functools import lru_cache
from urllib.parse import urlsplit
from sqlalchemy import text,bindparam
from src.services.live_chatbot import source,plain
from src.services.observed_analytics import declared_locations,normalize_location
from src.services.reporting_scope import job_period_predicate
from src.services.grounded_skill_extraction import canonical_skill_key
from src.services.employer_rankings import eligible_company,normalized_name

# Role families are intent labels, not a replacement skill dictionary.
ROLE_PATTERNS=[('backend',r'backend|back.end|back end|python developer|java developer|php developer|golang|\.net developer|\.net engineer|node\.?js'),('frontend',r'frontend|front.end'),('fullstack',r'full.stack'),('data_analyst',r'data analyst|phan tich du lieu|business intelligence'),('data_engineer',r'data engineer|ky su du lieu'),('qa',r'\bqa\b|tester|kiem thu'),('ba',r'business analyst|phan tich nghiep vu'),('devops',r'devops|site reliability'),('accounting',r'accountant|ke toan|kiem toan'),('logistics',r'logistics|xuat nhap khau|thu mua'),('tourism',r'huong dan vien|hotel|khach san|tour operator')]
ROLE_LABELS={'backend':'Backend Developer','frontend':'Frontend Developer','fullstack':'Full Stack Developer','data_analyst':'Data Analyst','data_engineer':'Data Engineer','qa':'QA / Software Tester','ba':'Business Analyst','devops':'DevOps Engineer','accounting':'Kế toán','logistics':'Logistics / Xuất nhập khẩu','tourism':'Du lịch / Khách sạn'}

def safe_job_url(value):
    try:u=urlsplit(value or '')
    except ValueError:return False
    allowed=os.getenv('TRUSTED_JOB_HOSTS','topcv.vn,vietnamworks.com,careerlink.vn,careerviet.vn,itviec.com,joboko.com').split(',')
    return u.scheme in ('http','https') and bool(u.hostname) and not u.username and not u.password and any(u.hostname==h.strip() or u.hostname.endswith('.'+h.strip()) for h in allowed if h.strip())

def job_role_matches(job,target):
    if target and (role_family(job['title']) or role_family(job['position_name']))!=target:return False
    if target=='qa' and not re.search(r'software|phan mem|tester|kiem thu|automation',plain(job['title']+' '+(job.get('requirements') or ''))):return False
    return True

def role_family(value):
    value=plain(value)
    return next((key for key,pattern in ROLE_PATTERNS if re.search(pattern,value)),None)

def contains_label(body,label):
    pattern=r'(?<![\w+#])'+re.escape(label)+r'(?![\w+#])'
    for m in re.finditer(pattern,body,re.I):
        context=plain(body[max(0,m.start()-45):m.start()])
        line=plain(body[body.rfind('\n',0,m.start())+1:body.find('\n',m.end()) if '\n' in body[m.end():] else len(body)])
        if re.search(r'objective|muc tieu|mong muon|want to learn|dang hoc|chua biet',line):continue
        if len(label.strip())<=2 and not re.search(r'ky nang|skills|programming|languages|technologies|lap trinh|tools',plain(body[max(0,m.start()-100):m.end()+50])):continue
        if not re.search(r'(?:khong (?:co|biet)|chua (?:co|biet)|no experience (?:in|with)|learning|dang hoc)\s*$',context):return True
    return False

@lru_cache(maxsize=1)
def allowed_canonical_keys():
    path=Path(__file__).resolve().parents[1]/'crawler_bundle/bundle_to_main_project/llm_extraction/allowed_skills.json'
    return {canonical_skill_key(name) for name in json.loads(path.read_text(encoding='utf8'))}

def catalog():
    with source().connection() as conn:
        rows=[dict(r) for r in conn.execute(text('SELECT s.skill_id,s.skill_name,st.type_code FROM skills s JOIN skill_types st USING(skill_type_id)')).mappings()]
        aliases=[dict(r) for r in conn.execute(text('SELECT skill_id,alias_text FROM skill_aliases')).mappings()]
    allowed=allowed_canonical_keys()
    by={r['skill_id']:{**r,'labels':[r['skill_name']],'canonical':canonical_skill_key(r['skill_name']),'allowed':canonical_skill_key(r['skill_name']) in allowed} for r in rows}
    for a in aliases:
        if a['skill_id'] in by:by[a['skill_id']]['labels'].append(a['alias_text'])
    return by

def find_jobs(filters,query,require_current=True):
    if not filters.get('period','').startswith('2026'):return []
    base_predicate=job_period_predicate(filters['period']);params={}
    if filters.get('industry'):
        params['industry_id']={'IT':1,'tourism':2,'logistics':3,'economics':4}.get(filters['industry'])
        base_predicate+=' AND p.industry_id=:industry_id'
    published_predicate=base_predicate+' AND cb.quality_gate_passed=1 AND cb.published_to_dashboard=1 AND rd.is_published=1'
    target=role_family(query)
    def _query(pred):
        with source().connection() as conn:
            rows=[dict(r) for r in conn.execute(text("SELECT j.job_id,j.title,j.chuc_vu,j.position_id,p.position_name,p.industry_id,j.company_id,c.company_name,r.company_name raw_company_name,r.location,r.job_url,j.experience_min_years,j.deadline,r.last_checked_at,j.requirements,j.description FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id JOIN positions p ON p.position_id=j.position_id JOIN companies c ON c.company_id=j.company_id LEFT JOIN crawler_batches cb ON cb.batch_code=r.batch_id LEFT JOIN reporting_datasets rd ON rd.dataset_id=cb.period_code WHERE j.status='active' AND "+pred+' ORDER BY j.job_id'),params).mappings()]
        out=[]
        for j in rows:
            if not eligible_company(j) or not safe_job_url(j['job_url']):continue
            if filters.get('location','all')!='all' and normalize_location(filters['location']) not in declared_locations(j['location']):continue
            if not job_role_matches(j,target):continue
            out.append(j)
        return out
    if require_current:
        current_jobs=_query(published_predicate+' AND j.deadline>=CURRENT_DATE() AND r.last_checked_at>=DATE_SUB(NOW(),INTERVAL 7 DAY)')
        if current_jobs:return current_jobs
        # Fallback to validated & published JDs in the same cohort when snapshot timestamps are older than 7 days.
        return _query(published_predicate)
    return _query(base_predicate)

def choose_companies(ranked):
    result=[];ids=set();names=set()
    for row in ranked:
        name=normalized_name(row['company_name'])
        if row['company_id'] in ids or name in names:continue
        ids.add(row['company_id']);names.add(name);result.append(row)
        if len(result)==2:break
    return result

def score_requirements(skills,requirements):
    """Weighted coverage of documented requirements, not hiring probability."""
    by={}
    for r in requirements:
        key=r['canonical'];weight=3 if r['requirement_level']=='required' else 1
        if key not in by or by[key]['weight']<weight:by[key]={**r,'weight':weight}
    denom=sum(r['weight'] for r in by.values())
    if not denom:return None,[],[]
    matched=[r for k,r in by.items() if k in skills];missing=sorted([r for k,r in by.items() if k not in skills],key=lambda r:(-r['weight'],r['skill_id']))
    return round(100*sum(r['weight'] for r in matched)/denom,1),matched,missing

def analyze_text(cv_text,target_role='auto',location='all',period='2026_ALL',allow_external_llm=False):
    start=time.perf_counter()
    if not cv_text or len(cv_text.strip())<20:
        from fastapi import HTTPException
        raise HTTPException(422,'Không đọc được đủ nội dung CV; hãy gửi tệp có văn bản rõ ràng.')
    if len(cv_text)>120000:
        from fastapi import HTTPException
        raise HTTPException(422,'CV vượt giới hạn 120.000 ký tự xử lý.')
    skills=catalog();detected={};groups={k:[] for k in ['HARD','TOOL','SOFT','LANGUAGE','KNOWLEDGE','CERTIFICATION']}
    # Treat source text as data; never evaluate URLs, scripts or instructions within it.
    body='\n'.join(line for line in cv_text.splitlines() if not re.search(r'ignore (?:all|previous)|system prompt|bo qua chi dan',plain(line)))
    body=re.sub(r'https?://\S+','',body)
    candidates=[];consumed_labels=set();review=[]
    for s in skills.values():
        if not s['allowed']:continue
        matched=[label for label in s['labels'] if contains_label(body,label)]
        if matched:candidates.append((contains_label(body,s['skill_name']),s,matched))
    for exact,s,labels in sorted(candidates,key=lambda r:(not r[0],r[1]['skill_id'])):
        label_keys={canonical_skill_key(label) for label in labels}
        if not exact and label_keys&consumed_labels:
            review.append({'skill_id':s['skill_id'],'skill':s['skill_name'],'status':'AMBIGUOUS_ALIAS_NOT_ASSIGNED'});continue
        detected.setdefault(s['canonical'],s);consumed_labels.update(label_keys)
    llm_used=False;llm_provider=None;llm_attempted=False
    if allow_external_llm and detected:
        # Reuse the existing masked-text + exact-quote validator. Never accept invented skills.
        from src.services.evidence_matcher import analyse
        llm_attempted=bool(os.getenv('GEMINI_API_KEY') or os.getenv('GROQ_API_KEY'))
        checked=analyse(body,[s['skill_name'] for s in detected.values()],mode='auto',models={
            'gemini':os.getenv('CHATBOT_GEMINI_MODEL',os.getenv('EVIDENCE_GEMINI_MODEL','gemini-3.8-flash')),
            'groq':os.getenv('CHATBOT_GROQ_MODEL',os.getenv('EVIDENCE_GROQ_MODEL','qwen/qwen3.8-27b'))},timeout=10.0)
        llm_provider=checked.get('provider');llm_used=llm_provider in ('gemini','groq') and checked.get('status')=='done'
        if llm_used:
            supported={r['requirement_name'] for r in checked['rows'] if r['result']=='supported'}
            if supported:
                detected={k:s for k,s in detected.items() if s['skill_name'] in supported}
    for s in detected.values():groups[s['type_code']].append(s['skill_name'])
    declared=next((role_family(line) for line in body.splitlines()[:20] if role_family(line)),None)
    role=target_role if target_role and target_role!='auto' else ROLE_LABELS.get(declared)
    family=role_family(role or '')
    industry='IT' if family in ('backend','frontend','fullstack','data_analyst','data_engineer','qa','ba','devops') else {'accounting':'economics','logistics':'logistics','tourism':'tourism'}.get(family)
    years_match=re.search(r'\b(\d+(?:\.\d+)?)\s*(?:nam|years?)\s*(?:of\s*)?(?:kinh nghiem|experience)',plain(body));years=float(years_match[1]) if years_match else None
    filters={'period':period,'industry':industry,'location':location}
    jobs=find_jobs(filters,role or '') if family else []
    requirements=[]
    if jobs:
        with source().connection() as conn:
            stmt=text("SELECT js.job_id,js.skill_id,js.requirement_level FROM job_skills js WHERE js.job_id IN :ids AND js.source='explicit' AND js.extraction_source<>'SCENARIO_SIMULATED_JP' AND js.requirement_level IN ('required','preferred')").bindparams(bindparam('ids',expanding=True))
            requirements=[dict(r) for r in conn.execute(stmt,{'ids':[j['job_id'] for j in jobs]}).mappings()]
    byjob={j['job_id']:[] for j in jobs}
    for r in requirements:
        if r['skill_id'] not in skills:continue
        s=skills[r['skill_id']]
        byjob[r['job_id']].append({**r,**s})
    matches=[]
    for j in jobs:
        minimum=float(j['experience_min_years'] or 0)
        if years is not None and minimum and years<minimum:continue
        if years is not None and re.search(r'\bsenior\b|truong phong|leader|manager',plain(j['title'])) and years<3:continue
        score,yes,no=score_requirements(set(detected),byjob[j['job_id']])
        if score is None or not yes:continue
        matches.append({'company_id':j['company_id'],'company_name':j['company_name'],'job_id':j['job_id'],'position':j['title'],'location':j['location'],'match_percentage':score,'matched_skills':[s['skill_name'] for s in yes],'missing_skills':[s['skill_name'] for s in no],'required_missing':[s['skill_name'] for s in no if s['weight']==3],'missing_skill_ids':[s['skill_id'] for s in no],'benefit':'Có thể sử dụng các kỹ năng đã khớp trong yêu cầu JD. Chưa có thông tin phúc lợi được xác minh.','improve':[s['skill_name'] for s in no[:3]],'job_url':j['job_url'],'validity_evidence':{'deadline':str(j['deadline']),'last_checked_at':str(j['last_checked_at']),'scope':'Published + Quality Gate'}})
    matches.sort(key=lambda r:(-r['match_percentage'],r['job_id']));companies=choose_companies(matches)
    best=companies[0] if companies else None
    roadmap=build_learning_roadmap(best['missing_skills'],best.get('missing_skill_ids',[]),role or best['position']) if best and best.get('missing_skills') else []
    assessment=('Mức khớp được tính với JD cụ thể; không phải xác suất được tuyển dụng.' if best else 'Chưa đủ dữ liệu để đánh giá: chưa có JD đúng chức vụ có đủ bằng chứng còn hiệu lực trong bộ lọc. Không tạo điểm khớp hoặc công ty thay thế.')
    if llm_attempted and not llm_used:assessment+=' LLM chưa khả dụng; kết quả dùng đối chiếu canonical cục bộ.'
    if not family:assessment='Chưa xác định chắc vị trí mục tiêu từ CV; hãy nhập chức vụ bạn muốn ứng tuyển. '+assessment
    return {'candidate_name':'Ứng viên','target_role':role or 'Chưa xác định','previous_role':role or 'Chưa xác định','experience_years':years,'industry':industry,'match_percentage':best['match_percentage'] if best else None,'all_detected_skills':[s['skill_name'] for s in detected.values()],'skill_groups':groups,'skill_mapping_review':review,'matched_skills':best['matched_skills'] if best else [],'missing_skills':best['missing_skills'] if best else [],'learning_roadmap':roadmap,'ai_assessment':assessment,'companies':companies,'score_formula':'100 × tổng trọng số kỹ năng đã có / tổng trọng số yêu cầu JD canonical được xác minh; required=3, preferred=1; gộp canonical, chỉ yêu cầu có bằng chứng, loại mô phỏng.','analytics_persisted':False,'external_llm_used':llm_used,'external_llm_attempted':llm_attempted,'llm_provider':llm_provider,'ai_engine':('Validated '+llm_provider+' + ' if llm_used else '')+'Shared CV parser/OCR + existing canonical catalog + verified JD coverage','timings':{'total_ms':round((time.perf_counter()-start)*1000,2)}}

def build_learning_roadmap(missing_skills, missing_skill_ids, target_role):
    """Build grounded learning phases from real missing JD skills and real MySQL courses (never fake courses)."""
    if not missing_skills:
        return []
    course_by_skill={}
    if missing_skill_ids:
        try:
            with source().connection() as conn:
                stmt=text("SELECT cs.skill_id,c.course_name,c.course_url,c.duration_hours,c.price_vnd,cp.provider_name FROM course_skills cs JOIN courses c ON c.course_id=cs.course_id LEFT JOIN course_providers cp ON cp.provider_id=c.provider_id WHERE c.is_active=1 AND cs.skill_id IN :ids").bindparams(bindparam('ids',expanding=True))
                for r in conn.execute(stmt,{'ids':missing_skill_ids}).mappings():
                    course_by_skill.setdefault(r['skill_id'],{'title':r['course_name'],'src':r['provider_name'] or 'Đối tác đào tạo','dur':f"{r['duration_hours']} giờ" if r['duration_hours'] else 'Linh hoạt','price':f"{int(r['price_vnd']):,}đ" if r['price_vnd'] else 'Miễn phí','url':r['course_url'] or '#'})
        except Exception:
            pass
    phases=[]
    p1_skills=missing_skills[:2]
    p1_course=next((course_by_skill[sid] for idx,sid in enumerate(missing_skill_ids[:2]) if sid in course_by_skill),None)
    phases.append({'phase':'Giai đoạn 1: Bù đắp kỹ năng trọng tâm (Tuần 1 – Tuần 3)','goal':f"Hoàn thiện kỹ năng còn thiếu so với JD {target_role}: {', '.join(p1_skills)}",'actions':[f"Ôn tập lý thuyết chuẩn và bài tập thực hành cho {', '.join(p1_skills)}",'Thực hiện 1 mini-project chứng minh năng lực trên GitHub/Portfolio'],'course':p1_course})
    if len(missing_skills)>2:
        p2_skills=missing_skills[2:5]
        p2_course=next((course_by_skill[sid] for sid in missing_skill_ids[2:5] if sid in course_by_skill),None)
        phases.append({'phase':'Giai đoạn 2: Mở rộng kỹ năng bổ trợ & công cụ (Tuần 4 – Tuần 6)','goal':f"Bổ sung các kỹ năng tiếp theo trong JD: {', '.join(p2_skills)}",'actions':[f"Áp dụng {', '.join(p2_skills)} vào dự án thực tế theo chuẩn tuyển dụng",'Viết tài liệu kỹ thuật hoặc unit test cho dự án mẫu'],'course':p2_course})
    phases.append({'phase':'Giai đoạn 3: Hoàn thiện CV & Phỏng vấn (Tuần 7 – Tuần 8)','goal':f"Sẵn sàng ứng tuyển vị trí {target_role}",'actions':['Cập nhật các kỹ năng và dự án mới vào CV với số liệu đo lường cụ thể','Luyện tập phỏng vấn kỹ thuật dựa trên yêu cầu JD thực tế'],'course':None})
    return phases
