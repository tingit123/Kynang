"""
Gap Analyzer – Tính toán Skill Gap = Demand - Supply
Cập nhật skill_catalog qua Core API với xác thực service token (X-AI-Worker-Token),
kiểm tra HTTP status thực tế và bounded retry cho lỗi tạm thời.
"""
from __future__ import annotations

import logging
import os
import time
from typing import Dict, Optional

import requests

log = logging.getLogger(__name__)


class GapAnalyzer:
    def __init__(
        self,
        api_url: str,
        worker_token: Optional[str] = None,
        timeout: float = 10.0,
        max_retries: int = 2,
    ):
        self.api_url = api_url.rstrip("/")
        self.worker_token = (
            worker_token
            if worker_token is not None
            else os.getenv("AI_WORKER_API_TOKEN", "").strip()
        )
        self.timeout = timeout
        self.max_retries = max_retries

    def _auth_headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.worker_token:
            headers["X-AI-Worker-Token"] = self.worker_token
        return headers

    def _put_with_retry(self, url: str, payload: Dict) -> requests.Response:
        last_exc: Optional[Exception] = None
        for attempt in range(self.max_retries + 1):
            try:
                resp = requests.put(
                    url,
                    json=payload,
                    headers=self._auth_headers(),
                    timeout=self.timeout,
                    allow_redirects=False,
                )
                if resp.status_code < 500 and resp.status_code != 429:
                    return resp
                if attempt < self.max_retries:
                    time.sleep(min(2 ** attempt, 4))
                    continue
                return resp
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    time.sleep(min(2 ** attempt, 4))
                    continue
                raise
        assert last_exc is not None
        raise last_exc

    def calculate_and_update_gap(self) -> Dict[str, int]:
        """Lấy danh sách skills, tính gap, cập nhật vào DB qua API. Không báo thành công giả."""
        summary = {"checked": 0, "updated": 0, "skipped": 0, "failed": 0}
        if not self.worker_token:
            log.warning("Thiếu AI_WORKER_API_TOKEN; bỏ qua cập nhật skill gap để tránh gọi API không xác thực.")
            return summary

        try:
            resp = requests.get(
                f"{self.api_url}/api/skills/",
                params={"limit": 500},
                timeout=self.timeout,
                allow_redirects=False,
            )
            resp.raise_for_status()
            skills = resp.json()
        except Exception as exc:
            log.error("Không lấy được danh sách skills: %s", exc)
            summary["failed"] += 1
            return summary

        for skill in skills:
            summary["checked"] += 1
            demand = float(skill.get("demand_pct") or 0.0)
            supply = float(skill.get("supply_pct") or 0.0)
            current_gap = float(skill.get("gap_pct") or 0.0)
            new_gap = round(demand - supply, 1)

            if abs(new_gap - current_gap) <= 0.5:
                summary["skipped"] += 1
                continue

            try:
                put_resp = self._put_with_retry(
                    f"{self.api_url}/api/skills/{skill['id']}",
                    {"gap_pct": new_gap},
                )
                if 200 <= put_resp.status_code < 300:
                    summary["updated"] += 1
                    log.info("Updated gap for '%s' (#%s): %s%%", skill.get("skill_name"), skill.get("id"), new_gap)
                else:
                    summary["failed"] += 1
                    log.error(
                        "Failed to update skill #%s (%s): HTTP %s",
                        skill.get("id"),
                        skill.get("skill_name"),
                        put_resp.status_code,
                    )
                    if put_resp.status_code in (401, 403):
                        log.error("Dừng chu kỳ cập nhật do lỗi xác thực/phân quyền (HTTP %s).", put_resp.status_code)
                        break
            except Exception as exc:
                summary["failed"] += 1
                log.warning("Lỗi mạng khi cập nhật skill #%s: %s", skill.get("id"), exc)

        return summary
