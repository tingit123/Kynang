"""Prepare a review, never write MySQL. Reads use a consistent READ ONLY snapshot.

No apply mode. Output contains private local backups; do not upload CV text.
"""
import argparse
import collections
import datetime
import decimal
import gzip
import hashlib
import importlib.util
import json
import re
import copy
import sqlite3
import urllib.request
from fractions import Fraction
from pathlib import Path

import pymysql
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'outputs/skill_enrichment_2026_review_20261127'
BACKUP = OUT / 'private_backup'
SOURCE = ROOT / 'backend/core-api-backend/src'


def encode(value):
    if isinstance(value, (datetime.datetime, datetime.date, datetime.time)):
        return {'$date': str(value), '$type': type(value).__name__}
    if isinstance(value, decimal.Decimal):
        return {'$decimal': str(value)}
    if isinstance(value, bytes):
        return {'$bytes': value.hex()}
    raise TypeError(type(value).__name__)


def canonical_json(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), default=encode)


def digest(value):
    return hashlib.sha256(canonical_json(value).encode('utf8')).hexdigest()


def connect():
    cfg = dotenv_values(ROOT / '.env')
    assert cfg.get('CRAWLER_DB_NAME') == 'skill_intelligence', 'Unexpected database'
    return pymysql.connect(host='127.0.0.1', port=int(cfg.get('CRAWLER_DB_PORT', 3306)),
        user=cfg['CRAWLER_DB_USER'], password=cfg['CRAWLER_DB_PASSWORD'],
        database=cfg['CRAWLER_DB_NAME'], charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor, autocommit=False)


def snapshot():
    BACKUP.mkdir(parents=True, exist_ok=True)
    if (OUT / 'snapshot_manifest.json').exists():
        raise RuntimeError('Snapshot exists: refuse overwriting the independent backup')
    db = connect()
    manifest = {'created_at_local': datetime.datetime.now().isoformat(),
                'database': 'skill_intelligence', 'host': '127.0.0.1', 'port': db.port,
                'mode': 'READ ONLY / consistent snapshot', 'tables': {}, 'schema': {}}
    try:
        with db.cursor() as cur:
            cur.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
            cur.execute('SELECT DATABASE() db, @@hostname hostname, @@port server_port, VERSION() version')
            manifest['server'] = cur.fetchone()
            cur.execute('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE=\'BASE TABLE\' ORDER BY TABLE_NAME')
            names = [x['TABLE_NAME'] for x in cur.fetchall()]
            # All tables in this database: protects off-scope 2025 and future data too.
            for table in names:
                assert re.fullmatch('[A-Za-z0-9_]+', table)
                cur.execute('SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, COLUMN_KEY, ORDINAL_POSITION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s ORDER BY ORDINAL_POSITION', (table,))
                cols = cur.fetchall()
                manifest['schema'][table] = cols
                keys = [x['COLUMN_NAME'] for x in cols if x['COLUMN_KEY'] == 'PRI']
                order = keys or [x['COLUMN_NAME'] for x in cols]
                sql = 'SELECT * FROM `' + table + '` ORDER BY ' + ','.join('`'+x+'`' for x in order)
                cur.execute(sql)
                rows = cur.fetchall()
                data = canonical_json(rows).encode('utf8')
                path = BACKUP / (table + '.json.gz')
                path.write_bytes(gzip.compress(data, mtime=0))
                manifest['tables'][table] = {'rows': len(rows), 'data_sha256': hashlib.sha256(data).hexdigest(),
                    'file_sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'order': order,
                    'query': sql, 'path': str(path)}
    finally:
        db.rollback()
        db.close()
    (OUT / 'snapshot_manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, default=encode, indent=2), encoding='utf8')
    print(json.dumps({'server': manifest['server'], 'counts': {t:x['rows'] for t,x in manifest['tables'].items()}}, ensure_ascii=True))


def table(name):
    return json.loads(gzip.decompress((BACKUP / (name + '.json.gz')).read_bytes()))


def inventory():
    manifest = json.loads((OUT / 'snapshot_manifest.json').read_text(encoding='utf8'))
    print(json.dumps({t: manifest['schema'][t] for t in ('jobs_raw','jobs','job_skills','workers','worker_skills','skills','skill_aliases','reporting_datasets','crawler_batches')}, ensure_ascii=True))
    print('BATCHES', json.dumps(table('crawler_batches'), ensure_ascii=True))
    print('DATASETS', json.dumps(table('reporting_datasets'), ensure_ascii=True))
    print('INDUSTRIES', json.dumps(table('industries'), ensure_ascii=True))


def prepare():
    """Create exact, provisional IDs from the local snapshot, not MySQL writes."""
    spec = importlib.util.spec_from_file_location('existing_normalizer', SOURCE / 'services/grounded_skill_extraction.py')
    normalizer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(normalizer)
    key = normalizer.canonical_skill_key
    baseline_path=OUT/'dashboard_skill_baseline.json'
    if not baseline_path.exists():raise RuntimeError('Freeze Dashboard API/UI eligibility before preparing a proposal')
    baseline=json.loads(baseline_path.read_text(encoding='utf8'))
    assert all(x.get('ui_api_match') and x.get('typed_all_match') for x in baseline['ui_api_checks'])
    assert hashlib.sha256((OUT/'snapshot_manifest.json').read_bytes()).hexdigest()==baseline['snapshot_manifest_sha256']
    allowed_dashboard=collections.defaultdict(set)
    for r in baseline['eligible_rows']:allowed_dashboard[r['industry_id'],r['period']].add(r['skill_id'])
    allowed_path = SOURCE / 'crawler_bundle/bundle_to_main_project/llm_extraction/allowed_skills.json'
    allowed = json.loads(allowed_path.read_text(encoding='utf8'))
    manifest = json.loads((OUT / 'snapshot_manifest.json').read_text(encoding='utf8'))
    raw = {x['job_id']: x for x in table('jobs_raw')}
    jobs = {x['job_id']: x for x in table('jobs')}
    workers = {x['worker_id']: x for x in table('workers')}
    cvs = {x['cv_id']: x for x in table('cvs_raw')}
    skills = {x['skill_id']: x for x in table('skills')}
    types = {x['skill_type_id']: x['type_code'] for x in table('skill_types')}
    positions = {x['position_id']: x for x in table('positions')}
    industries = {x['industry_id']: x for x in table('industries')}
    batches = {x['batch_code']: x for x in table('crawler_batches')}
    datasets = {x['dataset_id']: x for x in table('reporting_datasets')}
    js, ws = table('job_skills'), table('worker_skills')
    original_path = SOURCE / 'crawler_bundle/bundle_to_main_project/database/clean_job_postings.json'
    original = json.loads(original_path.read_text(encoding='utf8'))
    protected_raw = [str(x['job_id']) for x in original[:20]]
    protected_j = {j['job_id'] for j in jobs.values() if j['raw_job_id'] in protected_raw}
    assert len(protected_j) == 20 and protected_j == set(range(1, 21)), 'Protection order ambiguous: stop'
    protected_w = set(range(1, 21))
    cv_source = json.loads((SOURCE / 'crawler_bundle/bundle_to_main_project/database/clean_resumes_500.json').read_text(encoding='utf8'))
    assert [int(x['cv_id']) for x in cv_source[:20]] == list(range(1, 21))

    # Index existing canonical mechanisms. No inferred synonym dictionary or type changes.
    groups, sid_group, name_index = {}, {}, collections.defaultdict(set)
    for sid, skill in skills.items():
        typ = types[skill['skill_type_id']]
        g = (key(skill['skill_name']), typ)
        groups.setdefault(g, []).append(sid)
        sid_group[sid] = g
        name_index[key(skill['skill_name'])].add(g)
    alias_index = collections.defaultdict(set)
    aliases_by_skill = collections.defaultdict(list)
    for a in table('skill_aliases'):
        if a['skill_id'] in sid_group:
            alias_index[key(a['alias_text'])].add(sid_group[a['skill_id']])
            aliases_by_skill[a['skill_id']].append(a)
    allowed_index = collections.defaultdict(list)
    for name, meta in allowed.items():
        for alias in [name] + meta.get('aliases', []):
            allowed_index[key(alias)].append((name, meta['skill_type']))
    group_meta = {}
    for g, ids in groups.items():
        names = [skills[s]['skill_name'] for s in ids]
        aliases = set(names)
        for a in (a for sid in ids for a in aliases_by_skill[sid]):
            ak = key(a['alias_text'])
            if a['skill_id'] in ids and alias_index[ak] == {g} and (not name_index[ak] or name_index[ak] == {g}):
                aliases.add(a['alias_text'])
        matching = set()
        for name in aliases:
            matching.update(allowed_index.get(key(name), []))
        same_type = sorted(x for x in matching if x[1] == g[1])
        valid = (bool(same_type) and len({key(x[0]) for x in same_type}) == 1
                 and not normalizer.is_benefit_or_non_skill(names[0]) and not normalizer.is_geographical_entity(names[0]))
        # Allowlist buckets are eligibility labels, not proof of semantic identity.
        # E.g. its communication bucket includes storytelling and visual presentation.
        # Preserve the existing canonical_skill_key identity and DB display name.
        canonical_name = names[0]
        for nm, typ in same_type:
            aliases.update(a for a in allowed[nm].get('aliases', []) if key(a)==g[0])
        # Ambiguous aliases may be shown in the catalog but never used as source evidence.
        aliases = {a for a in aliases if len(key(a)) >= 3 and
                   (not name_index[key(a)] or name_index[key(a)] == {g}) and
                   (not alias_index[key(a)] or alias_index[key(a)] == {g})}
        group_meta[g] = {'id': min(ids), 'ids': sorted(ids), 'name': canonical_name,
                         'type': g[1], 'allowed': valid, 'aliases': sorted(aliases, key=len, reverse=True),
                         'catalog_names': names, 'allowed_matches': sorted(matching)}

    # Never union distinct skill names transitively through broad allowlist/DB aliases.
    # canonical_skill_key is the sole identity owner; aliases only locate evidence.
    eligible_by_industry=collections.defaultdict(set)
    for (ind,quarter),ids in allowed_dashboard.items():eligible_by_industry[ind].update(ids)
    for g,meta in group_meta.items():
        visible=set(meta['ids']) & set().union(*eligible_by_industry.values())
        if visible:meta['id']=min(visible)
    families={g:{key(nm) for nm,typ in meta['allowed_matches'] if typ==g[1]} for g,meta in group_meta.items()}
    def already_present_or_ambiguous_family(g, existing):
        # A broad bucket is NOT identity proof. Conservatively skip the candidate
        # rather than insert two possible aliases or merge their observed counts.
        return any(gg[0]==g[0] or (gg[1]==g[1] and bool(families[g]&families[gg])) for gg in existing)

    def published(period):
        ds = datasets.get(period, {})
        candidates = [b for b in batches.values() if b['period_code'] == period]
        return bool(ds.get('is_published') == 1 and ds.get('status') == 'PUBLISHED' and
                    any(b['quality_gate_passed'] == 1 and b['published_to_dashboard'] == 1 and
                        b['status'] in ('VALIDATED','PUBLISHED') for b in candidates))

    # Same documented legacy fallback as read_period_workers; expose its uncertainty.
    category_ind = {'Information Technology': 1, 'Tourism & Services': 2, 'Logistics': 3, 'Economics': 4}
    job_info, worker_info, quarters = {}, {}, []
    for j in jobs.values():
        r = raw.get(j['raw_job_id'])
        b = batches.get(r['batch_id']) if r else None
        p = positions.get(j['position_id'])
        if b and b['period_code'].startswith('2026_') and p:
            job_info[j['job_id']] = {'quarter': b['period_code'], 'industry': p['industry_id'],
                'eligible': published(b['period_code']) and j['status'] == 'active' and r['llm_processed'] == 1}
    for wid, w in workers.items():
        c = cvs.get(w['cv_raw_id'] or wid)
        b = batches.get(c['batch_id']) if c else None
        quarter = b['period_code'] if b else ('2026_Q2' if wid <= 500 else '2026_Q3' if wid <= 1500 else None)
        p = positions.get(w['target_position_id'], {})
        ind = category_ind.get(c['category']) if c else None
        coherent = p.get('industry_id') in (None, ind)
        worker_info[wid] = {'quarter': quarter, 'industry': ind,
            'eligible': bool(quarter and published(quarter) and w['is_active'] == 1 and c and c['llm_processed'] == 1 and ind and coherent),
            'raw_link': 'DIRECT_FK' if w['cv_raw_id'] else 'LEGACY_ID_FALLBACK_NEEDS_APPROVAL',
            'cv_id': c['cv_id'] if c else None}
    for q in ['2026_Q1','2026_Q2','2026_Q3','2026_Q4']:
        batches_q = [b for b in batches.values() if b['period_code'] == q]
        quarters.append({'quarter': q, 'published': published(q), 'dataset_status': datasets[q]['status'],
            'batch_status': ','.join(b['status'] for b in batches_q) or 'NONE',
            'raw_jp': sum(1 for r in raw.values() if batches.get(r['batch_id'], {}).get('period_code') == q),
            'cleaned_jp': sum(x['quarter'] == q for x in job_info.values()),
            'active_jp': sum(x['quarter'] == q and jobs[jid]['status'] == 'active' for jid,x in job_info.items()),
            'eligible_jp': sum(x['quarter'] == q and x['eligible'] for x in job_info.values()),
            'existing_cv': sum(x['quarter'] == q for x in worker_info.values()),
            'eligible_cv': sum(x['quarter'] == q and x['eligible'] for x in worker_info.values())})
    eligible_j = {jid for jid, x in job_info.items() if x['eligible']}
    eligible_w = {wid for wid, x in worker_info.items() if x['eligible']}
    all_jg, explicit_jg, all_wg = collections.defaultdict(set), collections.defaultdict(set), collections.defaultdict(set)
    actual_j_ids, actual_w_ids = collections.defaultdict(set), collections.defaultdict(set)
    demand, supply = collections.defaultdict(set), collections.defaultdict(set)
    jp_peer, cv_peer = collections.defaultdict(set), collections.defaultdict(set)
    for x in js:
        g = sid_group[x['skill_id']]
        all_jg[x['job_id']].add(g)
        actual_j_ids[x['job_id']].add(x['skill_id'])
        if x['source'] == 'explicit':
            explicit_jg[x['job_id']].add(g)
            info=job_info.get(x['job_id'],{})
            permitted=x['skill_id'] in allowed_dashboard[info.get('industry'),info.get('quarter')]
            if permitted:demand[g].add(x['job_id'])
            if permitted and x['job_id'] in eligible_j:
                jp_peer[(jobs[x['job_id']]['position_id'], g)].add(x['job_id'])
    for x in ws:
        g = sid_group[x['skill_id']]
        all_wg[x['worker_id']].add(g)
        actual_w_ids[x['worker_id']].add(x['skill_id'])
        info=worker_info.get(x['worker_id'],{})
        if x['skill_id'] in allowed_dashboard[info.get('industry'),info.get('quarter')]:supply[g].add(x['worker_id'])
        if x['worker_id'] in eligible_w:
            cv_peer[(workers[x['worker_id']]['target_position_id'], g)].add(x['worker_id'])

    text_j = {jid: normalizer.normalize_skill_name('\n'.join(str(raw[jobs[jid]['raw_job_id']].get(k) or '')
              for k in ('title','description','requirements','skills_required_tags','skills_preferred_tags'))) for jid in eligible_j}
    text_w = {wid: normalizer.normalize_skill_name(cvs.get(worker_info[wid]['cv_id'],{}).get('raw_text','')) for wid in eligible_w}
    evidence_patterns = {g: re.compile(r'(?<![\w+#])(?:'+'|'.join(re.escape(normalizer.normalize_skill_name(a)) for a in m['aliases'])+r')(?![\w+#])')
                         for g,m in group_meta.items() if m['aliases']}
    def evidence(norm, g):
        pattern = evidence_patterns.get(g)
        match = pattern.search(norm) if pattern else None
        return norm[max(0,match.start()-75):match.end()+75] if match else ''

    targets, proposed_j, proposed_w = [], [], []
    proposed_groups_j, proposed_groups_w = collections.defaultdict(set), collections.defaultdict(set)
    for ind, meta in industries.items():
        jids = {jid for jid in eligible_j if job_info[jid]['industry'] == ind}
        wids = {wid for wid in eligible_w if worker_info[wid]['industry'] == ind}
        # Existing Dashboard rows require demand_count > 0; do not introduce unrelated zero-demand catalog entries.
        ranked = [g for g in groups if demand[g] & jids and set(groups[g]) & eligible_by_industry[ind]]
        ranked.sort(key=lambda g: (-Fraction(len(demand[g] & jids), len(jids)), min(set(groups[g]) & eligible_by_industry[ind])))
        for index, g in enumerate(ranked):
            gm = copy.deepcopy(group_meta[g])
            gm['id']=min(set(groups[g]) & eligible_by_industry[ind])
            gm['name']=skills[gm['id']]['skill_name']
            group = 'TOP10' if index < 10 else 'BOTTOM10' if index >= max(10, len(ranked)-10) else 'MIDDLE'
            dc, sc = len(demand[g] & jids), len(supply[g] & wids)
            dp = Fraction(dc, len(jids))
            j_range = (Fraction(0),Fraction(0)) if group == 'BOTTOM10' or (group == 'TOP10' and dp > Fraction(1,2)) else (Fraction(20,100),Fraction(30,100)) if group == 'TOP10' else (Fraction(10,100),Fraction(15,100))
            w_range = (Fraction(10,100),Fraction(15,100)) if group == 'MIDDLE' else (Fraction(5,100),Fraction(10,100))
            def counts(n, existing, span):
                low = min(n-existing, (n*span[0]).__ceil__())
                high = min(n-existing, (n*span[1]).__floor__())
                midpoint = min(n-existing, (n*(span[0]+span[1])/2).__ceil__())
                return low, high, min(high, midpoint) if high >= low else 0
            jl,jh,jt = counts(len(jids),dc,j_range)
            wl,wh,wt = counts(len(wids),sc,w_range)
            jc, wc = [], []
            if gm['allowed'] and jt:
                for jid in sorted(jids - protected_j):
                    if gm['id'] not in allowed_dashboard[ind,job_info[jid]['quarter']]:continue
                    if already_present_or_ambiguous_family(g,all_jg[jid] | proposed_groups_j[jid]):
                        continue
                    j = jobs[jid]; r = raw[j['raw_job_id']]
                    ev = evidence(text_j[jid],g)
                    peers = sorted(jp_peer[(j['position_id'],g)] - {jid})
                    if not ev and not peers:
                        continue
                    jc.append((0 if ev else 1, -len(peers), jid, ev, peers))
            if gm['allowed'] and wt:
                for wid in sorted(wids - protected_w):
                    if gm['id'] not in allowed_dashboard[ind,worker_info[wid]['quarter']]:continue
                    if already_present_or_ambiguous_family(g,all_wg[wid] | proposed_groups_w[wid]):
                        continue
                    w = workers[wid]; c = cvs.get(worker_info[wid]['cv_id'], {})
                    ev = evidence(text_w[wid],g)
                    peers = sorted(cv_peer[(w['target_position_id'],g)] - {wid}) if w['target_position_id'] is not None else []
                    if not ev and not peers:
                        continue
                    wc.append((0 if ev else 1, -len(peers), wid, ev, peers))
            for candidate, dest, kind in ((jc,proposed_j,'JP'),(wc,proposed_w,'CV')):
                count = jt if kind == 'JP' else wt
                candidate.sort()
                for _,_,entity_id,ev,peers in candidate[:count]:
                    (proposed_groups_j if kind=='JP' else proposed_groups_w)[entity_id].add(g)
                    data = jobs[entity_id] if kind == 'JP' else workers[entity_id]
                    info = job_info[entity_id] if kind == 'JP' else worker_info[entity_id]
                    posid = data['position_id'] if kind == 'JP' else data['target_position_id']
                    existing = all_jg[entity_id] if kind == 'JP' else all_wg[entity_id]
                    dest.append({'kind':kind,'id':entity_id,'raw_id':data['raw_job_id'] if kind == 'JP' else info['cv_id'],
                        'industry':ind,'quarter':info['quarter'],'position_id':posid,'position':positions.get(posid,{}).get('position_name','Chưa có vị trí mục tiêu'),
                        'skill_id':gm['id'],'canonical':g[0],'skill':gm['name'],'type':g[1],'group':group,
                        'provenance':'TARGET_SUPPLEMENT_PENDING_REVIEW',
                        'evidence_status':'TEXT_MATCH_REQUIRES_CONTEXT_REVIEW' if ev else 'STATISTICAL_PROPOSAL_PEER_POSITION_ONLY',
                        'evidence_excerpt': ev if kind == 'JP' else '',
                        'cv_text_match':bool(ev) if kind == 'CV' else None,
                        'peer_ids':peers,'duplicate':False,'suitability':'Chưa xác minh ngữ nghĩa; cần duyệt từng liên kết',
                        'raw_link':info.get('raw_link','DIRECT_FK'),
                        'existing_skill_ids':sorted((actual_j_ids if kind=='JP' else actual_w_ids)[entity_id]),
                        'existing_canonical':[gg[0] for gg in sorted(existing)]})
            targets.append({'industry':ind,'industry_name':meta['industry_name_vi'],'rank':index+1,'group':group,
                'skill_id':gm['id'],'skill_ids':gm['ids'],'canonical':g[0],'skill':gm['name'],'type':g[1],
                'jp_denom':len(jids),'cv_denom':len(wids),'demand_count':dc,'supply_count':sc,
                'demand_fraction':str(dp),'jp_pp_min':float(j_range[0]),'jp_pp_max':float(j_range[1]),
                'cv_pp_min':float(w_range[0]),'cv_pp_max':float(w_range[1]),
                'jp_min_links':jl,'jp_max_links':jh,'jp_target_links':jt,'cv_min_links':wl,'cv_max_links':wh,'cv_target_links':wt,
                'jp_candidates':len(jc),'cv_candidates':len(wc),'jp_proposed':min(jt,len(jc)), 'cv_proposed':min(wt,len(wc)),
                'allowed':gm['allowed'],'reason':('ALLOWED_EXISTING_CATALOG' if gm['allowed'] else 'BLOCKED_NOT_IN_ALLOWLIST_OR_TYPE_MISMATCH'),
                'discrete_limit': jl>jh or wl>wh})

    subset_violations=[x for x in proposed_j+proposed_w if x['skill_id'] not in allowed_dashboard[x['industry'],x['quarter']]]
    assert not subset_violations,'FAIL: Proposed Skill IDs are not a subset of frozen Dashboard eligibility'
    # Per-record original text is preserved byte-for-byte before a delimited appendix.
    additions = collections.defaultdict(list)
    for x in proposed_j:
        additions[x['id']].append(x)
    previews, sql_apply, sql_rollback = [], [], []
    run_id = 'SKILLLED_TARGET_2026_REVIEW_20261127'
    def literal(s):
        return 'NULL' if s is None else 'CONVERT(0x'+s.encode('utf8').hex()+' USING utf8mb4)' if s else "''"
    for jid, links in sorted(additions.items()):
        j = jobs[jid]; r = raw[j['raw_job_id']]; old = r['description']
        block = ('\n\n[[SKILLLED_SYSTEM_APPENDIX:'+run_id+']]\n'
            'NỘI DUNG MÔ PHỎNG DO HỆ THỐNG ĐỀ XUẤT THEO MỤC TIÊU THỐNG KÊ; KHÔNG PHẢI YÊU CẦU GỐC CỦA NHÀ TUYỂN DỤNG.\n'
            'Trạng thái: CHỜ DUYỆT; không dùng làm bằng chứng explicit hoặc tính nhu cầu thực tế.\n'
            + '\n'.join('- skill_id='+str(x['skill_id'])+'; '+x['skill']+'; source=target_supplement; evidence='+x['evidence_status'] for x in links)
            + '\n[[/SKILLLED_SYSTEM_APPENDIX:'+run_id+']]')
        new = (old or '') + block
        oldhash = hashlib.sha256((old or '').encode('utf8')).hexdigest()
        newhash = hashlib.sha256(new.encode('utf8')).hexdigest()
        previews.append({'job_id':jid,'raw_job_id':r['job_id'],'quarter':job_info[jid]['quarter'],
            'industry':job_info[jid]['industry'],'original_description':old,'original_was_null':old is None,
            'original_sha256':oldhash,'appendix':block,'preview_description':new,'preview_sha256':newhash,
            'links':links,'raw_before_sha256':digest(r),'cleaned_before_sha256':digest(j)})
        guard = ("job_id="+literal(r['job_id'])+" AND batch_id="+literal(r['batch_id'])+
            " AND SHA2(COALESCE(description,''),256)='"+oldhash+"' AND (description IS NULL)="+str(int(old is None)))
        sql_apply.append("UPDATE jobs_raw SET description=CONCAT(COALESCE(description,''),"+literal(block)+") WHERE "+guard+"; -- MUST affect exactly 1 row; otherwise abort and ROLLBACK")
        sql_rollback.append("UPDATE jobs_raw SET description="+literal(old)+" WHERE job_id="+literal(r['job_id'])+" AND SHA2(COALESCE(description,''),256)='"+newhash+"'; -- MUST affect exactly 1 row; otherwise stop")
    sql_header = ('-- CHỈ ĐỂ DUYỆT. KHÔNG CHẠY TRÊN PRODUCTION. KHÔNG CÓ LỆNH COMMIT.\n'
        '-- Cần executor được duyệt kiểm tra lại toàn bộ hash, cờ Published, 20 JP/CV và affected_rows=1 từng lệnh.\n'
        "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='REVIEW ONLY: production approval and guarded executor required';\n"
        '-- Không dùng mysql --force: sẽ vô hiệu hóa chốt chặn trên.\n'
        '-- Các lệnh bên dưới cố ý được comment toàn bộ.\n')
    (OUT/'proposed_raw_updates.sql.txt').write_text(sql_header+'\n'.join('-- '+x for x in sql_apply)+'\n',encoding='utf8')
    (OUT/'proposed_raw_rollback.sql.txt').write_text(sql_header+'\n'.join('-- '+x for x in reversed(sql_rollback))+'\n',encoding='utf8')
    (BACKUP/'raw_description_previews.json.gz').write_bytes(gzip.compress(canonical_json(previews).encode('utf8'),mtime=0))
    # Future 3NF SQL is review text only. Both ENUM changes and consumer isolation are prerequisites.
    relation_sql = ["-- CẦN DUYỆT SCHEMA + consumer filters TRƯỚC. KHÔNG TẠO TABLE MỚI.",
        "-- ALTER TABLE job_skills MODIFY extraction_source ENUM('topcv_tag','llm','employer','target_supplement') NOT NULL;",
        "-- ALTER TABLE worker_skills MODIFY extraction_source ENUM('cv_llm','self_declared','course','target_supplement') NOT NULL;",
        "-- Bảo toàn NULL/default/comment/charset và mọi thuộc tính schema thực tế; SQL ALTER trên chỉ minh họa phạm vi, chưa phải migration thực thi.",
        "-- Mọi consumer worker_skills phải loại target_supplement khi tính Supply thực tế; không chỉ sửa Dashboard.",
        "-- Tách appendix khỏi văn bản gốc trước mọi extraction; không trộn vào requirements hoặc explicit."]
    for x in proposed_j:
        relation_sql.append("-- INSERT INTO job_skills(job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES ("+str(x['id'])+','+str(x['skill_id'])+",'mentioned','target_supplement',NULL,'target_supplement');")
    for x in proposed_w:
        relation_sql.append("-- INSERT INTO worker_skills(worker_id,skill_id,proficiency_level,extraction_source,confidence_score) VALUES ("+str(x['id'])+','+str(x['skill_id'])+",NULL,'target_supplement',NULL); -- proficiency NULL allowed by snapshot schema; do not invent proficiency")
    relation_sql += ['-- ROLLBACK từng quan hệ chỉ khi khớp manifest ID + source target_supplement và không có thay đổi hậu kiểm; không xóa quan hệ gốc.']
    (OUT/'proposed_relations_and_schema.sql.txt').write_text(sql_header+'\n'.join(relation_sql)+'\n',encoding='utf8')
    plan = {'status':'PENDING APPROVAL','run_id':run_id,'quarters':quarters,
        'scope_note':'Chỉ Published + batch Validation PASS. Q3 preview không thuộc phạm vi. Không phải số ALL đang bao gồm preview trên Dashboard.',
        'ranking_note':'Demand chưa làm tròn; chỉ canonical_skill_key xác định identity cùng type, không gộp theo nhóm whitelist rộng. Chỉ Demand > 0 như Analytics. Hòa hạng theo skill_id. Bỏ ứng viên có family alias mơ hồ với skill đã có, không gộp tử số. TOP10 ưu tiên nếu tổng <20.',
        'provenance_note':'Mọi đề xuất mô phỏng giữ TARGET_SUPPLEMENT_PENDING_REVIEW kể cả khớp từ; khớp từ không xác nhận ngữ nghĩa. Không dùng explicit, cv_llm hay self_declared cho mục tiêu thống kê.',
        'sources':{'normalizer':str(SOURCE/'services/grounded_skill_extraction.py'),'normalizer_sha256':hashlib.sha256((SOURCE/'services/grounded_skill_extraction.py').read_bytes()).hexdigest(),
            'allowed_skills':str(allowed_path),'allowed_sha256':hashlib.sha256(allowed_path.read_bytes()).hexdigest(),
            'original_jp':str(original_path),'original_jp_sha256':hashlib.sha256(original_path.read_bytes()).hexdigest()},
        'dashboard_eligibility':{'baseline':str(baseline_path),'baseline_sha256':hashlib.sha256(baseline_path.read_bytes()).hexdigest(),
            'proposed_subset_passed':True,'violations':0,'scope_key':'industry + quarter + location_id=all + displayed skill_id with positive unrounded demand_count',
            'no_province_plan':'No location-specific uplift is proposed; a province plan requires a separate frozen location baseline.'},
        'targets':targets,'proposed_jp':proposed_j,'proposed_cv':proposed_w,
        'protected_jp':[{'order':i+1,'raw_id':rid,'job_id':next(j['job_id'] for j in jobs.values() if j['raw_job_id']==rid),
            'raw_hash':digest(raw[rid]),'cleaned_hash':digest(next(j for j in jobs.values() if j['raw_job_id']==rid))} for i,rid in enumerate(protected_raw)],
        'protected_cv':[{'order':i,'worker_id':i,'raw_cv_id':workers[i]['cv_raw_id'] or i,'worker_hash':digest(workers[i]),'cv_hash':digest(cvs[workers[i]['cv_raw_id'] or i])} for i in sorted(protected_w)],
        'catalog': [{'key':g[0],**{k:v for k,v in meta.items() if k!='aliases'}} for g,meta in group_meta.items()],
        'job_info':job_info,'worker_info':worker_info,
        'counts':{'eligible_jp':len(eligible_j),'eligible_cv':len(eligible_w),'protected_jp':20,'protected_cv':20,
            'skills_ranked_industry_rows':len(targets),'proposed_jp_links':len(proposed_j),'proposed_cv_links':len(proposed_w),
            'jp_descriptions':len(previews),'workers_affected':len({x['id'] for x in proposed_w}),
            'jp_min_shortfall_skills':sum(t['jp_proposed']<t['jp_min_links'] for t in targets),
            'cv_min_shortfall_skills':sum(t['cv_proposed']<t['cv_min_links'] for t in targets),
            'cv_legacy_fallback':sum(worker_info[w]['raw_link']!='DIRECT_FK' for w in eligible_w)}}
    (OUT/'review_plan.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'counts':plan['counts'],'quarters':quarters},ensure_ascii=True))


def dryrun():
    """Apply only to in-memory SQLite; prove original bytes and rollback invariants."""
    plan = json.loads((OUT/'review_plan.json').read_text(encoding='utf8'))
    previews = json.loads(gzip.decompress((BACKUP/'raw_description_previews.json.gz').read_bytes()))
    results = []
    def check(name, condition, detail=''):
        results.append({'test':name,'passed':bool(condition),'detail':str(detail)})
        if not condition:
            raise AssertionError(name+': '+str(detail))
    manifest = json.loads((OUT/'snapshot_manifest.json').read_text(encoding='utf8'))
    check('Backup integrity, all tables', all(hashlib.sha256(Path(t['path']).read_bytes()).hexdigest()==t['file_sha256'] and
          hashlib.sha256(gzip.decompress(Path(t['path']).read_bytes())).hexdigest()==t['data_sha256'] for t in manifest['tables'].values()), len(manifest['tables']))
    db = sqlite3.connect(':memory:')
    db.execute('CREATE TABLE raw(job_id TEXT PRIMARY KEY, description TEXT, immutable_json TEXT NOT NULL)')
    raw_rows = table('jobs_raw')
    for r in raw_rows:
        other = {k:v for k,v in r.items() if k!='description'}
        db.execute('INSERT INTO raw VALUES (?,?,?)',(r['job_id'],r['description'],canonical_json(other)))
    db.commit()
    before = db.execute('SELECT * FROM raw ORDER BY job_id').fetchall()
    db.execute('BEGIN')
    for p in previews:
        changed = db.execute('UPDATE raw SET description=? WHERE job_id=? AND description IS ?',
                             (p['preview_description'],p['raw_job_id'],p['original_description'])).rowcount
        check('Guard exact single RAW '+p['raw_job_id'],changed==1)
        check('Idempotence '+p['raw_job_id'], db.execute('UPDATE raw SET description=? WHERE job_id=? AND description IS ?',
            (p['preview_description'],p['raw_job_id'],p['original_description'])).rowcount==0)
        check('Original text prefix preserved '+p['raw_job_id'],p['preview_description']==(p['original_description'] or '')+p['appendix'])
        check('Source label '+p['raw_job_id'],'KHÔNG PHẢI YÊU CẦU GỐC' in p['appendix'] and 'source=target_supplement' in p['appendix'])
        check('Explicit simulation label '+p['raw_job_id'],'MÔ PHỎNG' in p['appendix'])
    changed_ids = {p['raw_job_id'] for p in previews}
    after = db.execute('SELECT * FROM raw ORDER BY job_id').fetchall()
    check('Off-scope RAW rows unchanged',all(b==a for b,a in zip(before,after) if b[0] not in changed_ids))
    check('All RAW metadata unchanged',all(b[0]==a[0] and b[2]==a[2] for b,a in zip(before,after)))
    check('20 protected JP unchanged',all(b==a for b,a in zip(before,after) if b[0] in {x['raw_id'] for x in plan['protected_jp']}))
    db.rollback()
    check('Transaction rollback identical',before==db.execute('SELECT * FROM raw ORDER BY job_id').fetchall())
    # Verify a later guarded restore, including original NULL versus empty text.
    for p in previews:
        db.execute('UPDATE raw SET description=? WHERE job_id=?',(p['preview_description'],p['raw_job_id']))
    db.commit()
    for p in reversed(previews):
        check('Guarded restore '+p['raw_job_id'],db.execute('UPDATE raw SET description=? WHERE job_id=? AND description=?',
            (p['original_description'],p['raw_job_id'],p['preview_description'])).rowcount==1)
    db.commit()
    check('Post-commit restore identical (isolated only)',before==db.execute('SELECT * FROM raw ORDER BY job_id').fetchall())
    db.close()
    for kind,links,protected in [('JP',plan['proposed_jp'],{x['job_id'] for x in plan['protected_jp']}),('CV',plan['proposed_cv'],{x['worker_id'] for x in plan['protected_cv']})]:
        keys = [(x['id'],x['canonical'],x['type']) for x in links]
        check(kind+' no duplicate canonical proposed',len(keys)==len(set(keys)))
        check(kind+' no duplicate existing canonical',all(x['canonical'] not in x['existing_canonical'] for x in links))
        check(kind+' protected IDs excluded',not (protected & {x['id'] for x in links}))
        check(kind+' Published-only quarters',all(next(q['published'] for q in plan['quarters'] if q['quarter']==x['quarter']) for x in links))
        check(kind+' no false provenance',all(x['provenance']=='TARGET_SUPPLEMENT_PENDING_REVIEW' for x in links))
        catalog={(m['key'],m['type']):m for m in plan['catalog']}
        sid_group={sid:g for g,m in catalog.items() for sid in m['ids']}
        families={g:{nm for nm,typ in m['allowed_matches'] if typ==g[1]} for g,m in catalog.items()}
        seen=collections.defaultdict(set)
        for x in links:
            g=(x['canonical'],x['type'])
            existing={sid_group[sid] for sid in x['existing_skill_ids']} | seen[x['id']]
            check(kind+' ambiguous family skipped '+str(x['id'])+':'+str(x['skill_id']),
                  all(gg[0]!=g[0] and not(gg[1]==g[1] and families[gg]&families[g]) for gg in existing))
            seen[x['id']].add(g)
    target_keys = [(x['industry'],x['canonical'],x['type']) for x in plan['targets']]
    check('Ranking groups disjoint',len(target_keys)==len(set(target_keys)))
    check('Ranks use unrounded Demand',all(Fraction(t['demand_count'],t['jp_denom'])==Fraction(t['demand_fraction']) for t in plan['targets']))
    baseline=json.loads((OUT/'dashboard_skill_baseline.json').read_text(encoding='utf8'))
    permitted={(r['industry_id'],r['period'],r['skill_id']) for r in baseline['eligible_rows']}
    check('Proposed IDs subset Eligible Dashboard IDs in own industry/quarter',all((x['industry'],x['quarter'],x['skill_id']) in permitted for x in plan['proposed_jp']+plan['proposed_cv']))
    check('Baseline eligibility uses positive raw counts, not rounded percentages',all(r['demand_count']>0 and r['published_gate'] for r in baseline['eligible_rows']))
    for t in plan['targets']:
        jp = sum(x['industry']==t['industry'] and x['canonical']==t['canonical'] and x['type']==t['type'] for x in plan['proposed_jp'])
        cv = sum(x['industry']==t['industry'] and x['canonical']==t['canonical'] and x['type']==t['type'] for x in plan['proposed_cv'])
        check('Counts '+str(t['industry'])+':'+str(t['skill_id']),jp==t['jp_proposed'] and cv==t['cv_proposed'])
        check('Cap 100% '+str(t['industry'])+':'+str(t['skill_id']),t['demand_count']+jp<=t['jp_denom'] and t['supply_count']+cv<=t['cv_denom'])
        if t['group']=='BOTTOM10' or (t['group']=='TOP10' and Fraction(t['demand_fraction'])>Fraction(1,2)):
            check('Demand unchanged for exempt group '+str(t['industry'])+':'+str(t['skill_id']),jp==0)
    # Current ENUM cannot store the required source. Rejection is an expected blocker.
    db = sqlite3.connect(':memory:')
    db.execute("CREATE TABLE current_schema_probe(source TEXT CHECK(source IN ('cv_llm','self_declared','course')))")
    rejected = False
    try:
        db.execute('INSERT INTO current_schema_probe VALUES (?)',('target_supplement',))
    except sqlite3.IntegrityError:
        rejected = True
    check('Existing provenance constraint rejects target source',rejected,'SQLite CHECK models captured MySQL ENUM; not a MySQL migration test')
    db.close()
    check('2026 year denominators equal eligible quarter sums',sum(q['eligible_jp'] for q in plan['quarters'])==plan['counts']['eligible_jp'] and
          sum(q['eligible_cv'] for q in plan['quarters'])==plan['counts']['eligible_cv'])
    (OUT/'dryrun_results.json').write_text(json.dumps({'environment':'SQLite :memory:, local snapshot only',
        'production_mutations':0,'mysql_migration_tested':False,'tests':results,'passed':len(results),'failed':0},ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'passed':len(results),'failed':0,'production_mutations':0}))


def verify_live():
    """Second consistent SELECT-only snapshot and safe GET smoke checks."""
    manifest = json.loads((OUT/'snapshot_manifest.json').read_text(encoding='utf8'))
    result = {'tables':{},'api':[],'production_mutations':0}
    # These are verified read-only routes. No CV upload, crawler, or validation call.
    for suffix in ['/health','/api/dashboard/analytics?period=2026_Q2&location_id=all&skill_type=ALL',
                   '/api/dashboard/locations?period=2026_Q2','/api/dashboard/employers?period=2026_Q2&location_id=all',
                   '/api/dashboard/analytics?period=2025_ALL&location_id=all&skill_type=ALL']:
        try:
            with urllib.request.urlopen('http://127.0.0.1:8000'+suffix,timeout=45) as response:
                value = json.load(response)
                result['api'].append({'path':suffix,'status':response.status,'json_type':type(value).__name__,
                    'top_level_keys':list(value)[:12] if isinstance(value,dict) else [],'size':len(value) if isinstance(value,(dict,list)) else None})
        except Exception as e:
            result['api'].append({'path':suffix,'error':str(e)})
    try:
        with urllib.request.urlopen('http://127.0.0.1:8080/',timeout=15) as response:
            data = response.read()
            result['frontend']={'status':response.status,'bytes':len(data)}
    except Exception as e:
        result['frontend']={'error':str(e)}
    db=connect()
    try:
        with db.cursor() as cur:
            cur.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
            for t, m in manifest['tables'].items():
                cur.execute(m['query'])
                rows=cur.fetchall()
                h=digest(rows)
                result['tables'][t]={'before_rows':m['rows'],'after_rows':len(rows),'same_sha256':h==m['data_sha256'],'after_sha256':h}
    finally:
        db.rollback();db.close()
    result['all_tables_unchanged']=all(x['same_sha256'] for x in result['tables'].values())
    (OUT/'live_verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'all_tables_unchanged':result['all_tables_unchanged'],'tables':len(result['tables']),
                      'api':result['api'],'frontend':result.get('frontend')},ensure_ascii=True))


def supporting_sql():
    """Capture view/trigger definitions and complete the commented SQL review."""
    db=connect()
    context={}
    try:
        with db.cursor() as cur:
            cur.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
            cur.execute('SELECT TABLE_NAME,VIEW_DEFINITION,CHECK_OPTION,IS_UPDATABLE,SECURITY_TYPE FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME')
            context['views']=cur.fetchall()
            cur.execute('SELECT TRIGGER_NAME,EVENT_MANIPULATION,EVENT_OBJECT_TABLE,ACTION_TIMING,ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME')
            context['triggers']=cur.fetchall()
            cur.execute("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,CHARACTER_SET_NAME,COLLATION_NAME,COLUMN_COMMENT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('job_skills','worker_skills') AND COLUMN_NAME='extraction_source' ORDER BY TABLE_NAME")
            context['provenance_columns']=cur.fetchall()
    finally:
        db.rollback();db.close()
    (OUT/'schema_context.json').write_text(json.dumps(context,ensure_ascii=False,indent=2),encoding='utf8')
    preview=json.loads(gzip.decompress((BACKUP/'raw_description_previews.json.gz').read_bytes()))
    jobs={x['job_id']:x for x in table('jobs')}
    plan=json.loads((OUT/'review_plan.json').read_text(encoding='utf8'))
    def lit(value):
        if value is None:return 'NULL'
        if isinstance(value,dict) and '$date' in value:value=value['$date']
        if not value:return "''"
        return 'CONVERT(0x'+str(value).encode('utf8').hex()+' USING utf8mb4)'
    header="-- REVIEW ONLY. TẤT CẢ DML ĐỀU COMMENT. Không có COMMIT.\nSIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='REVIEW ONLY: approval and guarded executor required';\n"
    forward, backward=[],[]
    for p in preview:
        j=jobs[p['job_id']];old=j['description'];new=(old or '')+p['appendix']
        oldhash=hashlib.sha256((old or '').encode('utf8')).hexdigest()
        newhash=hashlib.sha256(new.encode('utf8')).hexdigest()
        # updated_at has ON UPDATE CURRENT_TIMESTAMP: explicitly preserve it.
        guard="job_id="+str(j['job_id'])+" AND raw_job_id="+lit(j['raw_job_id'])+" AND SHA2(COALESCE(description,''),256)='"+oldhash+"' AND (description IS NULL)="+str(int(old is None))
        forward.append("-- UPDATE jobs SET description=CONCAT(COALESCE(description,''),"+lit(p['appendix'])+"), updated_at="+lit(j['updated_at'])+" WHERE "+guard+"; -- expected affected_rows=1, full-row hash + locks required first")
        backward.append("-- UPDATE jobs SET description="+lit(old)+", updated_at="+lit(j['updated_at'])+" WHERE job_id="+str(j['job_id'])+" AND SHA2(COALESCE(description,''),256)='"+newhash+"'; -- expected affected_rows=1")
    (OUT/'proposed_cleaned_updates_and_rollback.sql.txt').write_text(header+'-- FORWARD\n'+'\n'.join(forward)+'\n-- ROLLBACK ONLY AFTER MANIFEST/HASH CHECK\n'+'\n'.join(reversed(backward))+'\n',encoding='utf8')
    rollback=[]
    for x in plan['proposed_jp']:
        rollback.append("-- DELETE FROM job_skills WHERE job_id="+str(x['id'])+' AND skill_id='+str(x['skill_id'])+" AND extraction_source='target_supplement' AND source='target_supplement' AND requirement_level='mentioned' AND confidence_score IS NULL; -- expected_rows=1, only manifest-created rows")
    for x in plan['proposed_cv']:
        rollback.append("-- DELETE FROM worker_skills WHERE worker_id="+str(x['id'])+' AND skill_id='+str(x['skill_id'])+" AND extraction_source='target_supplement' AND proficiency_level IS NULL AND confidence_score IS NULL; -- expected_rows=1, only manifest-created rows")
    (OUT/'proposed_relations_rollback.sql.txt').write_text(header+'\n'.join(rollback)+'\n',encoding='utf8')
    migration=['-- SCHEMA REVIEW ONLY: MySQL ALTER causes implicit COMMIT, not reversible by ROLLBACK.',
        '-- Separate schema approval, independent MySQL clone validation and reverse migration are required. Do not apply with current DML review.',
        '-- No tables or columns proposed. Preserve existing nullability, default, charset, collation, extra and comment.']
    for c in context['provenance_columns']:
        newtype=c['COLUMN_TYPE'][:-1]+",'target_supplement')"
        attrs=' CHARACTER SET '+c['CHARACTER_SET_NAME']+' COLLATE '+c['COLLATION_NAME']+(' NULL' if c['IS_NULLABLE']=='YES' else ' NOT NULL')
        if c['COLUMN_DEFAULT'] is not None:attrs+=' DEFAULT '+lit(c['COLUMN_DEFAULT'])
        assert c['EXTRA']=='' and c['COLUMN_COMMENT']=='', 'Unexpected column attributes: manual review required'
        migration.append('-- ALTER TABLE `'+c['TABLE_NAME']+'` MODIFY COLUMN `extraction_source` '+newtype+attrs+';')
        migration.append('-- Reverse only after verified zero target_supplement rows: ALTER TABLE `'+c['TABLE_NAME']+'` MODIFY COLUMN `extraction_source` '+c['COLUMN_TYPE']+attrs+';')
    for v in context['views']:
        if any(t in v['VIEW_DEFINITION'].lower() for t in ('worker_skills','job_skills')):
            migration.append('-- Consumer requiring explicit source isolation before inserts: VIEW '+v['TABLE_NAME'])
    (OUT/'proposed_provenance_migration.sql.txt').write_text(header+'\n'.join(migration)+'\n',encoding='utf8')
    relation_file=OUT/'proposed_relations_and_schema.sql.txt'
    relation_file.write_text('\n'.join(line for line in relation_file.read_text(encoding='utf8').splitlines()
        if not line.startswith('-- ALTER TABLE'))+'\n-- Authoritative schema SQL: proposed_provenance_migration.sql.txt\n',encoding='utf8')
    print(json.dumps({'views':len(context['views']),'triggers':len(context['triggers']),'cleaned_append_count':len(preview),'relation_rollback_count':len(rollback)},ensure_ascii=True))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['snapshot', 'inventory', 'prepare', 'dryrun', 'verify_live', 'supporting_sql'])
    action = parser.parse_args().action
    globals()[action]()
