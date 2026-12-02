"""Build reviewable, evidence-backed SQL; isolated SQLite dry-run only."""
import json,hashlib,collections,re,math,sqlite3,copy
from fractions import Fraction
from pathlib import Path
import prepare_source_verified_v3 as v
OUT=v.OUT;ROOT=v.ROOT
def span(typ,group,d):
 if d>Fraction(1,2):return (0,0),(5,10)
 if typ=='HARD':return ((0,0),(5,10)) if group=='BOTTOM10' else ((20,30),(5,10)) if group=='TOP10' else ((10,15),(10,15))
 return ((0,0),(3,7)) if group=='BOTTOM10' else ((10,20),(5,8)) if group=='TOP10' else ((5,10),(5,10))
def q(s):return "'"+str(s).replace("'","''")+"'"
def main():
 p=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'));base=json.loads((OUT/'dashboard_skill_baseline.json').read_text(encoding='utf8'))
 cs=json.loads((OUT/'source_candidates.json').read_text(encoding='utf8'));reviewable=json.loads((OUT/'reviewable.json').read_text(encoding='utf8'))
 assert json.loads((OUT/'protection_gate.json').read_text(encoding='utf8'))['status']=='PASS'
 prot=json.loads((OUT/'protection_union.json').read_text(encoding='utf8'));protected=set(prot['excluded_union'])
 manifest=json.loads((OUT/'snapshot_manifest.json').read_text(encoding='utf8'));original=json.loads((v.OLD/'original_workbook_reference.json').read_text(encoding='utf8'))
 # Bind this model's contextual review to the exact source excerpts it inspected.
 reject={
 'JP_127_6355':'Chỉ môi trường kiểm thử, không xác nhận kỹ năng kiểm thử của ứng viên',
 'JP_246_6355':'Đội kiểm thử là bên phối hợp, không chứng minh ứng viên thực hiện kiểm thử',
 'JP_483_6355':'Yêu cầu chất lượng bàn giao, chưa xác nhận rõ năng lực thực hiện kiểm thử',
 'JP_493_6355':'Khả năng kiểm thử của migration, chưa xác nhận kỹ năng trực tiếp',
 'JP_496_6355':'Mã dễ kiểm thử không đồng nghĩa có nhiệm vụ kiểm thử',
 'JP_563_6355':'Mã dễ kiểm thử không đồng nghĩa có nhiệm vụ kiểm thử',
 'JP_692_6355':'Mã dễ kiểm thử không đồng nghĩa có nhiệm vụ kiểm thử',
 'JP_719_6355':'Điều phối các giai đoạn, chưa đủ xác nhận trực tiếp kỹ năng kiểm thử',
 'JP_800_6355':'Phối hợp QA chưa đủ xác nhận kỹ năng kiểm thử',
 'JP_333_140':'Khớp Adobe XD qua alias, không phải Illustrator',
 'JP_545_249':'Chỉ nhắc chứng chỉ cloud, không đủ xác nhận năng lực sử dụng GCP',
 'JP_677_240':'Net Revenue Retention là chỉ số kinh doanh, không phải .NET',
 'JP_260_240':'Chỉ .NET Core cụ thể, không bổ sung thêm lớp NET chung qua substring',
 'JP_377_240':'Ngữ cảnh .Net/.Net Core cần kiểm tra tránh lớp nền tảng trùng',
 'JP_424_240':'Chỉ .Net Core cụ thể, không bổ sung thêm NET chung',
 'JP_733_240':'Chỉ NET Core, không bổ sung NET chung',
 'JP_443_1276':'Vue Router là thư viện, không phải thiết bị mạng Router',
 'JP_769_158':'Facebook Ads cụ thể, không tự chuyển thành kỹ năng Facebook chung',
 'JP_672_341':'Tên canonical bị cụt; giữ nguyên danh mục và không ghi quan hệ này',
 'JP_112_1026':'Trùng phạm vi VNACCS/VCIS trên cùng JP; ưu tiên tên đầy đủ',
 'JP_672_1026':'Trùng phạm vi VNACCS/VCIS trên cùng JP; ưu tiên tên đầy đủ',
 'JP_600_530':'Làm việc với hãng VMware chưa chứng minh dùng sản phẩm VMware',
 'JP_537_928':'Yêu cầu mua hàng khác ngữ nghĩa phân tích yêu cầu phần mềm; cần duyệt riêng',
 }
 reviewed={x['candidate_id']:hashlib.sha256(x['evidence'].encode('utf8')).hexdigest() for x in reviewable}
 decisions=[];verified=[]
 raw={x['job_id']:x for x in v.tab('jobs_raw')};jobs={x['job_id']:x for x in v.tab('jobs')};skills={x['skill_id']:x for x in v.tab('skills')}
 for x in cs:
  y=copy.deepcopy(x);cid=x['candidate_id']
  if cid not in reviewed:y.update(status='NOT_SELECTED_ZERO_JP_TARGET',reason='Bottom hoặc Demand >50%; không tăng JP, chưa xác minh ngữ nghĩa cho SQL')
  elif cid in reject:y.update(status='REJECTED',reason=reject[cid])
  else:
   assert reviewed[cid]==hashlib.sha256(x['evidence'].encode('utf8')).hexdigest()
   y.update(status='SOURCE_VERIFIED_MISSING_LINK',reason='Đã đọc ngữ cảnh: nguồn mô tả nhiệm vụ hoặc yêu cầu/công cụ ứng viên; không chỉ khớp từ')
   # Optional/alternative claims remain mentioned/preferred, never upgraded to mandatory.
   y['requirement_level']='preferred' if re.search(r'ưu tiên|lợi thế|điểm cộng|plus',x['evidence'],re.I) else 'mentioned'
   y['source_field_sha256']=hashlib.sha256(str(raw[x['raw_id']][x['field']] or '').encode('utf8')).hexdigest()
   verified.append(y)
  decisions.append(y)
 v.write('context_review_binding.json',{'reviewer':'Codex model — contextual review, pending user approval','evidence_sha256_by_candidate':reviewed,'rejected_reasons':reject})
 # Rank from the full typed positive-demand baseline, never mixed Top10.
 eligible=[x for x in base['eligible_rows'] if x['type'] in ('HARD','TOOL')]
 grouped=collections.defaultdict(list)
 for e in eligible:grouped[e['industry_id'],e['period'],e['type']].append(e)
 targets=[];selected=[]
 for (ind,period,typ),rows in grouped.items():
  rows.sort(key=lambda e:(-Fraction(e['demand_count'],e['demand_denom']),e['skill_id']))
  for i,e in enumerate(rows):
   group='TOP10' if i<10 else 'BOTTOM10' if i>=max(10,len(rows)-10) else 'MIDDLE';d=Fraction(e['demand_count'],e['demand_denom']);jr,wr=span(typ,group,d)
   n=e['demand_denom'];wn=e['supply_denom'];dc=e['demand_count'];sc=e['supply_count']
   jl=min(n-dc,math.ceil(Fraction(n*jr[0],100)));jh=min(n-dc,math.floor(Fraction(n*jr[1],100)));cl=min(wn-sc,math.ceil(Fraction(wn*wr[0],100)));ch=min(wn-sc,math.floor(Fraction(wn*wr[1],100)))
   candidates=sorted([x for x in verified if x['industry']==ind and x['quarter']==period and x['skill_id']==e['skill_id']],key=lambda x:x['id'])
   choose=min(jh,math.ceil(Fraction(n*(jr[0]+jr[1]),200))) if jh>=jl else 0
   picked=candidates[:choose] if jr[1]>0 else []
   for x in picked:x['selected']=True;selected.append(x)
   targets.append({'industry':ind,'industry_name':{'IT':'IT & Công nghệ','tourism':'Du lịch & Khách sạn','logistics':'Logistics & XNK','economics':'Kinh tế & Tài chính'}[e['industry']],'period':period,'type':typ,'rank':i+1,'group':group,'skill_id':e['skill_id'],'canonical':e['canonical_key'],'skill':e['skill'],'demand_count':dc,'supply_count':sc,'jp_denom':n,'cv_denom':wn,'jp_pp_min':jr[0]/100,'jp_pp_max':jr[1]/100,'cv_pp_min':wr[0]/100,'cv_pp_max':wr[1]/100,'jp_min_links':jl,'jp_max_links':jh,'cv_min_links':cl,'cv_max_links':ch,'jp_verified_available':len(candidates),'jp_proposed':len(picked),'cv_proposed':0,'jp_shortfall':max(0,jl-len(picked)),'cv_shortfall':cl,'evidence_status':'SOURCE_VERIFIED; PENDING APPROVAL' if picked else 'NO_APPROVED_CHANGE'})
 # Current only Q2 is Published; annual aggregation is DISTINCT ID, not summed rates.
 assert {x['period'] for x in targets}=={'2026_Q2'},'Implement multi-quarter DISTINCT aggregation before additional Published quarters'
 annual=[{**t,'period':'2026_ALL','scope_note':'DISTINCT ID của quý Published đủ điều kiện; hiện Q2'} for t in targets]
 # API ALL currently includes Q3 preview. Show its actual impact separately, without modifying scope.
 api_impact=[]
 for t in targets:
  indkey=next(k for k,val in {'IT':1,'tourism':2,'logistics':3,'economics':4}.items() if val==t['industry'])
  row=next((r for r in base['api_visible_rows'] if r['period']=='2026_ALL' and r['industry']==indkey and r['skill_id']==t['skill_id']),None)
  if row:api_impact.append({'industry':t['industry'],'skill_id':t['skill_id'],'skill':t['skill'],'period':'2026_ALL_API_WITH_Q3_PREVIEW','before_count':row['demand_count'],'denom':row['demand_denom'],'added':t['jp_proposed'],'supply_count':row['supply_count'],'supply_denom':row['supply_denom']})
 v.write('verified_links.json',verified);v.write('selected_links.json',selected);v.write('review_decisions.json',decisions);v.write('targets_v3.json',targets+annual);v.write('api_all_impact.json',api_impact)
 v.csvwrite('verified_missing_links.csv',verified);v.csvwrite('selected_jp_links.csv',selected);v.csvwrite('review_decisions.csv',decisions,headers=list(decisions[0])+['requirement_level','selected'] if 'requirement_level' not in decisions[0] else list(decisions[0])+(['selected'] if 'selected' not in decisions[0] else []))
 # SQL is only text; no mysql DML execution path in this tool.
 canon=collections.defaultdict(list);normalizer=v.module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','normfinal')
 for s in skills.values():canon[normalizer.canonical_skill_key(s['skill_name'])].append(s['skill_id'])
 protectedsql=','.join(str(i) for i in sorted(protected));sql=['-- PENDING APPROVAL. Review only. No COMMIT; default ROLLBACK.','-- Recheck backup/data hashes and every expected row count immediately before any approved transaction.','SET NAMES utf8mb4;','START TRANSACTION;'];rollback=['-- PENDING APPROVAL. Exact newly inserted rows only; never execute without matching approved execution receipt.','START TRANSACTION;']
 for x in selected:
  aliases=','.join(str(i) for i in canon[x['canonical']]);level=x['requirement_level'];jid=x['id'];sid=x['skill_id'];field=x['field'];batch='BATCH_2026_Q2_VERIFIED'
  stmt=f"INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source)\nSELECT j.job_id,{sid},{q(level)},'llm',NULL,'explicit' FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id JOIN positions p ON p.position_id=j.position_id JOIN crawler_batches b ON b.batch_code=r.batch_id JOIN reporting_datasets d ON d.dataset_id=b.period_code\nWHERE j.job_id={jid} AND r.job_id={q(x['raw_id'])} AND j.job_id NOT IN ({protectedsql}) AND p.industry_id={x['industry']} AND j.status='active' AND r.llm_processed=1 AND b.batch_code={q(batch)} AND b.status IN ('VALIDATED','PUBLISHED') AND b.quality_gate_passed=1 AND b.published_to_dashboard=1 AND d.is_published=1 AND d.status='PUBLISHED'\nAND SHA2(COALESCE(r.`{field}`,''),256)={q(x['source_field_sha256'])}\nAND EXISTS(SELECT 1 FROM skills s JOIN skill_types st USING(skill_type_id) WHERE s.skill_id={sid} AND st.type_code={q(x['type'])})\nAND NOT EXISTS(SELECT 1 FROM job_skills prev WHERE prev.job_id=j.job_id AND prev.skill_id IN ({aliases}));"
  x['sql']=stmt;sql+=['-- '+x['candidate_id']+'; expected affected rows: 1',stmt,'SELECT ROW_COUNT() AS expected_1;']
  rollback.append(f"DELETE FROM job_skills WHERE job_id={jid} AND skill_id={sid} AND requirement_level={q(level)} AND extraction_source='llm' AND source='explicit' AND confidence_score IS NULL;")
 sql+=['-- Verify all row counts and expected totals. Commit requires separate explicit approval.','ROLLBACK;'];rollback+=['-- Verify expected deleted row count against approved receipt.','ROLLBACK;']
 (OUT/'proposed_insert_REVIEW_ONLY.sql').write_text('\n'.join(sql),encoding='utf8');(OUT/'rollback_REVIEW_ONLY.sql').write_text('\n'.join(rollback),encoding='utf8')
 v.write('selected_links.json',selected)
 # Isolated local relational dry-run, not a MySQL syntax or production write test.
 db=sqlite3.connect(':memory:');db.execute('PRAGMA foreign_keys=ON');db.executescript('CREATE TABLE j(id INTEGER PRIMARY KEY);CREATE TABLE s(id INTEGER PRIMARY KEY);CREATE TABLE links(jid INTEGER REFERENCES j(id),sid INTEGER REFERENCES s(id),PRIMARY KEY(jid,sid));')
 db.executemany('INSERT INTO j VALUES(?)',[(i,) for i in jobs]);db.executemany('INSERT INTO s VALUES(?)',[(i,) for i in skills]);db.executemany('INSERT INTO links VALUES(?,?)',[(r['job_id'],r['skill_id']) for r in v.tab('job_skills')]);db.commit();before=db.execute('SELECT COUNT(*) FROM links').fetchone()[0];checks=[]
 def check(n,val):checks.append({'test':n,'passed':bool(val)});assert val,n
 check('Protected IDs disjoint',not(protected&{x['id'] for x in selected}));check('Original global20 fixed',len(prot['global20'])==20);check('No CV write while FK unresolved',all(x['kind']=='JP' for x in selected))
 allowed={(x['industry_id'],x['period'],x['skill_id'],x['type']) for x in eligible}
 db.execute('BEGIN')
 for x in selected:
  check('Eligibility '+x['candidate_id'],(x['industry'],x['quarter'],x['skill_id'],x['type']) in allowed)
  check('Canonical uniqueness '+x['candidate_id'],not any(db.execute('SELECT 1 FROM links WHERE jid=? AND sid=?',(x['id'],sid)).fetchone() for sid in canon[x['canonical']]))
  db.execute('INSERT INTO links VALUES(?,?)',(x['id'],x['skill_id']))
  check('Source hash '+x['candidate_id'],hashlib.sha256(str(raw[x['raw_id']][x['field']] or '').encode('utf8')).hexdigest()==x['source_field_sha256'])
 check('Exact row delta',db.execute('SELECT COUNT(*) FROM links').fetchone()[0]==before+len(selected))
 for t in targets:
  check('Bounds '+str(t['industry'])+' '+str(t['skill_id']),t['jp_proposed']<=t['jp_max_links'] and t['demand_count']+t['jp_proposed']<=t['jp_denom'])
  if t['group']=='BOTTOM10' or Fraction(t['demand_count'],t['jp_denom'])>Fraction(1,2):check('No demand increase '+str(t['skill_id']),t['jp_proposed']==0)
 db.rollback();check('Isolated rollback exact',db.execute('SELECT COUNT(*) FROM links').fetchone()[0]==before)
 # Actual rollback text is syntax-reviewed only; emulate exact pair removal in isolated store.
 db.execute('BEGIN');db.executemany('INSERT INTO links VALUES(?,?)',[(x['id'],x['skill_id']) for x in selected]);db.executemany('DELETE FROM links WHERE jid=? AND sid=?',[(x['id'],x['skill_id']) for x in selected]);check('Targeted reversal returns baseline',db.execute('SELECT COUNT(*) FROM links').fetchone()[0]==before);db.rollback()
 for typ in ['HARD','TOOL']:
  for g in ['TOP10','MIDDLE','BOTTOM10']:
   check(typ+' >50 priority '+g,span(typ,g,Fraction(501,1000))==((0,0),(5,10)))
 check('HARD Top <=50 CV revised',span('HARD','TOP10',Fraction(1,2))==((20,30),(5,10)))
 for path,sha in [(Path(original['original_workbook']),original['sha256'])]:check('Original workbook unchanged',hashlib.sha256(path.read_bytes()).hexdigest()==sha)
 v.write('tests_v3.json',{'status':'PENDING APPROVAL','checks':checks,'passed':len(checks),'failed':0,'dry_run':'SQLite memory FK/uniqueness/distinct/rollback; MySQL DML NOT executed'})
 summary={'status':'PENDING APPROVAL','targets_quarter':len(targets),'source_candidates':len(cs),'context_reviewed':len(reviewed),'verified_missing':len(verified),'selected_jp_links':len(selected),'selected_distinct_jp':len({x['id'] for x in selected}),'selected_cv_links':0,'rejected':len(reject),'protected_union':len(protected),'jp_min_shortfall_rows':sum(t['jp_shortfall']>0 for t in targets),'cv_min_shortfall_rows':sum(t['cv_shortfall']>0 for t in targets),'checks_passed':len(checks)}
 v.write('summary_v3.json',summary);print(json.dumps(summary,ensure_ascii=False))
if __name__=='__main__':main()
