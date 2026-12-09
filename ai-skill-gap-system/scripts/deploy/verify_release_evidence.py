#!/usr/bin/env python3
"""
Strict Release Evidence Verifier V2 (V11 F11-04 / V11-09).

Modes:
  --verify-pack          : Validates structural integrity, checksums, duplicate IDs,
                           path safety, JUnit XML semantics, and secret redaction.
  --strict-all-done      : Additionally requires ALL mandatory gates in scope to be PASS_EXECUTED.
  --scope all|pc|vps-preparation : Scope filter for independent verdicts.
  --expected-source-sha  : Exact 40-hex Git source SHA to verify against gate_results.json.
  --self-test            : Runs comprehensive positive & negative tamper/bypass tests.
"""
from __future__ import annotations

import argparse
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


def _parse_junit_xml(path: Path) -> Tuple[bool, str]:
    try:
        tree = ET.parse(path)
        root = tree.getroot()
    except Exception as exc:
        return False, f"Invalid JUnit XML {path.name}: {exc}"
    suites = [root] if root.tag == "testsuite" else list(root.findall("testsuite"))
    if not suites:
        return False, f"JUnit XML {path.name} contains no <testsuite>."
    total_tests = sum(int(s.attrib.get("tests", 0)) for s in suites)
    total_fail = sum(int(s.attrib.get("failures", 0)) for s in suites)
    total_err = sum(int(s.attrib.get("errors", 0)) for s in suites)
    total_skip = sum(int(s.attrib.get("skipped", 0)) for s in suites)
    if total_tests <= 0:
        return False, f"JUnit XML {path.name} has 0 tests."
    if total_fail > 0 or total_err > 0 or total_skip > 0:
        return False, f"JUnit XML {path.name} not clean: tests={total_tests}, failures={total_fail}, errors={total_err}, skipped={total_skip}"
    return True, ""


def verify_evidence_dir(
    evidence_dir: Path,
    strict_all_done: bool = False,
    expected_source_sha: str = "",
    scope: str = "all",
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

    # 1. Duplicate ID detection (never allow silent dict overwrite)
    cat_ids: Dict[str, dict] = {}
    for g in catalog.get("gates", []):
        gid = g.get("id")
        if not gid:
            errors.append("Catalog entry missing id.")
            continue
        if gid in cat_ids:
            errors.append(f"Duplicate gate id in gate_catalog.json: {gid}")
        cat_ids[gid] = g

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

    # 4. Gate completeness, SHA binding, evidence existence, checksum coverage & JUnit semantics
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
            for rel in ev_files:
                ok_path, target, msg = _is_safe_rel_path(evidence_dir, rel)
                if not ok_path or target is None:
                    errors.append(f"Gate {gid}: {msg}")
                    continue
                if not target.exists():
                    errors.append(f"Gate {gid} references missing evidence file: {rel}")
                    continue
                if rel != "SHA256SUMS.txt" and rel not in hashed_files:
                    errors.append(f"Gate {gid} references unhashed evidence file not in SHA256SUMS.txt: {rel}")
                if target.suffix.lower() == ".xml" and "junit" in target.name.lower():
                    j_ok, j_err = _parse_junit_xml(target)
                    if not j_ok:
                        errors.append(f"Gate {gid}: {j_err}")
        elif st == "N/A_WITH_EVIDENCE":
            if not row.get("note") or not (row.get("evidence_files") or []):
                errors.append(f"Gate {gid} N/A_WITH_EVIDENCE requires both note and evidence_files.")

        if strict_all_done:
            is_mandatory = bool(meta.get("mandatory_in_scope", True))
            if scope == "pc" and gid in {"T40", "T47"}:
                is_mandatory = False
            elif scope == "vps-preparation" and gid == "T40":
                is_mandatory = True
            if is_mandatory and st not in {"PASS_EXECUTED", "N/A_WITH_EVIDENCE"}:
                errors.append(f"Strict ({scope}): mandatory gate {gid} is {st} (not PASS_EXECUTED).")

    # 5. Verdict honesty check
    verdict = results.get("overall_verdict", "")
    if verdict == "ALL_IN_SCOPE_DONE":
        for gid, meta in cat_ids.items():
            if meta.get("mandatory_in_scope", True) or gid == "T40":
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


def run_negative_self_tests() -> bool:
    """Comprehensive positive & negative tests (V11-09)."""
    sha40 = "3698de016f5a0839a5462c5d5e9b9671c7c51a40"
    with tempfile.TemporaryDirectory(prefix="kynang_ev_v2_selftest_") as td:
        root = Path(td)
        junit_ok = root / "pytest_junit_run1.xml"
        junit_ok.write_text('<testsuite tests="10" failures="0" errors="0" skipped="0"></testsuite>', encoding="utf-8")
        cat = {"gates": [{"id": "T01", "mandatory_in_scope": True}]}
        res = {
            "candidate_sha": sha40,
            "overall_verdict": "ALL_IN_SCOPE_DONE",
            "gates": [{"id": "T01", "status": "PASS_EXECUTED", "candidate_sha": sha40, "evidence_files": ["pytest_junit_run1.xml"]}],
        }
        (root / "gate_catalog.json").write_text(json.dumps(cat), encoding="utf-8")
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n", encoding="utf-8")

        ok, errs = verify_evidence_dir(root, strict_all_done=True, expected_source_sha=sha40)
        assert ok, f"Valid V2 pack should pass, got: {errs}"

        # 1. Wrong expected_source_sha must fail
        ok, _ = verify_evidence_dir(root, expected_source_sha="0" * 40)
        assert not ok, "Stale expected_source_sha must fail"

        # 2. Missing row candidate_sha must fail
        res["gates"][0]["candidate_sha"] = ""
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Missing row candidate_sha must fail"
        res["gates"][0]["candidate_sha"] = sha40
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")

        # 3. Duplicate gate ID in catalog must fail
        (root / "gate_catalog.json").write_text(json.dumps({"gates": [{"id": "T01"}, {"id": "T01"}]}), encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Duplicate catalog ID must fail"
        (root / "gate_catalog.json").write_text(json.dumps(cat), encoding="utf-8")

        # 4. Path traversal in evidence_files must fail
        res["gates"][0]["evidence_files"] = ["../outside.txt"]
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Path traversal must fail"
        res["gates"][0]["evidence_files"] = ["pytest_junit_run1.xml"]
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")

        # 5. JUnit with skipped/failed tests must fail
        junit_ok.write_text('<testsuite tests="10" failures="0" errors="0" skipped="1"></testsuite>', encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n", encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "JUnit with skipped test must fail"
        junit_ok.write_text('<testsuite tests="10" failures="0" errors="0" skipped="0"></testsuite>', encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(f"{sha256_file(junit_ok)}  pytest_junit_run1.xml\n", encoding="utf-8")

        # 6. Secret leak must fail
        (root / "leak.log").write_text("JWT_SECRET=SuperSecretProductionValue123456\n", encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Secret leak must fail"
        (root / "leak.log").unlink()

    print("[SELF-TEST V2] All positive & negative evidence verifier tests PASSED.")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Strict Release Evidence Verifier V2 (V11)")
    parser.add_argument("--evidence-dir", type=Path, help="Path to docs/evidence/v11")
    parser.add_argument("--verify-pack", action="store_true", help="Validate structural & checksum integrity")
    parser.add_argument("--strict-all-done", action="store_true", help="Require all mandatory gates in scope PASS_EXECUTED")
    parser.add_argument("--scope", choices=["all", "pc", "vps-preparation"], default="all")
    parser.add_argument("--expected-source-sha", default="", help="Expected full 40-hex Git SHA")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        run_negative_self_tests()
        if not args.evidence_dir:
            return 0

    if not args.evidence_dir:
        parser.error("Provide --evidence-dir or --self-test")

    ok, errors = verify_evidence_dir(
        args.evidence_dir,
        strict_all_done=args.strict_all_done,
        expected_source_sha=args.expected_source_sha,
        scope=args.scope,
    )
    if ok:
        mode_lbl = f"STRICT({args.scope})" if args.strict_all_done else "PACK_INTEGRITY"
        print(f"[VERIFIER V2 {mode_lbl}] PASS: {args.evidence_dir}")
        return 0
    print(f"[VERIFIER V2] FAIL ({len(errors)} issue(s)):")
    for e in errors:
        print(f"  - {e}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
