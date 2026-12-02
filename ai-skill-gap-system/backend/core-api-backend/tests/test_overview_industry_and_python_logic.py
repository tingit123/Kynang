import unittest


def compute_yearly_from_quarterly_counts(quarters):
    """Aggregate distinct JP/CV counts across quarters without averaging percentages."""
    total_jd = sum(q["total_jd"] for q in quarters)
    total_cv = sum(q["total_cv"] for q in quarters)
    skill_jd = sum(q["skill_jd"] for q in quarters)
    skill_cv = sum(q["skill_cv"] for q in quarters)
    demand = round((skill_jd * 100.0) / total_jd, 2) if total_jd > 0 else None
    supply = round((skill_cv * 100.0) / total_cv, 2) if total_cv > 0 else None
    gap = round(demand - supply, 2) if (demand is not None and supply is not None) else None
    return {"demand": demand, "supply": supply, "gap": gap}


def compute_distinct_alias_union(job_alias_map, total_it_jobs, worker_alias_map, total_it_workers):
    """Merge Python aliases using DISTINCT job_id / worker_id sets (no double counting)."""
    union_jobs = set()
    for s in job_alias_map.values():
        union_jobs |= set(s)
    union_workers = set()
    for s in worker_alias_map.values():
        union_workers |= set(s)
    demand = round((len(union_jobs) * 100.0) / total_it_jobs, 2) if total_it_jobs > 0 else None
    supply = round((len(union_workers) * 100.0) / total_it_workers, 2) if total_it_workers > 0 else None
    gap = round(demand - supply, 2) if (demand is not None and supply is not None) else None
    return {"jd_count": len(union_jobs), "cv_count": len(union_workers), "demand": demand, "supply": supply, "gap": gap}


class TestOverviewIndustryAndPythonLogic(unittest.TestCase):
    def test_quarterly_to_yearly_python_example(self):
        # User-specified unit test example:
        # Q1: 5/10, 3/10 | Q2: 6/10, 3/10 | Q3: 7/10, 3/10 | Q4: 4/10, 3/10
        # Year: 22/40 = 55%, 12/40 = 30%, Gap = 25 pp
        quarters = [
            {"skill_jd": 5, "total_jd": 10, "skill_cv": 3, "total_cv": 10},
            {"skill_jd": 6, "total_jd": 10, "skill_cv": 3, "total_cv": 10},
            {"skill_jd": 7, "total_jd": 10, "skill_cv": 3, "total_cv": 10},
            {"skill_jd": 4, "total_jd": 10, "skill_cv": 3, "total_cv": 10},
        ]
        res = compute_yearly_from_quarterly_counts(quarters)
        self.assertEqual(res["demand"], 55.0)
        self.assertEqual(res["supply"], 30.0)
        self.assertEqual(res["gap"], 25.0)

    def test_distinct_python_alias_union_no_double_counting(self):
        # Overlapping JDs (j2, j3) and CVs (w2) across 3 Python aliases must count once
        job_aliases = {
            "Python (AI & Phân tích dữ liệu)": {"j1", "j2", "j3"},
            "Python (AI/Backend)": {"j2", "j3", "j4"},
            "Python cơ bản": {"j3", "j5"},
        }
        worker_aliases = {
            "Python (AI & Phân tích dữ liệu)": {"w1", "w2"},
            "Python (AI/Backend)": {"w2", "w3"},
            "Python cơ bản": set(),
        }
        res = compute_distinct_alias_union(job_aliases, 10, worker_aliases, 5)
        self.assertEqual(res["jd_count"], 5)
        self.assertEqual(res["cv_count"], 3)
        self.assertEqual(res["demand"], 50.0)
        self.assertEqual(res["supply"], 60.0)
        self.assertEqual(res["gap"], -10.0)

    def test_missing_supply_returns_none_not_zero(self):
        res = compute_yearly_from_quarterly_counts([
            {"skill_jd": 5, "total_jd": 10, "skill_cv": 0, "total_cv": 0},
        ])
        self.assertEqual(res["demand"], 50.0)
        self.assertIsNone(res["supply"])
        self.assertIsNone(res["gap"])


if __name__ == "__main__":
    unittest.main()
