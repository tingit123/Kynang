"""Write the actual handover, SQL manifests and compare recorded UI with live API evidence."""
import json,re,hashlib,collections
import deploy_jp_target_q2 as a
p=a.p;d=a.d;OUT=p.OUT

def main():
 matrix=p.read('ui_matrix.json');checks=[];inds={'IT & Công nghệ':'IT','Du lịch & Khách sạn':'tourism','Logistics & XNK':'logistics','Kinh tế & Tài chính':'economics'}
 assert len(matrix)==24 and len({(x['mode'],x['industry'],x['kind']) for x in matrix})==24
 for x in matrix:
  payload=p.read('api_'+x['mode']+'.json');items=payload['industries_detail'][inds[x['industry']]]['skills']
  rows=re.findall(r'([^\n]+) (HARD|TOOL) ·[^\n]+\nNhóm:[^\n]+\n\s*([\d.]+)%\n(\d+) / (\d+) JD\n\s*([\d.]+)%\n(\d+) / (\d+) CV\n\s*([+-][\d.]+) điểm %',x['table'])
  assert rows,('No UI rows parsed',x['mode'],x['industry'],x['kind'])
  for skill,typ,dp,dc,dn,sp,sc,sn,gap in rows:
   matches=[r for r in items if r['skill']==skill.strip() and r['skill_type']==typ];assert len(matches)==1,(skill,matches)
   r=matches[0];assert typ==x['kind'] and float(dp)==r['demand'] and int(dc)==r['demand_count'] and int(dn)==r['demand_denom'] and float(sp)==r['supply'] and int(sc)==r['supply_count'] and int(sn)==r['supply_denom'] and float(gap)==r['gap'],(x['mode'],skill,r)
  checks.append({'mode':x['mode'],'industry':x['industry'],'kind':x['kind'],'visible_rows_matched_to_real_api':len(rows),'passed':True})
 ui={'browser':'ChatGPT in-app browser','chrome_available':False,'coc_coc_used':False,'matrix_combinations':24,'visible_rows_verified':sum(x['visible_rows_matched_to_real_api'] for x in checks),'checks':checks,'visual_scope':'Đã kiểm tra bảng 24 tổ hợp và chụp/đọc biểu đồ IT HARD; không tuyên bố đã chụp mọi biểu đồ mọi tổ hợp.','user_accepted':False}
 p.write('ui_verification.json',ui)
 proposals=p.read('jp_target_manifest.json');inserts=[];rollbacks=[]
 for x in proposals:
  j,s=x['job_id'],x['skill_id'];source=x['source'];extract=x['extraction_source']
  inserts.append(f"INSERT INTO job_skills (job_id,skill_id,requirement_level,extraction_source,confidence_score,source) VALUES ({j},{s},'mentioned','{extract}',NULL,'{source}');")
  rollbacks.append(f"DELETE FROM job_skills WHERE job_id={j} AND skill_id={s} AND source='{source}' AND extraction_source='{extract}' AND requirement_level='mentioned' AND confidence_score IS NULL;")
 header="-- CHỈ THAM KHẢO: MySQL cô lập skillled-q2-jp-target:13310; KHÔNG CHẠY PRODUCTION.\n-- Dùng executor có kiểm tra hostname, manifest và checksum. Các dòng dưới được comment để tránh chạy nhầm.\n"
 (OUT/'jp_target_sql_review.sql').write_text(header+'\n'.join('-- '+s for s in inserts),encoding='utf8')
 (OUT/'rollback_level_1_review.sql').write_text(header+'\n'.join('-- '+s for s in rollbacks),encoding='utf8')
 old=d.read('apply_receipt.json')
 for x in old['jp_inserted']:rollbacks.append(f"DELETE FROM job_skills WHERE job_id={x['job_id']} AND skill_id={x['skill_id']} AND source='explicit' AND extraction_source='llm' AND requirement_level='{x['requirement_level']}' AND confidence_score IS NULL;")
 for x in old['cv_inserted']:rollbacks.append(f"DELETE FROM worker_skills WHERE worker_id={x['worker_id']} AND skill_id={x['skill_id']} AND extraction_source='SIMULATED_ADDITION' AND proficiency_level IS NULL AND confidence_score IS NULL;")
 (OUT/'rollback_level_2_review.sql').write_text(header+'\n'.join('-- '+s for s in rollbacks),encoding='utf8')
 validation=p.read('validation_results.json');versions=p.read('source_version_comparison.json');metrics=p.read('metrics_three_modes.json');group=collections.Counter((r['industry'],r['skill_type'],r['rank_group']) for r in metrics)
 p.csvwrite('frozen_rank_groups.csv',[{'industry':i,'type':t,'group':g,'skill_count':n} for (i,t,g),n in group.items()])
 statuses={'BASELINE_VERIFIED':True,'V3_V5_VERIFIED':True,'JP_TARGET_SCENARIO_READY':True,'DASHBOARD_VERIFIED':'24 bảng khớp API; biểu đồ IT HARD đã xem; các biểu đồ còn lại chưa kiểm tra trực quan toàn bộ','ROLLBACK_READY':True,'USER_ACCEPTED':False,'production_write_approval':'PENDING APPROVAL — không yêu cầu ghi Production trong batch này','Q3':'TODO — tiếp tục tạm dừng','2026_ALL':'TODO — ngoài phạm vi','frontend_prior_handover_checksum':'DIFFERS — không do lần sửa này, không ghi đè'}
 p.write('handover_receipt.json',{'statuses':statuses,'validation_passed':validation['passed'],'targets_verified':160,'ui':ui,'cv_links_preserved':1550,'jp_links_new':len(proposals),'classification':dict(collections.Counter(x['classification'] for x in proposals)),'source_versions':versions,'production_mutations':0})
 lines=['BÁO CÁO JP TARGET Q2/2026 — CHỜ NGƯỜI DÙNG NGHIỆM THU','',
 'Mở Dashboard: http://127.0.0.1:8180/?trial_mode=jp_target',
 'Đối chiếu: ?trial_mode=baseline và ?trial_mode=scenario. Chỉ Q2/2026. Chọn ngành và HARD/TOOL ngay trên giao diện.',
 '',
 'Nguyên nhân: 471 liên kết V3 chỉ sửa thiếu liên kết có bằng chứng; không đủ để đạt khoảng tăng mục tiêu. 129/160 dòng còn thiếu tổng cộng 2.757 liên kết. Phần tăng mới tính từ BASELINE, đã trừ V3, không cộng lại toàn bộ mức tăng.',
 'Đã COMMIT riêng máy chủ skillled-q2-jp-target, cổng 13310: 257 SOURCE_VERIFIED_SUPPLEMENT và 2.500 SCENARIO_SIMULATED_JP. Không sửa mô tả RAW/CLEANED. Liên kết mô phỏng có source/extraction_source=SCENARIO_SIMULATED_JP, requirement_level=mentioned, confidence=NULL. Có bằng chứng mới dùng explicit và lưu trích đoạn/SHA trong manifest.',
 'BASELINE 13308 và SCENARIO V3/V5 13309 giữ nguyên toàn bộ dữ liệu. 1.550 liên kết CV V5 giữ nguyên cả metadata. Không phân bổ lại tỉnh/quý/ngành. Không bổ sung vào 40 JP thuộc hợp danh sách bảo vệ; CV 1–20 giữ nguyên.',
 'Tổng mẫu Q2 không đổi: 998 JP / 500 CV; IT 233 JP, Du lịch 238, Logistics 277, Kinh tế 250; mỗi ngành 125 CV.',
 'Cả 160 dòng HARD/TOOL đã kiểm tra theo khoảng đếm nguyên; nhóm Bottom10 và baseline Demand >50% không tăng JP. Nhóm/thứ hạng baseline được đóng băng; nhóm không chồng lặp.',
 'API dùng lại observed_analytics và skill_metrics hiện có. Adapter chỉ riêng JP TARGET mở rộng điều kiện đọc source explicit OR SCENARIO_SIMULATED_JP. DISTINCT và mẫu số không thay đổi. Các tỷ lệ không hardcode; API và JS dùng no-store.',
 '',
 f"Kiểm thử MySQL/API: {validation['passed']} PASS, 0 lỗi dữ liệu. API trực tiếp 8100 và proxy Dashboard 8180 khớp cả ba chế độ. POST bị chặn 405; kỳ ngoài Q2 bị chặn 422.",
 f"UI: {len(checks)} tổ hợp ngành × HARD/TOOL × chế độ, {ui['visible_rows_verified']} dòng đang hiển thị khớp số đếm, Demand, Supply và Gap của JSON API. Đã xem ảnh biểu đồ IT HARD; không suy diễn PASS hình ảnh cho mọi biểu đồ. Chrome không kết nối; dùng trình duyệt tích hợp, không dùng Cốc Cốc.",
 'Đã sửa lỗi riêng overlay: dropdown HARD/TOOL ban đầu gọi bộ lọc global khác bộ lọc ngành khiến bảng trống. Nay gọi selectExploreSkillType hiện có và đồng bộ nút lọc, giữ API lấy ALL để tránh giao hai loại kỹ năng không tương thích.',
 'Checksum 60 bảng Production khớp snapshot; 60 bảng baseline/scenario khớp; JP TARGET chỉ khác đúng các cặp mới. Hai cấp rollback đã DELETE đúng ID trong transaction thử, kiểm đủ 60 checksum, sau đó ROLLBACK transaction để giữ JP TARGET.',
 '',
 'LƯU Ý PHIÊN BẢN: index.html đang có SHA khác báo cáo trước (last-write quan sát 28/11/2026 10:12:43); lần sửa này không ghi index.html và không tự hoàn nguyên. Hai file analytics/metrics vẫn khớp checksum trước. Xem source_version_comparison.json và validation_first_run_source_drift.json; không tuyên bố nguồn FE giữ nguyên so với báo cáo cũ.',
 '',
 'File sửa/tạo: verification/prepare_jp_target_q2.py; deploy_jp_target_q2.py; verify_jp_target_q2.py; finalize_jp_target_q2.py; deploy_approved_q2_trial.py (bổ sung clone có tên/cổng cố định); trial_q2/compose.yml; trial_api.py; trial-config.js; trial.js; test_trial_bindings.mjs. Không sửa file Frontend Production hoặc source analytics Production trong nhiệm vụ này.',
 '',
 'Rollback đã chuẩn bị, CHƯA thực hiện rollback commit:',
 '  python verification/deploy_jp_target_q2.py rollback 1 --confirm-jp-target  (về V3/V5)',
 '  python verification/deploy_jp_target_q2.py rollback 2 --confirm-jp-target  (về baseline)',
 'Chỉ chọn một cấp rollback từ trạng thái JP TARGET hiện tại. Không chạy lần lượt cả hai lệnh. Executor đối chiếu hostname/cổng và checksum trước khi commit; lỗi sẽ hủy transaction.',
 '',
 'Tài liệu: metrics_three_modes.csv, frozen_demand_plan.json, frozen_rank_groups.csv, context_review.json, jp_target_manifest.json/.csv, snapshot_manifest.json + private_backup (backup độc lập có SHA-256), SQL review, rollback_level_1/2_dry_run.json, validation_results.json, ui_matrix.json, ui_verification.json, ba ảnh ui_*_it_hard.jpg.',
 'Trạng thái: JP_TARGET_SCENARIO_READY / ROLLBACK_READY; PENDING APPROVAL (người dùng nghiệm thu). Chưa USER_ACCEPTED. Production không được ghi. Q3 và 2026_ALL vẫn TODO/tạm dừng. Không commit/push/PR/merge.',
 '',
 'Ví dụ IT HARD (Demand baseline → V3 → JP TARGET; Supply V5 giữ nguyên):']
 for x in metrics:
  if x['industry']=='IT' and x['skill_name'] in ['Python','Java','Kiểm thử','Phân tích yêu cầu','JavaScript']:
   lines.append(f"{x['skill_name']}: {x['demand_baseline']}% → {x['demand_v3']}% → {x['demand_final']}%; Supply {x['supply_final']}%; Gap {x['gap_final']} điểm %; {x['demand_final_count']}/{x['jp_denom']} JP.")
 (OUT/'BAO_CAO_KET_QUA_JP_TARGET.txt').write_text('\n'.join(lines),encoding='utf8')
 files=['BAO_CAO_KET_QUA_JP_TARGET.txt','jp_target_manifest.json','metrics_three_modes.csv','ui_matrix.json','ui_verification.json','validation_results.json','rollback_level_1_dry_run.json','rollback_level_2_dry_run.json','ui_baseline_it_hard.jpg','ui_scenario_it_hard.jpg','ui_jp_target_it_hard.jpg']
 p.write('delivery_sha256.json',{n:hashlib.sha256((OUT/n).read_bytes()).hexdigest() for n in files})
 print(json.dumps({'api_mysql_checks':validation['passed'],'ui_combinations':24,'ui_visible_rows_matched':ui['visible_rows_verified'],'source_drift_reported':len(validation['source_version_drift'])},ensure_ascii=False))

if __name__=='__main__':main()
