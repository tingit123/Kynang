import unittest
from contextlib import contextmanager
from sqlalchemy import create_engine, text

from src.modules.crawler.data_source import CrawlerDataSource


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

    def test_historical_analytics_merges_python_data_analysis_and_reactjs_aliases(self):
        engine = create_engine("sqlite:///:memory:")
        with engine.begin() as conn:
            conn.execute(text("CREATE TABLE historical_period_analytics (reporting_year INT, reporting_quarter TEXT, location_id TEXT, total_jobs INT, total_cvs INT, avg_gap_pct REAL, active_skills_count INT, salary_range TEXT, subtitle TEXT, provenance TEXT)"))
            conn.execute(text("CREATE TABLE historical_industry_analytics (reporting_year INT, reporting_quarter TEXT, location_id TEXT, industry_code TEXT, industry_name_vi TEXT, jobs_count INT, share_pct REAL, is_in_scope INT)"))
            conn.execute(text("CREATE TABLE historical_jobs_2025 (job_id INT PRIMARY KEY, industry_code TEXT, reporting_quarter TEXT, location_id TEXT)"))
            conn.execute(text("CREATE TABLE historical_job_skills_2025 (job_id INT, skill_name TEXT)"))
            conn.execute(text("CREATE TABLE historical_workers_2025 (worker_id INT PRIMARY KEY, industry_code TEXT, reporting_quarter TEXT, location_id TEXT)"))
            conn.execute(text("CREATE TABLE historical_worker_skills_2025 (worker_id INT, skill_name TEXT)"))
            conn.execute(text("CREATE TABLE historical_skill_analytics (reporting_year INT, reporting_quarter TEXT, location_id TEXT, industry_code TEXT, skill_name TEXT, skill_type TEXT, demand_pct REAL, supply_pct REAL, gap_pct REAL, rank_num INT, is_soft_skill INT)"))
            conn.execute(text("CREATE TABLE reporting_datasets (dataset_id TEXT PRIMARY KEY, status TEXT, status_label TEXT, provenance TEXT, observation_date_range TEXT, data_update_date TEXT, notes TEXT)"))

            conn.execute(text("INSERT INTO historical_period_analytics VALUES (2025, 'ALL', 'all', 10, 5, 15.0, 20, '14-32tr', 'sub', 'prov')"))
            conn.execute(text("INSERT INTO historical_industry_analytics VALUES (2025, 'ALL', 'all', 'IT', 'IT & Công nghệ', 10, 100.0, 1)"))

            for jid in range(1, 11):
                conn.execute(text("INSERT INTO historical_jobs_2025 VALUES (:j, 'IT', 'Q1', 'CT')"), {"j": jid})
            for wid in range(1, 6):
                conn.execute(text("INSERT INTO historical_workers_2025 VALUES (:w, 'IT', 'Q1', 'CT')"), {"w": wid})

            # Overlapping aliases for Data Analysis (j1,j2,j3 union j2,j4 -> 4 jobs; w1 union w1,w2 -> 2 CVs)
            # Overlapping aliases for ReactJS (j1,j5 union j5,j6 union j7 -> 4 jobs; w3 -> 1 CV)
            # Overlapping aliases for Python (j8,j9 -> 2 jobs; w4 -> 1 CV)
            job_skills = [
                (1, "Data Analysis (Phân tích dữ liệu)"),
                (2, "Data Analysis (Phân tích dữ liệu)"),
                (3, "Data Analysis (Phân tích dữ liệu)"),
                (2, "Data Analysis"),
                (4, "Data Analysis"),
                (1, "ReactJS & Mobile App"),
                (5, "ReactJS & Mobile App"),
                (5, "ReactJS / Frontend"),
                (6, "ReactJS / Frontend"),
                (7, "ReactJS Web Frontend thông thường"),
                (8, "Python (AI & Phân tích dữ liệu)"),
                (9, "Python (AI/Backend)"),
            ]
            for jid, sk in job_skills:
                conn.execute(text("INSERT INTO historical_job_skills_2025 VALUES (:j, :s)"), {"j": jid, "s": sk})

            worker_skills = [
                (1, "Data Analysis (Phân tích dữ liệu)"),
                (1, "Data Analysis"),
                (2, "Data Analysis"),
                (3, "ReactJS & Mobile App"),
                (3, "ReactJS / Frontend"),
                (4, "Python cơ bản"),
            ]
            for wid, sk in worker_skills:
                conn.execute(text("INSERT INTO historical_worker_skills_2025 VALUES (:w, :s)"), {"w": wid, "s": sk})

            raw_rows = [
                ("Python (AI & Phân tích dữ liệu)", 10.0, 0.0, 10.0, 1),
                ("Data Analysis (Phân tích dữ liệu)", 30.0, 20.0, 10.0, 2),
                ("ReactJS & Mobile App", 20.0, 20.0, 0.0, 3),
                ("Data Analysis", 20.0, 40.0, -20.0, 4),
                ("ReactJS / Frontend", 20.0, 20.0, 0.0, 5),
                ("ReactJS Web Frontend thông thường", 10.0, 0.0, 10.0, 6),
                ("Docker", 50.0, 20.0, 30.0, 7),
            ]
            for sname, dp, sp, gp, rnk in raw_rows:
                conn.execute(
                    text("INSERT INTO historical_skill_analytics VALUES (2025, 'ALL', 'all', 'IT', :s, 'HARD', :d, :p, :g, :r, 0)"),
                    {"s": sname, "d": dp, "p": sp, "g": gp, "r": rnk},
                )

        ds = CrawlerDataSource.__new__(CrawlerDataSource)
        ds.engine = engine

        @contextmanager
        def _fake_conn():
            with engine.connect() as c:
                yield c

        ds.connection = _fake_conn  # type: ignore[method-assign]
        out = ds.historical_analytics(location="all", period="2025_ALL", industry="IT", skill_type="HARD")

        names = [x["skill"] for x in out["all_skills"]]
        self.assertEqual(names.count("Python"), 1)
        self.assertEqual(names.count("Data Analysis (Phân tích dữ liệu)"), 1)
        self.assertEqual(names.count("Business Analysis (Phân tích nghiệp vụ)"), 1)
        self.assertEqual(names.count("React Native (Mobile App)"), 1)
        self.assertEqual(names.count("ReactJS (Frontend)"), 1)
        self.assertNotIn("Data Analysis", names)
        self.assertNotIn("ReactJS & Mobile App", names)
        self.assertNotIn("ReactJS / Frontend", names)
        self.assertNotIn("Python (AI & Phân tích dữ liệu)", names)

        da = next(x for x in out["all_skills"] if x["skill"] == "Data Analysis (Phân tích dữ liệu)")
        self.assertEqual(da["demand"], 30.0)
        self.assertEqual(da["supply"], 20.0)
        self.assertEqual(da["gap"], 10.0)

        ba = next(x for x in out["all_skills"] if x["skill"] == "Business Analysis (Phân tích nghiệp vụ)")
        self.assertEqual(ba["demand"], 20.0)
        self.assertEqual(ba["supply"], 40.0)
        self.assertEqual(ba["gap"], -20.0)

        rn = next(x for x in out["all_skills"] if x["skill"] == "React Native (Mobile App)")
        self.assertEqual(rn["demand"], 20.0)
        rf = next(x for x in out["all_skills"] if x["skill"] == "ReactJS (Frontend)")
        self.assertEqual(rf["demand"], 20.0)

        detail_names = [x["skill"] for x in out["industries_detail"]["IT"]["skills"]]
        self.assertIn("Data Analysis (Phân tích dữ liệu)", detail_names)
        self.assertIn("Business Analysis (Phân tích nghiệp vụ)", detail_names)
        self.assertIn("React Native (Mobile App)", detail_names)
        self.assertIn("ReactJS (Frontend)", detail_names)
        self.assertNotIn("Data Analysis", detail_names)


if __name__ == "__main__":
    unittest.main()
