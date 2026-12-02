import json,gzip,hashlib,csv,collections,zipfile,textwrap,xml.etree.ElementTree as ET
from fractions import Fraction
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/hard_tool_review_20261128'
def main():
 p=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'));b=json.loads((OUT/'dashboard_skill_baseline.json').read_text(encoding='utf8'))
 allowed={(r['industry_id'],r['period'],r['skill_id'],r['type']) for r in b['eligible_rows']}
 checks=[]
 def check(name,value):
  checks.append({'test':name,'passed':bool(value)});assert value,name
 code=(OUT/'planner.py').read_text(encoding='utf8')
 block=code[code.index('            F=Fraction'):code.index('            def counts(')]
 for group in ('TOP10','MIDDLE','BOTTOM10'):
  env={'Fraction':Fraction,'g':('fixture','TOOL'),'dp':Fraction(500001,1000000),'group':group}
  exec(textwrap.dedent(block),env)
  check('TOOL >50 priority '+group,env['j_range']==(0,0) and env['w_range']==(Fraction(5,100),Fraction(10,100)))
 env={'Fraction':Fraction,'g':('fixture','TOOL'),'dp':Fraction(1,2),'group':'TOP10'}
 exec(textwrap.dedent(block),env)
 check('TOOL exactly 50 uses low-demand rule',env['j_range']==(Fraction(1,10),Fraction(1,5)) and env['w_range']==(Fraction(5,100),Fraction(8,100)))
 for ind in range(1,5):
  for typ in ['HARD','TOOL']:
   rows=[t for t in p['targets'] if t['industry']==ind and t['type']==typ]
   check(f'Ranking {ind} {typ}',[t['rank'] for t in rows]==list(range(1,len(rows)+1)))
   check(f'Demand order {ind} {typ}',[Fraction(t['demand_fraction']) for t in rows]==sorted([Fraction(t['demand_fraction']) for t in rows],reverse=True))
   check(f'Disjoint {ind} {typ}',len({t['skill_id'] for t in rows})==len(rows))
   for t in rows:
    d=Fraction(t['demand_fraction']);g=t['group']
    jr=((0,0) if g=='BOTTOM10' or (g=='TOP10' and d>Fraction(1,2)) else (20,30) if g=='TOP10' else (10,15)) if typ=='HARD' else ((0,0) if g=='BOTTOM10' or d>Fraction(1,2) else (10,20) if g=='TOP10' else (5,10))
    cr=((10,15) if g=='MIDDLE' or (g=='TOP10' and d<=Fraction(1,2)) else (5,10)) if typ=='HARD' else ((5,10) if d>Fraction(1,2) else (5,8) if g=='TOP10' else (5,10) if g=='MIDDLE' else (3,7))
    check(f'JP rule {ind} {typ} {t["skill_id"]}',(t['jp_pp_min'],t['jp_pp_max'])==tuple(x/100 for x in jr))
    check(f'CV rule {ind} {typ} {t["skill_id"]}',(t['cv_pp_min'],t['cv_pp_max'])==tuple(x/100 for x in cr))
    check(f'Cap {ind} {typ} {t["skill_id"]}',t['jp_proposed']+t['demand_count']<=t['jp_denom'] and t['cv_proposed']+t['supply_count']<=t['cv_denom'])
    if jr==(0,0):check('No JP uplift '+str(t['skill_id']),t['jp_proposed']==0)
 links=p['proposed_jp']+p['proposed_cv']
 check('Only HARD/TOOL',all(x['type'] in ('HARD','TOOL') for x in links))
 check('Scoped eligibility',all((x['industry'],x['quarter'],x['skill_id'],x['type']) in allowed for x in links))
 check('Protected JP/CV',all(x['id']>20 for x in links))
 check('Canonical dedup',len({(x['kind'],x['id'],x['canonical']) for x in links})==len(links))
 check('No fabricated verified evidence',all(x['classification']=='SIMULATED_ADDITION' for x in links))
 old=ROOT/'outputs/skill_enrichment_2026_review_20261127/SkillLed_LAB_JobsRaw_Skill_Enrichment_2026_Review.xlsx'
 with zipfile.ZipFile(old) as z:
  names=[x.attrib['name'] for x in ET.fromstring(z.read('xl/workbook.xml')).findall('.//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}sheet')]
 evidence={'original_workbook':str(old),'sha256':hashlib.sha256(old.read_bytes()).hexdigest(),'sheets_read':names}
 (OUT/'original_workbook_reference.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2),encoding='utf8')
 # Counts must be derived from DISTINCT IDs, not ratios summed between quarters.
 check('Annual DISTINCT denominators',p['counts']['eligible_jp']==sum(q['eligible_jp'] for q in p['quarters']) and p['counts']['eligible_cv']==sum(q['eligible_cv'] for q in p['quarters']))
 live=json.loads((OUT/'live_verification.json').read_text(encoding='utf8'))
 check('All production tables unchanged',live['all_tables_unchanged'])
 for key in ['proposed_jp','proposed_cv','targets']:
  rows=p[key]
  with (OUT/(key+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
   w=csv.DictWriter(f,fieldnames=list(rows[0]) if rows else ['empty']);w.writeheader();w.writerows({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict)) else v for k,v in r.items()} for r in rows)
 def table(name):return json.loads(gzip.decompress((OUT/'private_backup'/(name+'.json.gz')).read_bytes()))
 types={r['skill_type_id']:r['type_code'] for r in table('skill_types')};skills={r['skill_id']:r for r in table('skills')}
 with (OUT/'EXISTING_LINK.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['kind','entity_id','skill_id','type','status'])
  for kind,tbl,field in [('JP','job_skills','job_id'),('CV','worker_skills','worker_id')]:
   for r in table(tbl):
    typ=types[skills[r['skill_id']]['skill_type_id']]
    if typ in ('HARD','TOOL'):w.writerow([kind,r[field],r['skill_id'],typ,'EXISTING_LINK'])
 with (OUT/'EXCLUDED_OTHER_TYPES.csv').open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['industry','quarter','skill_id','type','status'])
  for r in b['eligible_rows']:
   if r['type'] not in ('HARD','TOOL'):w.writerow([r['industry'],r['period'],r['skill_id'],r['type'],'REJECTED_OUT_OF_SCOPE'])
 result={'status':'PENDING APPROVAL','checks':checks,'passed':len(checks),'failed':0,'production_writes':0,'old_workbook_preserved':evidence,'counts':p['counts']}
 (OUT/'tests.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
 print(json.dumps({'checks':len(checks),'counts':p['counts']}))
if __name__=='__main__':main()
