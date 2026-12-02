import json,hashlib,collections,re,sqlite3,gzip
from fractions import Fraction
import prepare_clean_cv_q2_v4 as v
ROOT=v.ROOT;OUT=v.OUT
def main(live=False):
 read=lambda n:json.loads((OUT/n).read_text(encoding='utf8'));targets=read('targets_v4.json');sim=read('simulated_cv_links.json');real=read('verified_cv_links.json');inventory=read('workers_q2_inventory.json');schema=read('snapshot_manifest.json');checks=[]
 def ck(n,val):checks.append({'test':n,'passed':bool(val)});assert val,n
 ids={w['worker_id'] for w in inventory};protected={w['worker_id'] for w in read('protected_cvs.json')};norm=v.module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','cv_norm_qa');key=norm.canonical_skill_key
 ck('Đúng 500 CV riêng biệt',len(ids)==len(inventory)==500);ck('Phân kỳ manifest không gồm Q3 hoặc 2025',all(w['period']=='2026_Q2' for w in inventory));ck('Địa bàn giữ PROPOSED_ESTIMATE',all(w['allocation_label']=='PROPOSED_ESTIMATE' for w in inventory));ck('20 CV được bảo vệ',protected==set(range(1,21)))
 eligible={(e['industry_id'],e['skill_id'],e['skill_type']) for e in read('eligible_baseline.json')};byid={w['worker_id']:w for w in inventory}
 ck('Không có kỹ năng mới đủ bằng chứng trong tập hợp lệ',not real)
 for x in sim:
  wid=x['worker_id'];ck('Tập CV/skill hợp lệ '+str(wid)+'/'+str(x['skill_id']),wid in ids and wid not in protected and (x['industry_id'],x['skill_id'],x['type']) in eligible and byid[wid]['industry_id']==x['industry_id'])
  ck('Không thêm canonical đã có '+str(wid)+'/'+str(x['skill_id']),x['canonical'] not in byid[wid]['existing_canonical'])
  ck('Mô phỏng không có quyền Production '+str(wid)+'/'+str(x['skill_id']),x['evidence_status']=='SIMULATED_ADDITION' and x['production_allowed'] is False)
 ck('Không trùng canonical trong kịch bản',len({(x['worker_id'],x['canonical']) for x in sim})==len(sim))
 for ind in range(1,5):
  ck('Mỗi ngành 125 CV '+str(ind),len([w for w in inventory if w['industry_id']==ind])==125)
  for typ in ['HARD','TOOL']:
   ts=[t for t in targets if t['industry_id']==ind and t['type']==typ];ck('Hạng riêng không chồng '+str(ind)+typ,[t['rank'] for t in ts]==list(range(1,len(ts)+1)) and len({t['skill_id'] for t in ts})==len(ts))
   ck('Demand giảm dần '+str(ind)+typ,[Fraction(t['demand_count'],t['jp_denom']) for t in ts]==sorted([Fraction(t['demand_count'],t['jp_denom']) for t in ts],reverse=True))
 for t in targets:
  label=str(t['industry_id'])+'/'+str(t['skill_id']);g=t['group'];d=Fraction(t['demand_count'],t['jp_denom']);expected=(5,10) if d>Fraction(1,2) else (10,15) if t['type']=='HARD' and g=='MIDDLE' else (5,10) if t['type']=='HARD' else (5,8) if g=='TOP10' else (5,10) if g=='MIDDLE' else (3,7)
  ck('Khoảng Supply '+label,(t['pp_min'],t['pp_max'])==expected)
  selected={x['worker_id'] for x in sim if x['industry_id']==t['industry_id'] and x['skill_id']==t['skill_id']};ck('Đếm DISTINCT kịch bản '+label,len(selected)==t['simulated_links'])
  ck('Không vượt 100% '+label,t['supply_count']+t['verified_selected']+t['simulated_links']<=t['cv_denom'])
  ck('Khoảng số nguyên khả thi '+label,t['simulated_links']+t['verified_selected']<=t['max_links'])
  existing={w['worker_id'] for w in inventory if w['industry_id']==t['industry_id'] and t['skill_id'] in w['existing_skill_ids']};ck('Baseline khớp danh sách CV '+label,len(existing)==t['supply_count'] and not(existing&selected))
 # Only an isolated mathematical scenario is evaluated; no SQL DML for it.
 sql='-- NO EXECUTABLE DML. No CLEAN_VERIFIED_MISSING_LINK selected.\n-- Simulation is not eligible for worker_skills or Production Analytics.\n'
 (OUT/'proposed_cv_SQL_REVIEW_ONLY.sql').write_text(sql,encoding='utf8');(OUT/'rollback_cv_SQL_REVIEW_ONLY.sql').write_text('-- NO OPERATION: no Production CV changes proposed or executed.\n',encoding='utf8')
 db=sqlite3.connect(':memory:');db.executescript('CREATE TABLE scenario(worker_id INTEGER, canonical TEXT, PRIMARY KEY(worker_id,canonical));');db.commit();db.execute('BEGIN');db.executemany('INSERT INTO scenario VALUES(?,?)',[(x['worker_id'],x['canonical']) for x in sim]);ck('Dry-run SQLite chỉ kịch bản',db.execute('SELECT COUNT(*) FROM scenario').fetchone()[0]==len(sim));db.rollback();ck('Rollback kịch bản cô lập',db.execute('SELECT COUNT(*) FROM scenario').fetchone()[0]==0);db.close()
 # Old JP proposal stays pending and byte-for-byte identical.
 old=ROOT/'outputs/source_verified_hard_tool_20261128_v3';package=json.loads((old/'approval_package.json').read_text(encoding='utf8'))
 for name,sha in package['package_sha256'].items():ck('Giữ nguyên hồ sơ V3 '+name,hashlib.sha256((old/name).read_bytes()).hexdigest()==sha)
 if live:
  db=v.a.connect();verification={}
  try:
   with db.cursor() as c:
    c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
    for table,meta in schema['tables'].items():
     c.execute(meta['query']);rows=c.fetchall();same=v.a.digest(rows)==meta['data_sha256'];verification[table]={'same_sha256':same,'count':len(rows)};ck('MySQL không đổi '+table,same)
    # Integrity only, never use JD or RAW content for the CV evidence proposal.
    protected_j=json.loads((old/'protection_union.json').read_text(encoding='utf8'))['excluded_union'];ids_sql=','.join(str(i) for i in protected_j)
    for table,field in [('jobs','job_id'),('job_skills','job_id')]:
     c.execute('SELECT * FROM `'+table+'` WHERE `'+field+'` IN ('+ids_sql+') ORDER BY '+('job_id,skill_id' if table=='job_skills' else 'job_id'));rows=c.fetchall();baseline=[r for r in json.loads(gzip.decompress((old/'private_backup'/(table+'.json.gz')).read_bytes())) if r['job_id'] in protected_j];ck('JP bảo vệ không đổi '+table,v.a.digest(rows)==v.a.digest(baseline))
  finally:db.rollback();db.close()
  v.write('live_verification.json',{'production_mutations':0,'tables':verification,'no_cv_raw_read':True,'protected_jp_integrity_checked':True})
 v.write('tests_v4.json',{'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'checks':checks,'dry_run':'SQLite memory — isolated simulation only; no Production DML','raw_fk_required':False})
 print(json.dumps({'passed':len(checks),'simulation_links':len(sim),'production_cv_inserts':0},ensure_ascii=False))
if __name__=='__main__':main(live=True)
