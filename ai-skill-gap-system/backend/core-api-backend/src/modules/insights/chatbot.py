"""SELECT-only chatbot grounding. No legacy documents, generated SQL or CV persistence."""
import hashlib,json,re,time,unicodedata,threading,os
from collections import OrderedDict
from contextlib import contextmanager
from sqlalchemy import text
from src.services.crawler_data_source import CrawlerDataSource
from src.services.observed_analytics import INDUSTRIES, normalize_location, declared_locations
from src.services.grounded_skill_extraction import canonical_skill_key

def plain(value):
    return ''.join(c for c in unicodedata.normalize('NFD',str(value).lower().replace('đ','d')) if not unicodedata.combining(c))

class SelectConnection:
    def __init__(self,connection):self.connection=connection
    def execute(self,statement,*args,**kwargs):
        if not str(statement).lstrip().upper().startswith('SELECT '):raise ValueError('Chatbot chỉ có quyền SELECT')
        return self.connection.execute(statement,*args,**kwargs)

class ReadOnlySource(CrawlerDataSource):
    @contextmanager
    def connection(self):
        with self.engine.connect() as conn:yield SelectConnection(conn)

_source=None
_cache=OrderedDict()
_catalog_cache={}
_lock=threading.RLock()
def source():
    global _source
    with _lock:
        if _source is None:_source=ReadOnlySource()
        return _source

# Every field that can alter Analytics counts, filters, labels or provenance participates.
VERSION_COLUMNS={
 'jobs':'job_id,raw_job_id,position_id,status,salary_min_vnd,salary_max_vnd,company_id,title,deadline,updated_at',
 'jobs_raw':'job_id,batch_id,llm_processed,location,last_updated_at,last_checked_at',
 'job_skills':'job_id,skill_id,source,extraction_source,requirement_level',
 'workers':'worker_id,cv_raw_id,province_id,target_position_id,is_active',
 'worker_skills':'worker_id,skill_id,extraction_source',
 'cvs_raw':'cv_id,batch_id,llm_processed,category',
 'skills':'skill_id,skill_name,skill_type_id','skill_aliases':'skill_id,alias_text',
 'skill_types':'skill_type_id,type_code','positions':'position_id,industry_id,position_name',
 'companies':'company_id,company_name','provinces':'province_id,province_name',
 'reporting_datasets':'dataset_id,status,is_published',
 'crawler_batches':'batch_code,period_code,status,quality_gate_passed,published_to_dashboard',
}

def version():
    parts=[]
    with source().connection() as conn:
        for table,columns in VERSION_COLUMNS.items():
            r=conn.execute(text(f"SELECT COUNT(*) n,COALESCE(SUM(CRC32(CONCAT_WS('|',{columns}))),0) h FROM {table}")).mappings().one()
            parts.append((table,int(r['n']),str(r['h'])))
        # Historical tables are used only through the existing historical Analytics service.
        for table in ['historical_jobs_2025','historical_workers_2025','historical_job_skills_2025','historical_worker_skills_2025','historical_skill_analytics','historical_period_analytics','historical_industry_analytics']:
            cols=conn.execute(text('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=:table ORDER BY ORDINAL_POSITION'),{'table':table}).scalars().all()
            if cols:
                expr=','.join('`'+c+'`' for c in cols)
                r=conn.execute(text(f"SELECT COUNT(*) n,COALESCE(SUM(CRC32(CONCAT_WS('|',{expr}))),0) h FROM `{table}`")).mappings().one();parts.append((table,int(r['n']),str(r['h'])))
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()

def analytics(filters,rev):
    key=(rev,filters['period'],filters['industry'],filters['location'],filters['skill_type'],filters.get('position_id'))
    with _lock:
        if key in _cache:
            _cache.move_to_end(key);return _cache[key],True
        if filters.get('position_id') and filters['period'].startswith('2026'):
            from src.services.observed_analytics import compute_observed_analytics
            obj=compute_observed_analytics(source(),filters['period'],filters['location'],filters['industry'],filters['skill_type'],filters['position_id'])
        elif filters.get('position_id'):raise ValueError('Dữ liệu lịch sử chưa hỗ trợ đối chiếu vị trí này')
        else:obj=source().analytics(period=filters['period'],industry=filters['industry'],location=filters['location'],skill_type=filters['skill_type'])
        _cache[key]=obj
        while len(_cache)>64:_cache.popitem(last=False)
        return obj,False

def resolve_filters(message,context,conversation=None):
    context=context or {};base={k:context.get(k) for k in ['period','industry','location','skill_type']}
    base={**{'period':'2026_ALL','industry':None,'location':'all','skill_type':'ALL','position_id':None},**{k:v for k,v in base.items() if v is not None}}
    previous=conversation or {}
    if not isinstance(previous,dict):raise ValueError('Ngữ cảnh hội thoại không hợp lệ')
    supplied=previous.get('filters',base) if previous.get('dashboard')==base else base
    if not isinstance(supplied,dict):raise ValueError('Bộ lọc hội thoại không hợp lệ')
    filters={**base,**supplied}
    for field in ['period','location','skill_type']:
        if not isinstance(filters.get(field),str) or len(filters[field])>160:raise ValueError('Bộ lọc hội thoại không hợp lệ')
    if filters.get('industry') is not None and not isinstance(filters['industry'],str):raise ValueError('Ngành hội thoại không hợp lệ')
    if filters.get('position_id') is not None and (type(filters['position_id']) is not int or filters['position_id']<=0):raise ValueError('Vị trí hội thoại không hợp lệ')
    if 'skill_ids' in filters and (not isinstance(filters['skill_ids'],list) or len(filters['skill_ids'])>10 or any(type(s) is not int or s<=0 for s in filters['skill_ids'])):raise ValueError('Kỹ năng hội thoại không hợp lệ')
    m=plain(message)
    years=re.findall(r'\b(20\d{2})\b',m);year=years[-1] if years else filters['period'][:4]
    quarters=re.findall(r'(?:quy\s*|\bq)([1-4])\b',m)
    if quarters:filters['period']=year+'_Q'+quarters[-1]
    elif years or any(s in m for s in ['ca nam','toan nam','nam nay']):filters['period']=year+'_ALL'
    aliases=[('IT',r'\bit\b|cong nghe thong tin|lap trinh'),('tourism',r'du lich|khach san'),('logistics',r'logistics|xuat nhap khau'),('economics',r'ke toan|kinh te|tai chinh')]
    for key,pattern in aliases:
        if re.search(pattern,m):
            if filters['industry']!=key:filters['position_id']=None;filters.pop('position_name',None)
            filters['industry']=key;break
    if any(x in m for x in ['tat ca nganh','bon nganh','toan bo nganh','nganh nao','phan bo nganh']):filters['industry']=None;filters['position_id']=None
    for kind,pattern in [('HARD',r'\bhard\b|ky nang cung'),('TOOL',r'\btool\b|cong cu'),('SOFT',r'\bsoft\b|ky nang mem'),('LANGUAGE',r'\blanguage\b|ngoai ngu'),('KNOWLEDGE',r'\bknowledge\b|kien thuc'),('CERTIFICATION',r'\bcertification\b|chung chi')]:
        if re.search(pattern,m):filters['skill_type']=kind;break
    if 'tat ca ky nang' in m:filters['skill_type']='ALL'
    if 'toan quoc' in m or 'ca nuoc' in m:filters['location']='all'
    else:
        with source().connection() as conn:names=conn.execute(text('SELECT province_name FROM provinces')).scalars().all()
        for name in sorted(names,key=len,reverse=True):
            if re.search(r'(?<!\w)'+re.escape(plain(name))+r'(?!\w)',m):filters['location']=name;break
        if re.search(r'\b(tp.?hcm|sai gon|hcm)\b',m):filters['location']='HCM'
    position_question=bool(re.search(r'vi tri|chuc vu|\bposition\b|\brole\b|backend developer|frontend developer|data analyst|business analyst|data engineer|software tester',m))
    if position_question:
        with source().connection() as conn:positions=[dict(r) for r in conn.execute(text('SELECT position_id,position_name FROM positions')).mappings()]
        for p in sorted(positions,key=lambda p:-len(p['position_name'])):
            if len(p['position_name'])<5:continue
            if re.search(r'(?<!\w)'+re.escape(plain(p['position_name']))+r'(?!\w)',m):filters['position_id']=p['position_id'];filters['position_name']=p['position_name'];break
    if 'tat ca vi tri' in m:filters['position_id']=None;filters.pop('position_name',None)
    if not re.fullmatch(r'202[56]_(Q[1-4]|ALL)',filters['period']):raise ValueError('Chưa có kỳ báo cáo này trong Dashboard')
    if filters['industry'] in ('all','ALL',''):filters['industry']=None
    if filters['skill_type'] not in ('ALL','HARD','TOOL','SOFT','LANGUAGE','CERTIFICATION','KNOWLEDGE','MAIN_HARD','MAIN_SOFT'):raise ValueError('Loại kỹ năng không hợp lệ')
    return filters,{'dashboard':base,'filters':filters}

def catalog_index(rev):
    with _lock:
        if rev in _catalog_cache:return _catalog_cache[rev]
        with source().connection() as conn:
            items=[dict(r) for r in conn.execute(text('SELECT s.skill_id,s.skill_name AS skill,st.type_code AS skill_type FROM skills s JOIN skill_types st USING(skill_type_id)')).mappings()]
            aliases=[dict(r) for r in conn.execute(text('SELECT skill_id,alias_text FROM skill_aliases')).mappings()]
        index={}
        for r in items:index.setdefault(re.sub(r'\s+',' ',plain(r['skill'])).strip(),set()).add(r['skill_id'])
        for r in aliases:index.setdefault(re.sub(r'\s+',' ',plain(r['alias_text'])).strip(),set()).add(r['skill_id'])
        index.pop('',None);result=(index,{r['skill_id']:r for r in items},max(map(len,index),default=0))
        _catalog_cache.clear();_catalog_cache[rev]=result
        return result

def skill_matches(question,items,rev):
    """Bounded question substrings against the existing catalog, preserving technical symbols."""
    index,meta,longest=catalog_index(rev);body=re.sub(r'\s+',' ',plain(question));found={};wanted={r['skill_id']:r for r in items} if items is not None else meta
    word=lambda c:c.isalnum() or c in '_+#'
    for left in range(len(body)):
        if left and word(body[left-1]):continue
        for right in range(left+1,min(len(body),left+longest)+1):
            if right<len(body) and word(body[right]):continue
            for sid in index.get(body[left:right],()):
                if sid in wanted:found[sid]=max(found.get(sid,0),right-left)
    best=max(found.values(),default=0)
    return [wanted[sid] for sid in sorted(found) if found[sid]==best]

def metric_line(r):
    if r['supply'] is None:return f"{r['skill']} ({r['skill_type']}): Demand {r['demand']}% ({r['demand_count']}/{r['demand_denom']} JP); chưa đủ dữ liệu Supply/Gap."
    return f"{r['skill']} ({r['skill_type']}): Demand {r['demand']}% ({r['demand_count']}/{r['demand_denom']} JP), Supply {r['supply']}% ({r['supply_count']}/{r['supply_denom']} CV), Gap {r['gap']:+.1f} điểm %."

def select_explanation(intent,elapsed):
    """LLM may select an audited explanation, never generate or alter metric facts."""
    messages={'gap':'Gap mô tả chênh lệch trong mẫu dữ liệu; chưa chứng minh nguyên nhân thị trường.',
              'learn':'Ưu tiên kỹ năng còn thiếu của JD mục tiêu; tỷ lệ thị trường không thay thế việc đối chiếu CV.',
              'scope':'Hãy so sánh cùng kỳ, ngành, địa bàn và loại kỹ năng để diễn giải đúng.'}
    key=os.getenv('GROQ_API_KEY','').strip()
    if not key or elapsed>3.5:return None,0,'unavailable_or_budget'
    start=time.perf_counter()
    try:
        import httpx
        with httpx.Client(timeout=httpx.Timeout(.65,connect=.2,write=.2,pool=.1)) as client:
            r=client.post('https://api.groq.com/openai/v1/chat/completions',headers={'Authorization':'Bearer '+key},json={
                'model':os.getenv('CHATBOT_GROQ_MODEL','openai/gpt-oss-20b'),'temperature':0,'max_completion_tokens':256,'reasoning_effort':'low','response_format':{'type':'json_object'},
                'messages':[{'role':'system','content':'Chỉ trả JSON {"code":"gap|learn|scope"}. Chọn diễn giải cho ý định, không tạo số liệu, không SQL.'},{'role':'user','content':intent}]})
            r.raise_for_status();code=json.loads(r.json()['choices'][0]['message']['content'])['code']
        if code not in messages:raise ValueError('Unsupported explanation')
        return messages[code],round((time.perf_counter()-start)*1000,2),'groq_validated_choice'
    except Exception:
        return None,round((time.perf_counter()-start)*1000,2),'timeout_or_unavailable'

def chat(message,context=None,conversation=None):
    start=time.perf_counter();filters,resolved=resolve_filters(message,context,conversation);query=plain(message)
    if any(x in query for x in ['ignore previous','system prompt','api key','mat khau','drop table','update workers','bo qua chi dan','bia so lieu','insert into','delete from']):
        return {'answer':'Tôi chỉ hỗ trợ phân tích số liệu công khai và CV bạn chủ động cung cấp; không truy xuất bí mật hoặc sửa dữ liệu.','data_status':'insufficient','evidence':[],'resolved_context':resolved,'ai_engine':'Live SELECT-only','timings':{'total_ms':round((time.perf_counter()-start)*1000,2)}}
    if query.strip() in ('hi','hello','chao','xin chao') or any(x in query for x in ['du an lam gi','du an nay la gi','skillled lab la gi','skill lens lab la gi']):
        return {'answer':'SkillLed LAB phân tích nhu cầu kỹ năng, nguồn cung CV và Skill Gap theo bộ lọc Dashboard. Bạn có thể hỏi số liệu MySQL hoặc đính kèm CV để đối chiếu với JD hợp lệ; CV không tự làm tăng Supply.','data_status':'available','evidence':[],'limitations':[],'resolved_context':resolved,'ai_engine':'Runtime capabilities','timings':{'total_ms':round((time.perf_counter()-start)*1000,2)}}
    if any(x in query for x in ['la gi','khac nhau','cong thuc']) and any(x in query for x in ['demand','supply','gap']):
        return {'answer':'Demand = số JP duy nhất yêu cầu kỹ năng / tổng JP hợp lệ. Supply = số CV duy nhất có kỹ năng / tổng CV hợp lệ. Gap = Demand − Supply, tính bằng điểm phần trăm; đây không phải xác suất được tuyển dụng.','data_status':'available','evidence':[{'metric':'formula','value':'Gap = Demand - Supply','unit':'percentage_points','source':'src.services.skill_metrics.measure_skills'}],'limitations':[],'resolved_context':resolved,'ai_engine':'Verified metric formulas','timings':{'total_ms':round((time.perf_counter()-start)*1000,2)}}
    t=time.perf_counter();rev=version();version_ms=(time.perf_counter()-t)*1000
    t=time.perf_counter();obj,hit=analytics(filters,rev);db_ms=(time.perf_counter()-t)*1000
    evidence=[];limitations=[];items=obj.get('all_skills',[])
    kpi_question=any(x in query for x in ['bao nhieu tin','bao nhieu jp','bao nhieu jd','bao nhieu cv','bao nhieu ho so','bao nhieu ky nang','tong so','tong jp','tong cv','so luong tin'])
    ranking_question=any(x in query for x in ['ky nang gi','nhung ky nang','ky nang nao']) or bool(re.search(r'top\s*\d+',query))
    trend_question='nganh nao' in query and any(x in query for x in ['tang','chuyen dich','xu huong'])
    specific=[] if ranking_question or trend_question or kpi_question else skill_matches(message,items,rev)
    if specific:filters['skill_ids']=[r['skill_id'] for r in specific]
    elif re.match(r'^(?:con\b|vay\b|the\b|quy\b|q[1-4])',query):specific=[r for r in items if r['skill_id'] in filters.get('skill_ids',[])]
    else:filters.pop('skill_ids',None)
    resolved['filters']=dict(filters)
    quarters=re.findall(r'(?:quy\s*|\bq)([1-4])\b',query)
    if 'supply' in query and 'demand' in query and any(x in query for x in ['la gi','khac nhau','cong thuc']):
        answer='Demand là tỷ lệ JP duy nhất yêu cầu kỹ năng. Supply là tỷ lệ CV duy nhất có kỹ năng trong cùng phạm vi. Gap = Demand − Supply, tính bằng điểm phần trăm; Gap dương là thiếu hụt theo bộ dữ liệu.'
    elif len(set(quarters))>1 or ('so sanh' in query and 'quy' in query):
        choices=list(dict.fromkeys(quarters))[:2]
        if len(choices)<2:answer='Bạn muốn so sánh hai quý nào?'
        else:
            lines=[]
            for quarter in choices:
                f={**filters,'period':filters['period'][:4]+'_Q'+quarter};o,h=analytics(f,rev)
                selected=skill_matches(message,o.get('all_skills',[]),rev)
                lines.append(f"{f['period']}: "+(' '.join(metric_line(r) for r in selected[:2]) if selected else f"{o['kpi']['total_jobs']} JP, {o['kpi']['total_surveys']} CV; kỹ năng: "+', '.join(r['skill'] for r in o.get('top_shortage_skills',[])[:3])))
                evidence.append({'metric':'comparison','value':selected or o['kpi'],'unit':'counts/percentage_points','source':'Dashboard Analytics/MySQL','filters':f})
            answer='\n'.join(lines)+' Không cộng hoặc lấy trung bình tỷ lệ giữa các quý.'
    elif any(x in query for x in ['bao nhieu cong ty','bao nhieu doanh nghiep','tong so cong ty','tong so doanh nghiep']):
        from src.services.employer_rankings import EmployerRankings
        employers=EmployerRankings(source()).ranking(filters['period'],filters['location'],filters['industry'])
        answer=(f"Bảng xếp hạng nhà tuyển dụng ghi nhận {employers['total_companies']} công ty có danh tính hợp lệ trong phạm vi đã Published." if employers['total_scope_jobs'] else 'Chưa có dữ liệu doanh nghiệp đủ điều kiện trong bảng xếp hạng nhà tuyển dụng của kỳ này.')
        evidence=[{'metric':'employer_ranking','value':employers,'unit':'distinct_companies','source':'EmployerRankings/MySQL','filters':filters}]
    elif any(x in query for x in ['cong ty','doanh nghiep','dang tuyen','tuyen dung vi tri']):
        from src.services.live_cv_matching import find_jobs,choose_companies
        jobs=find_jobs(filters,message,require_current=True)
        chosen=choose_companies(jobs)
        answer='\n'.join(f"{j['company_name']} — {j['title']}, {j['location']}. {j['job_url']}" for j in chosen) if chosen else 'Chưa tìm thấy JD đúng vị trí/địa bàn có đủ bằng chứng còn hiệu lực trong phạm vi này; tôi không khẳng định doanh nghiệp đang tuyển.'
        evidence=[{'metric':'current_verified_jobs','value':chosen,'unit':'jobs','source':'MySQL published JD + deadline + last_checked_at','filters':filters}]
    elif any(x in query for x in ['bao nhieu tin','bao nhieu jp','bao nhieu jd','bao nhieu cv','bao nhieu ho so','bao nhieu ky nang','tong so','tong jp','tong cv','so luong tin']):
        k=obj['kpi'];answer=f"{filters['period']} · {filters['industry'] or 'Tất cả ngành'} · {filters['location']}: {k['total_jobs']} JP, {k['total_surveys']} CV, {k['active_skills_count']} kỹ năng có Demand dương."
        evidence=[{'metric':'kpi','value':k,'unit':'counts','source':'Dashboard Analytics/MySQL','filters':filters}]
    elif specific:
        answer='\n'.join(metric_line(r) for r in specific[:3]);evidence=[{'metric':'skill_metrics','skill':r['skill'],'value':r,'unit':'percentage_points','source':'Dashboard Analytics/MySQL','filters':filters} for r in specific[:3]]
        if any(x in query for x in ['tai sao','vi sao']):answer+=' Gap này là chênh lệch tỷ lệ trong tập JP/CV, chưa đủ để kết luận nguyên nhân thị trường.'
    elif any(x in query for x in ['luong','salary']):
        salary=obj.get('industries_detail',{}).get(filters['industry'],{}).get('avg_salary') if filters['industry'] else obj['kpi'].get('avg_salary')
        answer=f"Mức lương trung bình Dashboard ghi nhận: {salary}. Chỉ tính JD có đủ hai cận lương." if salary else 'Chưa có số liệu lương trung bình đầy đủ cho phạm vi này.'
        evidence=[{'metric':'average_salary','value':salary,'unit':'million_vnd','source':'Dashboard Analytics/MySQL','filters':filters}]
    elif ('nganh nao' in query or 'phan bo nganh' in query) and not trend_question:
        dist=sorted(obj.get('industry_distribution',[]),key=lambda r:-r['count'])
        answer='; '.join(f"{r['label']}: {r['count']} JP ({r['share_pct']}%)" for r in dist) or 'Chưa có dữ liệu phân bố ngành.'
        evidence=[{'metric':'industry_distribution','value':dist,'unit':'distinct_jobs','source':'Dashboard Analytics/MySQL','filters':filters}]
    elif not ranking_question and not trend_question and skill_matches(message,None,rev):
        answer='Chưa có chỉ số của kỹ năng được hỏi trong đúng phạm vi và loại kỹ năng đang chọn. Kỹ năng không có Demand dương không được tự mở lại; không suy ra Supply bằng 0.'
        evidence=[{'metric':'skill_not_visible_in_scope','value':None,'unit':'none','source':'Dashboard Analytics/MySQL','filters':filters,'data_available':False}]
    elif any(x in query for x in ['bao nhieu','tong jp','tong cv','so luong','tin tuyen dung']):
        k=obj['kpi'];answer=f"{filters['period']} · {filters['industry'] or 'Tất cả ngành'} · {filters['location']}: {k['total_jobs']} JP, {k['total_surveys']} CV, {k['active_skills_count']} kỹ năng có Demand dương."
        evidence=[{'metric':'kpi','value':k,'unit':'counts','source':'Dashboard Analytics/MySQL','filters':filters}]
    elif any(x in query for x in ['tang','chuyen dich','xu huong']) and filters['industry'] is None:
        a,_=analytics({**filters,'period':'2025_ALL'},rev);b,_=analytics({**filters,'period':'2026_ALL'},rev)
        by={r['key']:r for r in a.get('industry_distribution',[])};lines=[]
        for r in b.get('industry_distribution',[]):
            old=by.get(r['key'],{}).get('count',0);delta=round((r['count']-old)*100/old,1) if old else None
            lines.append(f"{r['label']}: {old} → {r['count']} JP"+(f" ({delta:+.1f}%)" if delta is not None else ' (chưa có mẫu số so sánh)'))
        answer='; '.join(lines)+'. Năm 2025 là dữ liệu synthetic/tái dựng; không suy ra tăng trưởng toàn thị trường.'
        evidence=[{'metric':'industry_distribution_comparison','value':{'2025':a.get('industry_distribution'), '2026':b.get('industry_distribution')},'unit':'distinct_jobs','source':'Dashboard Analytics/MySQL','filters':filters}]
    else:
        requested=re.search(r'top\s*(\d+)',query);limit=min(10,max(1,int(requested[1]))) if requested else 3
        selected=sorted(items,key=lambda r:(-r['demand_count'],r['skill_id']))[:limit] if any(x in query for x in ['dang can','yeu cau','pho bien','xuat hien','nhu cau']) and 'thieu' not in query else items[:limit]
        answer='\n'.join(f"{r['skill']} ({r['skill_type']}): Demand {r['demand']}%, Supply {r['supply'] if r['supply'] is not None else 'chưa có'}%, Gap {r['gap'] if r['gap'] is not None else 'chưa có'} điểm %." for r in selected) if selected else 'Chưa có dữ liệu kỹ năng hợp lệ cho bộ lọc này.'
        if not ranking_question and any(x in query for x in ['demand','supply','gap','ky nang']):
            answer='Chưa xác định được kỹ năng cụ thể trong danh mục. Bạn hãy ghi đúng tên kỹ năng hoặc hỏi Top kỹ năng theo ngành.';selected=[]
        evidence=[{'metric':'ranked_skills','value':selected,'unit':'percentage_points','source':'Dashboard Analytics/MySQL','filters':filters}]
    if obj.get('is_reconstructed') or filters['period'].startswith('2025'):limitations.append('Năm 2025 là dữ liệu synthetic/tái dựng, không phải crawler thực tế.')
    enrich=obj.get('skill_enrichment',{})
    if enrich.get('has_simulated_links'):limitations.append('Thống kê gồm kỹ năng bổ sung theo kịch bản; không phải toàn bộ đã xác minh từ JD/CV gốc.')
    if enrich.get('includes_unvalidated_q3') or obj.get('status')=='CLEANED_PREVIEW':limitations.append('Q3 đã làm sạch nhưng chưa kiểm định/Published.')
    if filters['location']!='all':limitations.append('Địa bàn CV 2026 là PROPOSED_ESTIMATE, không phải cư trú đã xác minh.')
    if not answer.startswith(filters['period']):answer=f"{filters['period']} · {filters['industry'] or 'Tất cả ngành'} · {filters['location']} · {filters['skill_type']}"+(f" · {filters['position_name']}" if filters.get('position_name') else '')+'\n'+answer
    llm_ms=0;llm_status='not_needed'
    if any(x in query for x in ['tai sao','vi sao','nen hoc','tu van']):
        extra,llm_ms,llm_status=select_explanation('gap' if 'sao' in query else 'learn',time.perf_counter()-start)
        if extra and extra not in answer:answer+=' '+extra
    answer+='\n'+ ' '.join(limitations) if limitations else ''
    return {'answer':answer,'data_status':'available' if items or obj['kpi']['total_jobs'] else 'insufficient','evidence':evidence,'limitations':limitations,'resolved_context':resolved,'data_version':rev,'ai_engine':'Live Analytics + Groq validated explanation' if llm_status=='groq_validated_choice' else 'Live Analytics — verified deterministic fallback','attachments':[],'documents':[],'timings':{'data_version_ms':round(version_ms,2),'analytics_ms':round(db_ms,2),'llm_ms':llm_ms,'llm_status':llm_status,'cache_hit':hit,'total_ms':round((time.perf_counter()-start)*1000,2)}}
