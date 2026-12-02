"""Execute only the specifically approved two ENUM additions and accepted Q2 pairs.

Uses existing backup/manifest checks. No new backup, tables or rollback mechanism.
"""
import json,re,hashlib,datetime,sys
import preflight_production_q2_approved as p
d=p.d; OUT=p.OUT
IDENTITY='e7a2b7e8-f1b9-11f0-9ddc-cc4740d1c8b5'

def columns(cur):
 cur.execute("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,CHARACTER_SET_NAME,COLLATION_NAME,COLUMN_COMMENT,GENERATION_EXPRESSION,COLUMN_KEY,ORDINAL_POSITION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION")
 return {(r['TABLE_NAME'],r['COLUMN_NAME']):r for r in cur.fetchall()}

def identity(cur,db):
 cur.execute('SELECT DATABASE() db,@@hostname hostname,@@port port,@@server_uuid server_uuid');r=cur.fetchone()
 assert r['db']=='skill_intelligence' and r['hostname']=='LAPTOP-EOECVQC4' and r['server_uuid']==IDENTITY and db.port==r['port']==3306,r
 return r

def preserved(cur,snapshot,jpairs=(),wpairs=()):
 checks=[]
 for n,(table,ref) in enumerate(snapshot['tables'].items(),1):
  cur.execute(ref['query']);rows=cur.fetchall()
  if table=='job_skills':rows=[r for r in rows if (r['job_id'],r['skill_id']) not in jpairs]
  if table=='worker_skills':rows=[r for r in rows if (r['worker_id'],r['skill_id']) not in wpairs]
  assert d.v.a.digest(rows)==ref['data_sha256'],('Current data conflicts with accepted baseline',table)
  checks.append({'table':table,'baseline_rows_preserved':len(rows),'sha256_equal':True})
  if n%20==0:print('Integrity SELECT '+str(n)+'/60',flush=True)
 return checks

def main():
 assert '--execute-approved-enums-and-batch' in sys.argv
 assert not (OUT/'production_commit_receipt.json').exists(),'Already committed; never reapply'
 package=p.read(OUT/'review_package_sha256.json')
 for name in ['jp_insert_review.json','cv_insert_review.json','schema_proposal_NOT_EXECUTED.sql']:
  assert hashlib.sha256((OUT/name).read_bytes()).hexdigest()==package[name],('Review package drift',name)
 summary=p.read(OUT/'preflight_summary.json');assert summary['rejected']==0 and summary['existing_backups_all_60_tables_current']
 jp=p.read(OUT/'jp_insert_review.json');cv=p.read(OUT/'cv_insert_review.json');assert len(jp)==3228 and len(cv)==1550
 assert all(not x['original_exists'] and not x['reason'] for x in jp+cv)
 protected=set(p.read(p.TARGET/'protected_job_ids.json'));assert not ({x['job_id'] for x in jp}&protected) and all(x['worker_id']>20 for x in cv)
 sql='\n'.join(line for line in (OUT/'schema_proposal_NOT_EXECUTED.sql').read_text(encoding='utf8').splitlines() if not line.lstrip().startswith('--'))
 statements=[s.strip() for s in sql.split(';') if s.strip()]
 expected=["ALTER TABLE skill_intelligence.job_skills MODIFY COLUMN extraction_source ENUM('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP') NOT NULL", "ALTER TABLE skill_intelligence.worker_skills MODIFY COLUMN extraction_source ENUM('cv_llm','self_declared','course','SIMULATED_ADDITION') NOT NULL"]
 assert len(statements)==2 and [re.sub(r'\s+',' ',s) for s in statements]==expected
 p.write('explicit_enum_and_batch_approval.json',{'approved_by':'User explicit message in current conversation, 2026-11-28','scope':'Only two ENUM additions and accepted 3228 JP + 1550 CV manifest','schema_sql_sha256':package['schema_proposal_NOT_EXECUTED.sql'],'schema_approval_received':True,'new_backup':False,'new_rollback_mechanism':False})
 snapshot=d.read('snapshot_manifest.json');db=d.v.a.connect();receipt={'identity':None,'schema_statements':[],'jp_inserted':jp,'cv_inserted':cv,'committed':False,'utc_started':datetime.datetime.now(datetime.timezone.utc).isoformat()}
 try:
  with db.cursor() as c:
   receipt['identity']=identity(c,db);before=columns(c)
   c.execute('SELECT DEFAULT_CHARACTER_SET_NAME,DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=DATABASE()');defaults=c.fetchone()
   assert defaults=={'DEFAULT_CHARACTER_SET_NAME':'utf8mb4','DEFAULT_COLLATION_NAME':'utf8mb4_unicode_ci'}
   for table,old,new,statement in [
    ('job_skills',"enum('topcv_tag','llm','employer')","enum('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP')",statements[0]),
    ('worker_skills',"enum('cv_llm','self_declared','course')","enum('cv_llm','self_declared','course','SIMULATED_ADDITION')",statements[1])]:
    prior=before[table,'extraction_source'];assert prior['COLUMN_TYPE'] in (old,new) and prior['IS_NULLABLE']=='NO' and prior['COLUMN_DEFAULT'] is None and prior['COLLATION_NAME']=='utf8mb4_unicode_ci' and prior['COLUMN_COMMENT']=='' and prior['EXTRA']==''
    if prior['COLUMN_TYPE']==old:c.execute(statement);receipt['schema_statements'].append(statement)
    now=columns(c)[table,'extraction_source'];assert now['COLUMN_TYPE']==new
    assert {k:v for k,v in prior.items() if k!='COLUMN_TYPE'}=={k:v for k,v in now.items() if k!='COLUMN_TYPE'},('Column attributes changed',table)
    p.write('schema_execution_receipt.json',{'identity':receipt['identity'],'executed':receipt['schema_statements'],'column_attributes_preserved':True})
   after=columns(c);assert set(before)==set(after)
   for k in before:
    if k not in [('job_skills','extraction_source'),('worker_skills','extraction_source')]:assert before[k]==after[k],('Other schema changed',k)
   p.write('schema_before_after_check.json',{'only_two_enum_values_added':True,'other_columns_unchanged':True,'before':list(before.values()),'after':list(after.values())})
   db.begin();identity(c,db)
   # Lock the exact referenced rows while checking baseline and writing links.
   for table,col,ids in [('jobs','job_id',{x['job_id'] for x in jp}),('workers','worker_id',{x['worker_id'] for x in cv}),('skills','skill_id',{x['skill_id'] for x in jp+cv})]:
    ids=sorted(ids);c.execute('SELECT '+d.ident(col)+' FROM '+d.ident(table)+' WHERE '+d.ident(col)+' IN ('+','.join(['%s']*len(ids))+') ORDER BY '+d.ident(col)+' FOR UPDATE',ids);assert len(c.fetchall())==len(ids)
   preserved(c,snapshot)
   jsql='INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES (%s,%s,%s,%s,NULL,%s)'
   wsql='INSERT INTO worker_skills (worker_id,skill_id,proficiency_level,extraction_source,confidence_score) VALUES (%s,%s,NULL,%s,NULL)'
   jcount=wcount=0
   for start in range(0,len(jp),200):
    part=jp[start:start+200];c.executemany(jsql,[(x['job_id'],x['skill_id'],x['requirement_level'],x['extraction_source'],x['source']) for x in part]);assert c.rowcount==len(part);jcount+=c.rowcount
   for start in range(0,len(cv),200):
    part=cv[start:start+200];c.executemany(wsql,[(x['worker_id'],x['skill_id'],x['extraction_source']) for x in part]);assert c.rowcount==len(part);wcount+=c.rowcount
   assert (jcount,wcount)==(3228,1550)
   jpairs={(x['job_id'],x['skill_id']) for x in jp};wpairs={(x['worker_id'],x['skill_id']) for x in cv}
   receipt['all_60_tables_preserved']=preserved(c,snapshot,jpairs,wpairs)
   c.execute('SELECT * FROM job_skills');jm={(r['job_id'],r['skill_id']):r for r in c.fetchall()}
   c.execute('SELECT * FROM worker_skills');wm={(r['worker_id'],r['skill_id']):r for r in c.fetchall()}
   for x in jp:
    r=jm[x['job_id'],x['skill_id']];assert all(r[k]==x[k] for k in ['source','extraction_source','requirement_level']) and r['confidence_score'] is None
   for x in cv:
    r=wm[x['worker_id'],x['skill_id']];assert r['extraction_source']=='SIMULATED_ADDITION' and r['proficiency_level'] is None and r['confidence_score'] is None
   receipt.update({'jp_count':jcount,'cv_count':wcount,'total_count':jcount+wcount,'schema_attributes_preserved':True})
   p.write('transaction_precommit_verification.json',{'identity':receipt['identity'],'jp_count':jcount,'cv_count':wcount,'all_60_tables_preserved':True,'commit_requested':False})
   db.commit();receipt['committed']=True;receipt['utc_committed']=datetime.datetime.now(datetime.timezone.utc).isoformat();p.write('production_commit_receipt.json',receipt)
 except BaseException as e:
  db.rollback();p.write('production_execution_error.json',{'error':str(e),'dml_transaction_rolled_back':True,'ddl_statements_already_executed':receipt['schema_statements'],'committed_receipt':receipt['committed']});raise
 finally:db.close()
 print(json.dumps({'PRODUCTION_COMMITTED':True,'jp_inserted':3228,'cv_inserted':1550,'total':4778,'protected_and_offscope_unchanged':True}),flush=True)

if __name__=='__main__':main()
