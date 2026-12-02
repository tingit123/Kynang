"""Read-only source evidence review. Never execute proposed production SQL."""
import importlib.util,json,gzip,hashlib,csv,re,collections,html
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/source_verified_hard_tool_20261128_v3'
OLD=ROOT/'outputs/hard_tool_review_20261128'
def module(p,n):
 s=importlib.util.spec_from_file_location(n,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
a=module(ROOT/'verification/prepare_jobsraw_enrichment_review_2026.py','auditv3');a.OUT=OUT;a.BACKUP=OUT/'private_backup'
def tab(n):return a.table(n)
def write(n,v): (OUT/n).write_text(json.dumps(v,ensure_ascii=False,indent=2),encoding='utf8')
def csvwrite(n,rows,headers=None):
 with (OUT/n).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=headers or list(rows[0]));w.writeheader();w.writerows(rows)
def inspect():
 manifest=json.loads((OUT/'snapshot_manifest.json').read_text(encoding='utf8'))
 prior=json.loads((OLD/'snapshot_manifest.json').read_text(encoding='utf8'))
 changed=[t for t in manifest['tables'] if manifest['tables'][t]['data_sha256']!=prior['tables'].get(t,{}).get('data_sha256')]
 write('changes_since_v2.json',changed)
 raw={x['job_id']:x for x in tab('jobs_raw')};jobs={x['job_id']:x for x in tab('jobs')};batches={x['batch_code']:x for x in tab('crawler_batches')};pos={x['position_id']:x for x in tab('positions')}
 universe=[r for r in raw.values() if batches.get(r['batch_id'],{}).get('period_code','').startswith('2026_')]
 byraw=collections.defaultdict(list)
 for j in jobs.values():byraw[j['raw_job_id']].append(j)
 def stamp(r):return r.get('first_seen_at',{}).get('$date') if isinstance(r.get('first_seen_at'),dict) else None
 valid=all(stamp(r) for r in universe)
 ordered=sorted(universe,key=lambda r:stamp(r) or '')
 valid=valid and len(ordered)>=21 and stamp(ordered[19])<stamp(ordered[20]) and all(len(byraw[r['job_id']])==1 for r in ordered[:20])
 checks={'all_2026_raw_count':len(universe),'all_have_source_first_seen':all(stamp(r) for r in universe),'boundary_has_no_tie':len(ordered)>20 and stamp(ordered[19])<stamp(ordered[20]),'one_cleaned_job_per_protected_raw':all(len(byraw[r['job_id']])==1 for r in ordered[:20]),'source_code':'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/crawlers/db_handler.py:206-216','field_definition':'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/docs/RAW_DATA_FIELDS.md:37','order_field':'jobs_raw.first_seen_at ASC; no tie-break used at boundary','status':'PASS' if valid else 'BLOCKED'}
 protected=[]
 for i,r in enumerate(ordered[:20]):
  j=byraw[r['job_id']][0]
  protected.append({'order':i+1,'job_id':j['job_id'],'raw_id':r['job_id'],'quarter':batches[r['batch_id']]['period_code'],'industry':pos[j['position_id']]['industry_id'],'first_seen_at':stamp(r),'reason':'20 thời điểm first_seen_at sớm nhất của toàn bộ RAW 2026; crawler INSERT ghi NOW()','raw_sha256':a.digest(r),'cleaned_sha256':a.digest(j),'job_skills_sha256':a.digest([x for x in tab('job_skills') if x['job_id']==j['job_id']])})
 write('protection_gate.json',checks);write('protected20_global.json',protected);csvwrite('protected20_global.csv',protected)
 if not valid:raise RuntimeError('BLOCKED: source chronology ambiguous; no proposal allowed')
 # Keep prior protections too; never silently drop historical protected IDs.
 write('protection_union.json',{'global20':[x['job_id'] for x in protected],'prior20':list(range(1,21)),'excluded_union':sorted(set(x['job_id'] for x in protected)|set(range(1,21)))})
 # Scope information may be reused only after proving input tables unchanged.
 needed=['jobs','jobs_raw','workers','cvs_raw','crawler_batches','reporting_datasets','positions','job_skills','worker_skills','skills','skill_aliases','skill_types']
 assert not(set(changed)&set(needed)), 'Refresh scope mapping before proceeding'
 seed=json.loads((OLD/'review_plan.json').read_text(encoding='utf8'));seed['proposed_jp']=[];seed['proposed_cv']=[]
 write('review_plan.json',seed)
 cap=module(OLD/'capture.py','capturev3');cap.OUT=OUT;cap.BASE=OUT/'baseline_api';cap.main()
 norm=module(ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py','canonicalv3')
 sk={x['skill_id']:x for x in tab('skills')};types={x['skill_type_id']:x['type_code'] for x in tab('skill_types')}
 aliases=collections.defaultdict(set);identity=collections.defaultdict(set)
 for x in sk.values():
  k=norm.canonical_skill_key(x['skill_name']);identity[k].add((k,types[x['skill_type_id']]))
  aliases[(k,types[x['skill_type_id']])].add(x['skill_name'])
 aliascols=list(tab('skill_aliases')[0]);write('alias_columns.json',aliascols)
 aliasname=next(k for k in aliascols if k in ('alias','alias_name','alias_text'))
 for x in tab('skill_aliases'):
  s=sk[x['skill_id']];g=(norm.canonical_skill_key(s['skill_name']),types[s['skill_type_id']]);identity[norm.canonical_skill_key(x[aliasname])].add(g)
 for x in tab('skill_aliases'):
  s=sk[x['skill_id']];g=(norm.canonical_skill_key(s['skill_name']),types[s['skill_type_id']]);v=x[aliasname]
  if identity[norm.canonical_skill_key(v)]=={g}:aliases[g].add(v)
 base=json.loads((OUT/'dashboard_skill_baseline.json').read_text(encoding='utf8'))
 eligible=[x for x in base['eligible_rows'] if x['type'] in ('HARD','TOOL')]
 existingj=collections.defaultdict(set);existingw=collections.defaultdict(set)
 for table,field,dest in [('job_skills','job_id',existingj),('worker_skills','worker_id',existingw)]:
  for x in tab(table):dest[x[field]].add(norm.canonical_skill_key(sk[x['skill_id']]['skill_name']))
 cvraw={x['cv_id']:x for x in tab('cvs_raw')};workers={x['worker_id']:x for x in tab('workers')}
 protectedids=set(x['job_id'] for x in protected)|set(range(1,21));candidates=[];rejected=[]
 for e in eligible:
  g=(e['canonical_key'],e['type']);names=sorted([v for v in aliases[g] if len(v)>=3 and identity[norm.canonical_skill_key(v)]=={g}],key=len,reverse=True)
  if not names:continue
  pattern=re.compile(r'(?<![\w+#])(?:'+'|'.join(re.escape(v) for v in names)+r')(?![\w+#])',re.I)
  for jid_s,info in seed['job_info'].items():
   jid=int(jid_s)
   if not info['eligible'] or info['industry']!=e['industry_id'] or info['quarter']!=e['period'] or jid in protectedids or g[0] in existingj[jid]:continue
   r=raw[jobs[jid]['raw_job_id']]
   for field in ('requirements','description'):
    text=html.unescape(str(r.get(field) or ''))
    matches=list(pattern.finditer(text))
    if not matches:continue
    # Entire source sentence/line is retained with offsets into the original field.
    match=matches[0];left=max(text.rfind('\n',0,match.start())+1,match.start()-250);right=text.find('\n',match.end());right=min(len(text),match.end()+350) if right<0 else min(right,match.end()+350)
    row={'candidate_id':'JP_'+str(jid)+'_'+str(e['skill_id']),'kind':'JP','id':jid,'raw_id':r['job_id'],'industry':e['industry_id'],'quarter':e['period'],'type':e['type'],'skill_id':e['skill_id'],'canonical':g[0],'skill':e['skill'],'field':field,'matched_alias':match.group(),'evidence':text[left:right],'source_field_sha256':hashlib.sha256(text.encode('utf8')).hexdigest(),'raw_sha256':a.digest(r),'offset_start':match.start(),'offset_end':match.end(),'status':'PENDING_CONTEXT_REVIEW'}
    candidates.append(row);break
  for wid_s,info in seed['worker_info'].items():
   wid=int(wid_s)
   if not info['eligible'] or info['industry']!=e['industry_id'] or info['quarter']!=e['period'] or wid<=20 or g[0] in existingw[wid]:continue
   w=workers[wid]
   if not w['cv_raw_id']:
    # No write-ready CV proposals through an unproven numeric ID fallback.
    continue
   c=cvraw.get(w['cv_raw_id'])
   if not c:continue
   text=str(c['raw_text'] or '');m=pattern.search(text)
   if m:candidates.append({'candidate_id':'CV_'+str(wid)+'_'+str(e['skill_id']),'kind':'CV','id':wid,'raw_id':c['cv_id'],'industry':e['industry_id'],'quarter':e['period'],'type':e['type'],'skill_id':e['skill_id'],'canonical':g[0],'skill':e['skill'],'field':'raw_text','matched_alias':m.group(),'evidence':text[max(0,m.start()-200):m.end()+250],'source_field_sha256':hashlib.sha256(text.encode('utf8')).hexdigest(),'raw_sha256':a.digest(c),'offset_start':m.start(),'offset_end':m.end(),'status':'PENDING_CONTEXT_REVIEW'})
 write('source_candidates.json',candidates)
 csvwrite('source_candidates.csv',candidates)
 write('cv_source_gate.json',{'workers_total':len(workers),'direct_fk':sum(bool(w['cv_raw_id']) for w in workers.values()),'missing_fk':sum(not w['cv_raw_id'] for w in workers.values()),'policy':'Không đề xuất SQL CV nếu chưa xác minh mapping nguồn; không lấy Worker ID làm CV ID.'})
 print(json.dumps({'protection':checks,'global20':[x['job_id'] for x in protected],'candidates':len(candidates),'by_skill':dict(collections.Counter((x['skill']) for x in candidates))},ensure_ascii=False))
if __name__=='__main__':inspect()
