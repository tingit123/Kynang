import sys
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.services.grounded_skill_extraction import (  # noqa: E402
    canonical_skill_key,
    is_benefit_or_non_skill,
    is_geographical_entity,
    match_catalog_candidates,
    normalize_skill_name,
    validate_skills,
)


class TestSkillQualityAndExtraction(unittest.TestCase):
    def test_geo_01_to_04(self):
        # GEO-01..03: locations rejected; GEO-04: GIS preserved
        for loc in ("Sóc Trăng", "An Giang", "TP. Cần Thơ", "Hải Dương", "Đà Nẵng", "Hanoi"):
            self.assertTrue(is_geographical_entity(loc), f"Expected geo rejection for {loc}")
        for valid_geo in ("Hệ thống thông tin địa lý GIS", "Phân tích dữ liệu địa không gian", "Kiến thức địa lý du lịch"):
            self.assertFalse(is_geographical_entity(valid_geo), f"Expected valid geo skill {valid_geo}")

    def test_norm_01_to_04_and_dup_04_06(self):
        # NORM-01..04: preserve technical symbols; DUP-04..06: do not merge distinct techs
        self.assertEqual(normalize_skill_name("C++"), "c++")
        self.assertEqual(normalize_skill_name("C#"), "c#")
        self.assertNotEqual(normalize_skill_name("C++"), normalize_skill_name("C#"))
        self.assertNotEqual(normalize_skill_name("Lập trình C++"), normalize_skill_name("Lập trình C#"))
        self.assertEqual(normalize_skill_name(".NET"), ".net")
        self.assertEqual(normalize_skill_name("Node.js"), "node.js")
        self.assertEqual(normalize_skill_name("CI/CD"), "ci/cd")
        self.assertEqual(normalize_skill_name("Kỹ năng Access)"), "kỹ năng access")
        self.assertNotEqual(normalize_skill_name("Java"), normalize_skill_name("JavaScript"))
        self.assertNotEqual(normalize_skill_name("SQL"), normalize_skill_name("MySQL"))

    def test_alias_01_02_word_boundaries(self):
        # ALIAS-01: Excellent analytical must NOT match Excel
        cands1 = match_catalog_candidates("Excellent analytical and communication skills", ["Excel", "Microsoft Excel", "Communication"])
        self.assertNotIn("Excel", cands1)
        self.assertNotIn("Microsoft Excel", cands1)
        # ALIAS-02: JavaScript must NOT match Java
        cands2 = match_catalog_candidates("Yêu cầu JavaScript và TypeScript", ["Java", "JavaScript", "TypeScript"])
        self.assertNotIn("Java", cands2)
        self.assertIn("JavaScript", cands2)
        self.assertIn("TypeScript", cands2)

    def test_benefit_01_to_10_and_context_01_to_05(self):
        # BENEFIT-01..10: perks/allowances/leave/trips rejected
        benefits = [
            "Du lịch hàng năm", "Ưu đãi hàng năm", "Phụ cấp ăn trưa", "Lương tháng 13",
            "Thưởng Tết", "Khám sức khỏe định kỳ", "Annual leave", "Annual bonus",
            "Company trip", "Được tham gia Team Building hàng năm", "Kỹ năng Benefits",
            "Kỹ năng Benefits Administrator", "Kỹ năng Individuals Annually.",
        ]
        for b in benefits:
            self.assertTrue(is_benefit_or_non_skill(b), f"Expected benefit rejection for {b}")

        # CONTEXT-01..05: occupational skills preserved
        valid_skills = [
            "Quản lý tiền lương và phúc lợi",
            "Thiết kế chương trình du lịch",
            "Nghiệp vụ quản lý bảo hiểm xã hội",
            "Xây dựng và phát triển đội nhóm",
            "Thiết kế chương trình khuyến mãi",
            "Phần mềm BHXH",
        ]
        for s in valid_skills:
            self.assertFalse(is_benefit_or_non_skill(s), f"Expected valid occupational skill {s}")

    def test_validate_skills_filters_geo_benefits_and_dedups(self):
        source = "Yêu cầu: Python, C++, C#, Thiết kế chương trình du lịch. Quyền lợi: Du lịch hàng năm tại Sóc Trăng."
        raw_items = [
            {"name": "Python", "type": "HARD", "evidence": "Python", "relation": "required"},
            {"name": "python", "type": "HARD", "evidence": "Python", "relation": "preferred"},
            {"name": "C++", "type": "HARD", "evidence": "C++", "relation": "required"},
            {"name": "C#", "type": "HARD", "evidence": "C#", "relation": "required"},
            {"name": "Du lịch hàng năm", "type": "HARD", "evidence": "Du lịch hàng năm", "relation": "required"},
            {"name": "Sóc Trăng", "type": "HARD", "evidence": "Sóc Trăng", "relation": "required"},
            {"name": "Thiết kế chương trình du lịch", "type": "HARD", "evidence": "Thiết kế chương trình du lịch", "relation": "required"},
        ]
        res = validate_skills(raw_items, source)
        names = [x["name"] for x in res]
        self.assertEqual(names, ["Python", "C++", "C#", "Thiết kế chương trình du lịch"])

    def test_task04a_canonical_equivalents_and_non_merging(self):
        # Confirmed equivalent pairs
        self.assertEqual(canonical_skill_key("Lập trình C++"), canonical_skill_key("C++"))
        self.assertEqual(canonical_skill_key("Lập trình C#"), canonical_skill_key("C#"))
        self.assertEqual(canonical_skill_key("Lập trình Java"), canonical_skill_key("Java"))
        self.assertEqual(canonical_skill_key("Lập trình Python"), canonical_skill_key("Python"))
        self.assertEqual(canonical_skill_key("Lập trình PHP"), canonical_skill_key("PHP"))
        self.assertEqual(canonical_skill_key("Lập trình Java Spring Boot"), canonical_skill_key("Java Spring Boot"))
        # Distinct skills must NEVER merge
        self.assertNotEqual(canonical_skill_key("C++"), canonical_skill_key("C#"))
        self.assertNotEqual(canonical_skill_key("Java"), canonical_skill_key("JavaScript"))
        self.assertNotEqual(canonical_skill_key("Java Spring Boot"), canonical_skill_key("Java"))

    def test_skill_01_to_05_and_dup_01_02(self):
        # SKILL-01..04: non-skills rejected
        for bad in (
            "Có phương tiện di chuyển",
            "Giọng miền Bắc",
            "Công nhân",
            "Nhà hàng/Khách sạn/Du lịch",
            "Bán lẻ/Dịch vụ đời sống",
            "Nhân sự/Hành chính/Pháp chế",
            "Kho vận/Giao hàng",
            "Nông lâm ngư nghiệp",
            "B2C",
            "Kinh nghiệm làm việc",
            "University Of Technology",
        ):
            self.assertTrue(is_benefit_or_non_skill(bad), f"Expected non-skill rejection for {bad}")
        # SKILL-05: legitimate occupational skills preserved
        for good in (
            "Kỹ năng vận hành xe nâng",
            "Vận hành máy CNC",
            "Quản lý hoạt động khách sạn",
            "Theo dõi đơn hàng",
            "Kiểm kê định kỳ",
            "Khai báo hải quan",
        ):
            self.assertFalse(is_benefit_or_non_skill(good), f"Expected valid skill {good}")
        # DUP-01..02: canonical equivalents
        self.assertEqual(canonical_skill_key("Chuyên môn Thu mua/Mua hàng"), canonical_skill_key("Thu mua/Mua hàng"))
        self.assertEqual(canonical_skill_key("Kỹ năng Access"), canonical_skill_key("Microsoft Access"))
        self.assertEqual(canonical_skill_key("Kỹ năng Ms Access"), canonical_skill_key("Microsoft Access"))

    def test_sal_01_to_05_salary_parser(self):
        from src.services.crawler_lakehouse_service import CrawlerLakehouseService
        svc = CrawlerLakehouseService.__new__(CrawlerLakehouseService)
        self.assertEqual(svc._parse_salary_vnd("10 - 15 triệu/tháng"), (10_000_000, 15_000_000, 0))
        self.assertEqual(svc._parse_salary_vnd("11.1 - 13 triệu VND"), (11_100_000, 13_000_000, 0))
        self.assertEqual(svc._parse_salary_vnd("120 - 180 triệu/năm"), (10_000_000, 15_000_000, 0))
        self.assertEqual(svc._parse_salary_vnd("Lương thỏa thuận"), (None, None, 1))
        self.assertEqual(svc._parse_salary_vnd("Từ 20000 triệu VND"), (None, None, 0))
        self.assertEqual(svc._parse_salary_vnd("Lương 20K/giờ"), (None, None, 0))
        self.assertNotEqual(canonical_skill_key("SQL"), canonical_skill_key("MySQL"))
        self.assertNotEqual(canonical_skill_key("React"), canonical_skill_key("React Native"))


if __name__ == "__main__":
    unittest.main()
