"""Continue frozen V4. SELECT/GET only; no RAW, Q3/Q4/ALL/2025 processing."""
import json,gzip,hashlib,csv,collections,copy,urllib.request,urllib.parse,importlib.util
from pathlib import Path
from fractions import Fraction
ROOT=Path(__file__).resolve().parents[1];OLD=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v4';OUT=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v5'
def module(p,n):
 s=importlib.util.spec_from_file_location(n,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
v=module(ROOT/'verification/prepare_clean_cv_q2_v4.py','reuse_v4_cv');a=v.a
def read(n,base=OLD):return json.loads((base/n).read_text(encoding='utf8'))
def write(n,x):(OUT/n).write_text(json.dumps(x,ensure_ascii=False,indent=2,default=a.encode),encoding='utf8')
def csvwrite(n,rows,fields=None):
 with (OUT/n).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields or list(rows[0]));w.writeheader();w.writerows(rows)
def main():
 OUT.mkdir(exist_ok=True);(OUT/'private_backup').mkdir(exist_ok=True);checks=[]
 def ck(n,x):checks.append({'test':n,'passed':bool(x)});assert x,n
 package=read('review_package.json')
 for name,sha in package['files_sha256'].items():ck('Giữ nguyên tệp V4 '+name,hashlib.sha256((OLD/name).read_bytes()).hexdigest()==sha)
 refs=read('source_references.json');source=ROOT/'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/database/clean_resumes_500.json';alloc=ROOT/'reports/SkillLed_LAB_CV_Province_Manifest_2026_V8.csv';canonpath=ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py';allowpath=ROOT/'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/llm_extraction/allowed_skills.json'
 for name,path in [('clean_file_sha256',source),('manifest_sha256',alloc),('canonical_module_sha256',canonpath),('whitelist_sha256',allowpath)]:ck('Nguồn nền V4 còn hợp lệ '+name,hashlib.sha256(path.read_bytes()).hexdigest()==refs[name])
 inventory=read('workers_q2_inventory.json');ids={r['worker_id'] for r in inventory};protected={r['worker_id'] for r in read('protected_cvs.json')};idlist=','.join(map(str,sorted(ids)))
 ck('Kế thừa đúng 500 CV Q2',len(ids)==len(inventory)==500 and all(x['period']=='2026_Q2' for x in inventory))
 # Validate only current Q2 cohorts and shared catalogs against V4; do not rerun V4.
 queries={
 'workers':f'SELECT * FROM workers WHERE worker_id IN ({idlist}) ORDER BY worker_id',
 'worker_skills':f'SELECT * FROM worker_skills WHERE worker_id IN ({idlist}) ORDER BY worker_id,skill_id',
 'worker_recommendations':f'SELECT * FROM worker_recommendations WHERE worker_id IN ({idlist}) ORDER BY recommendation_id',
 'reporting_datasets':"SELECT * FROM reporting_datasets WHERE dataset_id='2026_Q2' ORDER BY dataset_id",
 'crawler_batches':"SELECT * FROM crawler_batches WHERE period_code='2026_Q2' ORDER BY id"}
 schema=read('snapshot_manifest.json')
 # Empty recommendation tables were verified in V4. Inspect PK from that schema.
 pk=[x['COLUMN_NAME'] for x in schema['schema']['worker_recommendations'] if x['COLUMN_KEY']=='PRI'];queries['worker_recommendations']=f'SELECT * FROM worker_recommendations WHERE worker_id IN ({idlist}) ORDER BY '+','.join(pk)
 for name in ['skills','skill_aliases','skill_types','industries','provinces']:queries[name]=schema['tables'][name]['query']
 receipts={};live={};db=a.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   for name,sql in queries.items():
    c.execute(sql);rows=c.fetchall();baseline=v.tab(name)
    if name in ('workers','worker_skills','worker_recommendations'):baseline=[r for r in baseline if r['worker_id'] in ids]
    if name=='reporting_datasets':baseline=[r for r in baseline if r['dataset_id']=='2026_Q2']
    if name=='crawler_batches':baseline=[r for r in baseline if r['period_code']=='2026_Q2']
    same=a.digest(rows)==a.digest(baseline);ck('SELECT Q2/catalog khớp V4 '+name,same);data=a.canonical_json(rows).encode('utf8');path=OUT/'private_backup'/(name+'.json.gz');path.write_bytes(gzip.compress(data,mtime=0));receipts[name]={'query':sql,'count':len(rows),'data_sha256':hashlib.sha256(data).hexdigest(),'file_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'path':str(path),'matches_v4':same};live[name]=rows
   # Integrity only for protected Q2 JP; no extraction or JP plan work.
   jpbase=ROOT/'outputs/source_verified_hard_tool_20261128_v3';jpids=json.loads((jpbase/'protection_union.json').read_text(encoding='utf8'))['excluded_union'];jlist=','.join(map(str,jpids))
   for name,order in [('jobs','job_id'),('job_skills','job_id,skill_id')]:
    c.execute(f'SELECT * FROM {name} WHERE job_id IN ({jlist}) ORDER BY {order}');rows=c.fetchall();baseline=[r for r in json.loads(gzip.decompress((jpbase/'private_backup'/(name+'.json.gz')).read_bytes())) if r['job_id'] in jpids];ck('JP bảo vệ chỉ kiểm tra toàn vẹn '+name,a.digest(rows)==a.digest(baseline))
 finally:db.rollback();db.close()
 write('reuse_v4_validation.json',{'mode':'READ ONLY / Q2 only','baseline_package_sha256':hashlib.sha256((OLD/'review_package.json').read_bytes()).hexdigest(),'tables':receipts,'raw_read':False,'other_periods_processed':False,'production_mutations':0})
 # Reuse ranks; refresh only Q2 Dashboard visibility to reject stale/hidden IDs.
 display=module(ROOT/'verification/capture_dashboard_skill_baseline_2026.py','display_only_v5');eligible=[];api_receipts=[];(OUT/'baseline_api').mkdir(exist_ok=True)
 for ind,indid in [('IT',1),('tourism',2),('logistics',3),('economics',4)]:
  url='http://127.0.0.1:8000/api/dashboard/analytics?'+urllib.parse.urlencode({'period':'2026_Q2','location_id':'all','industry':ind,'skill_type':'ALL'})
  with urllib.request.urlopen(url,timeout=60) as r:data=r.read()
  path=OUT/'baseline_api'/(ind+'.json.gz');path.write_bytes(gzip.compress(data,mtime=0));api_receipts.append({'url':url,'sha256':hashlib.sha256(data).hexdigest(),'file':str(path)})
  eligible.extend([{**r,'industry_id':indid} for r in display.displayed(json.loads(data),ind) if r['skill_type'] in ('HARD','TOOL')])
 base=read('eligible_baseline.json');signature=lambda e:(e['industry_id'],e['skill_id'],e['skill_type'],e['skill'],e['demand_count'],e['demand_denom'],e['supply_count'],e['supply_denom'])
 ck('Tập hiển thị và baseline Q2 còn khớp V4',{signature(x) for x in eligible}=={signature(x) for x in base});write('api_receipts.json',api_receipts)
 normalizer=module(canonpath,'canonical_v5');key=normalizer.canonical_skill_key;skills={s['skill_id']:s for s in live['skills']};typemap={s['skill_type_id']:s['type_code'] for s in live['skill_types']}
 aliases=collections.defaultdict(set)
 for s in skills.values():aliases[key(s['skill_name'])].add(key(s['skill_name']))
 for x in live['skill_aliases']:aliases[key(x['alias_text'])].add(key(skills[x['skill_id']]['skill_name']))
 clean={int(x['cv_id']):x for x in json.loads(source.read_text(encoding='utf8'))};byid={x['worker_id']:x for x in inventory};allowed={(e['industry_id'],e['skill_id'],e['skill_type']) for e in eligible};existing=collections.defaultdict(set)
 for x in live['worker_skills']:existing[x['worker_id']].add(key(skills[x['skill_id']]['skill_name']))
 classified=[];verified=[];rejected=[]
 for i,x in enumerate(read('simulated_cv_links.json'),1):
  wid=x['worker_id'];sid=x['skill_id'];canonical=key(skills[sid]['skill_name']);row={**x,'v4_row':i,'classification':'','evidence_field':'','evidence_value':'','current_link_status':'MISSING','reason':''}
  if wid not in ids or wid in protected or x['period']!='2026_Q2' or x['industry_id']!=byid[wid]['industry_id'] or (x['industry_id'],sid,x['type']) not in allowed:
   row.update(classification='REJECTED',reason='Sai phạm vi, tập bảo vệ hoặc kỹ năng không đủ điều kiện');rejected.append(row)
  elif canonical in existing[wid]:row.update(classification='EXISTING_LINK',current_link_status='EXISTS',reason='Đã có canonical trên CV; không INSERT')
  else:
   evidence=[]
   for field in ('skills','skills_detail'):
    labels=clean[wid].get(field,[])
    for value in labels:
     label=value.get('skill_name','') if isinstance(value,dict) else value;k=key(label)
     if k==canonical or aliases.get(k)=={canonical}:evidence.append((field,label))
   if evidence:
    field,label=evidence[0];row.update(classification='VERIFIED_MISSING_LINK',evidence_field=f'clean_resumes_500.json[cv_id={wid}].{field}',evidence_value=label,reason='Có nhãn kỹ năng rõ ràng trong nguồn CV sạch đã xác minh mapping');verified.append(row)
   else:row.update(classification='SIMULATED_ADDITION',reason='Không có bằng chứng kỹ năng mới trong hồ sơ sạch hiện có; chỉ so sánh mục tiêu')
  row['production_allowed']=row['classification']=='VERIFIED_MISSING_LINK';classified.append(row)
  ck('Phân loại đúng bằng chứng dòng V4 '+str(i),row['classification'] in ('EXISTING_LINK','VERIFIED_MISSING_LINK','SIMULATED_ADDITION','REJECTED') and (row['production_allowed']==bool(row['evidence_value'])))
 ck('Đủ 1550 dòng V4, không phân bổ lại',len(classified)==1550 and [x['worker_id'] for x in classified]==[x['worker_id'] for x in read('simulated_cv_links.json')])
 ck('Không trùng canonical trong đề xuất',len({(r['worker_id'],r['canonical']) for r in classified})==len(classified))
 ck('Không chạm 20 CV bảo vệ',not(protected&{r['worker_id'] for r in classified}))
 ck('Không thêm loại khác',all(r['type'] in ('HARD','TOOL') for r in classified))
 ck('Không có liên kết thật mới trong nguồn không đổi',len(verified)==0)
 targets=copy.deepcopy(read('targets_v4.json'));progress=[]
 for t in targets:
  rows=[r for r in classified if r['industry_id']==t['industry_id'] and r['skill_id']==t['skill_id']];vc=len({r['worker_id'] for r in rows if r['classification']=='VERIFIED_MISSING_LINK'});sc=len({r['worker_id'] for r in rows if r['classification']=='SIMULATED_ADDITION'});t.update(verified_selected=vc,simulated_links=sc,verified_shortfall=max(0,t['min_links']-vc),actual_target_status='NOT_MET_FROM_CURRENT_EVIDENCE' if vc<t['min_links'] else 'MET_FROM_EVIDENCE',scenario_target_status='SCENARIO_ONLY_WITHIN_RANGE' if t['min_links']<=vc+sc<=t['max_links'] else 'SCENARIO_OUTSIDE_RANGE')
  ck('Số nguyên và trần kịch bản '+str(t['industry_id'])+'/'+str(t['skill_id']),vc+sc<=t['max_links'] and t['supply_count']+vc+sc<=t['cv_denom'])
  progress.append({k:t[k] for k in ['industry_id','period','skill_id','skill','type','group','supply_count','cv_denom','min_links','max_links','verified_selected','simulated_links','verified_shortfall','actual_target_status','scenario_target_status']})
 for name in ['workers_q2_inventory.json','protected_cvs.json','cleaned_mapping.json','source_references.json','clean_label_audit.json']:(OUT/name).write_bytes((OLD/name).read_bytes())
 # Existing rows are reported separately, not inserted into the 1550-row denominator.
 existing_report=[{**x,'classification':'EXISTING_LINK'} for x in read('existing_links_audit.json')];write('existing_links_audit.json',existing_report)
 excluded=[{**x,'classification':'REJECTED','reason':'Không thuộc tập HARD/TOOL hiển thị hợp lệ Q2'} for x in read('clean_label_audit.json') if x['status']!='EXISTING_CANONICAL_KEEP']
 write('classified_1550.json',classified);write('verified_cv_links.json',verified);write('rejected_1550.json',rejected);write('excluded_clean_labels.json',excluded);write('simulated_cv_links.json',[r for r in classified if r['classification']=='SIMULATED_ADDITION']);write('targets_v5.json',targets);write('actual_target_progress.json',progress)
 csvwrite('classified_1550.csv',classified);csvwrite('verified_cv_links.csv',verified,fields=list(classified[0]));csvwrite('rejected_1550.csv',rejected,fields=list(classified[0]));csvwrite('actual_target_progress.csv',progress);csvwrite('excluded_clean_labels.csv',excluded)
 (OUT/'proposed_cv_SQL_REVIEW_ONLY.sql').write_text('-- NO EXECUTABLE DML. VERIFIED_MISSING_LINK count = 0.\n-- 1550 SIMULATED_ADDITION rows are not authorized Production skills.\n',encoding='utf8');(OUT/'rollback_cv_SQL_REVIEW_ONLY.sql').write_text('-- NO OPERATION. No Production change proposed or executed.\n',encoding='utf8')
 summary={**read('summary_v4.json'),'version':'V5','scope':'2026_Q2 ONLY','classification_counts_1550':dict(collections.Counter(r['classification'] for r in classified)),'existing_links_separate':len(existing_report),'rejected_clean_labels_separate':len(excluded),'verified_missing':len(verified),'verified_selected':len(verified),'production_write_candidates':len(verified),'actual_target_status':'NOT_MET_FROM_CURRENT_EVIDENCE','scenario_status':'SEPARATE_OFFLINE_SCENARIO_ONLY','reused_v4':True,'actual_shortfall_rows':sum(t['verified_shortfall']>0 for t in targets)}
 write('summary_v5.json',summary);write('tests_v5.json',{'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'checks':checks,'actual_supply_target_pass':False,'actual_target_status':'NOT_MET_FROM_CURRENT_EVIDENCE','production_mutations':0,'note':'PASS là bất biến, kiểm tra đọc dữ liệu và phân loại, không phải đạt mục tiêu Supply thật.'})
 write('pending_tasks.json',{'Q2_CV':'PENDING APPROVAL — nghiệm thu V5; 0 liên kết có chứng cứ mới','Q3':'TODO — chờ người dùng yêu cầu tiếp tục; không thực hiện','Q4':'TODO — không thực hiện','2026_ALL':'TODO — chờ người dùng yêu cầu tiếp tục; không thực hiện','2025':'BẢO VỆ — không thực hiện','JP_V3':'PENDING APPROVAL — không thay đổi hoặc thực thi','JP_LOW_SKILL_INVESTIGATION':'TẠM DỪNG theo yêu cầu trước; không mở lại'})
 print(json.dumps({'classification':summary['classification_counts_1550'],'actual_target_status':summary['actual_target_status'],'checks_passed':len(checks),'reused_v4':True},ensure_ascii=False))
if __name__=='__main__':main()
