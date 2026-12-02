"""Read-only Production audit; prepare isolated V3/V5 trial, never Production DML."""
import json,gzip,hashlib,importlib.util,collections,subprocess,secrets,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/approved_q2_trial_20261128';V3=ROOT/'outputs/source_verified_hard_tool_20261128_v3';V4=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v4';V5=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v5'
def module(p,n):
 s=importlib.util.spec_from_file_location(n,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
a=module(ROOT/'verification/prepare_jobsraw_enrichment_review_2026.py','trial_audit');a.OUT=OUT;a.BACKUP=OUT/'private_backup'
def read(p):return json.loads(p.read_text(encoding='utf8'))
def write(n,x):(OUT/n).write_text(json.dumps(x,ensure_ascii=False,indent=2,default=a.encode),encoding='utf8')
def tab(n):return a.table(n)
def prepare():
 OUT.mkdir(exist_ok=True)
 p3=read(V3/'approval_package.json');p5=read(V5/'review_package_v5.json');p4=read(V4/'review_package.json')
 for base,items in [(V3,p3['package_sha256']),(V4,p4['files_sha256']),(V5,p5['files_sha256'])]:
  for n,sha in items.items():assert hashlib.sha256((base/n).read_bytes()).hexdigest()==sha,('Package changed',n)
 assert hashlib.sha256(Path(p5['workbook_path']).read_bytes()).hexdigest()==p5['workbook_sha256']
 # Read all cells of user-required worksheets without changing workbooks.
 from openpyxl import load_workbook
 books=[(V3/'SkillLed_LAB_Source_Verified_HARD_TOOL_2026_Review_v3.xlsx',['Bang chung JP','SQL cho duyet','20 JP toan nam','Quan he bi loai','Ky nang hop le','Danh muc can luu y','Backup rollback','Can phe duyet']),(V4/'SkillLed_LAB_Clean_CV_Q2_HARD_TOOL_2026_Review_v4.xlsx',['500 CV Q2','Kich ban CV','Lien ket da co','CV bao ve','Theo nganh','SQL backup rollback']),(Path(p5['workbook_path']),['500 CV Q2','Kich ban CV','Phan loai 1550','Lien ket xac minh','CV bao ve','Muc tieu that chua dat','SQL backup rollback'])]
 receipts=[]
 for path,names in books:
  wb=load_workbook(path,read_only=True,data_only=True);meta={}
  for name in names:
   rows=[[c for c in row] for row in wb[name].iter_rows(values_only=True)];meta[name]={'rows':len(rows),'nonempty_cells':sum(c is not None for r in rows for c in r),'values_sha256':a.digest(rows)}
  wb.close();receipts.append({'path':str(path),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'sheets':meta})
 write('input_workbooks_read.json',receipts)
 if not (OUT/'snapshot_manifest.json').exists():a.snapshot()
 db=a.connect();ddlmeta={}
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   for name,sql in {
    'tables':"SELECT TABLE_NAME,ENGINE,TABLE_COLLATION,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    'columns':"SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,COLLATION_NAME,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION",
    'indexes':"SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME,SUB_PART,INDEX_TYPE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
    'fks':"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,k.ORDINAL_POSITION,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",
    'triggers':"SELECT TRIGGER_NAME,EVENT_OBJECT_TABLE,ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()",
    'checks':"SELECT t.TABLE_NAME,c.CONSTRAINT_NAME,c.CHECK_CLAUSE FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK'"}.items():c.execute(sql);ddlmeta[name]=c.fetchall()
 finally:db.rollback();db.close()
 assert not ddlmeta['triggers'],'Review nonempty triggers before cloning'
 write('clone_schema_metadata.json',ddlmeta)
 jobs={r['job_id']:r for r in tab('jobs')};raw={r['job_id']:r for r in tab('jobs_raw')};skills={r['skill_id']:r for r in tab('skills')};types={r['skill_type_id']:r['type_code'] for r in tab('skill_types')};positions={r['position_id']:r for r in tab('positions')};workers={r['worker_id']:r for r in tab('workers')};batches={r['batch_code']:r for r in tab('crawler_batches')}
 jp=read(V3/'selected_links.json');cv=read(V5/'classified_1550.json');inventory=read(V5/'workers_q2_inventory.json');prot=set(read(V3/'protection_union.json')['excluded_union']);protectedcv=set(range(1,21));norm=module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','trial_canon');key=norm.canonical_skill_key
 existingj={(r['job_id'],r['skill_id']) for r in tab('job_skills')};existingw={(r['worker_id'],r['skill_id']) for r in tab('worker_skills')};jc=collections.defaultdict(set);wc=collections.defaultdict(set)
 for r in tab('job_skills'):jc[r['job_id']].add(key(skills[r['skill_id']]['skill_name']))
 for r in tab('worker_skills'):wc[r['worker_id']].add(key(skills[r['skill_id']]['skill_name']))
 eligible={(r['industry_id'],r['skill_id'],r['skill_type']) for r in read(V4/'eligible_baseline.json')};wi={r['worker_id']:r for r in inventory};valid=[];already=[];rejected=[]
 for x in jp:
  jid=x['id'];sid=x['skill_id'];j=jobs.get(jid);r=raw.get(x['raw_id']);reason=None
  if (jid,sid) in existingj:already.append(x);continue
  if jid in prot or not j or not r or j['raw_job_id']!=x['raw_id']:reason='Job/RAW/protection mismatch'
  elif j['status']!='active' or r['batch_id']!='BATCH_2026_Q2_VERIFIED' or r['llm_processed']!=1:reason='Q2 eligibility mismatch'
  elif positions[j['position_id']]['industry_id']!=x['industry'] or (x['industry'],sid,x['type']) not in eligible:reason='Industry/eligible skill mismatch'
  elif key(skills[sid]['skill_name']) in jc[jid]:reason='Canonical already present under another ID'
  elif hashlib.sha256(str(r[x['field']] or '').encode('utf8')).hexdigest()!=x['source_field_sha256']:reason='Source evidence changed'
  if reason:rejected.append({'candidate_id':x['candidate_id'],'reason':reason})
  else:valid.append(x)
 assert len(jp)==471 and len(cv)==1550 and len(wi)==500
 assert len({(x['worker_id'],x['skill_id']) for x in cv})==1550
 for x in cv:
  wid=x['worker_id'];sid=x['skill_id'];assert wid in wi and wid not in protectedcv and x['classification']=='SIMULATED_ADDITION' and x['period']=='2026_Q2';assert x['industry_id']==wi[wid]['industry_id'] and workers[wid]['province_id']==wi[wid]['province_id'];assert (x['industry_id'],sid,x['type']) in eligible and (wid,sid) not in existingw and key(skills[sid]['skill_name']) not in wc[wid]
 q2=batches['BATCH_2026_Q2_VERIFIED'];assert q2['quality_gate_passed']==q2['published_to_dashboard']==1
 q2j=[j for j in jobs.values() if raw[j['raw_job_id']]['batch_id']=='BATCH_2026_Q2_VERIFIED' and j['status']=='active'];assert len(q2j)==998 and len([w for w in inventory if w['period']=='2026_Q2'])==500
 provenance=[x for x in ddlmeta['columns'] if x['TABLE_NAME']=='worker_skills' and x['COLUMN_NAME']=='extraction_source'][0]['COLUMN_TYPE'];assert 'SIMULATED_ADDITION' not in provenance
 write('preflight.json',{'jp_candidates':471,'jp_eligible':len(valid),'jp_already':len(already),'jp_rejected':rejected,'cv_simulated':1550,'cv_existing_q2_links':sum(r['worker_id'] in wi for r in tab('worker_skills')),'protected_jobs':sorted(prot),'protected_cvs':sorted(protectedcv),'worker_skills_provenance':provenance,'deployment':'TWO ISOLATED MYSQL COPIES; Production unchanged','production_mutations':0})
 write('jp_to_apply.json',valid);write('cv_to_apply.json',cv)
 config=OUT/'private_runtime.json'
 if not config.exists():write('private_runtime.json',{'root_password':secrets.token_urlsafe(30),'reader_password':secrets.token_urlsafe(30)})
 cfg=read(config);(OUT/'trial.env').write_text('TRIAL_ROOT_PASSWORD='+cfg['root_password']+'\nTRIAL_READER_PASSWORD='+cfg['reader_password']+'\n',encoding='utf8')
 print(json.dumps({'workbooks_read':3,'jp_eligible':len(valid),'jp_already':len(already),'jp_rejected':len(rejected),'cv_simulated':1550,'isolation_required':True,'production_mutations':0}))
if __name__=='__main__':prepare()
