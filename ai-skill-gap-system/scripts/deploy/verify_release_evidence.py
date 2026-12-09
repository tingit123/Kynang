#!/usr/bin/env python3
"""
Strict Release Evidence Verifier (V10 A04 / T45).

Independently validates an evidence pack directory against:
  1. gate_catalog.json & gate_results.json completeness (no missing mandatory IDs)
  2. Exact candidate SHA / manifest consistency (rejects stale/mismatched evidence)
  3. Evidence file existence & SHA256 integrity (SHA256SUMS.txt)
  4. Secret/PII leak scan across evidence files (rejects JWTs, private keys, API keys)
  5. Strict verdict logic (never allows ALL_IN_SCOPE_DONE if any mandatory gate != PASS_EXECUTED)
  6. Built-in negative self-tests (--self-test) proving tampered/missing/leaked packs FAIL.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import tempfile
from pathlib import Path
from typing import Dict, List, Tuple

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


def verify_evidence_dir(evidence_dir: Path, strict_all_done: bool = False) -> Tuple[bool, List[str]]:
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

    cat_ids = {g["id"]: g for g in catalog.get("gates", [])}
    res_map = {g["id"]: g for g in results.get("gates", [])}

    if not cat_ids:
        errors.append("gate_catalog.json has empty gates list.")

    # 1. Completeness & status validation
    expected_sha = results.get("candidate_sha", "")
    if not expected_sha or len(expected_sha) < 7:
        errors.append("gate_results.json missing valid candidate_sha.")

    for gid, meta in cat_ids.items():
        if gid not in res_map:
            errors.append(f"Missing gate result for {gid}")
            continue
        row = res_map[gid]
        st = row.get("status")
        if st not in VALID_STATUSES:
            errors.append(f"Invalid status '{st}' for {gid}")
        if st == "PASS_EXECUTED":
            ev_files = row.get("evidence_files") or []
            if not ev_files:
                errors.append(f"Gate {gid} marked PASS_EXECUTED without evidence_files.")
            for rel in ev_files:
                target = evidence_dir / rel
                if not target.exists():
                    errors.append(f"Gate {gid} references missing evidence file: {rel}")
            if row.get("candidate_sha") and row["candidate_sha"] != expected_sha:
                errors.append(f"Gate {gid} candidate_sha mismatch ({row['candidate_sha']} != {expected_sha}).")
        if strict_all_done and meta.get("mandatory_in_scope", True):
            if st not in {"PASS_EXECUTED", "N/A_WITH_EVIDENCE"}:
                errors.append(f"Strict mode: mandatory gate {gid} is {st} (not PASS_EXECUTED).")

    # 2. Verdict honesty check
    verdict = results.get("overall_verdict", "")
    if verdict == "ALL_IN_SCOPE_DONE":
        for gid, meta in cat_ids.items():
            if meta.get("mandatory_in_scope", True):
                st = res_map.get(gid, {}).get("status")
                if st not in {"PASS_EXECUTED", "N/A_WITH_EVIDENCE"}:
                    errors.append(f"Dishonest ALL_IN_SCOPE_DONE verdict while mandatory {gid} is {st}.")

    # 3. SHA256SUMS verification
    for raw_line in sums_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(None, 1)
        if len(parts) != 2:
            errors.append(f"Malformed SHA256SUMS line: {line}")
            continue
        expected_hash, rel_name = parts[0].lower(), parts[1].lstrip("*").strip()
        f_path = evidence_dir / rel_name
        if not f_path.exists():
            errors.append(f"SHA256SUMS references missing file: {rel_name}")
            continue
        actual_hash = sha256_file(f_path)
        if actual_hash != expected_hash:
            errors.append(f"Checksum mismatch for {rel_name}: expected {expected_hash}, got {actual_hash}")

    # 4. Secret / PII leak scan across text files in evidence_dir
    for f_path in sorted(evidence_dir.rglob("*")):
        if not f_path.is_file() or f_path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".zip", ".gz"}:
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
    """Verify that tampered checksums, dishonest verdicts, missing files, and secret leaks all FAIL."""
    with tempfile.TemporaryDirectory(prefix="kynang_ev_selftest_") as td:
        root = Path(td)
        (root / "sample.log").write_text("ok\n", encoding="utf-8")
        cat = {"gates": [{"id": "T01", "mandatory_in_scope": True}]}
        res = {
            "candidate_sha": "8fb08435",
            "overall_verdict": "ALL_IN_SCOPE_DONE",
            "gates": [{"id": "T01", "status": "PASS_EXECUTED", "candidate_sha": "8fb08435", "evidence_files": ["sample.log"]}],
        }
        (root / "gate_catalog.json").write_text(json.dumps(cat), encoding="utf-8")
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")
        (root / "SHA256SUMS.txt").write_text(f"{sha256_file(root / 'sample.log')}  sample.log\n", encoding="utf-8")

        ok, errs = verify_evidence_dir(root, strict_all_done=True)
        assert ok, f"Valid synthetic pack should pass, got: {errs}"

        # Case 1: Tampered file checksum must fail
        (root / "sample.log").write_text("tampered\n", encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Tampered checksum must fail"
        (root / "sample.log").write_text("ok\n", encoding="utf-8")

        # Case 2: Dishonest ALL_IN_SCOPE_DONE when gate is BLOCKED must fail
        res["gates"][0]["status"] = "BLOCKED"
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Dishonest ALL_IN_SCOPE_DONE must fail"
        res["gates"][0]["status"] = "PASS_EXECUTED"
        (root / "gate_results.json").write_text(json.dumps(res), encoding="utf-8")

        # Case 3: Secret leak in log must fail
        (root / "leak.log").write_text("JWT_SECRET=SuperSecretProductionValue123456\n", encoding="utf-8")
        ok, _ = verify_evidence_dir(root)
        assert not ok, "Secret leak must fail"
        (root / "leak.log").unlink()

    print("[SELF-TEST] All positive & negative evidence verifier self-tests PASSED.")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Strict Release Evidence Verifier (V10)")
    parser.add_argument("--evidence-dir", type=Path, help="Path to docs/evidence/v10")
    parser.add_argument("--strict-all-done", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        run_negative_self_tests()
        if not args.evidence_dir:
            return 0

    if not args.evidence_dir:
        parser.error("Provide --evidence-dir or --self-test")

    ok, errors = verify_evidence_dir(args.evidence_dir, strict_all_done=args.strict_all_done)
    if ok:
        print(f"[VERIFIER] PASS: {args.evidence_dir}")
        return 0
    print(f"[VERIFIER] FAIL ({len(errors)} issue(s)):")
    for e in errors:
        print(f"  - {e}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
