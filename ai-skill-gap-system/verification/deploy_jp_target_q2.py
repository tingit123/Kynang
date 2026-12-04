"""Add JP TARGET only to guarded isolated third clone; never connect to Production."""
import json,hashlib,collections,sys,datetime
import prepare_jp_target_q2 as p
d=p.d; OUT=p.OUT

def preserved(db,manifest,exclude=()):
 keys={(r['job_id'],r['skill_id']) for r in exclude}
 with db.cursor() as c:
  for table,ref in manifest['tables'].items():
   c.execute(ref['query']);rows=c.fetchall()
   if table=='job_skills':rows=[r for r in rows if (r['job_id'],r['skill_id']) not in keys]
   assert d.v.a.digest(rows)==ref['data_sha256'],('Unexpected mutation',table)

def plan():
 targets=p.read('frozen_demand_plan.json'); candidates=p.read('source_review_candidates.json')
 prior=json.loads((d.v.V3/'review_decisions.json').read_text(encoding='utf8'))
 rejected={(x['id'],x['skill_id']):x['reason'] for x in prior if x['status']=='REJECTED'}
 # Context reviewed from the actual source excerpts; ambiguous mentions stay unverified.
 reject_ids={'JP_TARGET_677_240','JP_TARGET_443_1276','JP_TARGET_600_530','JP_TARGET_761_6394','JP_TARGET_410_6394','JP_TARGET_666_6394','JP_TARGET_278_6394','JP_TARGET_538_6394','JP_TARGET_545_248','JP_TARGET_693_248','JP_TARGET_545_249','JP_TARGET_197_6385','JP_TARGET_256_6385','JP_TARGET_793_6385','JP_TARGET_235_6385','JP_TARGET_528_6385','JP_TARGET_984_6385','JP_TARGET_930_6358','JP_TARGET_171_6377','JP_TARGET_294_6377','JP_TARGET_171_6360','JP_TARGET_499_6360','JP_TARGET_876_6360','JP_TARGET_878_6360','JP_TARGET_881_6360','JP_TARGET_985_6360','JP_TARGET_537_928'}
 raw={r['job_id']:r for r in p.tab('jobs_raw')}; reviews=[]; verified=collections.defaultdict(list)
 for x in candidates:
  reason=rejected.get((x['job_id'],x['skill_id']))
  if not reason and (x['candidate_id'] in reject_ids or x['skill'] in ('PM','Kiểm thử','GCP','ECUS (VNACCS')):reason='Ngữ cảnh mơ hồ, nhắc đội phối hợp/chứng chỉ/sản phẩm khác hoặc chưa đủ căn cứ canonical; không coi là bằng chứng'
  field=str(raw[x['raw_id']].get(x['field']) or '')
  assert hashlib.sha256(field.encode('utf8')).hexdigest()==x['source_field_sha256'] and x['excerpt'] in field
  r={**x,'status':'REJECTED' if reason else 'SOURCE_VERIFIED_SUPPLEMENT','reason':reason or 'Đã đọc ngữ cảnh: yêu cầu/công cụ hoặc nhiệm vụ trực tiếp, có trích đoạn và SHA văn bản nguồn'};reviews.append(r)
  if not reason:verified[x['industry_id'],x['skill_id']].append(r)
 proposals=[];load=collections.Counter();canonical_pairs=set()
 for t in targets:
  n=t['missing_job_links'];pool=set(t['candidate_job_ids']);chosen=[]
  for x in verified[t['industry_id'],t['skill_id']]:
   if len(chosen)==n:break
   if x['job_id'] in pool:chosen.append((x['job_id'],x))
  chosen_ids={jid for jid,_ in chosen}
  # Deterministic balancing only distributes the explicitly labelled hypothetical links.
  for jid in sorted(pool-chosen_ids,key=lambda jid:(load[jid],hashlib.sha256(f"{t['skill_id']}:{jid}".encode()).hexdigest())):
   if len(chosen)==n:break
   if (jid,t['canonical']) not in canonical_pairs:chosen.append((jid,None))
  assert len(chosen)==n,('TARGET_NOT_FEASIBLE',t['industry_id'],t['skill_id'])
  for jid,evidence in chosen:
   assert (jid,t['canonical']) not in canonical_pairs
   canonical_pairs.add((jid,t['canonical']));load[jid]+=1
   proposals.append({'job_id':jid,'skill_id':t['skill_id'],'industry_id':t['industry_id'],'skill':t['skill'],'type':t['type'],'canonical':t['canonical'],'period':'2026_Q2','classification':'SOURCE_VERIFIED_SUPPLEMENT' if evidence else 'SCENARIO_SIMULATED_JP','source':'explicit' if evidence else 'SCENARIO_SIMULATED_JP','extraction_source':'llm' if evidence else 'SCENARIO_SIMULATED_JP','requirement_level':'mentioned','evidence':evidence})
 assert not ({r['job_id'] for r in proposals}&set(p.read('protected_job_ids.json')))
 assert len({(x['job_id'],x['skill_id']) for x in proposals})==len(proposals)
 p.write('context_review.json',reviews);p.write('jp_target_manifest.json',proposals)
 p.csvwrite('jp_target_manifest.csv',[{k:v for k,v in x.items() if k!='evidence'} for x in proposals])
 summary={'links':len(proposals),'classification':dict(collections.Counter(x['classification'] for x in proposals)),'reviewed_source_candidates':len(reviews),'source_candidates_rejected':sum(x['status']=='REJECTED' for x in reviews),'protected_overlap':0,'cv_changes':0}
 p.write('proposal_summary.json',summary);print(json.dumps(summary,ensure_ascii=False),flush=True)

def apply():
 assert not (OUT/'apply_receipt.json').exists(),'Refuse applying twice'
 assert p.read('clone_jp_target.json')['all_tables_exact']
 rows=p.read('jp_target_manifest.json');snapshot=p.read('snapshot_manifest.json');db=d.clone('jp_target')
 norm=d.v.module(d.ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','target_apply_key')
 try:
  preserved(db,snapshot)
  with db.cursor() as c:
   c.execute("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='job_skills' AND COLUMN_NAME='extraction_source'");old=c.fetchone()['COLUMN_TYPE'];assert old in ("enum('topcv_tag','llm','employer')","enum('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP')"),old
   c.execute("ALTER TABLE job_skills MODIFY extraction_source ENUM('topcv_tag','llm','employer','SCENARIO_SIMULATED_JP') NOT NULL")
   db.begin();c.execute('SELECT skill_id,skill_name FROM skills');keys={r['skill_id']:norm.canonical_skill_key(r['skill_name']) for r in c.fetchall()}
   c.execute('SELECT job_id,skill_id FROM job_skills');existing={(r['job_id'],keys[r['skill_id']]) for r in c.fetchall()};protected=set(p.read('protected_job_ids.json'))
   for x in rows:
    assert x['job_id'] not in protected and (x['job_id'],keys[x['skill_id']]) not in existing
    c.execute("SELECT j.raw_job_id,p.industry_id,r.batch_id,st.type_code skill_type FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id JOIN positions p ON p.position_id=j.position_id JOIN skills s ON s.skill_id=%s JOIN skill_types st ON st.skill_type_id=s.skill_type_id WHERE j.job_id=%s AND j.status='active'",(x['skill_id'],x['job_id']));scope=c.fetchone();assert scope and scope['batch_id']=='BATCH_2026_Q2_VERIFIED' and scope['industry_id']==x['industry_id'] and scope['skill_type']==x['type']
    if x['evidence']:
     e=x['evidence'];assert scope['raw_job_id']==e['raw_id'];c.execute('SELECT '+d.ident(e['field'])+' value FROM jobs_raw WHERE job_id=%s',(e['raw_id'],));value=str(c.fetchone()['value'] or '');assert hashlib.sha256(value.encode()).hexdigest()==e['source_field_sha256'] and e['excerpt'] in value
    else:assert x['source']==x['extraction_source']=='SCENARIO_SIMULATED_JP' and x['requirement_level']=='mentioned'
    c.execute('INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES (%s,%s,%s,%s,NULL,%s)',(x['job_id'],x['skill_id'],x['requirement_level'],x['extraction_source'],x['source']));assert c.rowcount==1;existing.add((x['job_id'],keys[x['skill_id']]))
   preserved(db,snapshot,rows);db.commit()
   p.write('apply_receipt.json',{'batch':'Q2_2026_V3_V5_JP_DEMAND_TARGET_TRIAL','committed':True,'hostname':'skillled-q2-jp-target','jp_inserted':rows,'cv_changes':0,'production_mutations':0,'manifest_sha256':hashlib.sha256((OUT/'jp_target_manifest.json').read_bytes()).hexdigest(),'utc':datetime.datetime.now(datetime.timezone.utc).isoformat()})
 except BaseException:db.rollback();raise
 finally:db.close()
 print('COMMITTED ISOLATED JP TARGET ONLY',len(rows),flush=True)

def rollback(level,commit=False):
 rows=p.read('apply_receipt.json')['jp_inserted'];db=d.clone('jp_target');old=d.read('apply_receipt.json')
 try:
  db.begin()
  with db.cursor() as c:
   for x in rows:
    c.execute('DELETE FROM job_skills WHERE job_id=%s AND skill_id=%s AND source=%s AND extraction_source=%s AND requirement_level=%s AND confidence_score IS NULL',(x['job_id'],x['skill_id'],x['source'],x['extraction_source'],x['requirement_level']));assert c.rowcount==1
   if level==2:
    for x in old['jp_inserted']:
     c.execute("DELETE FROM job_skills WHERE job_id=%s AND skill_id=%s AND source='explicit' AND extraction_source='llm' AND requirement_level=%s AND confidence_score IS NULL",(x['job_id'],x['skill_id'],x['requirement_level']));assert c.rowcount==1
    for x in old['cv_inserted']:
     c.execute("DELETE FROM worker_skills WHERE worker_id=%s AND skill_id=%s AND extraction_source='SIMULATED_ADDITION' AND proficiency_level IS NULL AND confidence_score IS NULL",(x['worker_id'],x['skill_id']));assert c.rowcount==1
   preserved(db,p.read('snapshot_manifest.json') if level==1 else d.read('snapshot_manifest.json'))
  if commit:db.commit()
  else:db.rollback()
  p.write(f'rollback_level_{level}'+('_committed.json' if commit else '_dry_run.json'),{'level':level,'all_60_table_data_hashes_restored':True,'transaction_committed':commit,'target_kept_for_user':not commit,'production_mutations':0})
 finally:db.close()

if __name__=='__main__':
 mode=sys.argv[1]
 if mode=='plan':plan()
 elif mode=='apply':apply()
 elif mode=='rollback-dry-run':
  rollback(1);rollback(2);print('BOTH ROLLBACK LEVELS PASS; TARGET KEPT')
 elif mode=='rollback':
  assert '--confirm-jp-target' in sys.argv
  rollback(int(sys.argv[2]),True)
 else:raise ValueError(mode)
