"""Freeze existing isolated SCENARIO; plan only the missing Q2 Demand increment."""
import json,gzip,hashlib,collections,math,re,datetime,csv
from pathlib import Path
from fractions import Fraction
import deploy_approved_q2_trial as d
ROOT=d.ROOT;OUT=ROOT/'outputs/jp_target_q2_20261128';OLD=d.OUT
def read(n,base=OUT):return json.loads((base/n).read_text(encoding='utf8'))
def write(n,x):(OUT/n).write_text(json.dumps(x,ensure_ascii=False,indent=2,default=d.v.a.encode),encoding='utf8')
def tab(n):return json.loads(gzip.decompress((OUT/'private_backup'/(n+'.json.gz')).read_bytes()))
def csvwrite(n,rows,fields=None):
 with (OUT/n).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields or list(rows[0]));w.writeheader();w.writerows(rows)
def snapshot():
 (OUT/'private_backup').mkdir(parents=True,exist_ok=True)
 if (OUT/'snapshot_manifest.json').exists():return
 original=read('snapshot_manifest.json',OLD);applied=read('apply_receipt.json',OLD);jpkeys={(x['job_id'],x['skill_id']) for x in applied['jp_inserted']};cvkeys={(x['worker_id'],x['skill_id']) for x in applied['cv_inserted']};db=d.clone('scenario');manifest={'source':'Existing V3/V5 isolated SCENARIO','tables':{}};meta={}
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   for table,ref in original['tables'].items():
    c.execute(ref['query']);rows=c.fetchall();oldrows=rows
    if table=='job_skills':oldrows=[r for r in rows if (r['job_id'],r['skill_id']) not in jpkeys]
    if table=='worker_skills':oldrows=[r for r in rows if (r['worker_id'],r['skill_id']) not in cvkeys]
    assert d.v.a.digest(oldrows)==ref['data_sha256'],('V3/V5 drift',table)
    data=d.v.a.canonical_json(rows).encode('utf8');path=OUT/'private_backup'/(table+'.json.gz');path.write_bytes(gzip.compress(data,mtime=0));manifest['tables'][table]={'rows':len(rows),'query':ref['query'],'data_sha256':hashlib.sha256(data).hexdigest(),'file_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'path':str(path)}
   oldmeta=read('clone_schema_metadata.json',OLD)
   c.execute('SELECT TABLE_NAME,ENGINE,TABLE_COLLATION,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE=\'BASE TABLE\' ORDER BY TABLE_NAME');meta['tables']=c.fetchall()
   c.execute('SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION');meta['columns']=c.fetchall()
   for k in ['indexes','fks','triggers','checks']:meta[k]=oldmeta[k]
 finally:db.rollback();db.close()
 write('snapshot_manifest.json',manifest);write('clone_schema_metadata.json',meta)
def prepare():
 OUT.mkdir(exist_ok=True);snapshot();norm=d.v.module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','jp_target_key');key=norm.canonical_skill_key
 protected=set(json.loads((d.v.V3/'protection_union.json').read_text(encoding='utf8'))['excluded_union']);targets=json.loads((d.v.V5/'targets_v5.json').read_text(encoding='utf8'));jobs={r['job_id']:r for r in tab('jobs')};raw={r['job_id']:r for r in tab('jobs_raw')};positions={r['position_id']:r for r in tab('positions')};skills={r['skill_id']:r for r in tab('skills')};keys={sid:key(s['skill_name']) for sid,s in skills.items()}
 existing=collections.defaultdict(set);demand=collections.defaultdict(set)
 for r in tab('job_skills'):
  existing[r['job_id']].add(keys[r['skill_id']])
  if r['source']=='explicit':demand[r['skill_id']].add(r['job_id'])
 ids_by_ind=collections.defaultdict(set)
 for jid,j in jobs.items():
  if raw[j['raw_job_id']]['batch_id']=='BATCH_2026_Q2_VERIFIED' and j['status']=='active':ids_by_ind[positions[j['position_id']]['industry_id']].add(jid)
 assert sum(map(len,ids_by_ind.values()))==998
 oldproof=json.loads((d.v.V3/'verified_links.json').read_text(encoding='utf8'));plan=[];source_candidates=[];spares=[]
 for t in targets:
  ind=t['industry_id'];sid=t['skill_id'];g=t['group'];typ=t['type'];ids=ids_by_ind[ind];n=len(ids);b=t['demand_count'];now=len(demand[sid]&ids);fraction=Fraction(b,n)
  lo,hi=(0,0) if g=='BOTTOM10' or fraction>Fraction(1,2) else (20,30) if typ=='HARD' and g=='TOP10' else (10,15) if typ=='HARD' else (10,20) if g=='TOP10' else (5,10)
  minadd=math.ceil(Fraction(n*lo,100));maxadd=math.floor(Fraction(n*hi,100));minimum=min(n,b+minadd);maximum=min(n,b+maxadd);missing=max(0,minimum-now)
  pool=sorted(jid for jid in ids-protected if keys[sid] not in existing[jid]);spare=[p for p in oldproof if p['skill_id']==sid and p['industry']==ind and p['id'] in pool and hashlib.sha256(str(raw[p['raw_id']][p['field']] or '').encode('utf8')).hexdigest()==p['source_field_sha256']]
  for p in spare:
   if missing:spares.append(p)
  # Raw positive text matches are candidates for semantic review, never automatically verified.
  pattern=re.compile(r'(?<![\w+#])'+re.escape(t['skill'])+r'(?![\w+#])',re.I)
  for jid in pool if missing else []:
   r=raw[jobs[jid]['raw_job_id']]
   for field in ['requirements','description']:
    text=str(r.get(field) or '');match=pattern.search(text)
    if match:
     left=max(0,text.rfind('\n',0,match.start())+1,match.start()-150);right=text.find('\n',match.end());right=min(len(text),match.end()+250) if right<0 else min(right,match.end()+250)
     source_candidates.append({'candidate_id':f'JP_TARGET_{jid}_{sid}','job_id':jid,'raw_id':r['job_id'],'skill_id':sid,'skill':t['skill'],'type':typ,'industry_id':ind,'field':field,'excerpt':text[left:right],'source_field_sha256':hashlib.sha256(text.encode('utf8')).hexdigest(),'status':'PENDING_CONTEXT_REVIEW'});break
  entry={**t,'jp_denom':n,'demand_baseline_count':b,'demand_v3_count':now,'demand_min_count':minimum,'demand_max_count':maximum,'jp_pp_min':lo,'jp_pp_max':hi,'missing_job_links':missing,'available_canonical_free_jobs':len(pool),'candidate_job_ids':pool,'canonical':keys[sid],'source_verified_spares':len(spare),'status':'TARGET_FEASIBLE' if len(pool)>=missing and now<=maximum else 'TARGET_NOT_FEASIBLE','forbidden_v3_increase':lo==hi==0 and now!=b}
  assert not entry['forbidden_v3_increase'],('Unexpected V3 forbidden increment; preserve source and review',sid)
  plan.append(entry)
 write('frozen_demand_plan.json',plan);write('source_review_candidates.json',source_candidates);write('previous_verified_spares_for_deficits.json',spares);write('protected_job_ids.json',sorted(protected))
 summary={'skills_total':len(plan),'skills_missing':sum(p['missing_job_links']>0 for p in plan),'missing_links_total':sum(p['missing_job_links'] for p in plan),'feasible_skill_rows':sum(p['status']=='TARGET_FEASIBLE' for p in plan),'source_text_candidates':len(source_candidates),'prior_verified_spares_for_deficits':len(spares),'cv_links_to_modify':0,'root_cause':'V3 selected only source-verified missing links; existing evidence insufficient for target intervals. Target increases are anchored to frozen BASELINE, not V3.'};write('plan_summary.json',summary);print(json.dumps(summary,ensure_ascii=False),flush=True)
if __name__=='__main__':prepare()
