"""Capture existing aggregate analytics using GET only; no SQL or write APIs."""
import concurrent.futures
import argparse
import json
from pathlib import Path
import urllib.parse
import urllib.request

PERIODS = ['2025_ALL'] + [f'2025_Q{q}' for q in range(1, 5)] + ['2026_ALL'] + [f'2026_Q{q}' for q in range(1, 5)]


def read(scope):
    period, location = scope
    query = urllib.parse.urlencode({'period': period, 'location_id': location, 'skill_type': 'ALL'})
    with urllib.request.urlopen('http://127.0.0.1:8000/api/dashboard/analytics?' + query, timeout=45) as response:
        return period + '|' + location, json.load(response)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', default='outputs/dashboard_bar_orientation_fix/api_readonly.json')
    args = parser.parse_args()
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        data = dict(pool.map(read, [(p, loc) for p in PERIODS for loc in ['all', 'HN']]))
    Path(args.output).write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({'responses_saved': len(data), 'periods': PERIODS, 'locations': ['all', 'HN']}))
