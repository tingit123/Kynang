#!/usr/bin/env python3
"""
Strict Release Evidence Verifier V3 (V12 F12-07 / V12-08).

Rejects self-attestation, empty JUnit suites, declared-vs-actual test mismatches,
duplicate testcase IDs, tampered gate catalogs, missing gate-specific raw artifacts,
unhashed files, path traversal/symlinks, stale SHAs, and secret leaks.

Modes:
  --verify-pack          : Validates structural integrity, checksums, JUnit testcase semantics,
                           gate-specific raw evidence types, and secret redaction.
  --strict-all-done      : Additionally enforces immutable expected mandatory gates in scope.
  --scope all|pc|vps-preparation : Scope filter for independent honest verdicts.
  --expected-source-sha  : Exact 40-hex Git source SHA to verify against gate_results.json.
  --self-test            : Runs comprehensive V3 positive & negative tamper/bypass tests.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

VALID_STATUSES = {
    "NOT_STARTED",
    "IN_PROGRESS",
    "FAIL",
    "PARTIAL",
    "VERIFIED_STATIC",
    "BLOCKED",
    "PENDING_OWNER_ACTION",
    "DEFERRED_OWNER_SCOPE",
    "N/A_WITH_EVIDENCE",
    "PASS_EXECUTED",
}

HEX40_RE = re.compile(r"^[0-9a-f]{40}$")

# Immutable V12 expected gate IDs (cannot be removed or weakened by tampering gate_catalog.json)
REQUIRED_CORE_GATE_IDS: Set[str] = {f"T{i:02d}" for i in range(1, 49)}

# Gate-specific minimum evidence rules (prevents checkpoint.json / gate_results.json self-attestation)
GATE_REQUIRED_EVIDENCE_HINTS: Dict[str, Tuple[str, ...]] = {
    "T04": (".xml",),
    "T05": (".json",),
    "T20": (".json",),
    "T21": (".csv", ".json"),
    "T22": (".csv", ".json"),
    "T23": (".json",),
    "T38": (".json",),
    "T48": (".md", ".txt", ".json"),
}

SECRET_PATTERNS = [
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"AIza[0-9A-Za-z_-]{35}"),
    re.compile(r"gsk_[0-9A-Za-z]{20,}"),
    re.compile(r"AQ\.[0-9A-Za-z_-]{30,}"),
    re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
    re.compile(r"(?i)(MYSQL_ROOT_PASSWORD|MYSQL_PASSWORD|JWT_SECRET|SMTP_PASS)\s*=\s*(?!REPLACE_WITH|\[REDACTED\]|<|\$\{)[^\s\"']{8,}"),
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _is_safe_rel_path(evidence_dir: Path, rel: str) -> Tuple[bool, Optional[Path], str]:
    if not rel or rel.startswith("/") or rel.startswith("\\") or re.match(r"^[A-Za-z]:", rel):
        return False, None, f"Absolute or drive-prefixed path rejected: {rel}"
    parts = Path(rel).parts
    if ".." in parts:
        return False, None, f"Path traversal rejected: {rel}"
    candidate = evidence_dir / rel
    if candidate.is_symlink():
        return False, None, f"Symlink rejected in evidence pack: {rel}"
    try:
        resolved = candidate.resolve()
        root_resolved = evidence_dir.resolve()
        resolved.relative_to(root_resolved)
    except ValueError:
        return False, None, f"Resolved path escapes evidence root: {rel}"
    return True, candidate, ""


def _parse_junit_xml(path: Path) -> Tuple[bool, str, Set[str]]:
    """
    V3 JUnit XML validator:
    - Parses ACTUAL <testcase> elements (never trusts empty <testsuite tests="N"/>).
    - Verifies declared suite counters match actual child testcase/failure/error/skipped counts.
    - Rejects duplicate testcase identities, zero testcases, or any failure/error/skip.
    """
    try:
        tree = ET.parse(path)
        root = tree.getroot()
    except Exception as exc:
        return False, f"Invalid JUnit XML {path.name}: {exc}", set()

    if root.tag == "testsuite":
        leaf_suites = [root]
    elif root.tag == "testsuites":
        leaf_suites = [s for s in root.iter("testsuite") if s.find("testsuite") is None]
    else:
        return False, f"JUnit XML {path.name} root tag must be <testsuite> or <testsuites>.", set()

    if not leaf_suites:
        return False, f"JUnit XML {path.name} contains no leaf <testsuite>.", set()

    seen_cases: Set[str] = set()
    total_declared = 0
    total_actual = 0
    actual_fail = 0
    actual_err = 0
    actual_skip = 0

    for suite in leaf_suites:
        decl_tests = int(suite.attrib.get("tests", 0))
        decl_fail = int(suite.attrib.get("failures", 0))
        decl_err = int(suite.attrib.get("errors", 0))
        decl_skip = int(suite.attrib.get("skipped", 0))
        cases = list(suite.findall("testcase"))
        if decl_tests != len(cases):
            return (
                False,
                f"JUnit XML {path.name} declared tests={decl_tests} != actual <testcase> count={len(cases)}.",
                set(),
            )
        s_fail = sum(1 for c in cases if c.find("failure") is not None)
        s_err = sum(1 for c in cases if c.find("error") is not None)
        s_skip = sum(1 for c in cases if c.find("skipped") is not None)
        if decl_fail != s_fail or decl_err != s_err or decl_skip != s_skip:
            return (
                False,
                f"JUnit XML {path.name} declared counters (f={decl_fail},e={decl_err},s={decl_skip}) "
                f"mismatch actual elements (f={s_fail},e={s_err},s={s_skip}).",
                set(),
            )
        for c in cases:
            cid = f"{c.attrib.get('classname', '')}::{c.attrib.get('name', '')}"
            if not c.attrib.get("name"):
                return False, f"JUnit XML {path.name} contains unnamed <testcase>.", set()
            if cid in seen_cases:
                return False, f"JUnit XML {path.name} contains duplicate <testcase>: {cid}", set()
            seen_cases.add(cid)
        total_declared += decl_tests
        total_actual += len(cases)
        actual_fail += s_fail
        actual_err += s_err
        actual_skip += s_skip

    if total_actual <= 0:
        return False, f"JUnit XML {path.name} has 0 actual <testcase> elements.", set()
    if actual_fail > 0 or actual_err > 0 or actual_skip > 0:
        return (
            False,
            f"JUnit XML {path.name} not clean: tests={total_actual}, failures={actual_fail}, errors={actual_err}, skipped={actual_skip}",
            set(),
        )
    return True, "", seen_cases


def _validate_responsive_csv(path: Path) -> Tuple[bool, str]:
    try:
        with path.open("r", encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
    except Exception as exc:
        return False, f"Invalid responsive CSV {path.name}: {exc}"
    if not rows:
        return False, f"Responsive matrix {path.name} is empty."
    viewports = {r.get("viewport", "").strip() for r in rows if r.get("viewport")}
    if len(viewports) < 16:
        return False, f"Responsive matrix {path.name} covers only {len(viewports)} viewports (minimum 16 required)."
    failed = [r for r in rows if str(r.get("status", "")).upper() != "PASS"]
    if failed:
        return False, f"Responsive matrix {path.name} has {len(failed)} non-PASS row(s)."
    return True, ""


def verify_evidence_dir(
    evidence_dir: Path,
    strict_all_done: bool = False,
    expected_source_sha: str = "",
    scope: str = "all",
    enforce_full_catalog: bool = True,
) -> Tuple[bool, List[str]]:
    errors: List[str] = []
    catalog_path = evidence_dir / "gate_catalog.json"
    results_path = evidence_dir / "gate_results.json"
    sums_path = evidence_dir / "SHA256SUMS.txt"

    for req in (catalog_path, results_path, sums_path):
        if not req.exists():
            errors.append(f"Missing required evidence file: {req.name}")
    if errors:
        return False, errors

    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    results = json.loads(results_path.read_text(encoding="utf-8"))

    # 1. Duplicate ID detection & immutable catalog guard
    cat_ids: Dict[str, dict] = {}
    for g in catalog.get("gates", []):
        gid = g.get("id")
        if not gid:
            errors.append("Catalog entry missing id.")
            continue
        if gid in cat_ids:
            errors.append(f"Duplicate gate id in gate_catalog.json: {gid}")
        cat_ids[gid] = g

    if enforce_full_catalog:
        missing_core = sorted(REQUIRED_CORE_GATE_IDS - set(cat_ids.keys()))
        if missing_core:
            errors.append(f"gate_catalog.json is missing immutable core gate IDs: {', '.join(missing_core[:10])}")

    res_map: Dict[str, dict] = {}
    for g in results.get("gates", []):
        gid = g.get("id")
        if not gid:
            errors.append("Result entry missing id.")
            continue
        if gid in res_map:
            errors.append(f"Duplicate gate id in gate_results.json: {gid}")
        if gid not in cat_ids:
            errors.append(f"Unknown gate id in gate_results.json: {gid}")
        res_map[gid] = g

    if not cat_ids:
        errors.append("gate_catalog.json has empty gates list.")

    # 2. Candidate SHA validation
    cand_sha = str(results.get("candidate_sha", "")).strip().lower()
    if not HEX40_RE.match(cand_sha):
        errors.append(f"gate_results.json candidate_sha must be a full 40-hex Git SHA (got '{cand_sha}').")
    if expected_source_sha:
        exp_sha = expected_source_sha.strip().lower()
        if not HEX40_RE.match(exp_sha):
            errors.append(f"--expected-source-sha must be 40-hex (got '{exp_sha}').")
        elif cand_sha != exp_sha:
            errors.append(f"Candidate SHA mismatch: results={cand_sha} != expected={exp_sha}.")

    # 3. Parse SHA256SUMS.txt with path safety & duplicate checks
    hashed_files: Dict[str, str] = {}
    seen_lower: Set[str] = set()
    for raw_line in sums_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(None, 1)
        if len(parts) != 2:
            errors.append(f"Malformed SHA256SUMS line: {line}")
            continue
        expected_hash, rel_name = parts[0].lower(), parts[1].lstrip("*").strip()
        ok_path, f_path, msg = _is_safe_rel_path(evidence_dir, rel_name)
        if not ok_path or f_path is None:
            errors.append(msg)
            continue
        low = rel_name.lower()
        if low in seen_lower:
            errors.append(f"Duplicate/colliding path in SHA256SUMS.txt: {rel_name}")
            continue
        seen_lower.add(low)
        if not f_path.exists():
            errors.append(f"SHA256SUMS references missing file: {rel_name}")
            continue
        actual_hash = sha256_file(f_path)
        if actual_hash != expected_hash:
            errors.append(f"Checksum mismatch for {rel_name}: expected {expected_hash}, got {actual_hash}")
        hashed_files[rel_name] = actual_hash

    # 4. Gate completeness, SHA binding, evidence semantics & anti-self-attestation
    junit_case_sets: List[Tuple[str, Set[str]]] = []
    for gid, meta in cat_ids.items():
        if gid not in res_map:
            errors.append(f"Missing gate result for {gid}")
            continue
        row = res_map[gid]
        st = row.get("status")
        if st not in VALID_STATUSES:
            errors.append(f"Invalid status '{st}' for {gid}")
        if st == "PASS_EXECUTED":
            row_sha = str(row.get("candidate_sha", "")).strip().lower()
            if not row_sha or row_sha != cand_sha:
                errors.append(f"Gate {gid} PASS_EXECUTED must explicitly match candidate_sha ({row_sha!r} != {cand_sha!r}).")
            ev_files = row.get("evidence_files") or []
            if not ev_files:
                errors.append(f"Gate {gid} marked PASS_EXECUTED without evidence_files.")
            # Reject T48 self-attestation via gate_results.json alone
            if gid == "T48" and all(Path(f).name == "gate_results.json" for f in ev_files):
                errors.append("Gate T48 cannot self-attest solely via gate_results.json; independent review log required.")
            # Reject T23 claiming E2E PASS solely via checkpoint.json
            if gid == "T23" and all(Path(f).name == "checkpoint.json" for f in ev_files):
                errors.append("Gate T23 cannot claim E2E PASS solely via checkpoint.json; Playwright/browser report required.")

            if gid in GATE_REQUIRED_EVIDENCE_HINTS:
                allowed_exts = GATE_REQUIRED_EVIDENCE_HINTS[gid]
                if not any(Path(rel).suffix.lower() in allowed_exts for rel in ev_files):
                    errors.append(f"Gate {gid} lacks required raw artifact type {allowed_exts}: got {ev_files}")

            for rel in ev_files:
                ok_path, target, msg = _is_safe_rel_path(evidence_dir, rel)
                if not ok_path or target is None:
                    errors.append(f"Gate {gid}: {msg}")
                    continue
                if not target.exists():
                    errors.append(f"Gate {gid} references missing evidence file: {rel}")
                    continue
                if target.stat().st_size == 0:
                    errors.append(f"Gate {gid} references empty 0-byte evidence file: {rel}")
                    continue
                if rel != "SHA256SUMS.txt" and rel not in hashed_files:
                    errors.append(f"Gate {gid} references unhashed evidence file not in SHA256SUMS.txt: {rel}")
                if target.suffix.lower() == ".xml" and "junit" in target.name.lower():
                    j_ok, j_err, cases = _parse_junit_xml(target)
                    if not j_ok:
                        errors.append(f"Gate {gid}: {j_err}")
                    else:
                        junit_case_sets.append((rel, cases))
                if target.suffix.lower() == ".csv" and "responsive" in target.name.lower():
                    r_ok, r_err = _validate_responsive_csv(target)
                    if not r_ok:
                        errors.append(f"Gate {gid}: {r_err}")
        elif st == "N/A_WITH_EVIDENCE":
            if not row.get("note") or not (row.get("evidence_files") or []):
                errors.append(f"Gate {gid} N/A_WITH_EVIDENCE requires both note and evidence_files.")

        if strict_all_done:
            # Lock mandatory policy independently of mutable catalog flags for core PC/VPS gates
            is_mandatory = True if gid in REQUIRED_CORE_GATE_IDS else bool(meta.get("mandatory_in_scope", True))
            if scope == "pc" and gid in {"T40", "T47"}:
                is_mandatory = False
            elif scope == "vps-preparation" and gid == "T47":
                is_mandatory = False
            elif scope == "all" and gid == "T47":
                is_mandatory = False
            if is_mandatory and st not in {"PASS_EXECUTED", "N/A_WITH_EVIDENCE"}:
                errors.append(f"Strict ({scope}): mandatory gate {gid} is {st} (not PASS_EXECUTED).")

    # Compare JUnit run1 vs run2 testcase inventories if both present
    if len(junit_case_sets) >= 2:
        base_name, base_cases = junit_case_sets[0]
        for other_name, other_cases in junit_case_sets[1:]:
            if other_cases != base_cases:
                errors.append(
                    f"JUnit testcase inventory mismatch between {base_name} ({len(base_cases)}) and {other_name} ({len(other_cases)})."
                )

    # 5. Verdict honesty check
    verdict = results.get("overall_verdict", "")
    if verdict == "ALL_IN_SCOPE_DONE":
        for gid, meta in cat_ids.items():
            if gid == "T47":
                continue
            if gid in REQUIRED_CORE_GATE_IDS or meta.get("mandatory_in_scope", True):
                st = res_map.get(gid, {}).get("status")
                if st not in {"PASS_EXECUTED", "N/A_WITH_EVIDENCE"}:
                    errors.append(f"Dishonest ALL_IN_SCOPE_DONE verdict while gate {gid} is {st}.")

    # 6. Secret / PII leak scan
    for f_path in sorted(evidence_dir.rglob("*")):
        if not f_path.is_file() or f_path.is_symlink() or f_path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".zip", ".gz"}:
            continue
        try:
            txt = f_path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for pat in SECRET_PATTERNS:
            if pat.search(txt):
                errors.append(f"Potential secret/token leak detected in {f_path.relative_to(evidence_dir)}")
                break

    return len(errors) == 0, errors


def _make_sample_junit(names: List[str], fail_first: bool = False) -> str:
    items = []
    for i, n in enumerate(names):
        if fail_first and i == 0:
            items.append(f'<testcase classname="tests.sample" name="{n}"><failure message="boom"/></testcase>')
        else:
            items.append(f'<testcase classname="tests.sample" name="{n}"/>')
    f_cnt = 1 if fail_first else 0
    return f'<testsuite tests="{len(names)}" failures="{f_cnt}" errors="0" skipped="0">' + "".join(items) + "</testsuite>"


def run_negative_self_tests() -> bool:
    """Comprehensive V3 positive & negative anti-tamper tests (V12-08)."""
    sha40 = "3698de016f5a0839a5462c5d5e9b9671c7c51a40"
    with tempfile.TemporaryDirectory(prefix="kynang_ev_v3_selftest_") as td:
        root = Path(td)
        junit_ok = root / "pytest_junit_run1.xml"
        junit_ok.write_text(_make_sample_junit(["test_alpha", "test_beta"]), encoding="utf-8")
        review_log = root / "independent_review.md"
        review_log.write_text("# Independent Acceptance Review\nVerified cleanly.\n", encoding="utf-8")

        cat = {"gates": [{"id": "T04", "mandatory_in_scope": True}, {"id": "T48", "mandatory_in_scope": True}]}
        res = {
            "candidate_sha": sha40,
            "overall_verdict": "ALL_IN_SCOPE_DONE",
            "gates": [
                {"id": "T04", "status": "PASS_EXECUTED", "candidate_sha": sha40, "evidence_files": ["pytest_junit_run1.xml"]},
                {"id": "T48", "status": "PASS_EXECUTED", "candidate_sha": sha40, "evidence_files": ["independent_review.md"]},
            ],
        }
        (root / "gate_catalog.json").write_text(json.dumps(cat), encoding="utf-8")
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")
        sums = (
            f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n"
            f"{sha256_file(review_log)}  independent_review.md\n"
        )
        (root / "SHA256SUMS.txt").write_text(sums, encoding="utf-8")

        # 0. Positive valid miniature pack must PASS
        ok, errs = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert ok, f"Valid miniature pack failed: {errs}"

        # 1. Empty <testsuite tests="10"/> without real <testcase> elements MUST FAIL
        junit_ok.write_text('<testsuite tests="10" failures="0" errors="0" skipped="0"></testsuite>', encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(
            f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n{sha256_file(review_log)}  independent_review.md\n",
            encoding="utf-8",
        )
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert not ok, "Must reject empty <testsuite tests='10'/> without <testcase> elements"

        # 2. Actual <failure> element while declared failures="0" MUST FAIL
        junit_ok.write_text(
            '<testsuite tests="1" failures="0" errors="0" skipped="0"><testcase classname="t" name="a"><failure/></testcase></testsuite>',
            encoding="utf-8",
        )
        (root / "SHA256SUMS.txt").write_text(
            f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n{sha256_file(review_log)}  independent_review.md\n",
            encoding="utf-8",
        )
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert not ok, "Must reject hidden <failure> when declared failures=0"

        # 3. Duplicate testcase ID MUST FAIL
        junit_ok.write_text(_make_sample_junit(["test_dup", "test_dup"]), encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(
            f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n{sha256_file(review_log)}  independent_review.md\n",
            encoding="utf-8",
        )
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert not ok, "Must reject duplicate testcase IDs"

        # Restore clean JUnit
        junit_ok.write_text(_make_sample_junit(["test_alpha", "test_beta"]), encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(
            f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n{sha256_file(review_log)}  independent_review.md\n",
            encoding="utf-8",
        )

        # 4. T48 self-attestation via gate_results.json MUST FAIL
        res_self = json.loads(json.dumps(res))
        res_self["gates"][1]["evidence_files"] = ["gate_results.json"]
        (root / "gate_results.json").write_text(json.dumps(res_self), encoding="utf-8")
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert not ok, "Must reject T48 self-attestation via gate_results.json"
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")

        # 5. Missing core gates when enforce_full_catalog=True MUST FAIL
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=True)
        assert not ok, "Must reject truncated gate_catalog.json missing core T01..T48 IDs"

        # 6. Stale expected SHA MUST FAIL
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha="a" * 40, enforce_full_catalog=False)
        assert not ok, "Must reject mismatched expected source SHA"

        # 7. Path traversal MUST FAIL
        (root / "SHA256SUMS.txt").write_text(f"{'0'*64}  ../escape.txt\n", encoding="utf-8")
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert not ok, "Must reject path traversal in SHA256SUMS.txt"

        # 8. Secret leak MUST FAIL
        (root / "SHA256SUMS.txt").write_text(
            f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n{sha256_file(review_log)}  independent_review.md\n",
            encoding="utf-8",
        )
        (root / "leak.log").write_text("JWT_SECRET=SuperSecretProductionValue999999\n", encoding="utf-8")
        ok, _ = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40, enforce_full_catalog=False)
        assert not ok, "Must reject secret leak in evidence directory"

    print("[SELF-TEST V3] All positive & negative anti-tamper evidence verifier tests PASSED.")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Strict Release Evidence Verifier V3")
    parser.add_argument("--evidence-dir", default="ai-skill-gap-system/docs/evidence/v12")
    parser.add_argument("--verify-pack", action="store_true", help="Structural, checksum & semantic pack verification")
    parser.add_argument("--strict-all-done", action="store_true", help="Require all mandatory gates in scope PASS_EXECUTED")
    parser.add_argument("--scope", choices=["all", "pc", "vps-preparation"], default="all")
    parser.add_argument("--expected-source-sha", default="", help="Expected full 40-hex Git source SHA")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        return 0 if run_negative_self_tests() else 1

    ok, errs = verify_evidence_dir(
        Path(args.evidence_dir),
        strict_all_done=args.strict_all_done,
        expected_source_sha=args.expected_source_sha,
        scope=args.scope,
        enforce_full_catalog=True,
    )
    mode = f"STRICT({args.scope})" if args.strict_all_done else "PACK"
    if ok:
        print(f"[VERIFIER V3 {mode}] PASS: {args.evidence_dir}")
        return 0
    print(f"[VERIFIER V3 {mode}] FAIL ({len(errs)} issues):")
    for e in errs:
        print(f"  - {e}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
