"""Compare the actual browser-recorded table text with saved live API payloads."""
import re,sys
import q3_2026_skill_deployment as q

def main(before=False):
 ui=q.read('dashboard_annual_before_q3_ui.json' if before else 'dashboard_after_q3_ui.json')
 api=q.read('api_annual_fix_before_q3.json' if before else 'api_after_q3.json')
 names={'IT & Công nghệ':'IT','Du lịch & Khách sạn':'tourism','Logistics & XNK':'logistics','Kinh tế & Tài chính':'economics'};checks=[]
 for c in ui:
  ind=names[c['industry']];typ='HARD' if 'HARD' in c['kind'] else 'TOOL';expected=api[c['period']+'|'+ind+'|'+typ+'|all']['all_skills']
  actual={}
  for raw in c['rows']:
   s=re.sub(r'\s+',' ',raw).strip();m=re.match(r'^(?:🥇|🥈|🥉|\d+)\s+(.+?)\s+(HARD|TOOL)\s*·',s);assert m,s[:100]
   name=m[1];assert name not in actual;actual[name]=s
  assert len(actual)==len(expected),(ind,typ,len(actual),len(expected))
  for r in expected:
   s=actual[r['skill']];m=re.findall(r'(\d+(?:\.\d+)?)%\s*(\d+)\s*/\s*(\d+)\s*(?:JD|CV)',s);assert len(m)==2,(r['skill'],s)
   assert tuple(map(float,m[0]))==(r['demand'],r['demand_count'],r['demand_denom']),(r,s)
   assert tuple(map(float,m[1]))==(r['supply'],r['supply_count'],r['supply_denom']),(r,s)
   assert f"{abs(r['gap']):.1f} điểm %" in s,(r['skill'],r['gap'],s)
   checks.append({'period':c['period'],'industry':ind,'type':typ,'skill_id':r['skill_id'],'passed':True})
 q.write('dashboard_annual_before_q3_ui_verified.json' if before else 'dashboard_after_q3_ui_verified.json',{'passed':True,'rows':len(checks),'combinations':len(ui),'checks':checks})
 print('UI/API verified',len(checks),'rows',len(ui),'combinations')

if __name__=='__main__':main('--before' in sys.argv)
