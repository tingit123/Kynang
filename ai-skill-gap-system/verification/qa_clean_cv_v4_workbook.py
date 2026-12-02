from pathlib import Path
import json,hashlib,math
from openpyxl import load_workbook
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v4'
def main():
 read=lambda n:json.loads((OUT/n).read_text(encoding='utf8'));path=OUT/'SkillLed_LAB_Clean_CV_Q2_HARD_TOOL_2026_Review_v4.xlsx';wb=load_workbook(path,read_only=True,data_only=True);targets=read('targets_v4.json');checks=[]
 def ck(n,x):checks.append({'test':n,'passed':bool(x)});assert x,n
 ck('16 sheets',len(wb.sheetnames)==16)
 for typ in ['HARD','TOOL']:
  for group in ['TOP10','MIDDLE','BOTTOM10']:
   ts=[t for t in targets if t['type']==typ and t['group']==group];name=typ+'_'+group;rs=[r for r in wb[name].iter_rows(min_row=5,max_col=21,values_only=True) if r[0] is not None];ck('Số dòng '+name,len(rs)==len(ts))
   for r,t in zip(rs,ts):
    label=name+'/'+str(t['industry_id'])+'/'+str(t['skill_id']);ck('Canonical/hạng '+label,(r[0],r[1],r[2],r[4],r[6])==(t['skill'],t['type'],t['industry'],t['rank'],t['skill_id']))
    sc,n=t['supply_count'],t['cv_denom'];ex={7:t['demand_count']/t['jp_denom'],8:sc/n,9:(sc+t['min_links'])/n,10:(sc+t['max_links'])/n,11:(sc+t['verified_selected'])/n,12:(sc+t['verified_selected']+t['simulated_links'])/n}
    ck('Công thức tỷ lệ '+label,all(isinstance(r[i],(int,float)) and math.isclose(r[i],v,abs_tol=1e-10) for i,v in ex.items()))
 for sheet,count in [('500 CV Q2',500),('Kich ban CV',1550),('Lien ket da co',789),('Bang chung sach',791),('CV bao ve',20),('Kiem thu',5507)]:
  rs=[r for r in wb[sheet].iter_rows(min_row=5,max_col=1,values_only=True) if r[0] is not None];ck('Dữ liệu lưu '+sheet,len(rs)==count)
 errors=[]
 for s in wb:
  for row in s.iter_rows():
   errors.extend(s.title+'!'+c.coordinate for c in row if c.data_type=='e')
 ck('Không có lỗi ô Excel',not errors)
 source=json.loads((ROOT/'backend/core-api-backend/src/crawler_bundle/bundle_to_main_project/database/clean_resumes_500.json').read_text(encoding='utf8'))
 ck('Đã bao phủ nhãn HARD/SOFT trong file sạch',all(set(cv.get('hard_skills',[])+cv.get('soft_skills',[]))<=set(cv.get('skills',[])+[x['skill_name'] for x in cv.get('skills_detail',[])]) for cv in source))
 result={'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'workbook_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'checks':checks};(OUT/'workbook_qa.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps({k:v for k,v in result.items() if k!='checks'}))
 names=[path.name,'workers_q2_inventory.csv','targets_v4.csv','verified_cv_links.csv','simulated_cv_links.csv','proposed_cv_SQL_REVIEW_ONLY.sql','rollback_cv_SQL_REVIEW_ONLY.sql','snapshot_manifest.json','cleaned_mapping.json','tests_v4.json','workbook_qa.json','BAO_CAO_V4.md']
 package={'status':'PENDING APPROVAL — review only','production_cv_links':0,'simulation_links':1550,'raw_fk_required':False,'production_approval_requested':False,'policy':'Nghiệm thu báo cáo/kịch bản không cho phép ghi mô phỏng vào worker_skills; gói JP V3 vẫn chờ duyệt riêng','files_sha256':{n:hashlib.sha256((OUT/n).read_bytes()).hexdigest() for n in names}}
 (OUT/'review_package.json').write_text(json.dumps(package,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':main()
