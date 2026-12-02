"""Q2 CLEANED CV review only. No cvs_raw reads, production DML or apply mode."""
import json,gzip,hashlib,csv,collections,importlib.util,re,math,copy,urllib.request,urllib.parse,datetime
from pathlib import Path
from fractions import Fraction
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v4'
def module(path,name):
 spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
a=module(ROOT/'verification/prepare_jobsraw_enrichment_review_2026.py','readonly_cv_auditor')
TABLES=['workers','worker_skills','skills','skill_aliases','skill_types','reporting_datasets','industries','positions','provinces','crawler_batches','worker_recommendations','worker_recommendation_skills']
def write(n,v):(OUT/n).write_text(json.dumps(v,ensure_ascii=False,indent=2,default=a.encode),encoding='utf8')
def csvwrite(n,rows,fields=None):
 with (OUT/n).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields or list(rows[0]));w.writeheader();w.writerows(rows)
def tab(n):return json.loads(gzip.decompress((OUT/'private_backup'/(n+'.json.gz')).read_bytes()))
def snapshot():
 (OUT/'private_backup').mkdir(parents=True,exist_ok=True)
 if (OUT/'snapshot_manifest.json').exists():return
 db=a.connect();manifest={'database':'skill_intelligence','mode':'CONSISTENT READ ONLY; no RAW tables selected','tables':{},'schema':{}}
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');c.execute('SELECT DATABASE() db,@@hostname hostname,@@port port,VERSION() version');manifest['server']=c.fetchone()
   for name in TABLES:
    c.execute('SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s ORDER BY ORDINAL_POSITION',(name,));cols=c.fetchall();manifest['schema'][name]=cols
    keys=[x['COLUMN_NAME'] for x in cols if x['COLUMN_KEY']=='PRI'];query='SELECT * FROM `'+name+'` ORDER BY '+','.join('`'+k+'`' for k in keys)
    c.execute(query);rows=c.fetchall();data=a.canonical_json(rows).encode('utf8');path=OUT/'private_backup'/(name+'.json.gz');path.write_bytes(gzip.compress(data,mtime=0));manifest['tables'][name]={'count':len(rows),'query':query,'data_sha256':hashlib.sha256(data).hexdigest(),'file_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'path':str(path)}
 finally:db.rollback();db.close()
 write('snapshot_manifest.json',manifest)
def prepare():
 snapshot();norm=module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','cv_norm_v4');key=norm.canonical_skill_key
 manifest_path=ROOT/'reports/SkillLed_LAB_CV_Province_Manifest_2026_V8.csv'
 manifest_sha=hashlib.sha256(manifest_path.read_bytes()).hexdigest();assert manifest_sha=='cd243a5696fabb0b0686d77ad8a5a9882ae773efed5150403decbec098a21bf2'
 allocations=list(csv.DictReader(manifest_path.open(encoding='utf-8-sig')));allocation={int(x['worker_id']):x for x in allocations if x['quarter']=='2026_Q2'}
 workers={x['worker_id']:x for x in tab('workers')};cohort={i:workers[i] for i in allocation if i in workers};assert len(cohort)==500 and len(allocation)==500, 'Cohort differs from 500; stop before proposal'
 source_path=ROOT/'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/database/clean_resumes_500.json';source=json.loads(source_path.read_text(encoding='utf8'));clean={int(x['cv_id']):x for x in source};assert set(clean)==set(cohort)
 # The existing clean importer assigns worker_id=cv_id explicitly. Compare fields as well.
 importer=ROOT/'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/llm_extraction/execute_clean_pipeline.py'
 code=importer.read_text(encoding='utf8');assert 'cid = cv["cv_id"]' in code and 'worker_id, full_name, experience_years' in code
 indcodes={'IT':1,'tourism':2,'logistics':3,'economics':4};reverse={v:k for k,v in indcodes.items()};manifest_codes={'IT':1,'TOURISM':2,'LOGISTICS':3,'ACCOUNTING':4}
 provinces={x['province_id']:x['province_name'] for x in tab('provinces')}
 match=[]
 for wid,w in cohort.items():
  cl=clean[wid];al=allocation[wid]
  assert w['is_active']==1 and int(al['province_id_proposed'])==w['province_id']
  assert cl['industry_id']==manifest_codes[al['industry']]
  exp=w['experience_years'];exp=exp['$decimal'] if isinstance(exp,dict) else exp
  assert float(exp)==float(cl['experience_years']) and w['school_name']==cl['education_school'] and w['major']==cl['education_major'] and w['education_level_id']==cl['education_level_rank']+1
  assert w['full_name']==f'Ứng viên #{wid:03d}'
  match.append({'worker_id':wid,'period':'2026_Q2','industry_id':cl['industry_id'],'industry':reverse[cl['industry_id']],'province_id':w['province_id'],'province':provinces[w['province_id']],'allocation_label':al['allocation_source'],'cleaned_mapping':'EXPLICIT_IMPORT_WORKER_ID_EQUALS_CLEAN_CV_ID + profile fields + TxB manifest','source_clean_sha256':a.digest(cl),'worker_sha256':a.digest(w)})
 write('cleaned_mapping.json',{'manifest_sha256':manifest_sha,'clean_file':str(source_path),'clean_file_sha256':hashlib.sha256(source_path.read_bytes()).hexdigest(),'importer_file':str(importer),'importer_sha256':hashlib.sha256(importer.read_bytes()).hexdigest(),'matched_count':len(match),'raw_required':False,'mapping':match})
 (OUT/'baseline_api').mkdir(exist_ok=True);api=[];receipts=[]
 capture=module(ROOT/'verification/capture_dashboard_skill_baseline_2026.py','cv_display_v4')
 for industry in indcodes:
  params={'period':'2026_Q2','location_id':'all','industry':industry,'skill_type':'ALL'};url='http://127.0.0.1:8000/api/dashboard/analytics?'+urllib.parse.urlencode(params);path=OUT/'baseline_api'/(industry+'.json.gz')
  if not path.exists():
   with urllib.request.urlopen(url,timeout=60) as r:data=r.read()
   path.write_bytes(gzip.compress(data,mtime=0))
  data=gzip.decompress(path.read_bytes());payload=json.loads(data);api.extend([{**r,'industry':industry,'industry_id':indcodes[industry],'period':'2026_Q2'} for r in capture.displayed(payload,industry)])
  receipts.append({'url':url,'file':str(path),'sha256':hashlib.sha256(data).hexdigest()})
 eligible=[x for x in api if x['skill_type'] in ('HARD','TOOL')];write('eligible_baseline.json',eligible);write('api_receipts.json',receipts)
 skills={x['skill_id']:x for x in tab('skills')};types={x['skill_type_id']:x['type_code'] for x in tab('skill_types')};aliases=collections.defaultdict(set)
 for s in skills.values():aliases[key(s['skill_name'])].add(key(s['skill_name']))
 for x in tab('skill_aliases'):aliases[key(x['alias_text'])].add(key(skills[x['skill_id']]['skill_name']))
 existing=collections.defaultdict(set);existing_ids=collections.defaultdict(set)
 for x in tab('worker_skills'):
  if x['worker_id'] in cohort:existing[x['worker_id']].add(key(skills[x['skill_id']]['skill_name']));existing_ids[x['worker_id']].add(x['skill_id'])
 # Whitelist is an ambiguity guard; never retype catalog skills to fit its old classifications.
 allow_path=ROOT/'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/llm_extraction/allowed_skills.json';allow=json.loads(allow_path.read_text(encoding='utf8'));families=collections.defaultdict(set)
 for name,meta in allow.items():
  for label in [name]+meta.get('aliases',[]):families[key(label)].add(key(name))
 def equiv_risk(canonical,others):
  # Shared whitelist buckets are uncertainty guards, never identity merges.
  return any(canonical==other or bool(families[canonical]&families[other]) or canonical in aliases.get(other,set()) or other in aliases.get(canonical,set()) for other in others)
 protected=set(range(1,21));inventory=[];verified=[];rejected=[];targets=[];sim=[]
 for m in match:
  wid=m['worker_id'];counts=collections.Counter(types[skills[s]['skill_type_id']] for s in existing_ids[wid]);inventory.append({**m,'hard_count':counts['HARD'],'tool_count':counts['TOOL'],'existing_skill_ids':sorted(existing_ids[wid]),'existing_canonical':sorted(existing[wid]),'protected':wid in protected,'clean_evidence':'skills / skills_detail from existing clean JSON; workers has basic profile only'})
 used=collections.Counter();simcanon=collections.defaultdict(set)
 for ind in range(1,5):
  ids={wid for wid in cohort if clean[wid]['industry_id']==ind};n=len(ids)
  for typ in ['HARD','TOOL']:
   rows=sorted([e for e in eligible if e['industry_id']==ind and e['skill_type']==typ],key=lambda e:(-Fraction(e['demand_count'],e['demand_denom']),e['skill_id']))
   for rank,e in enumerate(rows,1):
    group='TOP10' if rank<=10 else 'BOTTOM10' if rank>max(10,len(rows)-10) else 'MIDDLE';sid=e['skill_id'];canonical=key(skills[sid]['skill_name']);d=Fraction(e['demand_count'],e['demand_denom']);span=(5,10) if d>Fraction(1,2) else (10,15) if typ=='HARD' and group=='MIDDLE' else (5,10) if typ=='HARD' else (5,8) if group=='TOP10' else (5,10) if group=='MIDDLE' else (3,7)
    current={wid for wid in ids if sid in existing_ids[wid]};sc=len(current);assert sc==e['supply_count'] and n==e['supply_denom'],('Clean/API mismatch',ind,sid,sc,e['supply_count'],n,e['supply_denom'])
    low=min(n-sc,math.ceil(Fraction(n*span[0],100)));high=min(n-sc,math.floor(Fraction(n*span[1],100)));desired=min(high,math.ceil(Fraction(n*(span[0]+span[1]),200))) if high>=low else 0
    real=[]
    for wid in sorted(ids-protected):
     if equiv_risk(canonical,existing[wid]):continue
     labels=clean[wid].get('skills',[])+[s.get('skill_name','') for s in clean[wid].get('skills_detail',[])]
     for label in labels:
      k=key(label);matches=aliases.get(k,set())
      if k==canonical or matches=={canonical}:
       # Use explicit extracted skill labels only; no inference from major/position.
       real.append({'worker_id':wid,'skill_id':sid,'skill':e['skill'],'type':typ,'industry_id':ind,'period':'2026_Q2','canonical':canonical,'evidence_status':'CLEAN_VERIFIED_MISSING_LINK','evidence_field':'clean_resumes_500.json.skills / skills_detail','evidence_label':label,'clean_cv_id':wid,'clean_record_sha256':a.digest(clean[wid]),'selected':False});break
      elif canonical in matches:
       rejected.append({'worker_id':wid,'skill_id':sid,'skill':e['skill'],'reason':'AMBIGUOUS_ALIAS','clean_label':label})
    picked=real[:desired]
    for x in picked:x['selected']=True
    verified.extend(real)
    realids={x['worker_id'] for x in picked}
    available=[wid for wid in ids-protected-realids if not equiv_risk(canonical,existing[wid]|simcanon[wid])]
    # Balanced, deterministic offline scenario. These are NOT evidence-backed abilities.
    available.sort(key=lambda wid:(used[wid],hashlib.sha256(f'CV_Q2_V4:{ind}:{sid}:{wid}'.encode()).hexdigest(),wid))
    needed=max(0,desired-len(picked));selected_sim=available[:needed]
    for wid in selected_sim:
     sim.append({'worker_id':wid,'period':'2026_Q2','industry_id':ind,'province_id':cohort[wid]['province_id'],'skill_id':sid,'skill':e['skill'],'type':typ,'canonical':canonical,'group':group,'evidence_status':'SIMULATED_ADDITION','evidence':'Không có chứng cứ kỹ năng mới trong thông tin CV sạch; chỉ kịch bản mục tiêu','production_allowed':False});used[wid]+=1;simcanon[wid].add(canonical)
    targets.append({'industry_id':ind,'industry':reverse[ind],'period':'2026_Q2','type':typ,'skill_id':sid,'skill':e['skill'],'canonical':canonical,'rank':rank,'group':group,'demand_count':e['demand_count'],'jp_denom':e['demand_denom'],'supply_count':sc,'cv_denom':n,'pp_min':span[0],'pp_max':span[1],'min_links':low,'max_links':high,'desired_links':desired,'verified_available':len(real),'verified_selected':len(picked),'simulated_links':len(selected_sim),'verified_shortfall':max(0,low-len(picked)),'scenario_shortfall':max(0,low-len(picked)-len(selected_sim)),'discrete_interval_feasible':high>=low,'unavailable_protected_or_existing':n-len(available)-len(realids),'evidence_status':'CLEAN_VERIFIED' if picked else 'NO_NEW_CLEAN_EVIDENCE'})
 label_audit=[];existing_audit=[]
 for wid in sorted(cohort):
  ind=clean[wid]['industry_id'];labels=sorted(set(clean[wid].get('skills',[])+[s.get('skill_name','') for s in clean[wid].get('skills_detail',[])]));clean_keys=set()
  for label in labels:
   k=key(label);matches=aliases.get(k,set());clean_keys.add(k)
   if len(matches)==1:clean_keys.update(matches)
   options=[e for e in eligible if e['industry_id']==ind and (key(skills[e['skill_id']]['skill_name'])==k or matches=={key(skills[e['skill_id']]['skill_name'])})]
   status='EXISTING_CANONICAL_KEEP' if k in existing[wid] or bool(matches&existing[wid]) else 'CLEAN_LABEL_NOT_ELIGIBLE_Q2_HARD_TOOL' if not options else 'PROTECTED_CV' if wid in protected else 'ALIAS_REVIEW_NEEDED'
   label_audit.append({'worker_id':wid,'industry_id':ind,'clean_label':label,'canonical':k,'status':status,'eligible_skill_ids':';'.join(str(e['skill_id']) for e in options),'ambiguous_alias':len(matches)>1})
  for sid in sorted(existing_ids[wid]):
   existing_audit.append({'worker_id':wid,'skill_id':sid,'skill':skills[sid]['skill_name'],'type':types[skills[sid]['skill_type_id']],'status':'EXISTING_CLEAN_CONFIRMED' if key(skills[sid]['skill_name']) in clean_keys else 'EXISTING_LINK_KEEP_UNCHANGED_NOT_REVERIFIED','production_change':False})
 write('clean_label_audit.json',label_audit);csvwrite('clean_label_audit.csv',label_audit);write('existing_links_audit.json',existing_audit);csvwrite('existing_links_audit.csv',existing_audit)
 write('workers_q2_inventory.json',inventory);csvwrite('workers_q2_inventory.csv',[{**x,'existing_skill_ids':';'.join(map(str,x['existing_skill_ids'])),'existing_canonical':';'.join(x['existing_canonical'])} for x in inventory]);write('targets_v4.json',targets);write('verified_cv_links.json',verified);write('simulated_cv_links.json',sim);write('rejected_aliases.json',rejected)
 csvwrite('verified_cv_links.csv',verified,fields=list(verified[0]) if verified else ['worker_id','skill_id','evidence_status','evidence_label']);csvwrite('simulated_cv_links.csv',sim);csvwrite('targets_v4.csv',targets)
 write('protected_cvs.json',[x for x in inventory if x['protected']])
 summary={'status':'PENDING APPROVAL','workers_q2':len(cohort),'industry_counts':dict(collections.Counter(x['industry'] for x in inventory)),'eligible_skills':len(targets),'verified_missing':len(verified),'verified_selected':sum(x['selected'] for x in verified),'simulation_links':len(sim),'simulation_workers':len({x['worker_id'] for x in sim}),'verified_shortfall_rows':sum(x['verified_shortfall']>0 for x in targets),'scenario_shortfall_rows':sum(x['scenario_shortfall']>0 for x in targets),'raw_fk_required':False,'protected_cvs':len(protected),'production_mutations':0,'prior_jp_package':'PENDING APPROVAL unchanged; no JP proposal executed'}
 write('summary_v4.json',summary);write('source_references.json',{'whitelist_sha256':hashlib.sha256(allow_path.read_bytes()).hexdigest(),'canonical_module_sha256':hashlib.sha256((ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py').read_bytes()).hexdigest(),'clean_file_sha256':hashlib.sha256(source_path.read_bytes()).hexdigest(),'manifest_sha256':manifest_sha})
 print(json.dumps(summary,ensure_ascii=False))
if __name__=='__main__':prepare()
