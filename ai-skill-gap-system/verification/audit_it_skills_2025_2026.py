"""SELECT-only IT skills audit; never imports application startup or runs pipelines."""
import argparse
import json
import os
from pathlib import Path
import re
import sys
import urllib.request
import urllib.parse
import hashlib
import html
import unicodedata

import pymysql
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'outputs/it_skills_2025_2026_comparison'
OUT.mkdir(exist_ok=True)
QUERIES = []


def connect():
    env = {**dotenv_values(ROOT / '.env'), **os.environ}
    assert env.get('CRAWLER_DB_NAME') == 'skill_intelligence'
    host = env.get('CRAWLER_DB_HOST', '127.0.0.1')
    if host == 'host.docker.internal':
        host = '127.0.0.1'
    return pymysql.connect(host=host, port=int(env.get('CRAWLER_DB_PORT', 3306)),
                           user=env['CRAWLER_DB_USER'], password=env['CRAWLER_DB_PASSWORD'],
                           database='skill_intelligence', charset='utf8mb4',
                           autocommit=True, cursorclass=pymysql.cursors.DictCursor,
                           connect_timeout=8, read_timeout=45)


def select(conn, sql, params=None):
    assert re.match(r'^\s*SELECT\b', sql, re.I), 'Only SELECT is allowed'
    assert ';' not in sql, 'Multiple statements are forbidden'
    QUERIES.append({'sql': sql, 'params': params})
    with conn.cursor() as cur:
        cur.execute(sql, params)
        return list(cur.fetchall())


def save(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2, default=str), encoding='utf-8')


def schema(conn):
    health = select(conn, 'SELECT DATABASE() db,@@hostname hostname,@@port port,@@server_uuid server_uuid,VERSION() version')
    columns = select(conn, 'SELECT TABLE_NAME,COLUMN_NAME,DATA_TYPE,COLUMN_TYPE,COLUMN_KEY,IS_NULLABLE '
                          'FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION')
    save('schema.json', columns)
    save('connection.json', health)
    print(json.dumps({'database': health, 'tables': sorted({c['TABLE_NAME'] for c in columns})}))


def inventory(conn, suffix=''):
    data = {}
    data['catalog'] = select(conn, 'SELECT s.skill_id,s.skill_name,st.type_code,s.category_id,sc.category_name,s.esco_uri,s.is_esco '
                            'FROM skills s JOIN skill_types st USING(skill_type_id) LEFT JOIN skill_categories sc USING(category_id) ORDER BY s.skill_id')
    data['aliases'] = select(conn, 'SELECT alias_id,skill_id,alias_text,language_code FROM skill_aliases ORDER BY alias_id')
    data['datasets'] = select(conn, "SELECT dataset_id,source_type,status,status_label,provenance,is_published,notes FROM reporting_datasets WHERE reporting_year IN (2025,2026)")
    data['batches'] = select(conn, "SELECT batch_code,period_code,status,quality_gate_passed,published_to_dashboard,raw_jobs_count,cleaned_jobs_count,raw_cvs_count,cleaned_workers_count FROM crawler_batches WHERE period_code LIKE '2026_%'")
    data['positions'] = select(conn, 'SELECT position_id,industry_id,position_name FROM positions')
    data['jobs'] = select(conn, "SELECT j.job_id,j.raw_job_id,j.position_id,p.industry_id,j.title,j.status,r.category,r.batch_id,r.llm_processed,r.location FROM jobs j JOIN positions p USING(position_id) JOIN jobs_raw r ON r.job_id=j.raw_job_id WHERE r.batch_id LIKE 'BATCH_2026_%'")
    data['raw_job_counts'] = select(conn, "SELECT batch_id,category,llm_processed,COUNT(*) n FROM jobs_raw WHERE batch_id LIKE 'BATCH_2026_%' GROUP BY batch_id,category,llm_processed")
    data['workers'] = select(conn, "SELECT w.worker_id,COALESCE(w.cv_raw_id,w.worker_id) cv_raw_id,w.is_active,w.target_position_id,p.industry_id target_industry,w.province_id,c.category,c.batch_id,c.llm_processed,c.source_name FROM workers w LEFT JOIN positions p ON p.position_id=w.target_position_id LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id,w.worker_id) WHERE c.batch_id LIKE 'BATCH_2026_%' OR (c.batch_id IS NULL AND w.worker_id<=1500)")
    data['job_links'] = select(conn, "SELECT js.job_id,js.skill_id,js.source,js.extraction_source,js.requirement_level,js.confidence_score FROM job_skills js JOIN jobs j ON j.job_id=js.job_id JOIN jobs_raw r ON r.job_id=j.raw_job_id WHERE r.batch_id LIKE 'BATCH_2026_%'")
    data['worker_links'] = select(conn, "SELECT ws.worker_id,ws.skill_id,ws.extraction_source,ws.confidence_score FROM worker_skills ws JOIN workers w USING(worker_id) LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id,w.worker_id) WHERE c.batch_id LIKE 'BATCH_2026_%' OR (c.batch_id IS NULL AND w.worker_id<=1500)")
    data['historical_stats'] = select(conn, "SELECT dataset_id,reporting_quarter,location_id,industry_code,skill_name,skill_type,demand_pct,supply_pct,gap_pct,rank_num FROM historical_skill_analytics WHERE reporting_year=2025 AND location_id='all' AND industry_code='IT' ORDER BY reporting_quarter,rank_num")
    for entity, table, links, idcol in [('jobs','historical_jobs_2025','historical_job_skills_2025','job_id'),('workers','historical_workers_2025','historical_worker_skills_2025','worker_id')]:
        data['historical_'+entity+'_denoms'] = select(conn, f"SELECT reporting_quarter,COUNT(DISTINCT {idcol}) n FROM {table} WHERE industry_code='IT' GROUP BY reporting_quarter")
        data['historical_'+entity+'_skills'] = select(conn, f"SELECT l.skill_id,l.skill_name,l.skill_type_code,COUNT(DISTINCT l.{idcol}) n FROM {links} l JOIN {table} e USING({idcol}) WHERE e.industry_code='IT' GROUP BY l.skill_id,l.skill_name,l.skill_type_code ORDER BY n DESC")
        data['historical_'+entity+'_provenance'] = select(conn, f"SELECT source_type,quality_status,is_published,provenance,COUNT(*) n FROM {table} WHERE industry_code='IT' GROUP BY source_type,quality_status,is_published,provenance")
    save('inventory'+suffix+'.json', data)
    apis = {}
    for period in ['2025_ALL','2026_Q2','2026_Q3','2026_ALL']:
        query = urllib.parse.urlencode({'period':period,'location_id':'all','industry':'IT','skill_type':'ALL'})
        with urllib.request.urlopen('http://127.0.0.1:8000/api/dashboard/analytics?'+query,timeout=45) as response:
            apis[period] = json.load(response)
    save('api_it_all_types'+suffix+'.json', apis)
    print(json.dumps({'catalog':len(data['catalog']),'aliases':len(data['aliases']),'jobs':len(data['jobs']),'workers':len(data['workers']),'historical_IT_names':len({s['skill_name'] for s in data['historical_stats']}),'api_IT_sizes':{p:len(a['industries_detail']['IT']['skills']) for p,a in apis.items()}}))


TERMS = {
    'Machine Learning': ['machine learning','học máy'], 'AI (not equivalent to ML)': ['artificial intelligence','trí tuệ nhân tạo','AI'],
    'ReactJS': ['reactjs','react.js','react'], 'React Native (separate)': ['react native'],
    'Mobile Development (broader)': ['mobile development','mobile developer','lập trình mobile','phát triển ứng dụng di động'],
    'Data Analysis': ['data analysis','data analytics','phân tích dữ liệu'],
    'Cybersecurity': ['cybersecurity','cyber security','an ninh mạng','bảo mật mạng'],
    'Network Security (narrower)': ['network security'], 'Python': ['python'],
    'IoT': ['internet of things','iot'], 'Embedded Sensors (not equivalent)': ['embedded sensors','cảm biến'],
    'Microcontroller': ['microcontroller','vi điều khiển'], 'Embedded Programming (broader)': ['embedded programming','lập trình nhúng','embedded systems'],
    'JavaScript': ['javascript'], 'TypeScript': ['typescript'], 'Java': ['java'],
    'Spring Boot (separate)': ['spring boot','springboot'], 'Spring Framework (broader)': ['spring framework'],
    'FAST': ['fast'], 'SketchUp': ['sketchup','sketch up'], 'Excel': ['excel'], 'SAP': ['sap'],
    'MySQL': ['mysql'], 'MS SQL': ['ms sql','mssql','sql server','microsoft sql server'],
    'Kubernetes': ['kubernetes','k8s'], 'Azure': ['azure'], 'Oracle': ['oracle'],
}


def norm(value):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', str(value or '')).casefold()).strip()


def source_audit(conn):
    patterns = {concept: [(term, re.compile(r'(?<![\w])'+re.escape(norm(term))+r'(?![\w])'+(r'(?!\s+native)' if term=='react' else ''), re.I)) for term in terms] for concept,terms in TERMS.items()}
    jobs = select(conn, "SELECT j.job_id,j.raw_job_id,p.industry_id,r.batch_id,r.title,r.description,r.requirements,r.skills_required_tags,r.skills_preferred_tags FROM jobs j JOIN positions p USING(position_id) JOIN jobs_raw r ON r.job_id=j.raw_job_id WHERE r.batch_id IN ('BATCH_2026_Q2_VERIFIED','BATCH_2026_Q3_RAW')")
    workers = select(conn, "SELECT w.worker_id,c.cv_id,c.category,c.batch_id,p.industry_id target_industry,c.raw_text FROM workers w LEFT JOIN positions p ON p.position_id=w.target_position_id LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id,w.worker_id) WHERE c.batch_id IN ('BATCH_2026_Q2_VERIFIED','BATCH_2026_Q3_RAW') OR (c.batch_id IS NULL AND w.worker_id<=1500)")
    hits=[]
    for entity, rows, fields in [('JP',jobs,['title','description','requirements','skills_required_tags','skills_preferred_tags']),('CV',workers,['raw_text'])]:
        for row in rows:
            source_hash=hashlib.sha256(json.dumps({f:row.get(f) for f in fields},ensure_ascii=False,sort_keys=True).encode()).hexdigest()
            for field in fields:
                text=norm(html.unescape(re.sub('<[^>]+>',' ',str(row.get(field) or ''))))
                for concept, pats in patterns.items():
                    matches=[(term,pat.search(text)) for term,pat in pats]
                    matches=[(term,m) for term,m in matches if m]
                    if not matches: continue
                    item={'entity':entity,'id':row.get('job_id',row.get('worker_id')),'raw_id':row.get('raw_job_id',row.get('cv_id')),'batch_id':row['batch_id'],'industry_id':row.get('industry_id',row.get('target_industry')),'cv_category':row.get('category'),'concept':concept,'field':field,'matched_terms':[t for t,m in matches],'source_sha256':source_hash}
                    # CV text stays in memory: export only IDs, field and skill tokens, never CV excerpts.
                    if entity=='JP':
                        m=matches[0][1];snippet=text[max(0,m.start()-90):m.end()+110]
                        snippet=re.sub(r'[\w.+-]+@[\w.-]+\.[a-z]{2,}','[EMAIL]',snippet)
                        snippet=re.sub(r'(?<!\w)\+?\d[\d .()-]{7,}\d(?!\w)','[PHONE/NUMBER]',snippet)
                        item['snippet']=snippet
                        item['title']=row['title']
                    hits.append(item)
    save('source_hits.json',hits)
    print(json.dumps({'documents_scanned':{'JP':len(jobs),'CV':len(workers)},'skill_field_hits':len(hits),'cv_text_exported':False}))


def canonical_source_audit(conn):
    inv=json.loads((OUT/'inventory.json').read_text(encoding='utf-8'))
    apis=json.loads((OUT/'api_it_all_types.json').read_text(encoding='utf-8'))
    ids={s['skill_id'] for p,a in apis.items() if p!='2025_ALL' for s in a['industries_detail']['IT']['skills']}
    hist_names={norm(s['skill_name']) for s in inv['historical_stats']}
    ids.update(s['skill_id'] for s in inv['catalog'] if norm(s['skill_name']) in hist_names)
    names={s['skill_id']:{s['skill_name']} for s in inv['catalog'] if s['skill_id'] in ids}
    for alias in inv['aliases']:
        if alias['skill_id'] in names:names[alias['skill_id']].add(alias['alias_text'])
    patterns={sid:[(term,re.compile(r'(?<![\w])'+re.escape(norm(term))+r'(?![\w])',re.I)) for term in terms if len(norm(term))>=2] for sid,terms in names.items()}
    jobs=select(conn,"SELECT j.job_id,j.raw_job_id,r.batch_id,r.title,r.description,r.requirements,r.skills_required_tags,r.skills_preferred_tags FROM jobs j JOIN positions p USING(position_id) JOIN jobs_raw r ON r.job_id=j.raw_job_id WHERE p.industry_id=1 AND r.batch_id IN ('BATCH_2026_Q2_VERIFIED','BATCH_2026_Q3_RAW')")
    workers=select(conn,"SELECT w.worker_id,c.cv_id,c.batch_id,c.raw_text FROM workers w LEFT JOIN positions p ON p.position_id=w.target_position_id LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id,w.worker_id) WHERE c.category='Information Technology' AND (p.industry_id=1 OR p.industry_id IS NULL) AND (c.batch_id IN ('BATCH_2026_Q2_VERIFIED','BATCH_2026_Q3_RAW') OR (c.batch_id IS NULL AND w.worker_id<=1500))")
    hits=[]
    for entity,rows,fields in [('JP',jobs,['title','description','requirements','skills_required_tags','skills_preferred_tags']),('CV',workers,['raw_text'])]:
        for row in rows:
            texts={f:norm(html.unescape(re.sub('<[^>]+>',' ',str(row.get(f) or '')))) for f in fields}
            fingerprint=hashlib.sha256(json.dumps(texts,ensure_ascii=False,sort_keys=True).encode()).hexdigest()
            for sid,pats in patterns.items():
                found=[]
                for field,text in texts.items():
                    for term,pat in pats:
                        if pat.search(text):found.append({'field':field,'term':term})
                if found:hits.append({'entity':entity,'id':row.get('job_id',row.get('worker_id')),'raw_id':row.get('raw_job_id',row.get('cv_id')),'skill_id':sid,'matches':found,'source_sha256':fingerprint,'evidence_level':'LEXICAL_MATCH_REQUIRES_CONTEXT_REVIEW'})
    save('canonical_source_hits.json',hits)
    print(json.dumps({'canonical_skills_scanned':len(patterns),'JP_documents':len(jobs),'CV_documents':len(workers),'document_skill_matches':len(hits),'cv_text_exported':False}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--schema', action='store_true')
    parser.add_argument('--inventory', action='store_true')
    parser.add_argument('--sources', action='store_true')
    parser.add_argument('--canonical-sources', action='store_true')
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    try:
        with connect() as conn:
            if args.verify:
                inventory(conn, '_after')
            elif args.canonical_sources:
                canonical_source_audit(conn)
            elif args.sources:
                source_audit(conn)
            elif args.inventory:
                inventory(conn)
            else:
                schema(conn)
    finally:
        phase='verify' if args.verify else 'canonical_sources' if args.canonical_sources else 'sources' if args.sources else 'inventory' if args.inventory else 'schema'
        save('queries_'+phase+'.json', QUERIES)
