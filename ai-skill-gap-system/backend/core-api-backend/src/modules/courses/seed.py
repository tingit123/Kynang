"""Idempotent seed catalog (>= 12 AI courses) for the AI Courses Marketplace."""
import secrets
from sqlalchemy.orm import Session

from src.core.security import get_password_hash
from src.models.user import User, CourseProvider
from src.modules.courses.model import (
    CoursePlatformSetting,
    MarketplaceCourse,
    CourseOrder,
)
from src.modules.courses.service import (
    DEFAULT_COMMISSION_RATE,
    COMMISSION_SETTING_KEY,
    calculate_commission_split,
    dump_json_list,
    now_iso,
)

DEMO_SELLERS = [
    {
        "key": "platform",
        "email": "academy.platform@example.com",
        "full_name": "Skill Lens Lab Academy",
        "contact": "support@skilllenslab.local · Học trực tiếp trên nền tảng",
        "website": "https://coursera.org",
        "description": "Các khóa học AI miễn phí do đội ngũ Skill Lens Lab trực tiếp thiết kế với phòng học tương tác, Lab thực hành và Quiz.",
    },
    {
        "key": "mekong",
        "email": "academy.mekong@example.com",
        "full_name": "Học Viện Mekong AI",
        "contact": "academy.mekong@example.com · Zalo: 0901.234.567",
        "website": "https://mekongai.example.com",
        "description": "Đào tạo AI thực chiến cho sinh viên và nhân sự văn phòng vùng ĐBSCL.",
    },
    {
        "key": "delta",
        "email": "deltatech.lab@example.com",
        "full_name": "Delta Tech AI Lab",
        "contact": "deltatech.lab@example.com · Zalo: 0909.686.889",
        "website": "https://deltatech.example.com",
        "description": "Đội ngũ kỹ sư AI/MLOps chuyên đào tạo RAG, LLM API và Agent doanh nghiệp.",
    },
    {
        "key": "creative",
        "email": "creative.cantho@example.com",
        "full_name": "Cần Thơ Creative AI Studio",
        "contact": "creative.cantho@example.com · Zalo: 0918.555.321",
        "website": "https://creativeai.example.com",
        "description": "Ứng dụng AI vào Marketing, Nội dung số và Phát triển sự nghiệp.",
    },
]

SEED_AI_COURSES = [
    {
        "slug": "genai_free",
        "course_source": "platform",
        "seller_key": "platform",
        "title": "GenAI & Prompt Engineering Thực Chiến cho Người Mới",
        "subtitle": "Khóa học tương tác miễn phí trên web: Nền tảng viết Prompt chuẩn 5 thành phần, Lab AI & Quiz.",
        "category": "AI Cơ Bản",
        "level": "Cơ bản",
        "format": "Phòng học tương tác trên Web (Video + Lab AI + Quiz)",
        "duration": "4 tuần • 12 giờ học",
        "instructor": "Skill Lens Lab · GDG Mekong",
        "price": 0,
        "original_price": 0,
        "cover_badge": "MIỄN PHÍ TRÊN WEB",
        "rating": 4.9,
        "enroll_count": 320,
        "is_featured": True,
        "course_url": "https://learn.microsoft.com/en-us/training/paths/get-started-with-generative-ai/",
        "description": "Khóa học tự thiết kế trực tiếp trên Skill Lens Lab giúp bạn hiểu bản chất LLM, nắm vững cấu trúc Prompt chuẩn 5 thành phần, thực hành ngay tại Lab AI và làm bài kiểm tra nhận chứng chỉ.",
        "outcomes": [
            "Hiểu cơ chế vận hành LLMs (Next Token Prediction, Context Window) để phòng chống ảo giác",
            "Thành thạo 5 kỹ thuật Prompt: Role, Few-Shot, Chain-of-Thought, Constraints, Output Format",
            "Áp dụng AI rà soát hợp đồng, tóm tắt tài liệu & phân tích bảng tính văn phòng",
        ],
        "skills": ["Prompt Engineering", "Generative AI", "Chain-of-Thought"],
        "tools": ["ChatGPT", "Google Gemini", "Claude"],
        "syllabus": [
            {
                "module": "Module 1",
                "week": "Tuần 1",
                "title": "Bản Chất LLM & Tư Duy Người + Máy",
                "duration": "3 giờ",
                "lessons": ["LLM sinh văn bản thế nào?", "So sánh ChatGPT, Gemini và Claude", "Kiểm chứng ảo giác (Hallucination)"],
                "lectures": ["LLM sinh từ theo xác suất ngữ cảnh và Attention Mechanism", "So sánh ưu nhược điểm ChatGPT, Gemini và Claude trong công việc", "Nguyên tắc bảo mật & Human-in-the-Loop khi kiểm chứng dữ liệu"],
                "lab": "Lab 1: So sánh phản hồi 3 mô hình trên bài toán rà soát hợp đồng",
                "deliverable": "Bộ Prompt kiểm chứng rủi ro điều khoản pháp lý",
            },
            {
                "module": "Module 2",
                "week": "Tuần 2",
                "title": "Cấu Trúc Prompt Chuẩn 5 Thành Phần & Few-Shot",
                "duration": "3 giờ",
                "lessons": ["Khung Role-Task-Context-Constraints-Format", "Kỹ thuật Few-Shot qua ví dụ", "Ép định dạng Markdown / JSON"],
                "lectures": ["Cấu trúc Prompt chuẩn 5 thành phần giúp giảm 70% sai số", "Kỹ thuật Few-Shot dạy AI bắt chước đúng văn phong doanh nghiệp", "Kỹ thuật Chain-of-Thought (CoT) cho bài toán suy luận từng bước"],
                "lab": "Lab 2: Thiết kế System Prompt chuẩn hóa báo cáo doanh số",
                "deliverable": "Bộ 15 mẫu Prompt phòng ban sẵn sàng sử dụng",
            },
            {
                "module": "Module 3",
                "week": "Tuần 3",
                "title": "Thực Hành Tối Ưu Báo Cáo & Quy Trình Làm Việc",
                "duration": "4 giờ",
                "lessons": ["Tóm tắt tài liệu 100 trang trong 30 giây", "Viết email & đề xuất dự án", "Mini Capstone hoàn thiện trợ lý cá nhân"],
                "lectures": ["Chuẩn hóa quy trình tóm tắt biên bản họp & tài liệu dài", "Tạo dàn ý slide & email phản hồi chuyên nghiệp", "Tổng hợp đồ án cá nhân và làm bài kiểm tra cấp chứng chỉ"],
                "lab": "Lab 3: Tạo hồ sơ đề xuất dự án hoàn chỉnh bằng AI",
                "deliverable": "Hồ sơ dự án Capstone & Chứng nhận hoàn thành",
            },
        ],
        "quiz": [
            {
                "q": "Kỹ thuật Chain-of-Thought (CoT) trong Prompting giải quyết vấn đề gì cốt tử?",
                "options": [
                    "A. Tăng tốc độ mạng khi gọi API",
                    "B. Ép mô hình suy luận từng bước trung gian trước khi kết luận, giảm ảo giác logic",
                    "C. Tự động dịch văn bản sang 100 ngôn ngữ",
                    "D. Bỏ qua kiểm tra bảo mật dữ liệu",
                ],
                "correct": 1,
                "explain": "Chain-of-Thought ép LLM phân tách lập luận từng bước trước khi đưa ra đáp án cuối cùng, cải thiện độ chính xác rõ rệt.",
            },
            {
                "q": "Khi dùng AI rà soát hợp đồng hoặc số liệu kế toán, nguyên tắc quan trọng nhất trong System Prompt là gì?",
                "options": [
                    "A. Cho phép AI tự suy diễn các điều khoản chưa ghi",
                    "B. Cấm AI tự giả định, chỉ trích dẫn trực tiếp số liệu và điều khoản có trong văn bản",
                    "C. Luôn chọn câu trả lời ngắn nhất",
                    "D. Bỏ qua kiểm tra chéo từ con người",
                ],
                "correct": 1,
                "explain": "Nguyên tắc No Assumption & Exact Citation giúp kiểm soát tối đa hiện tượng bịa đặt số liệu.",
            },
        ],
    },
    {
        "slug": "prompt_office_pro",
        "seller_key": "mekong",
        "title": "AI Cho Văn Phòng: ChatGPT, Gemini & Tự Động Hóa Báo Cáo",
        "subtitle": "Tăng 300% tốc độ xử lý văn bản, slide thuyết trình, bảng tính Excel & Google Sheets.",
        "category": "Prompt & Văn Phòng",
        "level": "Cơ bản",
        "format": "Video 4K + 30 Template Prompt",
        "duration": "10 giờ • 16 bài giảng",
        "instructor": "Lê Hoàng Anh",
        "price": 390000,
        "original_price": 690000,
        "cover_badge": "BÁN CHẠY",
        "rating": 4.9,
        "enroll_count": 148,
        "is_featured": True,
        "course_url": "https://www.coursera.org/learn/google-ai-essentials",
        "description": "Dành riêng cho nhân viên văn phòng, hành chính, nhân sự và quản lý dự án muốn biến AI thành trợ lý đắc lực cho Word, Excel, PowerPoint và Gmail.",
        "outcomes": [
            "Tạo công thức Excel phức tạp và làm sạch dữ liệu chỉ trong vài giây",
            "Tự động tạo dàn ý slide, biên bản cuộc họp và email phản hồi chuyên nghiệp",
            "Chuẩn hóa quy trình báo cáo tuần/tháng bằng bộ template Prompt sẵn dùng",
        ],
        "skills": ["AI Office Automation", "Excel Formula with AI", "Business Writing"],
        "tools": ["ChatGPT Plus", "Gemini Workspace", "Gamma", "Excel"],
        "syllabus": [
            {"title": "Module 1: Soạn thảo văn bản & Email đa ngữ cảnh", "duration": "3 giờ", "lessons": ["Viết đề xuất dự án & báo cáo sếp", "Tóm tắt biên bản họp từ file ghi âm", "Chỉnh văn phong chuẩn doanh nghiệp"]},
            {"title": "Module 2: Xử lý bảng tính Excel & Google Sheets với AI", "duration": "4 giờ", "lessons": ["Sinh công thức XLOOKUP, SUMIFS từ mô tả tiếng Việt", "Phân tích bảng doanh số & tìm điểm bất thường", "Viết Apps Script tự động gửi báo cáo"]},
            {"title": "Module 3: Thiết kế Slide & Quản lý tác vụ", "duration": "3 giờ", "lessons": ["Tạo slide thuyết trình nhanh với Gamma", "Lập bảng kế hoạch hành động SMART", "Tổng kết thực hành bộ 30 Prompt văn phòng"]},
        ],
    },
    {
        "slug": "rag_practice",
        "seller_key": "delta",
        "title": "Xây Dựng Chatbot RAG & Trợ Lý Tri Thức Doanh Nghiệp (LangChain + Vector DB)",
        "subtitle": "Thiết kế hệ thống hỏi đáp tài liệu nội bộ chính xác cao với Hybrid Search & Reranking.",
        "category": "Lập Trình AI & RAG",
        "level": "Trung cấp",
        "format": "Code Live + Source Code GitHub",
        "duration": "20 giờ • 5 dự án thực tế",
        "instructor": "KS. Trần Đức Thịnh",
        "price": 1490000,
        "original_price": 2200000,
        "cover_badge": "HOT",
        "rating": 4.9,
        "enroll_count": 86,
        "is_featured": True,
        "course_url": "https://www.deeplearning.ai/short-courses/",
        "description": "Hướng dẫn chi tiết từ A-Z cách xây dựng Chatbot AI đọc PDF, Word, SQL nội bộ mà không bịa đặt câu trả lời, có trích dẫn nguồn rõ ràng và đo lường độ chính xác bằng Ragas.",
        "outcomes": [
            "Thành thạo quy trình Chunking, Embedding, Indexing và Retrieval",
            "Triển khai Qdrant / ChromaDB kết hợp BM25 Hybrid Search",
            "Đóng gói REST API bằng FastAPI và giao diện chat hoàn chỉnh",
        ],
        "skills": ["RAG Architecture", "LangChain", "Vector Database", "FastAPI"],
        "tools": ["Python", "LangChain", "Qdrant", "OpenAI / Gemini API", "FastAPI"],
        "syllabus": [
            {"title": "Module 1: Kiến trúc RAG & Chiến lược Chunking tài liệu", "duration": "5 giờ", "lessons": ["Semantic Chunking cho PDF tiếng Việt", "Chọn mô hình Embedding tối ưu chi phí", "Lưu trữ metadata và lọc quyền truy cập"]},
            {"title": "Module 2: Hybrid Search, Reranking & Chống ảo giác", "duration": "8 giờ", "lessons": ["Kết hợp Vector Search và Keyword BM25", "Tích hợp Cross-Encoder Reranker", "Prompt ép trích dẫn trang nguồn [Source]"]},
            {"title": "Module 3: Đánh giá chất lượng & Triển khai Web App", "duration": "7 giờ", "lessons": ["Đo Faithfulness & Relevance bằng Ragas", "Streaming response qua FastAPI SSE", "Đóng gói Docker sẵn sàng chạy production"]},
        ],
    },
    {
        "slug": "python_ai_starter",
        "course_source": "platform",
        "seller_key": "platform",
        "title": "Python Nền Tảng Cho Kỹ Sư AI & Xử Lý Dữ Liệu",
        "subtitle": "Khóa miễn phí tự thiết kế: Học Python cốt lõi, Pandas và gọi LLM API ngay tại phòng Lab web.",
        "category": "Lập Trình AI & RAG",
        "level": "Cơ bản",
        "format": "Phòng học tương tác trên Web (Lab + Quiz)",
        "duration": "12 giờ • 3 Module",
        "instructor": "Skill Lens Lab · ThS. Phạm Quốc Huy",
        "price": 0,
        "original_price": 0,
        "cover_badge": "MIỄN PHÍ TRÊN WEB",
        "rating": 4.8,
        "enroll_count": 275,
        "is_featured": False,
        "course_url": "https://developers.google.com/edu/python",
        "description": "Khóa học tự thiết kế miễn phí giúp người mới chuyển ngành nắm chắc cú pháp Python hiện đại, xử lý CSV/JSON bằng Pandas và thực hành gọi LLM API trả về JSON có cấu trúc.",
        "outcomes": [
            "Viết code Python sạch với List/Dict comprehension, Typing và Async",
            "Làm sạch dữ liệu bảng bằng Pandas và gọi REST API bằng httpx",
            "Tạo mini script tóm tắt phản hồi khách hàng tự động bằng LLM API",
        ],
        "skills": ["Python", "Pandas", "REST API", "JSON Processing"],
        "tools": ["Python 3.12", "VS Code", "Pandas", "Jupyter Notebook"],
        "syllabus": [
            {
                "module": "Module 1",
                "week": "Tuần 1",
                "title": "Tư Duy Lập Trình Python Cốt Lõi",
                "duration": "4 giờ",
                "lessons": ["Biến, kiểu dữ liệu, hàm & module", "List, Dictionary và xử lý chuỗi tiếng Việt", "Xử lý ngoại lệ và đọc ghi file"],
                "lectures": ["Kiểu dữ liệu cốt lõi & List/Dict Comprehension trong Python 3.12", "Làm việc với chuỗi UTF-8, Pathlib và đọc ghi file CSV/JSON", "Tổ chức module sạch và xử lý ngoại lệ an toàn"],
                "lab": "Lab 1: Chuẩn hóa dữ liệu JSON phản hồi khách hàng",
                "deliverable": "Script Python làm sạch dữ liệu tiếng Việt",
            },
            {
                "module": "Module 2",
                "week": "Tuần 2",
                "title": "Xử Lý Dữ Liệu Với Pandas & REST API",
                "duration": "4 giờ",
                "lessons": ["Đọc lọc CSV/Excel với Pandas", "Gọi API ngoài và parse dữ liệu JSON", "Quản lý môi trường ảo & biến .env an toàn"],
                "lectures": ["Thao tác DataFrame căn bản: lọc, nhóm và tính tổng hợp doanh số", "Gọi HTTP API bất đồng bộ bằng httpx và parse JSON payload", "Không hardcode API key: dùng .env và python-dotenv"],
                "lab": "Lab 2: Tổng hợp bảng thống kê từ dữ liệu bán hàng CSV",
                "deliverable": "File báo cáo tổng hợp xuất tự động bằng Pandas",
            },
            {
                "module": "Module 3",
                "week": "Tuần 3",
                "title": "Gọi Gemini / OpenAI API Đầu Tiên",
                "duration": "4 giờ",
                "lessons": ["Cấu trúc request/response của LLM API", "Ép kiểu JSON Output có cấu trúc", "Dự án nhỏ: Phân loại phản hồi khách hàng"],
                "lectures": ["Thiết lập system instruction & schema JSON Output cho LLM", "Xử lý retry, rate-limit và kiểm tra định dạng phản hồi", "Đóng gói CLI script tự động phân loại cảm xúc phản hồi"],
                "lab": "Lab 3: Chạy thử payload gọi LLM phân loại 50 nhận xét",
                "deliverable": "Mini App phân loại dữ liệu văn bản tự động",
            },
        ],
        "quiz": [
            {
                "q": "Khi lưu API Key để gọi mô hình AI trong Python, cách làm nào an toàn đúng chuẩn bảo mật?",
                "options": [
                    "A. Viết thẳng chuỗi API key vào file main.py và commit lên Git",
                    "B. Đọc qua biến môi trường (.env đã gitignore) bằng os.getenv",
                    "C. Lưu vào mã HTML phía trình duyệt",
                    "D. Gửi kèm trong URL query string",
                ],
                "correct": 1,
                "explain": "Đọc API Key qua biến môi trường giúp tránh lộ thông tin bí mật lên mã nguồn.",
            }
        ],
    },
    {
        "slug": "ai_agent_n8n",
        "seller_key": "delta",
        "title": "Xây Dựng AI Agent & Workflow Tự Động Với n8n + LLM API",
        "subtitle": "Thiết kế hệ thống tự động đọc Email, trích xuất hóa đơn, chăm sóc khách hàng 24/7.",
        "category": "Tự Động Hóa & Agent",
        "level": "Trung cấp",
        "format": "Video thực hành + 6 Workflow JSON",
        "duration": "15 giờ • 6 dự án",
        "instructor": "Đặng Công Minh",
        "price": 1190000,
        "original_price": 1800000,
        "cover_badge": "XU HƯỚNG",
        "rating": 4.9,
        "enroll_count": 74,
        "is_featured": True,
        "course_url": "https://docs.n8n.io/courses/",
        "description": "Không cần viết quá nhiều code backend, bạn sẽ học cách dựng các AI Agent biết dùng Tools (Google Sheets, Gmail, Telegram, Webhook, Database) để tự động hóa vận hành doanh nghiệp.",
        "outcomes": [
            "Tự host n8n bằng Docker và kết nối bảo mật với các dịch vụ",
            "Thiết kế AI Agent có bộ nhớ hội thoại và Function Calling",
            "Import và tùy biến ngay 6 mẫu workflow bán hàng & CSKH",
        ],
        "skills": ["AI Agents", "n8n Automation", "Webhook & API", "Function Calling"],
        "tools": ["n8n", "Docker", "Gemini API", "Telegram Bot", "Google Sheets"],
        "syllabus": [
            {"title": "Module 1: Cài đặt n8n & Nền tảng Webhook/API", "duration": "4 giờ", "lessons": ["Chạy n8n tự host ổn định", "Webhook Trigger & Transform JSON", "Xử lý lỗi & Retry trong workflow"]},
            {"title": "Module 2: Lắp ráp AI Agent & Tool Calling", "duration": "6 giờ", "lessons": ["AI Agent đọc Gmail và phân loại đơn hàng", "Agent tra cứu tồn kho trong Google Sheets", "Tạo trợ lý báo cáo qua Telegram"]},
            {"title": "Module 3: Dự án tổng hợp đa kênh", "duration": "5 giờ", "lessons": ["Tự động trích xuất CV ứng viên vào Sheet", "Tự động tạo bài đăng mạng xã hội theo lịch", "Giám sát chi phí Token và log vận hành"]},
        ],
    },
    {
        "slug": "data_bi_ai",
        "seller_key": "mekong",
        "title": "Phân Tích Dữ Liệu Thông Minh Với SQL, Power BI & Copilot AI",
        "subtitle": "Từ dữ liệu thô đến Dashboard quản trị sắc bén nhờ sự hỗ trợ của AI viết SQL & DAX.",
        "category": "Dữ Liệu & BI",
        "level": "Cơ bản",
        "format": "Online + Bộ dataset bán lẻ VN",
        "duration": "14 giờ • 18 bài tập",
        "instructor": "Nguyễn Thảo Vy",
        "price": 890000,
        "original_price": 1390000,
        "cover_badge": "MỚI",
        "rating": 4.8,
        "enroll_count": 62,
        "is_featured": False,
        "course_url": "https://learn.microsoft.com/en-us/training/powerplatform/power-bi",
        "description": "Khóa học giúp chuyên viên kinh doanh, vận hành và Data Analyst tương lai làm chủ truy vấn SQL, mô hình dữ liệu Power BI và dùng AI để sinh câu lệnh DAX, phát hiện insight nhanh chóng.",
        "outcomes": [
            "Viết truy vấn SQL JOIN, Window Function với sự trợ giúp kiểm chứng của AI",
            "Thiết kế mô hình Star Schema và Dashboard Power BI trực quan",
            "Tóm tắt insight doanh thu và dự báo xu hướng bằng AI",
        ],
        "skills": ["SQL Analytics", "Power BI", "DAX", "AI Data Storytelling"],
        "tools": ["MySQL", "Power BI Desktop", "ChatGPT Data Analyst", "Excel"],
        "syllabus": [
            {"title": "Module 1: Truy vấn SQL thực chiến cùng AI", "duration": "5 giờ", "lessons": ["SELECT, JOIN, GROUP BY trên dữ liệu bán hàng", "Dùng AI viết và giải thích Window Functions", "Kiểm tra tính đúng đắn của query AI sinh ra"]},
            {"title": "Module 2: Data Modeling & Power BI Dashboard", "duration": "5 giờ", "lessons": ["Power Query làm sạch dữ liệu lỗi", "Tạo Star Schema & viết DAX bằng AI", "Thiết kế layout Dashboard chuẩn UI/UX"]},
            {"title": "Module 3: Case Study Doanh Nghiệp ĐBSCL", "duration": "4 giờ", "lessons": ["Phân tích tồn kho và tỷ lệ rời bỏ khách hàng", "Xuất báo cáo tự động cho ban giám đốc"]},
        ],
    },
    {
        "slug": "ai_marketing_content",
        "seller_key": "creative",
        "title": "AI Marketing & Sáng Tạo Nội Dung Đa Kênh (Text, Ảnh, Video Ngắn)",
        "subtitle": "Sản xuất chiến dịch nội dung Facebook, TikTok, Landing Page chất lượng cao chỉ với team 1 người.",
        "category": "Marketing & Kinh Doanh AI",
        "level": "Cơ bản",
        "format": "Thực hành Case Study + Prompt Kit",
        "duration": "9 giờ • 15 mẫu chiến dịch",
        "instructor": "Võ Nhật Linh",
        "price": 590000,
        "original_price": 990000,
        "cover_badge": "PHỔ BIẾN",
        "rating": 4.8,
        "enroll_count": 115,
        "is_featured": False,
        "course_url": "https://grow.google/ai-for-small-business/",
        "description": "Khóa học hướng dẫn người làm Marketing, chủ shop và freelancer cách xây dựng giọng văn thương hiệu (Brand Voice), tạo ảnh sản phẩm đồng nhất và kịch bản video ngắn thu hút bằng AI.",
        "outcomes": [
            "Huấn luyện AI ghi nhớ phong cách thương hiệu để viết bài không bị 'sượng'",
            "Tạo bộ ảnh quảng cáo sản phẩm chuyên nghiệp và tối ưu chi phí thiết kế",
            "Lên lịch nội dung 30 ngày & viết kịch bản video ngắn chuyển đổi cao",
        ],
        "skills": ["AI Copywriting", "AI Image Generation", "Content Strategy", "Short Video Script"],
        "tools": ["ChatGPT", "Canva AI", "CapCut AI", "Midjourney / Imagen"],
        "syllabus": [
            {"title": "Module 1: Xây dựng Brand Persona & Copywriting", "duration": "3 giờ", "lessons": ["Nghiên cứu chân dung khách hàng bằng AI", "Công thức viết bài bán hàng PAS / AIDA", "Tránh lỗi văn phong AI rập khuôn"]},
            {"title": "Module 2: Hình ảnh & Video ngắn bằng AI", "duration": "3 giờ", "lessons": ["Tạo mockup và ảnh sản phẩm thu hút", "Viết kịch bản TikTok/Reels 3 giây giữ chân", "Dựng phụ đề và giọng đọc AI tự nhiên"]},
            {"title": "Module 3: Tối ưu quảng cáo & đo lường", "duration": "3 giờ", "lessons": ["Tạo 10 biến thể A/B Testing tiêu đề Ads", "Phân tích phản hồi bình luận khách hàng"]},
        ],
    },
    {
        "slug": "mlops_pro",
        "seller_key": "delta",
        "title": "Triển Khai Hệ Thống LLM & MLOps Production (FastAPI, Docker, Eval)",
        "subtitle": "Xây dựng hạ tầng AI chịu tải cao, kiểm soát chi phí Token, bảo mật Prompt Injection và CI/CD.",
        "category": "Lập Trình AI & RAG",
        "level": "Nâng cao",
        "format": "Kiến trúc hệ thống + Lab thực tế",
        "duration": "28 giờ • Capstone 1-1",
        "instructor": "TS. Lê Quang Khải",
        "price": 2490000,
        "original_price": 3500000,
        "cover_badge": "PRO",
        "rating": 5.0,
        "enroll_count": 39,
        "is_featured": True,
        "course_url": "https://fullstackdeeplearning.com/",
        "description": "Dành cho lập trình viên Backend/AI muốn đưa tính năng AI từ notebook lên môi trường Production an toàn, có caching, rate limiting, guardrails và đánh giá hồi quy tự động.",
        "outcomes": [
            "Thiết kế AI Gateway hỗ trợ fallback nhiều nhà cung cấp LLM",
            "Triển khai Semantic Cache, Rate Limit và chống Prompt Injection",
            "Xây dựng pipeline CI/CD đánh giá chất lượng câu trả lời tự động",
        ],
        "skills": ["LLMOps", "FastAPI Async", "Docker & CI/CD", "AI Security Guardrails"],
        "tools": ["FastAPI", "Redis", "Docker", "Prometheus", "Pytest Eval"],
        "syllabus": [
            {"title": "Module 1: Kiến trúc AI Service & Async Gateway", "duration": "8 giờ", "lessons": ["Streaming & Queue cho tác vụ AI nặng", "Fallback đa model & quản lý quota Token", "Semantic Caching giảm 40% chi phí API"]},
            {"title": "Module 2: Bảo mật AI & Guardrails", "duration": "10 giờ", "lessons": ["Chặn Prompt Injection & rò rỉ dữ liệu nhạy cảm", "Sanitize output & Schema validation chặt chẽ", "Audit log mọi truy vấn AI"]},
            {"title": "Module 3: Observability & Automated Eval", "duration": "10 giờ", "lessons": ["Theo dõi Latency, Token Cost & Error Rate", "Chạy Regression Eval trong GitHub Actions", "Bảo vệ đồ án triển khai hoàn chỉnh"]},
        ],
    },
    {
        "slug": "ai_excel_finance",
        "seller_key": "mekong",
        "title": "Tự Động Hóa Tài Chính - Kế Toán & Excel Nâng Cao Bằng AI",
        "subtitle": "Đối chiếu chứng từ, tổng hợp công nợ, lập dự toán dòng tiền nhanh chóng và chính xác.",
        "category": "Prompt & Văn Phòng",
        "level": "Cơ bản",
        "format": "Video + 12 File Excel mẫu",
        "duration": "11 giờ • 12 template",
        "instructor": "Trần Ngọc Mai",
        "price": 490000,
        "original_price": 850000,
        "cover_badge": "THỰC CHIẾN",
        "rating": 4.8,
        "enroll_count": 67,
        "is_featured": False,
        "course_url": "https://support.microsoft.com/en-us/copilot-excel",
        "description": "Khóa học giúp nhân sự kế toán, tài chính và chủ doanh nghiệp nhỏ tiết kiệm hàng chục giờ mỗi tháng nhờ biết cách kết hợp AI đọc hóa đơn, chuẩn hóa dữ liệu sổ sách và viết macro Excel an toàn.",
        "outcomes": [
            "Trích xuất bảng kê từ file PDF/ảnh hóa đơn vào Excel chuẩn cột",
            "Dùng AI viết VBA/Office Script kiểm tra sai lệch công nợ tự động",
            "Lập mô hình dự báo dòng tiền và kịch bản doanh thu",
        ],
        "skills": ["AI in Finance", "Excel VBA Automation", "Document Extraction"],
        "tools": ["Excel", "Power Query", "ChatGPT", "Google Gemini"],
        "syllabus": [
            {"title": "Module 1: Trích xuất & Chuẩn hóa dữ liệu chứng từ", "duration": "4 giờ", "lessons": ["Đọc bảng PDF hóa đơn sang Excel", "Làm sạch mã số thuế, ngày tháng sai định dạng", "Đối chiếu 2 bảng sao kê nhanh chóng"]},
            {"title": "Module 2: Tự động hóa Excel với VBA & Power Query", "duration": "4 giờ", "lessons": ["Nhờ AI viết macro tách sheet & xuất PDF", "Tổng hợp báo cáo nhiều chi nhánh", "Kiểm tra công thức tránh sai số"]},
            {"title": "Module 3: Phân tích tài chính cùng AI", "duration": "3 giờ", "lessons": ["Giải thích biến động chi phí", "Lập bảng dự toán dòng tiền 3 kịch bản"]},
        ],
    },
    {
        "slug": "computer_vision_app",
        "seller_key": "delta",
        "title": "Thị Giác Máy Tính (Computer Vision) Với YOLO & OpenCV Cho Thực Tế",
        "subtitle": "Huấn luyện mô hình nhận diện sản phẩm lỗi, đếm lưu lượng và đọc biển số theo thời gian thực.",
        "category": "Lập Trình AI & RAG",
        "level": "Nâng cao",
        "format": "Video Lab + Dataset thực hành",
        "duration": "22 giờ • 4 dự án",
        "instructor": "KS. Huỳnh Tấn Phát",
        "price": 1690000,
        "original_price": 2400000,
        "cover_badge": "CHUYÊN SÂU",
        "rating": 4.9,
        "enroll_count": 31,
        "is_featured": False,
        "course_url": "https://docs.ultralytics.com/",
        "description": "Khóa học đi thẳng vào bài toán Computer Vision công nghiệp và nông nghiệp thông minh: gán nhãn dữ liệu, fine-tune YOLO, tối ưu tốc độ ONNX/TensorRT và đẩy lên API.",
        "outcomes": [
            "Tự xây bộ dữ liệu ảnh, augmentation và huấn luyện YOLO chuẩn xác",
            "Kết hợp OpenCV xử lý luồng video RTSP và tracking đối tượng",
            "Xuất model sang ONNX để chạy nhanh trên CPU/Edge device",
        ],
        "skills": ["Computer Vision", "YOLOv8/v11", "OpenCV", "ONNX Runtime"],
        "tools": ["Python", "Ultralytics YOLO", "OpenCV", "Roboflow", "FastAPI"],
        "syllabus": [
            {"title": "Module 1: Xử lý ảnh OpenCV & Gán nhãn dữ liệu", "duration": "6 giờ", "lessons": ["Tiền xử lý ảnh & cân bằng sáng", "Quy trình gán nhãn với Roboflow", "Tăng cường dữ liệu chống overfitting"]},
            {"title": "Module 2: Huấn luyện & Đánh giá YOLO", "duration": "8 giờ", "lessons": ["Fine-tune Object Detection & Segmentation", "Phân tích mAP, Precision, Recall & Confusion Matrix", "Tinh chỉnh hyperparameters"]},
            {"title": "Module 3: Tracking & Đóng gói ONNX Runtime", "duration": "8 giờ", "lessons": ["Đếm đối tượng qua vùng ROI", "Convert PyTorch sang ONNX tăng tốc 3x", "Tích hợp cảnh báo qua Web/Telegram"]},
        ],
    },
    {
        "slug": "ai_cv_interview_free",
        "course_source": "platform",
        "seller_key": "platform",
        "title": "Ứng Dụng AI Tối Ưu CV, Portfolio & Luyện Phỏng Vấn IT/Kinh Doanh",
        "subtitle": "Khóa miễn phí trên nền tảng: Tách từ khóa ATS từ JD, viết CV theo chuẩn STAR & luyện phỏng vấn 1-1.",
        "category": "AI Cơ Bản",
        "level": "Cơ bản",
        "format": "Phòng học tương tác trên Web (Lab + Quiz)",
        "duration": "5 giờ • 3 Module",
        "instructor": "Skill Lens Lab · Ngô Bảo Trâm",
        "price": 0,
        "original_price": 0,
        "cover_badge": "MIỄN PHÍ TRÊN WEB",
        "rating": 4.9,
        "enroll_count": 412,
        "is_featured": True,
        "course_url": "https://grow.google/certificates/interview-warmup/",
        "description": "Khóa học tự thiết kế giúp sinh viên và người tìm việc đối chiếu CV với JD thực tế, viết lại kinh nghiệm theo số liệu STAR và luyện trả lời phỏng vấn ngay trong phòng học Skill Lens Lab.",
        "outcomes": [
            "Dùng AI bóc tách kỹ năng thiếu từ JD thực tế để lấp đầy lỗ hổng kỹ năng",
            "Viết mô tả kinh nghiệm rõ ràng theo số liệu & công thức STAR",
            "Thực hành giả lập phỏng vấn kỹ thuật & hành vi cùng AI",
        ],
        "skills": ["ATS CV Optimization", "Interview Prep with AI", "Career Mapping"],
        "tools": ["ChatGPT", "Gemini", "ATS Checker"],
        "syllabus": [
            {
                "module": "Module 1",
                "week": "Phần 1",
                "title": "Giải Mã JD & Xác Định Khoảng Trống Kỹ Năng",
                "duration": "1.5 giờ",
                "lessons": ["Trích xuất từ khóa ATS từ tin tuyển dụng", "Đối chiếu kỹ năng còn thiếu"],
                "lectures": ["Cách hệ thống ATS lọc từ khóa kỹ năng trong CV", "Phân biệt kỹ năng bắt buộc (Must-have) và điểm cộng (Nice-to-have)"],
                "lab": "Lab 1: Phân tích JD vị trí thực tế và liệt kê 5 kỹ năng trọng tâm",
                "deliverable": "Bảng đối chiếu JD vs CV cá nhân",
            },
            {
                "module": "Module 2",
                "week": "Phần 2",
                "title": "Nâng Cấp CV Chuẩn STAR & Số Liệu Thực Tế",
                "duration": "2 giờ",
                "lessons": ["Viết bullet point theo STAR", "Viết Cover Letter 5 phút"],
                "lectures": ["Chuyển câu mô tả chung chung thành kết quả đo lường bằng số %", "Tạo bố cục CV gọn 1-2 trang thân thiện với nhà tuyển dụng"],
                "lab": "Lab 2: Viết lại 3 kinh nghiệm làm việc theo công thức STAR",
                "deliverable": "Phiên bản CV chuẩn ATS đã tinh chỉnh",
            },
            {
                "module": "Module 3",
                "week": "Phần 3",
                "title": "Mô Phỏng Phỏng Vấn 1-1 Với AI",
                "duration": "1.5 giờ",
                "lessons": ["Thiết lập AI đóng vai HR & Tech Lead", "Nhận feedback câu trả lời"],
                "lectures": ["Prompt đóng vai HR/Lead phỏng vấn hành vi và chuyên môn", "Cách phản hồi thẳng thắn khi gặp câu hỏi ngoài vùng kinh nghiệm"],
                "lab": "Lab 3: Thực hành 5 câu hỏi phỏng vấn tình huống với AI",
                "deliverable": "Bộ câu trả lời mẫu cá nhân hóa",
            },
        ],
        "quiz": [
            {
                "q": "Trong công thức viết thành tích CV chuẩn STAR, chữ 'R' đại diện cho yếu tố nào quan trọng nhất?",
                "options": [
                    "A. Result — Kết quả đo lường được tạo ra",
                    "B. Random — Viết ngẫu nhiên",
                    "C. Repeat — Lặp lại mô tả công việc",
                    "D. Review — Đánh giá đồng nghiệp",
                ],
                "correct": 0,
                "explain": "Result (Kết quả cụ thể kèm con số đo lường) là phần tạo ấn tượng mạnh nhất với nhà tuyển dụng.",
            }
        ],
    },
    {
        "slug": "ai_product_manager",
        "seller_key": "creative",
        "title": "Quản Trị Sản Phẩm AI (AI Product Management) Từ Ý Tưởng Đến Vận Hành",
        "subtitle": "Định giá bài toán AI, thiết kế trải nghiệm người dùng AI, đo ROI và làm việc với đội kỹ thuật.",
        "category": "Marketing & Kinh Doanh AI",
        "level": "Trung cấp",
        "format": "Case Study Thực Tế + Template PRD",
        "duration": "16 giờ • Case Study VN",
        "instructor": "Phạm Thanh Tùng",
        "price": 1290000,
        "original_price": 1950000,
        "cover_badge": "DOANH NGHIỆP",
        "rating": 4.8,
        "enroll_count": 45,
        "is_featured": False,
        "course_url": "https://www.coursera.org/learn/ai-for-everyone",
        "description": "Dành cho Product Manager, BA, Founder và Team Lead muốn tích hợp AI vào sản phẩm thực sự mang lại doanh thu, tránh đốt chi phí vào tính năng AI không ai dùng.",
        "outcomes": [
            "Đánh giá bài toán nào NÊN dùng AI và bài toán nào chỉ cần rule truyền thống",
            "Viết PRD cho tính năng AI kèm bộ tiêu chí đánh giá (Eval Criteria)",
            "Tính toán đơn vị kinh tế (Unit Economics) cho token & hạ tầng AI",
        ],
        "skills": ["AI Product Strategy", "AI UX Design", "ROI & Unit Economics", "PRD Writing"],
        "tools": ["Notion AI", "Figma", "ChatGPT", "Analytics"],
        "syllabus": [
            {"title": "Module 1: Tư duy sản phẩm AI & Bài toán kinh doanh", "duration": "5 giờ", "lessons": ["Xác định điểm đau giải quyết tốt bằng AI", "Đánh giá tính khả thi dữ liệu & mô hình", "Tránh bẫy 'AI Wrapper' không có giá trị giữ chân"]},
            {"title": "Module 2: Thiết kế AI UX & Đặc tả PRD", "duration": "6 giờ", "lessons": ["Thiết kế luồng Human-in-the-loop", "Xử lý kỳ vọng người dùng khi AI không chắc chắn", "Template viết PRD tính năng AI"]},
            {"title": "Module 3: Định giá, Hoa hồng & Tăng trưởng", "duration": "5 giờ", "lessons": ["Mô hình định giá Freemium / Subscription / Marketplace", "Theo dõi chỉ số kích hoạt & tỷ lệ giữ chân"]},
        ],
    },
]


def _ensure_seller_users(db: Session) -> dict[str, User]:
    """Create or retrieve demo course_provider users using CSPRNG passwords."""
    seller_map: dict[str, User] = {}
    for cfg in DEMO_SELLERS:
        user = db.query(User).filter(User.email == cfg["email"]).first()
        if user is None:
            user = User(
                email=cfg["email"],
                password_hash=get_password_hash(secrets.token_urlsafe(24)),
                full_name=cfg["full_name"],
                role="course_provider",
                is_active=True,
                is_deleted=False,
                company_name=cfg["full_name"],
                company_description=cfg["description"],
            )
            db.add(user)
            db.flush()

        provider = db.query(CourseProvider).filter(CourseProvider.user_id == user.id).first()
        if provider is None:
            db.add(
                CourseProvider(
                    user_id=user.id,
                    provider_name=cfg["full_name"],
                    website=cfg["website"],
                    description=cfg["description"],
                    is_verified=True,
                )
            )
        seller_map[cfg["key"]] = user
    db.flush()
    return seller_map


def _ensure_sample_orders(db: Session, courses_by_slug: dict[str, MarketplaceCourse]) -> int:
    """Create a few realistic orders when the order ledger is empty so dashboards show metrics."""
    if db.query(CourseOrder).count() > 0:
        return 0

    buyer_email = "hocvien.demo@example.com"
    buyer = db.query(User).filter(User.email == buyer_email).first()
    if buyer is None:
        buyer = User(
            email=buyer_email,
            password_hash=get_password_hash(secrets.token_urlsafe(24)),
            full_name="Nguyễn Hoàng Minh",
            role="worker",
            is_active=True,
            is_deleted=False,
        )
        db.add(buyer)
        db.flush()

    sample_specs = [
        ("KAI-20261201-0001", "prompt_office_pro", "Nguyễn Hoàng Minh", buyer_email, "0903.111.222", "bank_transfer", True, buyer.id),
        ("KAI-20261203-0002", "rag_practice", "Lê Quốc Bảo", "bao.le@example.com", "0912.345.678", "zalopay_qr", False, None),
        ("KAI-20261205-0003", "ai_agent_n8n", "Trần Thị Thảo", "thao.tran@example.com", "0988.222.333", "bank_transfer", False, None),
        ("KAI-20261207-0004", "genai_free", "Nguyễn Hoàng Minh", buyer_email, "0903.111.222", "free_enroll", True, buyer.id),
    ]

    created = 0
    for code, slug, b_name, b_email, b_phone, method, settled, b_uid in sample_specs:
        course = courses_by_slug.get(slug)
        if course is None:
            continue
        rate = float(course.commission_rate if course.commission_rate is not None else DEFAULT_COMMISSION_RATE)
        comm, net = calculate_commission_split(course.price, rate)
        db.add(
            CourseOrder(
                order_code=code,
                course_id=course.id,
                course_title=course.title,
                seller_id=course.seller_id,
                buyer_user_id=b_uid,
                buyer_name=b_name,
                buyer_email=b_email,
                buyer_phone=b_phone,
                buyer_note="Đăng ký học lộ trình AI",
                payment_method=method,
                gross_amount=int(course.price),
                commission_rate=rate,
                commission_amount=comm,
                seller_net_amount=net,
                status="completed",
                commission_settled=settled,
                created_at=now_iso(),
            )
        )
        created += 1
    return created


def ensure_marketplace_seed(db: Session, *, create_demo_orders: bool = True) -> dict:
    """Ensure default platform commission setting + >= 12 AI courses exist idempotently."""
    setting = (
        db.query(CoursePlatformSetting)
        .filter(CoursePlatformSetting.setting_key == COMMISSION_SETTING_KEY)
        .first()
    )
    if setting is None:
        db.add(
            CoursePlatformSetting(
                setting_key=COMMISSION_SETTING_KEY,
                value_float=DEFAULT_COMMISSION_RATE,
                note="Tỷ lệ hoa hồng mặc định của sàn trên mỗi khóa học bán được (%)",
                updated_at=now_iso(),
            )
        )

    existing_count = db.query(MarketplaceCourse).filter(MarketplaceCourse.is_deleted == False).count()
    seller_map = _ensure_seller_users(db)
    seller_cfg_by_key = {item["key"]: item for item in DEMO_SELLERS}

    courses_by_slug: dict[str, MarketplaceCourse] = {}
    courses_created = 0
    for item in SEED_AI_COURSES:
        item_source = item.get("course_source", "seller")
        seller_user = seller_map[item["seller_key"]]
        seller_cfg = seller_cfg_by_key[item["seller_key"]]
        existing = db.query(MarketplaceCourse).filter(MarketplaceCourse.slug == item["slug"]).first()
        if existing is not None:
            # Backfill built-in platform classroom fields on first upgrade without overwriting user edits
            if item_source == "platform" and (existing.course_source != "platform" or not existing.quiz_json):
                existing.course_source = "platform"
                existing.seller_id = seller_user.id
                existing.seller_name = seller_cfg["full_name"]
                existing.seller_contact = seller_cfg["contact"]
                existing.format = item["format"]
                existing.cover_badge = item["cover_badge"]
                existing.syllabus_json = dump_json_list(item["syllabus"])
                existing.quiz_json = dump_json_list(item.get("quiz", []))
            courses_by_slug[item["slug"]] = existing
            continue
        if existing_count >= len(SEED_AI_COURSES):
            continue
        ts = now_iso()
        course = MarketplaceCourse(
            slug=item["slug"],
            course_source=item_source,
            seller_id=seller_user.id,
            seller_name=seller_cfg["full_name"],
            seller_contact=seller_cfg["contact"],
            title=item["title"],
            subtitle=item["subtitle"],
            category=item["category"],
            level=item["level"],
            format=item["format"],
            duration=item["duration"],
            instructor=item["instructor"],
            price=item["price"],
            original_price=item["original_price"],
            commission_rate=None,
            description=item["description"],
            outcomes_json=dump_json_list(item["outcomes"]),
            skills_json=dump_json_list(item["skills"]),
            tools_json=dump_json_list(item["tools"]),
            syllabus_json=dump_json_list(item["syllabus"]),
            quiz_json=dump_json_list(item.get("quiz", [])),
            course_url=item["course_url"],
            cover_badge=item["cover_badge"],
            rating=item["rating"],
            view_count=item["enroll_count"] * 4,
            enroll_count=item["enroll_count"],
            status="published",
            is_featured=item["is_featured"],
            is_deleted=False,
            created_at=ts,
            updated_at=ts,
        )
        db.add(course)
        db.flush()
        courses_by_slug[item["slug"]] = course
        courses_created += 1

    orders_created = _ensure_sample_orders(db, courses_by_slug) if create_demo_orders else 0
    db.commit()
    return {"courses_created": courses_created, "orders_created": orders_created}
