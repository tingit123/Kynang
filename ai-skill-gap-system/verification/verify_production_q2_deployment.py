"""Read-only post-commit verification against accepted trial, real API and Production MySQL."""
import json,urllib.request,urllib.parse,urllib.error,collections,concurrent.futures,hashlib,math
import apply_production_q2_approved as apply
import verify_approved_q2_trial as old
p=apply.p;d=apply.d;OUT=apply.OUT

def get(path,base='http://127.0.0.1:8000'):
 with urllib.request.urlopen(base+path,timeout=90) as r:return json.load(r),{k.lower():v for k,v in r.headers.items()}

def analytics(ind=None,kind='ALL',loc='all',base='http://127.0.0.1:8000'):
 params={'period':'2026_Q2','location_id':loc,'skill_type':kind}
 if ind:params['industry']=ind
 return get('/api/dashboard/analytics?'+urllib.parse.urlencode(params),base)

def signature(obj):return {(r['skill_id'],r['demand_count'],r['supply_count'],r['demand_denom'],r['supply_denom'],r['demand'],r['supply'],r['gap']) for r in obj['all_skills']}

def main():
 receipt=p.read(OUT/'production_commit_receipt.json');assert receipt['committed'];checks=[];differences=[]
 def ck(n,value):
  checks.append({'test':n,'passed':bool(value)})
  if not value:p.write('post_commit_validation_failure.json',{'checks':checks,'differences':differences});raise AssertionError(n)
 tasks=[(i,k) for i in [None,'IT','tourism','logistics','economics'] for k in ['ALL','HARD','TOOL']]
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:responses=dict(zip(tasks,pool.map(lambda args:analytics(*args),tasks)))
 accepted=p.read(p.TARGET/'api_jp_target.json');baseline=p.read(p.TARGET/'api_baseline.json');targets=p.read(p.TARGET/'frozen_demand_plan.json');metrics=[]
 for (ind,kind),(obj,headers) in responses.items():
  expected=accepted['all_skills'] if ind is None else accepted['industries_detail'][ind]['skills']
  expected=[r for r in expected if kind=='ALL' or r['skill_type']==kind]
  em={r['skill_id']:r for r in expected};am={r['skill_id']:r for r in obj['all_skills']}
  ck('No hidden skill reopened '+str(ind)+'/'+kind,set(em)==set(am))
  for sid,e in em.items():
   a=am[sid]
   for field in ['demand_count','supply_count','demand_denom','supply_denom','demand','supply','gap']:
    if a[field]!=e[field]:differences.append({'industry':ind,'kind':kind,'skill_id':sid,'field':field,'jp_target':e[field],'production_after':a[field]})
   ck('Accepted JP/CV counts and rates '+str(ind)+'/'+kind+'/'+str(sid),all(a[f]==e[f] for f in ['demand_count','supply_count','demand_denom','supply_denom','demand','supply','gap']))
   ck('Gap arithmetic '+str(ind)+'/'+kind+'/'+str(sid),math.isclose(a['gap'],round(a['demand']-a['supply'],1),abs_tol=1e-8))
  ck('No stale API cache '+str(ind)+'/'+kind,'no-store' in headers.get('cache-control',''))
  ck('Truthful simulation provenance '+str(ind)+'/'+kind,obj['skill_enrichment']['has_simulated_links'] and 'không phải toàn bộ' in obj['provenance'])
  p.write('api_after_'+(ind or 'all')+'_'+kind+'.json',obj)
 for t in targets:
  obj=responses[t['industry'],'ALL'][0];a=next(x for x in obj['all_skills'] if x['skill_id']==t['skill_id']);b=next(x for x in baseline['industries_detail'][t['industry']]['skills'] if x['skill_id']==t['skill_id'])
  ck('Frozen target interval '+str(t['industry_id'])+'/'+str(t['skill_id']),t['demand_min_count']<=a['demand_count']<=t['demand_max_count'])
  metrics.append({'industry':t['industry'],'type':t['type'],'skill_id':t['skill_id'],'skill':t['skill'],'baseline_demand':b['demand'],'baseline_supply':b['supply'],'baseline_gap':b['gap'],'demand_count':a['demand_count'],'supply_count':a['supply_count'],'demand_denom':a['demand_denom'],'supply_denom':a['supply_denom'],'demand_after':a['demand'],'supply_after':a['supply'],'gap_after':a['gap'],'target_min_count':t['demand_min_count'],'target_max_count':t['demand_max_count'],'difference_vs_accepted':0})
 allobj=responses[None,'ALL'][0];ck('998 JP / 500 CV unchanged',allobj['kpi']['total_jobs']==998 and allobj['kpi']['total_surveys']==500)
 proxy,_=analytics(base='http://127.0.0.1:8080');preview,_=get('/api/dashboard/analytics?period=2026_Q2&location_id=all&skill_type=ALL&trial_mode=jp_target','http://127.0.0.1:8180')
 ck('8080 proxy reads same results as main 8000',signature(proxy)==signature(allobj));ck('Main 8000 equals live accepted 8180',signature(preview)==signature(allobj))
 locations,_=get('/api/dashboard/locations?period=2026_Q2');locchecks=[]
 for loc in ['HN','HCM','DN_CITY']:
  obj,_=analytics(loc=loc);expected,_=get('/api/dashboard/analytics?period=2026_Q2&location_id='+loc+'&skill_type=ALL&trial_mode=jp_target','http://127.0.0.1:8180')
  ck('Province matches accepted '+loc,signature(obj)==signature(expected));locchecks.append({'location_id':loc,'jobs':obj['kpi']['total_jobs'],'cvs':obj['kpi']['total_surveys']})
 # Verify all original rows again after COMMIT, not merely in the writing transaction.
 db=d.v.a.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');identity=apply.identity(c,db)
   jpairs={(r['job_id'],r['skill_id']) for r in receipt['jp_inserted']};wpairs={(r['worker_id'],r['skill_id']) for r in receipt['cv_inserted']}
   tables=apply.preserved(c,d.read('snapshot_manifest.json'),jpairs,wpairs);ck('60 baseline table hashes preserved after COMMIT',len(tables)==60)
   c.execute("SELECT COUNT(*) n FROM job_skills WHERE source='SCENARIO_SIMULATED_JP' AND extraction_source='SCENARIO_SIMULATED_JP' AND requirement_level='mentioned' AND confidence_score IS NULL");ck('2500 JP simulation markers retained',c.fetchone()['n']==2500)
   c.execute("SELECT COUNT(*) n FROM worker_skills WHERE extraction_source='SIMULATED_ADDITION' AND proficiency_level IS NULL AND confidence_score IS NULL");ck('1550 CV simulation markers retained',c.fetchone()['n']==1550)
   cols=apply.columns(c);ck('JP enum extended',cols['job_skills','extraction_source']['COLUMN_TYPE']=="enum('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP')");ck('CV enum extended',cols['worker_skills','extraction_source']['COLUMN_TYPE']=="enum('cv_llm','self_declared','course','SIMULATED_ADDITION')")
 finally:db.rollback();db.close()
 primary_passed=len(checks);regress=[]
 for path,codes in [('/health',{200}),('/api/courses/',{200}),('/api/insights/documents',{200}),('/api/dashboard/employers?period=2026_Q2&location_id=all&industry=all',{200}),('/api/cv/my-snapshot',{401,403}),('/api/crawler/status',{200})]:
  try:r,_=get(path);code=200
  except urllib.error.HTTPError as e:code=e.code
  passed=code in codes;checks.append({'test':'Read-only endpoint regression '+path,'passed':passed,'category':'endpoint_regression'});regress.append({'path':path,'status':code,'passed':passed})
 # Do not call crawler/cleaning, export writes, CV analysis/chat POST or course redirects with counters.
 p.write('post_commit_verification.json',{'passed':sum(x['passed'] for x in checks),'failed':sum(not x['passed'] for x in checks),'primary_deployment_passed':primary_passed,'checks':checks,'identity':identity,'jp_inserted':receipt['jp_count'],'cv_inserted':receipt['cv_count'],'targets_verified':len(metrics),'difference_count':len(differences),'regression_endpoints':regress,'not_executed':'Crawler/Cleaning/LLM and other writing workflows were not run; no claim of full end-to-end pipeline validation','province_checks':locchecks,'all_60_tables_preserved':tables,'user_accepted_production':False})
 p.csvwrite('production_before_after_160_skills.csv',metrics);p.write('production_before_after_160_skills.json',metrics);p.write('production_vs_trial_differences.json',differences)
 print(json.dumps({'primary_passed':primary_passed,'regression_failed':sum(not x['passed'] for x in regress),'targets':len(metrics),'differences':len(differences),'jp_inserted':receipt['jp_count'],'cv_inserted':receipt['cv_count']}),flush=True)

if __name__=='__main__':main()
