"""Local review revision only; MySQL access is SELECT-only through existing auditor."""
import importlib.util,json,gzip,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/hard_tool_review_20261128'
OLD=ROOT/'outputs/skill_enrichment_2026_review_20261127'
def load(path,name):
 s=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def setup():
 OUT.mkdir(parents=True,exist_ok=True)
 original=(ROOT/'verification/prepare_jobsraw_enrichment_review_2026.py').read_text(encoding='utf8')
 text=original.replace("outputs/skill_enrichment_2026_review_20261127","outputs/hard_tool_review_20261128")
 text=text.replace("x.get('ui_api_match') and x.get('typed_all_match')","x.get('typed_all_match')")
 text=text.replace("ranked = [g for g in groups if demand[g] & jids", "ranked = [g for g in groups if g[1] in ('HARD','TOOL') and demand[g] & jids")
 text=text.replace("(-Fraction(len(demand[g] & jids), len(jids)), min(set(groups[g]) & eligible_by_industry[ind]))", "(g[1],-Fraction(len(demand[g] & jids), len(jids)), min(set(groups[g]) & eligible_by_industry[ind]))")
 text=text.replace("for index, g in enumerate(ranked):", "for absolute_index, g in enumerate(ranked):\n            index=sum(gg[1]==g[1] for gg in ranked[:absolute_index])\n            type_count=sum(gg[1]==g[1] for gg in ranked)")
 text=text.replace("len(ranked)-10","type_count-10")
 start=text.index('            j_range = ');end=text.index('            def counts(',start)
 text=text[:start]+'''            F=Fraction
            if g[1]=='HARD':
                j_range=(F(0),F(0)) if group=='BOTTOM10' or (group=='TOP10' and dp>F(1,2)) else (F(20,100),F(30,100)) if group=='TOP10' else (F(10,100),F(15,100))
                w_range=(F(10,100),F(15,100)) if group=='MIDDLE' or (group=='TOP10' and dp<=F(1,2)) else (F(5,100),F(10,100))
            elif dp>F(1,2):
                j_range=(F(0),F(0));w_range=(F(5,100),F(10,100))
            elif group=='TOP10':
                j_range=(F(10,100),F(20,100));w_range=(F(5,100),F(8,100))
            elif group=='MIDDLE':
                j_range=(F(5,100),F(10,100));w_range=(F(5,100),F(10,100))
            else:
                j_range=(F(0),F(0));w_range=(F(3,100),F(7,100))
'''+text[end:]
 text=text.replace('SKILLLED_TARGET_2026_REVIEW_20261127','SKILLLED_HARD_TOOL_20261128')
 (OUT/'planner.py').write_text(text,encoding='utf8')
 # ROOT resolution stays explicit, independent from generated file location.
 text=text.replace('ROOT = Path(__file__).resolve().parents[1]',f'ROOT = Path({str(ROOT)!r})')
 (OUT/'planner.py').write_text(text,encoding='utf8')
 m=load(OUT/'planner.py','revision_planner')
 if not (OUT/'snapshot_manifest.json').exists():m.snapshot()
 seed=json.loads((OLD/'review_plan.json').read_text(encoding='utf8'))
 ds={r['dataset_id']:r for r in m.table('reporting_datasets')};bs=m.table('crawler_batches')
 for q in seed['quarters']:
  b=[b for b in bs if b['period_code']==q['quarter']]
  q['published']=ds[q['quarter']]['is_published']==1 and ds[q['quarter']]['status']=='PUBLISHED' and any(x['quality_gate_passed']==1 and x['published_to_dashboard']==1 and x['status'] in ('VALIDATED','PUBLISHED') for x in b)
 (OUT/'review_plan.json').write_text(json.dumps(seed,ensure_ascii=False),encoding='utf8')
 cap=(ROOT/'verification/capture_dashboard_skill_baseline_2026.py').read_text(encoding='utf8').replace("ROOT=Path(__file__).resolve().parents[1]",f'ROOT=Path({str(ROOT)!r})').replace('outputs/skill_enrichment_2026_review_20261127','outputs/hard_tool_review_20261128')
 cap=cap.replace("assert check['count']==expected,('UI/API mismatch',check,expected)","check['historical_ui_count']=expected")
 cap=cap.replace("check['ui_api_match']=True","check['ui_api_match']=None;check['verification']='Current API and FE source; no new browser observation'")
 (OUT/'capture.py').write_text(cap,encoding='utf8')
 if not (OUT/'dashboard_skill_baseline.json').exists():load(OUT/'capture.py','capture_revision').main()
 m.prepare()
 p=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'))
 # Preserve uncertainty: lexical matches are not SOURCE_VERIFIED.
 for x in p['proposed_jp']+p['proposed_cv']:
  x['classification']='SIMULATED_ADDITION'
  x['evidence_review']='TEXT_MATCH_PENDING_CONTEXT_REVIEW' if x['evidence_status'].startswith('TEXT_MATCH') else 'NO_SOURCE_EVIDENCE'
 (OUT/'review_plan.json').write_text(json.dumps(p,ensure_ascii=False,indent=2),encoding='utf8')
 # Simulation is a separate scenario. No proposed SQL to alter real RAW/CLEANED text.
 for f in OUT.glob('proposed_*.sql.txt'):
  f.write_text('-- WITHDRAWN FOR THIS REVISION: simulation scenario only. No production DML authorized.\n',encoding='utf8')
 m.verify_live()
 print(json.dumps(p['counts']))
if __name__=='__main__':setup()
