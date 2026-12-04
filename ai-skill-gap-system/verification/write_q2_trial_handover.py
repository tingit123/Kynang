import json,hashlib,datetime
import prepare_approved_q2_trial as v
OUT=v.OUT;ROOT=v.ROOT
def main():
 read=lambda n:json.loads((OUT/n).read_text(encoding='utf8'))
 receipt=read('apply_receipt.json');validation=read('validation_results.json');production=read('live_verification.json');undo=read('rollback_dry_run.json');metrics=read('metrics_before_after.json');bindings=read('ui_binding_tests.json')
 assert production['all_tables_unchanged'] and undo['restored_data_hashes_match_baseline']
 # Verify Production provenance schema is still unchanged, using SELECT only.
 db=v.a.connect()
 try:
  with db.cursor() as c:
   c.execute('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
   c.execute("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='worker_skills' AND COLUMN_NAME='extraction_source'");original_enum=c.fetchone()['COLUMN_TYPE']
   assert original_enum=="enum('cv_llm','self_declared','course')"
 finally:db.rollback();db.close()
 r=['-- REVIEW ONLY. Use the hostname/port-guarded isolated executor, never Production.','-- All DELETE statements are commented out. The running trial has NOT been rolled back.']
 for x in receipt['cv_inserted']:r.append(f"-- DELETE FROM worker_skills WHERE worker_id={x['worker_id']} AND skill_id={x['skill_id']} AND extraction_source='SIMULATED_ADDITION' AND proficiency_level IS NULL AND confidence_score IS NULL;")
 for x in receipt['jp_inserted']:r.append(f"-- DELETE FROM job_skills WHERE job_id={x['job_id']} AND skill_id={x['skill_id']} AND requirement_level='{x['requirement_level']}' AND source='explicit' AND extraction_source='llm' AND confidence_score IS NULL;")
 (OUT/'rollback_pairs_REVIEW_ONLY.sql').write_text('\n'.join(r)+'\n',encoding='utf8')
 samples=[]
 for skill,ind in [('Kiểm thử','IT'),('Java','IT'),('MISA','economics')]:
  x=next(x for x in metrics if x['skill']==skill and x['industry']==ind);samples.append(f"{ind} / {skill}: Demand {x['demand_before']}% -> {x['demand_scenario']}%; Supply {x['supply_before']}% -> {x['supply_scenario_simulated']}%; Gap {x['gap_before']} -> {x['gap_scenario']} điểm %. JP +{x['jp_links_added']}, CV mô phỏng +{x['cv_simulated_added']}.")
 report='''SKILLLED LAB — THỬ NGHIỆM V3/V5 TRÊN MYSQL CÔ LẬP — Q2/2026
Trạng thái: TRIAL RUNNING / PENDING USER REVIEW. Không tuyên bố người dùng đã nghiệm thu.

ĐƯỜNG DẪN ĐỂ XEM
BASELINE: http://127.0.0.1:8180/?trial_mode=baseline
SCENARIO: http://127.0.0.1:8180/?trial_mode=scenario
API: http://127.0.0.1:8100/api/dashboard/trial/status

Trong thanh Analytics, chọn BASELINE hoặc SCENARIO, chọn HARD hoặc TOOL, rồi ngành/địa bàn bằng các bộ lọc hiện có. Kỳ khóa Q2/2026. Bộ lọc năm/quý khác không được dùng để mở rộng thử nghiệm. Nhãn SCENARIO bắt buộc:
KỊCH BẢN GIẢ LẬP KỸ NĂNG CV — Q2/2026

KẾT QUẢ ĐÃ GHI VÀO SCENARIO
- Đọc đủ các sheet người dùng chỉ định trong V3/V4/V5; lưu SHA và số ô/giá trị tại input_workbooks_read.json.
- JP V3: 471 ứng viên, 471 đủ điều kiện, 0 đã có, 0 bị loại; INSERT thành công 471 liên kết trên 278 JP. Giữ requirement_level mentioned/preferred, source explicit và extraction_source llm; không tự biến thành required.
- CV V5: INSERT đúng 1.550 cặp duy nhất, không chạy thêm lần thứ hai từ V4. Tập này trên 448 CV; extraction_source=SIMULATED_ADDITION, proficiency_level=NULL, confidence_score=NULL. Có 0 NEW_VERIFIED CV.
- 789 liên kết CV Q2 hiện có giữ nguyên; vẫn 998 JP Published và 500 CV Q2, 125 CV/ngành. Không tạo JP/CV/skill, không chuyển ngành/quý/tỉnh.
- Toàn bộ 60 bảng của mỗi clone đã được đối chiếu hash dữ liệu với backup trước khi thử nghiệm. Trong transaction áp dụng, bỏ đúng các cặp mới rồi so hash: mọi dữ liệu cũ và ngoài phạm vi đều khớp baseline.
- Bảo vệ 20 JP đầu tiên toàn năm cùng 20 JP cũ, và 20 CV đầu tiên; không thay RAW/CLEANED, Published, alias hoặc metadata nguồn.

VÌ SAO DÙNG MYSQL CÔ LẬP
Production worker_skills chỉ có enum cv_llm/self_declared/course, không thể đánh dấu mô phỏng. Không INSERT mô phỏng mù vào Production hoặc sửa schema Production.
Hai server mới đều dùng database skill_intelligence:
  BASELINE: hostname skillled-q2-baseline, 127.0.0.1:13308.
  SCENARIO: hostname skillled-q2-scenario, 127.0.0.1:13309.
Chỉ SCENARIO mở rộng enum để lưu SIMULATED_ADDITION. MySQL gốc localhost:3306 và Dashboard 8080 giữ nguyên. Hai bản sao giữ dữ liệu ngoài Q2 để đối chiếu bất biến, không triển khai tăng kỹ năng cho các kỳ đó; API trial chỉ cho Q2.

Dashboard thử nghiệm phục vụ đúng frontend/admin-web-dashboard/index.html hiện có. Không tạo index.html hoặc website demo thay thế. Nginx chỉ gắn bộ chuyển Analytics, nhãn và API cùng origin vào phản hồi tại cổng 8180. Mã Analytics/skill_metrics là cùng nguồn của Dashboard hiện tại; tỷ lệ được tính từ MySQL qua tài khoản chỉ GRANT SELECT. API trial chặn mọi POST/PUT/DELETE để không chạy pipeline hoặc chức năng ghi qua môi trường thử nghiệm. Các chức năng khác vẫn dùng bản gốc 8080.

SO SÁNH TỪ API MYSQL THẬT CỦA HAI BẢN SAO
'''+ '\n'.join(samples)+f'''
Supply trong SCENARIO bao gồm mô phỏng, không phải năng lực ứng viên đã được xác nhận. Gap có thể tăng nếu Demand tăng nhiều hơn Supply; không sửa số để ép Gap giảm.
Chi tiết 160 dòng ngành/kỹ năng: metrics_before_after.csv và metrics_before_after.json. Có {validation['jp_target_shortfall_rows']} dòng chưa đạt mức tăng JP tối thiểu. Kịch bản CV đạt khoảng của 160 dòng; CV mới được xác minh vẫn bằng 0, nên không coi đây là hoàn thành mục tiêu Supply thật.

KIỂM TRA ĐÃ CHẠY
- {validation['passed']} kiểm tra API/MySQL đạt: DISTINCT/counts/rates/Gap, nhãn, giữ mẫu số, kỹ năng bị ẩn, loại ngoài HARD/TOOL không đổi, bộ lọc HN/HCM/Đà Nẵng, API ngoài Q2 bị chặn, mọi POST bị từ chối.
- {bindings['passed']} kiểm tra đơn vị mã binding đạt: BASELINE/SCENARIO, HARD/TOOL, khóa Q2 và nhãn không nhận mô phỏng là kỹ năng thật. Đây là kiểm tra mã, không phải kiểm tra ảnh render trong trình duyệt.
- BASELINE khớp API Production Q2. 60 bảng Production vẫn cùng hash với snapshot, extraction_source Production vẫn là enum cv_llm/self_declared/course.
- Đã dry-run rollback trong MySQL SCENARIO: xóa đúng 471+1.550 cặp trong một transaction, đối chiếu toàn bộ dữ liệu với baseline, sau đó ROLLBACK transaction đó. Vì vậy kịch bản hiện vẫn còn để người dùng xem.
- Kiểm tra UI trực tiếp chưa thực hiện được: trình duyệt tích hợp timeout; Computer Use báo “Computer Use was not approved to use Cốc Cốc”. Không tiếp tục điều khiển hoặc dùng cách khác để vượt quyền ứng dụng. Đã kiểm tra HTML phục vụ đúng file, injection và endpoint bằng HTTP; chưa khẳng định giao diện/biểu đồ đã được quan sát trực quan.

GIỮ HAY ROLLBACK
Hiện chỉ giữ phiên thử nghiệm đang chạy, chưa đưa thay đổi JP/CV vào Production. Không tự suy diễn phê duyệt này thành quyền thêm enum/cột/bảng vào Production hoặc triển khai các kỳ khác.
Nếu người dùng quyết định rollback sau khi xem, executor đã chuẩn bị:
  python verification/deploy_approved_q2_trial.py rollback --confirm-isolated-q2
Lệnh này chỉ dùng sau chỉ đạo rollback rõ ràng; CHƯA CHẠY. Nó khóa đích hostname/port cô lập, xóa đúng cặp trong apply_receipt.json với thuộc tính/provenance dự kiến, đối chiếu hash với baseline rồi mới commit. Nếu có sai lệch thì hủy transaction. Không DROP/TRUNCATE/reset volumes, không xóa dữ liệu cũ. Schema enum mở rộng chỉ còn trên clone; không có ảnh hưởng Production.
SQL từng cặp để review (toàn bộ DML đã comment): rollback_pairs_REVIEW_ONLY.sql.

BACKUP VÀ KHÔI PHỤC DỊCH VỤ THỬ NGHIỆM
snapshot_manifest.json và private_backup/*.json.gz: backup độc lập ngoài MySQL với SHA dữ liệu/SHA tệp. apply_receipt.json: danh sách cặp thật sự đã commit vào SCENARIO. rollback_dry_run.json: bằng chứng thử hoàn tác. Không công khai private_runtime.json/trial.env vì có mật khẩu riêng của môi trường thử nghiệm.
Để chạy lại dịch vụ sau khi Docker khởi động (không reset volumes, không nạp lại dữ liệu):
  docker compose --project-name skillled_q2_trial --env-file outputs/approved_q2_trial_20261128/trial.env -f verification/trial_q2/compose.yml up -d
Không chạy initialize/apply lần nữa; executor có chốt từ chối áp dụng hai lần.

Tệp yêu cầu phê duyệt nhận được dừng giữa câu ở mục V.3. Đợt này bám phần đã nhận: thử nghiệm cô lập, Q2, nhãn mô phỏng, bảo vệ Production và chuẩn bị rollback; không suy diễn các quyền ghi Production bổ sung từ phần chưa có.
Không tạo Excel mô phỏng mới, không sửa FE nguồn/thiết kế gốc, không commit/push/PR/merge. Q3/Q4/ALL/2025 và các nhiệm vụ khác tiếp tục giữ riêng, không tự mở rộng.
'''
 (OUT/'HUONG_DAN_XEM_VA_ROLLBACK.txt').write_text(report,encoding='utf8')
 files=['input_workbooks_read.json','snapshot_manifest.json','preflight.json','apply_receipt.json','rollback_dry_run.json','rollback_pairs_REVIEW_ONLY.sql','metrics_before_after.csv','validation_results.json','live_verification.json','ui_binding_tests.json','HUONG_DAN_XEM_VA_ROLLBACK.txt']
 final={'status':'TRIAL_RUNNING_PENDING_USER_REVIEW','production_modified':False,'production_schema':original_enum,'baseline_url':'http://127.0.0.1:8180/?trial_mode=baseline','scenario_url':'http://127.0.0.1:8180/?trial_mode=scenario','jp_trial_inserted':471,'cv_trial_simulated_inserted':1550,'cv_verified_new':0,'actual_browser_visual_check':'NOT_COMPLETED_APP_CONTROL_PERMISSION_DENIED','rollback_tested':True,'files_sha256':{n:hashlib.sha256((OUT/n).read_bytes()).hexdigest() for n in files}}
 v.write('handover_receipt.json',final);print(json.dumps({k:x for k,x in final.items() if k!='files_sha256'},ensure_ascii=False))
if __name__=='__main__':main()
