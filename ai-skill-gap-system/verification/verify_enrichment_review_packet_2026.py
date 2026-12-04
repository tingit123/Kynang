"""Read-only QA of the delivered packet. openpyxl is used for reading, not authoring."""
import gzip
import hashlib
import json
import math
import re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/skill_enrichment_2026_review_20261127'


def main():
    plan=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'))
    checks={}
    sql=list(OUT.glob('proposed_*.sql.txt'))
    active=[]
    for p in sql:
        for i,line in enumerate(p.read_text(encoding='utf8').splitlines(),1):
            if re.match(r'^\s*(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE|COMMIT)\b',line,re.I):
                active.append((p.name,i,line))
    assert not active,active
    checks['active_sql_mutations']=0
    checks['signal_guards']=sum('SIGNAL SQLSTATE' in p.read_text(encoding='utf8') for p in sql)
    assert checks['signal_guards']==len(sql)==6
    relations=(OUT/'proposed_relations_and_schema.sql.txt').read_text(encoding='utf8')
    assert len(re.findall(r'^-- INSERT INTO job_skills\(',relations,re.M))==len(plan['proposed_jp'])
    assert len(re.findall(r'^-- INSERT INTO worker_skills\(',relations,re.M))==len(plan['proposed_cv'])
    checks['commented_relation_inserts']=len(plan['proposed_jp'])+len(plan['proposed_cv'])
    pvs=json.loads(gzip.decompress((OUT/'private_backup/raw_description_previews.json.gz').read_bytes()))
    assert max(len(p['preview_description'].encode('utf8')) for p in pvs)<65536
    checks['max_raw_preview_utf8_bytes']=max(len(p['preview_description'].encode('utf8')) for p in pvs)
    raw_sql=(OUT/'proposed_raw_updates.sql.txt').read_text(encoding='utf8')
    lines=[x for x in raw_sql.splitlines() if x.startswith('-- UPDATE jobs_raw')]
    assert len(lines)==len(pvs)
    for line,p in zip(lines,pvs):
        assert p['original_sha256'] in line
        parts=re.findall(r'CONVERT\(0x([0-9a-f]+) USING utf8mb4\)',line)
        assert bytes.fromhex(parts[0]).decode('utf8')==p['appendix']
        assert bytes.fromhex(parts[1]).decode('utf8')==p['raw_job_id']
    checks['raw_sql_utf8_and_hash_verified']=len(lines)

    import openpyxl
    file=OUT/'SkillLed_LAB_JobsRaw_Skill_Enrichment_2026_Review.xlsx'
    book=openpyxl.load_workbook(file,read_only=True,data_only=True)
    assert len(book.sheetnames)==18,book.sheetnames
    def table(name):return json.loads(gzip.decompress((OUT/'private_backup'/ (name+'.json.gz')).read_bytes()))
    skill_identity={sid:(m['key'],m['type']) for m in plan['catalog'] for sid in m['ids']}
    assert len({skill_identity[i] for i in (1,880,900)})==3,'Communication, visual presentation and storytelling must remain distinct'
    checks['related_skills_kept_distinct']=True
    baseline=json.loads((OUT/'dashboard_skill_baseline.json').read_text(encoding='utf8'))
    eligibility=json.loads((OUT/'dashboard_eligibility_check.json').read_text(encoding='utf8'))
    assert eligibility['eligibility_status']=='PASS' and not eligibility['violations']
    assert eligibility['review_plan_sha256']==hashlib.sha256((OUT/'review_plan.json').read_bytes()).hexdigest()
    def data_count(name):
        return sum(bool(r and r[0] is not None and r[0]!='') for r in book[name].iter_rows(min_row=6,max_col=1,values_only=True))
    assert data_count('A_Dashboard_hop_le')==len(baseline['eligible_rows'])
    assert data_count('B_Ky_nang_bi_loai')==len(baseline['excluded_summary'])
    eligible_by_key={(r['industry_id'],r['canonical_key'],r['type']):r for r in baseline['eligible_rows']}
    for t in plan['targets']:
        a=eligible_by_key[t['industry'],t['canonical'],t['type']]
        assert t['demand_count']==a['demand_count'] and t['jp_denom']==a['demand_denom']
        assert t['supply_count']==a['supply_count'] and t['cv_denom']==a['supply_denom']
    checks['dashboard_baseline_counts_match']=True
    relation_count=(sum(bool(plan['job_info'].get(str(x['job_id']),{}).get('eligible')) for x in table('job_skills'))+
                    sum(bool(plan['worker_info'].get(str(x['worker_id']),{}).get('eligible')) for x in table('worker_skills')))
    for kind,links,tbl,idfield in [('JP',plan['proposed_jp'],'job_skills','job_id'),('CV',plan['proposed_cv'],'worker_skills','worker_id')]:
        expected_ids={}
        for x in table(tbl):expected_ids.setdefault(x[idfield],set()).add(x['skill_id'])
        for x in links:assert set(x['existing_skill_ids'])==expected_ids.get(x['id'],set()),(kind,x['id'])
    counts={'Muc tieu':len(plan['targets']),'Top 10':40,'Giua bang':140,'Bottom 10':40,
            'JP de xuat':len(plan['proposed_jp']),'CV de xuat':len(plan['proposed_cv']),
            'Bao ve 20 JP CV':40,'RAW CLEANED':len(plan['job_info']),'Xem truoc mo ta':len(pvs),'Quan he hien co':relation_count}
    for name,n in counts.items():
        actual=data_count(name)
        assert actual==n,(name,actual,n)
    for name,links in [('JP de xuat',plan['proposed_jp']),('CV de xuat',plan['proposed_cv'])]:
        for row,item in zip(book[name].iter_rows(min_row=6,max_col=20,values_only=True),links):
            assert int(row[0])==item['id'] and int(row[6])==item['skill_id']
            assert (row[18] or '')==', '.join(map(str,item['existing_skill_ids'])),(name,item['id'])
    for row,p in zip(book['Xem truoc mo ta'].iter_rows(min_row=6,max_col=10,values_only=True),pvs):
        assert row[0]==p['job_id'] and row[6]==p['appendix'] and 'MÔ PHỎNG' in row[6]
    checks['simulation_labels_in_workbook']=len(pvs)
    dry=json.loads((OUT/'dryrun_results.json').read_text(encoding='utf8'))
    test_names={r[1] for r in book['Kiem thu'].iter_rows(min_row=6,values_only=True)}
    assert {r['test'] for r in dry['tests']}<=test_names,'Export omitted dry-run evidence'
    checks['dryrun_cases_in_workbook']=dry['passed']
    cleaned={j['job_id']:j for j in table('jobs')}
    cleaned_max=max(len(((cleaned[p['job_id']]['description'] or '')+p['appendix']).encode('utf8')) for p in pvs)
    assert cleaned_max<65536,'CLEANED TEXT would overflow'
    checks['max_cleaned_preview_utf8_bytes']=cleaned_max
    # Independent check of cached arithmetic after artifact-tool recalculation/export.
    values=book['Muc tieu'].iter_rows(min_row=6,max_col=35,values_only=True)
    for row,t in zip(values,plan['targets']):
        expected={9:t['demand_count']/t['jp_denom'],10:t['supply_count']/t['cv_denom'],
          11:t['demand_count']/t['jp_denom']-t['supply_count']/t['cv_denom'],
          16:t['jp_min_links'],17:t['jp_max_links'],18:t['jp_target_links'],
          20:max(0,t['jp_min_links']-t['jp_proposed']),21:(t['demand_count']+t['jp_proposed'])/t['jp_denom'],
          22:t['cv_min_links'],23:t['cv_max_links'],24:t['cv_target_links'],
          26:max(0,t['cv_min_links']-t['cv_proposed']),27:(t['supply_count']+t['cv_proposed'])/t['cv_denom'],
          29:t['demand_count']/t['jp_denom'],30:t['supply_count']/t['cv_denom']}
        for c,n in expected.items():
            assert isinstance(row[c],(int,float)) and math.isclose(row[c],n,rel_tol=1e-10,abs_tol=1e-10),(t['skill'],c,row[c],n)
    error_types={'#REF!','#DIV/0!','#VALUE!','#NAME?','#N/A','#NUM!','#NULL!','#SPILL!','#CALC!'}
    for sheet in book:
        for row in sheet.iter_rows():
            for cell in row:
                assert cell.data_type!='e' and (not isinstance(cell.value,str) or cell.value not in error_types),(sheet.title,cell.coordinate,cell.value)
    book.close()
    checks.update({'workbook_sheets':18,'source_and_proposal_counts_match':True,'cached_target_rows_verified':len(plan['targets']),
                   'cached_formula_errors':0,'xlsx_sha256':hashlib.sha256(file.read_bytes()).hexdigest()})
    (OUT/'packet_static_checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(checks))


if __name__=='__main__':
    main()
