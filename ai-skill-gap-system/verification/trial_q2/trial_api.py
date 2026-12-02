"""Analytics-only read-only API for three isolated MySQL copies. No Production URL."""
import os,json
from pathlib import Path
from contextlib import contextmanager
from fastapi import FastAPI,HTTPException,Query,Request
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine,text
from sqlalchemy.engine import URL
from src.services.crawler_data_source import CrawlerDataSource
from src.services.observed_analytics import compute_observed_analytics
from src.services.employer_rankings import EmployerRankings

app=FastAPI(title='SkillLed LAB — Q2 isolated BASELINE / V3 V5 / JP TARGET')
class TargetConnection:
 def __init__(self,connection):self.connection=connection
 def execute(self,statement,*args,**kwargs):
  sql=str(statement)
  if "js.source='explicit'" in sql:
   assert sql.lstrip().upper().startswith('SELECT')
   statement=text(sql.replace("js.source='explicit'","(js.source='explicit' OR js.source='SCENARIO_SIMULATED_JP')"))
  return self.connection.execute(statement,*args,**kwargs)

class TargetSource(CrawlerDataSource):
 @contextmanager
 def connection(self):
  with self.engine.connect() as connection:yield TargetConnection(connection)

SOURCES={}
for mode,host in [('baseline','mysql-baseline'),('scenario','mysql-scenario'),('jp_target','mysql-jp-target')]:
 source=object.__new__(TargetSource if mode=='jp_target' else CrawlerDataSource)
 source.engine=create_engine(URL.create('mysql+pymysql',username='analytics_reader',password=os.environ['TRIAL_READER_PASSWORD'],host=host,port=3306,database='skill_intelligence',query={'charset':'utf8mb4'}),pool_pre_ping=True,pool_recycle=300,connect_args={'connect_timeout':10,'read_timeout':30})
 SOURCES[mode]=source

@app.middleware('http')
async def read_only(request:Request,call_next):
 if request.method not in ('GET','HEAD','OPTIONS'):
  return JSONResponse(status_code=405,content={'detail':'Môi trường Analytics cô lập chỉ cho phép đọc; không chạy pipeline hoặc sửa dữ liệu qua giao diện.'})
 response=await call_next(request)
 response.headers['Cache-Control']='no-store, max-age=0';response.headers['Pragma']='no-cache'
 return response
def scope(mode,period):
 if mode not in SOURCES:raise HTTPException(422,'trial_mode phải là baseline, scenario hoặc jp_target')
 if period!='2026_Q2':raise HTTPException(422,'Thử nghiệm chỉ cho Quý 2/2026; các kỳ khác chưa triển khai')
 return SOURCES[mode]
def metadata(mode):
 labels={'baseline':'BASELINE — DỮ LIỆU HIỆN TẠI (BẢN SAO CÔ LẬP)','scenario':'KỊCH BẢN GIẢ LẬP KỸ NĂNG CV — Q2/2026','jp_target':'KỊCH BẢN GIẢ LẬP KỸ NĂNG JP + CV — Q2/2026'}
 return {'mode':mode.upper(),'is_isolated':True,'period':'2026_Q2','simulation_label':labels[mode],'cv_skills_verified':mode=='baseline','jp_skills_verified':mode!='jp_target','production_modified':False}
@app.get('/health')
def health():return {'status':'healthy','read_only':True,'is_isolated':True}
@app.get('/api/auth/me')
def guest():raise HTTPException(401,'Analytics công khai — không đăng nhập tài khoản Production trong môi trường thử nghiệm')
@app.get('/api/dashboard/analytics')
@app.get('/api/dashboard')
def analytics(period:str='2026_Q2',location_id:str='all',industry:str|None=None,skill_type:str='ALL',trial_mode:str='baseline'):
 source=scope(trial_mode,period)
 try:data=compute_observed_analytics(source,period,location_id,industry,skill_type)
 except ValueError as e:raise HTTPException(422,str(e))
 data['trial']=metadata(trial_mode);data['provenance']=data['trial']['simulation_label']+' · '+data['provenance']
 if trial_mode=='scenario':
  data['status']='ISOLATED_SCENARIO';data['reporting_period']['source_type']='ISOLATED_V3_V5_SCENARIO'
  data['provenance']+=' · JP V3 có bằng chứng; Supply bao gồm SIMULATED_ADDITION chưa xác nhận từ ứng viên.'
 if trial_mode=='jp_target':
  data['status']='ISOLATED_JP_TARGET';data['reporting_period']['source_type']='ISOLATED_SIMULATED_JP_CV'
  data['filters']['extraction_source']='explicit + SCENARIO_SIMULATED_JP'
  data['provenance']=data['provenance'].replace('Demand chỉ dùng kỹ năng explicit.','Demand gồm explicit và SCENARIO_SIMULATED_JP; không phải nhu cầu tuyển dụng đã xác minh.')
  data['provenance']+=' · Supply V5 giữ nguyên SIMULATED_ADDITION, chưa được ứng viên xác nhận.'
 return data
@app.get('/api/dashboard/locations')
def locations(period:str='2026_Q2',trial_mode:str='baseline'):return scope(trial_mode,period).dashboard_locations(period)
@app.get('/api/dashboard/reporting-datasets')
@app.get('/api/dashboard/datasets')
@app.get('/api/dashboard/periods')
def periods():
 # Query Q2 only; do not compute other quarters merely to render the period list.
 source=SOURCES['baseline']
 with source.connection() as c:
  row=dict(c.execute(text("SELECT * FROM reporting_datasets WHERE dataset_id='2026_Q2'")).mappings().one())
 current=compute_observed_analytics(source,'2026_Q2','all',None,'ALL')
 row['cleaned_jobs_count']=current['kpi']['total_jobs'];row['validated_cvs_count']=current['kpi']['total_surveys']
 return [row]
@app.get('/api/dashboard/employers')
def employers(period:str='2026_Q2',location_id:str='all',industry:str='all',trial_mode:str='baseline'):
 return EmployerRankings(scope(trial_mode,period)).ranking(period,location_id,industry)
@app.get('/api/dashboard/employers/{company_id}')
def employer(company_id:int,period:str='2026_Q2',location_id:str='all',industry:str='all',trial_mode:str='baseline'):
 data=EmployerRankings(scope(trial_mode,period)).detail(company_id,period,location_id,industry)
 if data is None:raise HTTPException(404,'Không có doanh nghiệp trong phạm vi')
 return data
@app.get('/api/dashboard/trial/status')
def status():
 result={'is_isolated':True,'period':'2026_Q2','production_modified':False,'modes':{}}
 for mode,source in SOURCES.items():
  with source.connection() as c:
   host=c.execute(text('SELECT @@hostname')).scalar_one()
   simulations=int(c.execute(text("SELECT COUNT(*) FROM worker_skills WHERE extraction_source='SIMULATED_ADDITION'")).scalar_one())
   jp=int(c.execute(text("SELECT COUNT(*) FROM job_skills WHERE source='SCENARIO_SIMULATED_JP'")).scalar_one())
   result['modes'][mode]={'hostname':host,'simulated_cv_links':simulations,'simulated_jp_links':jp}
 return result
