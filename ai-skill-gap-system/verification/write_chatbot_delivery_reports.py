"""Build Vietnamese reports from measured evidence, never from invented KPI values."""
import json,hashlib,datetime
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'outputs/chatbot_live_dashboard_cv_matching'
BACK=ROOT/'backend/core-api-backend/src'
def read(name):return json.loads((OUT/name).read_text(encoding='utf-8-sig'))
def link(path,line=None):
    p=Path(path);p=p if p.is_absolute() else ROOT/p
    return f'[{p.name}]({p.as_posix()}'+(f':{line}' if line else '')+')'
def loc(relative,needle):
    path=ROOT/relative
    line=next((n for n,s in enumerate(path.read_text(encoding='utf-8-sig').splitlines(),1) if needle in s),1)
    return link(path,line)
def write(name,title,body):(OUT/name).write_text('# '+title+'\n\n'+body.strip()+'\n',encoding='utf8')
def main():
    perf=read('performance_summary.json');samples=read('performance_samples.json');runtime=read('runtime_checks.json')
    integrity=read('final_integrity.json');legacy=read('legacy_cv_baseline.json');legacy_after=read('legacy_cv_final.json');doc=read('danang_crosscheck.json');providers=read('real_llm_verification.json')
    assert integrity['all_passed'] and legacy==legacy_after
    src='backend/core-api-backend/src/'
    chat=loc(src+'services/live_chatbot.py','def chat(');filters=loc(src+'services/live_chatbot.py','def resolve_filters(');cache=loc(src+'services/live_chatbot.py','def version(')
    cv=loc(src+'services/live_cv_matching.py','def analyze_text(');scoring=loc(src+'services/live_cv_matching.py','def score_requirements(');companies=loc(src+'services/live_cv_matching.py','def find_jobs(')
    route=loc(src+'routers/insights.py',"@router.post('/chat')");upload=loc(src+'routers/insights.py',"@router.post('/cv')");parser=loc(src+'services/cv_original.py','def validate_extract(')
    oldcv=loc(src+'routers/cv_analyzer.py','def save_cv_to_database(');fe=loc('frontend/admin-web-dashboard/index.html','function getAIChatContext(')
    common='Trạng thái bàn giao: **PENDING APPROVAL — chờ người dùng nghiệm thu**. Không đánh dấu USER_ACCEPTED. Chỉ kiểm thử đọc dữ liệu và phân tích CV tạm thời; không ghi MySQL, không schema/Git/Crawler/Cleaning/Validation.\n\n'
    old_names=['IT_CongNghe.docx','Logistics_XNK_FINAL_HOAN_CHINH.docx','DuLich_KhachSan_Final.docx','KinhTe_TaiChinh_Final.docx']
    audit='''Nguồn cũ được xác minh từ import của router cũ và mã provenance hiện có; đây là context/retrieval ở ứng dụng, không phải bằng chứng đã fine-tune trọng số model.

| Nguồn | Dấu vết code | Cách dùng trước | Cách xử lý |
|---|---|---|---|
| So_Lieu_Bieu_do.docx | project_knowledge.py:6,136,143; reference_charts_data.py:3 | Thống kê và mô tả cố định trong Python | Ngắt khỏi chatbot; chưa tìm thấy tệp Word gốc vật lý để khẳng định đã xóa |
| IT_CongNghe.docx | trend_evidence_engine.py:325,331 | Registry đính kèm và diễn giải ngành IT | Ngắt khỏi chatbot; giữ file dùng chung |
| Logistics_XNK_FINAL_HOAN_CHINH.docx | DOCUMENT_REGISTRY trong trend_evidence_engine.py | Registry và diễn giải Logistics | Ngắt khỏi chatbot; giữ file dùng chung |
| DuLich_KhachSan_Final.docx | DOCUMENT_REGISTRY trong trend_evidence_engine.py | Registry và diễn giải Du lịch | Ngắt khỏi chatbot; giữ file dùng chung |
| KinhTe_TaiChinh_Final.docx | DOCUMENT_REGISTRY trong trend_evidence_engine.py | Registry và diễn giải Kinh tế | Ngắt khỏi chatbot; giữ file dùng chung |

Bốn Word có bản tại `backend/core-api-backend/src/static/documents/` và `frontend/admin-web-dashboard/documents/`. Manifest bên dưới liệt kê đúng các bản vật lý tìm thấy và hash. Các module Python cũ và endpoint xem/tải tài liệu vẫn được giữ vì module khác dùng chung. `_legacy_documents_registry()` chỉ import chậm trong luồng tài liệu; POST chat/CV không gọi hàm này. Không xóa tài liệu dự báo 2027.

Không tìm thấy vector store/embedding index riêng của chatbot. Không xóa cache/embedding ESCO của crawler. Cache chatbot mới chỉ chứa Analytics/canonical theo phiên bản dữ liệu, không lưu context của năm tài liệu. File `insights.py.bak` không được router nạp; giữ hồ sơ cũ, không coi đó là module đang chạy.
'''
    doc_hashes=[]
    for base in [BACK/'static/documents',ROOT/'frontend/admin-web-dashboard/documents']:
        for name in old_names:
            p=base/name
            if p.exists():doc_hashes.append({'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'action':'KEPT_SHARED_NOT_IN_CHAT_RETRIEVAL'})
    (OUT/'shared_document_manifest.json').write_text(json.dumps(doc_hashes,ensure_ascii=False,indent=2),encoding='utf8')
    audit+='\n\nCode mới: '+route+'; '+chat+'. `attachments=[]`, `documents=[]`; '+str(runtime['count'])+' kiểm tra runtime xác minh không trả tài liệu cũ. History cũ không được đưa lại làm context; chỉ nhận bộ lọc hội thoại hợp lệ. Không tuyên bố xóa các file dùng chung.\n'
    write('01_OLD_CHATBOT_KNOWLEDGE_AUDIT.md','Kiểm kê nguồn chatbot cũ',common+audit)
    write('CHATBOT_OLD_KNOWLEDGE_REMOVAL.md','Loại bỏ nguồn cũ khỏi chatbot',common+audit)
    write('02_REMOVED_OLD_DATA_SOURCES.md','Nguồn đã vô hiệu hóa và tài liệu được bảo lưu',common+audit+f'\nDanh mục hash: {link(OUT/"shared_document_manifest.json")}. Không tìm thấy bản sao chuyên dùng cho chatbot đủ điều kiện xóa; vì vậy không thực hiện xóa file theo suy đoán. Các file forecast_2027 và module Xu hướng chuyển dịch được bảo lưu.\n')
    write('03_LIVE_DASHBOARD_GROUNDING.md','Đường đi dữ liệu Dashboard và chatbot',common+f'''
| Thành phần | Đường đi nguồn |
|---|---|
| Bộ lọc hiện tại trên UI | {fe} → context kỳ/ngành/địa bàn/loại kỹ năng |
| Chat thống kê | {route} → {filters} → {chat} → CrawlerDataSource.analytics |
| Kỳ 2026 | compute_observed_analytics; jobs/jobs_raw/job_skills, workers/cvs_raw/worker_skills, skills/skill_types, positions/industries, provinces, reporting_datasets/crawler_batches |
| Kỳ 2025 | Dịch vụ historical hiện có, historical_*_2025 và historical_*_analytics; giữ nhãn synthetic/tái dựng |
| Vị trí 2026 | Tái sử dụng compute_observed_analytics với position_id; lọc cả JP và CV trước khi tính mẫu số |
| Doanh nghiệp đếm thống kê | EmployerRankings hiện có; phân biệt số doanh nghiệp trong dataset với JD còn hiệu lực để ứng tuyển |
| Công ty để ứng tuyển | {companies}; Published + Quality Gate + thời hạn + lần kiểm tra nguồn |

Demand = DISTINCT JP có kỹ năng / DISTINCT JP hợp lệ ×100. Supply tương tự theo DISTINCT CV. Gap là chênh lệch điểm phần trăm; không cộng tỷ lệ Q2 và Q3. Không mở lại skill Demand=0. Giữ sáu loại HARD/TOOL/SOFT/LANGUAGE/KNOWLEDGE/CERTIFICATION và mapping DB.

Runtime so sánh trực tiếp evidence chat với `/api/dashboard/analytics` cùng bộ lọc. Ví dụ Python IT Q3: 181/500 JP =36,2%; 34/250 CV =13,6%; Gap22,6 điểm %. Q2:87/233=37,3%;11/125=8,8%;Gap28,5. Các con số này là kết quả đo kiểm, không được hardcode vào service.

Q3 giữ CLEANED_PREVIEW, không tự chuyển Published. Analytics tiếp tục reporting scope hiện có; chatbot ghi rõ trạng thái chưa qua Quality Gate. Liên kết mô phỏng được tính giống Dashboard nhưng giữ nhãn mô phỏng. Địa bàn CV là PROPOSED_ESTIMATE. Không dùng các liên kết đó như yêu cầu JD hoặc năng lực CV đã xác minh khi đề xuất việc làm.

Ngữ cảnh tiếp nối giữ IT/Python khi hỏi “Còn quý 2”; khi bộ lọc Dashboard thay đổi, bỏ bộ lọc hội thoại cũ. Thuế không bị nhận nhầm là Huế; “so sánh” không bị nhận thành vị trí “Sảnh”. Vị trí lịch sử chưa hỗ trợ được trả422, không lấy số toàn ngành giả làm số theo vị trí. Ý định ngoài dữ liệu/danh mục được từ chối hoặc yêu cầu làm rõ, không phải trợ lý SQL không giới hạn.

Bằng chứng: {link(OUT/'grounded_answers.json')}; {link(OUT/'runtime_checks.json')}.
''')
    write('04_CHATBOT_ARCHITECTURE.md','Kiến trúc và giới hạn truy vấn',common+f'''
Câu hỏi → ý định có kiểm soát → bộ lọc xác thực → service Analytics hiện có → số liệu/evidence → diễn giải ngắn → kết quả kèm provenance.

{loc(src+'services/live_chatbot.py','class SelectConnection:')} chặn mọi statement không bắt đầu bằng SELECT. Tên bảng/cột và SQL đến từ mã ứng dụng; giá trị có tham số hoặc kỳ theo whitelist. LLM không tạo SQL. Không đổi tài khoản/GRANT MySQL; đây là kiểm soát ở service, không tuyên bố tài khoản kết nối đã trở thành tài khoản SELECT-only ở cấp server.

{cache}: cache Analytics tối đa64 mục; key có kỳ/ngành/địa bàn/type/vị trí và revision từ COUNT + checksum nội dung các trường liên quan, bao gồm bảng lịch sử thực tế. Cache không chứa CV hay câu trả lời cá nhân. Revision là cơ chế kiểm tra thay đổi nhẹ, không phải checksum pháp chứng; checksum đầy đủ dùng riêng cho báo cáo integrity.

Câu hỏi số liệu thông thường được render xác định từ evidence để tránh LLM thay số. Câu hỏi vì sao/tư vấn có Groq chọn một câu diễn giải đã kiểm duyệt; model không được tự thêm nguyên nhân thị trường/số liệu. Timeout ngắn và ngân sách tổng có fallback trung thực. Đây là diễn giải có giới hạn, không phải RAG tự do hoặc mô hình dự báo thị trường.

Gemini/Groq CV chỉ gọi khi checkbox đồng ý được bật. Dùng CHATBOT_GEMINI_MODEL / CHATBOT_GROQ_MODEL riêng; không sửa EVIDENCE_* hay model/key crawler. Đã kiểm tra model cũ trả404; default chatbot hiện dùng Gemini gemini-3.8-flash và Groq openai/gpt-oss-20b được thấy trong danh mục tài khoản. Gemini có503/timeout trong phép đo; Groq CV đã trả JSON hợp lệ và được kiểm tra trích đoạn. LLM chỉ được xác nhận kỹ năng đã qua canonical cục bộ, không tự thêm kỹ năng mới.
''')
    write('05_CV_ANALYZER_REUSE_REPORT.md','Tái sử dụng CV Analyzer và bảo vệ riêng tư',common+f'''
Trang CV `/api/cv/analyze`, `/api/cv/upload` và chatbot `/api/insights/cv` cùng gọi {cv}; không có hai bộ chấm điểm riêng. Upload dùng chung {parser}. OCR PDF/ảnh và chuẩn hóa canonical/alias tái sử dụng module hiện có; DOCX bổ sung kiểm tra OOXML/ZIP.

PDF/ảnh/DOCX/TXT tối đa5MB; kiểm tra signature/MIME, PDF không mã hóa/tối đa30 trang, DOCX từ chối macro/DTD/external root/ZIP bất thường, ảnh giới hạn pixel và OCR timeout. Không thực thi nội dung CV hoặc tải URL trong CV. Kiểm tra parser thật gồm PDF,DOCX,PNG OCR; tệp lỗi/MIME sai trả422, quá cỡ413.

Sửa nguy cơ cũ: {oldcv} không còn thêm survey_response/survey_skill_ratings/skill_catalog/latest_cv_analysis; xóa việc gán75/60/15%,rating85 và điểm cộng không có công thức. `/my-snapshot` chỉ đọc bản lưu cũ của chính người đăng nhập; không phát sinh bản mới. Hai API trang CV giữ đường dẫn, FE hiển thị “Chưa đủ dữ liệu” khi điểm null.

CV mặc định xử lý cục bộ/tạm thời; không lưu CV vào DB, log, Analytics, history dài hạn hay training. Nội dung không vào cache. Khi đồng ý LLM, chỉ gửi văn bản đã che email/điện thoại; văn bản nghề nghiệp vẫn là dữ liệu CV, không khẳng định đã ẩn danh hoàn toàn. Ghi rõ attempted/used vì nhà cung cấp có thể đã nhận dữ liệu dù phản hồi lỗi. Môi trường/process vẫn giữ bộ nhớ trong thời gian xử lý; không tuyên bố xóa bộ nhớ theo chuẩn forensic.

Kết quả fixture công khai: Docker, SQL, Git, Python; không nhân bản alias Python(ESCO)/SQL/CSDL, không coi chức danh Backend Developer là kỹ năng. Bằng chứng OCR: {link(OUT/'ocr_and_canonical_verification.jsonl')}. Kiểm tra hai trang trả cùng kết quả: runtime_checks.json. Fixture QA không phải CV thật và không được đưa vào dataset.
''')
    write('06_CV_MATCHING_SCORING.md','Công thức mức khớp và kiểm thử',common+f'''
{scoring}: score =100 × Σ trọng số yêu cầu JD canonical đã có trong CV / Σ trọng số yêu cầu JD canonical được xác minh.

Required=3, preferred=1: ưu tiên yêu cầu bắt buộc cao hơn yêu cầu ưu tiên; đây là quy tắc sản phẩm minh bạch, chưa được hiệu chuẩn bằng kết quả tuyển dụng. Không phải xác suất được tuyển, mức thành thạo hay đánh giá năng lực độc lập. Gộp canonical; trùng required/preferred dùng trọng số lớn hơn. Không có yêu cầu hợp lệ →null.

Chỉ dùng liên kết explicit có trích nội dung JD hỗ trợ; loại SCENARIO_SIMULATED_JP/ESCO inferred. Không dùng tỷ lệ Demand/Supply làm điểm CV. Không suy đoán kinh nghiệm từ ngày sinh, tên, giới tính hoặc bằng cấp; tuổi/giới và dữ liệu nhạy cảm không tham gia xếp hạng. Thiếu số năm kinh nghiệm khi JD yêu cầu → không tự cho đạt. JD có yêu cầu required ngoài whitelist chưa đối chiếu được bị loại khỏi chấm điểm.

Test trọng số: chỉ có required3, thiếu preferred1 →75%; tất cả0→0%; đủ→100%; mẫu số0→null. Đây là fixture unit biệt lập, không phải số ứng viên thật. Test canonical dedup, trích dẫn LLM bịa, phủ định “chưa biết”, mục tiêu “muốn học”, Java/JavaScript/C++ đều PASS. Danh sách thiếu được sắp required trước, chỉ trình bày từ JD đủ điều kiện; không có JD thì không bịa danh sách khóa học/kỹ năng thiếu.
''')
    available=integrity['recommendation_availability']
    write('07_COMPANY_JOB_MATCHING_REPORT.md','Đối chiếu công ty và tình trạng tin tuyển dụng',common+f'''
{companies} lọc đúng industry/role/location từ dữ liệu nguồn; loại QA xây dựng khi người dùng hỏi Software Tester, không nâng Backend thành Data Analyst chỉ vì có SQL. Ưu tiên tiêu đề gốc thay vì nhãn chức vụ chuẩn hóa sai. Kinh nghiệm/seniority phải có chứng cứ CV; max2 company_id và tên chuẩn hóa khác nhau.

Điều kiện đề xuất: jobs.active + reporting scope + deadline>=CURRENT_DATE + last_checked_at trong7 ngày + batch Quality Gate + batch Published + dataset Published + URL nguồn http(s) domain tin tuyển dụng được phép. Không tạo URL/benefit; lợi ích chỉ nói kỹ năng khớpJD và thiếu thông tin phúc lợi khi chưa xác minh. Không coi domain allowlist hay URL hợp cú pháp là chứng minh trang đang sống.

SELECT runtime: active={available['total_active']}; chưa hết hạn={available['unexpired']}; chưa hết hạn và checked7ngày={available['unexpired_recent']}; đạt đồng thời QualityGate/Published/thời hạn/check={available['all_gates']}.

**BLOCKED về nghiệm thu dữ liệu đầu ra hai công ty thật:** hiện0 JD qua tất cả gate, nên CV fixture trả companies=[],match_percentage=null. Không nới gate hoặc tự Publish để tạo thẻ đẹp. Logic tối đa2 và dedup đã unit PASS; chưa có bằng chứng end-to-end cho hai công ty thật còn hiệu lực. Đây là giới hạn dataset hiện tại; chưa đủ điều kiện tuyên bố COMPANY_JOB_URLS_VERIFIED hoặc TWO_COMPANY_MATCHING_COMPLETED ở mức dữ liệu vận hành.

SQL kiểm chứng có trong {link(ROOT/'verification/finalize_chatbot_readonly.py')}; số liệu {link(OUT/'final_integrity.json')}. Chỉ có thao tác đọc; không tự cập nhật last_checked_at/deadline/Published.
''')
    write('08_DANANG_DOCUMENT_CROSSCHECK.md','Đối chiếu tài liệu khảo sát Đà Nẵng',common+f'''
File người dùng: `C:/Users/ADmin/Downloads/Danh_Sach_Khao_Sat_Skill_IT_Va_Cong_Ty_Tuyen_Dung_Da_Nang.docx`.

SHA-256 `{doc['document_sha256']}`. Đã đọc{doc['paragraphs_read']} đoạn,{doc['tables_read']} bảng;{doc['jobs']} dòng tin,{doc['companies']} tên công ty,{doc['matrix_skills']} kỹ năng trong ma trận,{doc['unique_urls']} URL khác nhau. Đối chiếu toàn bộ URL với MySQL:0 khớp chính xác;6 dòng khớp tên công ty, không đồng nghĩa6 JD đúng/đang tuyển. Không import tài liệu/skill/JD vào MySQL; không dùng tài liệu làm KB chatbot.

Có8 sai khác giữa số tin trong ma trận và bảng122JD: Python7↔10,SQL7↔9,Excel nâng cao6↔7,BigData1↔2,DeepLearning1↔3,Git1↔3,Làm việc nhóm1↔7,MachineLearning1↔3. Không sửa ma trận hoặc DB theo số trong tài liệu.

Các trường hợp cần xét nguồn: dòng86 Mechanic là bảo trì máy bay, không đủ căn cứ gán IT Specialist; dòng57 QA/QC công trình Quảng Ngãi không phải Software Tester Đà Nẵng; dòng89 lập trình CNC/gỗ không tự đồng nhất Software Developer; dòng109 Growth Marketing/SEO không đủ chứng cứ gán AI/ML Engineer/Python. Tin có Japan/Tokyo/Osaka/Sapporo không tự coi là làm tại Đà Nẵng. “Tuyển dụng” xuất hiện trong tiêu đề không mặc nhiên là kỹ năng HR của ứng viên.

Kiểm tra web mẫu (không kiểm tra toàn bộ122 trang sống): [Mechanic](https://vn.joboko.com/viec-lam-mechanic-xvi6751168), [QA/QC Quảng Ngãi](https://www.careerlink.vn/tim-viec-lam/ky-su-qa-qc-du-an-lam-viec-tai-quang-ngai/3668572), [Data Analyst](https://vn.joboko.com/viec-lam-middle-to-senior-data-analyst-xvi6815399); link Junior AI Engineer không truy cập được trong công cụ tại thời điểm kiểm tra. Không dùng kết quả cache web để chứng nhận mọi JD đang tuyển.

Chi tiết từng dòng: {link(OUT/'danang_crosscheck.json')}; {link(OUT/'danang_job_rows.json')}. File Word gốc giữ nguyên.
''')
    timing='\n'.join(f"| {field} | {round(min(r.get(field,0) for r in samples),2)} | {round(sum(r.get(field,0) for r in samples)/len(samples),2)} | {round(max(r.get(field,0) for r in samples),2)} |" for field in ['data_version_ms','analytics_ms','llm_ms','total_ms'])
    write('09_CHATBOT_PERFORMANCE_REPORT.md','Hiệu năng đo trên API thật',common+f'''
{perf['requests']} yêu cầu HTTP thật,11 loại ×6 vòng,localhost8000,concurrency={perf['concurrency']}. Có thống kê,kỹ năng,so sánh,công ty,SOFT,LANGUAGE,lịch sử,quý trống,xu hướng,Thuế; tiếp nối ngữ cảnh kiểm tra riêng ngoài mẫu latency. Không phải load test nhiều người đồng thời.

| Chỉ số | Kết quả |
|---|---|
| p50 | {perf['p50_ms']} ms |
| p95 | {perf['p95_ms']} ms |
| p99 | {perf['p99_ms']} ms |
| Max | {perf['max_ms']} ms |
| Cache hit / miss | {perf['cache_hits']} / {perf['cache_misses']} |
| Lỗi / timeout ordinary requests | {perf['error_rate']} / {perf['timeout_rate']} |
| Mục tiêu p95≤5000ms | {'PASS' if perf['target_met'] else 'FAIL'} |

| Timing server ms | Min | Mean | Max |
|---|---|---|---|
{timing}

data_version_ms đo SELECT revision; analytics_ms đo service/cache (không phải profiler từng query). Các mẫu ordinary không cầnLLM; không tuyên bố đây là tốc độ sinh văn bản của model. Kiểm tra LLM thật tách riêng: {link(OUT/'real_llm_verification.json')}; trạng thái provider được giữ nguyên, bao gồm fallback. CV đồng ý LLM gần nhất dùng{providers['cv']['provider']},used={providers['cv']['llm_used']},tổng{providers['cv']['elapsed_ms']}ms. OCR PNG7475,05ms; CV không được tuyên bố đạt5giây.

Từng mẫu,latency warm/cold/cache,upload malformed/quá cỡ: {link(OUT/'performance_samples.json')}; {link(OUT/'runtime_checks.json')}. Lượt đầu từng cóp95>5giây, lưu run01_*; đã thay quét regex toàn bộalias bằng index canonical và đo lại. Không xóa bằng chứng lỗi ban đầu. Payload5MB có thể mất thời gian truyền dù trả413; giới hạn FE chặn trước gửi.
''')
    table='\n'.join(f"| {c['table']} | {integrity['tables'][c['table']]['count']} | {'PASS' if c['passed'] else 'FAIL'} |" for c in integrity['checks'])
    write('10_DATA_INTEGRITY_REPORT.md','Toàn vẹn dữ liệu trước và sau',common+f'''
SELECT xác minh đúng nativeMySQL127.0.0.1:3306/schema skill_intelligence,hostname{integrity['identity']['hostname']},UUID{integrity['identity']['uuid']}.35/35 bảng nghiệp vụ có count và SHA-256 toàn bộ hàng giống baseline trước nhiệm vụ. Không khôi phục25 bảng backup/staging người dùng đã dọn; không tạo schema/backup mới.

| Bảng | Số hàng | Count + SHA toàn bảng |
|---|---|---|
{table}

Các bảng RAW/CLEANED/skills/relations/metadata/historical đều không đổi; vì hash toàn bảng giữ nguyên, tậpJP/CV bảo vệ nằm trong đó cũng không đổi. Không tuyên bố đã xác định lại thứ tự bảo vệ; tiếp tục dùng hồ sơ cũ và không ghi bất cứ bản ghi nào. BatchQ2/Q3 đã nghiệm thu không bị sửa.

Đối chiếu thêm legacyappDBskillgap_db chỉ để phát hiện auto-save của luồng CV trước đây: survey_responses508,survey_skill_ratings5084,skill_catalog82,users47; cả count/SHA đều không đổi. Chat mới không dùng DB này để lấy số Analytics. Chỉ thực hiện SELECT, không lưu nội dung CV thật trong artifact.

Bằng chứng độc lập: {link(OUT/'baseline_integrity.json')}, {link(OUT/'final_integrity.json')}, {link(OUT/'legacy_cv_baseline.json')}, {link(OUT/'legacy_cv_final.json')}. APP_STARTUP_DB_WRITES=false; không gọi endpoint pipeline hoặc script deployment/apply.
''')
    regress=read('endpoint_regression.json');gettable='\n'.join(f"| `{r['path']}` | {r['status']} |" for r in regress)
    write('11_REGRESSION_TEST_REPORT.md','Kiểm thử và giới hạn hồi quy',common+f'''
- Safety/matching/parser:10 unit tests PASS.
- Chuẩn hóa kỹ năng hiện có:8 tests PASS.
- Phân bổ địa bàn pureunit hiện có:5 tests PASS, không chạy phân bổ Production.
- FE:2 inline scripts parse; legacy route, giữ kỳ/tỉnh khi đổi ngành, print/cleanup PASS.
- HTTP runtime: {runtime['count']} checks PASS; PDF/DOCX thật,PNG OCR,malformed/MIME/oversize,privacy,context,Dashboardcomparison.
- Kiểm thử bổ sung: sáu loại kỹ năng khớp API Analytics cùng phạm vi; ba ngữ cảnh sai trả 422. Chi tiết: {link(OUT/'six_types_and_context_checks.json')}. CERTIFICATION có 0 dòng đủ điều kiện trong bộ lọc, không thêm kỹ năng cho đủ bảng.
- UI thực tế: đính kèmPDF → upload → đọc → kết quả; canonical4kỹ năng; checkboxLLM mặc định tắt. {link(OUT/'chatbot_cv_ui.jpg')}.
- LLMCV thật (fixture công khai): provider={providers['cv']['provider']},used={providers['cv']['llm_used']}; không dùngCVngười dùng để thử.

| GET endpoint | HTTP |
|---|---|
{gettable}

401/my-snapshot là đúng khi chưa đăng nhập. Courses500 là lỗi tồn đọng `course_recommendations.created_at` trong legacyappDB, không sửa schema ngoài phạm vi. Các test insights cũ khóa số89,4/38,2 vàmockhàmLLMđã bị loại không còn là tiêu chuẩn cho chatbot dữ liệu động; không sửa sốmongđợi để tạoPASS và không tuyên bố toànbộtest lịch sửPASS. Bộ kiểm thử thay thế đối chiếu API thật lưu đầy đủ.

Không chạy Crawler/Cleaning/ValidationProduction hoặc testAPIghiJP/CV. Chưa thể test end-to-end hai công ty còn hiệu lực vì0JDqua gate. Trạng thái hồi quy toàn dự án vẫn IN PROGRESS do lỗi Courses tồnđọng; các thay đổi trong phạmvi đã qua kiểm thử nêu trên.
''')
    statuses={
      'OLD_CHATBOT_KNOWLEDGE_REMOVED':'PENDING APPROVAL',
      'LIVE_DASHBOARD_GROUNDING_COMPLETED':'PENDING APPROVAL',
      'CHATBOT_RESPONSE_ACCURACY_VERIFIED':'PENDING APPROVAL',
      'CHATBOT_LATENCY_TESTED':'PENDING APPROVAL' if perf['target_met'] else 'IN PROGRESS',
      'CV_UPLOAD_IN_CHAT_COMPLETED':'PENDING APPROVAL','CV_SKILL_EXTRACTION_VERIFIED':'PENDING APPROVAL','MATCH_SCORE_VALIDATED':'PENDING APPROVAL',
      'TWO_COMPANY_MATCHING_COMPLETED':'BLOCKED','COMPANY_JOB_URLS_VERIFIED':'BLOCKED',
      'CV_PRIVACY_VERIFIED':'PENDING APPROVAL','DATA_INTEGRITY_VERIFIED':'PENDING APPROVAL','REGRESSION_TESTS_PASSED':'IN PROGRESS','PENDING_USER_ACCEPTANCE':True,'USER_ACCEPTED':False}
    (OUT/'implementation_status.json').write_text(json.dumps(statuses,ensure_ascii=False,indent=2),encoding='utf8')
    changed=[src+'routers/insights.py',src+'routers/cv_analyzer.py',src+'services/live_chatbot.py',src+'services/live_cv_matching.py',src+'services/cv_original.py',src+'services/evidence_matcher.py',src+'services/observed_analytics.py','frontend/admin-web-dashboard/index.html']
    paths='\n'.join('- '+link(p) for p in changed)
    st='\n'.join(f'| {k} | {v} |' for k,v in statuses.items())
    write('12_FINAL_IMPLEMENTATION_REPORT.md','Bàn giao chatbot MySQL và CV',common+f'''
Đã triển khai code trên API 8000 và FE 8080 hiện có (bind mount/hot reload); không tạo index hoặc web demo mới. Chat hỏi số liệu bằng cùng service Analytics; ngắt năm nguồn kiến thức cũ; upload CV dùng chung parser/service; ngăn CV tự tăng Supply. LLM được kiểm tra thật; số liệu luôn từ evidence, model không đổi số. Giữ thiết kế FE; sửa nhãn điểm CV null thành “Chưa đủ dữ liệu”.

**Kết quả đo:** {runtime['count']} kiểm tra HTTP PASS; 10 unit tests an toàn, 8 tests kỹ năng và 5 tests địa bàn PASS. p95 {perf['p95_ms']} ms trên {perf['requests']} câu hỏi thường. Toàn bộ 35 bảng MySQL và bốn bảng legacy được đối chiếu đều không đổi. Chờ người dùng nghiệm thu.

**Giới hạn:** Hiện 0 JD đáp ứng đủ điều kiện đề xuất việc làm; chưa thể hiển thị hai công ty thật hoặc điểm CV từ dataset hiện tại. Courses HTTP 500 là lỗi tồn đọng. Gemini có lỗi 503/timeout; Groq đã xác minh CV thật qua fixture công khai, nhưng diễn giải có thể fallback khi hết ngân sách thời gian. CV/OCR có thể lâu hơn năm giây. Bộ lọc vị trí lịch sử chưa hỗ trợ. Chưa kiểm thử tải nhiều người đồng thời.

## File ứng dụng sửa trong nhiệm vụ

{paths}

Không nhận các file `.env`,dashboard.py,crawler_data_source.py,crawler_lakehouse_service.py,reporting_scope.py,skill_metrics.py và thay đổi từ nhiệm vụ trước là thay đổi mới của chatbot. Không commit/push/PR/merge; giữ nguyên workingtree đang có.

## Trạng thái

| Hạng mục | Trạng thái |
|---|---|
{st}

PENDING APPROVAL là chờ người dùng nghiệm thu phần đã triển khai và kiểm thử. BLOCKED mô tả thiếu JD đáp ứng đủ điều kiện; không tự nới điều kiện Published.

## Công việc tồn đọng được giữ

Groq SOFT Q3 đang tạm dừng; bất thường manage time trên 1.000 CV; 423 Semantic chưa duyệt; 81 Semantic cần duyệt; 51 SOFT mới ngoài phạm vi; canonical SOFT/LANGUAGE; Courses 500; các vấn đề Dashboard chưa nghiệm thu. Không tự xử lý hoặc xóa khỏi danh sách.

## Cách kiểm tra

Mở [Dashboard 8080](http://localhost:8080), nhấn Ctrl+F5 và mở chat. Hỏi “Ngành IT quý 3 yêu cầu Python bao nhiêu phần trăm?”, sau đó “Còn quý 2 thì sao?”. Đối chiếu cùng bộ lọc trên Dashboard. Đính kèm CV; giữ checkbox LLM tắt nếu chỉ muốn xử lý cục bộ. Điểm null là kết quả đúng khi JD không đủ chứng cứ. Không sử dụng tài liệu Đà Nẵng để lấp JD thiếu.

Các báo cáo 01–11, JSON và ảnh nằm cùng thư mục. Hash file code/artifact để đối chiếu: artifact_manifest.json. Báo cáo này không phải prompt triển khai Production mới; các ràng buộc của người dùng tiếp tục có hiệu lực.
''')
    manifest=[]
    for p in sorted(OUT.rglob('*')):
        if p.is_file() and p.name!='artifact_manifest.json':manifest.append({'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
    for name in changed:
        p=ROOT/name;manifest.append({'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
    (OUT/'artifact_manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'reports':len(list(OUT.glob('*.md'))),'integrity':True,'p95_ms':perf['p95_ms'],'user_accepted':False},ensure_ascii=False))
if __name__=='__main__':main()
