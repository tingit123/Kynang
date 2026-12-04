"""Reject a review packet when proposed IDs cross the frozen UI/API scope."""
import csv
import datetime
import gzip
import hashlib
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/skill_enrichment_2026_review_20261127'


def main():
    baseline=json.loads((OUT/'dashboard_skill_baseline.json').read_text(encoding='utf8'))
    plan=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'))
    manifest=json.loads((OUT/'snapshot_manifest.json').read_text(encoding='utf8'))
    allowed={(r['industry_id'],r['period'],r['skill_id']) for r in baseline['eligible_rows']}
    proposed=plan['proposed_jp']+plan['proposed_cv']
    failures=[{k:x[k] for k in ('kind','id','industry','quarter','skill_id')} for x in proposed
              if (x['industry'],x['quarter'],x['skill_id']) not in allowed]
    checks={
      'proposed_scope_subset':not failures,
      'all_baseline_demand_counts_positive':all(r['demand_count']>0 for r in baseline['eligible_rows']),
      'only_published_quarter_scopes':all(r['published_gate'] for r in baseline['eligible_rows']),
      'ui_api_full_and_typed_lists_agree':all(r['ui_api_match'] and r['typed_all_match'] for r in baseline['ui_api_checks']),
      'scope_not_unlocked_by_all':all(q not in ('2026_Q1','2026_Q3','2026_Q4','2026_ALL') for i,q,s in allowed),
      'hidden_alias_ids_still_excluded':all((1,'2026_Q2',sid) not in allowed for sid in (16,20)),
      'canonical_target_ids_in_own_industry':all(any(i==t['industry'] and sid==t['skill_id'] for i,q,sid in allowed) for t in plan['targets'])}
    py=[r for r in baseline['eligible_rows'] if r['industry_id']==1 and r['canonical_key']=='python']
    checks['python_cannot_cross_to_tourism']=bool(py) and all((2,'2026_Q2',r['skill_id']) not in allowed for r in py)
    excluded=set();reasons={}
    with (OUT/'EXCLUDED_HIDDEN_SKILLS.csv').open(encoding='utf-8-sig',newline='') as f:
        for row in csv.DictReader(f):
            token=(int(row['industry_id']),row['period'],int(row['skill_id']))
            excluded.add(token);reasons[row['reason']]=reasons.get(row['reason'],0)+1
    checks['A_B_scope_partition_disjoint']=not (allowed & excluded)
    checks['A_B_cover_all_quarter_catalog_scopes']=len(allowed)+len(excluded)==4*4*manifest['tables']['skills']['rows']
    checks['no_excluded_hidden_row_proposed']=not (excluded & {(x['industry'],x['quarter'],x['skill_id']) for x in proposed})
    checks['baseline_file_pinned']=plan['dashboard_eligibility']['baseline_sha256']==hashlib.sha256((OUT/'dashboard_skill_baseline.json').read_bytes()).hexdigest()
    checks['original_api_captures_intact']=all(hashlib.sha256(gzip.decompress(Path(r['file']).read_bytes())).hexdigest()==r['sha256'] for r in baseline['api_receipts'])
    for t in plan['targets']:
        if t['group']=='BOTTOM10' or (t['group']=='TOP10' and t['demand_count']*2>t['jp_denom']):
            assert t['jp_proposed']==0
        assert t['jp_proposed']<=t['jp_max_links'] and t['cv_proposed']<=t['cv_max_links']
    checks['exempt_groups_and_upper_limits_preserved']=True
    result={'eligibility_status':'PASS' if all(checks.values()) else 'FAIL',
      'target_status':'LIMITS_REPORTED','safe_to_apply':False,'approval_status':'PENDING APPROVAL',
      'checked_at':datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).isoformat(),
      'baseline_sha256':hashlib.sha256((OUT/'dashboard_skill_baseline.json').read_bytes()).hexdigest(),
      'review_plan_sha256':hashlib.sha256((OUT/'review_plan.json').read_bytes()).hexdigest(),
      'eligible_quarter_rows':len(allowed),'excluded_quarter_rows':len(excluded),'api_captures':len(baseline['api_receipts']),
      'ui_api_checks':len(baseline['ui_api_checks']),'proposed_links':len(proposed),'violations':failures,'checks':checks,
      'excluded_reason_counts':reasons,
      'archived_draft_subset_status':'FAIL','archived_draft_violations':len(baseline['subset_check']['violations']),
      'archive':'baseline_api/rejected_draft_before_dashboard_gate.json.gz',
      'scope_note':'All proposed actions use industry + quarter + location_id=all. Province-specific changes require separate location baselines. No Dashboard filter or published data was changed.'}
    (OUT/'dashboard_eligibility_check.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(result,ensure_ascii=True))
    assert result['eligibility_status']=='PASS',result


if __name__=='__main__':main()
