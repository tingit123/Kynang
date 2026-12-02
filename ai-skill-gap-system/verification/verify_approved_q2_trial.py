"""Read-only HTTP/SQL validation of the isolated approved trial."""
import json,urllib.request,urllib.parse,urllib.error,collections,concurrent.futures,math,hashlib,csv
from decimal import Decimal,ROUND_HALF_UP
import deploy_approved_q2_trial as d
OUT=d.OUT;ROOT=d.ROOT
def get(mode,industry=None,kind='ALL',location='all',base='http://127.0.0.1:8100'):
 params={'period':'2026_Q2','location_id':location,'skill_type':kind,'trial_mode':mode}
 if industry:params['industry']=industry
 url=base+'/api/dashboard/analytics?'+urllib.parse.urlencode(params)
 with urllib.request.urlopen(url,timeout=90) as r:obj=json.load(r)
 return obj
def pct(n,total):return float(Decimal(str(100*n/total)).quantize(Decimal('.1'),rounding=ROUND_HALF_UP))
def main():
 receipt=d.read('apply_receipt.json');jp=d.read('jp_to_apply.json');cv=d.read('cv_to_apply.json');inv=json.loads((d.v.V5/'workers_q2_inventory.json').read_text(encoding='utf8'));wi={x['worker_id']:x for x in inv};checks=[];payload={}
 def ck(n,x):checks.append({'test':n,'passed':bool(x)});assert x,n
 requests=[(mode,ind) for mode in ['baseline','scenario'] for ind in [None,'IT','tourism','logistics','economics']]
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as p:
  for args,value in zip(requests,p.map(lambda args:get(*args),requests)):payload[args]=value
 metrics=[];indids={'IT':1,'tourism':2,'logistics':3,'economics':4}
 for ind,indid in indids.items():
  before=payload['baseline',ind];after=payload['scenario',ind];bm={x['skill_id']:x for x in before['all_skills']};am={x['skill_id']:x for x in after['all_skills']}
  ck('Cohort giữ 125 CV '+ind,before['kpi']['total_surveys']==after['kpi']['total_surveys']==125)
  ck('Không thêm JP/CV '+ind,before['kpi']['total_jobs']==after['kpi']['total_jobs'] and before['kpi']['total_surveys']==after['kpi']['total_surveys'])
  ck('Không mở lại skill bị ẩn '+ind,set(bm)==set(am))
  for sid,b in bm.items():
   a=am[sid];ji=sum(x['industry']==indid and x['skill_id']==sid for x in jp);ci=sum(x['industry_id']==indid and x['skill_id']==sid for x in cv)
   ck('Demand DISTINCT '+ind+'/'+str(sid),a['demand_count']==b['demand_count']+ji)
   ck('Supply DISTINCT '+ind+'/'+str(sid),a['supply_count']==b['supply_count']+ci)
   ck('Demand/Supply/Gap tính từ MySQL '+ind+'/'+str(sid),a['demand']==pct(a['demand_count'],a['demand_denom']) and a['supply']==pct(a['supply_count'],a['supply_denom']) and math.isclose(a['gap'],float(Decimal(str(a['demand']-a['supply'])).quantize(Decimal('.1'),rounding=ROUND_HALF_UP)),abs_tol=1e-9))
   if b['skill_type'] not in ('HARD','TOOL'):ck('Giữ loại ngoài phạm vi '+ind+'/'+str(sid),ji==ci==0 and a['demand']==b['demand'] and a['supply']==b['supply'])
   else:metrics.append({'industry':ind,'skill_id':sid,'skill':b['skill'],'type':b['skill_type'],'jp_denom':b['demand_denom'],'cv_denom':b['supply_denom'],'demand_before':b['demand'],'demand_scenario':a['demand'],'supply_before':b['supply'],'supply_scenario_simulated':a['supply'],'gap_before':b['gap'],'gap_scenario':a['gap'],'jp_links_added':ji,'cv_simulated_added':ci})
  ck('Có nhãn mô phỏng rõ '+ind,after['trial']['cv_skills_verified'] is False and 'KỊCH BẢN GIẢ LẬP KỸ NĂNG CV' in after['provenance'])
 for mode in ['baseline','scenario']:
  obj=payload[mode,None];ck('998 JP / 500 CV '+mode,obj['kpi']['total_jobs']==998 and obj['kpi']['total_surveys']==500)
  d.v.write('api_'+mode+'.json',obj)
 # Same original API and same Dashboard/analytics code, compare baseline counts directly.
 prod=get('baseline',base='http://127.0.0.1:8000');base=payload['baseline',None]
 signature=lambda p:{(x['skill_id'],x['demand_count'],x['supply_count'],x['demand_denom'],x['supply_denom']) for x in p['all_skills']}
 ck('BASELINE khớp API Production Q2',signature(prod)==signature(base))
 for location in ['HN','HCM','DN_CITY']:
  b=get('baseline',location=location);a=get('scenario',location=location);ck('Giữ mẫu số địa bàn '+location,b['kpi']['total_jobs']==a['kpi']['total_jobs'] and b['kpi']['total_surveys']==a['kpi']['total_surveys'])
 for path,code in [('/api/dashboard/analytics?period=2026_Q3',422),('/api/dashboard/analytics?period=2026_Q2&trial_mode=wrong',422)]:
  try:urllib.request.urlopen('http://127.0.0.1:8100'+path,timeout=20);actual=200
  except urllib.error.HTTPError as e:actual=e.code
  ck('Chặn ngoài phạm vi '+path,actual==code)
 try:urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8100/api/cv/analyze',data=b'{}',method='POST',headers={'Content-Type':'application/json'}),timeout=20);code=200
 except urllib.error.HTTPError as e:code=e.code
 ck('API trial chặn mọi POST',code==405)
 db=d.clone('scenario')
 try:
  with db.cursor() as c:
   c.execute("SELECT COUNT(*) n FROM worker_skills WHERE extraction_source='SIMULATED_ADDITION' AND proficiency_level IS NULL AND confidence_score IS NULL");ck('1550 marker mô phỏng, không tự gán trình độ',c.fetchone()['n']==1550)
   c.execute("SELECT COUNT(*) n FROM worker_skills WHERE worker_id<=500 AND extraction_source<>'SIMULATED_ADDITION'");ck('789 liên kết CV cũ giữ nguyên',c.fetchone()['n']==789)
 finally:db.close()
 # Target attainment is reported separately from invariant PASS checks.
 oldtargets=json.loads((d.v.V3/'targets_v3.json').read_text(encoding='utf8'));cvtargets=json.loads((d.v.V5/'targets_v5.json').read_text(encoding='utf8'));progress=[]
 for row in metrics:
  indid=indids[row['industry']];jt=next(t for t in oldtargets if t['period']=='2026_Q2' and t['industry']==indid and t['skill_id']==row['skill_id']);ct=next(t for t in cvtargets if t['industry_id']==indid and t['skill_id']==row['skill_id'])
  progress.append({**row,'jp_min_links_target':jt['jp_min_links'],'jp_shortfall':max(0,jt['jp_min_links']-row['jp_links_added']),'cv_simulation_min_target':ct['min_links'],'cv_scenario_shortfall':max(0,ct['min_links']-row['cv_simulated_added']),'cv_verified_new':0,'cv_actual_verified_target_met':False})
 d.v.write('metrics_before_after.json',metrics);d.v.write('target_progress.json',progress)
 with (OUT/'metrics_before_after.csv').open('w',encoding='utf-8-sig',newline='') as f:w=csv.DictWriter(f,fieldnames=list(metrics[0]));w.writeheader();w.writerows(metrics)
 d.v.write('validation_results.json',{'passed':len(checks),'failed':0,'checks':checks,'jp_inserted':len(receipt['jp_inserted']),'cv_simulated_inserted':1550,'production_mutations':0,'jp_target_shortfall_rows':sum(t['jp_shortfall']>0 for t in progress),'cv_simulation_shortfall_rows':sum(t['cv_scenario_shortfall']>0 for t in progress),'cv_verified_new':0})
 # Protect Production data as well as UI/application sources.
 d.v.a.verify_live()
 versions={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in [ROOT/'frontend/admin-web-dashboard/index.html',ROOT/'backend/core-api-backend/src/services/observed_analytics.py',ROOT/'backend/core-api-backend/src/services/skill_metrics.py']};d.v.write('application_version.json',versions)
 print(json.dumps({'passed':len(checks),'metrics_rows':len(metrics),'jp_inserted':len(receipt['jp_inserted']),'cv_simulated_inserted':1550,'production_mutations':0},ensure_ascii=False))
if __name__=='__main__':main()
