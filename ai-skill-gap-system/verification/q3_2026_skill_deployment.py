"""Approved Q3 skill batch: frozen statistics/hashes, no new backups or schema changes."""
import sys,json,hashlib,collections,urllib.request,urllib.parse,math,re,html,datetime,csv
from pathlib import Path
from fractions import Fraction
import deploy_approved_q2_trial as d
ROOT=d.ROOT;OUT=ROOT/'outputs/q3_2026_skills_20261128';INDS={'IT':1,'tourism':2,'logistics':3,'economics':4}
def read(n):return json.loads((OUT/n).read_text(encoding='utf8'))
def write(n,x):(OUT/n).write_text(json.dumps(x,ensure_ascii=False,indent=2,default=d.v.a.encode),encoding='utf8')
def csvwrite(n,rows):
 with (OUT/n).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def api(period,industry=None,kind='ALL',location='all'):
 params={'period':period,'location_id':location,'skill_type':kind}
 if industry:params['industry']=industry
 with urllib.request.urlopen('http://127.0.0.1:8000/api/dashboard/analytics?'+urllib.parse.urlencode(params),timeout=90) as r:return json.load(r)
def connect():
 c=d.v.a.connect()
 with c.cursor() as q:
  q.execute('SELECT DATABASE() db,@@hostname hostname,@@port port,@@server_uuid uuid');x=q.fetchone();assert x['db']=='skill_intelligence' and x['hostname']=='LAPTOP-EOECVQC4' and c.port==3306 and x['uuid']=='e7a2b7e8-f1b9-11f0-9ddc-cc4740d1c8b5'
 return c

def approved_missing():
 path=OUT/'user_confirmed_archive_cleanup.json'
 if not path.exists():return set()
 approval=read(path.name)
 assert approval['user_confirmed'] is True and approval['baseline_file_sha256']==hashlib.sha256((OUT/'baseline_hashes.json').read_bytes()).hexdigest()
 names=set(approval['missing_tables'])
 assert len(names)==25 and all('backup' in n or n.startswith('staging_') for n in names)
 return names
def live_tables(c,missing_for_readonly_audit=()):
 result={};hashes={}
 with c.cursor() as q:
  for table,ref in d.read('snapshot_manifest.json')['tables'].items():
   if table in set(missing_for_readonly_audit)|approved_missing():continue
   q.execute(ref['query']);rows=q.fetchall();hashes[table]={'query':ref['query'],'count':len(rows),'sha256':d.v.a.digest(rows)}
   if table in ['jobs','jobs_raw','workers','worker_skills','job_skills','skills','skill_types','positions','cvs_raw','skill_aliases','crawler_batches','reporting_datasets']:result[table]=rows
 return result,hashes
def freeze():
 OUT.mkdir(exist_ok=True)
 if (OUT/'baseline_hashes.json').exists():raise RuntimeError('Frozen baseline exists; never rebase or increase twice')
 refs=[d.v.V3/'approval_package.json',d.v.V3/'selected_links.json',d.v.V3/'protection_union.json',d.v.V4/'targets_v4.json',d.v.V4/'protected_cvs.json',d.v.V5/'targets_v5.json',d.v.V5/'classified_1550.json',ROOT/'outputs/jp_target_q2_20261128/frozen_demand_plan.json',ROOT/'outputs/jp_target_q2_20261128/jp_target_manifest.json',ROOT/'outputs/jp_target_q2_20261128/BAO_CAO_KET_QUA_JP_TARGET.txt',ROOT/'outputs/jp_target_q2_20261128/metrics_three_modes.csv',ROOT/'outputs/production_q2_deployment_20261128/KET_QUA_PREFLIGHT_VA_DE_XUAT_SCHEMA.txt',ROOT/'outputs/production_q2_deployment_20261128/post_commit_verification.json']
 receipts=[]
 for path in refs:
  data=path.read_bytes();parsed=json.loads(data) if path.suffix=='.json' else data.decode('utf-8-sig');receipts.append({'file':str(path),'sha256':hashlib.sha256(data).hexdigest(),'items':len(parsed)})
 write('method_read_receipts.json',receipts)
 payload={period:{i:api(period,i) for i in INDS} for period in ['2026_Q2','2026_Q3','2026_ALL']};write('api_before_any_changes.json',payload)
 c=connect()
 try:
  with c.cursor() as q:q.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
  tables,hashes=live_tables(c)
 finally:c.rollback();c.close()
 # Store statistics and hashes only, never duplicate original RAW/CV records as a backup.
 write('baseline_hashes.json',hashes)
 build_plan(tables,payload['2026_Q3'])
 print(json.dumps(read('plan_summary.json'),ensure_ascii=False),flush=True)
def build_plan(tables,payload):
 norm=d.v.module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','q3_canonical');key=norm.canonical_skill_key
 skills={r['skill_id']:r for r in tables['skills']};keys={sid:key(r['skill_name']) for sid,r in skills.items()};jobs={r['job_id']:r for r in tables['jobs']};raw={r['job_id']:r for r in tables['jobs_raw']};pos={r['position_id']:r for r in tables['positions']};cvraw={r['cv_id']:r for r in tables['cvs_raw']};types={r['skill_type_id']:r['type_code'] for r in tables['skill_types']}
 prot=set(json.loads((d.v.V3/'protection_union.json').read_text(encoding='utf8'))['excluded_union']);existingj=collections.defaultdict(set);existingw=collections.defaultdict(set)
 for r in tables['job_skills']:existingj[r['job_id']].add(keys[r['skill_id']])
 for r in tables['worker_skills']:existingw[r['worker_id']].add(keys[r['skill_id']])
 ji=collections.defaultdict(set);wi=collections.defaultdict(set)
 for jid,j in jobs.items():
  r=raw[j['raw_job_id']]
  if j['status']=='active' and r['batch_id']=='BATCH_2026_Q3_RAW' and r['llm_processed']==1:ji[pos[j['position_id']]['industry_id']].add(jid)
 categories={'Information Technology':1,'Tourism & Services':2,'Logistics':3,'Economics':4};worker_raw={}
 for w in tables['workers']:
  r=cvraw.get(w['cv_raw_id'] or w['worker_id']);ind=categories.get((r or {}).get('category'));target=pos.get(w['target_position_id'],{}).get('industry_id')
  if w['is_active']==1 and r and r['llm_processed']==1 and (r['batch_id']=='BATCH_2026_Q3_RAW' or (r['batch_id'] is None and 501<=w['worker_id']<=1500)) and target in (None,ind):wi[ind].add(w['worker_id']);worker_raw[w['worker_id']]=r
 assert sum(map(len,ji.values()))==2000 and sum(map(len,wi.values()))==1000
 targets=[];candidates=[]
 for industry,ind in INDS.items():
  for typ in ['HARD','TOOL']:
   items=sorted([x for x in payload[industry]['all_skills'] if x['skill_type']==typ and x['demand_count']>0],key=lambda r:(-r['demand_count'],r['skill_id']))
   for rank,s in enumerate(items,1):
    sid=s['skill_id'];group='TOP10' if rank<=10 else 'BOTTOM10' if rank>max(10,len(items)-10) else 'MIDDLE';n=len(ji[ind]);m=len(wi[ind]);dc=s['demand_count'];sc=s['supply_count'];assert (n,m)==(s['demand_denom'],s['supply_denom'])
    jp=(0,0) if group=='BOTTOM10' or Fraction(dc,n)>Fraction(1,2) else (20,30) if typ=='HARD' and group=='TOP10' else (10,15) if typ=='HARD' else (10,20) if group=='TOP10' else (5,10)
    # Latest Q3 instruction explicitly sets Top10 Supply to 10–15pp for both types.
    cv=(10,15) if group=='TOP10' or (typ=='HARD' and group=='MIDDLE') else (5,10) if group=='MIDDLE' or typ=='HARD' else (3,7)
    jmin=math.ceil(Fraction(n*jp[0],100));jmax=min(n-dc,math.floor(Fraction(n*jp[1],100)));wmin=math.ceil(Fraction(m*cv[0],100));wmax=min(m-sc,math.floor(Fraction(m*cv[1],100)));wdesired=min(wmax,math.ceil(Fraction(m*sum(cv),200)))
    jpool=sorted(j for j in ji[ind]-prot if keys[sid] not in existingj[j]);wpool=sorted(w for w in wi[ind]-set(range(1,21)) if keys[sid] not in existingw[w]);feasible=jmin<=jmax and wmin<=wmax and len(jpool)>=jmin and len(wpool)>=wdesired
    t={'industry':industry,'industry_id':ind,'period':'2026_Q3','type':typ,'skill_id':sid,'skill':s['skill'],'canonical':keys[sid],'rank':rank,'group':group,'demand_count':dc,'supply_count':sc,'jp_denom':n,'cv_denom':m,'jp_pp_min':jp[0],'jp_pp_max':jp[1],'cv_pp_min':cv[0],'cv_pp_max':cv[1],'jp_links_needed':jmin,'jp_max_links':jmax,'cv_links_desired':wdesired,'cv_min_links':wmin,'cv_max_links':wmax,'jp_available':len(jpool),'cv_available':len(wpool),'feasible':feasible,'jp_pool':jpool,'cv_pool':wpool};targets.append(t)
    # Only literal canonical names are candidates; contextual review happens before assigning a real-source label.
    pattern=re.compile(r'(?<![\w+#])'+re.escape(s['skill'])+r'(?![\w+#])',re.I)
    for kind,pool,need in [('JP',jpool,jmin),('CV',wpool,wdesired)]:
     if not need:continue
     for rid in pool:
      record=raw[jobs[rid]['raw_job_id']] if kind=='JP' else worker_raw[rid]
      for field in (['requirements','description'] if kind=='JP' else ['raw_text']):
       text=str(record.get(field) or '');match=pattern.search(text)
       if match:
        left=max(text.rfind('\n',0,match.start())+1,match.start()-100);right=text.find('\n',match.end());right=min(len(text),match.end()+180) if right<0 else min(right,match.end()+180)
        candidates.append({'kind':kind,'id':rid,'raw_id':record['job_id'] if kind=='JP' else record['cv_id'],'skill_id':sid,'skill':s['skill'],'industry_id':ind,'field':field,'excerpt':text[left:right],'field_sha256':hashlib.sha256(text.encode('utf8')).hexdigest(),'status':'PENDING_CONTEXT_REVIEW'});break
 write('frozen_q3_targets.json',targets);write('source_candidates.json',candidates);write('protected_job_ids.json',sorted(prot));write('protected_worker_ids.json',list(range(1,21)))
 write('plan_summary.json',{'eligible_skills':len(targets),'jp_links_target':sum(t['jp_links_needed'] for t in targets),'cv_links_target':sum(t['cv_links_desired'] for t in targets),'infeasible_rows':sum(not t['feasible'] for t in targets),'source_candidates':len(candidates),'jp_by_industry':{k:len(v) for k,v in ji.items()},'cv_by_industry':{k:len(v) for k,v in wi.items()},'supply_rule':'Q3 latest table overrides Q2 V5 Top10 5–10/5–8pp; Q3 Top10 both 10–15pp; same grouping and integer allocation method','q3_status_preserved':'CLEANED_PREVIEW / batch RAW, quality_gate=0, not published'})
def prepare():
 assert not (OUT/'q3_insert_manifest.json').exists(),'Never regenerate a frozen insertion manifest'
 targets=read('frozen_q3_targets.json');strict=read('strict_evidence_for_review.json')
 # These excerpts were read individually. Reject truncated, context-dependent or training-only claims.
 rejected={7,70,72,75,123,127,137,159,209,251,269,275}
 reviewed=[];verified={}
 for index,x in enumerate(strict):
  ok=index not in rejected
  row={**x,'review_index':index,'status':'SOURCE_VERIFIED_MISSING_LINK' if ok else 'INSUFFICIENT_CONTEXT',
       'review_reason':'Explicit technical skill list or direct requested competency in the quoted source; no inferred role/degree skill' if ok else 'Ambiguous context, truncated statement or skill accepted without prior knowledge'}
  reviewed.append(row)
  if ok:verified[x['kind'],x['id'],x['skill_id']]=row
 manifest=[];loads={'JP':collections.Counter(),'CV':collections.Counter()};used={'JP':set(),'CV':set()}
 for t in targets:
  assert t['feasible'] and t['type'] in ('HARD','TOOL') and t['demand_count']>0
  for kind,pool,need in [('JP',t['jp_pool'],t['jp_links_needed']),('CV',t['cv_pool'],t['cv_links_desired'])]:
   eligible=[i for i in pool if (i,t['canonical']) not in used[kind]]
   def order(i):
    return (0 if (kind,i,t['skill_id']) in verified else 1,loads[kind][i],hashlib.sha256(f"Q3/{kind}/{t['skill_id']}/{i}".encode()).hexdigest())
   chosen=sorted(eligible,key=order)[:need];assert len(chosen)==need,('Canonical capacity limit',kind,t['skill_id'])
   for rid in chosen:
    evidence=verified.get((kind,rid,t['skill_id']))
    manifest.append({'kind':kind,'id':rid,'skill_id':t['skill_id'],'skill':t['skill'],'canonical':t['canonical'],
     'industry':t['industry'],'industry_id':t['industry_id'],'period':'2026_Q3','type':t['type'],'baseline_rank':t['rank'],'group':t['group'],
     'classification':'SOURCE_VERIFIED_MISSING_LINK' if evidence else 'SIMULATED_ADDITION',
     'source':('explicit' if evidence else 'SCENARIO_SIMULATED_JP') if kind=='JP' else None,
     'extraction_source':('llm' if evidence else 'SCENARIO_SIMULATED_JP') if kind=='JP' else ('cv_llm' if evidence else 'SIMULATED_ADDITION'),
     'requirement_level':'mentioned' if kind=='JP' else None,'confidence_score':None,'proficiency_level':None,
     'evidence':evidence})
    used[kind].add((rid,t['canonical']));loads[kind][rid]+=1
 assert not ({x['id'] for x in manifest if x['kind']=='JP'}&set(read('protected_job_ids.json')))
 assert not ({x['id'] for x in manifest if x['kind']=='CV'}&set(read('protected_worker_ids.json')))
 assert len({(x['kind'],x['id'],x['canonical']) for x in manifest})==len(manifest)
 counts=collections.Counter((x['kind'],x['classification']) for x in manifest)
 write('context_review_decisions.json',reviewed);write('q3_insert_manifest.json',manifest)
 write('prepared_manifest_receipt.json',{'sha256':hashlib.sha256((OUT/'q3_insert_manifest.json').read_bytes()).hexdigest(),
  'counts':{'/'.join(k):v for k,v in counts.items()},'total':len(manifest),'duplicate_proposals':0,
  'unreviewed_literal_matches':'Not claimed as verified; selected unverified additions retain simulation provenance',
  'source_excerpts_reviewed':len(reviewed),'source_candidates':len(read('source_candidates.json'))})
 print(json.dumps(read('prepared_manifest_receipt.json'),ensure_ascii=False),flush=True)

def preserved(cur,jpairs=(),wpairs=()):
 checks=[]
 cur.execute('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');present={r['TABLE_NAME'] for r in cur.fetchall()}
 accepted=approved_missing()
 for table,ref in read('baseline_hashes.json').items():
  if table in accepted:
   assert table not in present,('Externally deleted archive reappeared',table)
   checks.append({'table':table,'status':'EXTERNAL_CLEANUP_CONFIRMED_BY_USER','original_baseline_preserved_in_file':True});continue
  cur.execute(ref['query']);rows=cur.fetchall()
  if table=='job_skills':rows=[r for r in rows if (r['job_id'],r['skill_id']) not in jpairs]
  if table=='worker_skills':rows=[r for r in rows if (r['worker_id'],r['skill_id']) not in wpairs]
  assert len(rows)==ref['count'] and d.v.a.digest(rows)==ref['sha256'],('Frozen data changed',table)
  checks.append({'table':table,'rows':len(rows),'sha256_equal':True})
 return checks

def apply():
 assert '--execute-authorized-q3' in sys.argv
 assert not (OUT/'q3_commit_receipt.json').exists(),'Already committed; never insert again'
 plan=read('q3_insert_manifest.json');prep=read('prepared_manifest_receipt.json')
 assert hashlib.sha256((OUT/'q3_insert_manifest.json').read_bytes()).hexdigest()==prep['sha256']
 assert (OUT/'annual_fix_before_q3_verification.json').exists()
 assert read('annual_fix_before_q3_verification.json')['passed']
 before=read('annual_fix_before_q3_verification.json')
 assert before['safe_to_insert'] or set(before['external_missing_tables'])==approved_missing(),'External baseline drift has not been resolved'
 targets={(t['industry_id'],t['skill_id']):t for t in read('frozen_q3_targets.json')}
 jpairs={(x['id'],x['skill_id']) for x in plan if x['kind']=='JP'};wpairs={(x['id'],x['skill_id']) for x in plan if x['kind']=='CV'}
 assert len(jpairs)==13548 and len(wpairs)==9005 and len(plan)==len(jpairs)+len(wpairs)
 c=connect();committed=False
 try:
  with c.cursor() as cur:
   # Existing approved ENUMs are checked, never altered in this Q3 operation.
   for table,expected in [('job_skills',"enum('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP')"),('worker_skills',"enum('cv_llm','self_declared','course','SIMULATED_ADDITION')")]:
    cur.execute("SELECT COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s AND COLUMN_NAME='extraction_source'",(table,));col=cur.fetchone()
    assert col=={'COLUMN_TYPE':expected,'IS_NULLABLE':'NO','COLUMN_DEFAULT':None}
   c.begin()
   for table,column,ids in [('jobs','job_id',{i for i,s in jpairs}),('workers','worker_id',{i for i,s in wpairs}),('skills','skill_id',{x['skill_id'] for x in plan})]:
    ids=sorted(ids);cur.execute(f'SELECT {column} FROM {table} WHERE {column} IN ('+','.join(['%s']*len(ids))+f') ORDER BY {column} FOR UPDATE',ids);assert len(cur.fetchall())==len(ids)
   preserved(cur);tables,_=live_tables(c)
   skills={r['skill_id']:r for r in tables['skills']};jobs={r['job_id']:r for r in tables['jobs']};raw={r['job_id']:r for r in tables['jobs_raw']};workers={r['worker_id']:r for r in tables['workers']};cvraw={r['cv_id']:r for r in tables['cvs_raw']};pos={r['position_id']:r for r in tables['positions']}
   norm=d.v.module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','q3_apply_canonical')
   existing={'JP':collections.defaultdict(set),'CV':collections.defaultdict(set)}
   for kind,table,col in [('JP','job_skills','job_id'),('CV','worker_skills','worker_id')]:
    for r in tables[table]:existing[kind][r[col]].add(norm.canonical_skill_key(skills[r['skill_id']]['skill_name']))
   protected={'JP':set(read('protected_job_ids.json')),'CV':set(read('protected_worker_ids.json'))}
   for x in plan:
    kind=x['kind'];rid=x['id'];sid=x['skill_id'];t=targets[x['industry_id'],sid]
    assert rid not in protected[kind] and rid in t['jp_pool' if kind=='JP' else 'cv_pool'] and x['canonical']==norm.canonical_skill_key(skills[sid]['skill_name']) and x['canonical'] not in existing[kind][rid]
    existing[kind][rid].add(x['canonical'])
    if kind=='JP':
     j=jobs[rid];r=raw[j['raw_job_id']];assert j['status']=='active' and r['batch_id']=='BATCH_2026_Q3_RAW' and r['llm_processed']==1 and pos[j['position_id']]['industry_id']==x['industry_id']
    else:
     w=workers[rid];r=cvraw[w['cv_raw_id'] or rid];assert w['is_active']==1 and r['llm_processed']==1 and (r['batch_id']=='BATCH_2026_Q3_RAW' or (r['batch_id'] is None and 501<=rid<=1500))
    e=x['evidence']
    if e:
     source=str(r.get(e['field']) or '');assert e['raw_id']==r['job_id' if kind=='JP' else 'cv_id'] and hashlib.sha256(source.encode('utf8')).hexdigest()==e['field_sha256'] and e['excerpt'] in source and e['status']=='SOURCE_VERIFIED_MISSING_LINK'
    assert x['extraction_source']==(('llm' if e else 'SCENARIO_SIMULATED_JP') if kind=='JP' else ('cv_llm' if e else 'SIMULATED_ADDITION'))
   counts={}
   for kind,sql in [('JP','INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES (%s,%s,%s,%s,NULL,%s)'),('CV','INSERT INTO worker_skills (worker_id,skill_id,proficiency_level,extraction_source,confidence_score) VALUES (%s,%s,NULL,%s,NULL)')]:
    rows=[x for x in plan if x['kind']==kind];count=0
    for start in range(0,len(rows),200):
     part=rows[start:start+200];values=[(x['id'],x['skill_id'],x['requirement_level'],x['extraction_source'],x['source']) if kind=='JP' else (x['id'],x['skill_id'],x['extraction_source']) for x in part]
     cur.executemany(sql,values);assert cur.rowcount==len(part);count+=cur.rowcount
    counts[kind]=count
   integrity=preserved(cur,jpairs,wpairs)
   receipt={'committed':False,'manifest_sha256':prep['sha256'],'counts':counts,'provenance_counts':prep['counts'],'baseline_tables_preserved':integrity,'schema_mutations':0,'utc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
   write('q3_precommit_checks.json',receipt)
   c.commit();committed=True;receipt['committed']=True;write('q3_commit_receipt.json',receipt)
 except BaseException as e:
  c.rollback();write('q3_execution_error.json',{'error':str(e),'committed':committed});raise
 finally:c.close()
 print(json.dumps({'committed':committed,'counts':counts,'operational_tables_preserved':35,'user_confirmed_removed_archives':25}),flush=True)

if __name__=='__main__':
 if sys.argv[1]=='freeze':freeze()
 elif sys.argv[1]=='prepare':prepare()
 elif sys.argv[1]=='apply':apply()
 else:raise ValueError('Unsupported mode')
