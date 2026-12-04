import json,hashlib,collections
from fractions import Fraction
import prepare_source_verified_v3 as v
def main():
 out=v.OUT;read=lambda n:json.loads((out/n).read_text(encoding='utf8'))
 selected=read('selected_links.json');targets=read('targets_v3.json');scope=read('review_plan.json');manifest=read('snapshot_manifest.json');prot=set(read('protection_union.json')['excluded_union']);checks=[]
 def ck(n,x):checks.append({'test':n,'passed':bool(x)});assert x,n
 js=v.tab('job_skills');ws=v.tab('worker_skills')
 for t in targets:
  jids={int(i) for i,info in scope['job_info'].items() if info['eligible'] and info['industry']==t['industry'] and (t['period']=='2026_ALL' or info['quarter']==t['period'])}
  wids={int(i) for i,info in scope['worker_info'].items() if info['eligible'] and info['industry']==t['industry'] and (t['period']=='2026_ALL' or info['quarter']==t['period'])}
  before={x['job_id'] for x in js if x['skill_id']==t['skill_id'] and x['source']=='explicit' and x['job_id'] in jids}
  supply={x['worker_id'] for x in ws if x['skill_id']==t['skill_id'] and x['worker_id'] in wids}
  adds={x['id'] for x in selected if x['skill_id']==t['skill_id'] and x['id'] in jids}
  label=str(t['industry'])+'/'+t['period']+'/'+str(t['skill_id'])
  ck('API JP baseline count '+label,len(before)==t['demand_count'] and len(jids)==t['jp_denom'])
  ck('API CV baseline count '+label,len(supply)==t['supply_count'] and len(wids)==t['cv_denom'])
  ck('DISTINCT verified after '+label,len(before|adds)==t['demand_count']+t['jp_proposed'] and not(before&adds))
 for t in [x for x in targets if x['period']=='2026_Q2']:
  allrow=next(x for x in targets if x['period']=='2026_ALL' and x['skill_id']==t['skill_id'] and x['industry']==t['industry'])
  ck('Annual union '+str(t['industry'])+'/'+str(t['skill_id']),t['jp_proposed']==allrow['jp_proposed'] and t['jp_denom']==allrow['jp_denom'])
 for k in ['HARD','TOOL']:
  for ind in range(1,5):
   ts=[x for x in targets if x['type']==k and x['industry']==ind and x['period']=='2026_Q2'];ranks=[x['rank'] for x in ts]
   ck('Independent ranking '+k+str(ind),ranks==list(range(1,len(ts)+1)) and len({x['skill_id'] for x in ts})==len(ts))
   ck('Descending original Demand '+k+str(ind),[Fraction(x['demand_count'],x['jp_denom']) for x in ts]==sorted([Fraction(x['demand_count'],x['jp_denom']) for x in ts],reverse=True))
 ck('Protected 40 union excluded',not(prot&{x['id'] for x in selected}))
 for table,meta in manifest['tables'].items():
  ck('Independent backup file SHA '+table,hashlib.sha256(__import__('pathlib').Path(meta['path']).read_bytes()).hexdigest()==meta['file_sha256'])
 live=read('live_verification.json');ck('All 60 live tables unchanged',live['all_tables_unchanged'] and len(live['tables'])==60)
 ck('GET smoke checks',all(x.get('status')==200 for x in live['api']) and live['frontend']['status']==200)
 ck('No triggers that could cause side effects',not read('triggers.json'))
 ck('Transactional relation tables',all(x['ENGINE']=='InnoDB' for x in read('storage_engines.json')))
 for table in ['job_skills','worker_skills']:
  fk=read('foreign_keys.json');ck('Existing FK verified '+table,len([x for x in fk if x['TABLE_NAME']==table and x['REFERENCED_TABLE_NAME']])==2)
 # Source catalog type remains authoritative; whitelist type conflicts are disclosed, not retyped.
 oldtypes={(t['industry'],t['skill_id']):t for t in scope['targets']}
 conflicts=[{'industry':t['industry'],'skill_id':t['skill_id'],'skill':t['skill'],'database_type':t['type'],'policy':'Giữ loại MySQL/API; whitelist cũ không nhất quán loại, không đổi danh mục','proposed':t['jp_proposed']} for t in targets if t['period']=='2026_Q2' and not oldtypes[t['industry'],t['skill_id']]['allowed']]
 v.write('whitelist_type_review.json',conflicts)
 v.write('package_qa.json',{'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'checks':checks})
 files=['selected_jp_links.csv','selected_links.json','proposed_insert_REVIEW_ONLY.sql','rollback_REVIEW_ONLY.sql','snapshot_manifest.json','protected20_global.csv','protection_union.json','context_review_binding.json','targets_v3.json','tests_v3.json','package_qa.json']
 receipts={n:hashlib.sha256((out/n).read_bytes()).hexdigest() for n in files}
 v.write('approval_package.json',{'status':'PENDING APPROVAL','database':'skill_intelligence','production_writes':0,'jp_links':len(selected),'jp_ids':sorted({x['id'] for x in selected}),'cv_links':0,'protected_global20':sorted(set(read('protection_union.json')['global20'])),'additional_prior_protected20':sorted(set(range(1,21))),'package_sha256':receipts,'approval_required':'Phê duyệt riêng đúng các file/hashes, không chấp thuận CV, schema, RAW/CLEANED hoặc Published','execute_policy':'Không có apply mode. Khi được duyệt: SELECT/FOR UPDATE preconditions + source/canonical/API hashes, transaction rollback ngay nếu bất kỳ ROW_COUNT !=1; chỉ COMMIT đúng ID được duyệt. Ghi receipt độc lập ngoài MySQL.','rollback_policy':'Chỉ cặp mới trong receipt đã commit, đối chiếu thuộc tính và hash trước khi xóa; dừng nếu dữ liệu thay đổi kể từ commit.'})
 print(json.dumps({'package_checks_passed':len(checks),'whitelist_type_conflicts':len(conflicts)},ensure_ascii=False))
if __name__=='__main__':main()
