"""SELECT-only preflight of the accepted batch. Reuse existing backups; no apply/DDL."""
import json,gzip,hashlib,collections,datetime,csv,html
from pathlib import Path
import deploy_approved_q2_trial as d

ROOT=d.ROOT;OUT=ROOT/'outputs/production_q2_deployment_20261128';TARGET=ROOT/'outputs/jp_target_q2_20261128'
def read(path):return json.loads(Path(path).read_text(encoding='utf8'))
def write(name,value):(OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2,default=d.v.a.encode),encoding='utf8')
def csvwrite(name,rows):
 with (OUT/name).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)

def main():
 OUT.mkdir(exist_ok=True)
 approved_files=read(TARGET/'delivery_sha256.json')
 for name,sha in approved_files.items():assert hashlib.sha256((TARGET/name).read_bytes()).hexdigest()==sha,('Accepted trial package drift',name)
 approval=Path('C:/Users/ADmin/.codex/attachments/619c1502-6051-46e6-81e7-e47e9bd451ad/Pasted text.txt')
 write('authorization_reference.json',{'user_request_file':str(approval),'sha256':hashlib.sha256(approval.read_bytes()).hexdigest(),'accepted_trial_manifest_sha256':approved_files['jp_target_manifest.json'],'no_new_backup_or_rollback_mechanism':True,'schema_approval_received':False})
 # Preserve existing original backup; verify every file and compare with current Production.
 snapshot=d.read('snapshot_manifest.json');live={};hashes={};schema={}
 for table,ref in snapshot['tables'].items():
  data=Path(ref['path']).read_bytes();assert hashlib.sha256(data).hexdigest()==ref['file_sha256'];raw=gzip.decompress(data);assert hashlib.sha256(raw).hexdigest()==ref['data_sha256'];assert len(json.loads(raw))==ref['rows']
 db=d.v.a.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   c.execute('SELECT DATABASE() db,@@hostname hostname,@@port port,@@server_uuid server_uuid,VERSION() version');identity=c.fetchone();assert identity['db']=='skill_intelligence' and identity['hostname']=='LAPTOP-EOECVQC4' and db.port==identity['port']==3306
   for number,(table,ref) in enumerate(snapshot['tables'].items(),1):
    c.execute(ref['query']);rows=c.fetchall();sha=d.v.a.digest(rows);hashes[table]={'rows_now':len(rows),'rows_backup':ref['rows'],'current_sha256':sha,'existing_backup_sha256':ref['data_sha256'],'matches_existing_backup':sha==ref['data_sha256']}
    if table in ('jobs','jobs_raw','job_skills','workers','worker_skills','skills','skill_types','positions','skill_aliases','reporting_datasets','crawler_batches'):live[table]=rows
    if number%15==0:print('SELECT verified '+str(number)+'/60 tables',flush=True)
   c.execute("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('job_skills','worker_skills') ORDER BY TABLE_NAME,ORDINAL_POSITION");schema['columns']=c.fetchall()
   c.execute("SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('job_skills','worker_skills') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX");schema['indexes']=c.fetchall()
   c.execute("SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('job_skills','worker_skills') AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION");schema['foreign_keys']=c.fetchall()
 finally:db.rollback();db.close()
 write('production_identity.json',identity);write('existing_backup_verification.json',{'new_backup_created':False,'backup_manifest':str(d.OUT/'snapshot_manifest.json'),'tables':hashes,'all_60_tables_match':all(x['matches_existing_backup'] for x in hashes.values())});write('schema_readonly.json',schema)
 jobs={r['job_id']:r for r in live['jobs']};raw={r['job_id']:r for r in live['jobs_raw']};positions={r['position_id']:r for r in live['positions']};skills={r['skill_id']:r for r in live['skills']};types={r['skill_type_id']:r['type_code'] for r in live['skill_types']};workers={r['worker_id']:r for r in live['workers']}
 batches={r['batch_code']:r for r in live['crawler_batches']};datasets={r['dataset_id']:r for r in live['reporting_datasets']};batch=batches['BATCH_2026_Q2_VERIFIED'];dataset=datasets['2026_Q2']
 assert batch['status'] in ('VALIDATED','PUBLISHED') and batch['quality_gate_passed']==1 and batch['published_to_dashboard']==1 and dataset['is_published']==1 and dataset['status']=='PUBLISHED'
 qjobs={jid for jid,j in jobs.items() if j['status']=='active' and raw[j['raw_job_id']]['batch_id']=='BATCH_2026_Q2_VERIFIED'}
 inventory=read(d.v.V5/'workers_q2_inventory.json');wi={r['worker_id']:r for r in inventory}
 assert len(qjobs)==998 and len(wi)==500 and all(d.v.a.digest(workers[wid])==w['worker_sha256'] for wid,w in wi.items())
 norm=d.v.module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','production_preflight_canonical');keys={sid:norm.canonical_skill_key(s['skill_name']) for sid,s in skills.items()}
 existingj={(r['job_id'],r['skill_id']):r for r in live['job_skills']};existingw={(r['worker_id'],r['skill_id']):r for r in live['worker_skills']};jc=collections.defaultdict(set);wc=collections.defaultdict(set)
 for r in live['job_skills']:jc[r['job_id']].add(keys[r['skill_id']])
 for r in live['worker_skills']:wc[r['worker_id']].add(keys[r['skill_id']])
 old=d.read('apply_receipt.json');new=read(TARGET/'jp_target_manifest.json');proof={ (x['id'],x['skill_id']):x for x in d.read('jp_to_apply.json')};cvproof={(x['worker_id'],x['skill_id']):x for x in d.read('cv_to_apply.json')}
 oldpairs={(r['job_id'],r['skill_id']) for r in old['jp_inserted']};newpairs={(r['job_id'],r['skill_id']) for r in new};intersection=oldpairs&newpairs
 frozen={(r['industry_id'],r['skill_id']):r for r in read(TARGET/'frozen_demand_plan.json')};protected=set(read(TARGET/'protected_job_ids.json'))
 jmanifest=[];wmanifest=[];errors=[]
 allj={}
 for r in old['jp_inserted']:allj[r['job_id'],r['skill_id']]={**r,'classification':'V3_SOURCE_VERIFIED','evidence':proof[r['job_id'],r['skill_id']]}
 for r in new:
  k=(r['job_id'],r['skill_id'])
  if k in allj:assert allj[k]['source']==r['source'] and allj[k]['extraction_source']==r['extraction_source'],('Overlapping metadata conflict',k)
  else:allj[k]=r
 for (jid,sid),r in sorted(allj.items()):
  j=jobs[jid];ind=positions[j['position_id']]['industry_id'];t=frozen.get((ind,sid));reason=[];current=existingj.get((jid,sid));e=r['evidence']
  if jid in protected:reason.append('PROTECTED_JOB')
  if jid not in qjobs or not t:reason.append('OUT_OF_APPROVED_SCOPE')
  if types[skills[sid]['skill_type_id']] not in ('HARD','TOOL') or not t or t['demand_baseline_count']<=0:reason.append('INELIGIBLE_SKILL')
  if not current and keys[sid] in jc[jid]:reason.append('CANONICAL_DUPLICATE')
  if current and any(current.get(k)!=r[k] for k in ['source','extraction_source','requirement_level']):reason.append('EXISTING_METADATA_CONFLICT')
  if e:
   field=e['field'];text=str(raw[j['raw_job_id']].get(field) or '');excerpt=e.get('excerpt',e.get('evidence'));expected_raw=e.get('raw_id')
   # V3 display excerpts decode HTML entities; SHA always binds the exact untouched raw field.
   literal_or_display=excerpt in text or (r['classification']=='V3_SOURCE_VERIFIED' and excerpt in html.unescape(text))
   if j['raw_job_id']!=expected_raw or hashlib.sha256(text.encode('utf8')).hexdigest()!=e['source_field_sha256'] or not literal_or_display:reason.append('SOURCE_EVIDENCE_CHANGED')
  elif r['source']!='SCENARIO_SIMULATED_JP' or r['extraction_source']!='SCENARIO_SIMULATED_JP' or r['requirement_level']!='mentioned':reason.append('WRONG_SIMULATION_PROVENANCE')
  status='REJECTED' if reason else 'ALREADY_EXISTS_IDENTICAL' if current else 'INSERT_AFTER_SCHEMA_APPROVAL'
  x={'job_id':jid,'skill_id':sid,'industry_id':ind,'period':'2026_Q2','type':types[skills[sid]['skill_type_id']],'canonical':keys[sid],'source_classification':r['classification'],'source':r['source'],'extraction_source':r['extraction_source'],'requirement_level':r['requirement_level'],'original_exists':bool(current),'insert_status':status,'reason':' | '.join(reason)};jmanifest.append(x)
  if reason:errors.append(x)
 for r in old['cv_inserted']:
  wid,sid=r['worker_id'],r['skill_id'];source=cvproof[wid,sid];w=wi[wid];current=existingw.get((wid,sid));reason=[]
  if wid<=20:reason.append('PROTECTED_CV')
  if (w['industry_id'],sid) not in frozen:reason.append('OUT_OF_APPROVED_SCOPE')
  if types[skills[sid]['skill_type_id']] not in ('HARD','TOOL'):reason.append('INELIGIBLE_SKILL')
  if not current and keys[sid] in wc[wid]:reason.append('CANONICAL_DUPLICATE')
  if current and (current['extraction_source']!='SIMULATED_ADDITION' or current['proficiency_level'] is not None or current['confidence_score'] is not None):reason.append('EXISTING_METADATA_CONFLICT')
  if workers[wid]['province_id']!=source['province_id'] or w['industry_id']!=source['industry_id']:reason.append('CV_COHORT_CHANGED')
  x={'worker_id':wid,'skill_id':sid,'industry_id':w['industry_id'],'province_id':w['province_id'],'period':'2026_Q2','type':types[skills[sid]['skill_type_id']],'canonical':keys[sid],'source_classification':'SIMULATED_ADDITION','extraction_source':'SIMULATED_ADDITION','original_exists':bool(current),'insert_status':'REJECTED' if reason else 'ALREADY_EXISTS_IDENTICAL' if current else 'INSERT_AFTER_SCHEMA_APPROVAL','reason':' | '.join(reason)};wmanifest.append(x)
  if reason:errors.append(x)
 write('jp_insert_review.json',jmanifest);write('cv_insert_review.json',wmanifest);csvwrite('jp_insert_review.csv',jmanifest);csvwrite('cv_insert_review.csv',wmanifest)
 assert len(allj)==len(jmanifest)==3228 and len(wmanifest)==1550
 assert len({(r['worker_id'],keys[r['skill_id']]) for r in wmanifest})==len(wmanifest)
 assert len({(r['job_id'],keys[r['skill_id']]) for r in jmanifest})==len(jmanifest)
 source_constraints={r['TABLE_NAME']:r['COLUMN_TYPE'] for r in schema['columns'] if r['COLUMN_NAME']=='extraction_source'}
 need_schema=not('SCENARIO_SIMULATED_JP' in source_constraints['job_skills'] and 'SIMULATED_ADDITION' in source_constraints['worker_skills'])
 summary={'status':'PENDING_APPROVAL_SCHEMA' if need_schema and not errors else 'PREFLIGHT_FAILED' if errors else 'PREFLIGHT_PASS','production':identity,'jp_union_count':len(allj),'v3_count':len(oldpairs),'jp_target_new_count':len(newpairs),'v3_jp_target_intersection':len(intersection),'jp_sources':dict(collections.Counter(r['source_classification'] for r in jmanifest)),'jp_insert':sum(not x['original_exists'] and not x['reason'] for x in jmanifest),'cv_insert':sum(not x['original_exists'] and not x['reason'] for x in wmanifest),'identical_already_exists':sum(x['original_exists'] and not x['reason'] for x in jmanifest+wmanifest),'rejected':len(errors),'errors':errors,'cohort':{'jobs':len(qjobs),'cvs':len(wi),'jp_by_industry':dict(collections.Counter(positions[jobs[jid]['position_id']]['industry_id'] for jid in qjobs)),'cv_by_industry':dict(collections.Counter(w['industry_id'] for w in wi.values()))},'current_enum':source_constraints,'schema_approval_needed':need_schema,'production_inserted':0,'production_committed':False,'new_backup_created':False,'new_rollback_mechanism_created':False,'existing_backups_all_60_tables_current':all(x['matches_existing_backup'] for x in hashes.values())}
 write('preflight_summary.json',summary)
 # Proposal only. DDL is not executed by this script, nor is any Production DML.
 ddl="""-- CHỈ ĐỀ XUẤT, CHƯA THỰC THI; cần phê duyệt schema riêng.
-- Đúng MySQL skill_intelligence, @@hostname=LAPTOP-EOECVQC4, cổng 3306.
ALTER TABLE skill_intelligence.job_skills
  MODIFY COLUMN extraction_source ENUM('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP') NOT NULL;
ALTER TABLE skill_intelligence.worker_skills
  MODIFY COLUMN extraction_source ENUM('cv_llm','self_declared','course','SIMULATED_ADDITION') NOT NULL;
"""
 (OUT/'schema_proposal_NOT_EXECUTED.sql').write_text(ddl,encoding='utf8')
 sql=['-- DML ĐỀ XUẤT; CHƯA THỰC THI. Chỉ chạy qua executor kiểm tra identity/manifest/schema/transaction.','START TRANSACTION;']
 for x in jmanifest:
  if x['original_exists'] or x['reason']:continue
  sql.append(f"INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES ({x['job_id']},{x['skill_id']},'{x['requirement_level']}','{x['extraction_source']}',NULL,'{x['source']}');")
 for x in wmanifest:
  if x['original_exists'] or x['reason']:continue
  sql.append(f"INSERT INTO worker_skills (worker_id,skill_id,proficiency_level,extraction_source,confidence_score) VALUES ({x['worker_id']},{x['skill_id']},NULL,'SIMULATED_ADDITION',NULL);")
 sql.append('-- COMMIT chỉ qua executor sau kiểm tra bất biến; không chạy file này thủ công.');(OUT/'approved_manifest_insert_PROPOSED.sql').write_text('\n'.join(sql),encoding='utf8')
 write('review_package_sha256.json',{name:hashlib.sha256((OUT/name).read_bytes()).hexdigest() for name in ['authorization_reference.json','jp_insert_review.json','cv_insert_review.json','existing_backup_verification.json','schema_readonly.json','preflight_summary.json','schema_proposal_NOT_EXECUTED.sql','approved_manifest_insert_PROPOSED.sql']})
 print(json.dumps({k:v for k,v in summary.items() if k not in ('errors','production')},ensure_ascii=False),flush=True)

if __name__=='__main__':main()
