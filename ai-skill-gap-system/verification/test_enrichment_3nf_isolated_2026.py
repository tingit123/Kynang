"""SQLite-only rehearsal of the proposed graph; never connects to MySQL."""
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parent))
import prepare_jobsraw_enrichment_review_2026 as review


def main():
    plan=json.loads((review.OUT/'review_plan.json').read_text(encoding='utf8'))
    current_j=review.table('job_skills')
    current_w=review.table('worker_skills')
    db=sqlite3.connect(':memory:')
    # Local model of the proposed source extension, not MySQL migration validation.
    db.execute("CREATE TABLE js(job_id INTEGER,skill_id INTEGER,source TEXT,extraction_source TEXT CHECK(extraction_source IN ('topcv_tag','llm','employer','target_supplement')),PRIMARY KEY(job_id,skill_id))")
    db.execute("CREATE TABLE ws(worker_id INTEGER,skill_id INTEGER,extraction_source TEXT CHECK(extraction_source IN ('cv_llm','self_declared','course','target_supplement')),PRIMARY KEY(worker_id,skill_id))")
    db.executemany('INSERT INTO js VALUES (?,?,?,?)',[(r['job_id'],r['skill_id'],r['source'],r['extraction_source']) for r in current_j])
    db.executemany('INSERT INTO ws VALUES (?,?,?)',[(r['worker_id'],r['skill_id'],r['extraction_source']) for r in current_w])
    db.commit()
    before_j=db.execute('SELECT * FROM js ORDER BY job_id,skill_id').fetchall()
    before_w=db.execute('SELECT * FROM ws ORDER BY worker_id,skill_id').fetchall()
    observed_j_before=db.execute("SELECT job_id,skill_id FROM js WHERE source='explicit' ORDER BY job_id,skill_id").fetchall()
    observed_w_before=db.execute("SELECT worker_id,skill_id FROM ws WHERE extraction_source<>'target_supplement' ORDER BY worker_id,skill_id").fetchall()
    db.execute('BEGIN')
    db.executemany('INSERT INTO js VALUES (?,?,?,?)',[(x['id'],x['skill_id'],'target_supplement','target_supplement') for x in plan['proposed_jp']])
    db.executemany('INSERT INTO ws VALUES (?,?,?)',[(x['id'],x['skill_id'],'target_supplement') for x in plan['proposed_cv']])
    observed_j_after=db.execute("SELECT job_id,skill_id FROM js WHERE source='explicit' ORDER BY job_id,skill_id").fetchall()
    observed_w_after=db.execute("SELECT worker_id,skill_id FROM ws WHERE extraction_source<>'target_supplement' ORDER BY worker_id,skill_id").fetchall()
    assert observed_j_before==observed_j_after
    assert observed_w_before==observed_w_after
    unfiltered_worker_count=db.execute('SELECT COUNT(*) FROM ws').fetchone()[0]
    assert unfiltered_worker_count==len(current_w)+len(plan['proposed_cv'])
    assert db.execute("SELECT COUNT(*) FROM js WHERE source='target_supplement'").fetchone()[0]==len(plan['proposed_jp'])
    assert db.execute("SELECT COUNT(*) FROM ws WHERE extraction_source='target_supplement'").fetchone()[0]==len(plan['proposed_cv'])
    for x in plan['proposed_jp']:
        assert db.execute("DELETE FROM js WHERE job_id=? AND skill_id=? AND source='target_supplement' AND extraction_source='target_supplement'",(x['id'],x['skill_id'])).rowcount==1
    for x in plan['proposed_cv']:
        assert db.execute("DELETE FROM ws WHERE worker_id=? AND skill_id=? AND extraction_source='target_supplement'",(x['id'],x['skill_id'])).rowcount==1
    assert before_j==db.execute('SELECT * FROM js ORDER BY job_id,skill_id').fetchall()
    assert before_w==db.execute('SELECT * FROM ws ORDER BY worker_id,skill_id').fetchall()
    db.rollback()
    assert before_j==db.execute('SELECT * FROM js ORDER BY job_id,skill_id').fetchall()
    assert before_w==db.execute('SELECT * FROM ws ORDER BY worker_id,skill_id').fetchall()
    db.close()
    result={'environment':'SQLite :memory:, source ENUM represented as CHECK; no production connection',
        'proposed_jp_links_inserted_and_removed':len(plan['proposed_jp']),
        'proposed_cv_links_inserted_and_removed':len(plan['proposed_cv']),
        'original_graph_restored':True,'filtered_observed_jp_unchanged':True,'filtered_observed_cv_unchanged':True,
        'current_unfiltered_supply_would_include_target_links':True,'production_filter_fix_applied':False,
        'mysql_migration_tested':False,'production_mutations':0}
    (review.OUT/'dryrun_3nf_results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(result))


if __name__=='__main__':
    main()
