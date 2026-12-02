"""Freeze GET-only Dashboard eligibility. No database connection or apply mode."""
import collections
import concurrent.futures
import datetime
import gzip
import hashlib
import importlib.util
import json
import urllib.parse
import urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/skill_enrichment_2026_review_20261127'
BASE=OUT/'baseline_api'
KINDS=['HARD','TOOL','KNOWLEDGE','CERTIFICATION','SOFT','LANGUAGE']
INDUSTRIES={'IT':1,'tourism':2,'logistics':3,'economics':4}
PERIODS=['2026_Q1','2026_Q2','2026_Q3','2026_Q4','2026_ALL']


def table(name):return json.loads(gzip.decompress((OUT/'private_backup'/ (name+'.json.gz')).read_bytes()))


def displayed(payload,industry):
    """Match current FE: hard tabs de-dup literal names per type; soft rows retain IDs."""
    details=payload.get('industries_detail')
    details=details if isinstance(details,dict) else {}
    detail=details.get(industry,{})
    detail=detail if isinstance(detail,dict) else {}
    items=detail.get('skills',payload.get('all_skills',[]))
    seen=set();result=[]
    for row in items:
        if not isinstance(row,dict) or row.get('demand_count',0)<=0:continue
        typ=row['skill_type']
        if typ not in KINDS:continue
        token=(typ,str(row.get('skill','')).strip().lower())
        if typ in KINDS[:4] and token in seen:continue
        seen.add(token);result.append(row)
    return result


def main():
    BASE.mkdir(parents=True,exist_ok=True)
    target=OUT/'dashboard_skill_baseline.json'
    if target.exists():raise RuntimeError('Frozen baseline exists: do not silently replace it')
    plan=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'))
    module=ROOT/'backend/core-api-backend/src/services/grounded_skill_extraction.py'
    spec=importlib.util.spec_from_file_location('current_canonical',module)
    normalizer=importlib.util.module_from_spec(spec);spec.loader.exec_module(normalizer)
    requests=[(p,i,'ALL') for p in PERIODS for i in INDUSTRIES]
    requests += [(p,i,k) for p in ('2026_ALL','2026_Q2') for i in INDUSTRIES for k in KINDS]
    def fetch(args):
        period,industry,kind=args
        params={'period':period,'industry':industry,'skill_type':kind,'location_id':'all'}
        url='http://127.0.0.1:8000/api/dashboard/analytics?'+urllib.parse.urlencode(params)
        file=BASE/(period+'_'+industry+'_'+kind+'.json.gz')
        if file.exists():
            data=gzip.decompress(file.read_bytes());origin='FROZEN_GET_CAPTURE'
        else:
            with urllib.request.urlopen(url,timeout=60) as response:data=response.read()
            file.write_bytes(gzip.compress(data,mtime=0));origin='LIVE_GET_ONLY'
        payload=json.loads(data)
        return args,payload,{'request':params,'url':url,'sha256':hashlib.sha256(data).hexdigest(),'file':str(file),
            'origin':origin,'captured_at':datetime.datetime.fromtimestamp(file.stat().st_mtime,datetime.timezone(datetime.timedelta(hours=7))).isoformat()}
    values={};receipts=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        for args,payload,receipt in pool.map(fetch,requests):values[args]=payload;receipts.append(receipt)
    visible={};checks=[]
    for period in PERIODS:
        for industry in INDUSTRIES:
            rows=displayed(values[period,industry,'ALL'],industry)
            visible[period,industry]=rows
            for kind in KINDS:
                for row in rows:
                    assert row['demand_count']>0
                if period in ('2026_ALL','2026_Q2'):
                    typed=displayed(values[period,industry,kind],industry)
                    assert {r['skill_id'] for r in typed}=={r['skill_id'] for r in rows if r['skill_type']==kind},(period,industry,kind)
                    checks.append({'period':period,'industry':industry,'type':kind,'count':len(typed),'typed_all_match':True})
    # Counts actually observed after opening full lists in CUA, not operational constants.
    ui_observed={
      '2026_ALL':{'IT':[47,123,4,0,11,20],'tourism':[18,16,2,0,11,18],
                  'logistics':[42,29,7,0,11,19],'economics':[80,28,20,4,10,12]},
      '2026_Q2':{'IT':[24,84,4,0,10,4],'tourism':[3,7,0,0,10,4],
                 'logistics':[8,13,0,0,10,4],'economics':[13,8,0,0,10,4]}}
    for check in checks:
        expected=ui_observed[check['period']][check['industry']][KINDS.index(check['type'])]
        assert check['count']==expected,('UI/API mismatch',check,expected)
        check['ui_expanded_count']=expected;check['ui_api_match']=True
    published={q['quarter']:q['published'] for q in plan['quarters']}
    eligible=[];scope_summary=[]
    visible_ids={scope:{r['skill_id'] for r in rows} for scope,rows in visible.items()}
    for period in PERIODS[:4]:
        for industry,ind in INDUSTRIES.items():
            rows=visible[period,industry]
            permitted=[r for r in rows if published[period] and r['skill_id'] in visible_ids['2026_ALL',industry]]
            for row in permitted:
                eligible.append({'period':period,'industry':industry,'industry_id':ind,'skill_id':row['skill_id'],
                    'canonical_key':normalizer.canonical_skill_key(row['skill']),'type':row['skill_type'],
                    'skill':row['skill'],'demand_count':row['demand_count'],'demand_denom':row['demand_denom'],
                    'supply_count':row.get('supply_count'),'supply_denom':row.get('supply_denom'),
                    'demand_unrounded':row['demand_count']/row['demand_denom'],
                    'api_demand_rounded':row.get('demand'),'api_status':values[period,industry,'ALL'].get('status'),
                    'location_id':'all','published_gate':True})
            scope_summary.append({'period':period,'industry':industry,'industry_id':ind,'api_visible_count':len(rows),
                'eligible_count':len(permitted),'published_gate':published[period]})
    canonical_ids=collections.defaultdict(list)
    for row in eligible:canonical_ids[row['industry_id'],row['canonical_key'],row['type']].append(row['skill_id'])
    for row in eligible:row['canonical_skill_id']=min(canonical_ids[row['industry_id'],row['canonical_key'],row['type']])
    allowed={(r['industry_id'],r['period'],r['skill_id']) for r in eligible}
    violations=[{k:x[k] for k in ('kind','id','industry','quarter','skill_id','skill')} for x in plan['proposed_jp']+plan['proposed_cv']
                if (x['industry'],x['quarter'],x['skill_id']) not in allowed]
    for industry,ind in INDUSTRIES.items():
        union={r['skill_id'] for r in eligible if r['industry_id']==ind}
        scope_summary.append({'period':'2026_ALL','industry':industry,'industry_id':ind,
            'api_visible_count':len(visible['2026_ALL',industry]),'eligible_count':len(union),
            'published_gate':'UNION_OF_ELIGIBLE_QUARTERS_ONLY'})
    artifact={'status':'PASS' if not violations else 'FAIL','created_at':datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).isoformat(),
        'location_id':'all','rule':'COUNT(DISTINCT eligible explicit job_id)>0 AND displayed in industry/quarter AND Published; ALL cannot unlock a quarter',
        'snapshot_manifest_sha256':hashlib.sha256((OUT/'snapshot_manifest.json').read_bytes()).hexdigest(),
        'canonical_source_sha256':hashlib.sha256(module.read_bytes()).hexdigest(),
        'api_receipts':receipts,'ui_api_checks':checks,'eligible_rows':eligible,'scope_summary':scope_summary,
        'api_visible_rows':[{'period':p,'industry':i,**r} for (p,i),rows in visible.items() for r in rows],
        'subset_check':{'proposed_links':len(plan['proposed_jp'])+len(plan['proposed_cv']),'violations':violations,
                        'passed':not violations},
        'note':'Q3 preview is diagnostic only; Q4 REJECTED stays excluded. Display percentages rounded to zero do not override positive demand_count. No FE/filter/database edits.'}
    target.write_text(json.dumps(artifact,ensure_ascii=False,indent=2),encoding='utf8')
    import csv
    with (OUT/'ELIGIBLE_DASHBOARD_SKILLS.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(eligible[0]));writer.writeheader();writer.writerows(eligible)
    # Complete B list across all catalog IDs, industries and individual quarters.
    skills=table('skills');types={x['skill_type_id']:x['type_code'] for x in table('skill_types')}
    info_j=plan['job_info'];info_w=plan['worker_info']
    explicit=collections.defaultdict(set);inferred=collections.defaultdict(set);supply=collections.defaultdict(set)
    for r in table('job_skills'):
        info=info_j.get(str(r['job_id']))
        if info:
            dest=explicit if r['source']=='explicit' else inferred
            dest[info['industry'],info['quarter'],r['skill_id']].add(r['job_id'])
    for r in table('worker_skills'):
        info=info_w.get(str(r['worker_id']))
        if info and info['industry'] and info['quarter']:supply[info['industry'],info['quarter'],r['skill_id']].add(r['worker_id'])
    excluded_counts=collections.Counter();total=0
    with (OUT/'EXCLUDED_HIDDEN_SKILLS.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f);writer.writerow(['period','industry','industry_id','skill_id','skill','type','reason','snapshot_explicit_jp_count','snapshot_inferred_jp_count','snapshot_cv_count','api_visible','published_gate'])
        for period in PERIODS[:4]:
            for industry,ind in INDUSTRIES.items():
                for s in skills:
                    sid=s['skill_id'];token=(ind,period,sid)
                    if token in allowed:continue
                    dc,ec,sc=len(explicit[token]),len(inferred[token]),len(supply[token])
                    vis=sid in visible_ids[period,industry]
                    reason=('QUARTER_NOT_PUBLISHED_OR_REJECTED' if not published[period] else
                            'SUPPLY_ONLY_NO_JP' if dc==0 and sc else 'ESCO_ONLY_NO_EXPLICIT_JP' if dc==0 and ec else
                            'CATALOG_ONLY_NO_JP' if dc==0 else 'NOT_DISPLAYED_OR_ALIAS_DEDUPLICATED')
                    writer.writerow([period,industry,ind,sid,s['skill_name'],types[s['skill_type_id']],reason,dc,ec,sc,vis,published[period]])
                    excluded_counts[period,industry,reason]+=1;total+=1
    artifact['excluded_total']=total
    artifact['excluded_summary']=[{'period':p,'industry':i,'reason':reason,'count':n} for (p,i,reason),n in sorted(excluded_counts.items())]
    target.write_text(json.dumps(artifact,ensure_ascii=False,indent=2),encoding='utf8')
    (OUT/'supplemental_request_dashboard_skills.txt').write_text(Path('C:/Users/ADmin/.codex/attachments/ec7c1c35-3e01-4171-8878-fb027a5575e1/Pasted text.txt').read_text(encoding='utf8'),encoding='utf8')
    print(json.dumps({'status':artifact['status'],'eligible_quarter_rows':len(eligible),'excluded_rows':total,
        'ui_api_checks':len(checks),'subset_violations':violations,'scope_summary':scope_summary},ensure_ascii=True))


if __name__=='__main__':main()
