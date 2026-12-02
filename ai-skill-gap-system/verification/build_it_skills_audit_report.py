"""Offline analysis of SELECT/GET evidence. Does not connect to MySQL."""
from pathlib import Path
from collections import Counter, defaultdict
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import json
import re
import sys
import unicodedata

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/it_skills_2025_2026_comparison'
def read(name):return json.loads((OUT/name).read_text(encoding='utf-8'))
def save(name,obj):(OUT/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2,default=str),encoding='utf-8')
def norm(s):return re.sub(r'\s+',' ',unicodedata.normalize('NFKC',str(s or '')).casefold()).strip()
def pct(x):return float(Decimal(str(x)).quantize(Decimal('0.1'),rounding=ROUND_HALF_UP))
inv=read('inventory.json');apis=read('api_it_all_types.json');hits=read('source_hits.json')
catalog={s['skill_id']:s for s in inv['catalog']};jobs={s['job_id']:s for s in inv['jobs']};workers={s['worker_id']:s for s in inv['workers']}
aliases=defaultdict(list)
for a in inv['aliases']:aliases[a['skill_id']].append(a['alias_text'])
PERIODS=['2026_Q2','2026_Q3','2026_ALL']
batch={'2026_Q2':'BATCH_2026_Q2_VERIFIED','2026_Q3':'BATCH_2026_Q3_RAW'}
category={1:'Information Technology',2:'Tourism & Services',3:'Logistics',4:'Economics'}
def w_ind(w):
    ind=next((i for i,c in category.items() if c==w['category']),None)
    return ind if ind is not None and w['target_industry'] in (None,ind) else None
def j_ok(j,p):
    if j['status']!='active':return False
    if p=='2026_ALL':return j_ok(j,'2026_Q2') or j_ok(j,'2026_Q3') or any(b['batch_code']==j['batch_id'] and b['period_code'] in ['2026_Q1','2026_Q4'] and b['quality_gate_passed']==1 and b['published_to_dashboard']==1 and any(d['dataset_id']==b['period_code'] and d['is_published']==1 for d in inv['datasets']) for b in inv['batches'])
    return j['batch_id']==batch[p] and (p!='2026_Q3' or j['llm_processed']==1)
def w_ok(w,p):
    if w['is_active']!=1 or w['llm_processed']!=1 or w_ind(w) is None:return False
    if p=='2026_ALL':return w_ok(w,'2026_Q2') or w_ok(w,'2026_Q3')
    return w['batch_id']==batch[p] or (w['batch_id'] is None and (w['worker_id']<=500 if p=='2026_Q2' else 501<=w['worker_id']<=1500))
cohorts={p:{'jobs':{j for j,r in jobs.items() if j_ok(r,p)},'workers':{w for w,r in workers.items() if w_ok(r,p)}} for p in PERIODS}
it={p:{'jobs':{j for j in cohorts[p]['jobs'] if jobs[j]['industry_id']==1},'workers':{w for w in cohorts[p]['workers'] if w_ind(workers[w])==1}} for p in PERIODS}
jlinks=defaultdict(list);wlinks=defaultdict(list)
for l in inv['job_links']:jlinks[l['skill_id']].append(l)
for l in inv['worker_links']:wlinks[l['skill_id']].append(l)
metrics={};errors=[];all_rows=[]
for p in PERIODS:
    api={s['skill_id']:s for s in apis[p]['industries_detail']['IT']['skills']}
    ready=apis[p]['industries_detail']['IT']['has_survey_data']
    metrics[p]={}
    for sid in set(jlinks)|set(wlinks):
        jl=[l for l in jlinks[sid] if l['job_id'] in it[p]['jobs']];wl=[l for l in wlinks[sid] if l['worker_id'] in it[p]['workers']]
        if not jl and not wl:continue
        accepted={l['job_id'] for l in jl if l['source'] in ['explicit','SCENARIO_SIMULATED_JP']}
        supply={l['worker_id'] for l in wl}
        explicit={l['job_id'] for l in jl if l['source']=='explicit'}
        simj={l['job_id'] for l in jl if l['source']=='SCENARIO_SIMULATED_JP'}
        simw={l['worker_id'] for l in wl if l['extraction_source']=='SIMULATED_ADDITION'}
        dp=pct(len(accepted)*100/len(it[p]['jobs']));sp=pct(len(supply)*100/len(it[p]['workers'])) if ready else None;gp=pct(dp-sp) if sp is not None else None
        row={'period':p,**catalog[sid],'job_ids':sorted(accepted),'worker_ids':sorted(supply),'jd_count':len(accepted),'cv_count':len(supply),'jd_denom':len(it[p]['jobs']),'cv_denom':len(it[p]['workers']),'demand':dp,'supply':sp,'gap':gp,'explicit_jd_count':len(explicit),'simulated_jd_count':len(simj),'simulated_cv_count':len(simw),'excluded_jd_by_source':dict(Counter(l['source'] for l in jl if l['source'] not in ['explicit','SCENARIO_SIMULATED_JP'])),'api_visible':sid in api,'default_HARD_visible':sid in api and catalog[sid]['type_code']=='HARD'}
        metrics[p][sid]=row;all_rows.append(row)
        if accepted:
            a=api.get(sid)
            if not a:errors.append({'period':p,'skill_id':sid,'error':'Eligible positive demand missing from API'})
            elif (a['demand_count'],a['supply_count'],a['demand'],a['supply'],a['gap'])!=(row['jd_count'],row['cv_count'],dp,sp,gp):errors.append({'period':p,'skill_id':sid,'error':'metric mismatch'})
        elif sid in api:errors.append({'period':p,'skill_id':sid,'error':'API contains zero-demand skill'})
    if set(api)!={sid for sid,r in metrics[p].items() if r['jd_count']>0}:errors.append({'period':p,'error':'API skill set mismatch'})
save('mysql_metrics_2026.json',all_rows)
save('scope_validation.json',{'cohorts':{p:{'all_jobs':len(cohorts[p]['jobs']),'all_workers':len(cohorts[p]['workers']),'it_jobs':len(it[p]['jobs']),'it_workers':len(it[p]['workers']),'api_positive_IT_skills':len(apis[p]['industries_detail']['IT']['skills'])} for p in PERIODS},'API_vs_SQL_errors':errors,'Q3_validation_warning':'Q3 is a cleaned preview in existing code; crawler_batches quality_gate_passed=0 and published_to_dashboard=0. Do not call it validated/published. No status changes performed.'})

def concept_ids(p,entity,concept):
    valid=it[p]['jobs' if entity=='JP' else 'workers']
    return sorted({h['id'] for h in hits if h['entity']==entity and h['id'] in valid and h['concept']==concept})
GROUPS=[
 ('Machine Learning (AI)',[6527],[375,300],['Machine Learning','AI (not equivalent to ML)'],'ML và AI không tương đương toàn bộ; ML 375 là KNOWLEDGE nên bị ẩn khi chọn HARD.'),
 ('ReactJS & Mobile App',[6529],[18,732],['ReactJS','React Native (separate)','Mobile Development (broader)'],'Nhóm tổng hợp; ReactJS/React Native/Mobile Development cần phân biệt. React Native không có tên/alias chuẩn tương ứng trong danh mục đã đọc.'),
 ('Data Analysis (Phân tích dữ liệu)',[6530,6485],[280,1889],['Data Analysis'],'280 có alias Data Analysis/Phân tích dữ liệu nhưng 6485 cũng có tên Data Analysis; chưa được tự gộp. Các liên kết esco_essential không được tính Demand hiện hành.'),
 ('Cybersecurity & Mạng',[6498],[838,2056,2230],['Cybersecurity','Network Security (narrower)'],'Cybersecurity rộng hơn Network Security; không coi các ID này là alias tương đương hoàn toàn.'),
 ('Python',[6526,6494,6500],[6378,16,373],['Python'],'2025 API gộp DISTINCT ba tên Python; 2026 dùng 6378 và có các mục canonical khác. Không JOIN skill_id ordinal của API 2025 sang skills.'),
 ('IoT & Cảm biến thông minh',[6533],[418,460,1039],['IoT','Embedded Sensors (not equivalent)','Embedded Programming (broader)'],'IoT, cảm biến và lập trình nhúng là các phạm vi liên quan, không đồng nhất. Liên kết IoT ngoài IT cần kiểm tra nguồn.'),
 ('Lập trình vi điều khiển',[6534],[1039,1705],['Microcontroller','Embedded Programming (broader)'],'Embedded systems/lập trình nhúng rộng hơn vi điều khiển; 1705 là tên vai trò nên cần xem xét riêng, không tự dùng thay kỹ năng.'),
 ('JavaScript & TypeScript',[6537,17],[952,953],['JavaScript','TypeScript'],'Hai ngôn ngữ tách riêng trong 2026, không phải hai alias của một ID.'),
 ('Java / Web Enterprise',[6499],[6354,20,56,596,1245],['Java','Spring Boot (separate)','Spring Framework (broader)'],'Java khác Spring Boot/Framework; các phần của nhóm 2025 không tương đương tuyệt đối.')]
comparison=[]
for name,historical_ids,candidates,concepts,note in GROUPS:
    row={'skill_2025':name,'historical_named_catalog_ids':historical_ids,'candidate_ids':candidates,'relation':'RELATED_COMPONENTS_NOT_AUTOMATIC_EQUIVALENTS','explanation':note,'periods':{}}
    for p in PERIODS:
        row['periods'][p]={'canonical_links':[metrics[p][sid] for sid in historical_ids+candidates if sid in metrics[p]],'source_token_evidence':{c:{'JP_IDs':concept_ids(p,'JP',c),'CV_IDs':concept_ids(p,'CV',c)} for c in concepts}}
    comparison.append(row)
save('nine_skill_comparison.json',comparison)

# Catalog name/alias lookup for every historical skill; do not join the API's ordinal IDs.
lookup=defaultdict(set)
for sid,s in catalog.items():
    for t in [s['skill_name']]+aliases[sid]:lookup[norm(t)].add(sid)
hist=[s for s in inv['historical_stats'] if s['reporting_quarter']=='ALL']
histfull=[];type_conflicts=[]
for h in hist:
    ids=sorted(lookup[norm(h['skill_name'])])
    row={**h,'catalog_name_or_alias_candidates':[{**catalog[sid],'matched_aliases':[a for a in aliases[sid] if norm(a)==norm(h['skill_name'])]} for sid in ids],'periods':{p:[metrics[p][sid] for sid in ids if sid in metrics[p]] for p in PERIODS},'methodology':'2025 SYNTHETIC_RECONSTRUCTED_2025; name/alias candidate is not semantic equivalence proof'}
    histfull.append(row)
    for sid in ids:
        if h['skill_type']!=catalog[sid]['type_code']:type_conflicts.append({'skill_2025':h['skill_name'],'skill_id':sid,'historical_type':h['skill_type'],'catalog_type':catalog[sid]['type_code'],'status':'TYPE_CONFLICT_REQUIRES_REVIEW'})
save('all_56_historical_skills_comparison.json',histfull)
allowed=json.loads((ROOT/'backend/core-api-backend/src/data/allowed_skills.json').read_text(encoding='utf-8'))
whitelist_conflicts=[]
for key,meta in allowed.items():
    if isinstance(meta,dict) and 'skill_type' in meta:
        for sid in lookup[norm(key)]:
            if sid in metrics['2026_ALL'] and catalog[sid]['type_code']!=meta['skill_type']:
                whitelist_conflicts.append({'name':key,'skill_id':sid,'catalog_type':catalog[sid]['type_code'],'whitelist_type':meta['skill_type'],'status':'PROJECT_TAXONOMY_CONFLICT_NOT_AUTO_RECLASSIFIED'})
save('type_conflicts.json',{'historical_vs_catalog':type_conflicts,'whitelist_vs_active_2026_catalog':whitelist_conflicts})
focus_ids={sid for group in GROUPS for sid in group[1]+group[2]}
collisions=[{'normalized_alias_or_name':key,'skills':[{'skill_id':sid,'name':catalog[sid]['skill_name'],'type':catalog[sid]['type_code']} for sid in sorted(ids)]} for key,ids in lookup.items() if len(ids)>1 and any(sid in focus_ids or sid in metrics['2026_ALL'] or norm(catalog[sid]['skill_name']) in {norm(h['skill_name']) for h in hist} for sid in ids)]
bad_alias=[a for a in inv['aliases'] if a['skill_id']==18 and 'polymerase' in norm(a['alias_text'])]
save('alias_findings.json',{'collisions':collisions,'clear_cross_domain_alias':bad_alias,'note':'A collision is ambiguity to review, not proof that every use is wrong.'})
duplicates={kind:[{'entity_id':k[0],'skill_id':k[1],'n':n} for k,n in Counter((l['job_id' if kind=='JP' else 'worker_id'],l['skill_id']) for l in inv['job_links' if kind=='JP' else 'worker_links']).items() if n>1] for kind in ['JP','CV']}
save('duplicate_checks.json',duplicates)
hidden=[]
for row in all_rows:
    if not row['api_visible']:
        hidden.append({**row,'reason':'CV_ONLY_OR_ESCO_ONLY_WITHOUT_ACCEPTED_POSITIVE_DEMAND','expected_by_existing_filter':True})
save('mysql_not_on_dashboard.json',hidden)
special=[]
for name in ['FAST','SketchUp','Excel','SAP','MySQL','MS SQL','Kubernetes','Azure','Oracle']:
    primary=[sid for sid,s in catalog.items() if norm(s['skill_name'])==norm(name)]
    for sid in primary:
        row={'name':name,'skill_id':sid,'catalog_type':catalog[sid]['type_code'],'whitelist_type':allowed.get(name,{}).get('skill_type'),'periods':{}}
        for p in PERIODS:
            distribution=[]
            for ind in range(1,5):
                js={l['job_id'] for l in jlinks[sid] if l['job_id'] in cohorts[p]['jobs'] and jobs[l['job_id']]['industry_id']==ind and l['source'] in ['explicit','SCENARIO_SIMULATED_JP']}
                distribution.append({'industry_id':ind,'job_ids':sorted(js),'jd_count':len(js)})
            row['periods'][p]={'it_metric':metrics[p].get(sid),'industry_distribution':distribution,'source_token_JP_IDs':concept_ids(p,'JP',name),'source_token_CV_IDs':concept_ids(p,'CV',name)}
        special.append(row)
save('nine_special_skills.json',special)

canonical_hits=read('canonical_source_hits.json')
lexical=defaultdict(set)
for h in canonical_hits:lexical[(h['entity'],h['skill_id'])].add(h['id'])
support=[];missing=[]
for p in PERIODS:
    for sid in {h['skill_id'] for h in canonical_hits}|set(metrics[p]):
        jtext=lexical[('JP',sid)] & it[p]['jobs'];wtext=lexical[('CV',sid)] & it[p]['workers']
        jl={l['job_id'] for l in jlinks[sid] if l['job_id'] in it[p]['jobs']};wl={l['worker_id'] for l in wlinks[sid] if l['worker_id'] in it[p]['workers']}
        counted=set(metrics[p].get(sid,{}).get('job_ids',[]))
        if not (jtext or wtext or jl or wl):continue
        row={'period':p,'skill_id':sid,'skill_name':catalog[sid]['skill_name'],'token_hit_JP_IDs':sorted(jtext),'token_hit_CV_IDs':sorted(wtext),'linked_JP_without_token_match':sorted(jl-jtext),'linked_CV_without_token_match':sorted(wl-wtext),'token_hit_JP_missing_any_link':sorted(jtext-jl),'token_hit_CV_missing_any_link':sorted(wtext-wl),'token_hit_JP_with_excluded_source_link':sorted((jtext&jl)-counted),'evidence_level':'LEXICAL_MATCH_IS_A_REVIEW_SIGNAL_NOT_SEMANTIC_VERIFICATION'}
        support.append(row)
        if row['token_hit_JP_missing_any_link'] or row['token_hit_CV_missing_any_link'] or row['token_hit_JP_with_excluded_source_link']:missing.append(row)
save('source_support_by_skill.json',support);save('missing_or_excluded_links_review.json',missing)
source_focus=[]
for name,historical_ids,candidates,concepts,note in GROUPS:
    source_focus.append({'skill_2025':name,'concepts':concepts,'periods':{p:{c:{'JP_count':len(concept_ids(p,'JP',c)),'CV_count':len(concept_ids(p,'CV',c)),'JP_IDs':concept_ids(p,'JP',c),'CV_IDs':concept_ids(p,'CV',c)} for c in concepts} for p in PERIODS},'note':note})
save('focus_source_evidence.json',source_focus)

# Verification re-read compares the audited projected columns, not unrelated tables or processes.
if (OUT/'inventory_after.json').exists() and (OUT/'api_it_all_types_after.json').exists():
    after=read('inventory_after.json');api_after=read('api_it_all_types_after.json')
    stable=lambda value:sorted(json.dumps(row,sort_keys=True,ensure_ascii=False,default=str) for row in value)
    preservation={key:stable(rows)==stable(after[key]) for key,rows in inv.items()}
    preservation['API_4_scopes_unchanged']=apis==api_after
    save('preservation.json',{'all_audited_projections_unchanged':all(preservation.values()),'checks':preservation,'scope_note':'SELECT-only comparison of audited columns; not a full database backup/checksum.'})

# Render plain Markdown tables for reading without spreadsheet software.
def cell(x):return str(x if x is not None else 'Chưa có dữ liệu').replace('|','\\|').replace('\n',' ')
def table(headers,rows):return '| '+' | '.join(headers)+' |\n|'+'|'.join(['---']*len(headers))+'|\n'+''.join('| '+' | '.join(cell(v) for v in r)+' |\n' for r in rows)
for p in PERIODS:
    rows=sorted(metrics[p].values(),key=lambda r:(-r['demand'],r['skill_id']))
    text=f'# IT {p} — toàn bộ liên kết trong phạm vi hiện hành\n\n'
    text+='Q3/ALL có phần preview chưa qua Quality Gate và các liên kết mô phỏng đã gắn nhãn. Không gọi toàn bộ các số dưới đây là bằng chứng nguồn đã xác minh.\n\n'
    text+=table(['ID','Kỹ năng','Loại','JD/Tổng JD','CV/Tổng CV','Demand %','Supply %','Gap đpt','JD explicit','JD mô phỏng','CV mô phỏng','Có trên API'],[(r['skill_id'],r['skill_name'],r['type_code'],f"{r['jd_count']}/{r['jd_denom']}",f"{r['cv_count']}/{r['cv_denom']}",r['demand'],r['supply'],r['gap'],r['explicit_jd_count'],r['simulated_jd_count'],r['simulated_cv_count'],r['api_visible']) for r in rows])
    (OUT/(p+'_IT_metrics.md')).write_text(text,encoding='utf-8')
text='# Toàn bộ 56 tên kỹ năng IT năm 2025 trong MySQL\n\nCác giá trị này thuộc nguồn SYNTHETIC_RECONSTRUCTED_2025. API mặc định không hiển thị SOFT/LANGUAGE trong danh sách kỹ năng chuyên môn và gộp ba tên Python bằng DISTINCT. ID trong API 2025 là thứ hạng, không phải canonical ID.\n\n'
def visible_ids(h,period):return ', '.join(str(r['skill_id']) for r in h['periods'][period] if r['api_visible']) or 'Không hiện theo tên/alias này'
text+=table(['Tên','Loại lịch sử','Demand %','Supply %','Gap đpt','Canonical/name/alias candidates','Q2 API IDs','Q3 API IDs','2026 ALL API IDs'],[(h['skill_name'],h['skill_type'],h['demand_pct'],h['supply_pct'],h['gap_pct'],', '.join(str(c['skill_id'])+': '+c['skill_name'] for c in h['catalog_name_or_alias_candidates']),visible_ids(h,'2026_Q2'),visible_ids(h,'2026_Q3'),visible_ids(h,'2026_ALL')) for h in histfull])
(OUT/'2025_IT_full_list.md').write_text(text,encoding='utf-8')
print(json.dumps({'api_sql_errors':len(errors),'historical_names':len(hist),'metric_rows':len(all_rows),'hidden_expected':len(hidden),'type_conflicts_history':len(type_conflicts),'type_conflicts_whitelist':len(whitelist_conflicts),'alias_collisions':len(collisions),'duplicates':{k:len(v) for k,v in duplicates.items()},'scopes':{p:{'jobs':len(it[p]['jobs']),'workers':len(it[p]['workers'])} for p in PERIODS}}))
