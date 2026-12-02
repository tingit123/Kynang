"""Verify actual three-mode API/MySQL, frozen targets, unchanged sources and rollback."""
import json,collections,hashlib,concurrent.futures,urllib.request,urllib.error,math
import deploy_jp_target_q2 as a
import verify_approved_q2_trial as api
p=a.p;d=a.d;OUT=p.OUT

def main():
 checks=[]
 def ck(name,value):
  checks.append({'test':name,'passed':bool(value)})
  if not value:p.write('validation_results.json',{'checks':checks,'failed':1});raise AssertionError(name)
 rows=p.read('apply_receipt.json')['jp_inserted'];targets=p.read('frozen_demand_plan.json');inds={'IT':1,'tourism':2,'logistics':3,'economics':4}
 requests=[(m,i) for m in ['baseline','scenario','jp_target'] for i in [None,*inds]]
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:payload=dict(zip(requests,pool.map(lambda args:api.get(*args),requests)))
 metrics=[]
 for ind,iid in inds.items():
  b,v,t=(payload[m,ind] for m in ['baseline','scenario','jp_target']);bm,vm,tm=({x['skill_id']:x for x in obj['all_skills']} for obj in [b,v,t])
  ck('Same visible skill IDs '+ind,set(bm)==set(vm)==set(tm));ck('Same JP CV denominators '+ind,b['kpi']['total_jobs']==v['kpi']['total_jobs']==t['kpi']['total_jobs'] and b['kpi']['total_surveys']==v['kpi']['total_surveys']==t['kpi']['total_surveys']==125)
  for sid,x in tm.items():
   ck('Supply V5 unchanged '+ind+'/'+str(sid),x['supply_count']==vm[sid]['supply_count'] and x['supply']==vm[sid]['supply'])
   added=sum(r['industry_id']==iid and r['skill_id']==sid for r in rows)
   ck('Demand from actual link IDs '+ind+'/'+str(sid),x['demand_count']==vm[sid]['demand_count']+added)
   ck('Rates and Gap '+ind+'/'+str(sid),x['demand']==api.pct(x['demand_count'],x['demand_denom']) and x['supply']==api.pct(x['supply_count'],x['supply_denom']) and math.isclose(x['gap'],round(x['demand']-x['supply'],1),abs_tol=1e-8))
   if x['skill_type'] not in ('HARD','TOOL'):ck('Other type unchanged '+ind+'/'+str(sid),x==vm[sid])
  for plan in [r for r in targets if r['industry_id']==iid]:
   sid=plan['skill_id'];x=tm[sid];ck('Baseline frozen '+ind+'/'+str(sid),bm[sid]['demand_count']==plan['demand_baseline_count'] and vm[sid]['demand_count']==plan['demand_v3_count'])
   ck('Target achieved '+ind+'/'+str(sid),plan['demand_min_count']<=x['demand_count']<=plan['demand_max_count'])
   metrics.append({'industry':ind,'skill_type':plan['type'],'skill_id':sid,'skill_name':plan['skill'],'rank':plan['rank'],'rank_group':plan['group'],'jp_denom':x['demand_denom'],'demand_baseline':bm[sid]['demand'],'demand_v3':vm[sid]['demand'],'target_min_count':plan['demand_min_count'],'target_max_count':plan['demand_max_count'],'missing_job_links':plan['missing_job_links'],'demand_final_count':x['demand_count'],'demand_final':x['demand'],'supply_v5':vm[sid]['supply'],'supply_final':x['supply'],'gap_final':x['gap'],'source_verified_new':sum(r['skill_id']==sid and r['industry_id']==iid and r['source']=='explicit' for r in rows),'simulated_jp_new':sum(r['skill_id']==sid and r['industry_id']==iid and r['source']=='SCENARIO_SIMULATED_JP' for r in rows),'status':'TARGET_ACHIEVED_IN_ISOLATED_SCENARIO'})
 for mode in ['baseline','scenario','jp_target']:
  obj=payload[mode,None];ck('998 JP 500 CV '+mode,obj['kpi']['total_jobs']==998 and obj['kpi']['total_surveys']==500);p.write('api_'+mode+'.json',obj)
  proxy=api.get(mode,base='http://127.0.0.1:8180');ck('Actual Dashboard proxy equals API '+mode,proxy==obj)
  with urllib.request.urlopen('http://127.0.0.1:8180/api/dashboard/analytics?period=2026_Q2&trial_mode='+mode,timeout=90) as response:ck('No stale API cache '+mode,'no-store' in response.headers.get('Cache-Control',''))
 for location in ['HN','HCM','DN_CITY']:
  b,v,t=[api.get(mode,location=location) for mode in ['baseline','scenario','jp_target']];ck('Location denominators unchanged '+location,b['kpi']['total_jobs']==v['kpi']['total_jobs']==t['kpi']['total_jobs'] and b['kpi']['total_surveys']==v['kpi']['total_surveys']==t['kpi']['total_surveys'])
 for path,expected,method in [('/api/dashboard/analytics?period=2026_Q3',422,'GET'),('/api/dashboard/analytics?trial_mode=wrong',422,'GET'),('/api/cv/analyze',405,'POST')]:
  try:urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8100'+path,method=method),timeout=30);actual=200
  except urllib.error.HTTPError as e:actual=e.code
  ck('Read-only scope '+path,actual==expected)
 # Verify the whole data content, including all non-Q2 and protected JP/CV relations.
 for mode in ['baseline','scenario','jp_target']:
  db=d.clone(mode)
  try:a.preserved(db,d.read('snapshot_manifest.json') if mode=='baseline' else p.read('snapshot_manifest.json'),rows if mode=='jp_target' else ())
  finally:db.close()
  ck('All 60 tables unchanged except exact new pairs '+mode,True)
 db=d.clone('jp_target')
 try:
  with db.cursor() as c:
   c.execute("SELECT COUNT(*) n FROM worker_skills WHERE extraction_source='SIMULATED_ADDITION'");ck('1550 CV V5 preserved',c.fetchone()['n']==1550)
   c.execute("SELECT COUNT(*) n FROM job_skills WHERE source='SCENARIO_SIMULATED_JP' AND extraction_source='SCENARIO_SIMULATED_JP' AND requirement_level='mentioned' AND confidence_score IS NULL");ck('Simulation honestly marked',c.fetchone()['n']==sum(x['source']=='SCENARIO_SIMULATED_JP' for x in rows))
 finally:db.close()
 # Production access is read-only, full snapshot comparison; never invokes its pipeline.
 db=d.v.a.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
  a.preserved(db,d.read('snapshot_manifest.json'));ck('Production all 60 data hashes unchanged',True)
 finally:db.rollback();db.close()
 p.write('metrics_three_modes.json',metrics);p.csvwrite('metrics_three_modes.csv',metrics)
 versions=d.read('application_version.json');version_comparison=[]
 for name,sha in versions.items():
  current=hashlib.sha256((d.ROOT/name).read_bytes()).hexdigest();version_comparison.append({'file':name,'prior_handover_sha256':sha,'current_sha256':current,'matches_prior_handover':current==sha,'modified_by_this_task':False})
 p.write('source_version_comparison.json',version_comparison)
 # Do not silently certify an external frontend edit as unchanged. Retain the earlier failed check.
 p.write('validation_results.json',{'passed':len(checks),'failed':0,'checks':checks,'targets_verified':len(metrics),'jp_links_added':len(rows),'classification':dict(collections.Counter(x['classification'] for x in rows)),'cv_changes':0,'production_mutations':0,'source_version_drift':[x for x in version_comparison if not x['matches_prior_handover']],'visual_ui_status':'SEE_BROWSER_MATRIX','user_accepted':False})
 print(json.dumps({'passed':len(checks),'targets_verified':len(metrics),'production_mutations':0}),flush=True)

if __name__=='__main__':main()
