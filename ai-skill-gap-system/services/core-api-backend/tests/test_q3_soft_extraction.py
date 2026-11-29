import sys
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.services.grounded_skill_extraction import (  # noqa: E402
    CORE_SOFT_CANONICAL,
    extract_grounded_soft_skills,
    match_catalog_candidates,
    strip_benefit_sections,
)


class TestQ3SoftExtraction(unittest.TestCase):
    def test_01_requirements_direct_soft(self):
        res = extract_grounded_soft_skills(
            "Nhân viên Logistics",
            "",
            "Yêu cầu kỹ năng giao tiếp tốt, làm việc nhóm hiệu quả và chịu được áp lực công việc.",
        )
        names = {r["name"]: r["evidence_status"] for r in res}
        self.assertEqual(names.get("Kỹ năng giao tiếp"), "EXPLICIT_VERIFIED")
        self.assertEqual(names.get("Làm việc nhóm"), "EXPLICIT_VERIFIED")
        self.assertEqual(names.get("Chịu áp lực công việc"), "EXPLICIT_VERIFIED")

    def test_02_description_semantic_and_benefit_stripped(self):
        desc = (
            "Mô tả công việc: Phối hợp hiệu quả với các bộ phận để xử lý sự cố phát sinh kịp thời.\n"
            "Quyền lợi: Được tham gia Team Building hàng năm, du lịch công ty."
        )
        stripped = strip_benefit_sections(desc)
        self.assertNotIn("Team Building", stripped)
        res = extract_grounded_soft_skills("Chuyên viên vận hành", desc, "")
        names = {r["name"]: r["evidence_status"] for r in res}
        self.assertEqual(names.get("Làm việc nhóm"), "SEMANTIC_SUPPORTED")
        self.assertEqual(names.get("Giải quyết vấn đề"), "SEMANTIC_SUPPORTED")

    def test_03_negation_and_false_positives_rejected(self):
        res = extract_grounded_soft_skills(
            "Nhân viên văn phòng",
            "Làm việc tại phòng giao tiếp khách hàng. Không áp lực KPI.",
            "Không yêu cầu kỹ năng giao tiếp.",
        )
        by_name = {r["name"]: r["evidence_status"] for r in res}
        self.assertEqual(by_name.get("Kỹ năng giao tiếp"), "FALSE_POSITIVE")
        self.assertIn(by_name.get("Chịu áp lực công việc"), (None, "FALSE_POSITIVE"))

    def test_04_empty_jd_never_invents_soft_skills(self):
        res = extract_grounded_soft_skills("Lập trình viên Python", "Phát triển API bằng Python và FastAPI.", "2 năm kinh nghiệm SQL.")
        self.assertEqual(res, [])

    def test_05_candidates_150_reserves_core_soft(self):
        # 200 dummy HARD skills in source + catalog should not crowd out CORE_SOFT_CANONICAL
        hard_names = [f"TechSkill{i}" for i in range(200)]
        source = " ".join(hard_names)
        cands = match_catalog_candidates(source, hard_names, limit=150)
        self.assertEqual(len(cands), 150)
        for _, soft_name in CORE_SOFT_CANONICAL:
            self.assertIn(soft_name, cands)


if __name__ == "__main__":
    unittest.main()
