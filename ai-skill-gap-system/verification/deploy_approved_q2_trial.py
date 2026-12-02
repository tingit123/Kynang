"""Apply the user-approved V3/V5 trial ONLY to two new isolated MySQL servers."""
import json,re,gzip,hashlib,datetime,concurrent.futures,sys,time
from pathlib import Path
import pymysql
import prepare_approved_q2_trial as v
ROOT=v.ROOT;OUT=v.OUT
def read(n):return json.loads((OUT/n).read_text(encoding='utf8'))
def clone(mode):
 port={'baseline':13308,'scenario':13309,'jp_target':13310}[mode];cfg=read('private_runtime.json')
 for attempt in range(10):
  try:
   c=pymysql.connect(host='127.0.0.1',port=port,user='root',password=cfg['root_password'],database='skill_intelligence',charset='utf8mb4',cursorclass=pymysql.cursors.DictCursor,autocommit=False,connect_timeout=5,read_timeout=60,write_timeout=60);break
  except pymysql.OperationalError:
   if attempt==9:raise
   time.sleep(2)
 with c.cursor() as cur:
  cur.execute('SELECT @@hostname h,DATABASE() d,@@server_uuid u');identity=cur.fetchone()
 assert identity['h']=='skillled-q2-'+mode.replace('_','-') and identity['d']=='skill_intelligence' and c.port in (13308,13309,13310),identity
 return c
def decode(x):
 if isinstance(x,dict):
  if '$date' in x:return x['$date']
  if '$decimal' in x:return x['$decimal']
  if '$bytes' in x:return bytes.fromhex(x['$bytes'])
 return x
def ident(s):assert re.fullmatch('[A-Za-z0-9_]+',s);return '`'+s+'`'
def schema_statements(db,metadata=None):
 meta=metadata or read('clone_schema_metadata.json');ddls=[];fks=[]
 for t in meta['tables']:
  name=t['TABLE_NAME'];columns=[]
  for c in [x for x in meta['columns'] if x['TABLE_NAME']==name]:
   col=ident(c['COLUMN_NAME'])+' '+c['COLUMN_TYPE']
   if c['COLLATION_NAME']:col+=' COLLATE '+c['COLLATION_NAME']
   col+=' NULL' if c['IS_NULLABLE']=='YES' else ' NOT NULL'
   if c['GENERATION_EXPRESSION']:
    col+=' GENERATED ALWAYS AS ('+c['GENERATION_EXPRESSION']+') '+('STORED' if 'STORED' in c['EXTRA'] else 'VIRTUAL')
   else:
    default=c['COLUMN_DEFAULT']
    if default is not None:col+=' DEFAULT '+(str(default) if re.fullmatch(r'current_timestamp(?:\(\d*\))?',str(default),re.I) else db.escape(default))
    elif c['IS_NULLABLE']=='YES':col+=' DEFAULT NULL'
    extra=c['EXTRA'].replace('DEFAULT_GENERATED','').strip()
    if extra:col+=' '+extra
   columns.append(col)
  indexes={}
  for r in [x for x in meta['indexes'] if x['TABLE_NAME']==name]:indexes.setdefault(r['INDEX_NAME'],[]).append(r)
  for nameidx,rs in indexes.items():
   vals=','.join(ident(r['COLUMN_NAME'])+('('+str(r['SUB_PART'])+')' if r['SUB_PART'] else '') for r in rs)
   prefix='PRIMARY KEY' if nameidx=='PRIMARY' else ('UNIQUE KEY '+ident(nameidx) if not rs[0]['NON_UNIQUE'] else ('FULLTEXT KEY ' if rs[0]['INDEX_TYPE']=='FULLTEXT' else 'KEY ')+ident(nameidx))
   columns.append(prefix+' ('+vals+')')
  for ck in [x for x in meta['checks'] if x['TABLE_NAME']==name]:columns.append('CONSTRAINT '+ident(ck['CONSTRAINT_NAME'])+' CHECK ('+ck['CHECK_CLAUSE']+')')
  ddl='CREATE TABLE '+ident(name)+' ('+','.join(columns)+') ENGINE='+t['ENGINE']+' DEFAULT CHARSET=utf8mb4 COLLATE='+t['TABLE_COLLATION']
  if t['AUTO_INCREMENT']:ddl+=' AUTO_INCREMENT='+str(t['AUTO_INCREMENT'])
  ddls.append(ddl)
 constraints={}
 for r in meta['fks']:constraints.setdefault((r['TABLE_NAME'],r['CONSTRAINT_NAME']),[]).append(r)
 for (table,name),rs in constraints.items():
  r=rs[0];fks.append('ALTER TABLE '+ident(table)+' ADD CONSTRAINT '+ident(name)+' FOREIGN KEY ('+','.join(ident(x['COLUMN_NAME']) for x in rs)+') REFERENCES '+ident(r['REFERENCED_TABLE_NAME'])+' ('+','.join(ident(x['REFERENCED_COLUMN_NAME']) for x in rs)+') ON UPDATE '+r['UPDATE_RULE']+' ON DELETE '+r['DELETE_RULE'])
 return ddls,fks
def initialize(mode,copy_folder=None):
 folder=Path(copy_folder) if copy_folder else OUT
 localread=lambda name:json.loads((folder/name).read_text(encoding='utf8'))
 receipt=folder/('clone_'+mode+'.json')
 if receipt.exists():return localread(receipt.name)
 db=clone(mode);manifest=localread('snapshot_manifest.json')
 try:
  with db.cursor() as c:
   c.execute('SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');assert c.fetchone()['n']==0,'Refuse nonempty clone; never reset volumes'
   c.execute('SET FOREIGN_KEY_CHECKS=0');ddls,fks=schema_statements(db,localread('clone_schema_metadata.json'))
   for sql in ddls:c.execute(sql)
   for number,(table,meta) in enumerate(manifest['tables'].items(),1):
    rows=json.loads(gzip.decompress(Path(meta['path']).read_bytes()))
    if rows:
     cols=list(rows[0]);sql='INSERT INTO '+ident(table)+' ('+','.join(ident(k) for k in cols)+') VALUES ('+','.join('%s' for _ in cols)+')'
     for start in range(0,len(rows),500):c.executemany(sql,[tuple(decode(r[k]) for k in cols) for r in rows[start:start+500]])
     db.commit()
    if number%20==0:print(mode+': cloned '+str(number)+'/'+str(len(manifest['tables']))+' tables',flush=True)
   for sql in fks:c.execute(sql)
   c.execute('SET FOREIGN_KEY_CHECKS=1')
   cfg=read('private_runtime.json');c.execute("CREATE USER 'analytics_reader'@'%%' IDENTIFIED BY %s",(cfg['reader_password'],));c.execute("GRANT SELECT ON skill_intelligence.* TO 'analytics_reader'@'%'")
   result={}
   for table,meta in manifest['tables'].items():
    c.execute(meta['query']);rows=c.fetchall();same=v.a.digest(rows)==meta['data_sha256'];assert same,('Clone differs',mode,table);result[table]={'count':len(rows),'same_sha256':same}
   c.execute('SELECT @@hostname h,@@server_uuid u');identity=c.fetchone()
   value={'mode':mode,'identity':identity,'tables':result,'all_tables_exact':True,'production_mutations':0};receipt.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf8');return value
 finally:db.close()
def apply():
 assert not (OUT/'apply_receipt.json').exists(),'Refuse applying twice'
 db=clone('scenario');jp=read('jp_to_apply.json');cv=read('cv_to_apply.json');manifest=read('snapshot_manifest.json');record={'mode':'ISOLATED_SCENARIO_ONLY','jp_inserted':[],'cv_inserted':[],'production_mutations':0,'provenance':'SIMULATED_ADDITION','applied_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat()}
 # Bind the actual write set to the exact approved workbook rows, not just counts.
 from openpyxl import load_workbook
 p3=json.loads((v.V3/'approval_package.json').read_text(encoding='utf8'));p5=json.loads((v.V5/'review_package_v5.json').read_text(encoding='utf8'))
 path3=v.V3/'SkillLed_LAB_Source_Verified_HARD_TOOL_2026_Review_v3.xlsx';path5=Path(p5['workbook_path'])
 assert hashlib.sha256(path3.read_bytes()).hexdigest()==p3['package_sha256'][path3.name]
 assert hashlib.sha256(path5.read_bytes()).hexdigest()==p5['workbook_sha256']
 wb3=load_workbook(path3,read_only=True,data_only=True);approvedj={(int(r[0]),int(r[1]),str(r[2]),str(r[3]),str(r[5])) for r in wb3['SQL cho duyet'].iter_rows(min_row=5,max_col=6,values_only=True) if r[0] is not None};wb3.close()
 assert {(x['id'],x['skill_id'],str(x['raw_id']),x['candidate_id'],x['sql']) for x in jp}<=approvedj
 wb5=load_workbook(path5,read_only=True,data_only=True);approvedw={(int(r[1]),int(r[2])) for r in wb5['Phan loai 1550'].iter_rows(min_row=5,max_col=13,values_only=True) if r[0] is not None and r[7]=='SIMULATED_ADDITION'};wb5.close()
 assert {(x['worker_id'],x['skill_id']) for x in cv}==approvedw and len(approvedw)==1550
 assert not({x['id'] for x in jp}&set(json.loads((v.V3/'protection_union.json').read_text(encoding='utf8'))['excluded_union']))
 assert all(x['worker_id']>20 and x['period']=='2026_Q2' for x in cv)
 try:
  with db.cursor() as c:
   c.execute("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='worker_skills' AND COLUMN_NAME='extraction_source'");prior=c.fetchone()['COLUMN_TYPE'];assert prior=="enum('cv_llm','self_declared','course')"
   # DDL exclusively on isolated scenario. Production schema is never touched.
   c.execute("ALTER TABLE worker_skills MODIFY extraction_source ENUM('cv_llm','self_declared','course','SIMULATED_ADDITION') NOT NULL")
   db.begin()
   for x in jp:
    c.execute(x['sql']);assert c.rowcount==1,('JP guard failed',x['candidate_id']);record['jp_inserted'].append({'job_id':x['id'],'skill_id':x['skill_id'],'requirement_level':x['requirement_level'],'source':'explicit','extraction_source':'llm'})
   for x in cv:
    c.execute('INSERT INTO worker_skills (worker_id,skill_id,proficiency_level,extraction_source,confidence_score) VALUES (%s,%s,NULL,%s,NULL)',(x['worker_id'],x['skill_id'],'SIMULATED_ADDITION'));assert c.rowcount==1;record['cv_inserted'].append({'worker_id':x['worker_id'],'skill_id':x['skill_id']})
   assert len(record['jp_inserted'])==len(jp) and len(record['cv_inserted'])==1550
   # Same transaction preserves every baseline row and every off-scope table.
   for table,meta in manifest['tables'].items():
    c.execute(meta['query']);rows=c.fetchall()
    if table=='job_skills':pairs={(x['job_id'],x['skill_id']) for x in record['jp_inserted']};rows=[r for r in rows if (r['job_id'],r['skill_id']) not in pairs]
    if table=='worker_skills':pairs={(x['worker_id'],x['skill_id']) for x in record['cv_inserted']};rows=[r for r in rows if (r['worker_id'],r['skill_id']) not in pairs]
    assert v.a.digest(rows)==meta['data_sha256'],('Unexpected mutation',table)
   db.commit();record['committed']=True;v.write('apply_receipt.json',record)
 except BaseException:db.rollback();raise
 finally:db.close()
 print(json.dumps({'committed_to_isolated_scenario':True,'jp_inserted':len(record['jp_inserted']),'cv_simulated_inserted':len(record['cv_inserted']),'production_mutations':0}),flush=True)
def rollback_dry_run(commit=False):
 r=read('apply_receipt.json');db=clone('scenario');manifest=read('snapshot_manifest.json')
 try:
  db.begin()
  with db.cursor() as c:
   for x in r['cv_inserted']:
    c.execute("DELETE FROM worker_skills WHERE worker_id=%s AND skill_id=%s AND extraction_source='SIMULATED_ADDITION' AND proficiency_level IS NULL AND confidence_score IS NULL",(x['worker_id'],x['skill_id']));assert c.rowcount==1
   for x in r['jp_inserted']:
    c.execute("DELETE FROM job_skills WHERE job_id=%s AND skill_id=%s AND requirement_level=%s AND extraction_source='llm' AND source='explicit' AND confidence_score IS NULL",(x['job_id'],x['skill_id'],x['requirement_level']));assert c.rowcount==1
   for table,meta in manifest['tables'].items():c.execute(meta['query']);assert v.a.digest(c.fetchall())==meta['data_sha256'],('Rollback not baseline',table)
  if commit:db.commit()
  else:db.rollback()
  v.write('rollback_receipt.json' if commit else 'rollback_dry_run.json',{'mode':'APPROVED_ISOLATED_ROLLBACK_COMMITTED' if commit else 'ISOLATED_MYSQL_TRANSACTION_ROLLED_BACK','restored_data_hashes_match_baseline':True,'scenario_kept_for_user':not commit,'jp_pairs':len(r['jp_inserted']),'cv_pairs':len(r['cv_inserted']),'production_mutations':0})
 finally:db.close()
def main():
 mode=sys.argv[1]
 if mode=='initialize':
  with concurrent.futures.ThreadPoolExecutor(max_workers=2) as p:list(p.map(initialize,['baseline','scenario']))
 elif mode=='apply':apply()
 elif mode=='rollback-dry-run':rollback_dry_run()
 elif mode=='rollback':
  assert '--confirm-isolated-q2' in sys.argv,'Explicit isolated rollback confirmation required'
  rollback_dry_run(commit=True)
 else:raise ValueError(mode)
if __name__=='__main__':main()
