"""Build a review packet, including a task-only diff. No Git or database mutations."""
import json,hashlib,difflib,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/chatbox_cv_employer_matching'
def read(name):return json.loads((OUT/name).read_text(encoding='utf-8-sig'))
def link(name):return '['+Path(name).name+']('+str((ROOT/name).resolve()).replace('\\','/')+')'
def main():
    protected=read('protected_verification.json');integrity=read('data_final_integrity.json');perf=read('performance_summary.json');smoke=read('final_code_smoke.json');doc=read('document_source_receipt.json');samples=read('real_llm_samples.json')
    assert all(protected.values()) and integrity['all_unchanged']
    sources=['frontend/admin-web-dashboard/index.html','frontend/admin-web-dashboard/src/chatbox-cv.js','frontend/admin-web-dashboard/src/chatbox-cv.css','backend/core-api-backend/src/routers/insights.py','backend/core-api-backend/src/services/chatbot_cv_analysis.py','backend/core-api-backend/src/services/chatbot_cv_parser.py','backend/core-api-backend/src/services/chatbot_cv_catalog.py','backend/core-api-backend/src/services/chatbot_employer_matching.py','backend/core-api-backend/src/static/chatbot/danang_employers.json']
    tests=['backend/core-api-backend/tests/test_chatbox_cv_independent.py','verification/chatbox_task_baseline.py','verification/extract_chatbox_employer_source.py','verification/wire_chatbox_composer.py','verification/test_chatbox_cv_runtime.py','verification/report_chatbox_cv_delivery.py']
    manifest=[];diff=[]
    for name in sources+tests:
        p=ROOT/name;before=OUT/(p.name+'.before')
        old=before.read_text(encoding='utf-8-sig').splitlines(keepends=True) if before.exists() else []
        new=p.read_text(encoding='utf-8-sig').splitlines(keepends=True)
        diff.extend(difflib.unified_diff(old,new,fromfile='a/ai-skill-gap-system/'+name if old else '/dev/null',tofile='b/ai-skill-gap-system/'+name))
        manifest.append({'path':name,'scope':'application' if name in sources else 'verification','sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
    (OUT/'task_changes.patch').write_text(''.join(diff),encoding='utf8')
    tracked=subprocess.check_output(['git','diff','--','frontend/admin-web-dashboard/index.html','backend/core-api-backend/src/routers/insights.py'],cwd=ROOT)
    (OUT/'git_diff_tracked.patch').write_bytes(tracked)
    (OUT/'changed_files.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
    (OUT/'git_status_after.txt').write_bytes(subprocess.check_output(['git','status','--short'],cwd=ROOT))
    protection_rows='\n'.join('| `'+k+'` | '+('Không đổi' if v else 'FAIL')+' |' for k,v in protected.items())
    result_rows='\n'.join('| '+x['case']+' | '+str(x['status'])+' | '+str(x['elapsed_ms'])+' | '+str(x['result'].get('target_role','Không có kết quả'))+' |' for x in samples)
    source_list='\n'.join('- '+link(x) for x in sources)
    test_list='\n'.join('- '+link(x) for x in tests)
    final_ok=smoke[0]['status']==200
    final_companies=smoke[0]['response'].get('companies',[])
    more=smoke[1]['response'].get('companies',[]) if len(smoke)>1 else []
    company_rows='\n'.join('| '+str(c['number'])+' | '+c['company_name']+' | '+c['position']+' | Tài liệu tham khảo, chưa xác minh còn tuyển |' for c in final_companies+more)
    body=f'''# Bàn giao AI Chatbox — 30/11/2026

**PENDING USER APPROVAL — NOT COMMITTED — NOT PUSHED**

Chỉ thay đổi AI Chatbox. CV Analyzer đã khôi phục là chức năng được bảo vệ, không phải nhiệm vụ cần sửa lại. Không commit, push, PR, merge, tag hoặc release. Nhánh kiểm tra: `Loc`.

## 1. Thành phần Chatbox đã thay đổi

Chatbox dùng state, file JavaScript và CSS riêng; backend có parser/OCR, phân tích LLM, cache danh mục và đối chiếu doanh nghiệp riêng. Không import router `cv_analyzer`, không gọi `/api/cv/analyze` hoặc `/api/cv/upload`. Chỉ đọc utility kiểm tra định dạng hiện có mà không sửa nó; OCR ảnh/scan được tối ưu riêng trong Chatbox.

## 2. Khối hiển thị đã loại bỏ

Đã bỏ khối upload lớn, ô mục tiêu riêng, checkbox dài, nút phân tích riêng, nhãn MySQL/kỳ/JP/CV và phiên bản trong thanh Chatbox. Không bỏ bộ lọc hoặc provenance khỏi Dashboard. Context kỳ/ngành/địa bàn vẫn được truyền nội bộ khi hỏi số liệu; các câu trả lời thống kê vẫn phải giữ ý nghĩa nguồn dữ liệu. Không nạp lại năm tài liệu Chatbot cũ.

## 3. Nút + và quyền riêng tư

Thanh nhập có `+`, ô yêu cầu, micro và gửi. Nút + mở chọn PDF/JPG/JPEG/PNG/WEBP/DOCX/TXT; hiển thị tên tệp, ảnh xem trước cục bộ và nút X. Có thể nhập yêu cầu cùng tệp. Khi gửi lần đầu, Chatbox hỏi “Cho phép gửi nội dung CV tới Gemini/Groq để phân tích trong phiên này?” với Đồng ý và gửi/Hủy. Backend cũng từ chối HTTP428 nếu chưa có consent. Chọn tệp, xem trước hoặc hủy chưa gửi CV tới LLM.

Tiến độ upload dùng số byte thực; sau đó hiển thị đang đọc/phân tích. Lỗi có nút thử lại; không chuyển sang trang CV. Lịch sử trong phiên không bị xóa khi đính kèm hay xem thêm công ty. Chat mới xóa ngữ cảnh và gọi endpoint quên phiên.

## 4. Pipeline LLM thực tế

CV → kiểm tra tệp/đọc văn bản/OCR → một request LLM có JSON → xác minh trích dẫn nguyên văn → mapping danh mục canonical/alias hiện có → đối chiếu MySQL và tài liệu khảo sát → phản hồi trong chat.

Provider đã đo: Groq `openai/gpt-oss-120b`, là default Chatbox hiện có; không thay `.env`, key hoặc model của CV Analyzer/Crawler. LLM được gọi thật, không lấy kết quả mẫu thay thế. Khi nhà cung cấp lỗi/timeout/JSON không hợp lệ, trả503 và cho thử lại. Có thông báo riêng khi provider trả429,401,403; không suy đoán mọi lỗi là hết quota.

Số liệu CV chỉ lưu tạm trong RAM theo token ngẫu nhiên, tối đa30 phút/64 phiên. Không lưu file hoặc một trường toàn văn CV sau request; ngữ cảnh còn chứa hồ sơ phân tích và các trích đoạn cần thiết để đối chiếu. Không ghi MySQL, log CV hoặc dùng CV của người khác. Token chỉ gửi trong request body, không trong URL; backend restart sẽ làm mất phiên. Cache dùng chung chỉ chứa danh mục kỹ năng, có revision từ nội dung bảng, không chứa CV.

## 5. Nhận diện chức vụ và nhận xét

Các fixture khác nhau đã cho kết quả Software Developer, Frontend Developer Intern và Accountant. LLM phải có quote thật cho vai trò, mức nghề nghiệp, số năm kinh nghiệm và nhận xét. Không dùng tuổi làm số năm kinh nghiệm. Mức Senior/Intern chỉ được giữ khi quote có dấu hiệu tương ứng, không tự nâng cấp từ danh sách công nghệ.

Nhận xét UI có mục Nhận Xét Chuyên Sâu Của AI Về Hồ Sơ và nút mở căn cứ trong CV. Ghi nhận UI thật trước tinh chỉnh cuối: render53,5ms; từ gửi đến kết quả khoảng5094ms. Đây là một phép đo UI, không phải p95 trình duyệt.

## 6. Kỹ năng đã có và Skill Gap

Kỹ năng phải có quote trong chính CV và ánh xạ được canonical/alias hiện có; không tự tạo skill/skill type. Kỹ năng có quote nhưng chưa ánh xạ được được ghi riêng, không âm thầm thêm vào DB. Phân biệt HARD/TOOL/SOFT/LANGUAGE/KNOWLEDGE/CERTIFICATION theo danh mục hiện hành.

**Skill Gap chính thức chỉ tính khi có JD MySQL đủ điều kiện và kỹ năng được JD gốc xác nhận.** Các kỹ năng từ khảo sát được trình bày riêng là gợi ý cần đối chiếu, không biến thành yêu cầu JD đã xác minh. Cách diễn đạt là “chưa tìm thấy bằng chứng trong CV”, không kết luận ứng viên không biết. Không hiển thị phần trăm vì hiện chưa đủ bằng chứng JD để chấm điểm cho những hồ sơ kiểm thử này.

## 7. Đối chiếu tài liệu doanh nghiệp với MySQL

File thật: `C:/Users/ADmin/Downloads/{doc['source_filename']}`. SHA-256 `{doc['source_sha256']}`. Đã trích xuất trực tiếp122 dòng/122 URL từ Word; không tạo tài liệu cùng tên giả. Asset Chatbox mang nhãn `DOCUMENT_REFERENCE_UNVERIFIED_CURRENT_RECRUITMENT`, có rowID và hash nguồn.

MySQL chỉ SELECT. Tin để ứng tuyển phải active, cùng reporting scope, Quality Gate, batch/dataset Published, còn hạn và kiểm tra nguồn trong7 ngày. Không dùng RAW/REJECTED, không nới điều kiện khi không có tin. Liên kết mô phỏng không được dùng làm bằng chứng JD. Tài liệu khảo sát có thể giúp chọn doanh nghiệp để tìm hiểu nhưng không khẳng định đang tuyển hoặc địa điểm làm việc đã xác minh. Tiêu đề gốc ưu tiên hơn nhãn chuẩn hóa; loại các trường hợp cơ khí/CNC/QA xây dựng/marketing bị gán nhầm IT.

## 8. Kết quả doanh nghiệp ban đầu

Lần kiểm tra code cuối: HTTP{smoke[0]['status']}, khoảng{smoke[0]['elapsed_ms']}ms, {len(final_companies)} doanh nghiệp. Tất cả dưới đây là **tham khảo**, không phải tin đang tuyển đã xác minh.

| Thứ tự | Doanh nghiệp | Vị trí từ nguồn | Tình trạng |
|---|---|---|---|
{company_rows}

Không gợi ý Senior cho Intern chỉ vì cùng Python; không gợi ý Intern cho Senior trừ khi người dùng chủ động chọn mục tiêu đó. Một kỹ năng công cụ/ngoại ngữ/soft đơn lẻ không đủ để đề xuất. Đã loại trường hợp hồ sơ Senior được gợi ý thực tập Gimbal chỉ vì cùng Git khi kiểm tra UI phát hiện.

## 9. Xem thêm và ngữ cảnh

Ban đầu tối đa3 doanh nghiệp, xem thêm tối đa4. Dedupe theo tên chuẩn hóa; giữ ordinal toàn cuộc hội thoại kể cả sau đổi mục tiêu. Phép đo cuối trả thêm{len(more)} công ty khác vì chỉ còn từng ấy doanh nghiệp đủ căn cứ, kèm giải thích không tạo thêm cho đủ số lượng. “Công ty thứ5” được kiểm tra trước và sau đổi mục tiêu; cùng một doanh nghiệp. Xem thêm và đổi mục tiêu không phân tích lại CV và có `llm_calls=0`.

## 10. Lợi ích và nguồn bằng chứng

Mỗi thẻ có tên, vị trí, lý do khớp, tối đa4 kỹ năng cần đối chiếu, địa điểm/giới hạn xác minh, link nguồn. Phúc lợi chính thức hiện để trống với thông báo chưa đủ căn cứ; không bịa lương/thưởng/remote/mentoring. Lợi ích phát triển nghề nghiệp được ghi là nhận định theo vị trí và kỹ năng, không phải cam kết doanh nghiệp. Link tài liệu luôn ghi “Link tham khảo — chưa xác minh còn tuyển”.

## 11. Hiệu năng và lỗi thật

Lượt đầu chưa đạt: OCR ảnh có timeout và p95 cao; giữ nguyên bằng chứng `run01_*`. Đã tối ưu Tesseract riêng bằng process-local OMP_THREAD_LIMIT=1, không đổi môi trường OCR của trang CV gốc. Canonical được nạp song song với LLM, cache theo revision; tạo index alias cho khớp tài liệu thay vì quét mọi kỹ năng trên mỗi dòng.

Benchmark sau tối ưu: {perf['requests']} request, {perf['success']} thành công; p50 **{perf['p50_ms']}ms**, p95 **{perf['p95_ms']}ms trên các lượt thành công**. Tỷ lệ vượt9giây: {perf['over_9s_rate']*100:.0f}%; tỷ lệ request lỗi: {(1-perf['success']/perf['requests'])*100:.0f}%. Có1lượt503, không được tính là phân tích thành công hoặc che đi để tuyên bố100% PASS. Lượt thử lại cuối đã thành công và được lưu riêng, không thay mẫu benchmark lỗi. Mỗi lượt thành công chỉ1callLLM; đọc/OCR, LLM, query, matching và validation đều có timing riêng. Không bảo đảm tải nhiều người đồng thời hoặc mọi dạng PDF scan.

| Fixture công khai | HTTP | Tổng ms | Chức vụ nhận diện/mục tiêu |
|---|---|---|---|
{result_rows}

## 12. Bằng chứng giữ nguyên CV Analyzer

Hash trước và sau được đối chiếu, không lấy baseline lại sau khi sửa.

| Thành phần bảo vệ | Kết quả |
|---|---|
{protection_rows}

Toàn bộ HTML ngoài hai vùng Chatbox được băm sau khi loại đúng các vùng được phép và script include mới. Vì vậy trang `#/cv-upload`, hàm renderCV, MatchScore, SkillGap, LearningRoadmap, LLM gốc, API gốc và các trang khác không bị chỉnh sửa. Không chạy lại script restore CV; không sửa `cv_analyzer.py`/`cv_original.py`.

## 13. Regression và toàn vẹn MySQL

- 9 unit tests mới PASS: quote/canonical, provider không khả dụng, nghề nghiệp chưa xác định, mức kinh nghiệm, tool đơn lẻ, token/xóa phiên, phân trang/ordinal và đổi mục tiêu.
- Hai inline scripts FE parse; legacy route, giữ bộ lọc khi đổi ngành và print/cleanup PASS. `git diff --check` không có lỗi whitespace.
- Dashboard Python Q2/Q3 được đối chiếu trực tiếp với Analytics, không thay công thức.
- {integrity['tables']} bảng MySQL có cùng count/SHA toàn bộ hàng trước/sau; không thay jobs/workers/skill relations/canonical/batch/kỳ/Published hoặc dữ liệu bảo vệ.
- Không gọi API CV Analyzer để tránh tác vụ ngoài phạm vi; source/contract/UI gốc được xác minh bằng hash đầy đủ. Không giả lập kết quả của trang đó để báo regressionPASS.
- UI thực tế đã kiểm tra: +, xem trước tên file, X, hủy consent, gửi LLM sau consent, nhận xét/quote/skills/cards. Lần browser chọn tệp cuối bị gián đoạn do công cụ, nên **chưa ghi nhận thao tác click “xem thêm” trên UI sau tinh chỉnh cuối**. API đã kiểm tra đầy đủ hành vi đó. Micro giữ nguyên handler byte-for-byte, không kiểm tra thu âm phần cứng và không giả vờ đã thu âm.

## 14. Danh sách file và Git diff để duyệt

File ứng dụng:

{source_list}

Kiểm thử và hồ sơ đối chiếu:

{test_list}

`task_changes.patch` gồm thay đổi đúng nhiệm vụ so với file trước khi sửa, kể cả file mới. `git_diff_tracked.patch` là Git diff của hai file tracked đã đổi. Không đưa các script/bản backup đã có từ nhiệm vụ trước vào danh sách thay đổi mới. `changed_files.json` chứa hash từng file để đối chiếu. Không có thao tác Git ghi nào được thực hiện.

## 15. Giới hạn và trạng thái

Chờ người dùng nghiệm thu giao diện cuối; không tự đặt USER_ACCEPTED. Benchmark có lỗi provider thực tế; phản hồi lỗi và thử lại là hành vi có chủ đích, không có fallback giả. Một số ngành/mức kinh nghiệm có0doanh nghiệp đủ căn cứ trong tài liệu IT này; không tạo thêm. Chưa có phép kiểm thử dương tính bằng JD MySQL đang tuyển đủ gate trong dataset hiện tại; các thẻ thực nghiệm là tham khảo. Không dùng tài liệu để chứng nhận mọi JD còn sống.

Tiếp tục bảo lưu các nhiệm vụ SOFTQ3 đang tạm dừng, bất thường Supply/manage time,423Semantic,81trường hợp chờ duyệt,51phát hiện ngoài phạm vi,canonicalSOFT/LANGUAGE,Courses500 và các vấn đề Dashboard chưa nghiệm thu. Không xử lý hoặc bỏ chúng trong nhiệm vụ này. CV Analyzer đã được người dùng xác nhận khôi phục thành công, không liệt kê lại như lỗi cần sửa.

**PENDING USER APPROVAL — NOT COMMITTED — NOT PUSHED**
'''
    (OUT/'README.md').write_text(body,encoding='utf8')
    status={'state':'PENDING USER APPROVAL — NOT COMMITTED — NOT PUSHED','cv_analyzer_unchanged':all(protected.values()),'mysql_unchanged':integrity['all_unchanged'],'real_llm_verified':final_ok,'unit_tests_passed':9,'benchmark_total':perf['requests'],'benchmark_success':perf['success'],'ui_final_more_click':'NOT_VERIFIED_TOOL_INTERRUPTION','microphone_hardware':'NOT_TESTED_HANDLER_UNCHANGED','user_accepted':False,'committed':False,'pushed':False}
    (OUT/'status.json').write_text(json.dumps(status,ensure_ascii=False,indent=2),encoding='utf8')
    (OUT/'ui_measurement.json').write_text(json.dumps({'actual_observed_ui':True,'render_ms':53.5,'client_total_ms':5094,'file':'public backend.pdf','consent_checked_before_send':True,'final_filechooser_interrupted':True,'not_a_percentile':True},indent=2),encoding='utf8')
    print(json.dumps({'application_files':len(sources),'verification_files':len(tests),'protected_unchanged':True,'mysql_unchanged':True,'p95_ms':perf['p95_ms'],'state':status['state']},ensure_ascii=True))
if __name__=='__main__':main()
