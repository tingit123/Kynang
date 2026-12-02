from pathlib import Path
import json,hashlib,math
from openpyxl import load_workbook
ROOT=Path(__file__).resolve().parents[1];out=ROOT/'outputs/source_verified_hard_tool_20261128_v3'
def main():
 read=lambda n:json.loads((out/n).read_text(encoding='utf8'));path=out/'SkillLed_LAB_Source_Verified_HARD_TOOL_2026_Review_v3.xlsx';w=load_workbook(path,read_only=True,data_only=True);targets=read('targets_v3.json');checks=[]
 def ck(n,x):checks.append({'test':n,'passed':bool(x)});assert x,n
 ck('22 worksheets',len(w.sheetnames)==22)
 for typ in ['HARD','TOOL']:
  for group in ['TOP10','MIDDLE','BOTTOM10']:
   name=typ+'_'+group;ts=[t for t in targets if t['type']==typ and t['group']==group];rs=[r for r in w[name].iter_rows(min_row=5,max_col=26,values_only=True) if r[0] is not None];ck(name+' counts',len(rs)==len(ts))
   for r,t in zip(rs,ts):
    label=name+'/'+str(t['industry'])+'/'+t['period']+'/'+str(t['skill_id']);ck(label+' identity',(r[1],r[2],r[3],r[4],r[6])==(t['type'],t['industry_name'],t['period'],t['rank'],t['skill_id']))
    a,b,n,m=t['demand_count'],t['supply_count'],t['jp_denom'],t['cv_denom'];exp={7:a/n,8:(a+t['jp_min_links'])/n,9:(a+t['jp_max_links'])/n,10:(a+t['jp_proposed'])/n,11:b/m,12:(b+t['cv_min_links'])/m,13:(b+t['cv_max_links'])/m,14:b/m};ck(label+' cached formulas',all(isinstance(r[i],(int,float)) and math.isclose(r[i],v,abs_tol=1e-10) for i,v in exp.items()))
 for sheet,n in [('Bang chung JP',483),('SQL cho duyet',471),('20 JP toan nam',20),('Kiem thu',1615),('Kiem tra doc lap',1203)]:
  rows=[r for r in w[sheet].iter_rows(min_row=5,max_col=1,values_only=True) if r[0] is not None];ck(sheet+' saved count',len(rows)==n)
 errors=[]
 for s in w:
  for row in s.iter_rows():
   errors.extend(s.title+'!'+x.coordinate+':'+str(x.value) for x in row if x.data_type=='e')
 ck('No Excel error cells',not errors)
 v2=ROOT/'outputs/hard_tool_review_20261128/SkillLed_LAB_HARD_TOOL_2026_Review_v2.xlsx';oldref=json.loads((v2.parent/'workbook_qa.json').read_text(encoding='utf8'));ck('V2 unchanged',hashlib.sha256(v2.read_bytes()).hexdigest()==oldref['workbook_sha256'])
 ref=json.loads((ROOT/'outputs/hard_tool_review_20261128/original_workbook_reference.json').read_text(encoding='utf8'));ck('V1 unchanged',hashlib.sha256(Path(ref['original_workbook']).read_bytes()).hexdigest()==ref['sha256'])
 result={'status':'PENDING APPROVAL','passed':len(checks),'failed':0,'workbook_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'checks':checks};(out/'workbook_qa.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps({k:v for k,v in result.items() if k!='checks'}))
 # Final receipt binds the final workbook, report and all prepared transaction artifacts.
 package=read('approval_package.json')
 for filename in [path.name,'workbook_qa.json','BAO_CAO_V3.md','whitelist_type_review.json']:
  package['package_sha256'][filename]=hashlib.sha256((out/filename).read_bytes()).hexdigest()
 (out/'approval_package.json').write_text(json.dumps(package,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':main()
