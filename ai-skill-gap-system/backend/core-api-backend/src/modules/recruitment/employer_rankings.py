"""Employer ranking from SELECT-only, published MySQL cohorts. No skill JOIN in counts."""
from collections import defaultdict
import re
import unicodedata
from sqlalchemy import bindparam, text
from src.services.observed_analytics import INDUSTRIES, ALIASES, declared_locations, normalize_location
from src.services.reporting_scope import job_period_predicate

LABELS = {i: label for _, i, label, _ in INDUSTRIES}
KEYS = {key: i for key, i, _, _ in INDUSTRIES}
NON_EMPLOYERS = {'', '-', 'n/a', 'unknown', 'không rõ', 'chưa xác định',
                'doanh nghiệp tuyển dụng', 'topcv', 'topcv.vn', 'topcv search',
                'vietnamworks', 'careerbuilder', 'careerlink'}


def normalized_name(value):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', value or '')).strip().casefold()


def validated_scope(period, industry):
    period = (period or '2026_ALL').upper()
    if not re.fullmatch(r'202[56]_(ALL|Q[1-4])', period):
        raise ValueError('Kỳ báo cáo không hợp lệ')
    industry = ALIASES.get(industry, industry)
    if industry in (None, '', 'all', 'ALL'):
        return period, None
    if industry not in KEYS:
        raise ValueError('Ngành nghề không hợp lệ')
    return period, industry


def eligible_company(row):
    name = normalized_name(row.get('company_name'))
    if not row.get('company_id') or name in NON_EMPLOYERS:
        return False
    raw_name = normalized_name(row.get('raw_company_name'))
    return not raw_name or raw_name == name


def rank_rows(rows, limit=10):
    """Count DISTINCT IDs. Similar names under different IDs are never merged."""
    job_companies = defaultdict(set)
    for row in rows:
        job_companies[row['job_id']].add(row.get('company_id'))
    ambiguous = {jid for jid, ids in job_companies.items() if len(ids) > 1}
    companies, excluded, names = {}, set(), defaultdict(set)
    for row in rows:
        if row['job_id'] in ambiguous or not eligible_company(row):
            excluded.add(row['job_id'])
            continue
        cid = int(row['company_id'])
        names[normalized_name(row['company_name'])].add(cid)
        company = companies.setdefault(cid, {'company_id': cid, 'company_name': row['company_name'],
                         '_jobs': set(), '_industries': set(), '_locations': set()})
        company['_jobs'].add(row['job_id'])
        company['_industries'].add(LABELS[row['industry_id']])
        company['_locations'].update(declared_locations(row.get('location')))
    denominator = len(job_companies)
    ordered = sorted(companies.values(), key=lambda c: (-len(c['_jobs']), c['company_id']))
    items = []
    for rank, company in enumerate(ordered[:limit], 1):
        count = len(company['_jobs'])
        items.append({'rank': rank, 'company_id': company['company_id'], 'company_name': company['company_name'],
                      'job_count': count, 'industries': sorted(company['_industries']),
                      'locations': sorted(company['_locations']),
                      'share_pct': round(count * 100 / denominator, 2) if denominator else None})
    return {'items': items, 'total_scope_jobs': denominator, 'total_companies': len(companies),
            'excluded_jobs_missing_identity': len(excluded),
            'possible_duplicate_company_ids': [sorted(ids) for ids in names.values() if len(ids) > 1],
            'tie_break': 'job_count DESC, company_id ASC', 'count_method': 'COUNT(DISTINCT job_id)'}


class EmployerRankings:
    def __init__(self, source):
        self.source = source

    def _read_scope(self, period, location, industry):
        period, industry = validated_scope(period, industry)
        params = {}
        if industry:
            params['industry_id'] = KEYS[industry]
        if period.startswith('2025'):
            # The actual historical schema has no company identity/name; never join by coincidental IDs.
            conditions = ["reporting_year=2025", "is_published=1", "quality_status='STANDARDIZED'",
                          "source_type='SYNTHETIC_RECONSTRUCTED_2025'"]
            if not period.endswith('ALL'):
                conditions.append('reporting_quarter=:quarter')
                params['quarter'] = period.split('_')[1]
            if industry:
                conditions.append('industry_id=:industry_id')
            if location not in ('all', None, ''):
                codes = {'hà nội':'HN', 'hồ chí minh':'HCM', 'cần thơ':'CT'}
                params['location'] = codes.get(normalize_location(location), location)
                conditions.append('location_id=:location')
            with self.source.connection() as conn:
                count = conn.execute(text('SELECT COUNT(DISTINCT job_id) FROM historical_jobs_2025 WHERE '
                                         + ' AND '.join(conditions)), params).scalar_one()
            return [], {'period': period, 'location_id': location, 'industry': industry or 'all',
                        'source_type': 'SYNTHETIC_RECONSTRUCTED_2025', 'total_scope_jobs': int(count),
                        'status': 'MISSING_COMPANY_IDENTITY',
                        'notice': 'Dữ liệu lịch sử synthetic/tái dựng 2025 không có Company ID hoặc tên doanh nghiệp. Chưa đủ dữ liệu để xếp hạng; không tạo tên giả.'}
        if period == '2026_Q1':
            return [], {'period': period, 'location_id': location, 'industry': industry or 'all',
                        'source_type': 'NONE', 'total_scope_jobs': 0, 'status': 'NO_DATA',
                        'notice': 'Không có dữ liệu tuyển dụng trong Quý 1/2026.'}
        if period == '2026_Q4':
            conditions = ["j.status='active'", "r.llm_processed=1", "cb.period_code='2026_Q4'",
                          "cb.quality_gate_passed=1", "cb.published_to_dashboard=1",
                          "cb.status IN ('VALIDATED','PUBLISHED')", "rd.is_published=1", "rd.status='PUBLISHED'",
                          'p.industry_id IN (1,2,3,4)']
        else:
            conditions = ["j.status='active'", "r.llm_processed=1", job_period_predicate(period),
                          'p.industry_id IN (1,2,3,4)']
        if industry:
            conditions.append('p.industry_id=:industry_id')
        sql = ("SELECT DISTINCT j.job_id,j.company_id,c.company_name,r.company_name AS raw_company_name,"
               "j.title,j.chuc_vu,j.position_id,p.position_name,p.industry_id,r.location,j.posted_date,"
               "r.batch_id,cb.period_code,r.job_url FROM jobs j JOIN jobs_raw r ON r.job_id=j.raw_job_id "
               "JOIN positions p ON p.position_id=j.position_id LEFT JOIN companies c ON c.company_id=j.company_id "
               "LEFT JOIN crawler_batches cb ON cb.batch_code=r.batch_id "
               "LEFT JOIN reporting_datasets rd ON rd.dataset_id=cb.period_code WHERE " + ' AND '.join(conditions))
        with self.source.connection() as conn:
            rows = [dict(r) for r in conn.execute(text(sql), params).mappings()]
        if location not in ('all', None, ''):
            target = normalize_location(location)
            rows = [r for r in rows if (not declared_locations(r['location']) if location == 'unknown'
                                       else target in declared_locations(r['location']))]
        if period == '2026_Q4' and not rows:
            return [], {'period': period, 'location_id': location, 'industry': industry or 'all',
                        'source_type': 'CRAWLER_VERIFIED', 'total_scope_jobs': 0, 'status': 'NO_DATA',
                        'notice': 'Không có dữ liệu tuyển dụng hợp lệ trong Quý 4/2026.'}
        return rows, {'period': period, 'location_id': location, 'industry': industry or 'all',
                      'source_type': 'CRAWLER_VERIFIED', 'status': 'PUBLISHED_ONLY',
                      'notice': 'Chỉ tính JD hợp lệ trong phạm vi kỳ/địa bàn/ngành đã chọn (loại Q1 trống và Q4 REJECTED). Kỳ theo batch; tên nền tảng thu thập không phải doanh nghiệp.'}

    def ranking(self, period='2026_ALL', location='all', industry='all'):
        rows, scope = self._read_scope(period, location, industry)
        result = rank_rows(rows)
        if scope['status'] == 'MISSING_COMPANY_IDENTITY':
            result['total_scope_jobs'] = scope['total_scope_jobs']
            result['excluded_jobs_missing_identity'] = scope['total_scope_jobs']
        return dict(result, filters=scope, status=scope['status'], notice=scope['notice'])

    def detail(self, company_id, period='2026_ALL', location='all', industry='all'):
        rows, scope = self._read_scope(period, location, industry)
        selected = {r['job_id']:r for r in rows if r['company_id']==company_id and eligible_company(r)}
        if not selected:
            return None
        with self.source.connection() as conn:
            statement = text("SELECT DISTINCT js.job_id,s.skill_id,s.skill_name,st.type_code FROM job_skills js "
                             "JOIN skills s ON s.skill_id=js.skill_id JOIN skill_types st USING(skill_type_id) "
                             "WHERE js.job_id IN :ids AND js.source='explicit' "
                             "AND js.requirement_level IN ('required','preferred')").bindparams(bindparam('ids',expanding=True))
            skills = [dict(r) for r in conn.execute(statement, {'ids': sorted(selected)}).mappings()]
        positions = {}
        for row in selected.values():
            key = (row['position_id'], row['chuc_vu'])
            position = positions.setdefault(key, {'position_id':row['position_id'], 'position_name':row['position_name'],
                    'job_level':row['chuc_vu'], 'industry':LABELS[row['industry_id']], '_jobs':set(),
                    '_titles':defaultdict(set), '_locations':set(), '_dates':set()})
            position['_jobs'].add(row['job_id'])
            position['_titles'][row['title']].add(row['job_id'])
            position['_locations'].update(declared_locations(row['location']))
            if row['posted_date']:
                position['_dates'].add(str(row['posted_date']))
        items = []
        for position in positions.values():
            linked = defaultdict(set)
            for skill in skills:
                if skill['job_id'] in position['_jobs']:
                    linked[(skill['skill_id'],skill['skill_name'],skill['type_code'])].add(skill['job_id'])
            items.append({k:v for k,v in position.items() if not k.startswith('_')} | {
                'job_count':len(position['_jobs']), 'job_ids':sorted(position['_jobs']),
                'titles':[{'title':title,'job_count':len(ids)} for title,ids in sorted(position['_titles'].items())],
                'locations':sorted(position['_locations']), 'posted_dates':sorted(position['_dates']),
                'skills':[{'skill_id':sid,'name':name,'type':kind,'job_count':len(ids)}
                          for (sid,name,kind),ids in sorted(linked.items())]})
        items.sort(key=lambda r:(-r['job_count'], r['position_id'], r['job_level'] or ''))
        sample = next(iter(selected.values()))
        return {'company_id':company_id,'company_name':sample['company_name'],'job_count':len(selected),
                'filters':scope,'positions':items,
                'jobs':[{k:r[k] for k in ('job_id','title','chuc_vu','posted_date','batch_id','period_code','job_url')}
                        for r in sorted(selected.values(),key=lambda r:r['job_id'])]}
