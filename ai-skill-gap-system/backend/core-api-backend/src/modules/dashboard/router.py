"""
Router: Unified Dashboard Analytics API
Cung cấp nguồn dữ liệu phân tích thị trường lao động thống nhất theo Năm và Quý,
kết hợp dữ liệu lịch sử tái dựng 2025 và dữ liệu crawler quan sát thực tế 2026.
"""
from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException, Response
from sqlalchemy.orm import Session

from src.database import get_db
from src.services.crawler_data_source import CrawlerDataSource
import os

router = APIRouter()


@router.get('/employers')
def employer_ranking(period: str = Query('2026_ALL'), location_id: str = Query('all'),
                     industry: str = Query('all')):
    from src.services.employer_rankings import EmployerRankings
    try:
        return EmployerRankings(CrawlerDataSource()).ranking(period, location_id, industry)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get('/employers/{company_id}')
def employer_ranking_detail(company_id: int, period: str = Query('2026_ALL'),
                            location_id: str = Query('all'), industry: str = Query('all')):
    from src.services.employer_rankings import EmployerRankings
    try:
        detail = EmployerRankings(CrawlerDataSource()).detail(company_id, period, location_id, industry)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if detail is None:
        raise HTTPException(status_code=404, detail='Không có doanh nghiệp đủ điều kiện trong phạm vi đã chọn')
    return detail


@router.get("/locations")
def get_dashboard_locations_by_source(
    period: Optional[str] = Query(None, description="Kỳ báo cáo (VD: 2025_ALL, 2025_Q1..Q4, 2026_Q2)"),
    data_source: Optional[str] = Query(None, description="Tùy chọn tương thích ngược"),
    db: Session = Depends(get_db),
):
    """Danh sách địa bàn phân tích thống nhất từ MySQL theo kỳ báo cáo."""
    try:
        return CrawlerDataSource().dashboard_locations(period=period)
    except Exception as e:
        raise HTTPException(status_code=503, detail="Nguồn crawler không khả dụng; không thay bằng dữ liệu mô phỏng") from e


@router.get("/reporting-datasets")
@router.get("/datasets")
@router.get("/periods")
def get_reporting_datasets():
    """Danh sách các kỳ báo cáo phân tích theo Năm và Quý kèm trạng thái chất lượng dữ liệu."""
    try:
        return CrawlerDataSource().reporting_datasets()
    except Exception as e:
        return []


@router.get("")
@router.get("/")
@router.get("/analytics")
def get_dashboard_analytics(
    response: Response,
    location_id: str = Query("all", description="Mã địa bàn ('all' hoặc mã tỉnh/thành: CT, HN, HCM, ...)"),
    period: Optional[str] = Query(None, description="Kỳ báo cáo dạng '2025_ALL', '2025_Q1'..'2025_Q4', '2026_Q2', '2026_Q3', '2026_Q4'"),
    period_type: Optional[str] = Query(None, description="'quarter' hoặc 'year'"),
    year: Optional[int] = Query(None, ge=2020, le=2035, description="Năm báo cáo (2025, 2026)"),
    quarter: Optional[int] = Query(None, ge=1, le=4, description="Quý báo cáo (1..4)"),
    industry: Optional[str] = Query(None, description="Lọc ngành nghề: IT, tourism, logistics, economics/accounting"),
    skill_type: Optional[str] = Query("ALL", description="Lọc loại kỹ năng: ALL, HARD, TOOL, KNOWLEDGE, CERTIFICATION, SOFT, LANGUAGE"),
    data_source: Optional[str] = Query(None, description="Tùy chọn tương thích ngược"),
    db: Session = Depends(get_db),
):
    """
    Trả về dữ liệu phân tích thống nhất theo Năm và Quý từ MySQL:
    - 2025 (ALL, Q1..Q4): Dữ liệu lịch sử tái dựng từ bộ thống kê nội bộ, phân bổ quý không đồng đều bảo toàn tổng năm.
    - 2026 Q2: Dữ liệu quan sát thực tế từ TopCV Crawler 3NF & LLM Extraction (1.000 JD sạch & 500 CV).
    - 2026 Q3: Dữ liệu thô đang làm sạch (2.000 JD thô mới cào, chưa làm sạch, trạng thái RAW).
    - 2026 Q4: Kỳ kế hoạch chưa có dữ liệu (trạng thái PENDING).
    """
    # Normalize period from year / quarter query parameters if period not given explicitly
    effective_period = period
    if not effective_period:
        if year == 2025:
            if quarter:
                effective_period = f"2025_Q{quarter}"
            else:
                effective_period = "2025_ALL"
        elif year == 2026:
            if quarter == 1:
                effective_period = "2026_Q1"
            elif quarter == 3:
                effective_period = "2026_Q3"
            elif quarter == 4:
                effective_period = "2026_Q4"
            else:
                effective_period = "2026_Q2"
        else:
            effective_period = "2026_Q2"

    response.headers['Cache-Control'] = 'no-store, max-age=0'
    response.headers['Pragma'] = 'no-cache'
    crawler = CrawlerDataSource()
    try:
        return crawler.analytics(
            location=location_id, industry=industry,
            skill_type=skill_type, period=effective_period
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


FORECAST_2027_REPORTS = {
    "it_2027": {
        "title": "Báo cáo tổng hợp nhu cầu tuyển dụng IT Việt Nam 2026 và dự báo 2027",
        "industry": "IT & Công nghệ",
        "filename": "Báo cáo tổng hợp nhu cầu tuyển dụng IT Việt Nam 2026 và dự báo 2027.docx",
    },
    "logistics_2027": {
        "title": "Báo cáo Nhu cầu Tuyển dụng Ngành Logistics 2026 và Dự báo 2027",
        "industry": "Logistics & XNK",
        "filename": "Báo cáo Nhu cầu Tuyển dụng Ngành Logistics 2026 và Dự báo 2027.docx",
    },
    "tourism_2027": {
        "title": "Báo cáo nhu cầu tuyển dụng ngành Du lịch - Khách sạn Việt Nam năm 2026 và dự báo 2027",
        "industry": "Du lịch & Khách sạn",
        "filename": "Báo cáo nhu cầu tuyển dụng ngành Du lịch - Khách sạn Việt Nam năm 2026 và dự báo 2027.docx",
    },
    "finance_2027": {
        "title": "Báo cáo nhu cầu tuyển dụng lĩnh vực Kinh tế - Tài chính 2026 và dự báo 2027",
        "industry": "Kinh tế & Tài chính",
        "filename": "Báo cáo nhu cầu tuyển dụng lĩnh vực Kinh tế - Tài chính 2026 và dự báo 2027.docx",
    },
}

_FORECAST_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "static",
    "forecast_2027",
)


@router.get('/forecast-reports/{report_key}/preview')
def preview_forecast_2027_report(report_key: str):
    meta = FORECAST_2027_REPORTS.get(report_key)
    if not meta:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo nguồn 2026–2027.")
    fpath = os.path.join(_FORECAST_DIR, meta["filename"])
    if not os.path.exists(fpath):
        raise HTTPException(status_code=404, detail=f"Thiếu file gốc: {meta['filename']}")

    import zipfile
    import xml.etree.ElementTree as ET
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(fpath) as zf:
        root = ET.fromstring(zf.read("word/document.xml"))
    paragraphs = []
    for p_el in root.findall(".//w:body/w:p", ns):
        txt = "".join(t.text for t in p_el.findall(".//w:t", ns) if t.text).strip()
        if txt:
            paragraphs.append(txt)
    size_kb = f"{os.path.getsize(fpath) / 1024:.1f} KB"
    return {
        "status": "ok",
        "report_key": report_key,
        "document": {
            "title": meta["title"],
            "industry": meta["industry"],
            "filename": meta["filename"],
            "file_size": size_kb,
            "source_reference": "Tài liệu nguồn DOCX gốc (Xu hướng tuyển dụng 2026–2027, tách biệt khỏi AI Chatbot)",
            "summary": paragraphs[1] if len(paragraphs) > 1 else (paragraphs[0] if paragraphs else ""),
            "key_points": paragraphs[2:14] if len(paragraphs) > 2 else paragraphs,
            "total_paragraphs": len(paragraphs),
            "download_url": f"/api/dashboard/forecast-reports/{report_key}/download",
        },
    }


@router.get('/forecast-reports/{report_key}/download')
def download_forecast_2027_report(report_key: str):
    from fastapi.responses import FileResponse
    meta = FORECAST_2027_REPORTS.get(report_key)
    if not meta:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo nguồn 2026–2027.")
    fpath = os.path.join(_FORECAST_DIR, meta["filename"])
    if not os.path.exists(fpath):
        raise HTTPException(status_code=404, detail=f"Thiếu file gốc: {meta['filename']}")
    return FileResponse(
        path=fpath,
        filename=meta["filename"],
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


@router.get('/industry-shift-jp')
def get_industry_shift_jp(year: int = 2026):
    """Read-only JP-only industry shift data (2025 synthetic, 2026 full-year, 2027 V1 forecast)."""
    from sqlalchemy import text
    from src.modules.dashboard.observed_analytics import compute_observed_analytics

    target_year = 2025 if year == 2025 else 2026

    industries_meta = [
        ("IT", "IT & Công nghệ", "💻", "#3B82F6", "IT"),
        ("LOGISTICS", "Logistics & XNK", "🚢", "#F59E0B", "logistics"),
        ("TOURISM", "Du lịch & Khách sạn", "✈️", "#14B8A6", "tourism"),
        ("ACCOUNTING", "Kế toán – Tài chính", "📊", "#8B5CF6", "economics"),
    ]
    forecast_2027 = {
        "IT": {"count": 730, "trend": "⚖️ Ổn định, ưu tiên AI/Cloud", "drivers": "Ưu tiên kỹ sư AI, Cloud, DevOps và An toàn thông tin"},
        "LOGISTICS": {"count": 850, "trend": "🚀 Triển vọng tăng tuyển dụng", "drivers": "Mở rộng hạ tầng logistics, chuỗi lạnh và xuất nhập khẩu"},
        "TOURISM": {"count": 675, "trend": "⚖️ Duy trì nhu cầu cao", "drivers": "Duy trì nhu cầu dịch vụ lưu trú, lữ hành và vận hành số"},
        "ACCOUNTING": {"count": 745, "trend": "🔄 Tăng trưởng rất chọn lọc", "drivers": "Chọn lọc vị trí Fintech, phân tích dữ liệu tài chính & kiểm soát rủi ro"},
    }

    source = CrawlerDataSource()
    # Đồng bộ tuyệt đối với phương pháp đếm Skill Gap theo từng năm (toàn năm, không lọc theo quý)
    obs_2026 = compute_observed_analytics(source, "2026_ALL")
    obs_details = obs_2026.get("industries_detail", {})
    top_skills_2026 = {}
    for code, _, _, _, obs_key in industries_meta:
        items_2026 = obs_details.get(obs_key, {}).get("skills", [])
        hard_2026 = [s for s in items_2026 if s.get("main_group") == "Kỹ năng cứng" and int(s.get("demand_count") or 0) > 0]
        ranked_2026 = sorted(hard_2026, key=lambda x: (-int(x.get("demand_count") or 0), int(x.get("skill_id") or 0)))[:3]
        top_skills_2026[code] = [s["skill"] for s in ranked_2026]

    with source.connection() as conn:
        rows_2025 = conn.execute(text(
            "SELECT industry_code, COUNT(DISTINCT job_id) AS cnt "
            "FROM historical_jobs_2025 WHERE reporting_year = 2025 GROUP BY industry_code"
        )).mappings()
        jp_2025 = {r["industry_code"]: int(r["cnt"]) for r in rows_2025}

        rows_2026 = conn.execute(text(
            "SELECT jr.batch_id, i.industry_code, COUNT(DISTINCT j.job_id) AS cnt "
            "FROM jobs j "
            "JOIN jobs_raw jr ON j.raw_job_id = jr.job_id "
            "JOIN positions p ON j.position_id = p.position_id "
            "JOIN industries i ON p.industry_id = i.industry_id "
            "WHERE j.status = 'active' "
            "  AND jr.batch_id IN ('BATCH_2026_Q2_VERIFIED', 'BATCH_2026_Q3_RAW') "
            "GROUP BY jr.batch_id, i.industry_code"
        )).mappings()
        jp_2026_q2, jp_2026_q3 = {}, {}
        for r in rows_2026:
            if r["batch_id"] == "BATCH_2026_Q2_VERIFIED":
                jp_2026_q2[r["industry_code"]] = int(r["cnt"])
            else:
                jp_2026_q3[r["industry_code"]] = int(r["cnt"])

        skill_rows_2025 = conn.execute(text(
            "SELECT j.industry_code, sk.skill_id, sk.skill_name, COUNT(DISTINCT js.job_id) AS cnt "
            "FROM historical_job_skills_2025 js "
            "JOIN historical_jobs_2025 j ON js.job_id = j.job_id "
            "JOIN skills sk ON js.skill_id = sk.skill_id "
            "JOIN skill_types st ON sk.skill_type_id = st.skill_type_id "
            "WHERE j.reporting_year = 2025 "
            "  AND st.type_code IN ('HARD', 'TOOL', 'KNOWLEDGE', 'CERTIFICATION') "
            "GROUP BY j.industry_code, sk.skill_id, sk.skill_name "
            "ORDER BY j.industry_code, cnt DESC, sk.skill_id ASC"
        )).mappings()
        top_skills_2025 = {}
        for r in skill_rows_2025:
            lst = top_skills_2025.setdefault(r["industry_code"], [])
            if len(lst) < 3:
                lst.append(r["skill_name"])

    top_skills = top_skills_2025 if target_year == 2025 else top_skills_2026

    tot_2025 = sum(jp_2025.get(code, 0) for code, *_ in industries_meta)
    tot_2026 = sum(jp_2026_q2.get(code, 0) + jp_2026_q3.get(code, 0) for code, *_ in industries_meta)
    tot_2026_q2 = sum(jp_2026_q2.get(code, 0) for code, *_ in industries_meta)
    tot_2026_q3 = sum(jp_2026_q3.get(code, 0) for code, *_ in industries_meta)
    tot_2027 = sum(forecast_2027[code]["count"] for code, *_ in industries_meta)

    items = []
    for code, name, icon, color, _ in industries_meta:
        c25 = jp_2025.get(code, 0)
        c26_q2 = jp_2026_q2.get(code, 0)
        c26_q3 = jp_2026_q3.get(code, 0)
        c26 = c26_q2 + c26_q3
        c27 = forecast_2027[code]["count"]

        p25 = round(c25 * 100.0 / tot_2025, 2) if tot_2025 else 0.0
        p26 = round(c26 * 100.0 / tot_2026, 2) if tot_2026 else 0.0
        p27 = round(c27 * 100.0 / tot_2027, 2) if tot_2027 else 0.0

        g25_26 = round((c26 - c25) * 100.0 / c25, 2) if c25 else 0.0
        pp25_26 = round(p26 - p25, 2)
        g26_27 = round((c27 - c26) * 100.0 / c26, 2) if c26 else 0.0
        pp26_27 = round(p27 - p26, 2)

        items.append({
            "code": code,
            "name": name,
            "icon": icon,
            "color": color,
            "jp_2025": c25,
            "pct_2025": p25,
            "jp_2026": c26,
            "jp_2026_q2": c26_q2,
            "jp_2026_q3": c26_q3,
            "pct_2026": p26,
            "jp_2027_forecast": c27,
            "pct_2027_forecast": p27,
            "growth_2025_2026_pct": g25_26,
            "share_pp_2025_2026": pp25_26,
            "growth_2026_2027_pct": g26_27,
            "share_pp_2026_2027": pp26_27,
            "top_explicit_skills": top_skills.get(code, []),
            "top_skills_by_year": {
                "2025": top_skills_2025.get(code, []),
                "2026": top_skills_2026.get(code, []),
            },
            "forecast_trend": forecast_2027[code]["trend"],
            "forecast_drivers": forecast_2027[code]["drivers"],
        })

    return {
        "status": "ok",
        "jp_only": True,
        "totals": {
            "2025": tot_2025,
            "2026": tot_2026,
            "2026_q2_published": tot_2026_q2,
            "2026_q3_raw": tot_2026_q3,
            "2027_forecast": tot_2027,
        },
        "provenance": {
            "2025": "SYNTHETIC_RECONSTRUCTED_2025 (Dữ liệu lịch sử tái dựng)",
            "2026": f"{tot_2026_q2} JP Published + {tot_2026_q3} JP RAW",
            "2027": "DỰ BÁO THAM KHẢO V1 — MÔ PHỎNG THEO KỊCH BẢN, KHÔNG PHẢI SỐ LIỆU TUYỂN DỤNG THỰC TẾ",
        },
        "industries": items,
    }
