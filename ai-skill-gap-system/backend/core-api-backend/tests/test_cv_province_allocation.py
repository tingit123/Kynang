import sys
import unittest
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.services.cv_province_allocation import (  # noqa: E402
    VIETNAM_34_PROVINCES,
    allocate_cv_by_province,
    allocate_province_cv_across_industries,
    normalize_province_name,
)


class TestCVProvinceAllocation(unittest.TestCase):
    def test_01_to_06_ceil_targets_and_zero_remaining(self):
        for jp, expected in [(400, 200), (399, 200), (301, 151), (298, 149), (101, 51), (1, 1)]:
            res = allocate_cv_by_province([{"province_code": "T1", "jp_count": jp}], 1000)
            self.assertEqual(res[0]["cv_target"], expected)
            self.assertEqual(res[0]["cv_allocated"], expected)
        res0 = allocate_cv_by_province([{"province_code": "T1", "jp_count": 1}], 0)
        self.assertEqual(res0[0]["cv_target"], 1)
        self.assertEqual(res0[0]["cv_allocated"], 0)

    def test_07_to_09_exact_1000jp_500cv_acceptance_example(self):
        provinces = [
            {"province_code": "HCM", "province_name": "Hồ Chí Minh", "jp_count": 1},
            {"province_code": "DN", "province_name": "Đà Nẵng", "jp_count": 301},
            {"province_code": "HN", "province_name": "Hà Nội", "jp_count": 400},
            {"province_code": "CT", "province_name": "Cần Thơ", "jp_count": 298},
        ]
        res = allocate_cv_by_province(provinces, 500)
        self.assertEqual([r["province_name"] for r in res], ["Hà Nội", "Đà Nẵng", "Cần Thơ", "Hồ Chí Minh"])
        self.assertEqual([r["cv_target"] for r in res], [200, 151, 149, 1])
        self.assertEqual([r["cv_allocated"] for r in res], [200, 151, 149, 0])
        self.assertEqual([r["cv_remaining"] for r in res], [300, 149, 0, 0])
        self.assertEqual(sum(r["cv_allocated"] for r in res), 500)

        scarce = allocate_cv_by_province(
            [
                {"province_code": "A", "jp_count": 100},
                {"province_code": "B", "jp_count": 60},
                {"province_code": "C", "jp_count": 20},
            ],
            30,
        )
        self.assertEqual([r["cv_allocated"] for r in scarce], [30, 0, 0])

    def test_10_industry_split_no_remainder_lost(self):
        s200 = allocate_province_cv_across_industries(200, {"IT": 100, "TOURISM": 100, "LOGISTICS": 100, "ACCOUNTING": 100})
        self.assertEqual(s200, {"IT": 50, "TOURISM": 50, "LOGISTICS": 50, "ACCOUNTING": 50})
        s151 = allocate_province_cv_across_industries(151, {"IT": 90, "TOURISM": 80, "LOGISTICS": 70, "ACCOUNTING": 61})
        self.assertEqual(sum(s151.values()), 151)
        self.assertEqual(s151, {"IT": 38, "TOURISM": 38, "LOGISTICS": 38, "ACCOUNTING": 37})
        s149 = allocate_province_cv_across_industries(149, {"IT": 90, "TOURISM": 80, "LOGISTICS": 70, "ACCOUNTING": 58})
        self.assertEqual(sum(s149.values()), 149)
        self.assertEqual(s149, {"IT": 38, "TOURISM": 37, "LOGISTICS": 37, "ACCOUNTING": 37})

    def test_11_to_18_deterministic_tie_break_and_immutability(self):
        p = [{"province_code": "P2", "jp_count": 10}, {"province_code": "P1", "jp_count": 10}]
        r1 = allocate_cv_by_province(p, 7)
        r2 = allocate_cv_by_province(list(reversed(p)), 7)
        self.assertEqual(r1, r2)
        self.assertEqual([x["province_code"] for x in r1], ["P1", "P2"])
        self.assertEqual([x["cv_allocated"] for x in r1], [5, 2])

    def test_national_34_provinces_and_alias_normalization(self):
        self.assertEqual(len(VIETNAM_34_PROVINCES), 34)
        self.assertEqual(len({name for _, name in VIETNAM_34_PROVINCES}), 34)
        self.assertEqual(normalize_province_name("Hanoi"), "Hà Nội")
        self.assertEqual(normalize_province_name("TPHCM và 2 nơi khác"), "TP. Hồ Chí Minh")
        self.assertEqual(normalize_province_name("Bình Dương"), "TP. Hồ Chí Minh")
        self.assertEqual(normalize_province_name("Hải Dương"), "Hải Phòng")
        self.assertEqual(normalize_province_name("Can Tho"), "Cần Thơ")
        self.assertEqual(normalize_province_name("Thừa Thiên Huế"), "Huế")
