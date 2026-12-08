"""Source-labelled employer advice from SELECT-only MySQL and the user's reference DOCX."""
import re,json,time,threading
from pathlib import Path
from sqlalchemy import text,bindparam
from src.services.live_chatbot import source,plain
from src.services.live_cv_matching import catalog,contains_label,safe_job_url
from src.services.employer_rankings import normalized_name,eligible_company
from src.services.observed_analytics import normalize_location,declared_locations
from src.services.reporting_scope import job_period_predicate

_matching_lock=threading.RLock()
STOP={'developer','engineer','software','specialist','nhan','vien','chuyen','ky','su','lap','trinh','cong','nghe','thong','tin','junior','senior','middle','intern','thuc','tap','sinh','web','it','and','of','the','phat','trien'}
def tokens(value):return set(re.findall(r'[\w+#]+',plain(value).replace('back-end','backend').replace('front-end','frontend').replace('full stack','fullstack')))-STOP

def role_compatible(target,title,normalized=''):
    if plain(target).strip() in ('','chua xac dinh','unknown'):return False
    wanted=tokens(target);actual=tokens(title);mapped=tokens(normalized)
    if not wanted:
        return bool(re.search(r'developer|lap trinh',plain(target)) and re.search(r'developer|lap trinh',plain(title)) and not re.search(r'cnc|tien go|marketing',plain(title)))
    # Original titles take precedence over survey labels (e.g. construction QA is not software QA).
    if re.search(r'co khi|mechanic|xay dung|cong trinh|cnc|tien go|marketing|bao hiem|giao dich vien',plain(title)):return False
    if wanted&actual:return True
    # A survey role label is only supporting evidence when the original title is a software job.
    return bool(wanted&mapped and re.search(r'developer|engineer|lap trinh|phan mem|tester|kiem thu|brse|devops|du lieu|bao mat|an ninh',plain(title)))

def experience_compatible(profile,title,minimum=None):
    years=profile.get('experience_years');level=(profile.get('seniority') or {}).get('text','Unknown')
    internship=bool(re.search(r'\bintern\b|thuc tap',plain(title)))
    explicitly_requested=bool(re.search(r'\bintern\b|thuc tap',plain(profile.get('target_role',''))))
    if internship and not explicitly_requested and (level in ('Middle','Senior') or (years is not None and years>=3)):return False
    senior=bool(re.search(r'\bsenior\b|\bsr\b|\blead\b|manager|truong (?:phong|nhom)',plain(title)))
    if senior and (level in ('Intern','Junior','Unknown') or years is None or years<3):return False
    middle=bool(re.search(r'\bmiddle\b|\bmid\b',plain(title)))
    if middle and (level=='Intern' or years is None or years<2):return False
    explicit=re.search(r'(\d+)\s*(?:years?|nam|yoe)\b',plain(title))
    if explicit and (years is None or years<int(explicit[1])):return False
    if minimum and (years is None or years<float(minimum)):return False
    return True

def source_skills(body,cats,listed=None,index=None):
    found={}
    labels=[v.strip() for v in listed.split(',')] if listed else None
    if labels is not None and index is not None:
        from src.services.grounded_skill_extraction import canonical_skill_key
        for label in labels:
            choices=index.get(canonical_skill_key(label),[])
            choices=sorted(choices,key=lambda s:(plain(s['skill_name'])!=plain(label),s['skill_id']))
            for s in choices:found.setdefault(s['canonical'],s)
        return found
    for s in cats.values():
        if not s['allowed']:continue
        if labels is not None:
            from src.services.grounded_skill_extraction import canonical_skill_key
            match=any(canonical_skill_key(a)==canonical_skill_key(v) for a in s['labels'] for v in labels)
        else:match=any(contains_label(body,a) for a in s['labels'])
        if match:found.setdefault(s['canonical'],s)
    return found

def candidate_card(profile,row,requirements,kind,provenance):
    owned={s['canonical'] for s in profile['skills']};matched=[s for k,s in requirements.items() if k in owned];missing=[s for k,s in requirements.items() if k not in owned]
    if not matched:return None
    if len(matched)==1 and matched[0]['type_code'] in ('SOFT','TOOL','LANGUAGE'):return None
    return {'company_key':normalized_name(row['company_name']),'company_name':row['company_name'],'position':row['title'],'location':row.get('location') or 'Theo khảo sát Đà Nẵng; địa điểm JD chưa xác minh',
        'matched_skills':[s['skill_name'] for s in matched],'missing_skills':[s['skill_name'] for s in missing[:4]],'match_percentage':None,
        'reason':'CV có bằng chứng về '+', '.join(s['skill_name'] for s in matched)+', tương ứng kỹ năng được ghi nhận cho vị trí này.',
        'verified_benefits':[],
        'career_benefit':'Nhận định phát triển nghề nghiệp: vị trí này có thể tạo cơ hội vận dụng '+', '.join(s['skill_name'] for s in matched[:3])+'. Đây không phải phúc lợi hoặc cam kết của doanh nghiệp.',
        'job_url':row['job_url'],'source_kind':kind,'source':provenance,'recruitment_status':'Tin MySQL đã Published/Validation, còn hạn và được kiểm tra nguồn trong 7 ngày.' if kind=='MYSQL_CURRENT_VERIFIED' else 'Doanh nghiệp để tìm hiểu thêm. Chưa xác minh đang tuyển; link chỉ để tham khảo.',
        '_rank':(0 if kind=='MYSQL_CURRENT_VERIFIED' else 1,-len(matched),len(missing),normalized_name(row['company_name']))}

def build_pool(profile,filters,cats=None):
    t=time.perf_counter();cats=cats if cats is not None else catalog();cards=[];period=filters.get('period','2026_ALL');location=filters.get('location','all');target=profile['target_role']
    if re.fullmatch(r'2026_(Q[1-4]|ALL)',period):
        predicate=job_period_predicate(period)
        with source().connection() as conn:
            rows=[dict(r) for r in conn.execute(text("SELECT j.job_id,j.title,j.position_id,p.position_name,j.company_id,c.company_name,r.company_name raw_company_name,r.location,r.job_url,j.experience_min_years,j.requirements,j.description FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id JOIN positions p ON p.position_id=j.position_id JOIN companies c ON c.company_id=j.company_id LEFT JOIN crawler_batches cb ON cb.batch_code=r.batch_id LEFT JOIN reporting_datasets rd ON rd.dataset_id=cb.period_code WHERE j.status='active' AND "+predicate+" AND cb.quality_gate_passed=1 AND cb.published_to_dashboard=1 AND rd.is_published=1 AND j.deadline>=CURRENT_DATE() AND r.last_checked_at>=DATE_SUB(NOW(),INTERVAL 7 DAY) ORDER BY j.job_id")).mappings()]
        rows=[r for r in rows if eligible_company(r) and safe_job_url(r['job_url']) and role_compatible(target,r['title'],r['position_name']) and experience_compatible(profile,r['title'],r['experience_min_years']) and (location=='all' or normalize_location(location) in declared_locations(r['location']))]
        # Existing links remain evidence only when the JD itself names the skill; simulated links are never evidence.
        if rows:
            with source().connection() as conn:
                stmt=text("SELECT job_id,skill_id FROM job_skills WHERE job_id IN :ids AND source='explicit' AND COALESCE(extraction_source,'')<>'SCENARIO_SIMULATED_JP'").bindparams(bindparam('ids',expanding=True))
                linked={}
                for r in conn.execute(stmt,{'ids':[r['job_id'] for r in rows]}).mappings():linked.setdefault(r['job_id'],set()).add(r['skill_id'])
            for row in rows:
                req=source_skills((row['requirements'] or '')+'\n'+(row['description'] or ''),cats)
                req={k:s for k,s in req.items() if s['skill_id'] in linked.get(row['job_id'],set())}
                card=candidate_card(profile,row,req,'MYSQL_CURRENT_VERIFIED',{'job_id':row['job_id'],'tables':['jobs','jobs_raw','job_skills']})
                if card:cards.append(card)
    query_ms=round((time.perf_counter()-t)*1000,2);t=time.perf_counter()
    path=Path(__file__).resolve().parents[2]/'static/chatbot/danang_employers.json'
    document=json.loads(path.read_text(encoding='utf8'))
    from src.services.grounded_skill_extraction import canonical_skill_key
    index={}
    for s in cats.values():
        if s['allowed']:
            for a in s['labels']:index.setdefault(canonical_skill_key(a),[]).append(s)
    # This reference is IT-only and covers a survey around Da Nang, not verified residence/work location.
    if location=='all' or normalize_location(location)==normalize_location('Đà Nẵng'):
        for row in document['rows']:
            original=row['role'].split('Gốc:',1)[-1].strip();mapped=row['role'].split('Gốc:',1)[0]
            if re.search(r'japan|tokyo|osaka|sapporo|quang ngai|ha noi|ho chi minh',plain(original)):continue
            if not role_compatible(target,original,mapped) or not experience_compatible(profile,original):continue
            url=next((u for u in row['urls'] if safe_job_url(u)),None)
            if not url:continue
            req=source_skills('',cats,row['skills'],index)
            card=candidate_card(profile,{'company_name':row['company'],'title':original,'job_url':url},req,'DOCUMENT_REFERENCE',{'document':document['source_filename'],'sha256':document['source_sha256'],'row_id':row['row_id'],'verification':'SURVEY_SKILL_LIST_NOT_ORIGINAL_JD_VERIFICATION'})
            if card:cards.append(card)
    unique={}
    for card in sorted(cards,key=lambda c:c['_rank']):unique.setdefault(card['company_key'],card)
    result=list(unique.values())
    for c in result:c.pop('_rank',None)
    return result,{'query_ms':query_ms,'matching_ms':round((time.perf_counter()-t)*1000,2)}

def resolve_location(message,filters):
    m=plain(message)
    try:
        with source().connection() as conn:names=conn.execute(text('SELECT province_name FROM provinces')).scalars().all()
    except Exception:
        names=[]
    for name in sorted(names,key=len,reverse=True):
        if re.search(r'(?<!\w)'+re.escape(plain(name))+r'(?!\w)',m):filters['location']=name;break
    if 'toan quoc' in m:filters['location']='all'

def response_for_session(token,session,message,initial=False,cats=None):
    start=time.perf_counter();query=plain(message);metrics={'llm_calls':0,'query_ms':0,'matching_ms':0}
    with _matching_lock:
        history=session.setdefault('history',[])
        if not initial:
            change=re.search(r'(?:muon (?:chuyen sang|ung tuyen|lam)|doi (?:sang|muc tieu)|muc tieu(?: la)?)\s*[:\-]?\s*(.{3,160})',message,re.I)
            # Vietnamese accent-insensitive matching, with original user text preserved as the target label.
            change_plain=re.search(r'(?:muon (?:chuyen sang|ung tuyen|lam)|doi (?:sang|muc tieu)|muc tieu(?: la)?)\s*[:\-]?\s*(.{3,160})',query)
            if change_plain:
                target=message[change_plain.start(1):change_plain.end(1)].strip(' .?!')
                session['profile']['target_role']=target;session['pool']=None;session['shown']=[]
            previous_location=session['filters'].get('location');resolve_location(message,session['filters'])
            if previous_location!=session['filters'].get('location'):session['pool']=None;session['shown']=[]
            number=re.search(r'(?:cong ty|doanh nghiep)\s*(?:thu\s*)?(\d+)',query)
            if number and not any(w in query for w in ['them','khac']):
                n=int(number[1]);shown=history
                if 1<=n<=len(shown):return make_response(token,session,[shown[n-1]],False,metrics,'Chi tiết doanh nghiệp thứ '+str(n))
                return make_response(token,session,[],False,metrics,'Chưa có doanh nghiệp ở số thứ tự này trong phiên tư vấn.')
        if session['pool'] is None:session['pool'],measured=build_pool(session['profile'],session['filters'],cats);metrics.update(measured)
        more=not initial and any(w in query for w in ['them','khac','con cong ty','con doanh nghiep'])
        limit=4 if more else 3
        seen={c['company_key'] for c in session['shown']};batch=[c.copy() for c in session['pool'] if c['company_key'] not in seen][:limit] if more or initial or not session['shown'] else []
        for c in batch:c['number']=len(history)+1;session['shown'].append(c);history.append(c)
        title='' if batch else ('Không còn doanh nghiệp khác đủ căn cứ trong nguồn hiện có.' if more else 'Đang giữ kết quả CV hiện tại; chưa có thêm doanh nghiệp để hiển thị.')
        if more and batch and len(batch)<limit:title=f'Nguồn hiện có chỉ còn {len(batch)} doanh nghiệp khác đủ căn cứ. Không tạo thêm doanh nghiệp để đủ số lượng.'
        metrics['response_ms']=round((time.perf_counter()-start)*1000,2)
        return make_response(token,session,batch,any(c['company_key'] not in {s['company_key'] for s in session['shown']} for c in session['pool']),metrics,title)

def make_response(token,session,companies,has_more,metrics,title=''):
    p=session['profile'];gaps=[];reference_suggestions=[]
    for c in (companies or session['shown'][:3]):
        for name in c['missing_skills']:
            destination=gaps if c.get('source_kind')=='MYSQL_CURRENT_VERIFIED' else reference_suggestions
            if name not in destination:destination.append(name)
    if not companies and gaps and title.startswith('Đang giữ'):
        title='Theo các vị trí đã tư vấn, CV chưa có bằng chứng về '+', '.join(gaps[:4])+'. Bạn có thể bổ sung dự án thực hành tương ứng; đây không phải kết luận bạn chưa biết các kỹ năng này.'
    elif not companies and reference_suggestions and title.startswith('Đang giữ'):
        title='Tài liệu khảo sát có nhắc '+', '.join(reference_suggestions[:4])+', nhưng chưa đủ JD đã kiểm định để kết luận Skill Gap. Bạn nên đối chiếu lại tin gốc trước khi chọn kỹ năng cần học.'
    return {'answer':title or 'Đã phân tích CV và đối chiếu nguồn doanh nghiệp.','cv_session_token':token,'cv_profile':p,'target_role':p['target_role'],'previous_role':(p.get('current_role') or {}).get('text','Chưa xác định'),'all_detected_skills':[s['name'] for s in p['skills']],
        'matched_skills':[s['name'] for s in p['skills']],'missing_skills':gaps[:4],'reference_skill_suggestions':reference_suggestions[:4],'match_percentage':None,
        'ai_assessment':'\n'.join(r['text'] for r in p['assessment']),'companies':companies,'has_more_companies':has_more,'analytics_persisted':False,'external_llm_used':True,'privacy':{'persisted':False,'session_ttl_seconds':1800,'raw_cv_retained':False},'timings':metrics,
        'limitations':['Kỹ năng chưa thấy trong CV không có nghĩa ứng viên không biết.','Tài liệu khảo sát chỉ dùng để gợi ý tìm hiểu; không chứng nhận doanh nghiệp đang tuyển.','Phúc lợi chính thức chưa có bằng chứng thì không được khẳng định.']}
