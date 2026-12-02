"""Dropdown CV denominator must match Analytics; no database writes."""
from pathlib import Path
import sys
import unittest
import os

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend/core-api-backend'))
from src.services.observed_analytics import worker_location_counts, normalize_location, _worker_period_predicate


def worker(wid, province, processed=1, category='Information Technology', target=1):
    return {'worker_id':wid, 'province_name':province, 'llm_processed':processed,
            'category':category, 'target_industry':target}


class CVDropdownCountsTests(unittest.TestCase):
    def test_distinct_workers_and_city_prefix(self):
        data = worker_location_counts([worker(1,'TP. Hồ Chí Minh'),worker(1,'TP. Hồ Chí Minh'),
                                      worker(2,'Hồ Chí Minh'),worker(3,'Hà Nội')])
        self.assertEqual(data['total'],3)
        self.assertEqual(data['counts']['hồ chí minh'],2)
        self.assertEqual(sum(data['counts'].values()),3)

    def test_same_eligibility_as_analytics(self):
        data = worker_location_counts([worker(1,'Hà Nội'),worker(2,'Hà Nội',processed=0),
            worker(3,'Hà Nội',target=3),worker(4,'Hà Nội',category='unknown',target=None)])
        self.assertEqual(data['total'],1)
        self.assertEqual(data['counts']['hà nội'],1)

    def test_unknown_and_cv_only_location(self):
        data = worker_location_counts([worker(1,None),worker(2,'Huế')])
        self.assertEqual(data['counts'][''],1)
        self.assertEqual(data['counts']['huế'],1)
        self.assertEqual(data['names']['huế'],'Huế')
        self.assertEqual(worker_location_counts([])['total'],0)

    def test_location_codes_are_names_not_numeric_province_ids(self):
        for code,name in [('HN','Hà Nội'),('HCM','TP. Hồ Chí Minh'),('HP','Hải Phòng'),('DN_CITY','Đà Nẵng'),('CT','Cần Thơ')]:
            self.assertEqual(normalize_location(code),normalize_location(name))

    def test_reuse_existing_period_scope_without_reallocation(self):
        q2,_=_worker_period_predicate('2026_Q2');q3,_=_worker_period_predicate('2026_Q3')
        year,_=_worker_period_predicate('2026_ALL')
        self.assertIn('BATCH_2026_Q2_VERIFIED',q2)
        self.assertIn('BATCH_2026_Q3_RAW',q3)
        self.assertIn('quality_gate_passed=1',year)
        self.assertNotIn('2025',year)


@unittest.skipUnless(os.getenv('RUN_CRAWLER_READONLY_TESTS')=='1','Requires MySQL SELECT-only access')
class LiveCVDropdownTests(unittest.TestCase):
    def test_every_location_matches_distinct_sql_and_year_is_quarter_union(self):
        from sqlalchemy import text
        from src.services.crawler_data_source import CrawlerDataSource
        source=CrawlerDataSource()
        locations={}
        for period in ['2026_Q2','2026_Q3','2026_ALL']:
            options=source.dashboard_locations(period)
            predicate,params=_worker_period_predicate(period)
            sql=("SELECT p.province_name,COUNT(DISTINCT w.worker_id) n FROM workers w "
                 "LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id,w.worker_id) "
                 "LEFT JOIN provinces p ON p.province_id=w.province_id "
                 "LEFT JOIN positions pos ON pos.position_id=w.target_position_id "
                 "WHERE w.is_active=1 AND c.llm_processed=1 AND " + predicate +
                 " AND CASE c.category WHEN 'Information Technology' THEN 1 WHEN 'Tourism & Services' THEN 2 "
                 "WHEN 'Logistics' THEN 3 WHEN 'Economics' THEN 4 END IS NOT NULL "
                 "AND (pos.industry_id IS NULL OR pos.industry_id=CASE c.category "
                 "WHEN 'Information Technology' THEN 1 WHEN 'Tourism & Services' THEN 2 "
                 "WHEN 'Logistics' THEN 3 WHEN 'Economics' THEN 4 END) GROUP BY p.province_name")
            with source.connection() as conn:
                rows=conn.execute(text(sql),params).mappings().all()
            expected={normalize_location(r['province_name']):int(r['n']) for r in rows}
            for option in options:
                if option['id']=='all': self.assertEqual(option['cv_count'],sum(expected.values()))
                else: self.assertEqual(option['cv_count'],expected.get('' if option['id']=='unknown' else normalize_location(option['id']),0))
            locations[period]={r['id']:r['cv_count'] for r in options}
        for location,count in locations['2026_ALL'].items():
            self.assertEqual(count,locations['2026_Q2'].get(location,0)+locations['2026_Q3'].get(location,0))


if __name__=='__main__': unittest.main()
