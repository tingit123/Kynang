"""Independent SELECT/GET checks for frozen Q3 additions and annual distinct-ID metrics."""
import sys,json,collections,concurrent.futures,urllib.request,urllib.error,unicodedata,re
from decimal import Decimal,ROUND_HALF_UP
import q3_2026_skill_deployment as q

PERIODS=['2026_Q2','2026_Q3','2026_ALL']
def pct(x):return float(Decimal(str(x)).quantize(Decimal('.1'),rounding=ROUND_HALF_UP))
def sig(obj):return {(r['skill_id'],r['demand_count'],r['supply_count'],r['demand_denom'],r['supply_denom'],r['demand'],r['supply'],r['gap']) for r in obj['all_skills']}
def loc(s):
 s={'HN':'Hà Nội','HCM':'Hồ Chí Minh','DN_CITY':'Đà Nẵng'}.get(s,s)
 s=unicodedata.normalize('NFC',s or '').strip().casefold();return re.sub(r'\s+',' ',re.sub(r'^(?:tp\.?|thành phố)\s*','',s))
def places(s):
 s=re.sub(r'\s+và\s+\d+\s+nơi khác.*$','',s or '',flags=re.I)
 return {loc(x) for x in re.split(r'[,;]|\s+và\s+',s) if loc(x)}

def sql_cohorts(cur,period):
 # Separate audit SELECTs: annual is a UNION of eligible entity IDs, never percentages.
 if period=='2026_Q2':jp="r.batch_id='BATCH_2026_Q2_VERIFIED'";wp="(c.batch_id='BATCH_2026_Q2_VERIFIED' OR (c.batch_id IS NULL AND w.worker_id<=500))"
 elif period=='2026_Q3':jp="r.batch_id='BATCH_2026_Q3_RAW' AND r.llm_processed=1";wp="(c.batch_id='BATCH_2026_Q3_RAW' OR (c.batch_id IS NULL AND w.worker_id BETWEEN 501 AND 1500))"
 else:
  valid="SELECT cb.batch_code FROM crawler_batches cb JOIN reporting_datasets rd ON rd.dataset_id=cb.period_code WHERE cb.period_code IN ('2026_Q1','2026_Q4') AND cb.quality_gate_passed=1 AND cb.published_to_dashboard=1 AND rd.is_published=1"
  jp="(r.batch_id='BATCH_2026_Q2_VERIFIED' OR (r.batch_id='BATCH_2026_Q3_RAW' AND r.llm_processed=1) OR r.batch_id IN ("+valid+'))'
  wp="(c.batch_id IN ('BATCH_2026_Q2_VERIFIED','BATCH_2026_Q3_RAW') OR (c.batch_id IS NULL AND w.worker_id<=1500) OR c.batch_id IN ("+valid+'))'
 jsql="SELECT DISTINCT j.job_id,p.industry_id,r.location FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id JOIN positions p ON p.position_id=j.position_id WHERE j.status='active' AND "+jp
 wsql="SELECT DISTINCT w.worker_id,c.category,p.industry_id target_industry,pr.province_name FROM workers w JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id,w.worker_id) LEFT JOIN positions p ON p.position_id=w.target_position_id LEFT JOIN provinces pr ON pr.province_id=w.province_id WHERE w.is_active=1 AND c.llm_processed=1 AND "+wp
 cur.execute(jsql);jobs=cur.fetchall();cur.execute(wsql);workers=cur.fetchall();cats={'Information Technology':1,'Tourism & Services':2,'Logistics':3,'Economics':4}
 workers=[{**w,'industry_id':cats[w['category']]} for w in workers if w['category'] in cats and w['target_industry'] in (None,cats[w['category']])]
 return jobs,workers,{'jobs':jsql,'workers':wsql}

def main(after=False):
 checks=[];stats=[];baseline=q.read('api_before_any_changes.json')
 def ck(name,x):
  checks.append({'test':name,'passed':bool(x)})
  if not x:
   q.write('verification_failure.json',{'after_insert':after,'checks':checks});raise AssertionError(name)
 db=q.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   receipt=q.read('q3_commit_receipt.json') if after else None
   if after:
    ck('Commit receipt',receipt['committed']);plan=q.read('q3_insert_manifest.json');jpairs={(x['id'],x['skill_id']) for x in plan if x['kind']=='JP'};wpairs={(x['id'],x['skill_id']) for x in plan if x['kind']=='CV'}
   else:jpairs=wpairs=set()
   missing=[]
   if '--audit-current' in sys.argv:
    assert not after,'Current audit cannot authorize or verify a write'
    c.execute('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');present={r['TABLE_NAME'] for r in c.fetchall()}
    integrity=[]
    for table,ref in q.read('baseline_hashes.json').items():
     if table not in present:missing.append(table);continue
     c.execute(ref['query']);rows=c.fetchall();ck('Existing baseline hash '+table,len(rows)==ref['count'] and q.d.v.a.digest(rows)==ref['sha256']);integrity.append({'table':table,'rows':len(rows),'sha256_equal':True})
   else:integrity=q.preserved(c,jpairs,wpairs);ck('All 60 original table hashes preserved',len(integrity)==60)
   tables,_=q.live_tables(db,missing_for_readonly_audit=missing);cohorts={p:sql_cohorts(c,p) for p in PERIODS}
 finally:db.rollback();db.close()
 catalog={r['skill_id']:r for r in tables['skills']};types={r['skill_type_id']:r['type_code'] for r in tables['skill_types']}
 jlinks=collections.defaultdict(set);wlinks=collections.defaultdict(set);jmap={};wmap={}
 for r in tables['job_skills']:
  jmap[r['job_id'],r['skill_id']]=r
  if r['source'] in ('explicit','SCENARIO_SIMULATED_JP'):jlinks[r['skill_id']].add(r['job_id'])
 for r in tables['worker_skills']:wmap[r['worker_id'],r['skill_id']]=r;wlinks[r['skill_id']].add(r['worker_id'])
 if after:
  for x in plan:
   r=(jmap if x['kind']=='JP' else wmap)[x['id'],x['skill_id']]
   ck('Inserted pair provenance '+x['kind']+'/'+str(x['id'])+'/'+str(x['skill_id']),r['extraction_source']==x['extraction_source'] and r['confidence_score'] is None and (r['source']==x['source'] and r['requirement_level']=='mentioned' if x['kind']=='JP' else r['proficiency_level'] is None))
  ck('Protected JP excluded',not ({i for i,s in jpairs}&set(q.read('protected_job_ids.json'))));ck('Protected CV excluded',not ({i for i,s in wpairs}&set(q.read('protected_worker_ids.json'))))
  ck('Only HARD/TOOL',all(types[catalog[x['skill_id']]['skill_type_id']] in ('HARD','TOOL') for x in plan))
  ck('No canonical proposal duplicates',len({(x['kind'],x['id'],x['canonical']) for x in plan})==len(plan))
 tasks=[(p,i,k,'all') for p in PERIODS for i in [None,*q.INDS] for k in ['ALL','HARD','TOOL']]
 tasks +=[(p,i,k,l) for p in PERIODS for i in [None,*q.INDS] for k in ['ALL'] for l in ['HN','HCM','DN_CITY']]
 def fetch(t):return q.api(t[0],t[1],t[2],t[3])
 responses={}
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  for n,(t,obj) in enumerate(zip(tasks,pool.map(fetch,tasks)),1):
   responses[t]=obj
   p,ind,kind,location=t;jobs,workers,_=cohorts[p];iid=q.INDS.get(ind)
   jids={j['job_id'] for j in jobs if (iid is None or j['industry_id']==iid) and (location=='all' or loc(location) in places(j['location']))}
   wids={w['worker_id'] for w in workers if (iid is None or w['industry_id']==iid) and (location=='all' or loc(w['province_name'])==loc(location))}
   tag='/'.join(str(a) for a in t);ck('Distinct denominators '+tag,obj['kpi']['total_jobs']==len(jids) and obj['kpi']['total_surveys']==len(wids))
   expected={sid for sid,ids in jlinks.items() if ids&jids and (kind=='ALL' or types[catalog[sid]['skill_type_id']]==kind)}
   actual={r['skill_id']:r for r in obj['all_skills']};ck('Visible positive-demand IDs '+tag,set(actual)==expected)
   for sid,a in actual.items():
    dc=len(jlinks[sid]&jids);sc=len(wlinks[sid]&wids);dp=pct(100*dc/len(jids));sp=pct(100*sc/len(wids)) if wids else None;gp=pct(dp-sp) if sp is not None else None
    ck('SQL counts/rates '+tag+'/'+str(sid),(a['demand_count'],a['supply_count'],a['demand_denom'],a['supply_denom'],a['demand'],a['supply'],a['gap'])==(dc,sc,len(jids),len(wids),dp,sp,gp))
    if location=='all' and kind=='ALL' and ind:
     before={x['skill_id']:x for x in baseline[p][ind]['all_skills']}.get(sid,{})
     stats.append({'period':p,'industry':ind,'type':a['skill_type'],'skill_id':sid,'skill':a['skill'],'jp_count_before':before.get('demand_count'),'jp_count_after':dc,'cv_count_before':before.get('supply_count'),'cv_count_after':sc,'jp_denom':len(jids),'cv_denom':len(wids),'demand_before':before.get('demand'),'demand_after':dp,'supply_before':before.get('supply'),'supply_after':sp,'gap_before':before.get('gap'),'gap_after':gp})
   if n%15==0:print('API/SQL verified '+str(n)+'/'+str(len(tasks)),flush=True)
 for ind in q.INDS:
  ck('Accepted Q2 unchanged '+ind,sig(responses['2026_Q2',ind,'ALL','all'])==sig(baseline['2026_Q2'][ind]))
  if not after:ck('Frozen Q3 unchanged before insertion '+ind,sig(responses['2026_Q3',ind,'ALL','all'])==sig(baseline['2026_Q3'][ind]))
  if after:
   actual={r['skill_id']:r for r in responses['2026_Q3',ind,'ALL','all']['all_skills']}
   for t in [x for x in q.read('frozen_q3_targets.json') if x['industry']==ind]:
    a=actual[t['skill_id']];jd=a['demand_count']-t['demand_count'];cv=a['supply_count']-t['supply_count']
    ck('Q3 frozen target '+ind+'/'+str(t['skill_id']),jd==t['jp_links_needed'] and cv==t['cv_links_desired'] and t['cv_min_links']<=cv<=t['cv_max_links'] and t['jp_links_needed']<=jd<=t['jp_max_links'])
 for p in PERIODS:
  ck('Unchanged totals '+p,(responses[p,None,'ALL','all']['kpi']['total_jobs'],responses[p,None,'ALL','all']['kpi']['total_surveys'])=={'2026_Q2':(998,500),'2026_Q3':(2000,1000),'2026_ALL':(2998,1500)}[p])
  if after:ck('Truthful simulation and preview label '+p,responses[p,None,'ALL','all']['skill_enrichment']['has_simulated_links'] and (p=='2026_Q2' or responses[p,None,'ALL','all']['skill_enrichment']['includes_unvalidated_q3']))
 result={'passed':True,'safe_to_insert':not missing or set(missing)==q.approved_missing(),'external_missing_tables':missing,'checks':checks,'passed_count':len(checks),'failed_count':0,'after_q3_insert':after,'tables_preserved':integrity,'sql_cohorts':{p:cohorts[p][2] for p in PERIODS},'user_accepted':False}
 q.write('postcommit_verification.json' if after else 'annual_fix_before_q3_verification.json',result)
 q.write('api_after_q3.json' if after else 'api_annual_fix_before_q3.json',{'|'.join(str(x) for x in k):v for k,v in responses.items()})
 q.write('all_industries_before_after.json' if after else 'annual_fix_before_after.json',stats)
 q.csvwrite('all_industries_before_after.csv' if after else 'annual_fix_before_after.csv',stats)
 print(json.dumps({'passed':True,'checks':len(checks),'api_combinations':len(tasks),'stats':len(stats)}),flush=True)

if __name__=='__main__':main('--after' in sys.argv)
