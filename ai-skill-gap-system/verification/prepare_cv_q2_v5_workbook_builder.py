"""Reuse the reviewed V4 workbook layout; append V5 classification/progress."""
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
source=ROOT/'scratch/enrichment_workbook_20261127/clean_cv_v4.mjs'
target=source.with_name('clean_cv_v5.mjs')
text=source.read_text(encoding='utf8').replace('outputs/clean_cv_q2_hard_tool_20261128_v4','outputs/clean_cv_q2_hard_tool_20261128_v5')
for old,new in [('summary_v4.json','summary_v5.json'),('targets_v4.json','targets_v5.json'),('tests_v4.json','tests_v5.json'),('snapshot_manifest.json','reuse_v4_validation.json')]:text=text.replace(old,new)
text=text.replace("x.skill,x.type,x.status,'NO'","x.skill,x.type,x.classification,'NO'")
text=text.replace("'Q2/2026 — nguồn CV SẠCH; mô phỏng tách riêng. Chưa có SQL ghi Production; không cần CV RAW.'","'V5 — CHỈ Q2/2026. Supply thật CHƯA ĐẠT mục tiêu; mô phỏng tách riêng; không có SQL ghi.'")
start=text.index('wb.recalculate();')
extra="""
const classified=await read('classified_1550.json');const cl=add('Phan loai 1550',['Dòng V4','Worker ID','Skill ID','Skill','Type','Ngành ID','Period','Classification','Liên kết hiện tại','Trường bằng chứng sạch','Bằng chứng sạch','Lý do','Cho phép Production'],classified.map(x=>[x.v4_row,x.worker_id,x.skill_id,x.skill,x.type,x.industry_id,x.period,x.classification,x.current_link_status,x.evidence_field,x.evidence_value,x.reason,x.production_allowed?'YES':'NO']));cl.getRange('H4:M4').format.columnWidth=52;
const truth=await read('verified_cv_links.json');const vs=add('Lien ket xac minh',['Worker ID','Skill ID','Skill','Type','Ngành ID','Period','Trường bằng chứng','Bằng chứng sạch','Trạng thái'],truth.map(x=>[x.worker_id,x.skill_id,x.skill,x.type,x.industry_id,x.period,x.evidence_field,x.evidence_value,x.classification]));vs.getRange('A3').values=[['0 VERIFIED_MISSING_LINK — không có SQL INSERT đủ căn cứ.']];
const excluded=await read('excluded_clean_labels.json');add('Nhan sach bi loai',['Worker ID','Ngành ID','Nhãn sạch','Canonical','Classification','Lý do'],excluded.map(x=>[x.worker_id,x.industry_id,x.clean_label,x.canonical,x.classification,x.reason]));
const progress=await read('actual_target_progress.json');const ps=add('Muc tieu that chua dat',['Ngành ID','Skill ID','Skill','Type','Nhóm','CV cần thêm min','CV xác minh thêm','CV còn thiếu chứng cứ','Mục tiêu Supply thật','Kịch bản mô phỏng'],progress.map(t=>[t.industry_id,t.skill_id,t.skill,t.type,t.group,t.min_links,t.verified_selected,t.verified_shortfall,'CHƯA ĐẠT TỪ BẰNG CHỨNG HIỆN CÓ',t.scenario_target_status]));ps.getRange('H4:J4').format.columnWidth=58;
const oq=wb.worksheets.getItem('Tong quan');oq.getRange('C4').format.columnWidth=110;oq.getRange('A21:C21').values=[['Phân loại lại 1.550 dòng','1550 SIMULATED_ADDITION','0 EXISTING/VERIFIED/REJECTED trong 1550; 789 liên kết cũ và 2 nhãn bị loại báo cáo riêng']];oq.getRange('A22:C22').values=[['Mục tiêu Supply thật','CHƯA ĐẠT — 160 dòng','PASS kiểm tra không phải PASS tăng Supply thật; 0 liên kết có bằng chứng mới']];oq.getRange('A21:C22').format={font:{name:'Arial',size:10},wrapText:true,rowHeight:48};
"""
text=text[:start]+extra+text[start:]
text=text.replace("const file=await SpreadsheetFile.exportXlsx(wb);await file.save(out+'/SkillLed_LAB_Clean_CV_Q2_HARD_TOOL_2026_Review_v4.xlsx');console.log('exported v4');", "const destination='D:/Kynang/ai-skill-gap-system/reports/SkillLed_LAB_Clean_CV_Q2_HARD_TOOL_2026_Review_v5.xlsx';const file=await SpreadsheetFile.exportXlsx(wb);await file.save(destination);console.log('exported v5 '+destination);")
target.write_text(text,encoding='utf8')
print(target)
