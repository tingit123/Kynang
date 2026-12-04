"""Final SELECT-only integrity and GET regression evidence. Never imports deployment entrypoints."""
import json,sys,hashlib,urllib.request,urllib.error
from pathlib import Path
import q3_2026_skill_deployment as q
OUT=q.ROOT/'outputs/chatbot_live_dashboard_cv_matching'
def write(name,x):(OUT/name).write_text(json.dumps(x,ensure_ascii=False,indent=2,default=str),encoding='utf8')
def main():
    baseline=json.loads((OUT/'baseline_integrity.json').read_text(encoding='utf-8-sig'))
    db=q.connect();checks=[];actual={}
    with db.cursor() as c:
        c.execute('SELECT DATABASE() db,@@hostname hostname,@@port port,@@server_uuid uuid');identity=c.fetchone()
        for table,ref in baseline.items():
            c.execute(ref['query']);rows=c.fetchall()
            actual[table]={'count':len(rows),'sha256':q.d.v.a.digest(rows)}
            checks.append({'table':table,'passed':actual[table]['count']==ref['count'] and actual[table]['sha256']==ref['sha256']})
        c.execute('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE=\'BASE TABLE\'');names=sorted(r['TABLE_NAME'] for r in c.fetchall())
        # Explain live recommendation availability without relaxing Published/deadline/source gates.
        c.execute("""SELECT COUNT(*) total_active,
           SUM(j.deadline>=CURRENT_DATE()) unexpired,
           SUM(j.deadline>=CURRENT_DATE() AND r.last_checked_at>=DATE_SUB(NOW(),INTERVAL 7 DAY)) unexpired_recent,
           SUM(j.deadline>=CURRENT_DATE() AND r.last_checked_at>=DATE_SUB(NOW(),INTERVAL 7 DAY)
             AND cb.quality_gate_passed=1 AND cb.published_to_dashboard=1 AND rd.is_published=1) all_gates
           FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id
           LEFT JOIN crawler_batches cb ON cb.batch_code=r.batch_id
           LEFT JOIN reporting_datasets rd ON rd.dataset_id=cb.period_code WHERE j.status='active'""")
        availability=c.fetchone()
    db.close()
    write('final_integrity.json',{'identity':identity,'tables':actual,'checks':checks,'all_passed':all(r['passed'] for r in checks),'physical_base_tables':names,'recommendation_availability':availability,'method':'Same full-row ordered SELECT queries and digest as before task; no database writes'})
    regression=[]
    for path in ['/health','/api/dashboard/analytics?period=2026_ALL&location_id=all&skill_type=ALL','/api/dashboard/locations?period=2026_ALL','/api/dashboard/reporting-datasets','/api/dashboard/employers?period=2026_ALL&location_id=all','/api/insights/documents','/api/cv/my-snapshot','/api/courses/','/api/crawler/status']:
        try:
            with urllib.request.urlopen('http://127.0.0.1:8000'+path,timeout=90) as r:status=r.status;r.read()
        except urllib.error.HTTPError as e:status=e.code
        regression.append({'method':'GET','path':path,'status':status,'expected_existing_issue':path=='/api/courses/' and status==500})
    write('endpoint_regression.json',regression)
    print(json.dumps({'unchanged_tables':sum(r['passed'] for r in checks),'tables':len(checks),'availability':availability,'regression':regression},default=str),flush=True)
    assert all(r['passed'] for r in checks),'Database changed; stop and investigate without writes'
if __name__=='__main__':main()
