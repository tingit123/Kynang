"""Compare recorded real Dashboard UI against real API; write deployment evidence, not backups."""
import json,re,hashlib,collections,urllib.request
import verify_production_q2_deployment as v
p=v.p;OUT=v.OUT;d=v.d

def rows(text):
 return re.findall(r'([^\n]+) (HARD|TOOL) ·[^\n]+\nNhóm:[^\n]+\n\s*([\d.]+)%\n(\d+) / (\d+) JD\n\s*([\d.]+)%\n(\d+) / (\d+) CV\n\s*([+-][\d.]+) điểm %',text)

def compare(text,items,kind):
 parsed=rows(text);assert parsed,'Could not parse actual UI'
 seen=set()
 for skill,typ,dp,dc,dn,sp,sc,sn,gap in parsed:
  match=[r for r in items if r['skill']==skill.strip() and r['skill_type']==typ];assert len(match)==1,(skill,typ)
  a=match[0];assert a['skill_id'] not in seen;seen.add(a['skill_id'])
  assert typ==kind and (float(dp),int(dc),int(dn),float(sp),int(sc),int(sn),float(gap))==(a['demand'],a['demand_count'],a['demand_denom'],a['supply'],a['supply_count'],a['supply_denom'],a['gap']),('UI differs',skill)
 return seen

def main():
 matrix=p.read(OUT/'dashboard_8080_ui_matrix.json');checks=[];assert len(matrix)==8
 for x in matrix:
  assert x['url'].startswith('http://localhost:8080/')
  api=p.read(OUT/('api_after_'+x['industry']+'_'+x['type']+'.json'));seen=compare(x['table'],api['all_skills'],x['type'])
  assert seen=={r['skill_id'] for r in api['all_skills']}
  checks.append({'industry':x['industry'],'type':x['type'],'full_list_rows_match_api':len(seen),'passed':True})
 assert sum(x['full_list_rows_match_api'] for x in checks)==160
 hn=p.read(OUT/'dashboard_8080_hanoi_ui.json');ha,_=v.analytics('IT','HARD','HN');hseen=compare(hn['table'],ha['all_skills'],'HARD');p.write('api_after_HN_IT_HARD.json',ha)
 ui={'url':'http://localhost:8080/','period':'2026_Q2','national_combinations':checks,'all_160_rows_matched':True,'hanoi_visible_rows_matched':len(hseen),'no_new_scenario_switch_on_main_dashboard':True,'screenshots':['dashboard_8080_IT_HARD.jpg','dashboard_8080_IT_TOOL.jpg'],'user_accepted':False}
 p.write('dashboard_8080_ui_verification.json',ui)
 r=p.read(OUT/'production_commit_receipt.json');tests=p.read(OUT/'post_commit_verification.json');enums=p.read(OUT/'schema_execution_receipt.json');metrics=p.read(OUT/'production_before_after_160_skills.json')
 assert r['committed'] and (r['jp_count'],r['cv_count'])==(3228,1550) and tests['difference_count']==0
 statements=['-- NHẬT KÝ SQL ĐÃ THỰC THI TRÊN MYSQL CHÍNH; KHÔNG CHẠY LẠI.', '-- Mọi câu lệnh dưới được comment để tránh tái chạy nhầm.']
 statements.extend('-- '+s.replace('\n',' ')+';' for s in enums['executed']);statements.append('-- START TRANSACTION;')
 for x in r['jp_inserted']:statements.append(f"-- INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES ({x['job_id']},{x['skill_id']},'{x['requirement_level']}','{x['extraction_source']}',NULL,'{x['source']}');")
 for x in r['cv_inserted']:statements.append(f"-- INSERT INTO worker_skills (worker_id,skill_id,proficiency_level,extraction_source,confidence_score) VALUES ({x['worker_id']},{x['skill_id']},NULL,'SIMULATED_ADDITION',NULL);")
 statements.append('-- COMMIT;');(OUT/'executed_batch_statements_AUDIT_ONLY.sql').write_text('\n'.join(statements),encoding='utf8')
 p.csvwrite('jp_inserted_actual.csv',r['jp_inserted']);p.csvwrite('cv_inserted_actual.csv',r['cv_inserted'])
 sources=collections.Counter(x['source_classification'] for x in r['jp_inserted']);version_paths=['frontend/admin-web-dashboard/index.html','backend/core-api-backend/src/routers/dashboard.py','backend/core-api-backend/src/services/observed_analytics.py','backend/core-api-backend/src/services/crawler_lakehouse_service.py']
 p.write('deployed_source_sha256.json',{name:hashlib.sha256((d.ROOT/name).read_bytes()).hexdigest() for name in version_paths})
 status={'ENUM_APPROVED':True,'ENUM_EXECUTED':True,'PRODUCTION_INSERTED':4778,'PRODUCTION_COMMITTED':True,'DASHBOARD_VERIFIED':True,'USER_ACCEPTED':False,'main_deployment_status':'DEPLOYED_PENDING_USER_ACCEPTANCE','regression_status':'ONE_COURSES_ERROR_REPORTED','Q3':'TODO_PAUSED','2026_ALL':'TODO_PAUSED','new_backup_created':False,'new_database_or_table_created':False,'new_rollback_mechanism_created':False,'git_commit_push_pr_merge':False}
 p.write('deployment_status.json',status)
 lines=['BÁO CÁO TRIỂN KHAI MYSQL CHÍNH Q2/2026 — CHỜ NGƯỜI DÙNG NGHIỆM THU','',
 'Kết quả vận hành: http://localhost:8080/ → chọn Quý 2/2026, Toàn quốc, ngành và HARD/TOOL. Không cần chuyển chế độ hoặc dùng cổng 8180.',
 '',
 'MYSQL CHÍNH ĐÃ COMMIT:',
 'Database skill_intelligence tại 127.0.0.1:3306; hostname LAPTOP-EOECVQC4; server_uuid e7a2b7e8-f1b9-11f0-9ddc-cc4740d1c8b5. Backend chính 8000 giữ kết nối đến server này. Không chuyển sang MySQL/API thử nghiệm.',
 f"Đã INSERT và COMMIT {r['jp_count']} liên kết job_skills + {r['cv_count']} liên kết worker_skills = {r['total_count']} hàng. Bỏ qua do đã tồn tại: 0; loại: 0. Không tạo JP/CV/Skill mới. Tổng Q2 giữ 998 JP / 500 CV.",
 'JP: 471 V3_SOURCE_VERIFIED + 257 SOURCE_VERIFIED_SUPPLEMENT + 2500 SCENARIO_SIMULATED_JP. Giao giữa V3 và phần JP TARGET mới = 0, không cộng lặp. CV: 1550 SIMULATED_ADDITION đúng manifest V5.',
 'Ngày giờ COMMIT UTC: '+r['utc_committed'],
 'Danh sách hàng thực tế: jp_inserted_actual.csv, cv_inserted_actual.csv và production_commit_receipt.json. SQL kiểm chứng đã thực thi: executed_batch_statements_AUDIT_ONLY.sql (comment toàn bộ, không tái chạy).',
 '',
 'SCHEMA:',
 'Đã kiểm tra file schema_proposal_NOT_EXECUTED.sql chỉ có đúng hai ALTER được người dùng duyệt cụ thể trong hội thoại. Đã thêm SCENARIO_SIMULATED_JP và SIMULATED_ADDITION vào hai ENUM tương ứng. Giữ DEFAULT, NOT NULL, charset/collation utf8mb4_unicode_ci, EXTRA, comment, vị trí cột và toàn bộ giá trị cũ. Không thay đổi các cột khác.',
 'File đề xuất giữ nguyên tên lịch sử để bảo toàn SHA đã trình; các ALTER đã thực thi được ghi riêng trong schema_execution_receipt.json và schema_before_after_check.json.',
 '',
 'BẢO TOÀN DỮ LIỆU:',
 'Dùng lại backup đã có, xác minh SHA-256/đọc được trước ghi; không tạo backup hay cơ chế rollback mới, không chạy rollback sau COMMIT. Không tạo database, bảng hay cột. Không thay RAW/CLEANED, quý, ngành, tỉnh, Validation/Published hoặc skills/aliases.',
 'Đã đối chiếu 60 bảng trước ghi, trong transaction sau khi loại đúng các cặp mới, và bằng SELECT sau COMMIT. Toàn bộ hàng gốc khớp checksum baseline. Bảo vệ đủ hợp 40 JP đã chốt và CV 1–20; 2025, Q1/Q3/Q4 và các hàng khác giữ nguyên.',
 '',
 'API VÀ GIAO DIỆN:',
 'Demand/Supply lấy DISTINCT Job ID/Worker ID từ hai bảng quan hệ MySQL chính; Gap = Demand − Supply. Không đọc CSV/JSON thử nghiệm để phục vụ API, không hardcode tỷ lệ, không dùng 8100/8180 làm nguồn Production.',
 'Q2 Analytics đọc explicit và SCENARIO_SIMULATED_JP; Supply Q2 gồm SIMULATED_ADDITION. Ngoài Q2 không mở rộng phạm vi nhận liên kết mô phỏng. Bảng chi tiết vẫn dùng danh mục/type hiện có; không thay thứ hạng baseline dùng tính mục tiêu và không mở kỹ năng baseline Demand=0.',
 'Bổ sung chú thích chung khi truy vấn thực sự có liên kết mô phỏng: DỮ LIỆU Q2/2026 ĐƯỢC BỔ SUNG THEO KỊCH BẢN KỸ NĂNG. API trả metadata số liên kết mô phỏng và explicit_count chỉ đếm nguồn explicit. Không đổi nhãn mô phỏng thành nguồn thật.',
 'Giữ nguyên layout, sidebar/header, cột, biểu đồ, màu và vị trí bộ lọc. Chỉ sửa binding cache và chú thích nguồn. Không thêm chế độ JP TARGET ở Dashboard chính. HTTP Analytics và fetch dùng no-store.',
 'Luồng export hồ sơ sạch loại các kỹ năng mô phỏng khỏi danh sách kỹ năng nguồn, tránh biến kỹ năng giả định thành năng lực/yêu cầu thật. Không chạy export hoặc pipeline để kiểm thử. Employer detail tiếp tục lọc explicit + required/preferred.',
 '',
 'KẾT QUẢ KIỂM THỬ:',
 f"{tests['primary_deployment_passed']} kiểm tra triển khai MySQL/API đạt; 160 dòng mục tiêu đều khớp phiên bản được nghiệm thu; chênh lệch đếm nguyên và tỷ lệ so với 8180 bằng 0. API 8000 khớp proxy 8080 và API JP TARGET đang chạy tại 8180.",
 'UI trực tiếp http://localhost:8080/: kiểm đủ 8 tổ hợp bốn ngành × HARD/TOOL và mở toàn bộ 160 dòng, khớp từng số JP/CV, mẫu số, Demand, Supply, Gap với JSON API chính. Đã kiểm tra đổi địa bàn Hà Nội và trở về Toàn quốc. API kiểm tra thêm HN/HCM/DN_CITY khớp bản đã nghiệm thu.',
 'Đã chụp dashboard_8080_IT_HARD.jpg và dashboard_8080_IT_TOOL.jpg từ trình duyệt thật. Đã đọc biểu đồ IT HARD/TOOL trong ảnh; không tuyên bố đã chụp mọi biểu đồ ở mọi địa bàn.',
 '8 kiểm thử đơn vị trích xuất/canonical/salary PASS trên máy host; kiểm tra JavaScript parse/legacy routes/industry scope/print handler PASS. Không chạy Crawler/Cleaning/LLM hoặc các POST ghi ngoài batch.',
 '',
 'LỖI HỒI QUY CÒN TỒN ĐỌNG — KHÔNG ĐÁNH DẤU TOÀN HỆ THỐNG PASS:',
 '/api/courses/ trả 500: Unknown column course_recommendations.created_at. Log trỏ src/routers/courses.py:115 và model src/models/course.py có khai báo created_at. Luồng này dùng database ứng dụng, không dùng hai bảng kỹ năng skill_intelligence vừa cập nhật. Hai file Courses không có thay đổi trong lần triển khai; chưa sửa schema ngoài phạm vi hai ENUM đã duyệt.',
 'Health, tài liệu Insights, Employer Ranking, CV snapshot (401 đúng khi chưa đăng nhập) và Crawler status có kết quả HTTP đúng. Chỉ kiểm tra endpoint đọc; chưa chứng nhận toàn bộ luồng AI Chatbot/CV/khóa học khi có đăng nhập hoặc tác vụ ghi. Courses cần xử lý riêng; không tự mở rộng schema.',
 'Lần chạy test đầu lỗi so sánh tên header Cache-Control phân biệt hoa/thường; đã sửa test để chuẩn hóa tên header và chạy lại. Truy vấn dữ liệu và header thực tế no-store đúng. Lỗi Courses được giữ trong post_commit_verification.json với failed=1, không che thành PASS.',
 '',
 'FILE ĐÃ SỬA:',
 *version_paths,
 'verification/apply_production_q2_approved.py — executor giới hạn identity, đúng hai ALTER và manifest; không phải cơ chế rollback mới.',
 'verification/verify_production_q2_deployment.py; verification/finalize_production_q2_deployment.py — kiểm thử chỉ đọc và báo cáo.',
 '',
 'TRẠNG THÁI:',
 'ENUM_APPROVED=true; ENUM_EXECUTED=true; PRODUCTION_COMMITTED=true; DASHBOARD_VERIFIED=true. Chờ người dùng nghiệm thu Production, USER_ACCEPTED=false. Courses còn lỗi riêng. Q3 và 2026_ALL tiếp tục tạm dừng. Không commit/push/PR/merge.',
 '',
 'VÍ DỤ IT HARD — số liệu thật sau COMMIT (mẫu số 233 JP / 125 CV):']
 for x in metrics:
  if x['industry']=='IT' and x['skill'] in ['Python','Java','Kiểm thử','Phân tích yêu cầu','JavaScript']:lines.append(f"{x['skill']}: Demand {x['demand_count']}/233 = {x['demand_after']}%; Supply {x['supply_count']}/125 = {x['supply_after']}%; Gap {x['gap_after']} điểm %. Chênh lệch với JP TARGET=0.")
 (OUT/'BAO_CAO_TRIEN_KHAI_MYSQL_CHINH.txt').write_text('\n'.join(lines),encoding='utf8')
 files=['BAO_CAO_TRIEN_KHAI_MYSQL_CHINH.txt','production_commit_receipt.json','schema_execution_receipt.json','schema_before_after_check.json','jp_inserted_actual.csv','cv_inserted_actual.csv','executed_batch_statements_AUDIT_ONLY.sql','post_commit_verification.json','production_before_after_160_skills.csv','dashboard_8080_ui_verification.json','dashboard_8080_ui_matrix.json','dashboard_8080_IT_HARD.jpg','dashboard_8080_IT_TOOL.jpg','deployment_status.json']
 p.write('production_delivery_sha256.json',{n:hashlib.sha256((OUT/n).read_bytes()).hexdigest() for n in files})
 print(json.dumps({'committed':4778,'ui_rows_matched':160,'hanoi_rows':len(hseen),'primary_checks_pass':tests['primary_deployment_passed'],'regression_errors':tests['failed'],'USER_ACCEPTED':False}),flush=True)

if __name__=='__main__':main()
