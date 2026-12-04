import json,hashlib,math
from pathlib import Path
from openpyxl import load_workbook
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v5';OLD=ROOT/'outputs/clean_cv_q2_hard_tool_20261128_v4'
def main():
 read=lambda n:json.loads((OUT/n).read_text(encoding='utf8'));path=ROOT/'reports/SkillLed_LAB_Clean_CV_Q2_HARD_TOOL_2026_Review_v5.xlsx';wb=load_workbook(path,data_only=True,read_only=True);ts=read('targets_v5.json');checks=[]
 def ck(n,x):checks.append({'test':n,'passed':bool(x)});assert x,n
 ck('20 sheets Q2',len(wb.sheetnames)==20)
 for typ in ['HARD','TOOL']:
  for group in ['TOP10','MIDDLE','BOTTOM10']:
   rows=[r for r in wb[typ+'_'+group].iter_rows(min_row=5,max_col=21,values_only=True) if r[0] is not None];expected=[t for t in ts if t['type']==typ and t['group']==group];ck('Số dòng xếp hạng '+typ+group,len(rows)==len(expected))
   for r,t in zip(rows,expected):
    label=str(t['industry_id'])+'/'+str(t['skill_id']);ck('Giữ hạng/loại/Q2 '+label,(r[1],r[3],r[4],r[6])==(t['type'],'2026_Q2',t['rank'],t['skill_id']))
    n=t['cv_denom'];b=t['supply_count'];exp={8:b/n,9:(b+t['min_links'])/n,10:(b+t['max_links'])/n,11:(b+t['verified_selected'])/n,12:(b+t['verified_selected']+t['simulated_links'])/n};ck('Công thức Supply '+label,all(isinstance(r[i],(int,float)) and math.isclose(r[i],v,abs_tol=1e-10) for i,v in exp.items()))
    ck('Supply thật chưa tăng '+label,r[11]==r[8])
 for sheet,n in [('500 CV Q2',500),('Phan loai 1550',1550),('Muc tieu that chua dat',160),('Nhan sach bi loai',2),('CV bao ve',20),('Lien ket xac minh',0)]:
  rows=[r for r in wb[sheet].iter_rows(min_row=5,max_col=1,values_only=True) if r[0] is not None];ck('Danh sách lưu '+sheet,len(rows)==n)
 rows=[r for r in wb['Phan loai 1550'].iter_rows(min_row=5,max_col=13,values_only=True) if r[0] is not None];ck('1550 dòng không có quyền Production',all(r[7]=='SIMULATED_ADDITION' and r[12]=='NO' and not r[10] for r in rows))
 test=read('tests_v5.json');ck('Không PASS mục tiêu Supply thật',test['actual_supply_target_pass'] is False and all(t['actual_target_status']=='NOT_MET_FROM_CURRENT_EVIDENCE' for t in ts))
 errors=[]
 for s in wb:
  for row in s.iter_rows():errors.extend(s.title+'!'+c.coordinate for c in row if c.data_type=='e')
 ck('Không có lỗi ô Excel',not errors)
 for n,sha in json.loads((OLD/'review_package.json').read_text(encoding='utf8'))['files_sha256'].items():ck('V4 không đổi '+n,hashlib.sha256((OLD/n).read_bytes()).hexdigest()==sha)
 result={'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'actual_target_status':'NOT_MET_FROM_CURRENT_EVIDENCE','workbook_path':str(path),'workbook_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'checks':checks};(OUT/'workbook_qa.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
 names=['classified_1550.csv','verified_cv_links.csv','rejected_1550.csv','actual_target_progress.csv','proposed_cv_SQL_REVIEW_ONLY.sql','rollback_cv_SQL_REVIEW_ONLY.sql','reuse_v4_validation.json','tests_v5.json','workbook_qa.json','BAO_CAO_V5.md','pending_tasks.json']
 receipt={'status':'PENDING APPROVAL — nghiệm thu Q2','production_write_candidates':0,'simulation_links':1550,'actual_supply_target_pass':False,'scope':'2026_Q2 ONLY','v4_reused':True,'files_sha256':{n:hashlib.sha256((OUT/n).read_bytes()).hexdigest() for n in names},'workbook_path':str(path),'workbook_sha256':result['workbook_sha256']};(OUT/'review_package_v5.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps({k:v for k,v in result.items() if k!='checks'},ensure_ascii=False))
if __name__=='__main__':main()
