"""Deterministic CV allocation proposal by province (priority descending JP, CEIL(JP/2)) and 4 industries.

Includes the official 34 provincial-level units of Vietnam (Resolution 202/2025/QH15) and
canonical alias normalization (English, unaccented, and historical merged provinces).
Strictly read-only / planning helper: never writes to MySQL or modifies actual CV records.
"""
import math
import re
import unicodedata
from typing import Any, Dict, List, Sequence

RESEARCH_INDUSTRIES = ("IT", "TOURISM", "LOGISTICS", "ACCOUNTING")

# Official 34 provincial-level units (Resolution 202/2025/QH15)
# Note: existing MySQL provinces IDs 1..4 (1: Đà Nẵng, 2: Quảng Nam, 3: Thừa Thiên Huế, 4: Quảng Ngãi)
# are strictly preserved without deletion or reuse.
VIETNAM_34_PROVINCES = [
    ("01", "Hà Nội"),
    ("04", "Cao Bằng"),
    ("08", "Tuyên Quang"),
    ("11", "Điện Biên"),
    ("12", "Lai Châu"),
    ("14", "Sơn La"),
    ("15", "Lào Cai"),
    ("19", "Thái Nguyên"),
    ("20", "Lạng Sơn"),
    ("22", "Quảng Ninh"),
    ("24", "Bắc Ninh"),
    ("25", "Phú Thọ"),
    ("31", "Hải Phòng"),
    ("33", "Hưng Yên"),
    ("37", "Ninh Bình"),
    ("38", "Thanh Hóa"),
    ("40", "Nghệ An"),
    ("42", "Hà Tĩnh"),
    ("44", "Quảng Trị"),
    ("46", "Huế"),              # Existing ID 3 (normalized from Thừa Thiên Huế)
    ("48", "Đà Nẵng"),          # Existing ID 1
    ("51", "Quảng Ngãi"),      # Existing ID 4
    ("52", "Gia Lai"),
    ("56", "Khánh Hòa"),
    ("66", "Đắk Lắk"),
    ("68", "Lâm Đồng"),
    ("75", "Đồng Nai"),
    ("79", "TP. Hồ Chí Minh"),
    ("80", "Tây Ninh"),
    ("82", "Đồng Tháp"),
    ("86", "Vĩnh Long"),
    ("91", "An Giang"),
    ("92", "Cần Thơ"),
    ("96", "Cà Mau"),
]

HISTORICAL_TO_CANONICAL_PROVINCE = {
    "ha noi": "Hà Nội",
    "hanoi": "Hà Nội",
    "hà nội": "Hà Nội",
    "ho chi minh": "TP. Hồ Chí Minh",
    "tp ho chi minh": "TP. Hồ Chí Minh",
    "tp. ho chi minh": "TP. Hồ Chí Minh",
    "tp.hcm": "TP. Hồ Chí Minh",
    "tphcm": "TP. Hồ Chí Minh",
    "hcm": "TP. Hồ Chí Minh",
    "hcmc": "TP. Hồ Chí Minh",
    "hồ chí minh": "TP. Hồ Chí Minh",
    "tp. hồ chí minh": "TP. Hồ Chí Minh",
    "binh duong": "TP. Hồ Chí Minh",
    "bình dương": "TP. Hồ Chí Minh",
    "ba ria - vung tau": "TP. Hồ Chí Minh",
    "ba ria vung tau": "TP. Hồ Chí Minh",
    "vung tau": "TP. Hồ Chí Minh",
    "bà rịa - vũng tàu": "TP. Hồ Chí Minh",
    "hai phong": "Hải Phòng",
    "hải phòng": "Hải Phòng",
    "hai duong": "Hải Phòng",
    "hải dương": "Hải Phòng",
    "da nang": "Đà Nẵng",
    "đà nẵng": "Đà Nẵng",
    "quang nam": "Đà Nẵng",
    "quảng nam": "Đà Nẵng",
    "hue": "Huế",
    "huế": "Huế",
    "thua thien hue": "Huế",
    "thừa thiên huế": "Huế",
    "can tho": "Cần Thơ",
    "cần thơ": "Cần Thơ",
    "hau giang": "Cần Thơ",
    "hậu giang": "Cần Thơ",
    "soc trang": "Cần Thơ",
    "sóc trăng": "Cần Thơ",
    "bac ninh": "Bắc Ninh",
    "bắc ninh": "Bắc Ninh",
    "bac giang": "Bắc Ninh",
    "bắc giang": "Bắc Ninh",
    "hung yen": "Hưng Yên",
    "hưng yên": "Hưng Yên",
    "thai binh": "Hưng Yên",
    "thái bình": "Hưng Yên",
    "phu tho": "Phú Thọ",
    "phú thọ": "Phú Thọ",
    "vinh phuc": "Phú Thọ",
    "vĩnh phúc": "Phú Thọ",
    "hoa binh": "Phú Thọ",
    "hòa bình": "Phú Thọ",
    "ninh binh": "Ninh Bình",
    "ninh bình": "Ninh Bình",
    "ha nam": "Ninh Bình",
    "hà nam": "Ninh Bình",
    "nam dinh": "Ninh Bình",
    "nam định": "Ninh Bình",
    "dong nai": "Đồng Nai",
    "đồng nai": "Đồng Nai",
    "binh phuoc": "Đồng Nai",
    "bình phước": "Đồng Nai",
    "tay ninh": "Tây Ninh",
    "tây ninh": "Tây Ninh",
    "long an": "Tây Ninh",
    "dong thap": "Đồng Tháp",
    "đồng tháp": "Đồng Tháp",
    "tien giang": "Đồng Tháp",
    "tiền giang": "Đồng Tháp",
    "vinh long": "Vĩnh Long",
    "vĩnh long": "Vĩnh Long",
    "ben tre": "Vĩnh Long",
    "bến tre": "Vĩnh Long",
    "tra vinh": "Vĩnh Long",
    "trà vinh": "Vĩnh Long",
    "an giang": "An Giang",
    "kien giang": "An Giang",
    "kiên giang": "An Giang",
    "ca mau": "Cà Mau",
    "cà mau": "Cà Mau",
    "bac lieu": "Cà Mau",
    "bạc liêu": "Cà Mau",
    "gia lai": "Gia Lai",
    "binh dinh": "Gia Lai",
    "bình định": "Gia Lai",
    "khanh hoa": "Khánh Hòa",
    "khánh hòa": "Khánh Hòa",
    "nha trang": "Khánh Hòa",
    "ninh thuan": "Khánh Hòa",
    "ninh thuận": "Khánh Hòa",
    "dak lak": "Đắk Lắk",
    "đắk lắk": "Đắk Lắk",
    "phu yen": "Đắk Lắk",
    "phú yên": "Đắk Lắk",
    "lam dong": "Lâm Đồng",
    "lâm đồng": "Lâm Đồng",
    "da lat": "Lâm Đồng",
    "đà lạt": "Lâm Đồng",
    "dak nong": "Lâm Đồng",
    "đắk nông": "Lâm Đồng",
    "binh thuan": "Lâm Đồng",
    "bình thuận": "Lâm Đồng",
    "quang ngai": "Quảng Ngãi",
    "quảng ngãi": "Quảng Ngãi",
    "kon tum": "Quảng Ngãi",
    "quang tri": "Quảng Trị",
    "quảng trị": "Quảng Trị",
    "quang binh": "Quảng Trị",
    "quảng bình": "Quảng Trị",
    "tuyen quang": "Tuyên Quang",
    "tuyên quang": "Tuyên Quang",
    "ha giang": "Tuyên Quang",
    "hà giang": "Tuyên Quang",
    "lao cai": "Lào Cai",
    "lào cai": "Lào Cai",
    "yen bai": "Lào Cai",
    "yên bái": "Lào Cai",
    "thai nguyen": "Thái Nguyên",
    "thái nguyên": "Thái Nguyên",
    "bac kan": "Thái Nguyên",
    "bắc kạn": "Thái Nguyên",
    "quang ninh": "Quảng Ninh",
    "quảng ninh": "Quảng Ninh",
    "thanh hoa": "Thanh Hóa",
    "thanh hóa": "Thanh Hóa",
    "nghe an": "Nghệ An",
    "nghệ an": "Nghệ An",
    "ha tinh": "Hà Tĩnh",
    "hà tĩnh": "Hà Tĩnh",
    "cao bang": "Cao Bằng",
    "cao bằng": "Cao Bằng",
    "lang son": "Lạng Sơn",
    "lạng sơn": "Lạng Sơn",
    "dien bien": "Điện Biên",
    "điện biên": "Điện Biên",
    "lai chau": "Lai Châu",
    "lai châu": "Lai Châu",
    "son la": "Sơn La",
    "sơn la": "Sơn La",
}


def normalize_province_name(raw_name: str) -> str:
    """Normalize English, unaccented, or historical province names to the 34 canonical Vietnamese units."""
    s = unicodedata.normalize("NFC", raw_name or "").strip()
    s = re.sub(r"\s+và\s+\d+\s+nơi khác.*$", "", s, flags=re.I)
    first = re.split(r"[,;]|\s+và\s+", s)[0].strip()
    first = re.sub(r"^(?:tp\.?|thành phố|tỉnh)\s+", "", first, flags=re.I).strip()
    key = first.casefold()
    if key in HISTORICAL_TO_CANONICAL_PROVINCE:
        return HISTORICAL_TO_CANONICAL_PROVINCE[key]
    ascii_key = unicodedata.normalize("NFD", key)
    ascii_key = "".join(ch for ch in ascii_key if unicodedata.category(ch) != "Mn").replace("đ", "d")
    if ascii_key in HISTORICAL_TO_CANONICAL_PROVINCE:
        return HISTORICAL_TO_CANONICAL_PROVINCE[ascii_key]
    return first


def allocate_cv_by_province(
    province_jps: Sequence[Dict[str, Any]],
    available_cvs: int,
) -> List[Dict[str, Any]]:
    """Allocate unallocated CVs to provinces ordered by (-jp_count, province_code).

    Rules:
    - CV_TARGET = CEIL(JP_COUNT / 2)
    - CV_ALLOCATED = MIN(CV_TARGET, CV_REMAINING)
    - CV_REMAINING = CV_REMAINING - CV_ALLOCATED
    """
    remaining = max(0, int(available_cvs))
    ordered = sorted(
        province_jps,
        key=lambda x: (-int(x.get("jp_count", 0)), str(x.get("province_code", x.get("province_name", "")))),
    )
    results: List[Dict[str, Any]] = []
    for idx, row in enumerate(ordered, 1):
        jp = max(0, int(row.get("jp_count", 0)))
        target = math.ceil(jp / 2) if jp > 0 else 0
        allocated = min(target, remaining)
        remaining -= allocated
        results.append(
            {
                "priority_order": idx,
                "province_code": row.get("province_code", ""),
                "province_name": row.get("province_name", ""),
                "jp_count": jp,
                "cv_target": target,
                "cv_allocated": allocated,
                "cv_remaining": remaining,
                "status": "PROPOSED_ESTIMATE",
            }
        )
    return results


def allocate_province_cv_across_industries(
    cv_allocated: int,
    industry_jps: Dict[str, int],
) -> Dict[str, int]:
    """Split cv_allocated evenly across eligible industries (jp_count > 0), distributing remainder by (-jp_count, code)."""
    total_cv = max(0, int(cv_allocated))
    eligible = [
        (code, int(industry_jps.get(code, 0)))
        for code in RESEARCH_INDUSTRIES
        if int(industry_jps.get(code, 0)) > 0
    ]
    out = {code: 0 for code in RESEARCH_INDUSTRIES}
    if not eligible or total_cv == 0:
        return out
    base = total_cv // len(eligible)
    rem = total_cv % len(eligible)
    for code, _ in eligible:
        out[code] = base
    for code, _ in sorted(eligible, key=lambda x: (-x[1], x[0]))[:rem]:
        out[code] += 1
    return out
