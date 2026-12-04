import json, hashlib, math
from pathlib import Path
from collections import Counter
from openpyxl import load_workbook

root = Path(__file__).resolve().parents[1]
out = root / 'outputs/hard_tool_review_20261128'
plan = json.loads((out/'review_plan.json').read_text(encoding='utf-8'))
ref = json.loads((out/'original_workbook_reference.json').read_text(encoding='utf-8'))
path = out/'SkillLed_LAB_HARD_TOOL_2026_Review_v2.xlsx'
wb = load_workbook(path, data_only=True, read_only=True)
checks = []
def check(name, value):
    checks.append({'test': name, 'passed': bool(value)})
    assert value, name
check('16 worksheets', len(wb.sheetnames) == 16)
check('Original workbook unchanged', hashlib.sha256(Path(ref['original_workbook']).read_bytes()).hexdigest() == ref['sha256'])
target_count = 0
groups = {}
for typ in ['HARD', 'TOOL']:
    for group in ['TOP10', 'MIDDLE', 'BOTTOM10']:
        name = typ+'_'+group
        rows = [r for r in wb[name].iter_rows(min_row=5, max_col=21, values_only=True) if r[0] is not None]
        expected = [t for t in plan['targets'] if t['type'] == typ and t['group'] == group]
        check(name+' count', len(rows) == len(expected))
        groups[name] = len(rows)
        for r,t in zip(rows, expected):
            check(name+' identity '+str(t['skill_id'])+' '+str(t['industry_name']), (r[0],r[2],r[3],r[4]) == (t['industry_name'],t['type'],t['rank'],t['skill_id']))
            dc, sc, jn, cn = t['demand_count'],t['supply_count'],t['jp_denom'],t['cv_denom']
            formulas = {6:dc/jn,7:(dc+t['jp_min_links'])/jn,8:(dc+t['jp_max_links'])/jn,9:sc/cn,10:(sc+t['cv_min_links'])/cn,11:(sc+t['cv_max_links'])/cn,14:(dc+t['jp_proposed'])/jn,15:(sc+t['cv_proposed'])/cn}
            check(name+' cached formulas '+str(t['skill_id'])+' '+str(t['industry_name']), all(isinstance(r[i],(int,float)) and math.isclose(r[i],v,abs_tol=1e-10) for i,v in formulas.items()))
        target_count += len(rows)
check('All 160 targets saved', target_count == len(plan['targets']) == 160)
for kind in ['jp','cv']:
    rows = [r for r in wb['De xuat '+kind.upper()].iter_rows(min_row=5,max_col=12,values_only=True) if r[0] is not None]
    check(kind+' proposal count', len(rows) == len(plan['proposed_'+kind]))
    check(kind+' only scoped simulated additions', all(r[4] in ['HARD','TOOL'] and r[8]=='SIMULATED_ADDITION' and r[3]=='2026_Q2' for r in rows))
    check(kind+' protected IDs excluded', not ({r[0] for r in rows} & {x['job_id' if kind=='jp' else 'worker_id'] for x in plan['protected_'+kind]}))
errors=[]
for s in wb:
    for row in s.iter_rows():
        errors.extend(s.title+'!'+c.coordinate+':'+str(c.value) for c in row if c.data_type=='e')
check('No Excel error cells', not errors)
test_rows=[r for r in wb['Kiem thu'].iter_rows(min_row=5,max_col=2,values_only=True) if r[0] is not None]
check('543 checks included in saved workbook', len(test_rows)==543 and all(r[1]=='PASS' for r in test_rows))
result={'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'sheet_count':len(wb.sheetnames),'target_groups':groups,'workbook_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'original_sha256_unchanged':ref['sha256'],'checks':checks}
(out/'workbook_qa.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in result.items() if k!='checks'},ensure_ascii=False))
