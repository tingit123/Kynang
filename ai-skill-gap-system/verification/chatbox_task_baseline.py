"""Capture/verify protected code; SELECT-only data checks are separate."""
import json,hashlib,re,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/chatbox_cv_employer_matching'
def digest(b):return hashlib.sha256(b).hexdigest()
def protected():
    names=['backend/core-api-backend/src/routers/cv_analyzer.py','backend/core-api-backend/src/services/cv_original.py','backend/core-api-backend/src/services/evidence_matcher.py','backend/core-api-backend/src/services/observed_analytics.py','backend/core-api-backend/src/services/live_cv_matching.py','frontend/admin-web-dashboard/src/ai-chat-prompts.js']
    result={n:digest((ROOT/n).read_bytes()) for n in names}
    s=(ROOT/'frontend/admin-web-dashboard/index.html').read_bytes()
    # Only these two Chatbox ranges and one new script include may change.
    js_marker=b'let aiChatboxState =' if b'let aiChatboxState =' in s else b'// Chatbox state and upload logic live in /src/chatbox-cv.js.'
    start=s.index(js_marker);end=s.index(b'function toggleAIChatMicrophone()',start)
    result['microphone_function']=digest(s[end:s.index(b'    // ',end)])
    s=s[:start]+b'CHATBOX_LOGIC'+s[end:]
    html_marker=b'    <!-- Context Indicator Subbar -->' if b'    <!-- Context Indicator Subbar -->' in s else b'    <!-- Chatbox conversation and compact CV composer only -->'
    start=s.index(html_marker);end=s.index(b'  <style>',start)
    s=s[:start]+b'CHATBOX_COMPOSER'+s[end:]
    s=re.sub(br'  <script src="/src/chatbox-cv.js[^\"]*" defer></script>\r?\n',b'',s)
    result['all_html_outside_allowed_chatbox_ranges']=digest(s)
    return result
def main():
    OUT.mkdir(exist_ok=True)
    if '--verify' in sys.argv:
        baseline=json.loads((OUT/'protected_baseline.json').read_text(encoding='utf8'));actual=protected()
        checks={k:actual.get(k)==v for k,v in baseline.items()}
        (OUT/'protected_verification.json').write_text(json.dumps(checks,indent=2),encoding='utf8')
        print(json.dumps(checks));assert all(checks.values());return
    p=OUT/'protected_baseline.json';assert not p.exists(),'Never overwrite baseline'
    p.write_text(json.dumps(protected(),indent=2),encoding='utf8')
    files=['frontend/admin-web-dashboard/index.html','backend/core-api-backend/src/routers/insights.py']
    for f in files:(OUT/(Path(f).name+'.before')).write_bytes((ROOT/f).read_bytes())
    (OUT/'git_status_before.txt').write_bytes(subprocess.check_output(['git','status','--short'],cwd=ROOT))
    print('Protected file/HTML baseline captured')
if __name__=='__main__':main()
