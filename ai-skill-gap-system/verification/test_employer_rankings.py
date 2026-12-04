"""Count/scope invariants for employer ranking. Test fixtures never reach MySQL."""
import sys
from pathlib import Path
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend/core-api-backend'))
from src.services.employer_rankings import rank_rows, validated_scope, eligible_company


def row(jid, cid, name, industry=1):
    return dict(job_id=jid,company_id=cid,company_name=name,raw_company_name=name,
                industry_id=industry,location='Hà Nội, Hồ Chí Minh')


class EmployerRankingsTests(unittest.TestCase):
    def test_distinct_jobs_ties_and_share(self):
        result=rank_rows([row(1,2,'A'),row(1,2,'A'),row(2,2,'A'),row(3,1,'B'),row(4,1,'B')])
        self.assertEqual(result['total_scope_jobs'],4)
        self.assertEqual([(r['company_id'],r['job_count'],r['share_pct']) for r in result['items']],[(1,2,50),(2,2,50)])

    def test_platform_and_missing_identity_not_ranked_but_stay_in_denominator(self):
        result=rank_rows([row(1,1,'Real company'),row(2,2,'TopCV Search'),row(3,None,None)])
        self.assertEqual(result['total_scope_jobs'],3)
        self.assertEqual(result['excluded_jobs_missing_identity'],2)
        self.assertEqual(len(result['items']),1)
        self.assertEqual(result['items'][0]['share_pct'],33.33)
        self.assertTrue(eligible_company(row(4,4,'Công ty TopCV Việt Nam')))

    def test_equal_normalized_names_do_not_merge_ids(self):
        result=rank_rows([row(1,5,'Example Company'),row(2,6,'  example   company  ')])
        self.assertEqual(result['total_companies'],2)
        self.assertEqual(result['possible_duplicate_company_ids'],[[5,6]])

    def test_conflicting_job_company_is_not_double_counted(self):
        result=rank_rows([row(1,1,'A'),row(1,2,'B')])
        self.assertEqual(result['items'],[])
        self.assertEqual(result['excluded_jobs_missing_identity'],1)

    def test_raw_name_conflict_and_invalid_scope(self):
        sample=row(1,1,'A'); sample['raw_company_name']='B'
        self.assertFalse(eligible_company(sample))
        self.assertEqual(validated_scope('2025_Q1','accounting'),('2025_Q1','economics'))
        for period,industry in [('2026_Q5','all'),("2026_ALL' OR 1=1",'IT'),('2026_ALL','invalid')]:
            with self.assertRaises(ValueError): validated_scope(period,industry)

    def test_top_ten_limit_and_four_industry_details(self):
        result=rank_rows([row(i,i,str(i),i%4+1) for i in range(1,13)])
        self.assertEqual(len(result['items']),10)
        self.assertEqual(result['total_companies'],12)
        self.assertEqual(result['items'][0]['company_id'],1)


if __name__=='__main__': unittest.main()
