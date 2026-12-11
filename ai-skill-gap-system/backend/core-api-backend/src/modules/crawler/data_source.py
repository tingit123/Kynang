"""Read-only access to the crawler's MySQL 3NF database.

This module is deliberately separate from ``src.database``.  The application
database remains ``skillgap_db``; this data source is used only for analytics
and never exposes INSERT/UPDATE/DELETE helpers.
"""
from __future__ import annotations

import os
from contextlib import contextmanager
from typing import Any, Dict, Iterator, List

from sqlalchemy import bindparam, create_engine, text
from sqlalchemy.engine import Connection, URL
from src.services.reporting_scope import job_period_predicate, worker_batch


CRAWLER_DB_HOST = os.getenv("CRAWLER_DB_HOST", "127.0.0.1")
CRAWLER_DB_PORT = int(os.getenv("CRAWLER_DB_PORT", "3306"))
CRAWLER_DB_NAME = os.getenv("CRAWLER_DB_NAME", "skill_intelligence")
CRAWLER_DB_USER = os.getenv("CRAWLER_DB_USER", "")
CRAWLER_DB_PASSWORD = os.getenv("CRAWLER_DB_PASSWORD", "")

_CACHED_ENGINES: Dict[tuple, Any] = {}


def _build_url() -> URL:
    user = os.getenv("CRAWLER_DB_USER", CRAWLER_DB_USER)
    password = os.getenv("CRAWLER_DB_PASSWORD", CRAWLER_DB_PASSWORD)
    host = os.getenv("CRAWLER_DB_HOST", CRAWLER_DB_HOST)
    port = int(os.getenv("CRAWLER_DB_PORT", str(CRAWLER_DB_PORT)))
    db_name = os.getenv("CRAWLER_DB_NAME", CRAWLER_DB_NAME)
    if not user:
        raise RuntimeError("Thiếu CRAWLER_DB_USER; không dùng tài khoản mặc định cho crawler DB")
    # If running on Windows host (not inside container) and host is host.docker.internal, fallback to 127.0.0.1
    if host == "host.docker.internal" and not os.path.exists("/.dockerenv"):
        host = "127.0.0.1"
    return URL.create(
        drivername="mysql+pymysql",
        username=user,
        password=password,
        host=host,
        port=port,
        database=db_name,
        query={"charset": "utf8mb4"},
    )


class CrawlerDataSource:
    """Small SELECT-only repository for ``skill_intelligence``."""

    def __init__(self):
        url = _build_url()
        cache_key = (url.host, url.port, url.database, url.username)
        engine = _CACHED_ENGINES.get(cache_key)
        if engine is None:
            engine = create_engine(
                url,
                pool_pre_ping=True,
                pool_recycle=300,
                connect_args={"connect_timeout": 5, "read_timeout": 20},
            )
            _CACHED_ENGINES[cache_key] = engine
        self.engine = engine

    @contextmanager
    def connection(self) -> Iterator[Connection]:
        with self.engine.connect() as conn:
            yield conn

    def health(self) -> Dict[str, Any]:
        with self.connection() as conn:
            return dict(conn.execute(text(
                "SELECT DATABASE() AS database_name, @@hostname AS hostname, "
                "@@port AS port, VERSION() AS mysql_version"
            )).mappings().one())

    def table_counts(self, tables: List[str]) -> Dict[str, int]:
        # Table names are selected by application code, never user input.
        with self.connection() as conn:
            result: Dict[str, int] = {}
            for table in tables:
                result[table] = int(conn.execute(text(f"SELECT COUNT(*) FROM `{table}`")).scalar_one())
            return result

    def location_counts(self) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(text(
                "SELECT r.location, COUNT(DISTINCT j.job_id) AS total "
                "FROM jobs j "
                "JOIN jobs_raw r ON r.job_id = j.raw_job_id "
                "GROUP BY r.location ORDER BY total DESC, r.location"
            )).mappings().all()
            return [dict(row) for row in rows]

    def dashboard_locations(self, period: str | None = None) -> List[Dict[str, Any]]:
        """Build location options according to the selected reporting period.
        - For 2025: return strictly all, HN, HCM, CT with counts from historical_period_analytics.
        - For 2026/other: return crawler locations from clean 1,000 jobs.
        """
        period_key = (period or "2026_Q2").upper()
        if period_key.startswith("2025"):
            loc_names = {
                "all": "Toàn quốc (Tất cả địa bàn)",
                "HN": "Hà Nội",
                "HCM": "TP. Hồ Chí Minh",
                "CT": "Cần Thơ"
            }
            with self.connection() as conn:
                rows = conn.execute(text(
                    "SELECT location_id, total_jobs, total_cvs "
                    "FROM historical_period_analytics "
                    "WHERE dataset_id = :ds_id"
                ), {"ds_id": period_key}).mappings().all()

                if not rows:
                    rows = conn.execute(text(
                        "SELECT location_id, total_jobs, total_cvs "
                        "FROM historical_period_analytics "
                        "WHERE dataset_id = '2025_ALL'"
                    ), {}).mappings().all()

                row_map = {str(r["location_id"]): (int(r["total_jobs"]), int(r["total_cvs"])) for r in rows}
                
                res = []
                for code in ["all", "HN", "HCM", "CT"]:
                    tj, tcv = row_map.get(code, (0, 0))
                    res.append({
                        "id": code,
                        "name": loc_names.get(code, code),
                        "job_count": tj,
                        "cv_count": tcv,
                        "has_data": tj > 0
                    })
                return res

        with self.connection() as conn:
            # 1. Các kỳ chưa công bố dữ liệu -> Trả về Empty state chuẩn (không dùng dữ liệu kỳ khác)
            if period_key == "2026_Q1":
                return [{"id": "all", "name": "Toàn bộ địa bàn (Chưa có dữ liệu)", "job_count": 0, "cv_count": 0, "has_data": False}]


            # 2. Kiểm tra trạng thái publish thực sự hợp lệ của Q4 (chỉ hợp lệ khi Quality Gate PASS & Published)
            is_q4_published = False
            q4_cvs_count = 0
            if period_key in ("2026_Q4", "2026_ALL"):
                pub_val = conn.execute(text("SELECT is_published FROM reporting_datasets WHERE dataset_id = '2026_Q4'")).scalar_one_or_none()
                q4_batch = conn.execute(text("SELECT quality_gate_passed, published_to_dashboard, cleaned_workers_count FROM crawler_batches WHERE batch_code = 'BATCH_2026_Q4_INGEST'")).mappings().first()
                is_q4_published = bool(pub_val) and bool(q4_batch and q4_batch["quality_gate_passed"] == 1 and q4_batch["published_to_dashboard"] == 1)
                q4_cvs_count = int((q4_batch or {}).get("cleaned_workers_count") or 0)

            if period_key == "2026_Q4" and not is_q4_published:
                return [{"id": "all", "name": "Toàn bộ địa bàn (Chưa có dữ liệu)", "job_count": 0, "cv_count": 0, "has_data": False}]

            job_period_filter = "WHERE j.status='active' AND " + job_period_predicate(period_key)
            if period_key == "2026_Q2":
                job_period_filter = "WHERE " + job_period_predicate(period_key)
            elif period_key == "2026_Q4":
                job_period_filter = "WHERE j.status='active' AND " + job_period_predicate(period_key)
            elif period_key == "2026_ALL":
                job_period_filter = "WHERE j.status='active' AND " + job_period_predicate(period_key)

            raw_rows = conn.execute(text(
                f"SELECT r.location, COUNT(DISTINCT j.job_id) AS total "
                f"FROM jobs j "
                f"JOIN jobs_raw r ON r.job_id = j.raw_job_id "
                f"{job_period_filter} "
                f"GROUP BY r.location ORDER BY total DESC"
            )).mappings().all()

            single_names = set()
            for r in raw_rows:
                loc = str(r["location"] or "")
                parts = loc.replace(" và ", ",").split(",")
                for p in parts:
                    clean_p = p.strip()
                    if clean_p and "nơi khác" not in clean_p:
                        single_names.add(clean_p)

            total_jobs = int(conn.execute(text(f"SELECT COUNT(DISTINCT j.job_id) FROM jobs j {job_period_filter}")).scalar_one())
            from src.services.observed_analytics import read_period_workers, worker_location_counts, normalize_location
            cv_locations = worker_location_counts(read_period_workers(conn, period_key))
            total_cvs = cv_locations['total']
            # Keep all existing JP counts/IDs, and include a CV-only province if necessary.
            existing_names = {normalize_location(name) for name in single_names}
            for key, name in cv_locations['names'].items():
                if key not in existing_names:
                    single_names.add(name)
                    existing_names.add(key)

            loc_list = []
            for name in single_names:
                sub_filter = f"AND {job_period_filter.removeprefix('WHERE ')}" if job_period_filter else ""
                cnt = int(conn.execute(text(
                    f"SELECT COUNT(DISTINCT j.job_id) FROM jobs j "
                    f"JOIN jobs_raw r ON r.job_id = j.raw_job_id "
                    f"WHERE r.location LIKE :loc_pattern {sub_filter}"
                ), {"loc_pattern": f"%{name}%"}).scalar_one())
                cv_count = cv_locations['counts'].get(normalize_location(name), 0)
                if cnt > 0 or cv_count > 0:
                    loc_list.append({"id": name, "name": name, "job_count": cnt,
                                     "cv_count": cv_count, "has_data": True,
                                     "cv_location_type": "PROPOSED_ESTIMATE"})

            loc_list.sort(key=lambda x: (-x["job_count"], x["name"]))
            locations = [{"id": "all", "name": "Tất cả",
                          "job_count": total_jobs, "cv_count": total_cvs, "has_data": bool(total_jobs or total_cvs),
                          "cv_location_type": "PROPOSED_ESTIMATE"}]
            locations.extend(loc_list)
            locations.append({"id": "unknown", "name": "Chưa xác định", "job_count": 0,
                              "cv_count": cv_locations['counts'].get('', 0),
                              "has_data": bool(cv_locations['counts'].get('', 0)),
                              "cv_location_type": "PROPOSED_ESTIMATE"})
            return locations

    def skill_type_counts(self) -> Dict[str, int]:
        with self.connection() as conn:
            rows = conn.execute(text(
                "SELECT st.type_code, COUNT(s.skill_id) AS total "
                "FROM skill_types st LEFT JOIN skills s ON s.skill_type_id = st.skill_type_id "
                "GROUP BY st.type_code ORDER BY st.type_code"
            )).mappings().all()
            return {str(row["type_code"]): int(row["total"]) for row in rows}

    def job_skill_type_links(self) -> Dict[str, int]:
        with self.connection() as conn:
            rows = conn.execute(text(
                "SELECT st.type_code, COUNT(*) AS total FROM job_skills js "
                "JOIN skills s ON s.skill_id = js.skill_id "
                "JOIN skill_types st ON st.skill_type_id = s.skill_type_id "
                "GROUP BY st.type_code ORDER BY st.type_code"
            )).mappings().all()
            return {str(row["type_code"]): int(row["total"]) for row in rows}

    def explicit_and_enrichment_links(self) -> List[Dict[str, Any]]:
        with self.connection() as conn:
            rows = conn.execute(text(
                "SELECT extraction_source, source, COUNT(*) AS total "
                "FROM job_skills GROUP BY extraction_source, source "
                "ORDER BY extraction_source, source"
            )).mappings().all()
            return [dict(row) for row in rows]

    def analytics(self, location: str = "all", industry: str | None = None, industry_id: int | None = None,
                  skill_type: str = "ALL", period: str | None = None) -> Dict[str, Any]:
        """Return the dashboard payload from crawler 3NF without legacy fallback."""
        # ── Dispatch by Unified Reporting Period ──────────────────────────
        period_key = (period or "2026_Q2").upper()
        if period_key.startswith("2025") or period_key in ("2025_ALL", "2025_Q1", "2025_Q2", "2025_Q3", "2025_Q4"):
            return self.historical_analytics(location=location, period=period_key, industry=industry, industry_id=industry_id, skill_type=skill_type)
        if period_key == "2026_Q1":
            return self.empty_q1_analytics(location=location)

        q4_cvs_count = 0
        if period_key == "2026_Q4":
            with self.connection() as conn:
                is_pub = conn.execute(text("SELECT is_published FROM reporting_datasets WHERE dataset_id = '2026_Q4'")).scalar_one_or_none()
                q4_batch = conn.execute(text("SELECT quality_gate_passed, published_to_dashboard, cleaned_workers_count FROM crawler_batches WHERE batch_code = 'BATCH_2026_Q4_INGEST'")).mappings().first()
                q4_valid = bool(is_pub) and bool(q4_batch and q4_batch["quality_gate_passed"] == 1 and q4_batch["published_to_dashboard"] == 1)
                q4_cvs_count = int((q4_batch or {}).get("cleaned_workers_count") or 0)
            if not q4_valid:
                return self.pending_q4_analytics(location=location)

        from src.services.observed_analytics import compute_observed_analytics
        if industry_id is not None:
            industry = {1: 'IT', 2: 'tourism', 3: 'logistics', 4: 'economics'}.get(industry_id)
            if industry is None:
                raise ValueError('Ngành nghề không thuộc 4 ngành nghiên cứu')
        return compute_observed_analytics(self, period_key, location, industry, skill_type)



    def reporting_datasets(self) -> List[Dict[str, Any]]:
        """Return list of reporting datasets with quality status and provenance."""
        with self.connection() as conn:
            rows = conn.execute(text(
                "SELECT dataset_id, dataset_name, reporting_year, reporting_quarter, "
                "source_type, status, status_label, provenance, raw_jobs_count, cleaned_jobs_count, "
                "validated_cvs_count, observation_date_range, data_update_date, is_published, notes "
                "FROM reporting_datasets ORDER BY reporting_year DESC, reporting_quarter ASC"
            )).mappings().all()
            result = [dict(row) for row in rows]
            q4_batch = conn.execute(text("SELECT quality_gate_passed, published_to_dashboard, cleaned_workers_count FROM crawler_batches WHERE batch_code='BATCH_2026_Q4_INGEST'")).mappings().first()
            q4_valid = bool(q4_batch and q4_batch["quality_gate_passed"] == 1 and q4_batch["published_to_dashboard"] == 1)
            q2_j = int(conn.execute(text("SELECT COUNT(DISTINCT j.job_id) FROM jobs j WHERE j.status='active' AND " + job_period_predicate('2026_Q2'))).scalar_one())
            q2_c = int(conn.execute(text("SELECT COUNT(DISTINCT w.worker_id) FROM workers w LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id, w.worker_id) WHERE w.is_active=1 AND (c.batch_id='BATCH_2026_Q2_VERIFIED' OR (c.batch_id IS NULL AND w.worker_id <= 500))")).scalar_one())
            q3_j = int(conn.execute(text("SELECT COUNT(DISTINCT j.job_id) FROM jobs j WHERE j.status='active' AND " + job_period_predicate('2026_Q3'))).scalar_one())
            q3_c = int(conn.execute(text("SELECT COUNT(DISTINCT w.worker_id) FROM workers w LEFT JOIN cvs_raw c ON c.cv_id=COALESCE(w.cv_raw_id, w.worker_id) WHERE w.is_active=1 AND (c.batch_id='BATCH_2026_Q3_RAW' OR (c.batch_id IS NULL AND w.worker_id BETWEEN 501 AND 1500))")).scalar_one())
            q4_j = int(conn.execute(text("SELECT COUNT(DISTINCT j.job_id) FROM jobs j WHERE j.status='active' AND " + job_period_predicate('2026_Q4'))).scalar_one()) if q4_valid else 0
            q4_c = int((q4_batch or {}).get("cleaned_workers_count") or 0) if q4_valid else 0

            for item in result:
                if item['dataset_id'] == '2026_Q2':
                    item['cleaned_jobs_count'] = q2_j
                    item['validated_cvs_count'] = q2_c
                elif item['dataset_id'] == '2026_Q3':
                    item['raw_jobs_count'] = int(conn.execute(text("SELECT COUNT(*) FROM jobs_raw WHERE batch_id='BATCH_2026_Q3_RAW'")).scalar_one())
                    item['cleaned_jobs_count'] = q3_j
                    item['validated_cvs_count'] = q3_c
                    if q3_j:
                        item['status'] = 'CLEANED_PREVIEW'
                        item['status_label'] = 'Đã làm sạch · Chưa kiểm định'
                        item['source_type'] = 'CRAWLER_CLEANED_UNVALIDATED'
                        item['provenance'] = 'Số CLEANED tính trực tiếp từ jobs và jobs_raw; chưa chứng nhận Validation.'
                elif item['dataset_id'] == '2026_Q4':
                    if not (q4_valid and bool(item.get('is_published'))):
                        item['status'] = 'NO_DATA'
                        item['status_label'] = 'Chưa có dữ liệu'
                        item['is_published'] = 0
                        item['cleaned_jobs_count'] = 0
                        item['validated_cvs_count'] = 0
                    else:
                        item['cleaned_jobs_count'] = q4_j
                        item['validated_cvs_count'] = q4_c
                elif item['dataset_id'] == '2026_ALL':
                    item['cleaned_jobs_count'] = q2_j + q3_j + q4_j
                    item['validated_cvs_count'] = q2_c + q3_c + q4_c
            return result

    def empty_q1_analytics(self, location: str = "all") -> Dict[str, Any]:
        """Status payload for Q1/2026 (No data collected yet)."""
        return {
            "filters": {"location_id": location, "location_name": location, "period_label": "Quý 1/2026 (Chưa có dữ liệu)"},
            "status": "UNAVAILABLE",
            "status_label": "Chưa có dữ liệu",
            "is_published": False,
            "is_reconstructed": False,
            "provenance": "Chưa có dữ liệu. Kế hoạch thu thập từ các nguồn trực tuyến bắt đầu từ Q2/2026.",
            "data_update_date": "01/01/2026",
            "observation_date_range": "01/01/2026 - 31/03/2026",
            "message": "Chưa có dữ liệu. Kế hoạch thu thập từ các nguồn trực tuyến bắt đầu từ Q2/2026.",
            "reporting_period": {
                "period_id": "2026_Q1",
                "year": 2026,
                "quarter": "Q1",
                "status": "UNAVAILABLE",
                "status_label": "Chưa có dữ liệu",
                "source_type": "ONLINE_CRAWLER"
            },
            "data_availability": {
                "has_data": False,
                "has_job_data": False,
                "has_survey_data": False,
                "has_gap_data": False,
                "provinces_included": []
            },
            "kpi": {
                "total_jobs": 0,
                "raw_jobs": 0,
                "total_surveys": 0,
                "avg_gap_pct": None,
                "active_skills_count": 0,
                "avg_salary": "Chưa có dữ liệu",
                "subtitle": "Chưa có dữ liệu. Kế hoạch thu thập từ các nguồn trực tuyến bắt đầu từ Q2/2026."
            },
            "top_shortage_skills": [],
            "all_skills": [],
            "industry_distribution": [],
            "quarterly_trend": {"has_data": False, "labels": [], "datasets": []},
            "period_comparison": {"has_data": False, "industries": []},
            "soft_skills": [],
            "soft_skills_by_industry": {"all": []},
            "soft_skills_quarterly_trend": {"has_data": False, "quarters": [], "skills": []},
            "industries_detail": {
                "IT": {"key": "IT", "label": "IT & Công nghệ", "has_data": False, "skills": [], "top_10": []},
                "tourism": {"key": "tourism", "label": "Du lịch & Khách sạn", "has_data": False, "skills": [], "top_10": []},
                "logistics": {"key": "logistics", "label": "Logistics & Chuỗi cung ứng", "has_data": False, "skills": [], "top_10": []},
                "economics": {"key": "economics", "label": "Kế toán & Tài chính", "has_data": False, "skills": [], "top_10": []}
            }
        }

    def raw_q3_analytics(self, location: str = "all") -> Dict[str, Any]:
        """Status payload for Q3/2026 (2,000 raw JDs currently being cleaned)."""
        return {
            "filters": {"location_id": location, "location_name": location, "period_label": "Quý 3/2026 (Đang làm sạch)"},
            "status": "RAW",
            "is_published": False,
            "is_reconstructed": False,
            "provenance": "2.000 tin tuyển dụng thô mới thu thập từ TopCV, đang lưu giữ riêng tại jobs_raw (chưa qua LLM enrichment & kiểm định).",
            "message": "Đang chuẩn bị dữ liệu Q3/2026 (2.000 JD thô mới cào, chưa làm sạch & chưa xác minh).",
            "reporting_period": {
                "period_id": "2026_Q3",
                "year": 2026,
                "quarter": "Q3",
                "status": "RAW",
                "source_type": "CRAWLER_RAW"
            },
            "data_availability": {
                "has_data": False,
                "has_job_data": False,
                "has_survey_data": False,
                "has_gap_data": False,
                "provinces_included": []
            },
            "kpi": {
                "total_jobs": 0,
                "raw_jobs": 2000,
                "total_surveys": 0,
                "avg_gap_pct": None,
                "active_skills_count": 0,
                "avg_salary": "Chưa có dữ liệu",
                "subtitle": "Đang chuẩn bị dữ liệu Q3/2026 (2.000 JD thô mới cào, chưa làm sạch & chưa phê duyệt)"
            },
            "top_shortage_skills": [],
            "all_skills": [],
            "industry_distribution": [],
            "quarterly_trend": {"has_data": False, "labels": [], "datasets": []},
            "period_comparison": {"has_data": False, "industries": []},
            "soft_skills": [],
            "soft_skills_by_industry": {"all": []},
            "soft_skills_quarterly_trend": {"has_data": False, "quarters": [], "skills": []},
            "industries_detail": {
                "IT": [], "tourism": [], "logistics": [], "economics": []
            }
        }

    def pending_q4_analytics(self, location: str = "all") -> Dict[str, Any]:
        """Status payload for Q4/2026 (Pending, no processed data yet)."""
        return {
            "filters": {"location_id": location, "location_name": location, "period_label": "Quý 4/2026 (Chưa có dữ liệu)"},
            "status": "PENDING",
            "is_published": False,
            "is_reconstructed": False,
            "provenance": "Kỳ phân tích dự kiến, hiện chưa có bộ dữ liệu được phê duyệt.",
            "message": "Chưa có dữ liệu đã xử lý cho Quý 4/2026.",
            "reporting_period": {
                "period_id": "2026_Q4",
                "year": 2026,
                "quarter": "Q4",
                "status": "PENDING",
                "source_type": "PENDING"
            },
            "data_availability": {
                "has_data": False,
                "has_job_data": False,
                "has_survey_data": False,
                "has_gap_data": False,
                "provinces_included": []
            },
            "kpi": {
                "total_jobs": 0,
                "total_surveys": 0,
                "avg_gap_pct": None,
                "active_skills_count": 0,
                "avg_salary": "Chưa có dữ liệu",
                "subtitle": "Chưa có dữ liệu đã xử lý cho Quý 4/2026"
            },
            "top_shortage_skills": [],
            "all_skills": [],
            "industry_distribution": [],
            "quarterly_trend": {"has_data": False, "labels": [], "datasets": []},
            "period_comparison": {"has_data": False, "industries": []},
            "soft_skills": [],
            "soft_skills_by_industry": {"all": []},
            "soft_skills_quarterly_trend": {"has_data": False, "quarters": [], "skills": []},
            "industries_detail": {
                "IT": [], "tourism": [], "logistics": [], "economics": []
            }
        }

    def historical_analytics(self, location: str = "all", period: str = "2025_ALL",
                             industry: str | None = None, industry_id: int | None = None,
                             skill_type: str = "ALL") -> Dict[str, Any]:
        """Return analytics for 2025 historical reconstructed datasets from MySQL."""
        parts = period.split("_")
        year = int(parts[0]) if parts[0].isdigit() else 2025
        quarter = parts[1] if len(parts) > 1 else "ALL"

        loc_key = location if location in ("all", "HN", "HCM", "CT") else "all"
        is_national = (loc_key == "all")

        industry_map = {"IT": "IT", "tourism": "TOURISM", "Du lịch": "TOURISM",
                        "logistics": "LOGISTICS", "Logistics": "LOGISTICS",
                        "economics": "ACCOUNTING", "Kinh tế": "ACCOUNTING", "accounting": "ACCOUNTING"}
        ind_code_filter = industry_map.get(industry or "")

        with self.connection() as conn:
            # 1. KPI
            kpi_row = conn.execute(text(
                "SELECT total_jobs, total_cvs, avg_gap_pct, active_skills_count, salary_range, subtitle, provenance "
                "FROM historical_period_analytics "
                "WHERE reporting_year = :year AND reporting_quarter = :quarter AND location_id = :loc"
            ), {"year": year, "quarter": quarter, "loc": loc_key}).mappings().first()

            if not kpi_row:
                # fallback to 'all' if loc_key not found
                kpi_row = conn.execute(text(
                    "SELECT total_jobs, total_cvs, avg_gap_pct, active_skills_count, salary_range, subtitle, provenance "
                    "FROM historical_period_analytics "
                    "WHERE reporting_year = :year AND reporting_quarter = :quarter AND location_id = 'all'"
                ), {"year": year, "quarter": quarter}).mappings().first()

            total_jobs = int(kpi_row["total_jobs"]) if kpi_row else 0
            total_cvs = int(kpi_row["total_cvs"]) if kpi_row else 0
            avg_gap = float(kpi_row["avg_gap_pct"]) if kpi_row and kpi_row["avg_gap_pct"] is not None else 15.0
            salary = str(kpi_row["salary_range"]) if kpi_row else "14–32tr"
            subtitle = str(kpi_row["subtitle"]) if kpi_row else "Dữ liệu lịch sử tái dựng năm 2025"

            # 2. Industry Distribution (4 core industries only, Nông nghiệp excluded from in-scope list)
            ind_rows = conn.execute(text(
                "SELECT industry_code AS `key`, industry_name_vi AS label, jobs_count AS `count`, share_pct "
                "FROM historical_industry_analytics "
                "WHERE reporting_year = :year AND reporting_quarter = :quarter AND location_id = :loc AND is_in_scope = 1 "
                "ORDER BY jobs_count DESC"
            ), {"year": year, "quarter": quarter, "loc": loc_key}).mappings().all()

            ind_color_map = {
                "IT": "#3B82F6",
                "TOURISM": "#14B8A6",
                "LOGISTICS": "#F59E0B",
                "ACCOUNTING": "#8B5CF6",
                "tourism": "#14B8A6",
                "logistics": "#F59E0B",
                "economics": "#8B5CF6"
            }
            industry_distribution = [
                {
                    "key": str(r["key"]),
                    "label": str(r["label"]),
                    "count": int(r["count"]),
                    "share_pct": float(r["share_pct"]) if r["share_pct"] is not None else 0.0,
                    "color": ind_color_map.get(str(r["key"]), "#3B82F6")
                }
                for r in ind_rows
            ]
            ind_jobs_map = {str(r["key"]): int(r["count"]) for r in ind_rows}

            # Exact DISTINCT CV count per industry from historical_workers_2025 (no proportional estimate)
            ind_cv_rows = conn.execute(text(
                "SELECT industry_code, COUNT(DISTINCT worker_id) AS cnt "
                "FROM historical_workers_2025 "
                "WHERE (:quarter = 'ALL' OR reporting_quarter = :quarter) "
                "AND (:loc = 'all' OR location_id = :loc) "
                "GROUP BY industry_code"
            ), {"quarter": quarter, "loc": loc_key}).mappings().all()
            ind_cvs_map = {str(r["industry_code"]): int(r["cnt"]) for r in ind_cv_rows}

            it_alias_groups: Dict[str, tuple[str, ...]] = {
                "Python": (
                    "Python (AI & Phân tích dữ liệu)",
                    "Python (AI/Backend)",
                    "Python cơ bản",
                ),
            }
            it_alias_skip_set = {
                alias for aliases in it_alias_groups.values() for alias in aliases
            }
            it_display_renames: Dict[str, str] = {
                "Data Analysis": "Business Analysis (Phân tích nghiệp vụ)",
                "ReactJS & Mobile App": "React Native (Mobile App)",
                "ReactJS / Frontend": "ReactJS (Frontend)",
            }
            ind_name_map = {
                "IT": "IT & Công nghệ",
                "TOURISM": "Du lịch & Khách sạn",
                "LOGISTICS": "Logistics & XNK",
                "ACCOUNTING": "Kế toán & Tài chính",
                "ALL": "Liên ngành (4 ngành)",
            }

            def _build_merged_it_alias_entry(
                canonical_name: str, aliases: tuple[str, ...]
            ) -> Optional[Dict[str, Any]]:
                """Deduplicate IT 2025 skill aliases via DISTINCT job_id / worker_id."""
                it_j = int(ind_jobs_map.get("IT", 0))
                it_w = int(ind_cvs_map.get("IT", 0))
                if it_j <= 0 or not aliases:
                    return None
                alias_list = list(aliases)
                jd_stmt = text(
                    "SELECT COUNT(DISTINCT js.job_id) "
                    "FROM historical_job_skills_2025 js "
                    "JOIN historical_jobs_2025 j ON j.job_id = js.job_id "
                    "WHERE j.industry_code = 'IT' "
                    "AND (:quarter = 'ALL' OR j.reporting_quarter = :quarter) "
                    "AND (:loc = 'all' OR j.location_id = :loc) "
                    "AND js.skill_name IN :aliases"
                ).bindparams(bindparam("aliases", expanding=True))
                skill_jd = int(conn.execute(
                    jd_stmt, {"quarter": quarter, "loc": loc_key, "aliases": alias_list}
                ).scalar_one() or 0)
                if it_w > 0:
                    cv_stmt = text(
                        "SELECT COUNT(DISTINCT ws.worker_id) "
                        "FROM historical_worker_skills_2025 ws "
                        "JOIN historical_workers_2025 w ON w.worker_id = ws.worker_id "
                        "WHERE w.industry_code = 'IT' "
                        "AND (:quarter = 'ALL' OR w.reporting_quarter = :quarter) "
                        "AND (:loc = 'all' OR w.location_id = :loc) "
                        "AND ws.skill_name IN :aliases"
                    ).bindparams(bindparam("aliases", expanding=True))
                    skill_cv = int(conn.execute(
                        cv_stmt, {"quarter": quarter, "loc": loc_key, "aliases": alias_list}
                    ).scalar_one() or 0)
                else:
                    skill_cv = 0
                if skill_jd == 0 and skill_cv == 0:
                    return None
                dp = round((skill_jd * 100.0) / it_j, 2)
                sp = round((skill_cv * 100.0) / it_w, 2) if it_w > 0 else None
                gp = round(dp - sp, 2) if sp is not None else None
                return {
                    "skill_id": 0,
                    "skill": canonical_name,
                    "skill_name": canonical_name,
                    "type": "HARD",
                    "skill_type": "HARD",
                    "type_vi": "Chuyên môn",
                    "industry": ind_name_map["IT"],
                    "industry_code": "IT",
                    "demand": dp,
                    "supply": sp,
                    "gap": gp,
                    "demand_count": skill_jd,
                    "supply_count": skill_cv if it_w > 0 else None,
                    "demand_denom": it_j,
                    "supply_denom": it_w,
                }

            merged_it_entries = [
                entry
                for canonical_name, aliases in it_alias_groups.items()
                if (entry := _build_merged_it_alias_entry(canonical_name, aliases)) is not None
            ]

            # 3. Skills (Top shortage & all skills)
            tvi_map = {
                "HARD": "Chuyên môn",
                "TOOL": "Công cụ",
                "KNOWLEDGE": "Kiến thức",
                "LANGUAGE": "Ngoại ngữ",
                "CERTIFICATION": "Chứng chỉ",
                "SOFT": "Kỹ năng mềm"
            }

            skills_list = []
            if ind_code_filter:
                skill_where = [
                    "reporting_year = :year",
                    "reporting_quarter = :quarter",
                    "location_id = :loc",
                    "industry_code = :ind_code",
                ]
                s_params: Dict[str, Any] = {
                    "year": year, "quarter": quarter, "loc": loc_key, "ind_code": ind_code_filter
                }
                if skill_type and skill_type != "ALL":
                    skill_where.append("skill_type = :stype")
                    s_params["stype"] = skill_type
                skill_db_rows = conn.execute(text(f"""
                    SELECT industry_code, skill_name, skill_type, demand_pct, supply_pct, gap_pct, rank_num, is_soft_skill
                    FROM historical_skill_analytics
                    WHERE {' AND '.join(skill_where)}
                    ORDER BY rank_num ASC
                """), s_params).mappings().all()
                d_denom = int(ind_jobs_map.get(ind_code_filter, total_jobs))
                s_denom = int(ind_cvs_map.get(ind_code_filter, total_cvs))
                for r in skill_db_rows:
                    sname = str(r["skill_name"])
                    if ind_code_filter == "IT" and sname in it_alias_skip_set:
                        continue
                    if ind_code_filter == "IT":
                        sname = it_display_renames.get(sname, sname)
                    dp = float(r["demand_pct"]) if r["demand_pct"] is not None else None
                    sp = float(r["supply_pct"]) if r["supply_pct"] is not None else None
                    gp = float(r["gap_pct"]) if r["gap_pct"] is not None else (round(dp - sp, 2) if (dp is not None and sp is not None) else None)
                    st_code = str(r["skill_type"])
                    skills_list.append({
                        "skill_id": int(r["rank_num"]),
                        "skill": sname,
                        "skill_name": sname,
                        "type": st_code,
                        "skill_type": st_code,
                        "type_vi": tvi_map.get(st_code, st_code),
                        "industry": ind_name_map.get(ind_code_filter, ind_code_filter),
                        "industry_code": ind_code_filter,
                        "demand": dp,
                        "supply": sp,
                        "gap": gp,
                        "demand_count": int(round(dp * d_denom / 100)) if dp and d_denom else 0,
                        "supply_count": int(round(sp * s_denom / 100)) if sp is not None and s_denom else None,
                        "supply_denom": s_denom,
                        "demand_denom": d_denom,
                    })
                if ind_code_filter == "IT" and merged_it_entries and (not skill_type or skill_type in ("ALL", "HARD")):
                    skills_list.extend(dict(entry) for entry in merged_it_entries)
            else:
                # Overview rule:
                # - Technical / domain skills (non-SOFT): evaluated per industry (IT, TOURISM, LOGISTICS, ACCOUNTING)
                # - SOFT skills: evaluated across all 4 industries combined (industry_code = 'ALL')
                if not skill_type or skill_type != "SOFT":
                    tech_where = [
                        "reporting_year = :year",
                        "reporting_quarter = :quarter",
                        "location_id = :loc",
                        "industry_code IN ('IT', 'TOURISM', 'LOGISTICS', 'ACCOUNTING')",
                        "skill_type != 'SOFT'",
                    ]
                    t_params: Dict[str, Any] = {"year": year, "quarter": quarter, "loc": loc_key}
                    if skill_type and skill_type != "ALL":
                        tech_where.append("skill_type = :stype")
                        t_params["stype"] = skill_type
                    tech_rows = conn.execute(text(f"""
                        SELECT industry_code, skill_name, skill_type, demand_pct, supply_pct, gap_pct, rank_num
                        FROM historical_skill_analytics
                        WHERE {' AND '.join(tech_where)}
                    """), t_params).mappings().all()
                    for r in tech_rows:
                        icode = str(r["industry_code"])
                        sname = str(r["skill_name"])
                        if icode == "IT" and sname in it_alias_skip_set:
                            continue
                        if icode == "IT":
                            sname = it_display_renames.get(sname, sname)
                        d_denom = int(ind_jobs_map.get(icode, 0))
                        s_denom = int(ind_cvs_map.get(icode, 0))
                        dp = float(r["demand_pct"]) if r["demand_pct"] is not None else None
                        sp = float(r["supply_pct"]) if r["supply_pct"] is not None else None
                        gp = float(r["gap_pct"]) if r["gap_pct"] is not None else (round(dp - sp, 2) if (dp is not None and sp is not None) else None)
                        st_code = str(r["skill_type"])
                        skills_list.append({
                            "skill_id": int(r["rank_num"]),
                            "skill": sname,
                            "skill_name": sname,
                            "type": st_code,
                            "skill_type": st_code,
                            "type_vi": tvi_map.get(st_code, st_code),
                            "industry": ind_name_map.get(icode, icode),
                            "industry_code": icode,
                            "demand": dp,
                            "supply": sp,
                            "gap": gp,
                            "demand_count": int(round(dp * d_denom / 100)) if dp and d_denom else 0,
                            "supply_count": int(round(sp * s_denom / 100)) if sp is not None and s_denom else None,
                            "supply_denom": s_denom,
                            "demand_denom": d_denom,
                        })
                    if merged_it_entries and (not skill_type or skill_type in ("ALL", "HARD")):
                        skills_list.extend(dict(entry) for entry in merged_it_entries)

                if not skill_type or skill_type in ("ALL", "SOFT"):
                    soft_rows = conn.execute(text("""
                        SELECT skill_name, skill_type, demand_pct, supply_pct, gap_pct, rank_num
                        FROM historical_skill_analytics
                        WHERE reporting_year = :year AND reporting_quarter = :quarter
                          AND location_id = :loc AND industry_code = 'ALL' AND skill_type = 'SOFT'
                    """), {"year": year, "quarter": quarter, "loc": loc_key}).mappings().all()
                    for r in soft_rows:
                        sname = str(r["skill_name"])
                        dp = float(r["demand_pct"]) if r["demand_pct"] is not None else None
                        sp = float(r["supply_pct"]) if r["supply_pct"] is not None else None
                        gp = float(r["gap_pct"]) if r["gap_pct"] is not None else (round(dp - sp, 2) if (dp is not None and sp is not None) else None)
                        skills_list.append({
                            "skill_id": int(r["rank_num"]),
                            "skill": sname,
                            "skill_name": sname,
                            "type": "SOFT",
                            "skill_type": "SOFT",
                            "type_vi": tvi_map["SOFT"],
                            "industry": ind_name_map["ALL"],
                            "industry_code": "ALL",
                            "demand": dp,
                            "supply": sp,
                            "gap": gp,
                            "demand_count": int(round(dp * total_jobs / 100)) if dp and total_jobs else 0,
                            "supply_count": int(round(sp * total_cvs / 100)) if sp is not None and total_cvs else None,
                            "supply_denom": total_cvs,
                            "demand_denom": total_jobs,
                        })

            skills_list.sort(
                key=lambda x: (
                    x["gap"] if x["gap"] is not None else -9999.0,
                    x["demand"] if x["demand"] is not None else -9999.0,
                ),
                reverse=True,
            )
            for idx, item in enumerate(skills_list, start=1):
                item["skill_id"] = idx

            top_shortage_skills = skills_list[:5]
            all_skills = skills_list[:100]
            if total_jobs > 0 and total_cvs > 0 and top_shortage_skills:
                valid_gaps = [s["gap"] for s in top_shortage_skills if s["gap"] is not None]
                if valid_gaps:
                    avg_gap = round(sum(valid_gaps) / len(valid_gaps), 1)

            # 4. Soft Skills (filter by industry_code so ALL and per-industry never duplicate)
            soft_db_rows = conn.execute(text(
                "SELECT industry_code, skill_name, skill_type, demand_pct, supply_pct, gap_pct, rank_num "
                "FROM historical_skill_analytics "
                "WHERE reporting_year = :year AND reporting_quarter = :quarter AND location_id = :loc AND is_soft_skill = 1 "
                "ORDER BY demand_pct DESC, rank_num ASC"
            ), {"year": year, "quarter": quarter, "loc": loc_key}).mappings().all()

            ind_code_to_key = {"IT": "IT", "TOURISM": "tourism", "LOGISTICS": "logistics", "ACCOUNTING": "economics"}
            ind_labels_map = {
                "IT": "IT & Công nghệ",
                "tourism": "Du lịch & Khách sạn",
                "logistics": "Logistics & Chuỗi cung ứng",
                "economics": "Kế toán & Tài chính"
            }

            overall_soft_skills = []
            soft_skills_by_industry: Dict[str, List[Dict[str, Any]]] = {
                "all": [],
                "IT": [],
                "tourism": [],
                "logistics": [],
                "economics": []
            }
            seen_soft_by_scope: Dict[str, set] = {"all": set(), "IT": set(), "tourism": set(), "logistics": set(), "economics": set()}

            for r in soft_db_rows:
                db_ind = str(r["industry_code"] or "ALL").upper()
                scope_key = "all" if db_ind == "ALL" else ind_code_to_key.get(db_ind)
                if not scope_key:
                    continue
                sname = str(r["skill_name"])
                if sname.lower() in seen_soft_by_scope[scope_key]:
                    continue
                seen_soft_by_scope[scope_key].add(sname.lower())

                dp = float(r["demand_pct"]) if r["demand_pct"] is not None else 0.0
                sp = float(r["supply_pct"]) if r["supply_pct"] is not None else None
                gp = float(r["gap_pct"]) if r["gap_pct"] is not None else (round(dp - sp, 1) if (dp is not None and sp is not None) else None)
                st_code = str(r["skill_type"])

                scope_jobs = total_jobs if scope_key == "all" else int(ind_jobs_map.get(db_ind, 0))
                scope_cvs = total_cvs if scope_key == "all" else int(ind_cvs_map.get(db_ind, 0))
                ind_label = "Liên ngành (Toàn thị trường)" if scope_key == "all" else ind_labels_map.get(scope_key, scope_key)
                short_label = "Liên ngành" if scope_key == "all" else ind_labels_map.get(scope_key, scope_key)

                item = {
                    "skill": sname,
                    "skill_name": sname,
                    "skill_type": st_code,
                    "type": st_code,
                    "type_vi": tvi_map.get(st_code, st_code),
                    "industry": ind_label,
                    "shortIndustry": short_label,
                    "demand": dp,
                    "supply": sp,
                    "gap": gp,
                    "demand_count": int(round(dp * scope_jobs / 100)) if dp and scope_jobs else 0,
                    "supply_count": int(round(sp * scope_cvs / 100)) if sp and scope_cvs else None,
                    "demand_denom": scope_jobs,
                    "supply_denom": scope_cvs,
                }
                if scope_key == "all":
                    overall_soft_skills.append(item)
                    soft_skills_by_industry["all"].append(item)
                else:
                    soft_skills_by_industry[scope_key].append(item)

            # 5. Industries Detail (Technical skills for 4 industries)
            ind_salary_map = {
                "IT": "18–45tr",
                "tourism": "12–25tr",
                "logistics": "14–30tr",
                "economics": "13–28tr"
            }
            industries_detail: Dict[str, Any] = {}

            for db_ind_code, key_name in ind_code_to_key.items():
                ind_skills_rows = conn.execute(text(
                    "SELECT skill_name, skill_type, demand_pct, supply_pct, gap_pct, rank_num "
                    "FROM historical_skill_analytics "
                    "WHERE reporting_year = :year AND reporting_quarter = :quarter AND location_id = :loc "
                    "AND industry_code = :ind AND skill_type IN ('HARD', 'TOOL', 'KNOWLEDGE', 'CERTIFICATION') "
                    "ORDER BY rank_num ASC"
                ), {"year": year, "quarter": quarter, "loc": loc_key, "ind": db_ind_code}).mappings().all()

                ind_jobs = int(ind_jobs_map.get(db_ind_code, 0))
                ind_cvs = int(ind_cvs_map.get(db_ind_code, 0))

                ind_skills_list = []
                for r in ind_skills_rows:
                    sname = str(r["skill_name"])
                    if db_ind_code == "IT" and sname in it_alias_skip_set:
                        continue
                    if db_ind_code == "IT":
                        sname = it_display_renames.get(sname, sname)
                    dp = float(r["demand_pct"]) if r["demand_pct"] is not None else 0.0
                    sp = float(r["supply_pct"]) if r["supply_pct"] is not None else None
                    gp = float(r["gap_pct"]) if r["gap_pct"] is not None else (round(dp - sp, 2) if (dp is not None and sp is not None) else None)
                    st_code = str(r["skill_type"])
                    ind_skills_list.append({
                        "skill_id": int(r["rank_num"]),
                        "skill": sname,
                        "skill_name": sname,
                        "skill_type": st_code,
                        "type": st_code,
                        "type_vi": tvi_map.get(st_code, st_code),
                        "demand": dp,
                        "supply": sp,
                        "gap": gp,
                        "demand_count": int(round(dp * ind_jobs / 100)) if dp and ind_jobs else 0,
                        "supply_count": int(round(sp * ind_cvs / 100)) if sp is not None and ind_cvs else None,
                        "demand_denom": ind_jobs,
                        "supply_denom": ind_cvs,
                    })
                if db_ind_code == "IT" and merged_it_entries:
                    ind_skills_list.extend(dict(entry) for entry in merged_it_entries)
                    ind_skills_list.sort(
                        key=lambda x: (
                            x["gap"] if x["gap"] is not None else -9999.0,
                            x["demand"] if x["demand"] is not None else -9999.0,
                        ),
                        reverse=True,
                    )
                    for idx, item in enumerate(ind_skills_list, start=1):
                        item["skill_id"] = idx

                industries_detail[key_name] = {
                    "key": key_name,
                    "label": ind_labels_map.get(key_name, key_name),
                    "has_data": ind_jobs > 0,
                    "has_job_data": ind_jobs > 0,
                    "has_survey_data": ind_cvs > 0,
                    "has_gap_data": (ind_jobs > 0 and ind_cvs > 0),
                    "jobs": ind_jobs,
                    "surveys": ind_cvs,
                    "avg_salary": ind_salary_map.get(key_name, "15–35tr"),
                    "top_missing": ind_skills_list[0]["skill"] if ind_skills_list else "Chưa có dữ liệu",
                    "skills": ind_skills_list,
                    "top_10": ind_skills_list[:10],
                }

            # 6. Quarterly Trend across 4 quarters of 2025
            trend_rows = conn.execute(text(
                "SELECT reporting_quarter, industry_code, jobs_count "
                "FROM historical_industry_analytics "
                "WHERE reporting_year = :year AND reporting_quarter IN ('Q1', 'Q2', 'Q3', 'Q4') "
                "AND location_id = :loc AND is_in_scope = 1 "
                "ORDER BY reporting_quarter ASC, industry_code ASC"
            ), {"year": year, "loc": loc_key}).mappings().all()

            trend_map: Dict[str, Dict[str, int]] = {"IT": {}, "TOURISM": {}, "LOGISTICS": {}, "ACCOUNTING": {}}
            for tr in trend_rows:
                trend_map.setdefault(str(tr["industry_code"]), {})[str(tr["reporting_quarter"])] = int(tr["jobs_count"])

            quarterly_trend = {
                "has_data": True,
                "labels": ["Quý 1/2025", "Quý 2/2025", "Quý 3/2025", "Quý 4/2025"],
                "datasets": [
                    {"industry": "IT", "label": "IT & Công nghệ", "data": [trend_map["IT"].get("Q1", 0), trend_map["IT"].get("Q2", 0), trend_map["IT"].get("Q3", 0), trend_map["IT"].get("Q4", 0)]},
                    {"industry": "TOURISM", "label": "Du lịch & Khách sạn", "data": [trend_map["TOURISM"].get("Q1", 0), trend_map["TOURISM"].get("Q2", 0), trend_map["TOURISM"].get("Q3", 0), trend_map["TOURISM"].get("Q4", 0)]},
                    {"industry": "LOGISTICS", "label": "Logistics & XNK", "data": [trend_map["LOGISTICS"].get("Q1", 0), trend_map["LOGISTICS"].get("Q2", 0), trend_map["LOGISTICS"].get("Q3", 0), trend_map["LOGISTICS"].get("Q4", 0)]},
                    {"industry": "ACCOUNTING", "label": "Kinh tế & Tài chính", "data": [trend_map["ACCOUNTING"].get("Q1", 0), trend_map["ACCOUNTING"].get("Q2", 0), trend_map["ACCOUNTING"].get("Q3", 0), trend_map["ACCOUNTING"].get("Q4", 0)]}
                ]
            }

            # 7. Metadata from reporting_datasets
            ds_meta = conn.execute(text(
                "SELECT status, status_label, provenance, observation_date_range, data_update_date, notes "
                "FROM reporting_datasets WHERE dataset_id = :ds_id"
            ), {"ds_id": period}).mappings().first()

            status_val = str(ds_meta["status"]) if ds_meta else "PUBLISHED"
            status_lbl = str(ds_meta["status_label"]) if ds_meta and ds_meta["status_label"] else "Đã thẩm định"
            prov_val = str(ds_meta["provenance"]) if ds_meta else "Dữ liệu lịch sử tái dựng từ bộ thống kê nội bộ Skill Lens Lab (năm 2025)."
            upd_date = str(ds_meta["data_update_date"]) if ds_meta and ds_meta["data_update_date"] else "31/12/2025"
            obs_range = str(ds_meta["observation_date_range"]) if ds_meta and ds_meta["observation_date_range"] else "01/01/2025 - 31/12/2025"
            notes_val = str(ds_meta["notes"]) if ds_meta and ds_meta["notes"] else ""

            period_label = f"Năm {year} ({'Toàn bộ năm' if quarter == 'ALL' else quarter})"

            return {
                "filters": {"location_id": loc_key, "location_name": loc_key, "period_label": period_label},
                "status": status_val,
                "status_label": status_lbl,
                "is_published": True,
                "is_reconstructed": True,
                "provenance": prov_val,
                "data_update_date": upd_date,
                "observation_date_range": obs_range,
                "notes": notes_val,
                "reporting_period": {
                    "period_id": period,
                    "year": year,
                    "quarter": quarter,
                    "status": status_val,
                    "status_label": status_lbl,
                    "source_type": "SYNTHETIC_RECONSTRUCTED_2025"
                },
                "data_availability": {
                    "has_data": total_jobs > 0,
                    "has_job_data": total_jobs > 0,
                    "has_survey_data": total_cvs > 0,
                    "has_gap_data": total_jobs > 0 and total_cvs > 0,
                    "provinces_included": ["Hà Nội", "TP. Hồ Chí Minh", "Cần Thơ"]
                },
                "kpi": {
                    "total_jobs": total_jobs,
                    "total_surveys": total_cvs,
                    "avg_gap_pct": avg_gap,
                    "active_skills_count": len(skills_list) if skills_list else 76,
                    "avg_salary": salary,
                    "subtitle": subtitle
                },
                "top_shortage_skills": top_shortage_skills,
                "all_skills": all_skills,
                "industry_distribution": industry_distribution,
                "quarterly_trend": quarterly_trend,
                "period_comparison": {"has_data": False, "industries": []},
                "soft_skills": overall_soft_skills,
                "soft_skills_by_industry": soft_skills_by_industry,
                "soft_skills_quarterly_trend": {"has_data": False, "quarters": [], "skills": []},
                "industries_detail": industries_detail,
            }


def crawler_data_source_configured() -> bool:
    return bool(CRAWLER_DB_USER)
