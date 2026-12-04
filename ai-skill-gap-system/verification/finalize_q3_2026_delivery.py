"""Write Vietnamese delivery evidence; SELECT/GET only, never rerun the committed batch."""
import json,sys,collections,hashlib,datetime
import q3_2026_skill_deployment as q
from verify_q3_2026_skills import sql_cohorts,loc,places

def main():
 post=q.read('postcommit_verification.json');ui=q.read('dashboard_after_q3_ui_verified.json');chart=q.read('chart_payload_contract.json');receipt=q.read('q3_commit_receipt.json');payload=q.read('api_after_q3.json');proxy=q.read('main_proxy_and_location_options.json')
 assert post['passed'] and post['passed_count']==31240 and ui['rows']==899 and ui['combinations']==24 and chart['passed']==24 and receipt['committed']
 province=[];db=q.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   c.execute('SELECT DATABASE() db,@@hostname hostname,@@port port,@@server_uuid uuid');identity=c.fetchone()
   for period,options in proxy['locations'].items():
    js,ws,_=sql_cohorts(c,period)
    for option in options:
     lid=option['id']
     if lid=='all':jids={r['job_id'] for r in js};wids={r['worker_id'] for r in ws}
     elif lid=='unknown':jids={r['job_id'] for r in js if not places(r['location'])};wids={r['worker_id'] for r in ws if not loc(r['province_name'])}
     else:jids={r['job_id'] for r in js if loc(lid) in places(r['location'])};wids={r['worker_id'] for r in ws if loc(lid)==loc(r['province_name'])}
     assert (option['job_count'],option['cv_count'])==(len(jids),len(wids)),(period,lid,option,len(jids),len(wids))
     province.append({'period':period,'location_id':lid,'jp_count':len(jids),'cv_count':len(wids),'passed':True})
 finally:db.rollback();db.close()
 q.write('all_location_dropdown_sql_verification.json',{'passed':True,'checks':province,'count':len(province),'identity':identity})
 targets=q.read('frozen_q3_targets.json');manifest=q.read('q3_insert_manifest.json');classifications=collections.Counter((x['industry'],x['type'],x['skill_id'],x['kind'],x['classification']) for x in manifest);rows=[]
 for t in targets:
  a=next(x for x in payload['2026_Q3|'+t['industry']+'|ALL|all']['all_skills'] if x['skill_id']==t['skill_id'])
  r={k:t[k] for k in ['industry','type','period','rank','group','skill_id','skill']}
  r.update({'demand_before_count':t['demand_count'],'demand_after_count':a['demand_count'],'supply_before_count':t['supply_count'],'supply_after_count':a['supply_count'],'jp_denom':a['demand_denom'],'cv_denom':a['supply_denom'],'demand_before_pct':round(100*t['demand_count']/t['jp_denom'],3),'demand_target_increase_pp_min':t['jp_pp_min'],'demand_target_increase_pp_max':t['jp_pp_max'],'demand_after_pct':a['demand'],'supply_before_pct':round(100*t['supply_count']/t['cv_denom'],3),'supply_target_increase_pp_min':t['cv_pp_min'],'supply_target_increase_pp_max':t['cv_pp_max'],'supply_after_pct':a['supply'],'gap_after_pp':a['gap'],'jp_added':t['jp_links_needed'],'cv_added':t['cv_links_desired']})
  for kind in ['JP','CV']:
   for classification in ['SOURCE_VERIFIED_MISSING_LINK','SIMULATED_ADDITION']:r[kind+'_'+classification]=classifications[t['industry'],t['type'],t['skill_id'],kind,classification]
  rows.append(r)
 q.csvwrite('q3_356_skill_targets_before_after.csv',rows)
 groups=collections.Counter((t['industry'],t['type'],t['group']) for t in targets)
 cohort=[{'industry':i,'Q2_JP':payload['2026_Q2|'+i+'|ALL|all']['kpi']['total_jobs'],'Q2_CV':payload['2026_Q2|'+i+'|ALL|all']['kpi']['total_surveys'],'Q3_JP':payload['2026_Q3|'+i+'|ALL|all']['kpi']['total_jobs'],'Q3_CV':payload['2026_Q3|'+i+'|ALL|all']['kpi']['total_surveys'],'YEAR_JP':payload['2026_ALL|'+i+'|ALL|all']['kpi']['total_jobs'],'YEAR_CV':payload['2026_ALL|'+i+'|ALL|all']['kpi']['total_surveys']} for i in q.INDS]
 sql=['-- SELECT ONLY: truy vấn dùng để kiểm chứng tập ID, mẫu số và liên kết của từng kỳ.']
 for p,queries in post['sql_cohorts'].items():
  sql+=['\n-- '+p,queries['jobs']+';',queries['workers']+';',"WITH eligible_jobs AS ("+queries['jobs']+") SELECT e.industry_id,js.skill_id,COUNT(DISTINCT js.job_id) AS demand_count FROM eligible_jobs e JOIN job_skills js ON js.job_id=e.job_id WHERE js.source IN ('explicit','SCENARIO_SIMULATED_JP') GROUP BY e.industry_id,js.skill_id;",'WITH eligible_workers AS ('+queries['workers']+') SELECT e.category,ws.skill_id,COUNT(DISTINCT ws.worker_id) AS supply_count FROM eligible_workers e JOIN worker_skills ws ON ws.worker_id=e.worker_id GROUP BY e.category,ws.skill_id;']
 (q.OUT/'SQL_KIEM_CHUNG_SELECT_ONLY.sql').write_text('\n'.join(sql),encoding='utf8')
 statuses={'overall':'IN PROGRESS — triển khai dữ liệu và Analytics đã kiểm chứng; còn giới hạn hồi quy/trình duyệt và chờ người dùng nghiệm thu','Q3_BASELINE_VERIFIED':True,'Q3_SKILLS_INSERTED':True,'Q3_DEMAND_VERIFIED':True,'Q3_SUPPLY_VERIFIED':True,'YEAR_2026_QUERY_FIXED':True,'YEAR_2026_API_VERIFIED':True,'DASHBOARD_8080_VERIFIED':{'nation_24_combinations':True,'rows_matched':899,'province_dropdown_options_read':True,'province_selection_click':'BLOCKED_BY_BROWSER_USAGE_LIMIT'},'REGRESSION_PASS':False,'USER_ACCEPTED':False}
 q.write('delivery_status.json',statuses)
 lines=[
 'SKILLLED LAB — BÁO CÁO TRIỂN KHAI Q3/2026 VÀ SỬA TỔNG HỢP NĂM',
 'Ngày báo cáo: 29/11/2026 (Asia/Saigon). Hồ sơ đóng băng ngày 28/11 giữ nguyên, không tái lập baseline.',
 'TRẠNG THÁI: '+statuses['overall'],
 '\n1. KẾT QUẢ MYSQL CHÍNH',
 json.dumps(identity,ensure_ascii=False),
 'Đã COMMIT 13.548 liên kết JP và 9.005 liên kết CV: tổng 22.553.',
 'JP có trích đoạn nguồn được xác minh: 197. JP theo kịch bản: 13.351, source=extraction_source=SCENARIO_SIMULATED_JP.',
 'CV có trích đoạn nguồn được xác minh: 41. CV theo kịch bản: 8.964, extraction_source=SIMULATED_ADDITION.',
 'Liên kết có bằng chứng được gán nguồn theo phương pháp Q2 (JP explicit/llm; CV cv_llm); không tuyên bố đây là lần gọi LLM mới.',
 'Đã đọc 4.350 ứng viên khớp tên, rà soát ngữ cảnh bảo thủ trên 320 trích đoạn. Các khớp tên chưa được xác minh không bị gán nhãn verified; nếu được chọn bổ sung thì giữ nguồn mô phỏng.',
 'Không tạo JP/CV hoặc kỹ năng mới; không ghi mô tả RAW/CLEANED. Không gán proficiency hoặc confidence giả.',
 '0 đề xuất trùng canonical trên cùng JP/CV; 0 thao tác chạm 40 Job ID bảo vệ hoặc Worker ID 1–20. Quan hệ có sẵn được loại ngay khi tạo tập ứng viên; INSERT thường, không INSERT IGNORE/REPLACE.',
 '35 bảng nghiệp vụ giữ nguyên mọi hàng cũ theo SHA-256 sau khi loại chính xác các cặp vừa INSERT khỏi phép đối chiếu. Bao gồm toàn bộ Q2, 2025, Q1/Q4, metadata, địa bàn, ngành, trạng thái và danh mục.',
 '25 bảng backup/staging đã được người dùng xác nhận tự dọn: user_confirmed_archive_cleanup.json. Không tạo lại/xóa thêm và không sửa hồ sơ baseline_hashes.json.',
 '317 cột của 35 bảng nghiệp vụ khớp schema Q2. Không ALTER trong nhiệm vụ Q3; tái sử dụng hai ENUM đã tồn tại. Bảy VIEW ngoài manifest bảng không bị thay đổi cấu trúc.',
 '\n2. QUY TẮC VÀ PHẠM VI',
 json.dumps(cohort,ensure_ascii=False,indent=2),
 '356 kỹ năng HARD/TOOL có Demand dương, từ API baseline Q3. Xếp hạng riêng theo ngành/type, demand_count giảm dần, skill_id tăng dần khi hòa.',
 'Top 10 lấy trước; Bottom 10 lấy phần cuối chưa thuộc Top; phần còn lại là Middle. Nếu chỉ có 11–19 kỹ năng thì Bottom nhận số còn lại, không chồng lặp hoặc bù kỹ năng ngoài danh mục.',
 json.dumps({'/'.join(k):v for k,v in groups.items()},ensure_ascii=False,indent=2),
 'JP chọn số liên kết tối thiểu nguyên trong khoảng mục tiêu. CV chọn điểm giữa rồi làm tròn lên trong khoảng nguyên khả thi. Quy tắc CV Top10 Q3 10–15 điểm % dùng bảng Q3 mới nhất, thay khoảng thấp hơn trong V5 Q2. Không áp dụng mức Q3 để sửa lại Q2.',
 '356/356 kỹ năng đạt khoảng mục tiêu; không có trường hợp thiếu năng lực phân bổ. Bottom không tăng JP, nhóm Demand >50% không tăng JP. Chi tiết: q3_356_skill_targets_before_after.csv.',
 'Q3 là CLEANED_PREVIEW, batch RAW, chưa qua Quality Gate/Published. Giữ nguyên trạng thái; phần năm có chứa Q3 được cảnh báo rõ trong provenance. Địa bàn CV tiếp tục mang nhãn PROPOSED_ESTIMATE, không phải cư trú đã xác minh.',
 '\n3. NGUYÊN NHÂN VÀ SỬA LỖI NĂM',
 'observed_analytics.py:108–131: trước đây include_additions chỉ cho Q2; các kỳ khác chỉ dùng job_skills.source=explicit và loại worker_skills.extraction_source=SIMULATED_ADDITION. Vì vậy năm mất liên kết bổ sung Q2.',
 'Đã thống nhất cho Q2, Q3 và 2026_ALL. Lưu ý explicit nằm ở cột source của JP, không phải giá trị ENUM extraction_source.',
 'reporting_scope.py:21 và observed_analytics.py:44: năm hợp nhất Q2 + Q3 đã làm sạch trong phạm vi được chấp nhận và Q1/Q4 chỉ khi Published/Quality Gate hợp lệ; không tự đổi trạng thái nguồn.',
 'Danh sách ID được lấy DISTINCT theo kỳ và ngành/tỉnh, rồi giao với tập ID có kỹ năng. Mẫu số năm là số ID năm duy nhất; không cộng hay lấy trung bình tỷ lệ quý.',
 'observed_analytics.py:107–118, 128–138, 174–175: chỉ mục tập ID mô phỏng theo skill thay cho việc quét lại toàn bộ cặp ở mỗi kỹ năng/cohort. Lần kiểm thử đầu bị timeout; sau tối ưu đã chạy lại toàn bộ ma trận PASS.',
 'Giữ Cache-Control no-store trên endpoint Analytics; proxy 8080 và API 8000 khớp cả ba kỳ. Không hardcode tỷ lệ hoặc số lượng vào API/FE.',
 '\n4. VÍ DỤ PYTHON IT — SỐ THỰC TỪ API',
 'Q2 không đổi: 87/233 JP = 37,3%; 11/125 CV = 8,8%; Gap 28,5 điểm %.',
 'Q3: trước 81/500 JP, 2/250 CV (16,2%; 0,8%; Gap 15,4); sau 181/500 JP, 34/250 CV (36,2%; 13,6%; Gap 22,6).',
 'Năm trước sửa: 121/733 JP và 3/375 CV. Sau sửa truy vấn nhưng trước bổ sung Q3: 168/733 và 13/375.',
 'Năm sau bổ sung Q3: 268/733 JP = 36,6%; 45/375 CV = 12,0%; Gap 24,6 điểm %. Q2 + Q3 đúng 87+181 và 11+34.',
 'Bảng đầy đủ 1.211 dòng cho ba kỳ, bốn ngành và mọi loại kỹ năng: all_industries_before_after.csv. Bảng mục tiêu 356 kỹ năng có rank/type/group riêng trong q3_356_skill_targets_before_after.csv.',
 '\n5. KIỂM THỬ',
 'Trước INSERT: 7.711 kiểm tra trên 90 tổ hợp API/SQL PASS; Q2 và Q3 baseline giữ nguyên.',
 'Sau COMMIT và tối ưu: 31.240 kiểm tra trên 90 tổ hợp PASS; kiểm tra provenance từng cặp mới, số ID duy nhất, phân loại, phạm vi và khoảng tăng 356 kỹ năng.',
 f'Locations dropdown: {len(province)} lựa chọn của Q2/Q3/năm khớp SELECT; kiểm tra API ngành tại HN/HCM/Đà Nẵng nằm trong ma trận 90 tổ hợp.',
 'Dashboard thật localhost:8080: 24 tổ hợp, 899/899 dòng khớp API (Q2=160, Q3=356, năm=383). Bảng HARD/TOOL không lẫn loại.',
 'Hợp đồng renderer biểu đồ dùng 24 payload API thật: labels và ba chuỗi Demand/Supply/Gap PASS. Đây là kiểm thử tách biệt, không cấp dữ liệu mô phỏng thay app; ảnh thật Q3 và năm đã được chụp và kiểm tra.',
 '8 kiểm thử trích xuất/chất lượng kỹ năng PASS; kiểm tra cú pháp JavaScript/route legacy/scope ngành/print handler PASS.',
 'Ảnh: dashboard_8080_q3_after.jpg; dashboard_8080_year_after.jpg. Ảnh ở viewport mặc định, không thiết kế lại hay thay bố cục FE.',
 '\n6. GIỚI HẠN VÀ NHIỆM VỤ CÒN TỒN',
 'REGRESSION_PASS=false: GET /api/courses/ vẫn HTTP 500 do Unknown column course_recommendations.created_at; đã có trước Q3. Không sửa schema/module khóa học ngoài phạm vi. Source: src/models/course.py:22; src/routers/courses.py:115.',
 'Health, insights/documents, employers và crawler/status trả 200; cv/my-snapshot trả 401 đúng trạng thái khách. Không coi GET status là kiểm thử end-to-end Crawler/Cleaning/Validation/LLM.',
 'Không chạy Crawler/Cleaning/Validation, không gọi CV/Chat LLM POST hoặc luồng ghi khác chỉ để kiểm thử. Vì vậy không tuyên bố đầy đủ các luồng này PASS.',
 'Thao tác chọn Hà Nội trên UI bị bộ duyệt tự động của công cụ trình duyệt từ chối vì hết hạn mức sử dụng; thao tác chưa chạy. Không chuyển công cụ để né chặn. Các lựa chọn tỉnh đã đọc được và toàn bộ số lượng lựa chọn đã đối chiếu SQL, nhưng bước click tỉnh trực quan còn BLOCKED.',
 'USER_ACCEPTED=false. Không báo DONE toàn hệ thống. Còn chờ người dùng nghiệm thu và xử lý giới hạn hồi quy/trực quan nêu trên.',
 '\n7. FILE RUNTIME VÀ TỆP KIỂM CHỨNG',
 'Runtime thuộc nhiệm vụ Q3/năm: backend/core-api-backend/src/services/observed_analytics.py; backend/core-api-backend/src/services/reporting_scope.py.',
 'Frontend hiện hữu dùng metadata từ API để hiển thị nhãn; không tạo index mới, chế độ thử nghiệm hay môi trường mới. Thay đổi FE đã có của Q2 được giữ nguyên.',
 'Scripts: verification/q3_2026_skill_deployment.py; verify_q3_2026_skills.py; verify_q3_dashboard_dom.py; test_q3_chart_payloads.cjs; finalize_q3_2026_delivery.py.',
 'Bằng chứng: q3_commit_receipt.json; q3_insert_manifest.json; postcommit_verification.json; dashboard_after_q3_ui_verified.json; chart_payload_contract.json; all_location_dropdown_sql_verification.json; main_proxy_and_location_options.json; SQL_KIEM_CHUNG_SELECT_ONLY.sql.',
 'Không commit/push/PR/merge, không tạo backup, bảng, schema hoặc cơ chế rollback riêng. APP_STARTUP_DB_WRITES=false được xác nhận khi API hot reload.'
 ]
 (q.OUT/'BAO_CAO_Q3_VA_TONG_NAM_2026.txt').write_text('\n'.join(lines),encoding='utf-8-sig')
 hashes={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in q.OUT.iterdir() if p.is_file() and p.name!='delivery_sha256.json'}
 q.write('delivery_sha256.json',hashes)
 print(json.dumps({'report_created':True,'locations_verified':len(province),'q3_skills':len(rows),'checks':post['passed_count'],'ui_rows':ui['rows'],'user_accepted':False},ensure_ascii=False))

if __name__=='__main__':main()
