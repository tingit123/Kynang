    // ══════════════════════════════════════════════════════════════════
    //  MỤC 10: SCRIPT BẢO VỆ DASHBOARD & MA TRẬN PHÂN QUYỀN
    // ══════════════════════════════════════════════════════════════════
    const DASHBOARD_AUTH = {
      API_BASE: (typeof window.getApiBase === 'function') ? window.getApiBase() : '',
      AUTH_URL: (typeof window.getAuthUrl === 'function') ? window.getAuthUrl() : '/auth',
      // Ma trận phân quyền hiển thị menu theo chức vụ
      MENU_PERMISSIONS: {
        admin:           ['nav-dashboard', 'nav-softskills', 'nav-recommend', 'nav-cv-upload', 'nav-workers', 'nav-employers', 'nav-courses', 'nav-admin'],
        worker:          ['nav-dashboard', 'nav-softskills', 'nav-recommend', 'nav-cv-upload'],
        candidate:       ['nav-dashboard', 'nav-softskills', 'nav-recommend', 'nav-cv-upload'],
        employer:        ['nav-dashboard', 'nav-softskills', 'nav-employers'],
        course_provider: ['nav-dashboard', 'nav-softskills', 'nav-courses'],
        provider:        ['nav-dashboard', 'nav-softskills', 'nav-courses']
      }
    };

    let authCheckedUser = null;
    var currentUser = {
      is_guest: true,
      id: 0,
      username: 'guest',
      full_name: 'Khách',
      role: 'guest'
    };
    var candidateSavedJobIds = [];

    async function checkAuthAndProtectDashboard() {
      try {
        const res = await fetch(`${DASHBOARD_AUTH.API_BASE}/api/auth/me`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (res.status === 401 || !res.ok) {
          // Khách chưa đăng nhập: giữ nguyên trang chủ, hiển thị nút ĐĂNG NHẬP / ĐĂNG KÝ
          currentUser = { is_guest: true, id: 0, username: 'guest', full_name: 'Khách', role: 'guest' };
          updateUserUI();
          return;
        }

        const user = await res.json();
        authCheckedUser = user;

        // Lưu thông tin user để đồng bộ
        currentUser = {
          id: user.user_id,
          user_id: user.user_id,
          email: user.email,
          role: user.role,
          full_name: user.display_name,
          display_name: user.display_name,
          is_verified: user.is_verified,
          company_name: user.company_name,
          company_logo_url: user.company_logo_url,
          company_description: user.company_description,
          company_phone: user.company_phone,
          is_guest: false
        };
        localStorage.setItem('current_user', JSON.stringify(currentUser));

        updateUserUI();
        applyRoleGuards();

        // Hiển thị tên, chức vụ và ẩn nút Guest
        const guestArea = document.getElementById('topbarGuestArea');
        if (guestArea) guestArea.style.setProperty('display', 'none', 'important');
        const userArea = document.getElementById('topbarUserArea');
        if (userArea) userArea.style.display = 'flex';

        const topName = document.getElementById('topUserName');
        if (topName) topName.textContent = user.display_name;
        const topRole = document.getElementById('topUserRoleBadge');
        if (topRole) topRole.textContent = String(user.role).toUpperCase();

        const dropName = document.getElementById('userDropdownName');
        if (dropName) dropName.textContent = user.display_name;
        const dropRole = document.getElementById('userDropdownRole');
        if (dropRole) dropRole.textContent = `Vai trò: ${user.role}`;

        // Phân quyền hiển thị menu (Phân quyền thực tế được bảo vệ độc lập tại Backend API)
        const allowed = DASHBOARD_AUTH.MENU_PERMISSIONS[user.role] || DASHBOARD_AUTH.MENU_PERMISSIONS.worker;
        const allNavs = ['nav-dashboard', 'nav-softskills', 'nav-recommend', 'nav-cv-upload', 'nav-workers', 'nav-employers', 'nav-courses', 'nav-admin'];
        allNavs.forEach(navId => {
          const el = document.getElementById(navId);
          if (el) {
            el.style.display = allowed.includes(navId) ? 'flex' : 'none';
          }
        });

        // Banner thông báo nếu tài khoản chưa được duyệt (đặt gọn dưới thanh điều hướng, không che nút header)
        const existingBanner = document.getElementById('pending-verification-banner');
        if ((user.role === 'employer' || user.role === 'course_provider' || user.role === 'provider') && !user.is_verified) {
          if (!existingBanner) {
            const banner = document.createElement('div');
            banner.id = 'pending-verification-banner';
            banner.setAttribute('role', 'status');
            banner.style.cssText = 'background:#fef3c7;color:#92400e;padding:10px 16px;text-align:center;font-weight:700;font-size:13px;border:1px solid #fde68a;border-radius:10px;margin:108px auto 12px;max-width:1280px;width:calc(100% - 24px);box-sizing:border-box;position:relative;z-index:20;';
            banner.textContent = '⚠️ Tài khoản của bạn đang chờ quản trị viên phê duyệt (is_verified = 0). Các chức năng quản lý chính thức sẽ được kích hoạt sau khi được phê duyệt.';
            const host = document.getElementById('publicMainContent') || document.querySelector('.main-content') || document.body;
            host.prepend(banner);
          }
        } else if (existingBanner) {
          existingBanner.remove();
        }
      } catch (err) {
        console.warn('Phiên đăng nhập chưa khởi tạo hoặc dùng chế độ khách:', err);
        currentUser = { is_guest: true, id: 0, username: 'guest', full_name: 'Khách', role: 'guest' };
        updateUserUI();
      }
    }

    // template-loader defers this event until all auth helpers are loaded.
    document.addEventListener('DOMContentLoaded', checkAuthAndProtectDashboard);

    // ══════════════════════════════════════════════════════
    //  MOCK DATA
    // ══════════════════════════════════════════════════════
    const SOFT_SKILLS = [
      { skill: "Giao tiếp (Communication)", industry: "Du lịch, Khách sạn & Dịch vụ", shortIndustry: "Du lịch & Dịch vụ", demand: 88.4, supply: 52.1, gap: 36.3, trend: "+8%", courses: ["Business Communication – Coursera", "Public Speaking – Toastmasters", "Kỹ năng thuyết trình – PACE"] },
      { skill: "Giải quyết vấn đề", industry: "CNTT, Kỹ thuật & Quản trị", shortIndustry: "CNTT & Kỹ thuật", demand: 82.6, supply: 48.3, gap: 34.3, trend: "+12%", courses: ["Design Thinking – IDEO", "Critical Thinking – edX", "Problem Solving – LinkedIn Learning"] },
      { skill: "Tiếng Anh", industry: "IT, Logistics & Thương mại QT", shortIndustry: "IT & Logistics", demand: 79.8, supply: 39.2, gap: 40.6, trend: "+15%", courses: ["IELTS Academic – British Council", "TOEIC 750+ – Language Link", "English for Work – Coursera"] },
      { skill: "Làm việc nhóm", industry: "Sản xuất, Nhà máy & Đa ngành", shortIndustry: "Sản xuất & Đa ngành", demand: 76.5, supply: 55.8, gap: 20.7, trend: "+5%", courses: ["Team Leadership – Coursera", "Agile Teamwork – LinkedIn", "Collaboration Skills – edX"] },
      { skill: "Tư duy phản biện", industry: "Fintech, AI & Phân tích Dữ liệu", shortIndustry: "Fintech & AI", demand: 71.3, supply: 34.6, gap: 36.7, trend: "+18%", courses: ["Critical Thinking – edX", "Logic & Reasoning – Coursera", "Tư duy hệ thống – FUNiX"] },
      { skill: "Quản lý thời gian", industry: "Kinh tế & Quản trị Dự án", shortIndustry: "Kinh tế - Dự án", demand: 68.9, supply: 44.7, gap: 24.2, trend: "+6%", courses: ["Time Management – Udemy", "Getting Things Done – Coursera", "Productivity – LinkedIn Learning"] },
      { skill: "Sáng tạo & Đổi mới", industry: "Marketing số & Thiết kế Media", shortIndustry: "Marketing & Media", demand: 64.2, supply: 38.9, gap: 25.3, trend: "+22%", courses: ["Creative Thinking – MIT", "Innovation – Stanford Online", "Design Thinking – IDEO"] },
      { skill: "Lãnh đạo & Tạo ảnh hưởng", industry: "Quản trị Doanh nghiệp & Vận hành", shortIndustry: "Quản trị & Vận hành", demand: 58.7, supply: 29.4, gap: 29.3, trend: "+10%", courses: ["Leadership Skills – Harvard", "Management 101 – Coursera", "Leadership – edX"] },
      { skill: "Thích nghi thay đổi", industry: "Công nghệ mới & Ứng dụng AI", shortIndustry: "Tech & GenAI Mới", demand: 55.4, supply: 41.2, gap: 14.2, trend: "+25%", courses: ["Change Management – Prosci", "Adaptability – LinkedIn", "Agile Mindset – Udemy"] },
      { skill: "Dịch vụ khách hàng", industry: "Bán lẻ & Thương mại Điện tử", shortIndustry: "Bán lẻ & E-commerce", demand: 52.1, supply: 42.8, gap: 9.3, trend: "+4%", courses: ["Customer Experience – Zendesk", "Service Excellence – Coursera", "Hospitality Mgmt – edX"] },
    ];

    // ══════════════════════════════════════════════════════
    //  DỮ LIỆU ĐA VÙNG MIỀN (3 VÙNG MIỀN + ĐÀ NẴNG + TOÀN QUỐC)
    //  Tách biệt rõ rệt thế mạnh kinh tế, cung - cầu và gợi ý AI
    // ══════════════════════════════════════════════════════
    const REGIONAL_INDUSTRY_DATA = {
                  // ── 1. MIỀN TÂY / ĐBSCL (CẦN THƠ - TRỌNG TÂM DỰ ÁN) ──
      CT: {
        IT: {
          label: "IT & Công nghệ", emoji: "💻", jobs: 285, avgSalary: "12–28tr", topMissing: "IoT Nông nghiệp & Cảm biến",
          skills: [
            { skill: "IoT & Cảm biến giám sát", group: "IoT/Phần cứng", type: "Chuyên môn", demand: 85.0, supply: 21.0, gap: 64.0, status: "Rất thiếu", trend: "+65%", jobs: 242, courses: ["IoT Farm – Coursera", "ESP32 & Sensors – Udemy", "Hệ thống nhúng – FUNiX"] },
            { skill: "Python & Phân tích dữ liệu", group: "Lập trình", type: "Chuyên môn", demand: 88.0, supply: 32.5, gap: 55.5, status: "Rất thiếu", trend: "+45%", jobs: 251, courses: ["Python for Everyone – Coursera", "FastAPI – Udemy", "Data Analysis – DataCamp"] },
            { skill: "Machine Learning (AI)", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 76.0, supply: 20.0, gap: 56.0, status: "Rất thiếu", trend: "+50%", jobs: 216, courses: ["Machine Learning – Coursera", "Deep Learning – Fast.ai"] },
            { skill: "Docker & DevOps", group: "Infrastructure", type: "Chuyên môn", demand: 62.4, supply: 22.1, gap: 40.3, status: "Rất thiếu", trend: "+38%", jobs: 178, courses: ["Docker Mastery – Udemy", "Linux & CI/CD"] },
            { skill: "ReactJS & Mobile App", group: "Frontend", type: "Chuyên môn", demand: 72.0, supply: 38.0, gap: 34.0, status: "Thiếu", trend: "+25%", jobs: 205, courses: ["ReactJS – Udemy", "Flutter Mobile – Coursera"] },
            { skill: "Data Analysis (Phân tích dữ liệu)", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 52.3, supply: 18.3, gap: 34.0, status: "Thiếu", trend: "+19%", jobs: 149, courses: ["Data Analytics Pro", "Tableau BI"] },
            { skill: "Phần mềm ERP nông sản", group: "Phần mềm", type: "Chuyên môn", demand: 68.0, supply: 34.0, gap: 34.0, status: "Thiếu", trend: "+30%", jobs: 194, courses: ["ERP Fundamentals", "Odoo ERP"] },
            { skill: "SQL & Cơ sở dữ liệu", group: "Database", type: "Chuyên môn", demand: 58.7, supply: 26.7, gap: 32.0, status: "Thiếu", trend: "+37%", jobs: 167, courses: ["PostgreSQL – Udemy", "MySQL Pro"] },
            { skill: "Bảo mật mạng IoT", group: "Bảo mật", type: "Chuyên môn", demand: 54.0, supply: 22.0, gap: 32.0, status: "Thiếu", trend: "+28%", jobs: 154, courses: ["IoT Security – edX"] },
            { skill: "Lập trình vi điều khiển", group: "Phần cứng", type: "Chuyên môn", demand: 50.0, supply: 24.0, gap: 26.0, status: "Thiếu", trend: "+35%", jobs: 142, courses: ["Embedded C – Udemy"] },
            { skill: "Git & Quản lý mã nguồn", group: "Quy trình kỹ thuật", type: "Chuyên môn", demand: 47.7, supply: 21.1, gap: 26.6, status: "Thiếu", trend: "+5%", jobs: 136, courses: ["Git Masterclass – Udemy"] },
            { skill: "Linux & Quản trị hệ thống", group: "Infrastructure", type: "Chuyên môn", demand: 43.4, supply: 24.9, gap: 18.5, status: "Thiếu", trend: "+26%", jobs: 124, courses: ["Linux Administration – RedHat"] },
            { skill: "Kubernetes & Microservices", group: "Infrastructure", type: "Chuyên môn", demand: 42.0, supply: 26.0, gap: 16.0, status: "Thiếu", trend: "+30%", jobs: 120, courses: ["CKA Kubernetes – CNCF"] },
            { skill: "Lập trình Java Spring Boot", group: "Backend", type: "Chuyên môn", demand: 40.0, supply: 28.0, gap: 12.0, status: "Thiếu", trend: "+15%", jobs: 114, courses: ["Spring Boot Microservices – Udemy"] },
            { skill: "JavaScript & TypeScript", group: "Frontend", type: "Chuyên môn", demand: 36.6, supply: 27.7, gap: 8.9, status: "Ổn định", trend: "+25%", jobs: 104, courses: ["TypeScript Deep Dive"] },
            { skill: "Phát triển RESTful API", group: "Backend", type: "Chuyên môn", demand: 32.0, supply: 27.0, gap: 5.0, status: "Ổn định", trend: "+12%", jobs: 91, courses: ["REST API Standards"] },
            { skill: "Lập trình C# .NET Core", group: "Backend", type: "Chuyên môn", demand: 30.0, supply: 28.0, gap: 2.0, status: "Ổn định", trend: "+8%", jobs: 85, courses: ["ASP.NET Core – Microsoft"] },
            { skill: "Node.js Express cơ bản", group: "Backend", type: "Chuyên môn", demand: 25.0, supply: 29.6, gap: -4.6, status: "Dư cung", trend: "-45%", jobs: 71, courses: ["NodeJS Complete Guide"] },
            { skill: "ReactJS Web Frontend thông thường", group: "Frontend", type: "Chuyên môn", demand: 28.0, supply: 33.7, gap: -5.7, status: "Dư cung", trend: "-45%", jobs: 80, courses: ["ReactJS Advanced – Udemy"] },
            { skill: "Lập trình PHP Laravel cũ", group: "Backend", type: "Chuyên môn", demand: 24.0, supply: 30.0, gap: -6.0, status: "Dư cung", trend: "-20%", jobs: 68, courses: ["Modern PHP Upgrade"] },
            { skill: "Quản trị Mạng LAN văn phòng cơ bản", group: "Bảo mật", type: "Chuyên môn", demand: 18.0, supply: 24.3, gap: -6.3, status: "Dư cung", trend: "-32%", jobs: 51, courses: ["Network Security Essentials"] },
            { skill: "CI/CD Pipeline căn bản", group: "DevOps", type: "Chuyên môn", demand: 15.0, supply: 22.7, gap: -7.7, status: "Dư cung", trend: "-42%", jobs: 43, courses: ["GitLab CI & Jenkins"] },
            { skill: "Cắt HTML/CSS/Bootstrap tĩnh", group: "Frontend", type: "Chuyên môn", demand: 22.0, supply: 30.5, gap: -8.5, status: "Dư cung", trend: "-35%", jobs: 62, courses: ["Responsive Web Design"] },
            { skill: "Quản trị CSDL Access / Foxpro cũ", group: "Database", type: "Chuyên môn", demand: 10.0, supply: 21.5, gap: -11.5, status: "Dư cung", trend: "-13%", jobs: 29, courses: ["Database Modernization"] },
            { skill: "Kiểm thử phần mềm thủ công (Manual Test)", group: "Testing", type: "Chuyên môn", demand: 14.0, supply: 25.7, gap: -11.7, status: "Dư cung", trend: "-40%", jobs: 40, courses: ["ISTQB Foundation"] },
            { skill: "Điện toán đám mây cơ bản (Cloud IaaS)", group: "Cloud", type: "Chuyên môn", demand: 11.0, supply: 23.8, gap: -12.8, status: "Dư cung", trend: "-45%", jobs: 31, courses: ["AWS Cloud Practitioner"] },
            { skill: "Framework FastAPI căn bản", group: "Backend", type: "Chuyên môn", demand: 10.0, supply: 23.7, gap: -13.7, status: "Dư cung", trend: "-36%", jobs: 29, courses: ["FastAPI Python – Udemy"] },
            { skill: "Kiểm thử tự động kịch bản cơ bản (Automated Testing)", group: "Testing", type: "Chuyên môn", demand: 12.0, supply: 28.3, gap: -16.3, status: "Dư cung", trend: "-7%", jobs: 34, courses: ["Selenium & Cypress – Udemy"] },
            { skill: "Cài đặt & Bảo trì phần cứng PC văn phòng", group: "Phần cứng", type: "Chuyên môn", demand: 10.0, supply: 30.0, gap: -20.0, status: "Dư cung", trend: "-40%", jobs: 28, courses: ["CompTIA A+ PC Hardware"] },
          ],
          aiSuggestions: [
            {
              title: "IoT & Cảm biến nông nghiệp · thiếu 64,0%",
              content: "Kỹ sư phần cứng kết hợp lập trình ứng dụng tại Cần Thơ rất khan hiếm. Doanh nghiệp nên chủ động liên kết từ năm 3 với ĐH Cần Thơ, Nam Cần Thơ để tài trợ đề tài tốt nghiệp và tuyển thẳng."
            },
            {
              title: "Python & Xử lý dữ liệu · thiếu 55,5%",
              content: "Ứng viên miền Tây có nền tảng thuật toán khá nhưng thiếu kinh nghiệm dự án thực tế. Nêu rõ lộ trình Onboarding và chế độ tăng lương định kỳ 6 tháng để giữ chân nhân tài số tại Cần Thơ."
            },
            {
              title: "Mobile App quản lý nông trại · thiếu 34,0%",
              content: "Tuyển các lập trình viên Web Frontend (ReactJS/VueJS) và hướng dẫn đào tạo nhanh React Native/Flutter để phát triển ứng dụng di động cho các chuỗi nông nghiệp."
            }
          ]
        },
        tourism: {
          label: "Du lịch & Khách sạn", emoji: "✈️", jobs: 218, avgSalary: "8–18tr", topMissing: "Hướng dẫn viên miệt vườn & sông nước",
          skills: [
            { skill: "Nghiệp vụ Hướng dẫn viên miệt vườn & sông nước", group: "Nghiệp vụ", type: "Chuyên môn", demand: 85.0, supply: 42.0, gap: 43.0, status: "Rất thiếu", trend: "+15%", jobs: 185, courses: ["Tour Guide Mekong – VNAT"] },
            { skill: "Vận hành Quản lý Ecolodge & Homestay", group: "Nghiệp vụ", type: "Chuyên môn", demand: 74.0, supply: 36.0, gap: 38.0, status: "Thiếu", trend: "+22%", jobs: 161, courses: ["Ecolodge Management – Cornell"] },
            { skill: "Digital Marketing & SEO Tour du lịch", group: "Marketing", type: "Chuyên môn", demand: 62.0, supply: 34.0, gap: 28.0, status: "Thiếu", trend: "+28%", jobs: 135, courses: ["Social Media Tourism – Moz"] },
            { skill: "Kỹ thuật Cứu hộ & Xử lý sự cố lộ trình sông", group: "Kỹ thuật", type: "Chuyên môn", demand: 65.2, supply: 38.1, gap: 27.1, status: "Thiếu", trend: "+10%", jobs: 142, courses: ["River Rescue & Safety"] },
            { skill: "Thuyết minh chuyên sâu Di sản & Văn hóa ĐBSCL", group: "Nghiệp vụ", type: "Chuyên môn", demand: 65.0, supply: 40.0, gap: 25.0, status: "Thiếu", trend: "+14%", jobs: 141, courses: ["Mekong Heritage & Culture"] },
            { skill: "Kỹ thuật Chế biến Ẩm thực Nam Bộ (Culinary Arts)", group: "F&B", type: "Chuyên môn", demand: 62.0, supply: 38.0, gap: 24.0, status: "Thiếu", trend: "+18%", jobs: 135, courses: ["Southern Vietnam Cuisine Master"] },
            { skill: "Quản trị Vận hành F&B Nhà hàng nổi & Du thuyền", group: "Nghiệp vụ", type: "Chuyên môn", demand: 60.0, supply: 41.0, gap: 19.0, status: "Thiếu", trend: "+12%", jobs: 130, courses: ["Cruise & Floating Restaurant Ops"] },
            { skill: "Kỹ thuật Bartender & Pha chế nhiệt đới", group: "F&B", type: "Chuyên môn", demand: 52.0, supply: 38.0, gap: 14.0, status: "Thiếu", trend: "+10%", jobs: 113, courses: ["Tropical Barista – VCA"] },
            { skill: "Nghiệp vụ Điều hành Tour (Tour Operations)", group: "Điều hành", type: "Chuyên môn", demand: 45.0, supply: 35.0, gap: 10.0, status: "Thiếu", trend: "+20%", jobs: 98, courses: ["Tour Operator Operations"] },
            { skill: "Thiết kế & Lập lộ trình Tour du lịch sinh thái", group: "Lộ trình", type: "Chuyên môn", demand: 42.0, supply: 36.0, gap: 6.0, status: "Ổn định", trend: "+12%", jobs: 91, courses: ["Ecotourism Route Planning"] },
            { skill: "Quản trị phần mềm PMS khách sạn & Kênh OTA", group: "Công nghệ", type: "Chuyên môn", demand: 38.0, supply: 36.0, gap: 2.0, status: "Ổn định", trend: "+3%", jobs: 82, courses: ["OTA & Channel Manager"] },
            { skill: "Nghiệp vụ Lễ tân sảnh tiêu chuẩn (Front Office)", group: "Nghiệp vụ", type: "Chuyên môn", demand: 35.0, supply: 38.0, gap: -3.0, status: "Dư cung", trend: "-5%", jobs: 76, courses: ["Front Desk Professional"] },
            { skill: "Marketing du lịch truyền thống (Brochure/Tờ rơi)", group: "Marketing", type: "Chuyên môn", demand: 14.0, supply: 18.4, gap: -4.4, status: "Dư cung", trend: "-7%", jobs: 30, courses: ["Tourism Marketing Fund"] },
            { skill: "Nghiệp vụ Làm phòng & Dọn phòng cơ bản (Housekeeping)", group: "Nghiệp vụ", type: "Chuyên môn", demand: 28.0, supply: 35.0, gap: -7.0, status: "Dư cung", trend: "-12%", jobs: 61, courses: ["Housekeeping Fundamentals"] },
            { skill: "Vận hành phần mềm Đặt phòng nội bộ cũ (PMS Legacy)", group: "Phần mềm", type: "Chuyên môn", demand: 13.6, supply: 24.0, gap: -10.4, status: "Dư cung", trend: "-14%", jobs: 30, courses: ["Hotel Software – PMS"] },
            { skill: "Nghiệp vụ Giặt là buồng phòng công nghiệp", group: "Buồng phòng", type: "Chuyên môn", demand: 20.0, supply: 32.0, gap: -12.0, status: "Dư cung", trend: "-18%", jobs: 43, courses: ["Industrial Laundry Standard"] },
            { skill: "Thiết kế Tour du lịch đại trà lý thuyết", group: "Nghiên cứu", type: "Chuyên môn", demand: 16.0, supply: 31.0, gap: -15.0, status: "Dư cung", trend: "-25%", jobs: 35, courses: ["Tour Planning Theory"] },
            { skill: "Quy trình Quản lý khách sạn truyền thống (Hotel Management)", group: "Quản lý", type: "Chuyên môn", demand: 10.0, supply: 32.0, gap: -22.0, status: "Dư cung", trend: "-22%", jobs: 22, courses: ["Hospitality Management"] },
            { skill: "Kiểm tra Vệ sinh an toàn thực phẩm thủ công (Food Safety)", group: "An toàn", type: "Chuyên môn", demand: 13.2, supply: 36.0, gap: -22.8, status: "Dư cung", trend: "-19%", jobs: 29, courses: ["HACCP Basics"] },
          ],
          aiSuggestions: [
            {
              title: "Hướng dẫn viên sông nước · thiếu 43,0%",
              content: "Khách quốc tế khám phá sông nước chợ nổi Cái Răng, Cồn Sơn tăng vọt. Doanh nghiệp nên tài trợ chi phí cấp thẻ hướng dẫn viên và đào tạo kỹ năng kể chuyện bản địa."
            },
            {
              title: "Quản trị Homestay / Ecolodge · thiếu 38,0%",
              content: "Mô hình nghỉ dưỡng sinh thái cao cấp tại ĐBSCL đang thiếu quản lý am hiểu nghiệp vụ xanh. Cân nhắc tuyển nhân sự khách sạn thành phố chuyển về với chính sách đãi ngộ tốt."
            }
          ]
        },
        logistics: {
          label: "Logistics & XNK", emoji: "📦", jobs: 241, avgSalary: "10–22tr", topMissing: "Chuỗi cung ứng lạnh nông sản",
          skills: [
            { skill: "Vận hành Chuỗi cung ứng lạnh nông sản (Cold Chain)", group: "Kho lạnh", type: "Chuyên môn", demand: 89.0, supply: 24.0, gap: 65.0, status: "Rất thiếu", trend: "+45%", jobs: 214, courses: ["Cold Chain Logistics – Coursera", "Reefer Supply Chain"] },
            { skill: "Khai báo Hải quan điện tử nông thủy sản (VNACCS)", group: "Hải quan", type: "Chuyên môn", demand: 82.0, supply: 35.0, gap: 47.0, status: "Rất thiếu", trend: "+25%", jobs: 198, courses: ["Customs Agro-Export – VCCI"] },
            { skill: "Kỹ thuật Bảo quản & Kiểm soát khí quyển kho lạnh (CA Storage)", group: "Kho bãi", type: "Chuyên môn", demand: 78.0, supply: 36.0, gap: 42.0, status: "Rất thiếu", trend: "+30%", jobs: 188, courses: ["Post-harvest Storage – FAO"] },
            { skill: "Điều độ Vận tải thủy nội địa & Đội sà lan container", group: "Vận tải", type: "Chuyên môn", demand: 74.0, supply: 38.0, gap: 36.0, status: "Thiếu", trend: "+20%", jobs: 178, courses: ["Barge & Inland Waterway Logistics"] },
            { skill: "Vận hành Phần mềm Quản trị kho WMS & ERP Logistics", group: "Phần mềm", type: "Chuyên môn", demand: 64.0, supply: 32.0, gap: 32.0, status: "Thiếu", trend: "+28%", jobs: 154, courses: ["Warehouse WMS – Udemy"] },
            { skill: "Soạn thảo Hợp đồng Ngoại thương & Incoterms 2020", group: "Chứng từ", type: "Chuyên môn", demand: 69.0, supply: 42.0, gap: 27.0, status: "Thiếu", trend: "+14%", jobs: 166, courses: ["Incoterms 2020 – ICC"] },
            { skill: "Kiểm soát Tồn kho tự động bằng Barcode/RFID (Inventory Control)", group: "Kho vận", type: "Chuyên môn", demand: 65.0, supply: 41.0, gap: 24.0, status: "Thiếu", trend: "+38%", jobs: 156, courses: ["Inventory Optimization"] },
            { skill: "Quy hoạch & Điều phối Vận tải đa phương thức", group: "Điều độ", type: "Chuyên môn", demand: 61.0, supply: 39.0, gap: 22.0, status: "Ổn định", trend: "+10%", jobs: 147, courses: ["Multimodal Transport – edX"] },
            { skill: "Triển khai Hệ thống SAP / ERP SCM Module", group: "Hệ thống", type: "Chuyên môn", demand: 55.0, supply: 40.5, gap: 14.5, status: "Thiếu", trend: "+7%", jobs: 132, courses: ["SAP SCM Essentials"] },
            { skill: "Lập Bộ chứng từ Xuất khẩu kiểm dịch thực vật (Phytosanitary)", group: "Chứng từ", type: "Chuyên môn", demand: 50.0, supply: 38.0, gap: 12.0, status: "Thiếu", trend: "+15%", jobs: 120, courses: ["Phytosanitary Certificates"] },
            { skill: "Vận hành Hệ thống Băng chuyền & Phân loại tự động", group: "Kho vận", type: "Chuyên môn", demand: 46.0, supply: 38.0, gap: 8.0, status: "Ổn định", trend: "+10%", jobs: 110, courses: ["Automated Sortation Systems"] },
            { skill: "Quản trị Kho hàng tiêu chuẩn (Warehouse Management)", group: "Kho bãi", type: "Chuyên môn", demand: 42.0, supply: 41.0, gap: 1.0, status: "Ổn định", trend: "+26%", jobs: 101, courses: ["Warehouse Ops Standard"] },
            { skill: "Quy trình Bốc dỡ & Đóng gói thủ công kho bãi", group: "Kho vận", type: "Chuyên môn", demand: 30.0, supply: 35.0, gap: -5.0, status: "Dư cung", trend: "-8%", jobs: 72, courses: ["Packaging Guidelines"] },
            { skill: "Khai báo Thủ tục Hải quan thông thường tại cảng", group: "Hải quan", type: "Chuyên môn", demand: 23.0, supply: 29.0, gap: -6.0, status: "Dư cung", trend: "-13%", jobs: 55, courses: ["Customs Compliance Fund"] },
            { skill: "Nghiệp vụ Giao nhận Hàng lẻ đường biển cơ bản (LCL Freight)", group: "Giao nhận", type: "Chuyên môn", demand: 19.0, supply: 26.0, gap: -7.0, status: "Dư cung", trend: "-24%", jobs: 46, courses: ["Forwarding Fundamentals"] },
            { skill: "Điều phối Giao nhận Nội địa xe tải nhỏ", group: "Vận tải", type: "Chuyên môn", demand: 26.0, supply: 35.0, gap: -9.0, status: "Dư cung", trend: "-15%", jobs: 62, courses: ["Last Mile Delivery"] },
            { skill: "Vận hành Kho đá lạnh bảo quản quy mô nhỏ", group: "Kho lạnh", type: "Chuyên môn", demand: 11.0, supply: 21.0, gap: -10.0, status: "Dư cung", trend: "-14%", jobs: 26, courses: ["Small Scale Cold Storage"] },
            { skill: "Tra cứu Quy định Thương mại quốc tế sách vở", group: "Pháp lý", type: "Chuyên môn", demand: 13.5, supply: 25.0, gap: -11.5, status: "Dư cung", trend: "-43%", jobs: 32, courses: ["Trade Law Essentials"] },
            { skill: "Lập Lộ trình Tuyến xe vận tải thủ công trên giấy", group: "Điều độ", type: "Chuyên môn", demand: 9.0, supply: 23.0, gap: -14.0, status: "Dư cung", trend: "-44%", jobs: 22, courses: ["Routing & Dispatching"] },
            { skill: "Dự báo Nhu cầu kho hàng bằng phương pháp truyền thống", group: "Dự báo", type: "Chuyên môn", demand: 6.5, supply: 26.0, gap: -19.5, status: "Dư cung", trend: "-17%", jobs: 16, courses: ["Forecasting Methods"] },
            { skill: "Quản lý Đội xe tải truyền thống (Fleet Management)", group: "Đội xe", type: "Chuyên môn", demand: 9.0, supply: 29.0, gap: -20.0, status: "Dư cung", trend: "-22%", jobs: 22, courses: ["Fleet Maintenance"] },
            { skill: "Mô hình Chuỗi cung ứng lý thuyết hàn lâm (SCM Theory)", group: "Quản trị", type: "Chuyên môn", demand: 6.5, supply: 29.0, gap: -22.5, status: "Dư cung", trend: "-34%", jobs: 16, courses: ["SCM Theory – edX"] },
          ],
          aiSuggestions: [
            {
              title: "Chuỗi cung ứng lạnh · thiếu 65,0%",
              content: "Thất thoát sau thu hoạch trái cây và thủy sản là điểm nghẽn lớn nhất ĐBSCL. Doanh nghiệp nên tuyển kỹ sư vận hành kho lạnh và đào tạo quy chuẩn HACCP/GlobalGAP."
            },
            {
              title: "Hải quan nông thủy sản · thiếu 47,0%",
              content: "Ưu tiên nhân sự am hiểu thủ tục kiểm dịch động thực vật xuất khẩu sang thị trường khó tính như Mỹ, Nhật, EU."
            }
          ]
        },
        economics: {
          label: "Kinh tế & Tài chính", emoji: "📊", jobs: 156, avgSalary: "8–20tr", topMissing: "Thương mại điện tử nông sản",
          skills: [
            { skill: "Vận hành Gian hàng TMĐT & Livestream nông sản", group: "E-Commerce", type: "Chuyên môn", demand: 86.0, supply: 32.0, gap: 54.0, status: "Rất thiếu", trend: "+55%", jobs: 134, courses: ["TikTok Shop Agro – Coursera", "E-Commerce Logistics"] },
            { skill: "Kỹ thuật Phân tích Chi phí Giá thành Nông sản (Cost Accounting)", group: "Tài chính", type: "Chuyên môn", demand: 78.0, supply: 36.0, gap: 42.0, status: "Rất thiếu", trend: "+25%", jobs: 121, courses: ["Cost Accounting – Coursera"] },
            { skill: "Sử dụng Phần mềm Kế toán MISA SME / FAST nâng cao", group: "Kế toán", type: "Chuyên môn", demand: 82.0, supply: 48.0, gap: 34.0, status: "Thiếu", trend: "+12%", jobs: 128, courses: ["MISA Certified Specialist"] },
            { skill: "Nghiệp vụ Thẩm định Tín dụng Chuỗi nông nghiệp", group: "Tài chính", type: "Chuyên môn", demand: 72.0, supply: 38.0, gap: 34.0, status: "Thiếu", trend: "+20%", jobs: 112, courses: ["Rural Credit & Agro Finance"] },
            { skill: "Kỹ thuật Chạy Quảng cáo Digital Marketing đa kênh (Ads Optimization)", group: "Marketing", type: "Chuyên môn", demand: 74.0, supply: 45.0, gap: 29.0, status: "Thiếu", trend: "+30%", jobs: 115, courses: ["Meta & Google Marketing"] },
            { skill: "Phân tích Báo cáo Tài chính Doanh nghiệp (Financial Statements)", group: "Tài chính", type: "Chuyên môn", demand: 68.5, supply: 40.0, gap: 28.5, status: "Thiếu", trend: "+19%", jobs: 107, courses: ["Financial Reporting – CFA"] },
            { skill: "Xây dựng Dashboard Quản trị bằng Power BI & DAX", group: "Công cụ", type: "Chuyên môn", demand: 70.0, supply: 44.0, gap: 26.0, status: "Thiếu", trend: "+18%", jobs: 109, courses: ["Power BI – Microsoft"] },
            { skill: "Định giá Hợp đồng Bao tiêu Nông sản kỳ hạn", group: "Tài chính", type: "Chuyên môn", demand: 66.0, supply: 42.0, gap: 24.0, status: "Thiếu", trend: "+10%", jobs: 103, courses: ["Agro Commodity Pricing"] },
            { skill: "Mô hình Quản trị Rủi ro Tín dụng & Danh mục Đầu tư", group: "Tài chính", type: "Chuyên môn", demand: 58.0, supply: 38.0, gap: 20.0, status: "Thiếu", trend: "+15%", jobs: 90, courses: ["Agro Credit Risk Mgmt"] },
            { skill: "Phân tích Dữ liệu Kế toán chuyên sâu bằng Excel (VBA/Power Query)", group: "Công cụ", type: "Chuyên môn", demand: 55.0, supply: 43.0, gap: 12.0, status: "Thiếu", trend: "+32%", jobs: 86, courses: ["Excel for Accountants"] },
            { skill: "Kê khai & Quyết toán Thuế Doanh nghiệp (Tax Compliance)", group: "Kế toán", type: "Chuyên môn", demand: 45.5, supply: 42.0, gap: 3.5, status: "Ổn định", trend: "+11%", jobs: 71, courses: ["Vietnam Tax Law & Filing"] },
            { skill: "Phân tích Hiệu quả Dự án Đầu tư (NPV, IRR, Payback)", group: "Tài chính", type: "Chuyên môn", demand: 40.5, supply: 40.0, gap: 0.5, status: "Ổn định", trend: "+33%", jobs: 63, courses: ["Corporate Finance Analysis"] },
            { skill: "Kê khai Thuế GTGT & Thuế TNCN cơ bản", group: "Kế toán", type: "Chuyên môn", demand: 38.0, supply: 42.0, gap: -4.0, status: "Dư cung", trend: "-8%", jobs: 59, courses: ["VAT & PIT Fundamentals"] },
            { skill: "Lập Bảng Mô hình Dòng tiền Dự toán thủ công", group: "Tài chính", type: "Chuyên môn", demand: 28.5, supply: 34.0, gap: -5.5, status: "Dư cung", trend: "-39%", jobs: 44, courses: ["Cash Flow Projections"] },
            { skill: "Nhập liệu Sổ sách Chứng từ Kế toán thủ công", group: "Kế toán", type: "Chuyên môn", demand: 30.0, supply: 38.0, gap: -8.0, status: "Dư cung", trend: "-18%", jobs: 47, courses: ["Bookkeeping Practice"] },
            { skill: "Hạch toán Phần mềm Kế toán MISA nghiệp vụ cơ bản", group: "Kế toán", type: "Chuyên môn", demand: 25.0, supply: 34.0, gap: -9.0, status: "Dư cung", trend: "-41%", jobs: 39, courses: ["Basic MISA Entry"] },
            { skill: "Kế toán Chi phí phân bổ thủ công theo lô", group: "Kế toán", type: "Chuyên môn", demand: 13.0, supply: 30.0, gap: -17.0, status: "Dư cung", trend: "-23%", jobs: 20, courses: ["Traditional Cost Accounting"] },
            { skill: "Quy trình Kiểm toán Nội bộ lý thuyết (Internal Auditing)", group: "Kiểm toán", type: "Chuyên môn", demand: 10.0, supply: 31.0, gap: -21.0, status: "Dư cung", trend: "-35%", jobs: 16, courses: ["Internal Audit Standard"] },
            { skill: "Quản trị Tài chính hàn lâm lý thuyết (Financial Management)", group: "Tài chính", type: "Chuyên môn", demand: 6.5, supply: 36.0, gap: -29.5, status: "Dư cung", trend: "-34%", jobs: 10, courses: ["Academic Financial Mgmt"] },
          ],
          aiSuggestions: [
            {
              title: "TMĐT nông sản · thiếu 54,0%",
              content: "Xu hướng bán nông sản miền Tây trực tiếp qua TikTok Shop, sàn TMĐT bùng nổ. Nên tuyển nhân sự trẻ năng động, đào tạo thêm kỹ năng quản lý đơn hàng và hậu cần."
            }
          ]
        },
        agriculture: {
          label: "Nông nghiệp", emoji: "🌾", jobs: 180, avgSalary: "8–18tr", topMissing: "AgTech (IoT & Cảm biến độ mặn)",
          skills: [
            { skill: "Vận hành Hệ thống AgTech (IoT & Cảm biến độ mặn/độ ẩm)", group: "Công nghệ", type: "Chuyên môn", demand: 88.0, supply: 22.0, gap: 66.0, status: "Rất thiếu", trend: "+65%", jobs: 158, courses: ["Smart Agriculture – edX", "Precision Agro IoT"] },
            { skill: "Kỹ thuật Điều khiển Drone Phun thuốc & Viễn thám Nông nghiệp", group: "Công nghệ", type: "Chuyên môn", demand: 76.0, supply: 20.0, gap: 56.0, status: "Rất thiếu", trend: "+60%", jobs: 137, courses: ["Drone Operation in Agro"] },
            { skill: "Quy trình Kiểm soát Tiêu chuẩn GlobalGAP / VietGAP", group: "Nghiệp vụ", type: "Chuyên môn", demand: 84.0, supply: 34.0, gap: 50.0, status: "Rất thiếu", trend: "+40%", jobs: 151, courses: ["GlobalGAP Certified Auditor"] },
            { skill: "Vận hành Hệ thống Tuần hoàn Nuôi tôm/cá công nghệ cao (RAS)", group: "Thủy sản", type: "Chuyên môn", demand: 78.0, supply: 32.0, gap: 46.0, status: "Rất thiếu", trend: "+38%", jobs: 140, courses: ["RAS Aquaculture – SEAFDEC"] },
            { skill: "Kỹ thuật Chế biến sâu & Sấy thăng hoa sau thu hoạch", group: "Chế biến", type: "Chuyên môn", demand: 72.0, supply: 28.0, gap: 44.0, status: "Rất thiếu", trend: "+32%", jobs: 130, courses: ["Food Tech & Freeze Drying"] },
            { skill: "Thiết lập & Quản lý Hệ thống Mã vùng trồng xuất khẩu (OTAS)", group: "Thương mại", type: "Chuyên môn", demand: 68.0, supply: 30.0, gap: 38.0, status: "Thiếu", trend: "+25%", jobs: 122, courses: ["Traceability & Food Standards"] },
            { skill: "Kỹ thuật Canh tác Thủy canh & Nhà màng Thông minh", group: "Kỹ thuật", type: "Chuyên môn", demand: 65.0, supply: 35.0, gap: 30.0, status: "Thiếu", trend: "+28%", jobs: 117, courses: ["Hydroponics & Greenhouse"] },
            { skill: "Ứng dụng Kỹ thuật Bảo vệ Thực vật Sinh học (IPM)", group: "Nghiệp vụ", type: "Chuyên môn", demand: 62.0, supply: 38.0, gap: 24.0, status: "Thiếu", trend: "+12%", jobs: 112, courses: ["IPM Biological Control – Cornell"] },
            { skill: "Quy trình Đánh giá Chứng nhận Hữu cơ quốc tế (USDA/EU Organic)", group: "Chứng chỉ", type: "Chuyên môn", demand: 60.0, supply: 38.0, gap: 22.0, status: "Thiếu", trend: "+18%", jobs: 108, courses: ["Organic Certification Process"] },
            { skill: "Kỹ thuật Lai ghép & Chọn giống Cây trồng chịu hạn mặn", group: "Giống", type: "Chuyên môn", demand: 54.0, supply: 36.0, gap: 18.0, status: "Thiếu", trend: "+20%", jobs: 97, courses: ["Saline Resistant Breeding"] },
            { skill: "Vận hành Phần mềm Quản lý Hợp tác xã số (Digital Coop)", group: "Quản trị", type: "Chuyên môn", demand: 46.0, supply: 38.0, gap: 8.0, status: "Ổn định", trend: "+8%", jobs: 83, courses: ["Agro Cooperative Management"] },
            { skill: "Kỹ thuật Bảo quản Lúa gạo Silô quy mô lớn", group: "Sau thu hoạch", type: "Chuyên môn", demand: 42.0, supply: 38.0, gap: 4.0, status: "Ổn định", trend: "+6%", jobs: 76, courses: ["Modern Silo Operation"] },
            { skill: "Vận hành Máy cấy & Cơ giới hóa đồng ruộng", group: "Cơ giới", type: "Chuyên môn", demand: 38.0, supply: 37.0, gap: 1.0, status: "Ổn định", trend: "+2%", jobs: 68, courses: ["Mechanized Seeding & Planting"] },
            { skill: "Sơ chế Nông sản phân loại thủ công", group: "Thủ công", type: "Chuyên môn", demand: 32.0, supply: 36.0, gap: -4.0, status: "Dư cung", trend: "-10%", jobs: 58, courses: ["Post-harvest Handling Manual"] },
            { skill: "Bảo quản Nông sản kho nông hộ truyền thống", group: "Lưu kho", type: "Chuyên môn", demand: 28.0, supply: 36.0, gap: -8.0, status: "Dư cung", trend: "-15%", jobs: 50, courses: ["Traditional Storage Upgrade"] },
            { skill: "Kỹ thuật Phối trộn Phân bón hóa học truyền thống", group: "Kỹ thuật cũ", type: "Chuyên môn", demand: 24.0, supply: 38.0, gap: -14.0, status: "Dư cung", trend: "-25%", jobs: 43, courses: ["Fertilizer Safety & Transition"] },
            { skill: "Tưới tiêu thủ công dẫn dòng mương rãnh", group: "Thủy lợi", type: "Chuyên môn", demand: 20.0, supply: 37.0, gap: -17.0, status: "Dư cung", trend: "-30%", jobs: 36, courses: ["Drip Irrigation Modernization"] },
            { skill: "Kỹ thuật Canh tác Lúa thường năng suất thấp", group: "Trồng trọt", type: "Chuyên môn", demand: 18.0, supply: 38.0, gap: -20.0, status: "Dư cung", trend: "-35%", jobs: 32, courses: ["High-yield Rice Farming"] },
            { skill: "Thu hoạch Cắt lúa bằng tay thủ công", group: "Thu hoạch", type: "Chuyên môn", demand: 15.0, supply: 40.0, gap: -25.0, status: "Dư cung", trend: "-40%", jobs: 27, courses: ["Combine Harvester Operation"] },
          ],
          aiSuggestions: [
            {
              title: "AgTech cảm biến độ mặn · thiếu 66,0%",
              content: "ĐBSCL đối mặt biến đổi khí hậu và hạn mặn. Kỹ sư nông nghiệp am hiểu công nghệ cảm biến IoT rất khan hiếm, doanh nghiệp nên đặt hàng hợp tác với Khoa Nông nghiệp ĐH Cần Thơ."
            },
            {
              title: "Drone & Công nghệ nuôi RAS · thiếu 56,0%",
              content: "Nuôi trồng thủy sản tuần hoàn và ứng dụng Drone tăng năng suất vượt trội. Tuyển kỹ thuật viên cơ khí/điện tử đào tạo chuyển giao công nghệ nông nghiệp."
            }
          ]
        }
      },

      // ── 2. MIỀN BẮC (HÀ NỘI - THỦ ĐÔ & KCN CÔNG NGHỆ CAO) ──
      HN: {
        IT: {
          label: "IT & Công nghệ", emoji: "💻", jobs: 420, avgSalary: "18–45tr", topMissing: "Python AI & LLM (Machine Learning)",
          skills: [
            { skill: "Python AI & LLM", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 94.5, supply: 38.2, gap: 56.3, status: "Rất thiếu", trend: "+52%", jobs: 397, courses: ["Python AI Lab – DataCamp", "LLM Engineering – DeepLearning.AI"] },
            { skill: "Cybersecurity & SOC", group: "Bảo mật", type: "Chuyên môn", demand: 89.2, supply: 35.4, gap: 53.8, status: "Rất thiếu", trend: "+48%", jobs: 375, courses: ["Security+ – CompTIA", "SOC Analyst – IBM", "CEH v12"] },
            { skill: "Big Data (Hadoop/Spark)", group: "Dữ liệu", type: "Chuyên môn", demand: 82.6, supply: 32.1, gap: 50.5, status: "Rất thiếu", trend: "+41%", jobs: 347, courses: ["Apache Spark – Databricks", "Big Data – Coursera"] },
            { skill: "Machine Learning / PyTorch", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 85.0, supply: 36.5, gap: 48.5, status: "Rất thiếu", trend: "+45%", jobs: 357, courses: ["PyTorch Deep Learning – Udemy"] },
            { skill: "Java Spring Boot Enterprise", group: "Backend", type: "Chuyên môn", demand: 78.4, supply: 46.2, gap: 32.2, status: "Thiếu", trend: "+15%", jobs: 329, courses: ["Spring Boot Microservices – Udemy"] },
            { skill: "Cloud Architecture", group: "Infrastructure", type: "Chuyên môn", demand: 72.5, supply: 41.0, gap: 31.5, status: "Thiếu", trend: "+28%", jobs: 305, courses: ["AWS Solutions Architect – AWS"] },
            { skill: "Docker & DevOps", group: "DevOps", type: "Chuyên môn", demand: 68.4, supply: 42.1, gap: 26.3, status: "Thiếu", trend: "+22%", jobs: 287, courses: ["Docker & K8s Mastery"] },
            { skill: "Tiếng Anh chuyên ngành Tech", group: "Kỹ năng mềm", type: "Kỹ năng mềm", demand: 75.0, supply: 52.0, gap: 23.0, status: "Thiếu", trend: "+12%", jobs: 315, courses: ["Tech English – BC"] },
            { skill: "SQL & Data Warehouse", group: "Database", type: "Chuyên môn", demand: 64.2, supply: 45.6, gap: 18.6, status: "Ổn định", trend: "+10%", jobs: 270, courses: ["Data Warehouse – Snowflake"] },
            { skill: "Linux Administration", group: "Hạ tầng", type: "Chuyên môn", demand: 61.5, supply: 44.8, gap: 16.7, status: "Ổn định", trend: "+8%", jobs: 258, courses: ["RHCSA Linux – RedHat"] }
          ],
          aiSuggestions: [
            {
              title: "Python AI & LLM · thiếu 56,3%",
              content: "Nhu cầu R&D AI tại các trung tâm công nghệ và viện nghiên cứu Hà Nội tăng đột biến. Cân nhắc tuyển ứng viên Toán Tin/CNTT vững thuật toán và đào tạo chuyên sâu LLM/NLP trong 3 tháng."
            },
            {
              title: "Cybersecurity SOC · thiếu 53,8%",
              content: "Các khối ngân hàng và cơ quan chính phủ tại Hà Nội đang siết chặt an toàn thông tin. Hỗ trợ kinh phí thi chứng chỉ quốc tế (Security+, CEH) để thu hút chuyên viên an ninh mạng."
            },
            {
              title: "Java Spring Boot · thiếu 32,2%",
              content: "Nhu cầu duy trì và nâng cấp các hệ sinh thái tài chính lớn. Tuyển nhân sự có kinh nghiệm microservices, nâng khung lương cạnh tranh 22–38 triệu để tuyển nhanh."
            }
          ]
        },
        tourism: {
          label: "Du lịch & Khách sạn", emoji: "✈️", jobs: 195, avgSalary: "10–22tr", topMissing: "Tiếng Trung & Hàn du lịch Di sản",
          skills: [
            { skill: "Tiếng Trung & Hàn du lịch", group: "Ngoại ngữ", type: "Kỹ năng mềm", demand: 88.0, supply: 34.0, gap: 54.0, status: "Rất thiếu", trend: "+38%", jobs: 172, courses: ["Chinese Tour Guide – HSK", "Korean for Tourism"] },
            { skill: "Hướng dẫn viên di sản văn hóa", group: "Nghiệp vụ", type: "Chuyên môn", demand: 82.0, supply: 38.0, gap: 44.0, status: "Rất thiếu", trend: "+18%", jobs: 160, courses: ["Heritage Tourism Guide"] },
            { skill: "Quản trị khách sạn MICE", group: "Nghiệp vụ", type: "Chuyên môn", demand: 76.0, supply: 40.0, gap: 36.0, status: "Thiếu", trend: "+20%", jobs: 148, courses: ["MICE Management – Cornell"] },
            { skill: "Tiếng Anh du lịch quốc tế", group: "Ngoại ngữ", type: "Kỹ năng mềm", demand: 84.0, supply: 50.0, gap: 34.0, status: "Thiếu", trend: "+15%", jobs: 164, courses: ["IELTS Tourism"] },
            { skill: "Quản lý F&B ẩm thực Bắc", group: "Nghiệp vụ", type: "Chuyên môn", demand: 68.0, supply: 45.0, gap: 23.0, status: "Ổn định", trend: "+8%", jobs: 133, courses: ["Culinary Ops – Coursera"] }
          ],
          aiSuggestions: [
            {
              title: "Tiếng Trung & Hàn du lịch · thiếu 54,0%",
              content: "Hà Nội và Hạ Long đón lượng lớn du khách Đông Bắc Á. Doanh nghiệp cần phối hợp với khoa Đông Phương học các trường ĐH để tuyển dụng cộng tác viên song ngữ."
            }
          ]
        },
        logistics: {
          label: "Logistics & XNK", emoji: "📦", jobs: 230, avgSalary: "12–25tr", topMissing: "Hải quan cửa khẩu & Chuỗi cung ứng KCN",
          skills: [
            { skill: "Hải quan cửa khẩu VNACCS", group: "Nghiệp vụ", type: "Chuyên môn", demand: 86.0, supply: 35.0, gap: 51.0, status: "Rất thiếu", trend: "+35%", jobs: 198, courses: ["VNACCS Customs – VCCI"] },
            { skill: "Chuỗi cung ứng KCN phụ trợ", group: "Logistics", type: "Chuyên môn", demand: 83.0, supply: 36.0, gap: 47.0, status: "Rất thiếu", trend: "+30%", jobs: 191, courses: ["Manufacturing Supply Chain"] },
            { skill: "Vận tải liên vận biên giới", group: "Vận tải", type: "Chuyên môn", demand: 75.0, supply: 38.0, gap: 37.0, status: "Thiếu", trend: "+25%", jobs: 173, courses: ["Cross-border Transport"] },
            { skill: "Tiếng Trung thương mại", group: "Ngoại ngữ", type: "Kỹ năng mềm", demand: 78.0, supply: 42.0, gap: 36.0, status: "Thiếu", trend: "+28%", jobs: 179, courses: ["Business Chinese – HSK"] },
            { skill: "Phần mềm SAP Logistics", group: "Phần mềm", type: "Chuyên môn", demand: 69.0, supply: 35.0, gap: 34.0, status: "Thiếu", trend: "+22%", jobs: 159, courses: ["SAP S/4HANA Logistics"] }
          ],
          aiSuggestions: [
            {
              title: "Hải quan cửa khẩu & KCN · thiếu 51,0%",
              content: "Vùng công nghiệp Bắc Ninh, Hải Phòng, Thái Nguyên xuất nhập khẩu linh kiện điện tử khổng lồ. Tuyển dụng nhân sự thạo thủ tục hải quan điện tử và tiếng Trung chuyên ngành."
            }
          ]
        },
        economics: {
          label: "Kinh tế & Tài chính", emoji: "📊", jobs: 175, avgSalary: "12–28tr", topMissing: "Phân tích tài chính & Kiểm toán Big4",
          skills: [
            { skill: "Phân tích tài chính & Thẩm định", group: "Tài chính", type: "Chuyên môn", demand: 88.0, supply: 36.0, gap: 52.0, status: "Rất thiếu", trend: "+35%", jobs: 154, courses: ["CFA Level 1 – Kaplan", "Financial Modeling"] },
            { skill: "Data Analyst Power BI & Python", group: "Dữ liệu", type: "Chuyên môn", demand: 84.0, supply: 35.0, gap: 49.0, status: "Rất thiếu", trend: "+45%", jobs: 147, courses: ["Power BI – Microsoft", "Python Finance"] },
            { skill: "Kiểm toán & Thuế doanh nghiệp", group: "Kế toán", type: "Chuyên môn", demand: 79.0, supply: 41.0, gap: 38.0, status: "Thiếu", trend: "+15%", jobs: 138, courses: ["ACCA Tax & Audit"] },
            { skill: "Quản trị rủi ro tín dụng ngân hàng", group: "Tài chính", type: "Chuyên môn", demand: 75.0, supply: 40.0, gap: 35.0, status: "Thiếu", trend: "+20%", jobs: 131, courses: ["Risk Management – GARP"] },
            { skill: "Kế toán phần mềm MISA/FAST", group: "Kế toán", type: "Chuyên môn", demand: 72.0, supply: 48.0, gap: 24.0, status: "Ổn định", trend: "+8%", jobs: 126, courses: ["Kế toán MISA chuyên sâu"] }
          ],
          aiSuggestions: [
            {
              title: "Phân tích tài chính ngân hàng · thiếu 52,0%",
              content: "Hội sở các ngân hàng và tập đoàn đóng tại Hà Nội cần nguồn nhân lực phân tích dữ liệu tài chính cao cấp. Hãy mở rộng tuyển sinh viên xuất sắc khối NEU, FTU, BA."
            }
          ]
        },
        agriculture: {
          label: "Nông nghiệp", emoji: "🌾", jobs: 80, avgSalary: "9–17tr", topMissing: "Kỹ thuật giống ôn đới & Kho lạnh rau quả",
          skills: [
            { skill: "Kỹ thuật giống ôn đới & Dược liệu", group: "Nghiệp vụ", type: "Chuyên môn", demand: 81.0, supply: 25.0, gap: 56.0, status: "Rất thiếu", trend: "+45%", jobs: 65, courses: ["Temperate Crop Breeding"] },
            { skill: "Bảo quản kho lạnh rau quả xuất khẩu", group: "Chế biến", type: "Chuyên môn", demand: 76.0, supply: 30.0, gap: 46.0, status: "Rất thiếu", trend: "+35%", jobs: 61, courses: ["Cold Storage Technology"] },
            { skill: "Tiêu chuẩn GlobalGAP vùng cao", group: "Nghiệp vụ", type: "Chuyên môn", demand: 72.0, supply: 32.0, gap: 40.0, status: "Thiếu", trend: "+20%", jobs: 58, courses: ["GlobalGAP Highlands"] },
            { skill: "Drone bảo vệ thực vật đồi núi", group: "Công nghệ", type: "Chuyên môn", demand: 68.0, supply: 22.0, gap: 46.0, status: "Rất thiếu", trend: "+55%", jobs: 54, courses: ["Highland Agro Drone"] }
          ],
          aiSuggestions: [
            {
              title: "Kỹ thuật giống & Dược liệu · thiếu 56,0%",
              content: "Vùng trung du miền núi phía Bắc phát triển mạnh dược liệu quý và rau củ vụ đông. Cần chuyên viên kiểm soát chất lượng giống và tiêu chuẩn hữu cơ."
            }
          ]
        }
      },

      // ── 3. MIỀN NAM (TP. HỒ CHÍ MINH - ĐẦU TÀU KINH TẾ & CLOUD/FINTECH) ──
      HCM: {
        IT: {
          label: "IT & Công nghệ", emoji: "💻", jobs: 490, avgSalary: "22–50tr", topMissing: "Cloud Architecture (AWS/GCP)",
          skills: [
            { skill: "Cloud Architecture (AWS/GCP)", group: "Infrastructure", type: "Chuyên môn", demand: 96.2, supply: 36.5, gap: 59.7, status: "Rất thiếu", trend: "+58%", jobs: 471, courses: ["AWS Solutions Architect", "Google Cloud Pro", "Azure Expert"] },
            { skill: "Docker & Kubernetes (SRE)", group: "DevOps", type: "Chuyên môn", demand: 92.4, supply: 38.6, gap: 53.8, status: "Rất thiếu", trend: "+50%", jobs: 453, courses: ["CKA Kubernetes – CNCF", "Docker Mastery"] },
            { skill: "Golang & Fintech Backend", group: "Backend", type: "Chuyên môn", demand: 88.5, supply: 35.8, gap: 52.7, status: "Rất thiếu", trend: "+46%", jobs: 434, courses: ["Go Programming – Coursera", "Fintech Architecture"] },
            { skill: "ReactJS & Next.js Fullstack", group: "Frontend", type: "Chuyên môn", demand: 84.2, supply: 48.0, gap: 36.2, status: "Thiếu", trend: "+25%", jobs: 413, courses: ["Next.js Fullstack – Udemy", "TypeScript Pro"] },
            { skill: "Thanh toán số & Transaction", group: "Bảo mật", type: "Chuyên môn", demand: 82.0, supply: 39.5, gap: 42.5, status: "Rất thiếu", trend: "+38%", jobs: 402, courses: ["Payment Security PCI-DSS"] },
            { skill: "Data Engineer (Kafka/Spark)", group: "Dữ liệu", type: "Chuyên môn", demand: 78.5, supply: 36.0, gap: 42.5, status: "Rất thiếu", trend: "+44%", jobs: 385, courses: ["Kafka Streaming – Confluent"] },
            { skill: "Tiếng Anh thương mại Quốc tế", group: "Kỹ năng mềm", type: "Kỹ năng mềm", demand: 88.0, supply: 52.0, gap: 36.0, status: "Thiếu", trend: "+18%", jobs: 431, courses: ["Business English – EF"] },
            { skill: "Microservices High-load", group: "Kiến trúc", type: "Chuyên môn", demand: 75.0, supply: 41.2, gap: 33.8, status: "Thiếu", trend: "+32%", jobs: 368, courses: ["High Performance Systems"] },
            { skill: "Terraform & IaC CI/CD", group: "DevOps", type: "Chuyên môn", demand: 71.0, supply: 38.0, gap: 33.0, status: "Thiếu", trend: "+35%", jobs: 348, courses: ["Terraform HashiCorp"] },
            { skill: "SQL & NoSQL (Redis/Mongo)", group: "Database", type: "Chuyên môn", demand: 70.0, supply: 54.0, gap: 16.0, status: "Ổn định", trend: "+10%", jobs: 343, courses: ["Redis In-Memory – Redis"] }
          ],
          aiSuggestions: [
            {
              title: "Cloud Solutions (AWS/GCP) · thiếu 59,7%",
              content: "Nhu cầu di chuyển hệ thống lên đám mây tại TP.HCM ở mức cao nhất nước. Hãy chuyển chứng chỉ AWS từ 'bắt buộc' sang 'ưu tiên', tập trung kiểm tra kinh nghiệm thực chiến kiến trúc."
            },
            {
              title: "Kubernetes & DevOps · thiếu 53,8%",
              content: "Kỹ sư SRE rất khan hiếm và thường nhận 3–4 lời mời cùng lúc. Áp dụng chính sách Hybrid làm việc linh hoạt và thưởng dự án để cạnh tranh với các công ty IT nước ngoài."
            },
            {
              title: "Golang Fintech · thiếu 52,7%",
              content: "Các công ty ví điện tử và sàn TMĐT cạnh tranh nhân tài gay gắt. Có thể tuyển kỹ sư Java/C++ giỏi tư duy đồng thời (concurrency) để đào tạo nhanh sang Go."
            }
          ]
        },
        tourism: {
          label: "Du lịch & Khách sạn", emoji: "✈️", jobs: 240, avgSalary: "12–25tr", topMissing: "Revenue Management & OTA Booking",
          skills: [
            { skill: "Revenue Management & OTA", group: "Quản lý", type: "Chuyên môn", demand: 89.0, supply: 32.0, gap: 57.0, status: "Rất thiếu", trend: "+42%", jobs: 214, courses: ["Revenue Mgmt – Cornell", "OTA Channel Manager"] },
            { skill: "Tiếng Anh giao tiếp lưu loát", group: "Ngoại ngữ", type: "Kỹ năng mềm", demand: 91.0, supply: 45.0, gap: 46.0, status: "Rất thiếu", trend: "+22%", jobs: 218, courses: ["Advanced English – BC"] },
            { skill: "Quản lý chuỗi F&B cao cấp", group: "Nghiệp vụ", type: "Chuyên môn", demand: 82.0, supply: 40.0, gap: 42.0, status: "Rất thiếu", trend: "+28%", jobs: 197, courses: ["F&B Operations – Coursera"] },
            { skill: "Quản trị khách sạn PMS Opera", group: "Nghiệp vụ", type: "Chuyên môn", demand: 79.0, supply: 42.0, gap: 37.0, status: "Thiếu", trend: "+16%", jobs: 190, courses: ["Opera PMS MICROS"] },
            { skill: "Digital Marketing tour quốc tế", group: "Marketing", type: "Chuyên môn", demand: 75.0, supply: 45.0, gap: 30.0, status: "Thiếu", trend: "+24%", jobs: 180, courses: ["Google Ads Travel"] }
          ],
          aiSuggestions: [
            {
              title: "Revenue Management · thiếu 57,0%",
              content: "Thị trường lưu trú đô thị cạnh tranh khốc liệt. Nhân sự tối ưu giá phòng linh hoạt (Dynamic Pricing) và quản trị đa kênh OTA là yếu tố then chốt cho các khách sạn 4-5 sao."
            }
          ]
        },
        logistics: {
          label: "Logistics & XNK", emoji: "📦", jobs: 290, avgSalary: "15–30tr", topMissing: "Vận tải biển quốc tế (Sea Freight Forwarding)",
          skills: [
            { skill: "Sea Freight Forwarding QT", group: "Vận tải", type: "Chuyên môn", demand: 92.0, supply: 34.0, gap: 58.0, status: "Rất thiếu", trend: "+45%", jobs: 267, courses: ["Sea Freight Forwarding – FIATA"] },
            { skill: "Incoterms 2020 & Hợp đồng", group: "Nghiệp vụ", type: "Chuyên môn", demand: 86.0, supply: 38.0, gap: 48.0, status: "Rất thiếu", trend: "+20%", jobs: 249, courses: ["Incoterms 2020 – ICC"] },
            { skill: "Quản trị kho tự động WMS", group: "Kho vận", type: "Chuyên môn", demand: 81.0, supply: 36.0, gap: 45.0, status: "Rất thiếu", trend: "+35%", jobs: 235, courses: ["Automated WMS – Udemy"] },
            { skill: "Khai báo hải quan điện tử", group: "Nghiệp vụ", type: "Chuyên môn", demand: 84.0, supply: 46.0, gap: 38.0, status: "Thiếu", trend: "+18%", jobs: 244, courses: ["Customs Brokerage – VCCI"] },
            { skill: "Tiếng Anh Logistics thương mại", group: "Ngoại ngữ", type: "Kỹ năng mềm", demand: 85.0, supply: 49.0, gap: 36.0, status: "Thiếu", trend: "+15%", jobs: 247, courses: ["Maritime English – Coursera"] }
          ],
          aiSuggestions: [
            {
              title: "Sea Freight Forwarding · thiếu 58,0%",
              content: "Cụm cảng Cát Lái và Cái Mép - Thị Vải bùng nổ lượng container hàng tuần. Nhu cầu nhân viên chứng từ hàng hải và điều độ tàu biển quốc tế đang ở mức cực đại."
            }
          ]
        },
        economics: {
          label: "Kinh tế & Tài chính", emoji: "📊", jobs: 210, avgSalary: "15–35tr", topMissing: "Growth Marketing & Data Analytics",
          skills: [
            { skill: "Growth Marketing & Performance", group: "Marketing", type: "Chuyên môn", demand: 90.0, supply: 36.0, gap: 54.0, status: "Rất thiếu", trend: "+50%", jobs: 189, courses: ["Growth Hacking – Reforge", "Performance Ads"] },
            { skill: "Phân tích dữ liệu BI & SQL", group: "Dữ liệu", type: "Chuyên môn", demand: 88.0, supply: 38.0, gap: 50.0, status: "Rất thiếu", trend: "+45%", jobs: 185, courses: ["Power BI – Microsoft", "SQL Business"] },
            { skill: "Tài chính doanh nghiệp & Quỹ VC", group: "Tài chính", type: "Chuyên môn", demand: 82.0, supply: 35.0, gap: 47.0, status: "Rất thiếu", trend: "+35%", jobs: 172, courses: ["Venture Capital – Wharton"] },
            { skill: "Kế toán quản trị & ERP", group: "Kế toán", type: "Chuyên môn", demand: 78.0, supply: 42.0, gap: 36.0, status: "Thiếu", trend: "+14%", jobs: 164, courses: ["CMA Management Accounting"] },
            { skill: "CRM & Tự động hóa bán hàng", group: "Marketing", type: "Chuyên môn", demand: 76.0, supply: 44.0, gap: 32.0, status: "Thiếu", trend: "+25%", jobs: 160, courses: ["Salesforce CRM – Trailhead"] }
          ],
          aiSuggestions: [
            {
              title: "Growth Marketing & BI · thiếu 54,0%",
              content: "Môi trường E-Commerce và Fintech đòi hỏi nhân sự vừa có tư duy sáng tạo chiến dịch vừa phân tích chỉ số CAC/LTV chuẩn xác bằng Dashboarding."
            }
          ]
        },
        agriculture: {
          label: "Nông nghiệp", emoji: "🌾", jobs: 70, avgSalary: "10–20tr", topMissing: "Nông nghiệp đô thị & Tiêu chuẩn FDA/EU",
          skills: [
            { skill: "Chế biến nông sản xuất khẩu EU", group: "Chế biến", type: "Chuyên môn", demand: 82.0, supply: 32.0, gap: 50.0, status: "Rất thiếu", trend: "+35%", jobs: 57, courses: ["Food Safety EU Standards"] },
            { skill: "Tiêu chuẩn FDA / Organic", group: "Nghiệp vụ", type: "Chuyên môn", demand: 80.0, supply: 35.0, gap: 45.0, status: "Rất thiếu", trend: "+30%", jobs: 56, courses: ["FDA Compliance – Coursera"] },
            { skill: "Nông nghiệp thủy canh thông minh", group: "Công nghệ", type: "Chuyên môn", demand: 74.0, supply: 30.0, gap: 44.0, status: "Rất thiếu", trend: "+45%", jobs: 52, courses: ["Hydroponics Urban Farm"] },
            { skill: "Chuỗi cung ứng organic siêu thị", group: "Thương mại", type: "Chuyên môn", demand: 72.0, supply: 36.0, gap: 36.0, status: "Thiếu", trend: "+20%", jobs: 50, courses: ["Retail Agro Supply Chain"] }
          ],
          aiSuggestions: [
            {
              title: "Tiêu chuẩn FDA/EU · thiếu 50,0%",
              content: "Các doanh nghiệp chế biến tại TP.HCM tập trung nâng cao giá trị gia tăng xuất khẩu. Cần chuyên gia chứng nhận vệ sinh an toàn thực phẩm chuẩn quốc tế."
            }
          ]
        }
      },

      // ── 4. MIỀN TRUNG (ĐÀ NẴNG & DUYÊN HẢI) ──
      DN_CITY: {
        IT: {
          label: "IT & Công nghệ", emoji: "💻", jobs: 260, avgSalary: "14–32tr", topMissing: "IT Tiếng Nhật & BrSE",
          skills: [
            { skill: "IT Tiếng Nhật (N3+ / BrSE)", group: "Ngoại ngữ Tech", type: "Chuyên môn", demand: 89.0, supply: 28.0, gap: 61.0, status: "Rất thiếu", trend: "+42%", jobs: 231, courses: ["IT Japanese – FUNiX", "BrSE Training"] },
            { skill: "ReactJS / Next.js Frontend", group: "Frontend", type: "Chuyên môn", demand: 82.0, supply: 40.0, gap: 42.0, status: "Rất thiếu", trend: "+28%", jobs: 213, courses: ["ReactJS – Udemy"] },
            { skill: "Java Spring Boot Outsourcing", group: "Backend", type: "Chuyên môn", demand: 78.0, supply: 42.0, gap: 36.0, status: "Thiếu", trend: "+18%", jobs: 203, courses: ["Java Enterprise – Coursera"] },
            { skill: "Python AI Outsourcing", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 75.0, supply: 35.0, gap: 40.0, status: "Rất thiếu", trend: "+38%", jobs: 195, courses: ["Python AI – DataCamp"] },
            { skill: "Cloud & DevOps (AWS)", group: "DevOps", type: "Chuyên môn", demand: 70.0, supply: 32.0, gap: 38.0, status: "Thiếu", trend: "+35%", jobs: 182, courses: ["AWS Associate – Udemy"] },
            { skill: "QA/QC Automation Testing", group: "Testing", type: "Chuyên môn", demand: 68.0, supply: 42.0, gap: 26.0, status: "Thiếu", trend: "+20%", jobs: 177, courses: ["Selenium & Appium – Udemy"] },
            { skill: "Mobile App (Flutter/iOS)", group: "Mobile", type: "Chuyên môn", demand: 65.0, supply: 38.0, gap: 27.0, status: "Thiếu", trend: "+22%", jobs: 169, courses: ["Flutter & Dart – Coursera"] },
            { skill: "Tiếng Anh giao tiếp Tech", group: "Kỹ năng mềm", type: "Kỹ năng mềm", demand: 76.0, supply: 48.0, gap: 28.0, status: "Thiếu", trend: "+14%", jobs: 198, courses: ["Workplace English – BC"] }
          ],
          aiSuggestions: [
            {
              title: "IT Tiếng Nhật (BrSE) · thiếu 61,0%",
              content: "Đà Nẵng là trung tâm offshore phần mềm hàng đầu cho đối tác Nhật Bản. Doanh nghiệp nên tài trợ lớp tiếng Nhật N3/N2 buổi tối cho lập trình viên để giữ chân nhân sự."
            }
          ]
        },
        tourism: {
          label: "Du lịch & Khách sạn", emoji: "✈️", jobs: 230, avgSalary: "9–20tr", topMissing: "Quản trị Resort Biển & Tiếng Hàn",
          skills: [
            { skill: "Tiếng Hàn & Anh du lịch biển", group: "Ngoại ngữ", type: "Kỹ năng mềm", demand: 90.0, supply: 35.0, gap: 55.0, status: "Rất thiếu", trend: "+35%", jobs: 207, courses: ["Korean for Hospitality"] },
            { skill: "Quản trị Resort nghỉ dưỡng 5 sao", group: "Nghiệp vụ", type: "Chuyên môn", demand: 84.0, supply: 38.0, gap: 46.0, status: "Rất thiếu", trend: "+25%", jobs: 193, courses: ["Resort Management – Cornell"] },
            { skill: "Tổ chức sự kiện biển quốc tế", group: "Sự kiện", type: "Chuyên môn", demand: 75.0, supply: 36.0, gap: 39.0, status: "Thiếu", trend: "+30%", jobs: 173, courses: ["Event Planning – edX"] }
          ],
          aiSuggestions: [
            {
              title: "Tiếng Hàn du lịch nghỉ dưỡng · thiếu 55,0%",
              content: "Lượng du khách Hàn Quốc đến Đà Nẵng, Hội An chiếm tỷ trọng lớn. Ưu tiên nhân sự giao tiếp tiếng Hàn và quản lý dịch vụ khách hàng chuẩn quốc tế."
            }
          ]
        },
        logistics: {
          label: "Logistics & XNK", emoji: "📦", jobs: 160, avgSalary: "10–22tr", topMissing: "Logistics cảng biển miền Trung & Hành lang kinh tế EWEC",
          skills: [
            { skill: "Logistics cảng biển miền Trung", group: "Logistics", type: "Chuyên môn", demand: 82.0, supply: 35.0, gap: 47.0, status: "Rất thiếu", trend: "+25%", jobs: 131, courses: ["Port Logistics – edX"] },
            { skill: "Vận tải hành lang EWEC (Lào/Thái)", group: "Vận tải", type: "Chuyên môn", demand: 76.0, supply: 32.0, gap: 44.0, status: "Rất thiếu", trend: "+28%", jobs: 122, courses: ["Cross-border Trade EWEC"] }
          ],
          aiSuggestions: [
            {
              title: "Hành lang kinh tế Đông Tây (EWEC) · thiếu 44,0%",
              content: "Đà Nẵng là cửa ngõ ra biển của EWEC. Tuyển nhân sự có kỹ năng điều vận xuyên biên giới sang Lào và Thái Lan."
            }
          ]
        },
        economics: {
          label: "Kinh tế & Tài chính", emoji: "📊", jobs: 140, avgSalary: "9–22tr", topMissing: "Digital Marketing B2B & Kế toán MISA",
          skills: [
            { skill: "Digital Marketing du lịch & B2B", group: "Marketing", type: "Chuyên môn", demand: 82.0, supply: 40.0, gap: 42.0, status: "Rất thiếu", trend: "+30%", jobs: 115, courses: ["Digital Marketing – Google"] },
            { skill: "Kế toán MISA & Quản trị dòng tiền", group: "Kế toán", type: "Chuyên môn", demand: 78.0, supply: 46.0, gap: 32.0, status: "Thiếu", trend: "+12%", jobs: 109, courses: ["MISA Certified"] }
          ],
          aiSuggestions: [
            {
              title: "Digital Marketing B2B · thiếu 42,0%",
              content: "Hỗ trợ doanh nghiệp dịch vụ miền Trung quảng bá thương hiệu ra thị trường quốc tế."
            }
          ]
        },
        agriculture: {
          label: "Nông nghiệp", emoji: "🌾", jobs: 60, avgSalary: "8–16tr", topMissing: "Thủy hải sản miền Trung & Nông nghiệp đồi dốc",
          skills: [
            { skill: "Nuôi trồng hải sản biển lồng bè", group: "Thủy sản", type: "Chuyên môn", demand: 78.0, supply: 30.0, gap: 48.0, status: "Rất thiếu", trend: "+30%", jobs: 47, courses: ["Marine Aquaculture – FAO"] },
            { skill: "Nông nghiệp công nghệ cao trên cát", group: "Nông nghiệp", type: "Chuyên môn", demand: 72.0, supply: 26.0, gap: 46.0, status: "Rất thiếu", trend: "+35%", jobs: 43, courses: ["Coastal Agriculture"] }
          ],
          aiSuggestions: [
            {
              title: "Nuôi biển lồng bè công nghệ cao · thiếu 48,0%",
              content: "Nâng cao năng lực phòng ngừa bão lũ và áp dụng công nghệ nuôi biển xa bờ bền vững."
            }
          ]
        }
      },

      // ── 5. TOÀN QUỐC (TỔNG HỢP CẢ NƯỚC) ──
      all: {
        IT: {
          label: "IT & Công nghệ", emoji: "💻", jobs: 1150, avgSalary: "16–38tr", topMissing: "Python (AI & Phân tích dữ liệu)",
          skills: [
            { skill: "Python (AI & Phân tích dữ liệu)", group: "Lập trình & AI", type: "Chuyên môn", demand: 89.4, supply: 33.9, gap: 55.5, status: "Rất thiếu", trend: "+45%", jobs: 1004, courses: ["Python for Everyone – Coursera", "FastAPI – Udemy", "Data Analysis – DataCamp"] },
            { skill: "Machine Learning (AI)", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 84.6, supply: 36.6, gap: 48.0, status: "Rất thiếu", trend: "+50%", jobs: 920, courses: ["Machine Learning – Coursera", "Deep Learning – Fast.ai"] },
            { skill: "Docker & Cloud DevOps", group: "Infrastructure", type: "Chuyên môn", demand: 82.0, supply: 38.0, gap: 44.0, status: "Rất thiếu", trend: "+38%", jobs: 890, courses: ["Docker Mastery – Udemy", "Linux & CI/CD"] },
            { skill: "Cybersecurity & Mạng", group: "Bảo mật", type: "Chuyên môn", demand: 78.2, supply: 38.2, gap: 40.0, status: "Rất thiếu", trend: "+28%", jobs: 850, courses: ["Cybersecurity Specialist – Coursera", "CompTIA Security+"] },
            { skill: "Kubernetes & Microservices", group: "Infrastructure", type: "Chuyên môn", demand: 74.0, supply: 38.0, gap: 36.0, status: "Rất thiếu", trend: "+30%", jobs: 800, courses: ["CKA Kubernetes – CNCF"] },
            { skill: "ReactJS & Mobile App", group: "Frontend", type: "Chuyên môn", demand: 72.0, supply: 38.0, gap: 34.0, status: "Thiếu", trend: "+25%", jobs: 780, courses: ["ReactJS – Udemy", "Flutter Mobile – Coursera"] },
            { skill: "Data Analysis (Phân tích dữ liệu)", group: "AI/Dữ liệu", type: "Chuyên môn", demand: 68.0, supply: 34.0, gap: 34.0, status: "Thiếu", trend: "+19%", jobs: 740, courses: ["Data Analytics Pro", "Tableau BI"] },
            { skill: "Phần mềm Quản lý Doanh nghiệp (ERP)", group: "Phần mềm", type: "Chuyên môn", demand: 68.0, supply: 34.0, gap: 34.0, status: "Thiếu", trend: "+30%", jobs: 740, courses: ["ERP Fundamentals", "Odoo ERP"] },
            { skill: "SQL & Cơ sở dữ liệu lớn", group: "Database", type: "Chuyên môn", demand: 64.0, supply: 32.0, gap: 32.0, status: "Thiếu", trend: "+37%", jobs: 690, courses: ["PostgreSQL – Udemy", "MySQL Pro"] },
            { skill: "IoT & Cảm biến thông minh", group: "IoT/Phần cứng", type: "Chuyên môn", demand: 60.0, supply: 30.0, gap: 30.0, status: "Thiếu", trend: "+32%", jobs: 650, courses: ["IoT Farm – Coursera", "ESP32 & Sensors – Udemy", "Hệ thống nhúng – FUNiX"] },
            { skill: "Lập trình vi điều khiển", group: "Phần cứng", type: "Chuyên môn", demand: 54.0, supply: 28.0, gap: 26.0, status: "Thiếu", trend: "+35%", jobs: 580, courses: ["Embedded C – Udemy"] },
            { skill: "Git & Quản lý mã nguồn", group: "Quy trình kỹ thuật", type: "Chuyên môn", demand: 50.0, supply: 26.0, gap: 24.0, status: "Thiếu", trend: "+5%", jobs: 540, courses: ["Git Masterclass – Udemy"] },
            { skill: "Linux & Quản trị hệ thống", group: "Infrastructure", type: "Chuyên môn", demand: 46.0, supply: 26.0, gap: 20.0, status: "Thiếu", trend: "+26%", jobs: 500, courses: ["Linux Administration – RedHat"] },
            { skill: "Lập trình Java Spring Boot", group: "Backend", type: "Chuyên môn", demand: 42.0, supply: 28.0, gap: 14.0, status: "Thiếu", trend: "+15%", jobs: 460, courses: ["Spring Boot Microservices – Udemy"] },
            { skill: "JavaScript & TypeScript", group: "Frontend", type: "Chuyên môn", demand: 38.0, supply: 28.0, gap: 10.0, status: "Ổn định", trend: "+25%", jobs: 410, courses: ["TypeScript Deep Dive"] },
            { skill: "Phát triển RESTful API", group: "Backend", type: "Chuyên môn", demand: 34.0, supply: 28.0, gap: 6.0, status: "Ổn định", trend: "+12%", jobs: 370, courses: ["REST API Standards"] },
            { skill: "Lập trình C# .NET Core", group: "Backend", type: "Chuyên môn", demand: 30.0, supply: 28.0, gap: 2.0, status: "Ổn định", trend: "+8%", jobs: 320, courses: ["ASP.NET Core – Microsoft"] },
            { skill: "Node.js Express cơ bản", group: "Backend", type: "Chuyên môn", demand: 25.0, supply: 29.6, gap: -4.6, status: "Dư cung", trend: "-45%", jobs: 284, courses: ["NodeJS Complete Guide"] },
            { skill: "ReactJS Web Frontend thông thường", group: "Frontend", type: "Chuyên môn", demand: 28.0, supply: 33.7, gap: -5.7, status: "Dư cung", trend: "-45%", jobs: 320, courses: ["ReactJS Advanced – Udemy"] },
            { skill: "Lập trình PHP Laravel cũ", group: "Backend", type: "Chuyên môn", demand: 24.0, supply: 30.0, gap: -6.0, status: "Dư cung", trend: "-20%", jobs: 272, courses: ["Modern PHP Upgrade"] },
            { skill: "Quản trị Mạng LAN văn phòng cơ bản", group: "Bảo mật", type: "Chuyên môn", demand: 18.0, supply: 24.3, gap: -6.3, status: "Dư cung", trend: "-32%", jobs: 204, courses: ["Network Security Essentials"] },
            { skill: "CI/CD Pipeline căn bản", group: "DevOps", type: "Chuyên môn", demand: 15.0, supply: 22.7, gap: -7.7, status: "Dư cung", trend: "-42%", jobs: 172, courses: ["GitLab CI & Jenkins"] },
            { skill: "Cắt HTML/CSS/Bootstrap tĩnh", group: "Frontend", type: "Chuyên môn", demand: 22.0, supply: 30.5, gap: -8.5, status: "Dư cung", trend: "-35%", jobs: 248, courses: ["Responsive Web Design"] },
            { skill: "Quản trị CSDL Access / Foxpro cũ", group: "Database", type: "Chuyên môn", demand: 10.0, supply: 21.5, gap: -11.5, status: "Dư cung", trend: "-13%", jobs: 116, courses: ["Database Modernization"] },
            { skill: "Kiểm thử phần mềm thủ công (Manual Test)", group: "Testing", type: "Chuyên môn", demand: 14.0, supply: 25.7, gap: -11.7, status: "Dư cung", trend: "-40%", jobs: 160, courses: ["ISTQB Foundation"] },
            { skill: "Điện toán đám mây cơ bản (Cloud IaaS)", group: "Cloud", type: "Chuyên môn", demand: 11.0, supply: 23.8, gap: -12.8, status: "Dư cung", trend: "-45%", jobs: 124, courses: ["AWS Cloud Practitioner"] },
            { skill: "Framework FastAPI căn bản", group: "Backend", type: "Chuyên môn", demand: 10.0, supply: 23.7, gap: -13.7, status: "Dư cung", trend: "-36%", jobs: 116, courses: ["FastAPI Python – Udemy"] },
            { skill: "Kiểm thử tự động kịch bản cơ bản (Automated Testing)", group: "Testing", type: "Chuyên môn", demand: 12.0, supply: 28.3, gap: -16.3, status: "Dư cung", trend: "-7%", jobs: 136, courses: ["Selenium & Cypress – Udemy"] },
            { skill: "Cài đặt & Bảo trì phần cứng PC văn phòng", group: "Phần cứng", type: "Chuyên môn", demand: 10.0, supply: 30.0, gap: -20.0, status: "Dư cung", trend: "-40%", jobs: 112, courses: ["CompTIA A+ PC Hardware"] },
          ],
          aiSuggestions: [
            {
              title: "Python AI & Machine Learning · thiếu 58,7%",
              content: "Khoảng cách lớn nhất thị trường toàn quốc tập trung ở các kỹ năng AI, xử lý dữ liệu và đám mây. Doanh nghiệp cần đa dạng hóa nguồn tuyển và đào tạo nội bộ bổ sung."
            }
          ]
        },
        tourism: {
          label: "Du lịch & Khách sạn", emoji: "✈️", jobs: 680, avgSalary: "9–20tr", topMissing: "Hướng dẫn viên miệt vườn & sông nước",
          skills: [
            { skill: "Nghiệp vụ Hướng dẫn viên miệt vườn & sông nước", group: "Nghiệp vụ", type: "Chuyên môn", demand: 85.0, supply: 42.0, gap: 43.0, status: "Rất thiếu", trend: "+15%", jobs: 592, courses: ["Tour Guide Mekong – VNAT"] },
            { skill: "Vận hành Quản lý Ecolodge & Homestay", group: "Nghiệp vụ", type: "Chuyên môn", demand: 74.0, supply: 36.0, gap: 38.0, status: "Thiếu", trend: "+22%", jobs: 515, courses: ["Ecolodge Management – Cornell"] },
            { skill: "Digital Marketing & SEO Tour du lịch", group: "Marketing", type: "Chuyên môn", demand: 62.0, supply: 34.0, gap: 28.0, status: "Thiếu", trend: "+28%", jobs: 432, courses: ["Social Media Tourism – Moz"] },
            { skill: "Kỹ thuật Cứu hộ & Xử lý sự cố lộ trình sông", group: "Kỹ thuật", type: "Chuyên môn", demand: 65.2, supply: 38.1, gap: 27.1, status: "Thiếu", trend: "+10%", jobs: 454, courses: ["River Rescue & Safety"] },
            { skill: "Thuyết minh chuyên sâu Di sản & Văn hóa ĐBSCL", group: "Nghiệp vụ", type: "Chuyên môn", demand: 65.0, supply: 40.0, gap: 25.0, status: "Thiếu", trend: "+14%", jobs: 451, courses: ["Mekong Heritage & Culture"] },
            { skill: "Kỹ thuật Chế biến Ẩm thực Nam Bộ (Culinary Arts)", group: "F&B", type: "Chuyên môn", demand: 62.0, supply: 38.0, gap: 24.0, status: "Thiếu", trend: "+18%", jobs: 432, courses: ["Southern Vietnam Cuisine Master"] },
            { skill: "Quản trị Vận hành F&B Nhà hàng nổi & Du thuyền", group: "Nghiệp vụ", type: "Chuyên môn", demand: 60.0, supply: 41.0, gap: 19.0, status: "Thiếu", trend: "+12%", jobs: 416, courses: ["Cruise & Floating Restaurant Ops"] },
            { skill: "Kỹ thuật Bartender & Pha chế nhiệt đới", group: "F&B", type: "Chuyên môn", demand: 52.0, supply: 38.0, gap: 14.0, status: "Thiếu", trend: "+10%", jobs: 361, courses: ["Tropical Barista – VCA"] },
            { skill: "Nghiệp vụ Điều hành Tour (Tour Operations)", group: "Điều hành", type: "Chuyên môn", demand: 45.0, supply: 35.0, gap: 10.0, status: "Thiếu", trend: "+20%", jobs: 313, courses: ["Tour Operator Operations"] },
            { skill: "Thiết kế & Lập lộ trình Tour du lịch sinh thái", group: "Lộ trình", type: "Chuyên môn", demand: 42.0, supply: 36.0, gap: 6.0, status: "Ổn định", trend: "+12%", jobs: 291, courses: ["Ecotourism Route Planning"] },
            { skill: "Quản trị phần mềm PMS khách sạn & Kênh OTA", group: "Công nghệ", type: "Chuyên môn", demand: 38.0, supply: 36.0, gap: 2.0, status: "Ổn định", trend: "+3%", jobs: 262, courses: ["OTA & Channel Manager"] },
            { skill: "Nghiệp vụ Lễ tân sảnh tiêu chuẩn (Front Office)", group: "Nghiệp vụ", type: "Chuyên môn", demand: 35.0, supply: 38.0, gap: -3.0, status: "Dư cung", trend: "-5%", jobs: 243, courses: ["Front Desk Professional"] },
            { skill: "Marketing du lịch truyền thống (Brochure/Tờ rơi)", group: "Marketing", type: "Chuyên môn", demand: 14.0, supply: 18.4, gap: -4.4, status: "Dư cung", trend: "-7%", jobs: 96, courses: ["Tourism Marketing Fund"] },
            { skill: "Nghiệp vụ Làm phòng & Dọn phòng cơ bản (Housekeeping)", group: "Nghiệp vụ", type: "Chuyên môn", demand: 28.0, supply: 35.0, gap: -7.0, status: "Dư cung", trend: "-12%", jobs: 195, courses: ["Housekeeping Fundamentals"] },
            { skill: "Vận hành phần mềm Đặt phòng nội bộ cũ (PMS Legacy)", group: "Phần mềm", type: "Chuyên môn", demand: 13.6, supply: 24.0, gap: -10.4, status: "Dư cung", trend: "-14%", jobs: 96, courses: ["Hotel Software – PMS"] },
            { skill: "Nghiệp vụ Giặt là buồng phòng công nghiệp", group: "Buồng phòng", type: "Chuyên môn", demand: 20.0, supply: 32.0, gap: -12.0, status: "Dư cung", trend: "-18%", jobs: 137, courses: ["Industrial Laundry Standard"] },
            { skill: "Thiết kế Tour du lịch đại trà lý thuyết", group: "Nghiên cứu", type: "Chuyên môn", demand: 16.0, supply: 31.0, gap: -15.0, status: "Dư cung", trend: "-25%", jobs: 112, courses: ["Tour Planning Theory"] },
            { skill: "Quy trình Quản lý khách sạn truyền thống (Hotel Management)", group: "Quản lý", type: "Chuyên môn", demand: 10.0, supply: 32.0, gap: -22.0, status: "Dư cung", trend: "-22%", jobs: 70, courses: ["Hospitality Management"] },
            { skill: "Kiểm tra Vệ sinh an toàn thực phẩm thủ công (Food Safety)", group: "An toàn", type: "Chuyên môn", demand: 13.2, supply: 36.0, gap: -22.8, status: "Dư cung", trend: "-19%", jobs: 92, courses: ["HACCP Basics"] },
          ],
          aiSuggestions: [
            {
              title: "Nghiệp vụ lữ hành · thiếu 43,0%",
              content: "Phát triển đội ngũ hướng dẫn viên chuyên tuyến sinh thái sông nước tạo nét độc đáo cho toàn vùng."
            }
          ]
        },
        logistics: {
          label: "Logistics & XNK", emoji: "📦", jobs: 720, avgSalary: "11–24tr", topMissing: "Chuỗi cung ứng lạnh nông sản",
          skills: [
            { skill: "Vận hành Chuỗi cung ứng lạnh nông sản (Cold Chain)", group: "Kho lạnh", type: "Chuyên môn", demand: 89.0, supply: 24.0, gap: 65.0, status: "Rất thiếu", trend: "+45%", jobs: 642, courses: ["Cold Chain Logistics – Coursera", "Reefer Supply Chain"] },
            { skill: "Khai báo Hải quan điện tử nông thủy sản (VNACCS)", group: "Hải quan", type: "Chuyên môn", demand: 82.0, supply: 35.0, gap: 47.0, status: "Rất thiếu", trend: "+25%", jobs: 594, courses: ["Customs Agro-Export – VCCI"] },
            { skill: "Kỹ thuật Bảo quản & Kiểm soát khí quyển kho lạnh (CA Storage)", group: "Kho bãi", type: "Chuyên môn", demand: 78.0, supply: 36.0, gap: 42.0, status: "Rất thiếu", trend: "+30%", jobs: 564, courses: ["Post-harvest Storage – FAO"] },
            { skill: "Điều độ Vận tải thủy nội địa & Đội sà lan container", group: "Vận tải", type: "Chuyên môn", demand: 74.0, supply: 38.0, gap: 36.0, status: "Thiếu", trend: "+20%", jobs: 534, courses: ["Barge & Inland Waterway Logistics"] },
            { skill: "Vận hành Phần mềm Quản trị kho WMS & ERP Logistics", group: "Phần mềm", type: "Chuyên môn", demand: 64.0, supply: 32.0, gap: 32.0, status: "Thiếu", trend: "+28%", jobs: 462, courses: ["Warehouse WMS – Udemy"] },
            { skill: "Soạn thảo Hợp đồng Ngoại thương & Incoterms 2020", group: "Chứng từ", type: "Chuyên môn", demand: 69.0, supply: 42.0, gap: 27.0, status: "Thiếu", trend: "+14%", jobs: 498, courses: ["Incoterms 2020 – ICC"] },
            { skill: "Kiểm soát Tồn kho tự động bằng Barcode/RFID (Inventory Control)", group: "Kho vận", type: "Chuyên môn", demand: 65.0, supply: 41.0, gap: 24.0, status: "Thiếu", trend: "+38%", jobs: 468, courses: ["Inventory Optimization"] },
            { skill: "Quy hoạch & Điều phối Vận tải đa phương thức", group: "Điều độ", type: "Chuyên môn", demand: 61.0, supply: 39.0, gap: 22.0, status: "Ổn định", trend: "+10%", jobs: 441, courses: ["Multimodal Transport – edX"] },
            { skill: "Triển khai Hệ thống SAP / ERP SCM Module", group: "Hệ thống", type: "Chuyên môn", demand: 55.0, supply: 40.5, gap: 14.5, status: "Thiếu", trend: "+7%", jobs: 396, courses: ["SAP SCM Essentials"] },
            { skill: "Lập Bộ chứng từ Xuất khẩu kiểm dịch thực vật (Phytosanitary)", group: "Chứng từ", type: "Chuyên môn", demand: 50.0, supply: 38.0, gap: 12.0, status: "Thiếu", trend: "+15%", jobs: 360, courses: ["Phytosanitary Certificates"] },
            { skill: "Vận hành Hệ thống Băng chuyền & Phân loại tự động", group: "Kho vận", type: "Chuyên môn", demand: 46.0, supply: 38.0, gap: 8.0, status: "Ổn định", trend: "+10%", jobs: 330, courses: ["Automated Sortation Systems"] },
            { skill: "Quản trị Kho hàng tiêu chuẩn (Warehouse Management)", group: "Kho bãi", type: "Chuyên môn", demand: 42.0, supply: 41.0, gap: 1.0, status: "Ổn định", trend: "+26%", jobs: 303, courses: ["Warehouse Ops Standard"] },
            { skill: "Quy trình Bốc dỡ & Đóng gói thủ công kho bãi", group: "Kho vận", type: "Chuyên môn", demand: 30.0, supply: 35.0, gap: -5.0, status: "Dư cung", trend: "-8%", jobs: 216, courses: ["Packaging Guidelines"] },
            { skill: "Khai báo Thủ tục Hải quan thông thường tại cảng", group: "Hải quan", type: "Chuyên môn", demand: 23.0, supply: 29.0, gap: -6.0, status: "Dư cung", trend: "-13%", jobs: 165, courses: ["Customs Compliance Fund"] },
            { skill: "Nghiệp vụ Giao nhận Hàng lẻ đường biển cơ bản (LCL Freight)", group: "Giao nhận", type: "Chuyên môn", demand: 19.0, supply: 26.0, gap: -7.0, status: "Dư cung", trend: "-24%", jobs: 138, courses: ["Forwarding Fundamentals"] },
            { skill: "Điều phối Giao nhận Nội địa xe tải nhỏ", group: "Vận tải", type: "Chuyên môn", demand: 26.0, supply: 35.0, gap: -9.0, status: "Dư cung", trend: "-15%", jobs: 186, courses: ["Last Mile Delivery"] },
            { skill: "Vận hành Kho đá lạnh bảo quản quy mô nhỏ", group: "Kho lạnh", type: "Chuyên môn", demand: 11.0, supply: 21.0, gap: -10.0, status: "Dư cung", trend: "-14%", jobs: 78, courses: ["Small Scale Cold Storage"] },
            { skill: "Tra cứu Quy định Thương mại quốc tế sách vở", group: "Pháp lý", type: "Chuyên môn", demand: 13.5, supply: 25.0, gap: -11.5, status: "Dư cung", trend: "-43%", jobs: 96, courses: ["Trade Law Essentials"] },
            { skill: "Lập Lộ trình Tuyến xe vận tải thủ công trên giấy", group: "Điều độ", type: "Chuyên môn", demand: 9.0, supply: 23.0, gap: -14.0, status: "Dư cung", trend: "-44%", jobs: 66, courses: ["Routing & Dispatching"] },
            { skill: "Dự báo Nhu cầu kho hàng bằng phương pháp truyền thống", group: "Dự báo", type: "Chuyên môn", demand: 6.5, supply: 26.0, gap: -19.5, status: "Dư cung", trend: "-17%", jobs: 48, courses: ["Forecasting Methods"] },
            { skill: "Quản lý Đội xe tải truyền thống (Fleet Management)", group: "Đội xe", type: "Chuyên môn", demand: 9.0, supply: 29.0, gap: -20.0, status: "Dư cung", trend: "-22%", jobs: 66, courses: ["Fleet Maintenance"] },
            { skill: "Mô hình Chuỗi cung ứng lý thuyết hàn lâm (SCM Theory)", group: "Quản trị", type: "Chuyên môn", demand: 6.5, supply: 29.0, gap: -22.5, status: "Dư cung", trend: "-34%", jobs: 48, courses: ["SCM Theory – edX"] },
          ],
          aiSuggestions: [
            {
              title: "Quản lý chuỗi cung ứng · thiếu 65,0%",
              content: "Tập trung đào tạo kỹ năng số hóa luồng kho bãi và chứng từ điện tử liên vùng."
            }
          ]
        },
        economics: {
          label: "Kinh tế & Tài chính", emoji: "📊", jobs: 450, avgSalary: "11–26tr", topMissing: "Thương mại điện tử nông sản",
          skills: [
            { skill: "Vận hành Gian hàng TMĐT & Livestream nông sản", group: "E-Commerce", type: "Chuyên môn", demand: 86.0, supply: 32.0, gap: 54.0, status: "Rất thiếu", trend: "+55%", jobs: 375, courses: ["TikTok Shop Agro – Coursera", "E-Commerce Logistics"] },
            { skill: "Kỹ thuật Phân tích Chi phí Giá thành Nông sản (Cost Accounting)", group: "Tài chính", type: "Chuyên môn", demand: 78.0, supply: 36.0, gap: 42.0, status: "Rất thiếu", trend: "+25%", jobs: 338, courses: ["Cost Accounting – Coursera"] },
            { skill: "Sử dụng Phần mềm Kế toán MISA SME / FAST nâng cao", group: "Kế toán", type: "Chuyên môn", demand: 82.0, supply: 48.0, gap: 34.0, status: "Thiếu", trend: "+12%", jobs: 358, courses: ["MISA Certified Specialist"] },
            { skill: "Nghiệp vụ Thẩm định Tín dụng Chuỗi nông nghiệp", group: "Tài chính", type: "Chuyên môn", demand: 72.0, supply: 38.0, gap: 34.0, status: "Thiếu", trend: "+20%", jobs: 313, courses: ["Rural Credit & Agro Finance"] },
            { skill: "Kỹ thuật Chạy Quảng cáo Digital Marketing đa kênh (Ads Optimization)", group: "Marketing", type: "Chuyên môn", demand: 74.0, supply: 45.0, gap: 29.0, status: "Thiếu", trend: "+30%", jobs: 322, courses: ["Meta & Google Marketing"] },
            { skill: "Phân tích Báo cáo Tài chính Doanh nghiệp (Financial Statements)", group: "Tài chính", type: "Chuyên môn", demand: 68.5, supply: 40.0, gap: 28.5, status: "Thiếu", trend: "+19%", jobs: 299, courses: ["Financial Reporting – CFA"] },
            { skill: "Xây dựng Dashboard Quản trị bằng Power BI & DAX", group: "Công cụ", type: "Chuyên môn", demand: 70.0, supply: 44.0, gap: 26.0, status: "Thiếu", trend: "+18%", jobs: 305, courses: ["Power BI – Microsoft"] },
            { skill: "Định giá Hợp đồng Bao tiêu Nông sản kỳ hạn", group: "Tài chính", type: "Chuyên môn", demand: 66.0, supply: 42.0, gap: 24.0, status: "Thiếu", trend: "+10%", jobs: 288, courses: ["Agro Commodity Pricing"] },
            { skill: "Mô hình Quản trị Rủi ro Tín dụng & Danh mục Đầu tư", group: "Tài chính", type: "Chuyên môn", demand: 58.0, supply: 38.0, gap: 20.0, status: "Thiếu", trend: "+15%", jobs: 251, courses: ["Agro Credit Risk Mgmt"] },
            { skill: "Phân tích Dữ liệu Kế toán chuyên sâu bằng Excel (VBA/Power Query)", group: "Công cụ", type: "Chuyên môn", demand: 55.0, supply: 43.0, gap: 12.0, status: "Thiếu", trend: "+32%", jobs: 240, courses: ["Excel for Accountants"] },
            { skill: "Kê khai & Quyết toán Thuế Doanh nghiệp (Tax Compliance)", group: "Kế toán", type: "Chuyên môn", demand: 45.5, supply: 42.0, gap: 3.5, status: "Ổn định", trend: "+11%", jobs: 198, courses: ["Vietnam Tax Law & Filing"] },
            { skill: "Phân tích Hiệu quả Dự án Đầu tư (NPV, IRR, Payback)", group: "Tài chính", type: "Chuyên môn", demand: 40.5, supply: 40.0, gap: 0.5, status: "Ổn định", trend: "+33%", jobs: 176, courses: ["Corporate Finance Analysis"] },
            { skill: "Kê khai Thuế GTGT & Thuế TNCN cơ bản", group: "Kế toán", type: "Chuyên môn", demand: 38.0, supply: 42.0, gap: -4.0, status: "Dư cung", trend: "-8%", jobs: 165, courses: ["VAT & PIT Fundamentals"] },
            { skill: "Lập Bảng Mô hình Dòng tiền Dự toán thủ công", group: "Tài chính", type: "Chuyên môn", demand: 28.5, supply: 34.0, gap: -5.5, status: "Dư cung", trend: "-39%", jobs: 123, courses: ["Cash Flow Projections"] },
            { skill: "Nhập liệu Sổ sách Chứng từ Kế toán thủ công", group: "Kế toán", type: "Chuyên môn", demand: 30.0, supply: 38.0, gap: -8.0, status: "Dư cung", trend: "-18%", jobs: 131, courses: ["Bookkeeping Practice"] },
            { skill: "Hạch toán Phần mềm Kế toán MISA nghiệp vụ cơ bản", group: "Kế toán", type: "Chuyên môn", demand: 25.0, supply: 34.0, gap: -9.0, status: "Dư cung", trend: "-41%", jobs: 109, courses: ["Basic MISA Entry"] },
            { skill: "Kế toán Chi phí phân bổ thủ công theo lô", group: "Kế toán", type: "Chuyên môn", demand: 13.0, supply: 30.0, gap: -17.0, status: "Dư cung", trend: "-23%", jobs: 56, courses: ["Traditional Cost Accounting"] },
            { skill: "Quy trình Kiểm toán Nội bộ lý thuyết (Internal Auditing)", group: "Kiểm toán", type: "Chuyên môn", demand: 10.0, supply: 31.0, gap: -21.0, status: "Dư cung", trend: "-35%", jobs: 44, courses: ["Internal Audit Standard"] },
            { skill: "Quản trị Tài chính hàn lâm lý thuyết (Financial Management)", group: "Tài chính", type: "Chuyên môn", demand: 6.5, supply: 36.0, gap: -29.5, status: "Dư cung", trend: "-34%", jobs: 28, courses: ["Academic Financial Mgmt"] },
          ],
          aiSuggestions: [
            {
              title: "Phân tích dữ liệu kinh doanh · thiếu 50,4%",
              content: "Kết hợp giữa năng lực tài chính và công cụ Dashboarding thông minh."
            }
          ]
        },
        agriculture: {
          label: "Nông nghiệp", emoji: "🌾", jobs: 320, avgSalary: "8–18tr", topMissing: "AgTech (IoT & Cảm biến độ mặn)",
          skills: [
            { skill: "Vận hành Hệ thống AgTech (IoT & Cảm biến độ mặn/độ ẩm)", group: "Công nghệ", type: "Chuyên môn", demand: 88.0, supply: 22.0, gap: 66.0, status: "Rất thiếu", trend: "+65%", jobs: 284, courses: ["Smart Agriculture – edX", "Precision Agro IoT"] },
            { skill: "Kỹ thuật Điều khiển Drone Phun thuốc & Viễn thám Nông nghiệp", group: "Công nghệ", type: "Chuyên môn", demand: 76.0, supply: 20.0, gap: 56.0, status: "Rất thiếu", trend: "+60%", jobs: 246, courses: ["Drone Operation in Agro"] },
            { skill: "Quy trình Kiểm soát Tiêu chuẩn GlobalGAP / VietGAP", group: "Nghiệp vụ", type: "Chuyên môn", demand: 84.0, supply: 34.0, gap: 50.0, status: "Rất thiếu", trend: "+40%", jobs: 271, courses: ["GlobalGAP Certified Auditor"] },
            { skill: "Vận hành Hệ thống Tuần hoàn Nuôi tôm/cá công nghệ cao (RAS)", group: "Thủy sản", type: "Chuyên môn", demand: 78.0, supply: 32.0, gap: 46.0, status: "Rất thiếu", trend: "+38%", jobs: 252, courses: ["RAS Aquaculture – SEAFDEC"] },
            { skill: "Kỹ thuật Chế biến sâu & Sấy thăng hoa sau thu hoạch", group: "Chế biến", type: "Chuyên môn", demand: 72.0, supply: 28.0, gap: 44.0, status: "Rất thiếu", trend: "+32%", jobs: 234, courses: ["Food Tech & Freeze Drying"] },
            { skill: "Thiết lập & Quản lý Hệ thống Mã vùng trồng xuất khẩu (OTAS)", group: "Thương mại", type: "Chuyên môn", demand: 68.0, supply: 30.0, gap: 38.0, status: "Thiếu", trend: "+25%", jobs: 219, courses: ["Traceability & Food Standards"] },
            { skill: "Kỹ thuật Canh tác Thủy canh & Nhà màng Thông minh", group: "Kỹ thuật", type: "Chuyên môn", demand: 65.0, supply: 35.0, gap: 30.0, status: "Thiếu", trend: "+28%", jobs: 210, courses: ["Hydroponics & Greenhouse"] },
            { skill: "Ứng dụng Kỹ thuật Bảo vệ Thực vật Sinh học (IPM)", group: "Nghiệp vụ", type: "Chuyên môn", demand: 62.0, supply: 38.0, gap: 24.0, status: "Thiếu", trend: "+12%", jobs: 201, courses: ["IPM Biological Control – Cornell"] },
            { skill: "Quy trình Đánh giá Chứng nhận Hữu cơ quốc tế (USDA/EU Organic)", group: "Chứng chỉ", type: "Chuyên môn", demand: 60.0, supply: 38.0, gap: 22.0, status: "Thiếu", trend: "+18%", jobs: 194, courses: ["Organic Certification Process"] },
            { skill: "Kỹ thuật Lai ghép & Chọn giống Cây trồng chịu hạn mặn", group: "Giống", type: "Chuyên môn", demand: 54.0, supply: 36.0, gap: 18.0, status: "Thiếu", trend: "+20%", jobs: 174, courses: ["Saline Resistant Breeding"] },
            { skill: "Vận hành Phần mềm Quản lý Hợp tác xã số (Digital Coop)", group: "Quản trị", type: "Chuyên môn", demand: 46.0, supply: 38.0, gap: 8.0, status: "Ổn định", trend: "+8%", jobs: 149, courses: ["Agro Cooperative Management"] },
            { skill: "Kỹ thuật Bảo quản Lúa gạo Silô quy mô lớn", group: "Sau thu hoạch", type: "Chuyên môn", demand: 42.0, supply: 38.0, gap: 4.0, status: "Ổn định", trend: "+6%", jobs: 136, courses: ["Modern Silo Operation"] },
            { skill: "Vận hành Máy cấy & Cơ giới hóa đồng ruộng", group: "Cơ giới", type: "Chuyên môn", demand: 38.0, supply: 37.0, gap: 1.0, status: "Ổn định", trend: "+2%", jobs: 122, courses: ["Mechanized Seeding & Planting"] },
            { skill: "Sơ chế Nông sản phân loại thủ công", group: "Thủ công", type: "Chuyên môn", demand: 32.0, supply: 36.0, gap: -4.0, status: "Dư cung", trend: "-10%", jobs: 104, courses: ["Post-harvest Handling Manual"] },
            { skill: "Bảo quản Nông sản kho nông hộ truyền thống", group: "Lưu kho", type: "Chuyên môn", demand: 28.0, supply: 36.0, gap: -8.0, status: "Dư cung", trend: "-15%", jobs: 90, courses: ["Traditional Storage Upgrade"] },
            { skill: "Kỹ thuật Phối trộn Phân bón hóa học truyền thống", group: "Kỹ thuật cũ", type: "Chuyên môn", demand: 24.0, supply: 38.0, gap: -14.0, status: "Dư cung", trend: "-25%", jobs: 77, courses: ["Fertilizer Safety & Transition"] },
            { skill: "Tưới tiêu thủ công dẫn dòng mương rãnh", group: "Thủy lợi", type: "Chuyên môn", demand: 20.0, supply: 37.0, gap: -17.0, status: "Dư cung", trend: "-30%", jobs: 64, courses: ["Drip Irrigation Modernization"] },
            { skill: "Kỹ thuật Canh tác Lúa thường năng suất thấp", group: "Trồng trọt", type: "Chuyên môn", demand: 18.0, supply: 38.0, gap: -20.0, status: "Dư cung", trend: "-35%", jobs: 57, courses: ["High-yield Rice Farming"] },
            { skill: "Thu hoạch Cắt lúa bằng tay thủ công", group: "Thu hoạch", type: "Chuyên môn", demand: 15.0, supply: 40.0, gap: -25.0, status: "Dư cung", trend: "-40%", jobs: 48, courses: ["Combine Harvester Operation"] },
          ],
          aiSuggestions: [
            {
              title: "AgTech & Drone · thiếu 66,0%",
              content: "Ứng dụng công nghệ cao vào nông nghiệp mang lại bước nhảy vọt năng suất, cần đẩy mạnh liên kết đào tạo viện trường."
            }
          ]
        }
      }
    };

    // Khởi tạo INDUSTRY_DATA mặc định lấy từ Cần Thơ (hoặc Toàn quốc)
    const INDUSTRY_DATA = JSON.parse(JSON.stringify(REGIONAL_INDUSTRY_DATA.CT));

    function getEffectiveRegionKey(locKey) {
      // Mỗi tỉnh/thành là một đơn vị độc lập từ MySQL, tuyệt đối không tự động gộp sai vào Cần Thơ, Hà Nội hay TP.HCM
      if (!locKey || locKey === 'all') return 'all';
      return locKey;
    }

    function applyRegionalIndustryData(locKey) {
      const regionKey = getEffectiveRegionKey(locKey);
      const isLiveMode = (typeof window.dashboardDataMode !== 'undefined' && window.dashboardDataMode === 'mysql');
      const live = window.liveDashboardData;
      const details = (isLiveMode && live && live.industries_detail && Object.keys(live.industries_detail).length > 0)
        ? live.industries_detail
        : null;

      if (details) {
        ['IT', 'tourism', 'logistics', 'economics', 'agriculture'].forEach(indKey => {
          if (!INDUSTRY_DATA[indKey]) {
            INDUSTRY_DATA[indKey] = { label: indKey, jobs: 0, avgSalary: 'Chưa có dữ liệu', topMissing: 'Chưa có dữ liệu', skills: [] };
          }
          if (details[indKey]) {
            const d = details[indKey];
            INDUSTRY_DATA[indKey].label = d.label || INDUSTRY_DATA[indKey].label;
            INDUSTRY_DATA[indKey].jobs = d.jobs || 0;
            INDUSTRY_DATA[indKey].surveys = d.surveys || 0;
            INDUSTRY_DATA[indKey].has_data = !!d.has_data;
            INDUSTRY_DATA[indKey].has_gap_data = !!d.has_gap_data;
            INDUSTRY_DATA[indKey].avgSalary = d.avg_salary || 'Chưa có dữ liệu';
            INDUSTRY_DATA[indKey].topMissing = d.top_missing || 'Chưa có dữ liệu';
            INDUSTRY_DATA[indKey].skills = Array.isArray(d.skills) ? d.skills : [];
          } else {
            INDUSTRY_DATA[indKey].jobs = 0;
            INDUSTRY_DATA[indKey].surveys = 0;
            INDUSTRY_DATA[indKey].has_data = false;
            INDUSTRY_DATA[indKey].has_gap_data = false;
            INDUSTRY_DATA[indKey].avgSalary = 'Chưa có dữ liệu';
            INDUSTRY_DATA[indKey].topMissing = 'Chưa có dữ liệu';
            INDUSTRY_DATA[indKey].skills = [];
          }
        });
      } else if (isLiveMode) {
        ['IT', 'tourism', 'logistics', 'economics', 'agriculture'].forEach(key => {
          INDUSTRY_DATA[key] = {label:key,jobs:0,surveys:0,skills:[],has_data:false,has_gap_data:false,avgSalary:null,topMissing:null};
        });
      } else {
        const regionData = REGIONAL_INDUSTRY_DATA[regionKey] || REGIONAL_INDUSTRY_DATA[locKey] || null;
        ['IT', 'tourism', 'logistics', 'economics', 'agriculture'].forEach(indKey => {
          if (regionData && regionData[indKey]) {
            INDUSTRY_DATA[indKey] = JSON.parse(JSON.stringify(regionData[indKey]));
          } else {
            INDUSTRY_DATA[indKey] = { label: indKey, jobs: 0, surveys: 0, has_data: false, has_gap_data: false, avgSalary: 'Chưa có dữ liệu', topMissing: 'Chưa có dữ liệu', skills: [] };
          }
        });
      }
    }

    const WORKERS_DATA = [
      // ── CẦN THƠ (500 CV Sinh viên - Năm 2026) ──
      { id: "SV-CT-001", name: "Nguyễn Văn An", major: "Công nghệ thông tin", school: "ĐH Cần Thơ", skills: ["Python", "SQL", "Git"], match: "Lập trình viên Backend", location: "Cần Thơ", year: "2026", status: "active" },
      { id: "SV-CT-002", name: "Trần Thị Bình", major: "Quản trị kinh doanh", school: "ĐH Kinh tế CT", skills: ["Digital Marketing", "Excel", "Communication"], match: "Marketing Specialist", location: "Cần Thơ", year: "2026", status: "active" },
      { id: "SV-CT-003", name: "Lê Văn Cường", major: "Logistics", school: "ĐH Cần Thơ", skills: ["Logistics", "English", "Problem Solving"], match: "Chuyên viên Xuất nhập khẩu", location: "Cần Thơ", year: "2026", status: "pending" },
      { id: "SV-CT-004", name: "Phạm Thị Dung", major: "Du lịch", school: "CĐ Du lịch CT", skills: ["English", "Customer Service", "Communication"], match: "Hướng dẫn viên Du lịch", location: "Cần Thơ", year: "2026", status: "active" },
      { id: "SV-CT-005", name: "Hoàng Văn Em", major: "Công nghệ thông tin", school: "ĐH FPT Cần Thơ", skills: ["Python", "Machine Learning", "Docker"], match: "AI/ML Engineer", location: "Cần Thơ", year: "2026", status: "active" },
      { id: "SV-CT-006", name: "Vũ Thị Hoa", major: "Kế toán", school: "ĐH Nam Cần Thơ", skills: ["Accounting", "Excel", "MISA"], match: "Kế toán Tổng hợp", location: "Cần Thơ", year: "2026", status: "pending" },

      // ── HÀ NỘI (500 CV Lao động - Năm 2026) ──
      { id: "SV-HN-101", name: "Nguyễn Hoàng Minh", major: "Khoa học Máy tính", school: "ĐH Bách Khoa Hà Nội", skills: ["Python", "FastAPI", "Docker", "PostgreSQL"], match: "Senior Python Developer", location: "Hà Nội", year: "2026", status: "active" },
      { id: "SV-HN-102", name: "Đặng Thu Thảo", major: "Khoa học Dữ liệu", school: "ĐH Công nghệ - ĐHQGHN", skills: ["Python", "TensorFlow", "Pandas", "SQL"], match: "Data Scientist / AI", location: "Hà Nội", year: "2026", status: "active" },
      { id: "SV-HN-103", name: "Trịnh Quốc Huy", major: "An toàn Thông tin", school: "Học viện Bưu chính Viễn thông HN", skills: ["Cybersecurity", "Network Security", "Linux"], match: "Security Specialist", location: "Hà Nội", year: "2026", status: "active" },
      { id: "SV-HN-104", name: "Phan Mỹ Linh", major: "Tài chính - Ngân hàng", school: "ĐH Kinh tế Quốc dân", skills: ["Financial Analysis", "Power BI", "Excel nâng cao"], match: "Chuyên viên Phân tích Tài chính", location: "Hà Nội", year: "2026", status: "active" },
      { id: "SV-HN-105", name: "Ngô Quang Đức", major: "Kỹ thuật Phần mềm", school: "ĐH Bách Khoa Hà Nội", skills: ["Java", "Spring Boot", "Microservices", "Git"], match: "Enterprise Backend Dev", location: "Hà Nội", year: "2026", status: "active" },

      // ── TP. HỒ CHÍ MINH (500 CV Lao động - Năm 2026) ──
      { id: "SV-HCM-201", name: "Trương Gia Bảo", major: "Hệ thống Thông tin", school: "ĐH Bách Khoa TP.HCM", skills: ["Cloud (AWS/GCP)", "Kubernetes", "DevOps", "Terraform"], match: "Cloud DevOps Engineer", location: "TP. Hồ Chí Minh", year: "2026", status: "active" },
      { id: "SV-HCM-202", name: "Lâm Uyên Nhi", major: "E-Commerce & Marketing", school: "ĐH Kinh tế TP.HCM (UEH)", skills: ["Digital Marketing", "SEO/SEM", "Google Analytics", "CRM"], match: "Growth Marketing Lead", location: "TP. Hồ Chí Minh", year: "2026", status: "active" },
      { id: "SV-HCM-203", name: "Võ Thành Trung", major: "Khoa học Máy tính", school: "ĐH Khoa học Tự nhiên TP.HCM", skills: ["Golang", "Docker", "Kafka", "Redis"], match: "Fintech Platform Engineer", location: "TP. Hồ Chí Minh", year: "2026", status: "active" },
      { id: "SV-HCM-204", name: "Đoàn Khánh Vy", major: "Logistics & Supply Chain", school: "ĐH Giao thông Vận tải TP.HCM", skills: ["Supply Chain", "SAP ERP", "Incoterms", "English"], match: "Global Logistics Coordinator", location: "TP. Hồ Chí Minh", year: "2026", status: "active" },
      { id: "SV-HCM-205", name: "Nguyễn Hải Đăng", major: "Trí tuệ Nhân tạo", school: "ĐH Quốc tế - ĐHQG TP.HCM", skills: ["Python", "PyTorch", "LLM Fine-tuning", "FastAPI"], match: "GenAI Solutions Engineer", location: "TP. Hồ Chí Minh", year: "2026", status: "active" },
    ];

    const JOBS_DATA = [
      // ── CẦN THƠ (1,000 Tin Tuyển Dụng 2026) ──
      { id: "JB-CT-001", title: "Python Backend Developer", company: "FPT Software Cần Thơ", location: "Cần Thơ", industry: "IT", salary: "15–25tr/th", skills: ["Python", "FastAPI", "Docker", "PostgreSQL"], postedDate: "15/10/2026", year: "2026", status: "active" },
      { id: "JB-CT-002", title: "Data Analyst / BI Specialist", company: "Viettel Digital Cần Thơ", location: "Cần Thơ", industry: "IT", salary: "12–20tr/th", skills: ["Python", "SQL", "Power BI"], postedDate: "12/10/2026", year: "2026", status: "active" },
      { id: "JB-CT-003", title: "Logistics & Chuỗi Cung Ứng ĐBSCL", company: "DHL Express Cần Thơ", location: "Cần Thơ", industry: "Logistics", salary: "12–18tr/th", skills: ["Supply Chain", "SAP", "English"], postedDate: "08/10/2026", year: "2026", status: "active" },
      { id: "JB-CT-004", title: "Hướng Dẫn Viên Du Lịch Quốc Tế", company: "Saigontourist Chi Nhánh Cần Thơ", location: "Cần Thơ", industry: "Du lịch", salary: "12–20tr/th", skills: ["English", "Communication", "Local Knowledge"], postedDate: "05/10/2026", year: "2026", status: "active" },

      // ── HÀ NỘI (1,000 Tin Tuyển Dụng 2026) ──
      { id: "JB-HN-101", title: "Senior AI / Python Research Engineer", company: "Viettel AI Lab Hà Nội", location: "Hà Nội", industry: "IT", salary: "35–65tr/th", skills: ["Python", "PyTorch", "LLM", "Docker"], postedDate: "20/10/2026", year: "2026", status: "active" },
      { id: "JB-HN-102", title: "Chuyên Viên An Toàn Thông Tin (SOC)", company: "VNPT Cyber Security", location: "Hà Nội", industry: "IT", salary: "22–40tr/th", skills: ["Cybersecurity", "Network Security", "Linux", "SIEM"], postedDate: "18/10/2026", year: "2026", status: "active" },
      { id: "JB-HN-103", title: "Lead Data Analyst & BI Financial", company: "Techcombank Head Office Hà Nội", location: "Hà Nội", industry: "Kinh tế", salary: "25–45tr/th", skills: ["SQL", "Power BI", "Python", "Finance"], postedDate: "14/10/2026", year: "2026", status: "active" },
      { id: "JB-HN-104", title: "Chuyên Viên Xuất Nhập Khẩu & Hải Quan", company: "Vinafreight Hà Nội", location: "Hà Nội", industry: "Logistics", salary: "15–28tr/th", skills: ["Hải quan VNACCS", "Incoterms", "Tiếng Anh thương mại"], postedDate: "10/10/2026", year: "2026", status: "active" },

      // ── TP. HỒ CHÍ MINH (1,000 Tin Tuyển Dụng 2026) ──
      { id: "JB-HCM-201", title: "Cloud Solutions Architect (AWS/GCP)", company: "VNG Corporation TP.HCM", location: "TP. Hồ Chí Minh", industry: "IT", salary: "40–75tr/th", skills: ["Cloud (AWS/GCP)", "Kubernetes", "DevOps", "Terraform"], postedDate: "22/10/2026", year: "2026", status: "active" },
      { id: "JB-HCM-202", title: "Senior DevOps / SRE Platform Engineer", company: "MoMo Fintech TP.HCM", location: "TP. Hồ Chí Minh", industry: "IT", salary: "35–60tr/th", skills: ["Docker & DevOps", "Kubernetes", "CI/CD", "Monitoring"], postedDate: "19/10/2026", year: "2026", status: "active" },
      { id: "JB-HCM-203", title: "Digital Performance Marketing Lead", company: "Shopee Vietnam Headquarter", location: "TP. Hồ Chí Minh", industry: "Kinh tế", salary: "28–50tr/th", skills: ["Digital Marketing", "SEO/SEM", "Data Analytics"], postedDate: "16/10/2026", year: "2026", status: "active" },
      { id: "JB-HCM-204", title: "Supply Chain & Operations Manager", company: "Ahamove Supply Chain", location: "TP. Hồ Chí Minh", industry: "Logistics", salary: "25–45tr/th", skills: ["Supply Chain", "Warehouse Mgmt", "SAP ERP"], postedDate: "11/10/2026", year: "2026", status: "active" },
    ];

    const COURSES_DATA = [
      // IT
      { id: "C001", title: "Python for Everybody Specialization", skill: "Python", group: "IT", industry: "IT", provider: "Coursera × Univ. of Michigan", platform: "Coursera", duration: "4 tháng", price: "Miễn phí (Audit)", rating: 4.8, color: "#6366f1", url: "https://www.coursera.org/specializations/python" },
      { id: "C002", title: "Machine Learning Specialization", skill: "Machine Learning", group: "AI/Data", industry: "IT", provider: "Coursera × DeepLearning.AI", platform: "Coursera", duration: "3 tháng", price: "Miễn phí (Audit)", rating: 4.9, color: "#a855f7", url: "https://www.coursera.org/specializations/machine-learning-introduction" },
      { id: "C003", title: "Google Data Analytics Professional Certificate", skill: "Data Analysis", group: "AI/Data", industry: "IT", provider: "Coursera × Google", platform: "Coursera", duration: "6 tháng", price: "Miễn phí (Audit)", rating: 4.8, color: "#4285f4", url: "https://www.coursera.org/professional-certificates/google-data-analytics" },
      { id: "C004", title: "React – The Complete Guide (incl. Hooks, Redux)", skill: "ReactJS", group: "Frontend", industry: "IT", provider: "Udemy × Maximilian", platform: "Udemy", duration: "48 giờ", price: "299.000đ", rating: 4.9, color: "#0891b2", url: "https://www.udemy.com/course/react-the-complete-guide-incl-redux/" },
      { id: "C005", title: "Docker & Kubernetes: The Practical Guide", skill: "Docker & DevOps", group: "DevOps", industry: "IT", provider: "Udemy × Academind", platform: "Udemy", duration: "24 giờ", price: "249.000đ", rating: 4.9, color: "#2496ed", url: "https://www.udemy.com/course/docker-kubernetes-the-practical-guide/" },
      { id: "C006", title: "SQL for Data Science", skill: "SQL & Database", group: "Database", industry: "IT", provider: "Coursera × UC Davis", platform: "Coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, color: "#f59e0b", url: "https://www.coursera.org/learn/sql-for-data-science" },
      { id: "C007", title: "Git & GitHub Bootcamp", skill: "Git & CI/CD", group: "DevOps", industry: "IT", provider: "Udemy × Colt Steele", platform: "Udemy", duration: "17 giờ", price: "199.000đ", rating: 4.8, color: "#f05032", url: "https://www.udemy.com/course/git-and-github-bootcamp/" },
      { id: "C008", title: "AWS Certified Cloud Practitioner Essentials", skill: "Cloud (AWS/GCP)", group: "Cloud", industry: "IT", provider: "Amazon Web Services", platform: "AWS Training", duration: "6 giờ", price: "Miễn phí", rating: 4.8, color: "#ff9900", url: "https://aws.amazon.com/training/digital/aws-cloud-practitioner-essentials/" },
      { id: "C009", title: "Google Cybersecurity Professional Certificate", skill: "Cybersecurity", group: "Security", industry: "IT", provider: "Coursera × Google", platform: "Coursera", duration: "6 tháng", price: "Miễn phí (Audit)", rating: 4.8, color: "#ef4444", url: "https://www.coursera.org/professional-certificates/google-cybersecurity" },
      { id: "C010", title: "AI Ethics: Global Perspectives", skill: "AI Ethics", group: "AI/Data", industry: "IT", provider: "edX × Harvard Online", platform: "edX", duration: "4 tuần", price: "Miễn phí", rating: 4.7, color: "#8b5cf6", url: "https://www.edx.org/learn/artificial-intelligence/harvard-university-data-science-ethics" },

      // DU LỊCH & KHÁCH SẠN
      { id: "C011", title: "English for Tourism & Hospitality Management", skill: "Tiếng Anh Du lịch", group: "Ngoại ngữ", industry: "tourism", provider: "British Council × edX", platform: "British Council", duration: "6 tuần", price: "Miễn phí", rating: 4.8, color: "#10b981", url: "https://learnenglish.britishcouncil.org/" },
      { id: "C012", title: "Nghiệp Vụ Hướng Dẫn Viên Du Lịch Quốc Tế", skill: "Hướng dẫn du lịch", group: "Nghiệp vụ", industry: "tourism", provider: "Trường Du Lịch Saigontourist", platform: "Saigontourist", duration: "2 tháng", price: "2.500.000đ", rating: 4.9, color: "#06b6d4", url: "https://saigontourist.edu.vn/khoa-hoc-nghiep-vu-huong-dan-vien-du-lich/" },
      { id: "C013", title: "Hotel Management & Operations Specialization", skill: "Quản lý khách sạn", group: "Nghiệp vụ", industry: "tourism", provider: "edX × Cornell University", platform: "edX", duration: "3 tháng", price: "Miễn phí (Audit)", rating: 4.8, color: "#0ea5e9", url: "https://www.edx.org/learn/hospitality-management" },
      { id: "C014", title: "Customer Service Fundamentals in Hospitality", skill: "Chăm sóc khách hàng", group: "Dịch vụ", industry: "tourism", provider: "Coursera × Zendesk", platform: "Coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, color: "#ec4899", url: "https://www.coursera.org/learn/customer-service-fundamentals" },
      { id: "C015", title: "Khóa Học Tiếng Trung Giao Tiếp & Du Lịch HSK", skill: "Tiếng Trung HSK", group: "Ngoại ngữ", industry: "tourism", provider: "Coursera × Peking University", platform: "Coursera", duration: "8 tuần", price: "Miễn phí", rating: 4.8, color: "#f97316", url: "https://www.coursera.org/learn/hsk-4" },
      { id: "C016", title: "Thiết Kế & Điều Hành Tour Du Lịch Sinh Thái ĐBSCL", skill: "Lên kế hoạch tour", group: "Nghiệp vụ", industry: "tourism", provider: "Trung Tâm Đào Tạo ĐH Cần Thơ", platform: "CTU Edu", duration: "4 tuần", price: "1.800.000đ", rating: 4.8, color: "#14b8a6", url: "https://ctu.edu.vn" },
      { id: "C017", title: "Hotel Revenue Management Strategy", skill: "Revenue Management", group: "Quản lý", industry: "tourism", provider: "Coursera × ESSEC", platform: "Coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, color: "#6366f1", url: "https://www.coursera.org/learn/hotel-distribution" },

      // LOGISTICS & XNK
      { id: "C018", title: "Supply Chain Principles & Global Logistics", skill: "Quản lý chuỗi cung ứng", group: "Logistics", industry: "logistics", provider: "edX × MIT OpenCourseWare", platform: "edX", duration: "10 tuần", price: "Miễn phí", rating: 4.9, color: "#f59e0b", url: "https://www.edx.org/learn/supply-chain-management" },
      { id: "C019", title: "Thủ Tục Hải Quan Điện Tử & Khai Báo VNACCS/VCIS", skill: "Nghiệp vụ hải quan", group: "Pháp chế", industry: "logistics", provider: "VCCI Chi Nhánh Cần Thơ", platform: "VCCI", duration: "4 tuần", price: "1.500.000đ", rating: 4.9, color: "#d97706", url: "https://vccicantho.com.vn" },
      { id: "C020", title: "Nghiệp Vụ Xuất Nhập Khẩu & Chứng Từ Thực Chiến", skill: "Xuất nhập khẩu", group: "Nghiệp vụ", industry: "logistics", provider: "VCCI Cần Thơ × Viện Logistics", platform: "VCCI", duration: "6 tuần", price: "2.200.000đ", rating: 4.9, color: "#b45309", url: "https://vccicantho.com.vn" },
      { id: "C021", title: "Warehouse Management & Inventory Control Systems", skill: "Quản lý kho hàng", group: "Logistics", industry: "logistics", provider: "edX × Delft University", platform: "edX", duration: "6 tuần", price: "Miễn phí", rating: 4.7, color: "#84cc16", url: "https://www.edx.org/learn/supply-chain-management" },
      { id: "C022", title: "SAP S/4HANA Supply Chain & Logistics Overview", skill: "SAP/ERP", group: "Phần mềm", industry: "logistics", provider: "SAP Learning Official", platform: "SAP", duration: "4 tuần", price: "Miễn phí", rating: 4.8, color: "#0284c7", url: "https://learning.sap.com/" },
      { id: "C023", title: "Incoterms 2020 Masterclass for Trade", skill: "Incoterms 2020", group: "Thương mại", industry: "logistics", provider: "International Chamber of Commerce", platform: "ICC Academy", duration: "2 tuần", price: "Có phí", rating: 4.9, color: "#64748b", url: "https://2go.iccwbo.org/incoterms-2020-english.html" },

      // KINH TẾ & TÀI CHÍNH
      { id: "C024", title: "Google Digital Marketing & E-Commerce Certificate", skill: "Digital Marketing", group: "Marketing", industry: "economics", provider: "Google Skillshop", platform: "Google", duration: "3 tháng", price: "Miễn phí", rating: 4.9, color: "#ea4335", url: "https://skillshop.exceedlms.com/" },
      { id: "C025", title: "Financial Analysis and Valuation", skill: "Phân tích tài chính", group: "Tài chính", industry: "economics", provider: "Coursera × Wharton School", platform: "Coursera", duration: "5 tuần", price: "Miễn phí (Audit)", rating: 4.9, color: "#059669", url: "https://www.coursera.org/learn/wharton-finance" },
      { id: "C026", title: "Microsoft Excel: Data Analysis with Tables & Pivot", skill: "Excel nâng cao", group: "Công cụ", industry: "economics", provider: "Microsoft Learn Official", platform: "Microsoft Learn", duration: "10 giờ", price: "Miễn phí", rating: 4.8, color: "#107c41", url: "https://learn.microsoft.com/vi-vn/training/modules/excel-analyze-data/" },
      { id: "C027", title: "Khóa Học Kế Toán Doanh Nghiệp & Phần Mềm MISA SME", skill: "Kế toán – MISA", group: "Kế toán", industry: "economics", provider: "Học Viện MISA Academy", platform: "MISA", duration: "4 tuần", price: "800.000đ", rating: 4.8, color: "#005ba4", url: "https://amis.misa.vn/" },
      { id: "C028", title: "Data Visualization with Microsoft Power BI", skill: "Data Visualization", group: "Phân tích", industry: "economics", provider: "Microsoft Learn", platform: "Microsoft Learn", duration: "12 giờ", price: "Miễn phí", rating: 4.8, color: "#f2c811", url: "https://learn.microsoft.com/vi-vn/training/powerplatform/power-bi" },
      { id: "C029", title: "Corporate Financial Risk Management", skill: "Quản trị rủi ro", group: "Tài chính", industry: "economics", provider: "Coursera × EDHEC", platform: "Coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, color: "#dc2626", url: "https://www.coursera.org/learn/financial-risk-management-overview" },

      // NÔNG NGHIỆP CÔNG NGHỆ CAO
      { id: "C030", title: "Precision Agriculture & Smart Farm Technologies", skill: "Công nghệ nông nghiệp", group: "Công nghệ", industry: "agriculture", provider: "Coursera × Penn State", platform: "Coursera", duration: "6 tuần", price: "Miễn phí", rating: 4.8, color: "#15803d", url: "https://www.coursera.org/learn/precision-agriculture" },
      { id: "C031", title: "IoT & Sensor Solutions for Modern Agriculture", skill: "Drone & IoT", group: "Công nghệ", industry: "agriculture", provider: "Microsoft Learn IoT Hub", platform: "Microsoft Learn", duration: "8 giờ", price: "Miễn phí", rating: 4.8, color: "#0284c7", url: "https://learn.microsoft.com/vi-vn/training/paths/introduction-iot-edge/" },
      { id: "C032", title: "QGIS & GIS Mapping for Agricultural Land Management", skill: "GIS & Bản đồ nông nghiệp", group: "Bản đồ", industry: "agriculture", provider: "QGIS Official Training Project", platform: "QGIS", duration: "5 tuần", price: "Miễn phí", rating: 4.8, color: "#4d7c0f", url: "https://www.qgis.org/en/site/forusers/trainingmaterial/index.html" },
      { id: "C033", title: "HACCP & ISO 22000 Food Safety Quality Management", skill: "Chế biến thực phẩm", group: "Chất lượng", industry: "agriculture", provider: "HACCP Academy Vietnam", platform: "HACCP", duration: "3 tuần", price: "1.600.000đ", rating: 4.9, color: "#b91c1c", url: "https://www.haccp.com/" },

      // KỸ NĂNG MỀM CHUNG
      { id: "C034", title: "Kỹ Năng Giao Tiếp & Thuyết Trình Chuyên Nghiệp", skill: "Giao tiếp (Communication)", group: "Kỹ năng mềm", industry: "softskills", provider: "Viện Quản Trị PACE", platform: "PACE", duration: "3 tuần", price: "1.500.000đ", rating: 4.9, color: "#dc2626", url: "https://www.pace.edu.vn/chuong-trinh-dao-tao/ky-nang-giao-tiep-hieu-qua" },
      { id: "C035", title: "Creative & Critical Thinking in Business", skill: "Tư duy phản biện", group: "Kỹ năng mềm", industry: "softskills", provider: "edX × University of Queensland", platform: "edX", duration: "4 tuần", price: "Miễn phí", rating: 4.8, color: "#7c3aed", url: "https://www.edx.org/learn/critical-thinking" },
      { id: "C036", title: "Work Smarter, Not Harder: Time Management", skill: "Quản lý thời gian", group: "Kỹ năng mềm", industry: "softskills", provider: "Coursera × UC Irvine", platform: "Coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, color: "#0284c7", url: "https://www.coursera.org/learn/work-smarter-not-harder" }
    ];

    
    // ══════════════════════════════════════════════════════════════════
    // 3 KHÓA HỌC TRỌNG TÂM CHI TIẾT (FREE 0Đ - THỰC CHIẾN - CHUYÊN SÂU PRO)
    // ══════════════════════════════════════════════════════════════════
    const MVP_COURSES_DETAILED = {
      "genai_free": {
        id: "genai_free",
        numericId: 1,
        tier: "free",
        tierBadge: "🎁 100% MIỄN PHÍ (0đ)",
        title: "Generative AI & Prompt Engineering Masterclass: Tự Động Hóa Công Việc Văn Phòng 10x Năng Suất",
        provider: "Skill Lens Lab × Google Developer Group Mekong",
        duration: "4 tuần (12 giờ học + 20 bài Lab)",
        price: "0 VNĐ (Miễn phí trọn đời)",
        skill: "Generative AI & Prompt",
        category: "free",
        gap_bridge: "Khảo sát từ 3,000+ tin tuyển dụng 2026 cho thấy 82% người lao động văn phòng chỉ biết gõ câu lệnh sơ sài, nhận về kết quả chung chung và lãng phí 40% thời gian xử lý thủ công. Khóa học này chuẩn hóa tư duy Người + Máy, giúp học viên làm chủ kỹ thuật Prompt quốc tế, tự động hóa toàn bộ việc soạn thảo, tóm tắt và phân tích bảng tính.",
        outcomes: [
          "Hiểu bản chất vận hành của LLMs (Next Token Prediction, Attention, Context Window) để phòng chống ảo giác",
          "Làm chủ 5 kỹ thuật Prompt cốt lõi: Role Prompting, Few-Shot, Chain-of-Thought, ReAct và Output Formatting",
          "Tự động tóm tắt văn bản pháp lý, hợp đồng và cẩm nang quy trình 100 trang trong 30 giây",
          "Phân tích dữ liệu bảng tính Excel 10.000 dòng, tự động vẽ biểu đồ trực quan không cần biết code",
          "Tự động tạo bộ slide thuyết trình 15 trang chuyên nghiệp với Gamma / Claude Artifacts trong 5 phút",
          "Thiết lập Thư viện 150+ Prompts mẫu cá nhân hóa cho từng phòng ban (Hành chính, Marketing, Kế toán)"
        ],
        skills: ["Prompt Engineering", "Generative AI", "Chain-of-Thought", "Phân tích dữ liệu không code", "Tự động hóa văn phòng", "Claude Artifacts"],
        tools: ["ChatGPT Plus", "Claude 3.5 Sonnet", "Google Gemini 1.5 Pro", "Gamma App", "Microsoft Excel AI"],
        syllabus: [
          {
            module: "Module 1",
            week: "Tuần 1",
            duration: "3 giờ",
            title: "Bản Chất Mô Hình Ngôn Ngữ Lớn (LLMs) & Tư Duy Người + Máy",
            lectures: [
              "Nguyên lý sinh từ (Next Token Prediction), Attention Mechanism và Context Window",
              "Khắc phục nhược điểm cốt tử của AI: Hiện tượng ảo giác (Hallucination) và thiên kiến dữ liệu",
              "Chiến lược kết hợp Người + Máy (Human-in-the-Loop): Khi nào dùng AI và khi nào con người phải kiểm chứng"
            ],
            lab: "Lab 1: Khởi tạo Workspace đa mô hình (ChatGPT, Claude, Gemini). Đối chuẩn tốc độ và chất lượng cùng 5 bài toán văn phòng.",
            deliverable: "Bản báo cáo ma trận đánh giá năng lực của 3 LLMs trên tác vụ thực tế."
          },
          {
            module: "Module 2",
            week: "Tuần 2",
            duration: "3 giờ",
            title: "Kỹ Thuật Prompt Engineering Cấp Cao Cho Người Không Chuyên Lập Trình",
            lectures: [
              "Cấu trúc Prompt chuẩn 5 thành phần: Role, Task, Context, Constraints, Format Output",
              "Kỹ thuật Few-Shot Prompting: Dạy AI học theo ví dụ mẫu chuẩn xác",
              "Kỹ thuật Chain-of-Thought (CoT): Ép AI tư duy suy luận từng bước logic trước khi đưa ra kết luận"
            ],
            lab: "Lab 2: Thiết kế System Prompt 'Trợ lý Pháp lý & Hợp đồng' tự động quét 15 điều khoản rủi ro trong hợp đồng mua bán.",
            deliverable: "Bộ 50 Prompts chuẩn hóa có cấu trúc sẵn sàng tích hợp vào quy trình làm việc."
          },
          {
            module: "Module 3",
            week: "Tuần 3",
            duration: "3 giờ",
            title: "Phân Tích Dữ Liệu Bảng Tính & Tự Động Hóa Xử Lý Báo Cáo Không Cần Code",
            lectures: [
              "Khai thác Code Interpreter / Advanced Data Analysis để xử lý file Excel/CSV dung lượng lớn",
              "Tự động làm sạch dữ liệu: Điền dữ liệu thiếu, chuẩn hóa định dạng ngày tháng, phát hiện số liệu bất thường",
              "Tạo biểu đồ trực quan hóa dữ liệu và diễn giải xu hướng tự động theo ngôn ngữ tự nhiên"
            ],
            lab: "Lab 3: Tải file dữ liệu bán hàng 10.000 đơn hàng, yêu cầu AI tìm top 3 sản phẩm có biên lợi nhuận cao nhất và đề xuất chiến lược giá.",
            deliverable: "Dashboard phân tích kinh doanh tự động xuất ra file Excel và biểu đồ PNG."
          },
          {
            module: "Module 4",
            week: "Tuần 4",
            duration: "3 giờ",
            title: "Tự Động Hóa Đa Phương Tiện & Đồ Án Cuối Khóa Cấp Chứng Nhận",
            lectures: [
              "Tạo Slide thuyết trình kinh doanh chuyên nghiệp tự động trong 5 phút với Gamma & Claude Artifacts",
              "Thiết kế hình ảnh truyền thông và minh họa ý tưởng bằng Midjourney & DALL-E 3",
              "Quy chuẩn đạo đức sử dụng AI, bản quyền tác giả và bảo mật dữ liệu doanh nghiệp"
            ],
            lab: "Lab 4 (Capstone Project): Xây dựng bộ hồ sơ đề xuất dự án kinh doanh hoàn chỉnh (10 trang kế hoạch + 15 slide thuyết trình) hoàn toàn bằng AI.",
            deliverable: "Hồ sơ dự án Capstone đạt chuẩn + Chứng nhận Tốt nghiệp Số (Digital Certificate)."
          }
        ]
      },

      "rag_practice": {
        id: "rag_practice",
        numericId: 3,
        tier: "practice",
        tierBadge: "⚡ THỰC CHIẾN DOANH NGHIỆP (550.000đ)",
        title: "Masterclass Thực Chiến: Xây Dựng Hệ Thống RAG & AI Assistant Doanh Nghiệp Tích Hợp Dữ Liệu Riêng",
        provider: "Skill Lens Lab × Viện Công Nghệ Thông Tin ĐBSCL",
        duration: "6 tuần (24 giờ học thực chiến + 6 dự án Code)",
        price: "550.000 VNĐ (Giá gốc 1.200.000đ - Trợ giá sinh viên ĐBSCL)",
        skill: "RAG & Vector Database",
        category: "practice",
        gap_bridge: "Thị trường tuyển dụng 2026 đang bùng nổ nhu cầu kỹ sư AI Application / RAG Specialist (tăng 145%), nhưng 78% lập trình viên chỉ biết gọi API đơn giản, không biết kết nối AI với cơ sở dữ liệu nội bộ của công ty và xử lý hiện tượng ảo giác. Khóa học giải quyết trực tiếp bài toán tra cứu dữ liệu riêng tư doanh nghiệp với Vector Database và LangChain.",
        outcomes: [
          "Làm chủ kiến trúc RAG hiện đại (Modular RAG, Graph RAG, Hybrid Search) giải quyết bài toán dữ liệu riêng tư",
          "Xây dựng Document Parsing & Semantic Chunking Pipeline xử lý PDF scan, Excel, DOCX phức tạp",
          "Cấu hình và vận hành Vector Database (ChromaDB, FAISS) với hàng triệu Vector Embeddings",
          "Tích hợp Hybrid Search (BM25 + Dense Vectors) và Re-ranking đạt độ chính xác truy xuất 96.5%",
          "Thiết lập cơ chế Citation tự động trích dẫn số trang và điều khoản gốc, triệt tiêu ảo giác",
          "Đóng gói REST API bằng FastAPI và triển khai giao diện Web Chatbot tương tác bằng Streamlit"
        ],
        skills: ["RAG Architecture", "Vector Embeddings", "ChromaDB", "LangChain", "FastAPI", "Hybrid Search", "Streamlit", "Anti-Hallucination"],
        tools: ["Python 3.11", "LangChain", "ChromaDB", "LlamaIndex", "FastAPI", "Streamlit", "Docker", "OpenAI / Gemini Embeddings"],
        exclusive_benefits: [
          {
            badge: "🎁 TẶNG MIỄN PHÍ (TRỊ GIÁ 2.500.000đ)",
            title: "Starter Kit RAG Production-Ready (Full GitHub Source)",
            desc: "Bộ mã nguồn hoàn chỉnh gồm FastAPI + LangChain + ChromaDB + Docker Compose có sẵn giao diện Chat doanh nghiệp tinh chỉnh sẵn sàng deploy."
          },
          {
            badge: "📊 DỮ LIỆU ĐBSCL THỰC TẾ",
            title: "Live Dataset 50.000 Bản Ghi Chuỗi Cung Ứng & Báo Cáo",
            desc: "Dữ liệu xuất nhập khẩu nông thủy sản ĐBSCL & 1.000 trang quy chế pháp lý nội bộ để thực hành Semantic Chunking & Hybrid Search."
          },
          {
            badge: "⚡ MIỄN PHÍ MÔI TRƯỜNG CLOUD",
            title: "Thực Hành Google Colab GPU T4 Không Cần Cài Đặt",
            desc: "Cung cấp sẵn Notebook Google Colab cấp GPU miễn phí, click 1 chạm là chạy mô hình embedding và test vector search ngay trên trình duyệt."
          },
          {
            badge: "👨‍💻 CỐ VẤN KỸ THUẬT 1-1",
            title: "1-on-1 Code Review Với Senior AI Architect",
            desc: "Được chuyên gia sửa từng dòng code, tối ưu hóa câu lệnh truy vấn và giảm 60% chi phí gọi token API cho doanh nghiệp."
          }
        ],
        mentors: [
          {
            name: "ThS. Hoàng Anh Tuấn",
            role: "Chuyên Gia Dẫn Dắt Dự Án Thực Chiến",
            title: "Lead AI Application Engineer • RAG & Semantic Search Specialist",
            avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=200&q=80",
            initials: "AT",
            org: "Viện Công Nghệ Thông Tin ĐBSCL × FPT",
            exp: "7+ năm kinh nghiệm AI thực chiến",
            highlights: [
              "Xây dựng thành công hệ thống trợ lý tra cứu quy chế pháp lý nội bộ cho 12 sở ban ngành",
              "Tác giả bộ Starter Kit RAG Doanh Nghiệp (FastAPI + ChromaDB) được tặng trong khóa học",
              "Cam kết Review 1-1 đồ án thực tế và sửa lỗi kết nối dữ liệu riêng cho học viên"
            ],
            verified: true
          }
        ],
        syllabus: [
          {
            module: "Module 1",
            week: "Tuần 1",
            duration: "4 giờ",
            title: "Kiến Trúc RAG Toàn Diện & Thiết Lập Môi Trường Kỹ Thuật",
            lectures: [
              "Giải phẫu kiến trúc RAG: Tại sao LLM cần dữ liệu ngoài? So sánh RAG vs Fine-tuning vs Prompting",
              "Các thành phần cốt lõi: Document Loaders, Text Splitters, Vector Store, Retrievers, Generators",
              "Thiết lập môi trường chuẩn production: Python 3.11, Poetry, Docker, API Gateway"
            ],
            lab: "Lab 1: Cài đặt pipeline kết nối đa mô hình API (OpenAI, Gemini, Ollama Local) và đo lường độ trễ (Latency Test).",
            deliverable: "Khung dự án (Boilerplate Project) chuẩn PEP-8 có cấu hình Docker sẵn sàng."
          },
          {
            module: "Module 2",
            week: "Tuần 2",
            duration: "4 giờ",
            title: "Document Ingestion & Kỹ Thuật Semantic Chunking Chiến Lược",
            lectures: [
              "Thách thức xử lý dữ liệu phi cấu trúc: Bảng biểu PDF, văn bản pháp lý, tài liệu scan OCR",
              "Các chiến lược phân đoạn: Fixed-size Chunking, Recursive Chunking, Semantic-similarity Chunking",
              "Gắn siêu dữ liệu (Metadata Engineering): Đánh dấu số trang, chương mục, ngày ban hành"
            ],
            lab: "Lab 2: Bóc tách 500 trang cẩm nang quy trình du lịch & lịch trình tàu Mekong Cần Thơ, chuẩn hóa thành 1.200 chunks có metadata.",
            deliverable: "Ingestion pipeline tự động đọc và làm sạch dữ liệu văn bản phức tạp."
          },
          {
            module: "Module 3",
            week: "Tuần 3",
            duration: "4 giờ",
            title: "Vector Embeddings & Vận Hành Vector Database (ChromaDB)",
            lectures: [
              "Toán học đằng sau Embeddings: Không gian Vector đa chiều và độ tương đồng Cosine (Cosine Similarity)",
              "Lựa chọn Embedding Model: text-embedding-3-small, BAAI/bge-m3, nomic-embed-text",
              "Cấu trúc chỉ mục Vector (HNSW Indexing) trong ChromaDB và tối ưu hóa bộ nhớ RAM"
            ],
            lab: "Lab 3: Nạp 1.200 chunks vào ChromaDB, thực hiện truy vấn ngữ nghĩa Top-k và đo lường thời gian phản hồi dưới 30ms.",
            deliverable: "Cơ sở dữ liệu Vector Database lưu trữ bền vững trên đĩa cứng (Persistent Storage)."
          },
          {
            module: "Module 4",
            week: "Tuần 4",
            duration: "4 giờ",
            title: "Tối Ưu Độ Chính Xác: Hybrid Search & Re-ranking với Cross-Encoder",
            lectures: [
              "Tại sao Vector Search thất bại với từ khóa chính xác (Mã số vé, tên riêng, số điện thoại)?",
              "Cơ chế Hybrid Search kết hợp BM25 (Keyword Matching) và Dense Vector Search bằng Reciprocal Rank Fusion (RRF)",
              "Re-ranking: Sử dụng Cross-Encoder (Cohere / BGE-Reranker) sắp xếp lại kết quả chính xác nhất"
            ],
            lab: "Lab 4: Tích hợp Cohere Re-ranker vào hệ thống, tăng độ chính xác tìm kiếm thông tin quy định từ 76% lên 96.8%.",
            deliverable: "Retrieval Module nâng cao có cơ chế tự động đánh giá Precision@K và Recall@K."
          },
          {
            module: "Module 5",
            week: "Tuần 5",
            duration: "4 giờ",
            title: "Prompt Orchestration, Citation Trích Dẫn & Chống Ảo Giác Triệt Để",
            lectures: [
              "Kỹ thuật Grounded Generation: Ép LLM chỉ trả lời dựa vào bằng chứng (Context) được cung cấp",
              "Cấu trúc trích dẫn minh bạch (Source Citations): Trả về kèm số trang, đường dẫn tài liệu để người dùng kiểm chứng",
              "Đánh giá chất lượng RAG bằng framework Ragas: Đo lường Faithfulness và Answer Relevance"
            ],
            lab: "Lab 5: Xây dựng bộ guardrails tự động chặn câu hỏi vi phạm bảo mật và ép AI trả lời 'Tôi không tìm thấy thông tin trong tài liệu' khi không có bằng chứng.",
            deliverable: "Hệ thống RAG an toàn, chống ảo giác 100% đạt chuẩn kiểm thử tự động."
          },
          {
            module: "Module 6",
            week: "Tuần 6",
            duration: "4 giờ",
            title: "Đóng Gói REST API (FastAPI) & Triển Khai Web Chatbot (Streamlit)",
            lectures: [
              "Kiến trúc Production Microservices: Tách biệt Backend API, Vector Database và Frontend UI",
              "Kỹ thuật Server-Sent Events (SSE) để tạo hiệu ứng gõ chữ Streaming mượt mà",
              "Triển khai sản phẩm hoàn chỉnh lên Cloud với Docker Compose"
            ],
            lab: "Lab 6: Đóng gói toàn bộ hệ thống RAG thành API FastAPI endpoint `/api/v1/chat`, kết nối giao diện Streamlit Chatbot trực quan.",
            deliverable: "Sản phẩm Web Chatbot AI Assistant Doanh Nghiệp hoàn chỉnh, sẵn sàng demo phỏng vấn xin việc."
          }
        ]
      },

      "leader_pro": {
        id: "leader_pro",
        numericId: 6,
        tier: "pro",
        tierBadge: "💎 CHUYÊN SÂU LÃNH ĐẠO PRO (3.200.000đ)",
        title: "AI Transformation Leader: Ứng Dụng AI Tối Ưu Hóa & Tái Cấu Trúc Vận Hành Doanh Nghiệp",
        provider: "Skill Lens Lab × Viện Quản Trị Doanh Nghiệp & Mekong Capital",
        duration: "8 tuần (32 giờ học + Cố vấn 1-1 C-Level + Hội đồng bảo vệ)",
        price: "3.200.000 VNĐ (Chương trình Độc quyền cho C-Level, Trả góp 0%)",
        skill: "AI Transformation & Leadership",
        category: "pro",
        gap_bridge: "Doanh nghiệp tại ĐBSCL và toàn quốc đang đối mặt bế tắc khi triển khai AI: 85% dự án AI thất bại vì thiếu chiến lược đo lường ROI cụ thể, lãng phí chi phí phần mềm và lo ngại rò rỉ dữ liệu khách hàng. Khóa đào tạo dành riêng cho Lãnh đạo, Giám đốc và Trưởng bộ phận làm chủ tư duy chiến lược AI, xây dựng lộ trình chuyển đổi và tối ưu hóa 35% chi phí vận hành.",
        outcomes: [
          "Làm chủ Khung chiến lược AI Transformation Framework dành cho doanh nghiệp SME và tập đoàn",
          "Mô hình hóa và tính toán chính xác chỉ số ROI, TCO (Total Cost of Ownership) cho các dự án AI",
          "Thiết lập Bộ quy chế Bảo mật Dữ liệu Nội bộ & Đạo đức AI tuân thủ Luật An ninh mạng & AI Act",
          "Tái cấu trúc sơ đồ nhân sự phòng ban: Định hình lại vai trò Người + AI để tăng 3x năng suất",
          "Chiến lược đàm phán và lựa chọn giải pháp công nghệ: Khi nào mua SaaS, khi nào tự build AI In-house",
          "Xây dựng và bảo vệ thành công Đề án Chuyển đổi số ứng dụng AI trước Hội đồng Quản trị"
        ],
        skills: ["Chiến lược AI", "Đo lường ROI AI", "Quản trị chuyển đổi số", "Bảo mật dữ liệu mật", "Tái cấu trúc vận hành", "Đạo đức AI"],
        tools: ["AI ROI Calculator", "Enterprise AI Governance Toolkit", "Notion AI OS", "Claude Enterprise", "Microsoft Copilot Studio"],
        exclusive_benefits: [
          {
            badge: "BỘ FRAMEWORK ĐỘC QUYỀN",
            title: "Enterprise AI ROI Calculator & Governance Policy Kit",
            desc: "Trọn bộ Excel tính ROI/TCO 3 năm và Quy chế Bảo mật AI nội bộ chuẩn Nghị định 13/2023 (trị giá 5.000.000đ)."
          },
          {
            badge: "CỐ VẤN 1-1 C-LEVEL",
            title: "2 Phiên Audit Quy Trình & Lộ Trình AI Cho Công Ty Bạn",
            desc: "Chuyên gia Ex-McKinsey trực tiếp phân tích lỗ hổng vận hành và thiết kế Action Plan 100 ngày tối ưu 35% chi phí."
          },
          {
            badge: "HOÀN TIỀN 100%",
            title: "Cam Kết Giá Trị Trong 14 Ngày Đầu Tiên",
            desc: "Hoàn trả 100% học phí qua ZaloPay nếu không hài lòng với chất lượng cố vấn chiến lược."
          }
        ],
        mentors: [
          {
            name: "ThS. Nguyễn Đăng Khoa",
            role: "Giảng viên Chính & Cố Vấn Chiến Lược Doanh Nghiệp",
            title: "Senior Enterprise AI Advisor • Stanford Tech Alumni • Ex-McKinsey Advisory",
            avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
            initials: "ĐK",
            org: "Hội Đồng Cố Vấn Chuyển Đổi Số ĐBSCL & Mekong Capital",
            exp: "14+ năm tư vấn cấp C-Level",
            highlights: [
              "Trực tiếp tư vấn chiến lược AI và tính toán ROI thành công cho hơn 45 tập đoàn sản xuất, logistics",
              "Tiết kiệm bình quân 35% chi phí vận hành cho các doanh nghiệp ứng dụng AI Automation",
              "Cố vấn riêng 1-on-1 cho ban lãnh đạo C-level về bảo mật dữ liệu doanh nghiệp và quản trị rủi ro"
            ],
            verified: true
          },
          {
            name: "Bà Phạm Quỳnh Anh",
            role: "Chuyên Gia Đồng Hành Về Pháp Lý & Quản Trị Nhân Sự",
            title: "Trưởng Ban Pháp Chế & Đạo Đức AI • Giám Đốc Vận Hành (COO)",
            avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&q=80",
            initials: "QA",
            org: "Viện Quản Trị Doanh Nghiệp ĐBSCL",
            exp: "10+ năm kinh nghiệm",
            highlights: [
              "Xây dựng khung chính sách tuân thủ AI Act & bảo vệ bí mật kinh doanh cho doanh nghiệp",
              "Đồng hành hỗ trợ tái cấu trúc sơ đồ nhân sự phòng ban ứng dụng AI trong 60 ngày",
              "Tổ chức các phiên chất vấn chiến lược bảo vệ dự án trước Hội đồng Quản trị"
            ],
            verified: true
          }
        ],
        syllabus: [
          {
            module: "Module 1",
            week: "Tuần 1 – 2",
            duration: "8 giờ",
            title: "Bức Tranh Toàn Cảnh AI 2026 & Khung Đánh Giá Mức Độ Sẵn Sàng (AI Readiness)",
            lectures: [
              "Bản đồ công nghệ AI doanh nghiệp 2026: Phân biệt Predictive AI, GenAI, RAG và Autonomous Agents",
              "Đánh giá hiện trạng dữ liệu và văn hóa doanh nghiệp: Ma trận 5 cấp độ trưởng thành số",
              "Bài học từ 20 case study chuyển đổi AI thành công và thất bại tại Việt Nam"
            ],
            lab: "Lab Lãnh Đạo 1: Sử dụng bộ công cụ AI Readiness Audit quét lỗ hổng chuyển đổi số của doanh nghiệp mình.",
            deliverable: "Bản báo cáo Audit Đánh giá Mức độ Sẵn sàng AI của doanh nghiệp (Audit Scorecard)"
          },
          {
            module: "Module 2",
            week: "Tuần 3 – 4",
            duration: "8 giờ",
            title: "Mô Hình Tài Chính AI: Đo Lường ROI, TCO & Giảm Thiểu Chi Phí Ẩn",
            lectures: [
              "Phương pháp định lượng giá trị kinh tế từ AI: Giảm thời gian, giảm sai sót và gia tăng doanh thu",
              "Xây dựng bảng tính ROI chi tiết: Chi phí Token, License, hạ tầng Cloud và chi phí đào tạo lại nhân sự",
              "Nghệ thuật đàm phán hợp đồng với các Vendor công nghệ AI: Tránh bị khóa chặt vào một nhà cung cấp (Vendor Lock-in)"
            ],
            lab: "Lab Lãnh Đạo 2: Lập bảng tính tài chính ROI & Cashflow 3 năm cho dự án AI Automation của phòng ban.",
            deliverable: "Bảng tính Excel AI ROI Calculator & Bản thuyết trình phân tích tài chính"
          },
          {
            module: "Module 3",
            week: "Tuần 5 – 6",
            duration: "8 giờ",
            title: "Quản Trị Rủi Ro, Bảo Mật Dữ Liệu & Khung Chính Sách Đạo Đức AI",
            lectures: [
              "Nguy cơ rò rỉ dữ liệu mật khi nhân viên dùng Public AI: Giải pháp Enterprise Data Sandbox",
              "Khung pháp lý AI Act & Quy định bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP)",
              "Quy trình xử lý sự cố khi AI đưa ra quyết định sai sót gây thiệt hại tài chính"
            ],
            lab: "Lab Lãnh Đạo 3: Soạn thảo Quy chế Quản lý & Sử dụng AI nội bộ cho toàn thể cán bộ nhân viên.",
            deliverable: "Bộ Quy chế Sử dụng AI Doanh Nghiệp (Internal Enterprise AI Policy)"
          },
          {
            module: "Module 4",
            week: "Tuần 7 – 8",
            duration: "8 giờ",
            title: "Chiến Lược Tái Cấu Trúc Nhân Sự & Bảo Vệ Đề Án Trước Hội Đồng Quản Trị",
            lectures: [
              "Chiến lược Up-skill & Re-skill nhân sự: Biến nhân viên văn phòng thành AI Power Users",
              "Kỹ thuật thuyết phục và đồng thuận (Stakeholder Alignment) giữa Ban Giám đốc và các Trưởng bộ phận",
              "Diễn tập bảo vệ đề án đầu tư công nghệ AI trước các nhà đầu tư / Hội đồng Quản trị"
            ],
            lab: "Lab Lãnh Đạo 4: Trình bày và chất vấn bảo vệ Đề án Chiến lược Chuyển đổi AI 2026 (Live Capstone Defense).",
            deliverable: "Bộ Hồ Sơ Đề Án Chuyển Đổi AI Hoàn Chỉnh (Executive Presentation Deck + Action Plan 100 ngày)"
          }
        ]
      },
      "mlops_pro": {
        id: "mlops_pro",
        numericId: 5,
        tier: "pro",
        tierBadge: "💎 CHUYÊN SÂU PRO (4.900.000đ)",
        title: "Fullstack AI & Enterprise Data Science Engineer PRO: Từ Mô Hình Hóa Đến Triển Khai Production",
        provider: "Skill Lens Lab × Mekong AI Hub & Chuyên Gia Công Nghệ Quốc Tế",
        duration: "16 tuần (72 giờ học + 1-1 Mentor hàng tuần + Capstone Project)",
        price: "4.900.000 VNĐ (Cam kết việc làm 15–25 triệu/tháng, Trả góp 0%)",
        skill: "AI Engineering & MLOps",
        category: "pro",
        gap_bridge: "Doanh nghiệp công nghệ sẵn sàng trả mức lương 20–35 triệu/tháng cho kỹ sư có khả năng đưa mô hình AI lên Production quy mô lớn. Tuy nhiên, 90% ứng viên chỉ dừng lại ở mức chạy Jupyter Notebook hoặc demo nhỏ lẻ, thiếu kỹ năng MLOps, Fine-tuning LoRA, vLLM High-throughput Serving, Kubernetes, và Multi-Agent Systems. Khóa PRO đào tạo toàn diện để ứng viên đảm nhận vai trò Senior AI/Data Engineer.",
        outcomes: [
          "Nắm vững kiến trúc Deep Learning & Transformers nâng cao, tự xây dựng Transformer từ đầu bằng PyTorch",
          "Làm chủ quy trình Fine-tuning mô hình mã nguồn mở (Llama-3-8B, Mistral-7B) bằng kỹ thuật PEFT/QLoRA 4-bit",
          "Thiết kế và triển khai Multi-Agent Systems (CrewAI, AutoGen) tự động hóa quy trình phân tích kinh doanh",
          "Tối ưu hóa High-Throughput Serving với vLLM & PagedAttention phục vụ 10.000 requests/phút, giảm 65% VRAM",
          "Triển khai cụm Kubernetes (K8s) với GPU Node Pool, Autoscaling (HPA) và CI/CD tự động",
          "Giám sát toàn diện chất lượng mô hình (Model Observability) với LangSmith, LangFuse và MLflow"
        ],
        skills: ["AI Engineering", "PyTorch", "Hugging Face", "LoRA / QLoRA", "vLLM", "Multi-Agent Systems", "Docker & Kubernetes", "MLOps", "LangSmith"],
        tools: ["PyTorch 2.x", "Hugging Face Transformers", "vLLM", "CrewAI", "Docker", "Kubernetes (K8s)", "LangSmith", "MLflow", "AWS / GCP GPU Cloud"],
        exclusive_benefits: [
          {
            badge: "TẶNG $120 CLOUD GPU CREDIT",
            title: "Thực Hành Fine-tune Trên GPU NVIDIA A10G / H100 Thật",
            desc: "Học viên được cấp sẵn tài khoản GPU Cloud để tự tay train QLoRA 4-bit và benchmark vLLM mà không cần mua máy trạm đắt tiền."
          },
          {
            badge: "1-ON-1 MENTOR & MOCK INTERVIEW",
            title: "12 Tuần Code Review Trực Tiếp & Phỏng Vấn Thử Tech Lead",
            desc: "Sửa từng dòng code Kubernetes/vLLM mỗi tuần, hoàn thiện GitHub Portfolio chuẩn quốc tế để ứng tuyển mức lương 22-38 triệu."
          },
          {
            badge: "BẢO ĐẢM ĐẦU RA",
            title: "Kết Nối Trực Tiếp 95+ Doanh Nghiệp Đối Tác",
            desc: "Hỗ trợ giới thiệu CV ưu tiên tới mạng lưới đối tác tuyển dụng AI/Data tại TP.HCM, Hà Nội và Cần Thơ."
          }
        ],
        mentors: [
          {
            name: "TS. Lê Hoàng Nam",
            role: "Giảng viên Chính & Trưởng Ban Cố Vấn",
            title: "Head of AI & MLOps • Ex-Senior ML Engineer @ Google Cloud",
            avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
            initials: "LN",
            org: "Mekong AI Hub × VinAI Research",
            exp: "11+ năm kinh nghiệm quốc tế",
            highlights: [
              "Trực tiếp thiết kế hạ tầng Serving phục vụ >50 triệu truy vấn AI/ngày trên cụm Kubernetes GPU",
              "Tác giả 6 bài báo khoa học quốc tế về Distributed LLM Training & Model Quantization (ICLR, NeurIPS)",
              "Đã cố vấn và đồng hành đưa hơn 250 kỹ sư thăng tiến lên vị trí Senior/Lead AI Engineer"
            ],
            verified: true
          },
          {
            name: "ThS. Trần Minh Đức",
            role: "Cố Vấn Kỹ Thuật 1-on-1 (Technical Mentor)",
            title: "Senior MLOps Architect • AWS Certified Machine Learning Specialty",
            avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
            initials: "MĐ",
            org: "FPT Software AI Center",
            exp: "8 năm kinh nghiệm thực chiến",
            highlights: [
              "Chuyên gia tối ưu hóa suy luận (Inference Optimization) với TensorRT-LLM và vLLM",
              "Trực tiếp Review 1-1 từng dòng code trong đồ án Capstone hàng tuần cho học viên",
              "Hỗ trợ luyện phỏng vấn kỹ thuật (Mock Interview) theo tình huống tuyển dụng của doanh nghiệp công nghệ"
            ],
            verified: true
          }
        ],
        syllabus: [
          {
            module: "Giai Đoạn 1",
            week: "Tuần 1 – 4",
            duration: "18 giờ",
            title: "Nền Tảng Data Engineering Nâng Cao & Kiến Trúc Deep Learning (PyTorch)",
            lectures: [
              "Data Pipeline quy mô lớn: Xử lý dữ liệu hàng triệu dòng với Polars, DuckDB và Feature Store (Feast)",
              "Bên trong kiến trúc Transformers: Multi-Head Attention, RoPE (Rotary Position Embedding), KV Cache",
              "Huấn luyện phân tán trên nhiều GPU (Distributed Data Parallel - DDP) với Mixed Precision (FP16/BF16)"
            ],
            lab: "Dự án Milestone 1: Huấn luyện mô hình Time-Series Transformer dự báo biến động lương và nhu cầu nhân lực ĐBSCL.",
            deliverable: "Data Pipeline và mô hình Deep Learning có code review 1-1 từ Senior Engineer."
          },
          {
            module: "Giai Đoạn 2",
            week: "Tuần 5 – 8",
            duration: "18 giờ",
            title: "Domain-Specific LLM Fine-Tuning Với Kỹ Thuật LoRA & QLoRA 4-bit",
            lectures: [
              "Thu thập, làm sạch và tổng hợp dữ liệu huấn luyện (Instruction Dataset Preparation) theo định dạng ShareGPT",
              "Kỹ thuật Fine-tuning tham số hiệu quả (PEFT): Nguyên lý toán học của Low-Rank Adaptation (LoRA) và QLoRA 4-bit",
              "Quy trình huấn luyện Llama-3-8B trên GPU Cloud với thư viện `trl` (SFTTrainer), tối ưu bộ nhớ"
            ],
            lab: "Dự án Milestone 2: Fine-tune mô hình Llama-3-8B chuyên sâu phân tích văn bản pháp lý lao động và chính sách bảo hiểm Việt Nam.",
            deliverable: "Model Adapter LoRA đạt điểm số benchmark cao hơn 32% so với mô hình gốc trên tập dữ liệu chuyên ngành."
          },
          {
            module: "Giai Đoạn 3",
            week: "Tuần 9 – 12",
            duration: "18 giờ",
            title: "Multi-Agent Systems & Tự Động Hóa Quy Trình Tự Hành (Autonomous AI)",
            lectures: [
              "Kiến trúc Tác tử AI (Agentic AI): Memory Systems, Tool Use, Planning và Self-Reflection",
              "Xây dựng mạng lưới Multi-Agent với CrewAI / AutoGen: Phân vai Researcher, Data Analyst, Verifier và Report Writer",
              "Tích hợp công cụ bên ngoài: SQL Execution, Web Search API, Python REPL an toàn"
            ],
            lab: "Dự án Milestone 3: Xây dựng hệ thống Multi-Agent tự động quét CV ứng viên, đối chuẩn yêu cầu tuyển dụng và tự động sinh câu hỏi phỏng vấn kỹ thuật.",
            deliverable: "Hệ thống Autonomous Multi-Agent hoàn chỉnh có giao diện điều khiển."
          },
          {
            module: "Giai Đoạn 4",
            week: "Tuần 13 – 16",
            duration: "18 giờ",
            title: "MLOps, High-Throughput Serving & Triển Khai Production (Capstone Project)",
            lectures: [
              "Inference Serving tối ưu: vLLM với PagedAttention và Continuous Batching, phục vụ hàng nghìn user đồng thời",
              "Containerization & Điều phối Kubernetes: Xây dựng Helm Chart, GPU Node Pool, Autoscaling (HPA)",
              "Giám sát toàn diện (Observability & Tracing) với LangSmith: Giám sát Token Cost, Latency và Model Drift",
              "Bảo vệ Đồ án Capstone cuối khóa & Luyện phỏng vấn Mock Interview 1-1 với Tech Lead"
            ],
            lab: "Dự án Capstone Tốt Nghiệp: Triển khai toàn bộ nền tảng AI SkillGap Enterprise lên hạ tầng Cloud có CI/CD tự động và giám sát độ trễ.",
            deliverable: "Hồ sơ GitHub Portfolio chuẩn kỹ sư quốc tế + Giới thiệu phỏng vấn việc làm 15-25 triệu/tháng."
          }
        ]
      }
    };

    const COURSE_DETAILS_DATA = {
      "C001": {
            "outcomes": [
                  "Cú pháp Python và cấu trúc dữ liệu cơ bản",
                  "Biến, vòng lặp và hàm",
                  "Làm việc với chuỗi và tệp",
                  "Danh sách, từ điển và tuple",
                  "Lấy dữ liệu từ web bằng Python",
                  "Truy vấn cơ sở dữ liệu SQLite",
                  "Xử lý JSON và gọi API",
                  "Trực quan hóa dữ liệu đơn giản"
            ],
            "skills": [
                  "Python",
                  "Lập trình cơ bản",
                  "Xử lý dữ liệu",
                  "Cơ sở dữ liệu",
                  "Tư duy thuật toán"
            ],
            "tools": [
                  "Python 3",
                  "Jupyter Notebook",
                  "SQLite",
                  "VS Code",
                  "Git"
            ]
      },
      "C002": {
            "outcomes": [
                  "Xây dựng mô hình Học có giám sát (Hồi quy & Phân loại)",
                  "Huấn luyện mạng nơ-ron sâu với thư viện TensorFlow",
                  "Áp dụng phương pháp giảm quá khớp & tối ưu Gradient Descent",
                  "Xây dựng hệ thống gợi ý & thuật toán phân cụm k-means",
                  "Cây quyết định, Random Forest & mô hình Ensemble",
                  "Đánh giá hiệu suất và tinh chỉnh siêu tham số",
                  "Kỹ thuật Feature Engineering trên tập dữ liệu thực tế",
                  "Quy trình triển khai mô hình Machine Learning cơ bản"
            ],
            "skills": [
                  "Machine Learning",
                  "Deep Learning",
                  "TensorFlow",
                  "Hồi quy tuyến tính",
                  "Mạng nơ-ron"
            ],
            "tools": [
                  "Python",
                  "TensorFlow",
                  "Scikit-Learn",
                  "NumPy",
                  "Jupyter Notebook"
            ]
      },
      "C003": {
            "outcomes": [
                  "Hiểu quy trình phân tích dữ liệu 6 bước tiêu chuẩn Google",
                  "Thu thập, làm sạch và chuẩn hóa dữ liệu bị thiếu hoặc lỗi",
                  "Truy vấn, lọc và kết hợp bảng dữ liệu phức tạp bằng SQL",
                  "Trực quan hóa dữ liệu trực quan bằng biểu đồ Tableau",
                  "Thống kê mô tả và tính toán tự động với bảng tính",
                  "Viết kịch bản xử lý dữ liệu với ngôn ngữ R",
                  "Xây dựng Dashboard phân tích báo cáo cho doanh nghiệp",
                  "Kỹ năng Data Storytelling trình bày trước các bên liên quan"
            ],
            "skills": [
                  "Phân tích dữ liệu",
                  "SQL",
                  "Làm sạch dữ liệu",
                  "Data Visualization",
                  "Lập trình R"
            ],
            "tools": [
                  "Google Sheets",
                  "SQL",
                  "Tableau",
                  "RStudio",
                  "BigQuery"
            ]
      },
      "C004": {
            "outcomes": [
                  "Xây dựng ứng dụng web Single Page App (SPA) hiện đại với React 18+",
                  "Làm chủ JSX, Components, Props và State management",
                  "Sử dụng thành thạo các React Hooks cốt lõi (useState, useEffect, useMemo)",
                  "Quản lý trạng thái toàn cục phức tạp với Redux Toolkit",
                  "Điều hướng trang mượt mà với React Router DOM v6",
                  "Tối ưu hóa hiệu năng render và React Context API",
                  "Xử lý Forms, xác thực dữ liệu và gọi REST API bất đồng bộ",
                  "Triển khai ứng dụng React hoàn chỉnh lên Vercel / Netlify"
            ],
            "skills": [
                  "ReactJS",
                  "Frontend Development",
                  "Redux Toolkit",
                  "JavaScript ES6+",
                  "Single Page App"
            ],
            "tools": [
                  "React 18",
                  "Vite",
                  "Redux",
                  "VS Code",
                  "TailwindCSS"
            ]
      },
      "C005": {
            "outcomes": [
                  "Hiểu kiến trúc Containerization và vòng đời của container",
                  "Viết Dockerfile đóng gói ứng dụng đa tầng (Multi-stage build)",
                  "Quản lý lưu trữ bền vững với Docker Volumes và cấu hình Networks",
                  "Điều phối nhiều dịch vụ Microservices bằng Docker Compose",
                  "Triển khai cụm Kubernetes Cluster (Pods, Deployments, Services)",
                  "Cấu hình tự động co giãn tài nguyên (Horizontal Pod Autoscaler)",
                  "Quản lý ConfigMaps, Secrets và định tuyến Ingress Controller",
                  "Tích hợp quy trình CI/CD tự động build & push Docker image"
            ],
            "skills": [
                  "Docker",
                  "Kubernetes",
                  "DevOps",
                  "Microservices",
                  "Containerization"
            ],
            "tools": [
                  "Docker Engine",
                  "Docker Compose",
                  "Kubectl",
                  "Minikube",
                  "Helm"
            ]
      },
      "C006": {
            "outcomes": [
                  "Làm chủ cú pháp truy vấn SELECT, WHERE, ORDER BY, GROUP BY",
                  "Kết hợp nhiều bảng dữ liệu với INNER, LEFT, RIGHT, FULL JOIN",
                  "Viết các truy vấn con lồng nhau phức tạp (Subqueries & CTE)",
                  "Sử dụng hàm tính toán tổng hợp (COUNT, SUM, AVG, HAVING)",
                  "Thực thi các hàm xử lý chuỗi và định dạng thời gian",
                  "Phân tích số liệu kinh doanh và báo cáo doanh thu theo tháng",
                  "Tạo bảng, sửa đổi cấu trúc và cập nhật dữ liệu (DML/DDL)",
                  "Tối ưu hóa câu lệnh truy vấn với Index trong cơ sở dữ liệu"
            ],
            "skills": [
                  "SQL",
                  "Cơ sở dữ liệu",
                  "Phân tích dữ liệu",
                  "Data Querying",
                  "Database Design"
            ],
            "tools": [
                  "PostgreSQL",
                  "MySQL",
                  "DBeaver",
                  "SQLite"
            ]
      },
      "C007": {
            "outcomes": [
                  "Quản lý các phiên bản mã nguồn với Git chuyên nghiệp",
                  "Làm việc với Branching, Merging và giải quyết xung đột (Conflicts)",
                  "Làm chủ quy trình Pull Request & Code Review chuẩn trên GitHub",
                  "Sử dụng Git Stash, Rebase, Cherry-pick và Reset an toàn",
                  "Tạo và cộng tác trên các kho lưu trữ từ xa (Remote Repos)",
                  "Thiết lập GitHub Actions cơ bản để kiểm tra mã nguồn tự động",
                  "Quản lý SSH Keys và bảo mật truy cập kho mã nguồn",
                  "Kỹ năng làm việc nhóm Agile/Scrum trên GitHub Projects"
            ],
            "skills": [
                  "Git",
                  "GitHub",
                  "Quản lý mã nguồn",
                  "CI/CD",
                  "Làm việc nhóm"
            ],
            "tools": [
                  "Git CLI",
                  "GitHub",
                  "GitHub Desktop",
                  "GitKraken",
                  "VS Code Git"
            ]
      },
      "C008": {
            "outcomes": [
                  "Hiểu khái niệm cốt lõi về điện toán đám mây Cloud Computing",
                  "Quản lý hạ tầng tính toán ảo hóa với Amazon EC2 & Lambda",
                  "Lưu trữ dữ liệu an toàn trên Amazon S3 và khối lưu trữ EBS",
                  "Thiết lập mạng nội bộ ảo VPC, Subnets và Security Groups",
                  "Quản lý định danh và quyền truy cập bảo mật với AWS IAM",
                  "Tìm hiểu các cơ sở dữ liệu trên mây: Amazon RDS và DynamoDB",
                  "Theo dõi hiệu năng và chi phí với CloudWatch & Cost Explorer",
                  "Ôn luyện kiến thức cốt lõi sẵn sàng cho chứng chỉ AWS CLF-C02"
            ],
            "skills": [
                  "Điện toán đám mây",
                  "AWS Cloud",
                  "Bảo mật đám mây",
                  "Kiến trúc hệ thống",
                  "Quản lý chi phí"
            ],
            "tools": [
                  "AWS Console",
                  "AWS CLI",
                  "Amazon EC2",
                  "Amazon S3",
                  "AWS IAM"
            ]
      },
      "C009": {
            "outcomes": [
                  "Hiểu các mối đe dọa an ninh mạng, lỗ hổng và bề mặt tấn công",
                  "Sử dụng các công cụ giám sát SIEM để phát hiện xâm nhập",
                  "Lập trình kịch bản tự động hóa kiểm tra an ninh bằng Python",
                  "Sử dụng dòng lệnh Linux để quản lý và kiểm tra file hệ thống",
                  "Phân tích lưu lượng mạng và phát hiện tấn công DDoS/Phishing",
                  "Quy trình ứng phó và xử lý sự cố an ninh thông tin (Incident Response)",
                  "Áp dụng khung bảo mật NIST Cybersecurity Framework chuẩn",
                  "Thực hành phòng thủ và bảo vệ tài sản số của tổ chức"
            ],
            "skills": [
                  "An ninh mạng",
                  "Phát hiện mối đe dọa",
                  "Phân tích SIEM",
                  "Bảo mật Linux",
                  "Python bảo mật"
            ],
            "tools": [
                  "Linux CLI",
                  "Python",
                  "Wireshark",
                  "Chronicle SIEM",
                  "Splunk"
            ]
      },
      "C010": {
            "outcomes": [
                  "Hiểu các nguyên tắc đạo đức cốt lõi trong phát triển trí tuệ nhân tạo",
                  "Nhận diện và giảm thiểu thiên vị (Bias) trong dữ liệu và mô hình AI",
                  "Tính minh bạch và giải thích được của AI (Explainable AI - XAI)",
                  "Vấn đề quyền riêng tư dữ liệu và tuân thủ các quy định bảo vệ dữ liệu",
                  "Đánh giá tác động xã hội và việc làm của tự động hóa AI",
                  "Trách nhiệm pháp lý và quản trị rủi ro khi triển khai AI",
                  "Xây dựng chính sách sử dụng AI có trách nhiệm (Responsible AI)",
                  "Nghiên cứu các tình huống thực tế về AI trong doanh nghiệp"
            ],
            "skills": [
                  "Đạo đức AI",
                  "Quản trị rủi ro",
                  "Pháp lý công nghệ",
                  "Responsible AI",
                  "Đánh giá tác động"
            ],
            "tools": [
                  "AI Fairness 360",
                  "NIST AI RMF",
                  "SHAP/LIME",
                  "Frameworks Đạo đức"
            ]
      },
      "C011": {
            "outcomes": [
                  "Giao tiếp tiếng Anh tự tin trong môi trường khách sạn và lữ hành",
                  "Xử lý thủ tục đặt phòng (Check-in / Check-out) chuẩn chuyên nghiệp",
                  "Kỹ năng giải quyết phàn nàn và xử lý tình huống khẩn cấp bằng tiếng Anh",
                  "Thuyết minh điểm đến và giới thiệu văn hóa ẩm thực địa phương",
                  "Soạn thảo email và hợp đồng dịch vụ lữ hành bằng tiếng Anh",
                  "Từ vựng chuyên ngành hàng không, nhà hàng và điều hành tour",
                  "Giao tiếp qua điện thoại và chăm sóc khách quốc tế chuẩn 5 sao",
                  "Thực hành phản xạ đàm thoại qua các tình huống thực hành"
            ],
            "skills": [
                  "Tiếng Anh giao tiếp",
                  "Tiếng Anh chuyên ngành",
                  "Chăm sóc khách hàng",
                  "Thuyết minh du lịch"
            ],
            "tools": [
                  "Oxford Hospitality English",
                  "Listening Lab",
                  "Mẫu đàm thoại chuẩn"
            ]
      },
      "C012": {
            "outcomes": [
                  "Nắm vững luật du lịch Việt Nam và quy chế hướng dẫn viên",
                  "Kỹ thuật thuyết minh điểm tham quan văn hóa, di sản và sinh thái",
                  "Kỹ năng tổ chức hoạt náo, dẫn tour và quản lý đoàn khách đông",
                  "Quy trình đón tiễn khách tại sân bay, bến tàu và nhận phòng khách sạn",
                  "Kỹ năng sơ cấp cứu y tế và xử lý tai nạn/sự cố trên đường tour",
                  "Tâm lý học du khách theo từng thị trường (Âu, Mỹ, Á, nội địa)",
                  "Nghệ thuật xử lý xung đột và chăm sóc khách hàng VIP",
                  "Thực hành dẫn tour thực tế tại các tuyến điểm ĐBSCL & TP.HCM"
            ],
            "skills": [
                  "Hướng dẫn du lịch",
                  "Thuyết minh",
                  "Xử lý tình huống",
                  "Quản lý đoàn",
                  "Sơ cấp cứu"
            ],
            "tools": [
                  "Micro hướng dẫn",
                  "Bản đồ tuyến điểm",
                  "Cẩm nang tour",
                  "Hồ sơ đoàn"
            ]
      },
      "C013": {
            "outcomes": [
                  "Quản lý toàn diện các bộ phận tiền sảnh (Front Office) và buồng phòng",
                  "Chiến lược quản trị doanh thu phòng (RevPAR, ADR, Occupancy Rate)",
                  "Quản lý chất lượng dịch vụ ăn uống F&B trong khách sạn",
                  "Quản trị nhân sự và đào tạo nhân viên ngành hiếu khách",
                  "Xây dựng tiêu chuẩn vận hành SOP (Standard Operating Procedures)",
                  "Chiến lược tiếp thị và giữ chân khách hàng thân thiết",
                  "Quản lý cơ sở vật chất và an toàn vệ sinh trong khách sạn",
                  "Phân tích báo cáo tài chính và kiểm soát chi phí vận hành"
            ],
            "skills": [
                  "Quản lý khách sạn",
                  "Quản trị doanh thu",
                  "Xây dựng quy trình SOP",
                  "Quản lý F&B"
            ],
            "tools": [
                  "Opera PMS",
                  "Smile PMS",
                  "Excel phân tích RevPAR",
                  "Báo cáo P&L"
            ]
      },
      "C014": {
            "outcomes": [
                  "Nguyên tắc vàng trong dịch vụ chăm sóc khách hàng đỉnh cao",
                  "Kỹ năng lắng nghe thấu cảm và nắm bắt nhu cầu ngầm định",
                  "Phương pháp chuyển hóa khách hàng tức giận thành khách hàng trung thành",
                  "Kỹ năng giao tiếp phi ngôn ngữ, ngôn ngữ cơ thể và nụ cười",
                  "Quản lý kỳ vọng khách hàng và tạo khoảnh khắc ấn tượng (Wow moments)",
                  "Sử dụng phần mềm Helpdesk để theo dõi và giải quyết yêu cầu",
                  "Đo lường mức độ hài lòng khách hàng qua chỉ số CSAT & NPS",
                  "Thực hành xử lý 10 tình huống khó khăn điển hình trong nhà hàng/khách sạn"
            ],
            "skills": [
                  "Chăm sóc khách hàng",
                  "Giao tiếp thấu cảm",
                  "Xử lý khiếu nại",
                  "Đo lường CSAT"
            ],
            "tools": [
                  "Zendesk Support",
                  "HubSpot Service",
                  "Mẫu khảo sát CSAT"
            ]
      },
      "C015": {
            "outcomes": [
                  "Làm chủ phát âm chuẩn Pinyin và các thanh điệu tiếng Trung",
                  "Giao tiếp thành thạo các chủ đề đón tiếp, chào hỏi và giới thiệu",
                  "Giao tiếp trong nhà hàng: gọi món, thanh toán và văn hóa ẩm thực",
                  "Chỉ đường, hướng dẫn mua sắm và mặc cả tại các điểm du lịch",
                  "Từ vựng chuyên ngành khách sạn: nhận phòng, đổi phòng, dọn phòng",
                  "Xử lý các tình huống khẩn cấp, hỏi thăm sức khỏe và tìm đồ thất lạc",
                  "Nắm vững hơn 600 từ vựng và cấu trúc ngữ pháp đạt chuẩn HSK 3",
                  "Tự tin dẫn đoàn và giao tiếp với khách du lịch nói tiếng Trung"
            ],
            "skills": [
                  "Tiếng Trung giao tiếp",
                  "Phát âm Pinyin",
                  "Từ vựng du lịch HSK",
                  "Đàm thoại dịch vụ"
            ],
            "tools": [
                  "Từ điển Pleco",
                  "App HelloChinese",
                  "Tài liệu HSK chuẩn",
                  "Flashcards"
            ]
      },
      "C016": {
            "outcomes": [
                  "Nắm bắt tài nguyên và tiềm năng du lịch sinh thái vùng sông nước ĐBSCL",
                  "Khảo sát và xây dựng chương trình tour du lịch miệt vườn, chợ nổi",
                  "Kỹ năng tính giá thành (Costing) và định giá bán tour cạnh tranh",
                  "Thiết lập mối quan hệ hợp tác với nhà vườn, chủ đò và homestay",
                  "Điều hành phương tiện vận chuyển và đảm bảo an toàn sông nước",
                  "Xây dựng các hoạt động trải nghiệm văn hóa bản địa độc đáo",
                  "Quản lý rủi ro thiên tai, thời tiết và thủy triều đặc trưng miền Tây",
                  "Tiếp thị và quảng bá tour sinh thái trên các nền tảng mạng xã hội"
            ],
            "skills": [
                  "Thiết kế tour",
                  "Định giá tour",
                  "Du lịch sinh thái",
                  "Điều hành lữ hành",
                  "Văn hóa ĐBSCL"
            ],
            "tools": [
                  "Excel tính giá tour",
                  "Bản đồ luồng tuyến ĐBSCL",
                  "Phần mềm Tour Operator"
            ]
      },
      "C017": {
            "outcomes": [
                  "Hiểu bản chất và tầm quan trọng của Quản trị Doanh thu Khách sạn",
                  "Dự báo nhu cầu đặt phòng chính xác theo mùa và ngày trong tuần",
                  "Chiến lược định giá động (Dynamic Pricing) theo thời gian thực",
                  "Tối ưu hóa các kênh phân phối trực tuyến (OTAs: Agoda, Booking, Traveloka)",
                  "Quản lý tỷ lệ hoa hồng và chi phí thu hút khách hàng (CAC)",
                  "Tính toán và tối ưu hóa các chỉ số đo lường hiệu quả RevPAR & GopPAR",
                  "Kiểm soát phân bổ phòng trống (Overbooking & Length of Stay controls)",
                  "Xây dựng bảng kế hoạch kinh doanh và tối đa hóa lợi nhuận"
            ],
            "skills": [
                  "Revenue Management",
                  "Định giá động",
                  "Quản lý kênh OTA",
                  "Dự báo nhu cầu"
            ],
            "tools": [
                  "Channel Manager",
                  "Rate Shopper",
                  "Excel Revenue Model",
                  "Báo cáo STR"
            ]
      },
      "C018": {
            "outcomes": [
                  "Hiểu cấu trúc mạng lưới chuỗi cung ứng toàn cầu từ nguyên liệu đến khách hàng",
                  "Nguyên lý quản lý tồn kho và mô hình đặt hàng kinh tế EOQ",
                  "Tối ưu hóa chi phí vận chuyển đường bộ, đường biển và hàng không",
                  "Thiết kế mạng lưới kho bãi và trung tâm phân phối (Distribution Centers)",
                  "Phương pháp dự báo nhu cầu và hiện tượng hiệu ứng Bullwhip",
                  "Ứng dụng công nghệ RFID, Barcode và IoT trong giám sát hàng hóa",
                  "Chiến lược quản trị rủi ro và tăng cường độ dẻo dai chuỗi cung ứng",
                  "Nghiên cứu mô hình chuỗi cung ứng thành công của Apple, Amazon, Walmart"
            ],
            "skills": [
                  "Quản lý chuỗi cung ứng",
                  "Quản trị tồn kho",
                  "Logistics toàn cầu",
                  "Dự báo nhu cầu"
            ],
            "tools": [
                  "Mô hình EOQ",
                  "Thực hành tình huống chuỗi cung ứng",
                  "Excel Solver",
                  "Phần mềm WMS"
            ]
      },
      "C019": {
            "outcomes": [
                  "Nắm vững Luật Hải quan và các thông tư hướng dẫn xuất nhập khẩu mới nhất",
                  "Quy trình đăng ký chữ ký số và tài khoản trên hệ thống VNACCS/VCIS",
                  "Kỹ thuật tra cứu mã số hàng hóa (Mã HS Code) chính xác",
                  "Lập và truyền tờ khai hải quan điện tử cho hàng xuất và hàng nhập",
                  "Xử lý các luồng hải quan: Luồng Xanh, Luồng Vàng và Luồng Đỏ",
                  "Chuẩn bị bộ hồ sơ hải quan đầy đủ: Hóa đơn, Vận đơn, C/O, Packing list",
                  "Xử lý kiểm tra chuyên ngành (kiểm dịch thực vật, an toàn thực phẩm nông sản)",
                  "Kỹ năng xử lý sự cố tờ khai bị từ chối và khiếu nại hải quan"
            ],
            "skills": [
                  "Thủ tục hải quan",
                  "Khai báo VNACCS",
                  "Tra cứu mã HS",
                  "Kiểm tra chuyên ngành"
            ],
            "tools": [
                  "Phần mềm ECUS5-VNACCS",
                  "Cổng thông tin một cửa quốc gia",
                  "Biểu thuế XNK"
            ]
      },
      "C020": {
            "outcomes": [
                  "Quy trình trọn gói một lô hàng xuất nhập khẩu đường biển và đường hàng không",
                  "Soạn thảo và đàm phán Hợp đồng thương mại quốc tế (Sales Contract)",
                  "Lập bộ chứng từ xuất nhập khẩu chuẩn: Commercial Invoice, Packing List",
                  "Làm việc với hãng tàu, đại lý FWD để lấy Booking Note và phát hành B/L",
                  "Lập hồ sơ xin cấp Chứng nhận xuất xứ hàng hóa (C/O Form D, E, EUR.1, CPTPP)",
                  "Phương thức thanh toán quốc tế: T/T, L/C (Thư tín dụng), D/P, D/A",
                  "Bảo hiểm hàng hóa xuất nhập khẩu và quy trình khiếu nại bồi thường",
                  "Thực hành trên bộ chứng từ xuất khẩu gạo, thủy sản thực tế vùng ĐBSCL"
            ],
            "skills": [
                  "Xuất nhập khẩu",
                  "Chứng từ thương mại",
                  "Thanh toán quốc tế L/C",
                  "Xin cấp C/O"
            ],
            "tools": [
                  "Bộ mẫu chứng từ chuẩn",
                  "Hệ thống Comis",
                  "Bill of Lading",
                  "Sales Contract"
            ]
      },
      "C021": {
            "outcomes": [
                  "Thiết kế mặt bằng bố trí kho hàng (Layout design) tối ưu diện tích",
                  "Quy trình nhập kho, kiểm đếm và dán nhãn định danh hàng hóa",
                  "Áp dụng phương pháp xếp dỡ và lưu kho FIFO, LIFO, FEFO",
                  "Kiểm soát tồn kho theo phương pháp phân loại ABC và chỉ số vòng quay tồn kho",
                  "Quy trình nhặt hàng (Order Picking) và đóng gói nhanh chóng, chính xác",
                  "Vận hành hệ thống quản lý kho WMS (Warehouse Management System)",
                  "Đảm bảo an toàn lao động, phòng cháy chữa cháy và vệ sinh kho bãi",
                  "Giảm thiểu thất thoát, hư hỏng hàng hóa và kiểm kê định kỳ"
            ],
            "skills": [
                  "Quản lý kho hàng",
                  "Kiểm soát tồn kho",
                  "Vận hành WMS",
                  "Phương pháp FIFO/ABC"
            ],
            "tools": [
                  "Hệ thống WMS",
                  "Máy quét mã vạch",
                  "Excel quản lý kho",
                  "Bảng KPI kho"
            ]
      },
      "C022": {
            "outcomes": [
                  "Hiểu tổng quan giải pháp ERP SAP S/4HANA cho doanh nghiệp",
                  "Nắm vững các phân hệ Logistics cốt lõi: MM (Mua hàng), SD (Bán hàng), WM/EWM (Kho)",
                  "Quy trình mua hàng Procure-to-Pay (P2P) từ yêu cầu đến thanh toán",
                  "Quy trình bán hàng Order-to-Cash (O2C) từ đơn hàng đến giao hàng",
                  "Quản lý dữ liệu tổng thể (Master Data): Vật tư, Nhà cung cấp, Khách hàng",
                  "Thực hiện các giao dịch nhập xuất kho và chuyển kho trên SAP",
                  "Truy xuất báo cáo tồn kho, các đơn hàng và phân tích chi phí",
                  "Thực hành trên giao diện SAP Fiori hiện đại, trực quan"
            ],
            "skills": [
                  "Phần mềm SAP",
                  "ERP Doanh nghiệp",
                  "Quản lý chuỗi cung ứng",
                  "Quy trình P2P/O2C"
            ],
            "tools": [
                  "SAP S/4HANA",
                  "SAP Fiori",
                  "SAP GUI",
                  "SAP Business One"
            ]
      },
      "C023": {
            "outcomes": [
                  "Nắm vững 11 điều kiện thương mại quốc tế Incoterms 2020 mới nhất",
                  "Phân biệt rõ điểm chuyển giao rủi ro và chi phí giữa người mua và người bán",
                  "Làm chủ các điều kiện phổ biến cho vận tải biển: FOB, CIF, CFR, FAS",
                  "Làm chủ các điều kiện đa phương thức: EXW, FCA, CPT, CIP, DAP, DPU, DDP",
                  "Chiến lược lựa chọn điều kiện Incoterms có lợi nhất cho nhà xuất khẩu/nhập khẩu",
                  "Mối liên hệ giữa Incoterms và Hợp đồng bảo hiểm, Vận đơn đường biển",
                  "Phòng tránh các sai sót và tranh chấp thương mại thường gặp về Incoterms",
                  "Phân tích các tình huống tranh chấp thực tế do Tòa Trọng tài ICC giải quyết"
            ],
            "skills": [
                  "Incoterms 2020",
                  "Luật thương mại quốc tế",
                  "Đàm phán hợp đồng",
                  "Quản trị rủi ro"
            ],
            "tools": [
                  "Bảng tra cứu Incoterms 2020",
                  "Sơ đồ chuyển giao rủi ro ICC",
                  "Mẫu hợp đồng ICC"
            ]
      },
      "C024": {
            "outcomes": [
                  "Nền tảng Marketing số và xây dựng phễu khách hàng trực tuyến",
                  "Kỹ thuật tối ưu hóa công cụ tìm kiếm (SEO On-page & Off-page)",
                  "Thiết lập và chạy chiến dịch quảng cáo tìm kiếm Google Ads",
                  "Chiến lược tiếp thị qua mạng xã hội (Facebook, TikTok, LinkedIn)",
                  "Tiếp thị qua Email Marketing tự động hóa và nuôi dưỡng khách hàng",
                  "Xây dựng và quản lý cửa hàng thương mại điện tử trên Shopify / Shopee",
                  "Đo lường và phân tích hiệu quả chiến dịch với Google Analytics 4 (GA4)",
                  "Xây dựng chiến lược truyền thông số tổng thể cho doanh nghiệp"
            ],
            "skills": [
                  "Digital Marketing",
                  "SEO",
                  "Google Ads",
                  "E-Commerce",
                  "Google Analytics 4"
            ],
            "tools": [
                  "Google Ads",
                  "Google Analytics 4",
                  "Shopify",
                  "Mailchimp",
                  "Canva"
            ]
      },
      "C025": {
            "outcomes": [
                  "Đọc và phân tích 3 báo cáo tài chính cốt lõi (Bảng CĐKT, Báo cáo KQKD, LCTT)",
                  "Tính toán và đánh giá các chỉ số tài chính: Khả năng sinh lời (ROE, ROA), Thanh khoản, Đòn bẩy",
                  "Dự báo dòng tiền tự do trong tương lai của doanh nghiệp (FCFF & FCFE)",
                  "Làm chủ mô hình chiết khấu dòng tiền (DCF - Discounted Cash Flow)",
                  "Định giá doanh nghiệp theo phương pháp so sánh bội số (P/E, P/B, EV/EBITDA)",
                  "Phân tích độ nhạy (Sensitivity Analysis) và kịch bản tài chính",
                  "Đánh giá hiệu quả đầu tư dự án với chỉ số NPV, IRR và thời gian hoàn vốn",
                  "Xây dựng bài thuyết trình định giá doanh nghiệp chuyên nghiệp"
            ],
            "skills": [
                  "Phân tích tài chính",
                  "Định giá doanh nghiệp",
                  "Mô hình DCF",
                  "Đọc báo cáo tài chính"
            ],
            "tools": [
                  "Microsoft Excel",
                  "Mô hình định giá DCF",
                  "Capital IQ",
                  "Báo cáo thường niên"
            ]
      },
      "C026": {
            "outcomes": [
                  "Làm chủ hơn 50 hàm phân tích dữ liệu quan trọng (XLOOKUP, INDEX/MATCH, SUMIFS, COUNTIFS)",
                  "Tổ chức và làm sạch tập dữ liệu lớn với Excel Tables",
                  "Xây dựng bảng tổng hợp Pivot Tables và biểu đồ động Pivot Charts",
                  "Sử dụng công cụ Slicers và Timelines để lọc báo cáo tương tác",
                  "Tự động hóa chuyển đổi dữ liệu thô với công cụ Power Query",
                  "Phân tích kịch bản What-If Analysis và công cụ tìm kiếm Goal Seek",
                  "Thiết kế Dashboard báo cáo kinh doanh chuyên nghiệp, bắt mắt",
                  "Bảo vệ trang tính, phân quyền dữ liệu và phím tắt tăng tốc làm việc"
            ],
            "skills": [
                  "Excel nâng cao",
                  "Pivot Table",
                  "XLOOKUP",
                  "Power Query",
                  "Thiết kế Dashboard"
            ],
            "tools": [
                  "Microsoft Excel 365",
                  "Power Query",
                  "Excel Formulas Lab",
                  "Add-ins"
            ]
      },
      "C027": {
            "outcomes": [
                  "Nắm vững nguyên lý kế toán và hệ thống tài khoản theo Thông tư 200/133",
                  "Quy trình hạch toán kế toán mua hàng, bán hàng và công nợ",
                  "Kế toán tiền mặt, tiền gửi ngân hàng và tiền lương nhân viên",
                  "Kế toán kho vật tư, tính giá thành sản phẩm và giá vốn hàng bán",
                  "Tính thuế GTGT, thuế TNDN, thuế TNCN và lập tờ khai thuế điện tử",
                  "Thao tác trọn gói trên phần mềm kế toán MISA SME / AMIS",
                  "Lập bảng cân đối phát sinh và kiểm tra đối chiếu sổ sách cuối kỳ",
                  "Khóa sổ và lập bộ Báo cáo tài chính hoàn chỉnh nộp cơ quan thuế"
            ],
            "skills": [
                  "Kế toán doanh nghiệp",
                  "Phần mềm MISA",
                  "Khai báo thuế",
                  "Lập báo cáo tài chính"
            ],
            "tools": [
                  "Phần mềm MISA SME",
                  "Hóa đơn điện tử meInvoice",
                  "HTKK Thuế"
            ]
      },
      "C028": {
            "outcomes": [
                  "Kết nối và chuyển đổi dữ liệu từ nhiều nguồn khác nhau vào Power BI",
                  "Làm sạch và mô hình hóa dữ liệu (Data Modeling & Star Schema)",
                  "Viết các công thức tính toán nâng cao bằng ngôn ngữ DAX (CALCULATE, FILTER, RELATED)",
                  "Thiết kế các biểu đồ trực quan hóa dữ liệu đa dạng và đẹp mắt",
                  "Tạo các bộ lọc tương tác đa chiều, Drill-through và Tooltips tùy chỉnh",
                  "Xây dựng Dashboard theo dõi chỉ số hiệu suất KPI theo thời gian thực",
                  "Xuất bản và chia sẻ báo cáo lên dịch vụ Power BI Service trên đám mây",
                  "Phân quyền bảo mật dữ liệu theo cấp bậc người dùng (Row-Level Security - RLS)"
            ],
            "skills": [
                  "Power BI",
                  "Data Visualization",
                  "Ngôn ngữ DAX",
                  "Data Modeling",
                  "Business Intelligence"
            ],
            "tools": [
                  "Power BI Desktop",
                  "Power BI Service",
                  "Power Query",
                  "DAX Studio"
            ]
      },
      "C029": {
            "outcomes": [
                  "Nhận diện và phân loại các loại rủi ro tài chính: Thị trường, Tín dụng, Thanh khoản, Tỷ giá",
                  "Đo lường mức độ rủi ro với chỉ số Value at Risk (VaR) và Stress Testing",
                  "Sử dụng công cụ phái sinh (Hợp đồng kỳ hạn Forward, Hợp đồng tương lai Futures) để phòng ngừa rủi ro",
                  "Chiến lược phòng ngừa rủi ro biến động lãi suất và tỷ giá ngoại tệ",
                  "Đánh giá xếp hạng tín nhiệm và quản trị rủi ro nợ xấu khách hàng",
                  "Xây dựng khung quản trị rủi ro doanh nghiệp theo chuẩn quốc tế COSO",
                  "Thiết lập các hạn mức rủi ro và quy trình báo cáo ban lãnh đạo",
                  "Phân tích các bài học thất bại tài chính lớn qua các giai đoạn kinh tế"
            ],
            "skills": [
                  "Quản trị rủi ro",
                  "Phòng ngừa rủi ro (Hedging)",
                  "Đo lường VaR",
                  "Công cụ phái sinh"
            ],
            "tools": [
                  "Excel Risk Model",
                  "VaR Calculator",
                  "Bloomberg Terminal Data",
                  "Khung COSO"
            ]
      },
      "C030": {
            "outcomes": [
                  "Tổng quan về nông nghiệp chính xác và cách mạng nông nghiệp 4.0",
                  "Ứng dụng công nghệ GPS/GNSS trong dẫn đường máy móc nông nghiệp tự động",
                  "Sử dụng máy bay không người lái (Drone) để chụp ảnh đa phổ theo dõi sức khỏe cây trồng",
                  "Phân tích chỉ số thực vật NDVI để phát hiện sâu bệnh và thiếu dinh dưỡng sớm",
                  "Bản đồ hóa độ phì nhiêu của đất và kỹ thuật bón phân biến thiên (VRA)",
                  "Hệ thống tưới tiêu thông minh tự động dựa trên cảm biến độ ẩm đất",
                  "Phân tích dữ liệu mùa vụ để tối ưu hóa năng suất và giảm chi phí đầu vào",
                  "Bảo vệ môi trường và giảm thiểu phát thải khí nhà kính trong canh tác"
            ],
            "skills": [
                  "Nông nghiệp chính xác",
                  "Phân tích ảnh NDVI",
                  "Ứng dụng Drone",
                  "Tưới tiêu thông minh"
            ],
            "tools": [
                  "Drone đa phổ",
                  "Phần mềm GIS",
                  "Cảm biến độ ẩm",
                  "Phần mềm quản lý nông trại"
            ]
      },
      "C031": {
            "outcomes": [
                  "Kiến trúc giải pháp IoT trong nông nghiệp từ cảm biến đến đám mây",
                  "Lắp đặt và hiệu chuẩn các loại cảm biến: Độ ẩm đất, nhiệt độ, ánh sáng, EC, pH",
                  "Kết nối thiết bị qua các giao thức truyền thông không dây tầm xa LoRaWAN, Zigbee, Wi-Fi",
                  "Thu thập dữ liệu cảm biến và gửi lên nền tảng đám mây Azure IoT Hub",
                  "Tự động hóa đóng/mở van tưới, quạt thông gió và đèn quang hợp theo điều kiện môi trường",
                  "Xây dựng Dashboard giám sát trạng thái nhà màng/chuồng trại thời gian thực",
                  "Cảnh báo sự cố tức thời qua tin nhắn SMS và ứng dụng điện thoại",
                  "Tối ưu hóa năng lượng cho các trạm đo sử dụng pin mặt trời ngoài đồng ruộng"
            ],
            "skills": [
                  "IoT nông nghiệp",
                  "Cảm biến môi trường",
                  "Mạng LoRaWAN",
                  "Tự động hóa nhà màng"
            ],
            "tools": [
                  "Azure IoT Hub",
                  "Vi điều khiển ESP32 / Arduino",
                  "Cảm biến đất pH/EC",
                  "Node-RED"
            ]
      },
      "C032": {
            "outcomes": [
                  "Làm quen với giao diện và các công cụ cốt lõi của phần mềm mã nguồn mở QGIS",
                  "Nhập và quản lý dữ liệu bản đồ Vector (Shapefile, GeoJSON) và Raster",
                  "Định vị tọa độ và chuyển đổi hệ quy chiếu bản đồ chuẩn VN-2000",
                  "Xây dựng bản đồ phân loại đất nông nghiệp và ranh giới vùng canh tác",
                  "Tải và xử lý ảnh vệ tinh miễn phí Sentinel-2 và Landsat để giám sát mùa vụ",
                  "Tính toán diện tích canh tác, độ dốc địa hình và phân tích dòng chảy mặt nước",
                  "Trình bày và xuất bản đồ chuyên đề nông nghiệp đạt chuẩn in ấn",
                  "Ứng dụng GIS trong quản lý chuỗi mã vùng trồng xuất khẩu"
            ],
            "skills": [
                  "Phần mềm QGIS",
                  "Bản đồ số nông nghiệp",
                  "Xử lý ảnh vệ tinh",
                  "Hệ quy chiếu VN-2000"
            ],
            "tools": [
                  "QGIS Desktop",
                  "Ảnh vệ tinh Sentinel-2",
                  "Google Earth Pro",
                  "GPS cầm tay"
            ]
      },
      "C033": {
            "outcomes": [
                  "Nắm vững 7 nguyên tắc và 12 bước xây dựng hệ thống quản lý an toàn thực phẩm HACCP",
                  "Phân tích các mối nguy sinh học, hóa học và vật lý trong chế biến nông - thủy sản",
                  "Xác định các điểm kiểm soát tới hạn (CCP - Critical Control Points)",
                  "Thiết lập giới hạn tới hạn, hệ thống giám sát và hành động khắc phục khi vượt ngưỡng",
                  "Xây dựng quy trình vệ sinh chuẩn SSOP và thực hành sản xuất tốt GMP",
                  "Quy trình truy xuất nguồn gốc sản phẩm và thu hồi hàng hóa khi có sự cố",
                  "Kỹ năng đánh giá nội bộ hệ thống chất lượng theo tiêu chuẩn ISO 22000:2018",
                  "Chuẩn bị hồ sơ và tiếp đoàn thanh tra, đánh giá cấp chứng nhận quốc tế"
            ],
            "skills": [
                  "HACCP",
                  "ISO 22000",
                  "An toàn vệ sinh thực phẩm",
                  "Kiểm soát chất lượng QA/QC"
            ],
            "tools": [
                  "Sơ đồ cây quyết định CCP",
                  "Biểu mẫu kiểm soát GMP/SSOP",
                  "Bảng phân tích mối nguy"
            ]
      },
      "C034": {
            "outcomes": [
                  "Làm chủ cấu trúc bài thuyết trình ấn tượng theo nguyên lý mở đầu cuốn hút",
                  "Kỹ thuật kiểm soát giọng nói, ngữ điệu và ngôn ngữ hình thể tự tin trước đám đông",
                  "Thiết kế slide thuyết trình trực quan, cô đọng và chuyên nghiệp",
                  "Kỹ năng lắng nghe tích cực và đặt câu hỏi khai phóng trong giao tiếp công việc",
                  "Nghệ thuật giao tiếp ứng xử khéo léo với cấp trên, đồng nghiệp và khách hàng",
                  "Kỹ năng phản hồi mang tính xây dựng (Feedback) và xử lý tình huống phản biện hóc búa",
                  "Làm chủ tâm lý, vượt qua nỗi sợ hãi khi đứng trước đám đông",
                  "Thực hành ghi hình thuyết trình và nhận đánh giá chi tiết từ chuyên gia"
            ],
            "skills": [
                  "Giao tiếp chuyên nghiệp",
                  "Thuyết trình trước đám đông",
                  "Ngôn ngữ cơ thể",
                  "Kỹ năng lắng nghe"
            ],
            "tools": [
                  "PowerPoint / Canva",
                  "Micro thuyết trình",
                  "Kỹ thuật Storytelling",
                  "Bảng chấm điểm bài nói"
            ]
      },
      "C035": {
            "outcomes": [
                  "Phân biệt tư duy phản biện với suy nghĩ cảm tính và định kiến chủ quan",
                  "Phương pháp phân tích lập luận, xác thực bằng chứng và tính hợp lý của dữ liệu",
                  "Kỹ thuật giải quyết vấn đề phức tạp theo phương pháp 5 Whys và Fishbone Diagram",
                  "Kích thích tư duy sáng tạo với phương pháp Brainstorming và kỹ thuật SCAMPER",
                  "Áp dụng tư duy thiết kế (Design Thinking) để tạo ra giải pháp lấy người dùng làm trung tâm",
                  "Đánh giá các giải pháp khả thi bằng ma trận quyết định có trọng số",
                  "Phát hiện các ngụy biện logic (Logical Fallacies) phổ biến trong đàm phán kinh doanh",
                  "Xây dựng văn hóa đổi mới sáng tạo trong đội ngũ và doanh nghiệp"
            ],
            "skills": [
                  "Tư duy phản biện",
                  "Tư duy sáng tạo",
                  "Giải quyết vấn đề",
                  "Design Thinking"
            ],
            "tools": [
                  "Sơ đồ xương cá (Fishbone)",
                  "Kỹ thuật SCAMPER",
                  "Ma trận quyết định",
                  "Mindmap"
            ]
      },
      "C036": {
            "outcomes": [
                  "Xác định mục tiêu rõ ràng theo nguyên tắc SMART và lập kế hoạch làm việc tuần",
                  "Phân loại mức độ ưu tiên công việc bằng ma trận Eisenhower (Khẩn cấp vs Quan trọng)",
                  "Kỹ thuật tập trung cao độ Pomodoro để loại bỏ xao nhãng và trì hoãn",
                  "Cách ủy quyền công việc hiệu quả và nghệ thuật từ chối các việc không trọng tâm",
                  "Tối ưu hóa quản lý hộp thư email và hạn chế các cuộc họp không hiệu quả",
                  "Xây dựng thói quen làm việc năng suất cao và duy trì năng lượng suốt ngày dài",
                  "Quản lý căng thẳng (Stress) và cân bằng giữa công việc và cuộc sống cá nhân",
                  "Sử dụng các công cụ số để theo dõi tiến độ và quản lý danh sách việc cần làm (To-do list)"
            ],
            "skills": [
                  "Quản lý thời gian",
                  "Lập kế hoạch công việc",
                  "Tập trung Pomodoro",
                  "Ma trận Eisenhower"
            ],
            "tools": [
                  "Notion / Trello",
                  "Đồng hồ Pomodoro",
                  "Google Calendar",
                  "Bảng Kanban"
            ]
      }
};

    function generateCourseDetails(c) {
      const skill = c.skill || c.group || 'Kỹ năng chuyên môn';
      return {
        outcomes: [
          `Nắm vững nền tảng và phương pháp thực hành cốt lõi về ${skill}`,
          `Hiểu rõ các nguyên tắc thiết kế và quy chuẩn thực tế trong ngành`,
          `Phân tích các tình huống nghiên cứu và giải quyết bài toán nghiệp vụ`,
          `Áp dụng các công cụ và phần mềm chuyên dụng hỗ trợ công việc`,
          `Tối ưu hóa quy trình làm việc và nâng cao hiệu suất cá nhân`,
          `Thực hiện dự án thực hành theo tình huống doanh nghiệp`,
          `Phát triển kỹ năng tư duy phản biện và đánh giá chất lượng sản phẩm`,
          `Chuẩn bị hành trang năng lực sẵn sàng đáp ứng yêu cầu nhà tuyển dụng`
        ],
        skills: [skill, "Tư duy nghiệp vụ", "Giải quyết vấn đề", "Thực hành thực tế", "Kỹ năng chuyên ngành"],
        tools: [c.platform || "Nền tảng trực tuyến", "Tài liệu chuyên ngành", "Bộ công cụ chuyên môn", "Phần mềm ứng dụng"]
      };
    }

    function openCourseDetailModal(courseId) {
      window.currentCdmCourseId = courseId;
      
      // Check if courseId is in MVP_COURSES_DETAILED
      let mvpData = MVP_COURSES_DETAILED[courseId];
      if (!mvpData) {
        if (courseId === 1 || courseId === '1') mvpData = MVP_COURSES_DETAILED['genai_free'];
        else if (courseId === 2 || courseId === '2' || courseId === 'prompt_free') mvpData = MVP_COURSES_DETAILED['prompt_free'] || MVP_COURSES_DETAILED['genai_free'];
        else if (courseId === 3 || courseId === '3') mvpData = MVP_COURSES_DETAILED['rag_practice'];
        else if (courseId === 4 || courseId === '4' || courseId === 'data_practice') mvpData = MVP_COURSES_DETAILED['data_practice'] || MVP_COURSES_DETAILED['rag_practice'];
        else if (courseId === 5 || courseId === '5') mvpData = MVP_COURSES_DETAILED['mlops_pro'];
        else if (courseId === 6 || courseId === '6' || courseId === 'leader_pro') mvpData = MVP_COURSES_DETAILED['leader_pro'] || MVP_COURSES_DETAILED['mlops_pro'];
        else if (courseId === 7 || courseId === '7' || courseId === 'agentic_pro') mvpData = MVP_COURSES_DETAILED['agentic_pro'];
        else if (courseId === 8 || courseId === '8' || courseId === 'data_bi_pro') mvpData = MVP_COURSES_DETAILED['data_bi_pro'];
      }

      // FIX: When mvpData exists, prioritize MVP fields over COURSES_DATA match
      let course;
      if (mvpData) {
        course = {
          id: mvpData.id,
          title: mvpData.title,
          skill: mvpData.skill,
          provider: mvpData.provider,
          duration: mvpData.duration,
          price: mvpData.price,
          url: '#'
        };
      } else {
        course = COURSES_DATA.find(c => c.id === courseId) || COURSES_DATA[0];
      }

      if (!course) return;

      const details = mvpData || COURSE_DETAILS_DATA[course.id] || generateCourseDetails(course);

      const skillBadge = document.getElementById('cdmSkillBadge');
      if (skillBadge) skillBadge.textContent = mvpData ? mvpData.tierBadge : (course.skill || course.group || 'Khóa học');

      const provEl = document.getElementById('cdmProvider');
      if (provEl) provEl.textContent = course.provider || 'Skill Lens Lab Academy';

      const titleEl = document.getElementById('cdmTitle');
      if (titleEl) titleEl.textContent = course.title;

      const durEl = document.getElementById('cdmDuration');
      if (durEl) durEl.textContent = course.duration || 'Tự học';

      const priceEl = document.getElementById('cdmPrice');
      if (priceEl) {
        priceEl.textContent = course.price;
        if (mvpData?.tier === 'free' || (course.price && course.price.includes('0 VNĐ'))) {
          priceEl.style.color = '#059669';
        } else if (mvpData?.tier === 'practice') {
          priceEl.style.color = '#d97706';
        } else {
          priceEl.style.color = '#7c3aed';
        }
      }

      // Render Bù đắp khuyết điểm (Skill Gap Bridge) Box
      const gapBox = document.getElementById('cdmGapBridgeBox');
      const gapText = document.getElementById('cdmGapBridgeText');
      if (gapBox && gapText) {
        if (details.gap_bridge) {
          gapBox.style.display = 'block';
          gapText.textContent = details.gap_bridge;
        } else {
          gapBox.style.display = 'none';
        }
      }

      // Render Đề cương chi tiết từng Module (Syllabus)
      const syllabusSec = document.getElementById('cdmSyllabusSection');
      const syllabusList = document.getElementById('cdmSyllabusList');
      const totalModBadge = document.getElementById('cdmTotalModulesBadge');

      if (syllabusSec && syllabusList) {
        if (details.syllabus && details.syllabus.length > 0) {
          syllabusSec.style.display = 'block';
          if (totalModBadge) totalModBadge.textContent = `${details.syllabus.length} Modules / Giai đoạn`;
          
          syllabusList.innerHTML = details.syllabus.map((mod, idx) => `
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:16px; padding:16px 18px; transition:all 0.15s;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="background:${mvpData?.tier === 'free' ? '#d1fae5' : (mvpData?.tier === 'practice' ? '#fef3c7' : '#ede9fe')}; color:${mvpData?.tier === 'free' ? '#047857' : (mvpData?.tier === 'practice' ? '#b45309' : '#6d28d9')}; font-size:11.5px; font-weight:800; padding:3px 10px; border-radius:9999px;">
                    ${mod.module} · ${mod.week}
                  </span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">${mod.title}</span>
                </div>
                <span style="font-size:12px; font-weight:700; color:#64748b;">⏱️ ${mod.duration}</span>
              </div>
              
              <div style="margin-left:4px; margin-bottom:10px;">
                <div style="font-size:11px; font-weight:800; color:#475569; text-transform:uppercase; margin-bottom:4px; letter-spacing:0.3px;">📖 Bài học lý thuyết cốt lõi:</div>
                <ul style="margin:0; padding-left:18px; font-size:12.5px; color:#334155; line-height:1.5;">
                  ${mod.lectures.map(lec => `<li style="margin-bottom:3px;">${lec}</li>`).join('')}
                </ul>
              </div>

              <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px; margin-bottom:8px;">
                <div style="font-size:11px; font-weight:800; color:#0d9488; margin-bottom:2px;">💻 THỰC HÀNH LAB CÓ SẢN PHẨM:</div>
                <div style="font-size:12px; color:#1e293b; line-height:1.45;">${mod.lab}</div>
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <div style="display:flex; align-items:center; gap:6px; font-size:11.5px; color:#059669; font-weight:700;">
                  <span>📦 Sản phẩm bàn giao:</span>
                  <span style="color:#0f172a; font-weight:600;">${mod.deliverable}</span>
                </div>
                <button type="button" onclick="closeCourseDetailModal(); openCourseClassroom('${mvpData ? mvpData.id : course.id}', ${idx}, 0);" style="background:#0f172a; color:#5eead4; border:1px solid #0d9488; padding:5px 14px; border-radius:9999px; font-size:11.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px; transition:all 0.15s;" onmouseover="this.style.background='#042f2e'" onmouseout="this.style.background='#0f172a'">
                  <span>▶️</span> Vào học bài này
                </button>
              </div>
            </div>
          `).join('');
        } else {
          syllabusSec.style.display = 'none';
        }
      }

      const outcomesGrid = document.getElementById('cdmOutcomesGrid');
      if (outcomesGrid) {
        outcomesGrid.innerHTML = (details.outcomes || []).map(item => `
          <div style="display:flex;align-items:flex-start;gap:9px;font-size:13px;color:#1e293b;font-weight:500;line-height:1.45;">
            <span style="width:19px;height:19px;border-radius:50%;background:#ccfbf1;color:#0d9488;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;flex-shrink:0;margin-top:1px;">✓</span>
            <span>${item}</span>
          </div>
        `).join('');
      }

      const skillsList = document.getElementById('cdmSkillsList');
      if (skillsList) {
        skillsList.innerHTML = (details.skills || []).map(s => `
          <span style="background:#ccfbf1;color:#0f766e;border-radius:9999px;padding:6px 14px;font-size:12.5px;font-weight:700;">
            ${s}
          </span>
        `).join('');
      }

      const toolsList = document.getElementById('cdmToolsList');
      if (toolsList) {
        toolsList.innerHTML = (details.tools || []).map(t => `
          <span style="background:#f1f5f9;color:#334155;border-radius:9999px;padding:6px 14px;font-size:12.5px;font-weight:700;">
            ${t}
          </span>
        `).join('');
      }

      // Render Khối Đặc Quyền Nâng Cấp (Exclusive Benefits - Dành cho Khóa 2 & Khóa Thực chiến)
      const benefitsSec = document.getElementById('cdmExclusiveBenefitsSection');
      const benefitsGrid = document.getElementById('cdmBenefitsGrid');
      if (benefitsSec && benefitsGrid) {
        if (details.exclusive_benefits && details.exclusive_benefits.length > 0) {
          benefitsSec.style.display = 'block';
          benefitsGrid.innerHTML = details.exclusive_benefits.map(b => `
            <div style="background:#ffffff; border:1px solid #ccfbf1; border-radius:14px; padding:14px 16px; box-shadow:0 2px 8px rgba(13,148,136,0.04);">
              <div style="font-size:10.5px; font-weight:900; color:#0f766e; text-transform:uppercase; margin-bottom:4px; letter-spacing:0.3px;">
                ${b.badge || '💎 ĐẶC QUYỀN THỰC CHIẾN'}
              </div>
              <div style="font-size:13.5px; font-weight:800; color:#0f172a; margin-bottom:4px;">
                ${b.title}
              </div>
              <div style="font-size:12px; color:#475569; line-height:1.45;">
                ${b.desc}
              </div>
            </div>
          `).join('');
        } else {
          benefitsSec.style.display = 'none';
        }
      }

      // Render Khối Giảng viên / Mentor Chuyên Gia (Dành riêng cho Khóa PRO & Thực chiến)
      const mentorSec = document.getElementById('cdmMentorSection');
      const mentorsList = document.getElementById('cdmMentorsList');
      if (mentorSec && mentorsList) {
        if (details.mentors && details.mentors.length > 0) {
          mentorSec.style.display = 'block';
          mentorsList.innerHTML = details.mentors.map(m => `
            <div style="background:#ffffff; border:1px solid #e9d5ff; border-radius:16px; padding:16px 18px; display:flex; gap:16px; align-items:flex-start; box-shadow:0 3px 12px rgba(124,58,237,0.05); flex-wrap:wrap;">
              <div style="width:56px; height:56px; border-radius:50%; background:linear-gradient(135deg, #7c3aed, #9333ea); display:flex; align-items:center; justify-content:center; color:#ffffff; font-size:20px; font-weight:900; flex-shrink:0; box-shadow:0 4px 12px rgba(124,58,237,0.25); border:2px solid #ffffff;">
                ${m.initials || 'AI'}
              </div>
              <div style="flex:1; min-width:240px;">
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:3px; flex-wrap:wrap;">
                  <span style="font-size:16px; font-weight:900; color:#0f172a;">${m.name}</span>
                  <span style="background:#dcfce7; color:#15803d; font-size:10.5px; font-weight:800; padding:2px 8px; border-radius:9999px;">✓ Chuyên Gia Xác Thực</span>
                  <span style="background:#f3e8ff; color:#6b21a8; font-size:11px; font-weight:700; padding:2px 8px; border-radius:9999px;">${m.exp}</span>
                </div>
                <div style="font-size:12.5px; font-weight:700; color:#7c3aed; margin-bottom:4px;">
                  ${m.title}
                </div>
                <div style="font-size:12px; color:#475569; margin-bottom:8px;">
                  🏢 Đơn vị: <strong>${m.org}</strong> • Vai trò: <strong style="color:#0f172a;">${m.role}</strong>
                </div>
                <div style="background:#faf5ff; border-radius:10px; padding:10px 12px; border-left:3px solid #a855f7;">
                  <div style="font-size:11px; font-weight:800; color:#6b21a8; text-transform:uppercase; margin-bottom:3px;">Thành tựu &amp; Điểm nổi bật:</div>
                  <ul style="margin:0; padding-left:16px; font-size:11.8px; color:#334155; line-height:1.45;">
                    ${(m.highlights || []).map(h => `<li style="margin-bottom:2px;">${h}</li>`).join('')}
                  </ul>
                </div>
              </div>
            </div>
          `).join('');
        } else {
          mentorSec.style.display = 'none';
        }
      }

      // Nút Demo và Nút Action
      const demoBtn = document.getElementById('cdmPracticalDemoBtn');
      if (demoBtn) {
        demoBtn.onclick = function() {
          closeCourseDetailModal();
          provOpenPracticalDemo(mvpData ? mvpData.id : courseId);
        };
      }

      const actionBtn = document.getElementById('cdmActionBtn');
      if (actionBtn) {
        if (mvpData?.tier === 'free') {
          actionBtn.textContent = '🎁 VÀO HỌC MIỄN PHÍ NGAY (0Đ)';
          actionBtn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
          actionBtn.onclick = function(e) {
            e.preventDefault();
            closeCourseDetailModal();
            openCourseClassroom(mvpData.id);
          };
        } else if (mvpData?.tier === 'practice') {
          const isEnrolled = localStorage.getItem('enrolled_premium_' + mvpData.id);
          if (isEnrolled) {
            actionBtn.textContent = 'VÀO LỚP HỌC NGAY (ĐÃ KÍCH HOẠT)';
            actionBtn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
            actionBtn.onclick = function(e) {
              e.preventDefault();
              closeCourseDetailModal();
              openCourseClassroom(mvpData.id);
            };
          } else {
            actionBtn.textContent = 'ĐĂNG KÝ & THANH TOÁN ZALOPAY';
            actionBtn.style.background = 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)';
            actionBtn.onclick = function(e) {
              e.preventDefault();
              closeCourseDetailModal();
              openZaloPayModal(mvpData.id);
            };
          }
        } else {
          const isEnrolled = localStorage.getItem('enrolled_premium_' + mvpData.id);
          if (isEnrolled) {
            actionBtn.textContent = 'VÀO LỚP PRO NGAY (ĐÃ KÍCH HOẠT)';
            actionBtn.style.background = 'linear-gradient(135deg, #10b981 0%, #059669 100%)';
            actionBtn.onclick = function(e) {
              e.preventDefault();
              closeCourseDetailModal();
              openCourseClassroom(mvpData.id);
            };
          } else {
            actionBtn.textContent = 'ĐĂNG KÝ & THANH TOÁN ZALOPAY';
            actionBtn.style.background = 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)';
            actionBtn.onclick = function(e) {
              e.preventDefault();
              closeCourseDetailModal();
              openZaloPayModal(mvpData.id);
            };
          }
        }
      }

      const modal = document.getElementById('courseDetailModal');
      if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
      }
    }

    function closeCourseDetailModal() {
      const modal = document.getElementById('courseDetailModal');
      if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = '';
      }
    }

    window.openCourseDetailModal = openCourseDetailModal;
    window.closeCourseDetailModal = closeCourseDetailModal;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeCourseDetailModal();
      }
    });


    const ADMIN_USERS = [
      { id: "ADM001", name: "Nguyễn Admin", role: "admin", joined: "01/09/2026", status: "active" },
      { id: "EMP001", name: "FPT Software CT", role: "employer", joined: "05/09/2026", status: "active" },
      { id: "EMP002", name: "DHL Express", role: "employer", joined: "06/09/2026", status: "active" },
      { id: "CP001", name: "British Council VN", role: "course_provider", joined: "08/09/2026", status: "active" },
      { id: "CP002", name: "Coursera Vietnam", role: "course_provider", joined: "10/09/2026", status: "pending" },
      { id: "WK001", name: "Nguyễn Văn An", role: "worker", joined: "12/09/2026", status: "active" },
      { id: "WK002", name: "Trần Thị Bình", role: "worker", joined: "13/09/2026", status: "active" },
    ];

    // ── KỸ NĂNG THEO TỪNG NGÀNH CHO PHẦN THÊM NHANH
    const QUICK_SKILLS_BY_INDUSTRY = {
      economics: [
        "Kế toán", "Excel", "MISA", "Báo cáo tài chính", "Thuế", "Phân tích tài chính",
        "Tiếng Anh", "FAST", "Kiểm toán", "Power BI", "Quản trị rủi ro", "Giao tiếp", "Digital Marketing"
      ],
      IT: [
        "Python", "SQL", "Git", "Docker", "FastAPI", "ReactJS", "JavaScript",
        "Machine Learning", "Data Analysis", "Linux", "CI/CD", "AWS", "Tiếng Anh", "Giao tiếp"
      ],
      tourism: [
        "Tiếng Anh", "Customer Service", "Giao tiếp", "Hướng dẫn du lịch", "Quản lý khách sạn",
        "Xử lý than phiền", "Lên kế hoạch tour", "Digital Marketing", "F&B Management", "Nghiệp vụ lễ tân", "Problem Solving"
      ],
      logistics: [
        "Logistics", "Quản lý chuỗi cung ứng", "Xuất nhập khẩu", "Nghiệp vụ hải quan",
        "Quản lý kho hàng", "SAP", "Tiếng Anh", "Excel", "Đàm phán", "Vận tải", "Incoterms 2020"
      ],
      agriculture: [
        "Nông nghiệp công nghệ cao", "IoT", "Quản lý trang trại", "Xuất khẩu nông sản",
        "Bảo vệ thực vật", "GIS", "Python", "Tiếng Anh", "Excel"
      ]
    };

    const ALL_QUICK_SKILLS = QUICK_SKILLS_BY_INDUSTRY.economics;

    // ══════════════════════════════════════════════════════
    //  CHUẨN HÓA CHỨC DANH NGHỀ NGHIỆP THEO TỪNG NGÀNH (EXPERT ROLES)
    // ══════════════════════════════════════════════════════
    const INDUSTRY_ROLES = {
      IT: [
        {
          id: "all",
          name: "Tất Cả Chức Vụ Trong Ngành",
          icon: "🌐",
          level: "Toàn ngành",
          salary: "15–35 triệu/tháng",
          desc: "Xem toàn cảnh 10 kỹ năng trọng yếu và tỷ lệ thiếu hụt chung trong ngành Công nghệ Thông tin tại Cần Thơ & ĐBSCL.",
          mustSkills: [],
          niceSkills: []
        },
        {
          id: "python_backend",
          name: "Python / Backend Developer",
          icon: "🐍",
          level: "Junior – Senior",
          salary: "14–32 triệu/tháng",
          desc: "Thiết kế kiến trúc máy chủ, lập trình REST API bằng FastAPI/Django, tối ưu hóa cơ sở dữ liệu và bảo đảm tính chịu tải của hệ thống.",
          mustSkills: ["Python", "SQL & Database", "Git & CI/CD", "Docker & DevOps"],
          niceSkills: ["Cloud (AWS/GCP)", "Data Analysis"]
        },
        {
          id: "data_analyst",
          name: "Data Analyst & BI Specialist",
          icon: "📊",
          level: "Fresher – Senior",
          salary: "12–28 triệu/tháng",
          desc: "Trích xuất và làm sạch dữ liệu lớn, xây dựng Dashboard báo cáo quản trị (Power BI/Tableau) và chẩn đoán xu hướng kinh doanh.",
          mustSkills: ["Data Analysis", "SQL & Database", "Python"],
          niceSkills: ["AI Ethics", "Git & CI/CD"]
        },
        {
          id: "ai_ml_eng",
          name: "AI & Machine Learning Engineer",
          icon: "🤖",
          level: "Middle – Tech Lead",
          salary: "22–45 triệu/tháng",
          desc: "Huấn luyện mô hình học máy, triển khai các giải pháp Generative AI / LLM, thị giác máy tính và tích hợp AI vào quy trình doanh nghiệp.",
          mustSkills: ["Machine Learning", "Python", "Data Analysis", "AI Ethics"],
          niceSkills: ["Docker & DevOps", "Cloud (AWS/GCP)"]
        },
        {
          id: "frontend_dev",
          name: "Frontend Developer (React / Web)",
          icon: "🎨",
          level: "Junior – Senior",
          salary: "12–28 triệu/tháng",
          desc: "Phát triển giao diện web tương tác cao, thiết kế Responsive hiện đại, tối ưu hóa trải nghiệm người dùng (UX) và hiệu năng trình duyệt.",
          mustSkills: ["ReactJS", "Git & CI/CD"],
          niceSkills: ["SQL & Database", "Docker & DevOps"]
        },
        {
          id: "devops_cloud",
          name: "DevOps & Cloud Engineer",
          icon: "⚙️",
          level: "Middle – Senior",
          salary: "20–42 triệu/tháng",
          desc: "Tự động hóa chu trình CI/CD, vận hành cụm container Docker/Kubernetes, giám sát hạ tầng đám mây AWS/GCP đạt chuẩn uptime 99.9%.",
          mustSkills: ["Docker & DevOps", "Git & CI/CD", "Cloud (AWS/GCP)", "Cybersecurity"],
          niceSkills: ["Python"]
        },
        {
          id: "cybersecurity",
          name: "Chuyên Viên An Toàn Thông Tin",
          icon: "🛡️",
          level: "Middle – Specialist",
          salary: "18–38 triệu/tháng",
          desc: "Giám sát an ninh mạng, rà quét lỗ hổng bảo mật hệ thống, ứng phó sự cố mã độc và bảo vệ dữ liệu nhạy cảm theo chuẩn bảo mật.",
          mustSkills: ["Cybersecurity", "Cloud (AWS/GCP)", "SQL & Database"],
          niceSkills: ["Docker & DevOps", "Python"]
        }
      ],

      tourism: [
        {
          id: "all",
          name: "Tất Cả Chức Vụ Trong Ngành",
          icon: "🌐",
          level: "Toàn ngành",
          salary: "8–18 triệu/tháng",
          desc: "Xem toàn cảnh 10 kỹ năng nghề cốt lõi của ngành Du lịch, Lữ hành & Khách sạn tại trung tâm du lịch sông nước Cần Thơ.",
          mustSkills: [],
          niceSkills: []
        },
        {
          id: "tour_guide",
          name: "Hướng Dẫn Viên Du Lịch Quốc Tế / Nội Địa",
          icon: "🗺️",
          level: "Cơ bản – Chuyên nghiệp",
          salary: "10–25 triệu/tháng",
          desc: "Dẫn đoàn du khách khám phá văn hóa miền Tây, thuyết minh song ngữ Anh/Hoa, xử lý sự cố lộ trình và nâng tầm trải nghiệm du khách.",
          mustSkills: ["Hướng dẫn du lịch", "Tiếng Anh Du lịch", "Chăm sóc khách hàng", "Tiếng Trung HSK"],
          niceSkills: ["Lên kế hoạch tour"]
        },
        {
          id: "hotel_mgr",
          name: "Quản Lý Vận Hành Khách Sạn & Resort",
          icon: "🏨",
          level: "Supervisor – Giám Đốc",
          salary: "18–40 triệu/tháng",
          desc: "Quản trị toàn diện hoạt động buồng phòng, tiền sảnh, F&B, tối ưu hóa công suất phòng (RevPAR) và duy trì tiêu chuẩn dịch vụ 4–5 sao.",
          mustSkills: ["Quản lý khách sạn", "Revenue Management", "Chăm sóc khách hàng", "Tiếng Anh Du lịch"],
          niceSkills: ["F&B Management", "Nghiệp vụ lễ tân"]
        },
        {
          id: "tour_operator",
          name: "Chuyên Viên Điều Hành & Thiết Kế Tour",
          icon: "💼",
          level: "Junior – Senior",
          salary: "9–20 triệu/tháng",
          desc: "Xây dựng các tour du lịch sinh thái, miệt vườn sông nước, đàm phán hợp đồng cung ứng dịch vụ vé/phòng và phân bổ phương tiện vận chuyển.",
          mustSkills: ["Lên kế hoạch tour", "Tiếng Anh Du lịch", "Chăm sóc khách hàng"],
          niceSkills: ["Digital Marketing", "F&B Management"]
        },
        {
          id: "tourism_mkt",
          name: "Marketing Du Lịch & Booking Online (OTA)",
          icon: "📱",
          level: "Junior – Middle",
          salary: "10–22 triệu/tháng",
          desc: "Quảng bá điểm đến ĐBSCL, vận hành các kênh bán phòng trực tuyến Agoda/Booking/Klook, sáng tạo video ngắn và tối ưu chiến dịch số.",
          mustSkills: ["Digital Marketing", "Tiếng Anh Du lịch", "Chăm sóc khách hàng"],
          niceSkills: ["Lên kế hoạch tour", "Revenue Management"]
        },
        {
          id: "front_office",
          name: "Trưởng Bộ Phận Lễ Tân & CSKH (Front Office)",
          icon: "🛎️",
          level: "Supervisor – Manager",
          salary: "10–20 triệu/tháng",
          desc: "Vận hành phần mềm PMS khách sạn, làm thủ tục check-in/out cao cấp, xử lý nhanh các phản hồi khiếu nại của khách lưu trú.",
          mustSkills: ["Nghiệp vụ lễ tân", "Chăm sóc khách hàng", "Tiếng Anh Du lịch", "Tiếng Trung HSK"],
          niceSkills: ["Quản lý khách sạn"]
        },
        {
          id: "fb_manager",
          name: "Quản Lý F&B & Ẩm Thực Nhà Hàng",
          icon: "🍽️",
          level: "Supervisor – Manager",
          salary: "12–26 triệu/tháng",
          desc: "Điều hành phục vụ tiệc và ẩm thực Nam Bộ, kiểm soát cost nguyên liệu nhà bếp, bảo đảm vệ sinh an toàn thực phẩm và phong cách phục vụ.",
          mustSkills: ["F&B Management", "Chăm sóc khách hàng", "Revenue Management"],
          niceSkills: ["Quản lý khách sạn", "Tiếng Anh Du lịch"]
        }
      ],

      logistics: [
        {
          id: "all",
          name: "Tất Cả Chức Vụ Trong Ngành",
          icon: "🌐",
          level: "Toàn ngành",
          salary: "10–22 triệu/tháng",
          desc: "Xem toàn cảnh 10 kỹ năng chuỗi cung ứng, kho vận và xuất nhập khẩu tại cảng Cái Cui và cụm công nghiệp Cần Thơ.",
          mustSkills: [],
          niceSkills: []
        },
        {
          id: "import_export",
          name: "Chuyên Viên Xuất Nhập Khẩu (Import-Export)",
          icon: "📦",
          level: "Fresher – Senior",
          salary: "10–22 triệu/tháng",
          desc: "Lập và kiểm tra bộ chứng từ thương mại quốc tế (B/L, C/O, Inv, P/L), làm việc với hãng tàu và đối tác thu mua nông thủy sản toàn cầu.",
          mustSkills: ["Xuất nhập khẩu", "Tiếng Anh thương mại", "Incoterms 2020", "Nghiệp vụ hải quan"],
          niceSkills: ["Đàm phán & Thương lượng", "SAP/ERP"]
        },
        {
          id: "customs_spec",
          name: "Chuyên Viên Khai Báo Hải Quan & Pháp Chế",
          icon: "📋",
          level: "Junior – Senior",
          salary: "11–24 triệu/tháng",
          desc: "Xác định mã HS hàng hóa chính xác, truyền tờ khai điện tử qua hệ thống VNACCS/VCIS, thực hiện kiểm dịch kiểm tra chuyên ngành và thông quan.",
          mustSkills: ["Nghiệp vụ hải quan", "Incoterms 2020", "Xuất nhập khẩu"],
          niceSkills: ["Tiếng Anh thương mại", "SAP/ERP"]
        },
        {
          id: "warehouse_mgr",
          name: "Quản Lý Kho Bãi & Phân Phối (Warehouse Manager)",
          icon: "🏭",
          level: "Middle – Manager",
          salary: "12–25 triệu/tháng",
          desc: "Quản trị hệ thống kho tổng, sơ đồ luân chuyển FIFO/LIFO, kiểm soát tồn kho qua phần mềm WMS và hạn chế thất thoát hàng hóa.",
          mustSkills: ["Quản lý kho hàng", "SAP/ERP", "Data Analysis"],
          niceSkills: ["Quản lý chuỗi cung ứng", "Đàm phán & Thương lượng"]
        },
        {
          id: "supply_chain_mgr",
          name: "Quản Lý Chuỗi Cung Ứng (Supply Chain Specialist)",
          icon: "🌐",
          level: "Middle – Director",
          salary: "18–35 triệu/tháng",
          desc: "Dự báo cung cầu vật tư, hoạch định kế hoạch thu gom nông sản miền Tây, đồng bộ hóa chuỗi lạnh và tối ưu chi phí vận chuyển liên tỉnh.",
          mustSkills: ["Quản lý chuỗi cung ứng", "SAP/ERP", "Data Analysis", "Tiếng Anh thương mại"],
          niceSkills: ["Đàm phán & Thương lượng", "Quản lý kho hàng"]
        },
        {
          id: "freight_forwarder",
          name: "Điều Phối Giao Nhận Quốc Tế (Freight Forwarder)",
          icon: "🚢",
          level: "Fresher – Senior",
          salary: "10–24 triệu/tháng",
          desc: "Book cước container đường biển/đường sông, làm việc với hãng tàu tại Cần Thơ & Cát Lái, giám sát hành trình giao hàng đa phương thức.",
          mustSkills: ["Freight Forwarding", "Tiếng Anh thương mại", "Đàm phán & Thương lượng", "Incoterms 2020"],
          niceSkills: ["Xuất nhập khẩu"]
        }
      ],

      economics: [
        {
          id: "all",
          name: "Tất Cả Chức Vụ Trong Ngành",
          icon: "🌐",
          level: "Toàn ngành",
          salary: "10–25 triệu/tháng",
          desc: "Xem toàn cảnh 10 kỹ năng phân tích tài chính, kế toán kiểm toán và kinh doanh số trong doanh nghiệp tại Cần Thơ.",
          mustSkills: [],
          niceSkills: []
        },
        {
          id: "chief_acc",
          name: "Kế Toán Tổng Hợp & Thuế",
          icon: "📒",
          level: "Junior – Senior",
          salary: "10–22 triệu/tháng",
          desc: "Thực hiện định khoản kế toán, lập báo cáo tài chính năm, kê khai thuế VAT/CIT/PIT, quyết toán thuế và sử dụng thành thạo phần mềm MISA/FAST.",
          mustSkills: ["Kế toán – MISA", "Excel nâng cao", "Thuế – Pháp luật"],
          niceSkills: ["Phân tích tài chính"]
        },
        {
          id: "fin_analyst",
          name: "Chuyên Viên Phân Tích Tài Chính & Đầu Tư",
          icon: "📈",
          level: "Middle – Lead",
          salary: "15–35 triệu/tháng",
          desc: "Mô hình hóa dòng tiền, định giá doanh nghiệp/dự án, phân tích báo cáo tài chính hợp nhất và tư vấn cơ cấu vốn tối ưu.",
          mustSkills: ["Phân tích tài chính", "Data Visualization", "Python cho tài chính", "Quản trị rủi ro"],
          niceSkills: ["Excel nâng cao"]
        },
        {
          id: "internal_auditor",
          name: "Kiểm Toán Viên Nội Bộ (Internal Auditor)",
          icon: "🛡️",
          level: "Middle – Senior",
          salary: "14–30 triệu/tháng",
          desc: "Đánh giá tính hiệu lực của hệ thống kiểm soát nội bộ, kiểm tra việc tuân thủ pháp luật thuế và phòng ngừa rủi ro gian lận tài chính.",
          mustSkills: ["Quản trị rủi ro", "Kế toán – MISA", "Phân tích tài chính", "Thuế – Pháp luật"],
          niceSkills: ["Excel nâng cao"]
        },
        {
          id: "digital_marketer",
          name: "Chuyên Viên Digital Marketing & Tăng Trưởng",
          icon: "📣",
          level: "Junior – Lead",
          salary: "12–28 triệu/tháng",
          desc: "Triển khai chiến dịch quảng cáo số đa nền tảng (Google, Meta, TikTok), quản lý phễu chuyển đổi CRM và đo lường ROI tăng trưởng doanh số.",
          mustSkills: ["Digital Marketing", "Data Visualization", "Nghiên cứu thị trường", "CRM & Sales"],
          niceSkills: ["Excel nâng cao"]
        },
        {
          id: "market_research",
          name: "Chuyên Viên Nghiên Cứu Thị Trường & Data BA",
          icon: "🔍",
          level: "Fresher – Senior",
          salary: "12–26 triệu/tháng",
          desc: "Thiết kế bảng khảo sát khách hàng, phân tích đối thủ cạnh tranh, tổng hợp dữ liệu hành vi người tiêu dùng và lập báo cáo xu hướng ngành.",
          mustSkills: ["Nghiên cứu thị trường", "Data Visualization", "Excel nâng cao", "Python cho tài chính"],
          niceSkills: ["Digital Marketing"]
        }
      ],

      agriculture: [
        {
          id: "all",
          name: "Tất Cả Chức Vụ Trong Ngành",
          icon: "🌐",
          level: "Toàn ngành",
          salary: "8–15 triệu/tháng",
          desc: "Xem toàn cảnh 10 kỹ năng đổi mới nông nghiệp công nghệ cao, chuỗi giá trị nông sản và tiêu chuẩn chất lượng tại ĐBSCL.",
          mustSkills: [],
          niceSkills: []
        },
        {
          id: "agtech_eng",
          name: "Kỹ Sư Nông Nghiệp Thông Minh & IoT",
          icon: "🌾",
          level: "Junior – Senior",
          salary: "12–25 triệu/tháng",
          desc: "Thiết lập hệ thống tưới nhỏ giọt tự động, cảm biến vi khí hậu, thiết bị bay không người lái (Drone) phun thuốc và nhà màng thông minh.",
          mustSkills: ["Công nghệ nông nghiệp", "Drone & IoT", "GIS & Bản đồ nông nghiệp"],
          niceSkills: ["Quản lý trang trại"]
        },
        {
          id: "agri_export",
          name: "Chuyên Viên Xuất Khẩu Nông Thủy Sản",
          icon: "✈️",
          level: "Junior – Senior",
          salary: "12–28 triệu/tháng",
          desc: "Kết nối thị trường xuất khẩu gạo, trái cây nhiệt đới, cá tra ra quốc tế, đáp ứng rào cản kỹ thuật kiểm dịch thực vật SPS/TBT.",
          mustSkills: ["Xuất khẩu nông sản", "Logistics nông sản", "Chế biến thực phẩm"],
          niceSkills: ["Bảo vệ thực vật", "Tài chính nông nghiệp"]
        },
        {
          id: "farm_manager",
          name: "Quản Lý Nông Trường & Chuỗi Canh Tác",
          icon: "🚜",
          level: "Middle – Manager",
          salary: "14–30 triệu/tháng",
          desc: "Tổ chức sản xuất nông nghiệp quy mô lớn theo chuẩn VietGAP/GlobalGAP, ghi chép nhật ký điện tử và kiểm soát chi phí vụ mùa.",
          mustSkills: ["Quản lý trang trại", "Tài chính nông nghiệp", "Bảo vệ thực vật"],
          niceSkills: ["Công nghệ nông nghiệp", "Logistics nông sản"]
        },
        {
          id: "qa_food_safety",
          name: "Kỹ Sư Quản Lý Chất Lượng & HACCP Nông Sản",
          icon: "🧪",
          level: "Fresher – Senior",
          salary: "10–22 triệu/tháng",
          desc: "Kiểm tra mẫu vi sinh, dư lượng thuốc bảo vệ thực vật, xây dựng hệ thống quản lý an toàn thực phẩm HACCP/ISO 22000 tại nhà máy chế biến.",
          mustSkills: ["Chế biến thực phẩm", "Bảo vệ thực vật", "Nuôi trồng thủy sản"],
          niceSkills: ["Xuất khẩu nông sản"]
        }
      ]
    };

    // ══════════════════════════════════════════════════════
    //  BẢNG TRA CỨU KHÓA HỌC CHUẨN XÁC VỚI LINK THẬT (DIRECT LINKS)
    // ══════════════════════════════════════════════════════
    const SKILL_COURSES_CATALOG = {
      // IT
      "Python": [
        { title: "Python for Everybody Specialization", provider: "Coursera × University of Michigan", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tháng (3h/tuần)", price: "Miễn phí (Audit)", rating: 4.8, students: "1.4M+", url: "https://www.coursera.org/specializations/python" },
        { title: "Complete Python Bootcamp: Go from zero to hero", provider: "Udemy × Jose Portilla", platform: "Udemy", badgeCls: "platform-udemy", duration: "22 giờ video", price: "249.000đ", rating: 4.9, students: "1.9M+", url: "https://www.udemy.com/course/complete-python-bootcamp/" },
        { title: "Scientific Computing with Python", provider: "freeCodeCamp", platform: "freeCodeCamp", badgeCls: "platform-other", duration: "300 giờ thực hành", price: "Miễn phí 100%", rating: 4.9, students: "800K+", url: "https://www.freecodecamp.org/learn/scientific-computing-with-python/" }
      ],
      "Machine Learning": [
        { title: "Machine Learning Specialization by Andrew Ng", provider: "Coursera × DeepLearning.AI", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tháng", price: "Miễn phí (Audit)", rating: 4.9, students: "950K+", url: "https://www.coursera.org/specializations/machine-learning-introduction" },
        { title: "Machine Learning Crash Course with TensorFlow", provider: "Google Developers", platform: "Google", badgeCls: "platform-google", duration: "15 giờ", price: "Miễn phí", rating: 4.8, students: "500K+", url: "https://developers.google.com/machine-learning/crash-course" }
      ],
      "Data Analysis": [
        { title: "Google Data Analytics Professional Certificate", provider: "Coursera × Google", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tháng (10h/tuần)", price: "Miễn phí (Audit)", rating: 4.8, students: "2.1M+", url: "https://www.coursera.org/professional-certificates/google-data-analytics" },
        { title: "Data Analyst with Python Career Track", provider: "DataCamp", platform: "DataCamp", badgeCls: "platform-other", duration: "64 giờ", price: "Có học bổng", rating: 4.8, students: "350K+", url: "https://www.datacamp.com/tracks/data-analyst-with-python" }
      ],
      "ReactJS": [
        { title: "React – The Complete Guide (incl. React Router, Redux)", provider: "Udemy × Maximilian Schwarzmüller", platform: "Udemy", badgeCls: "platform-udemy", duration: "48 giờ video", price: "299.000đ", rating: 4.9, students: "850K+", url: "https://www.udemy.com/course/react-the-complete-guide-incl-redux/" },
        { title: "Front-End Development with React", provider: "Coursera × Meta", platform: "Coursera", badgeCls: "platform-coursera", duration: "5 tuần", price: "Miễn phí (Audit)", rating: 4.8, students: "320K+", url: "https://www.coursera.org/learn/front-end-development" }
      ],
      "Docker & DevOps": [
        { title: "Docker Mastery: with Kubernetes +Swarm from a Docker Captain", provider: "Udemy × Bret Fisher", platform: "Udemy", badgeCls: "platform-udemy", duration: "21 giờ", price: "249.000đ", rating: 4.9, students: "380K+", url: "https://www.udemy.com/course/docker-mastery/" },
        { title: "Introduction to DevOps and Site Reliability Engineering", provider: "edX × The Linux Foundation", platform: "edX", badgeCls: "platform-edx", duration: "10 tuần", price: "Miễn phí", rating: 4.7, students: "120K+", url: "https://www.edx.org/learn/devops" }
      ],
      "SQL & Database": [
        { title: "SQL for Data Science", provider: "Coursera × University of California, Davis", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "650K+", url: "https://www.coursera.org/learn/sql-for-data-science" },
        { title: "The Complete SQL Bootcamp: Go from Zero to Hero", provider: "Udemy × Jose Portilla", platform: "Udemy", badgeCls: "platform-udemy", duration: "9 giờ", price: "199.000đ", rating: 4.8, students: "750K+", url: "https://www.udemy.com/course/the-complete-sql-bootcamp/" }
      ],
      "Git & CI/CD": [
        { title: "The Git & GitHub Bootcamp", provider: "Udemy × Colt Steele", platform: "Udemy", badgeCls: "platform-udemy", duration: "17 giờ", price: "199.000đ", rating: 4.8, students: "220K+", url: "https://www.udemy.com/course/git-and-github-bootcamp/" },
        { title: "Automate your workflow with GitHub Actions", provider: "GitHub Learning Official", platform: "GitHub", badgeCls: "platform-other", duration: "4 giờ", price: "Miễn phí", rating: 4.8, students: "150K+", url: "https://docs.github.com/en/actions" }
      ],
      "Cloud (AWS/GCP)": [
        { title: "AWS Cloud Practitioner Essentials", provider: "Amazon Web Services Training", platform: "AWS", badgeCls: "platform-other", duration: "6 giờ", price: "Miễn phí", rating: 4.8, students: "900K+", url: "https://aws.amazon.com/training/digital/aws-cloud-practitioner-essentials/" },
        { title: "Google Cloud Fundamentals: Core Infrastructure", provider: "Coursera × Google Cloud", platform: "Coursera", badgeCls: "platform-coursera", duration: "12 giờ", price: "Miễn phí", rating: 4.7, students: "400K+", url: "https://www.coursera.org/learn/gcp-fundamentals" }
      ],
      "Cybersecurity": [
        { title: "Google Cybersecurity Professional Certificate", provider: "Coursera × Google", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tháng", price: "Miễn phí (Audit)", rating: 4.8, students: "500K+", url: "https://www.coursera.org/professional-certificates/google-cybersecurity" },
        { title: "The Complete Cyber Security Course: Hackers Exposed!", provider: "Udemy × Nathan House", platform: "Udemy", badgeCls: "platform-udemy", duration: "12 giờ", price: "249.000đ", rating: 4.8, students: "310K+", url: "https://www.udemy.com/course/the-complete-internet-security-privacy-course-volume-1/" }
      ],
      "Kubernetes": [
        { title: "Kubernetes for the Absolute Beginners – Hands-on", provider: "Udemy × Mumshad Mannambeth (KodeKloud)", platform: "Udemy", badgeCls: "platform-udemy", duration: "6 giờ", price: "249.000đ", rating: 4.8, students: "320K+", url: "https://www.udemy.com/course/learn-kubernetes/" },
        { title: "Architecting with Google Kubernetes Engine Specialization", provider: "Coursera × Google Cloud", platform: "Coursera", badgeCls: "platform-coursera", duration: "1 tháng", price: "Miễn phí (Audit)", rating: 4.8, students: "110K+", url: "https://www.coursera.org/specializations/architecting-google-kubernetes-engine" }
      ],
      "Terraform / IaC": [
        { title: "HashiCorp Certified: Terraform Associate 2026", provider: "Udemy × Zeal Vora", platform: "Udemy", badgeCls: "platform-udemy", duration: "11.5 giờ", price: "249.000đ", rating: 4.8, students: "180K+", url: "https://www.udemy.com/course/terraform-beginner-to-advanced/" },
        { title: "Automating Infrastructure on AWS with Terraform", provider: "Coursera × AWS Partner", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "65K+", url: "https://www.coursera.org/learn/automating-infrastructure-with-terraform" }
      ],
      "Monitoring (Prometheus)": [
        { title: "Prometheus Certified Associate (PCA) & Grafana Masterclass", provider: "Udemy × DevOps Master", platform: "Udemy", badgeCls: "platform-udemy", duration: "8 giờ thực hành", price: "199.000đ", rating: 4.8, students: "45K+", url: "https://www.udemy.com/course/prometheus-course/" },
        { title: "Site Reliability Engineering: Measuring and Managing Reliability", provider: "Coursera × Google Cloud", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "140K+", url: "https://www.coursera.org/learn/site-reliability-engineering-slos" }
      ],
      "Linux": [
        { title: "Linux Administration Bootcamp: Go from Beginner to Advanced", provider: "Udemy × Jason Cannon", platform: "Udemy", badgeCls: "platform-udemy", duration: "8.5 giờ video", price: "249.000đ", rating: 4.7, students: "280K+", url: "https://www.udemy.com/course/linux-administration-bootcamp/" },
        { title: "Fundamentals of Red Hat Enterprise Linux", provider: "Coursera × Red Hat", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "90K+", url: "https://www.coursera.org/learn/fundamentals-red-hat-enterprise-linux" }
      ],
      "SQL": [
        { title: "The Complete SQL Bootcamp: Go from Zero to Hero", provider: "Udemy × Jose Portilla", platform: "Udemy", badgeCls: "platform-udemy", duration: "9 giờ", price: "199.000đ", rating: 4.8, students: "750K+", url: "https://www.udemy.com/course/the-complete-sql-bootcamp/" },
        { title: "SQL for Data Science", provider: "Coursera × UC Davis", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "650K+", url: "https://www.coursera.org/learn/sql-for-data-science" }
      ],
      "Tiếng Anh": [
        { title: "English for Career Development & Technical Communication", provider: "Coursera × University of Pennsylvania", platform: "Coursera", badgeCls: "platform-coursera", duration: "5 tuần", price: "Miễn phí (Audit)", rating: 4.8, students: "1.2M+", url: "https://www.coursera.org/learn/careerdevelopment" },
        { title: "English for Tech: Workplace Communication", provider: "British Council LearnEnglish", platform: "British Council", badgeCls: "platform-other", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "190K+", url: "https://learnenglish.britishcouncil.org/" }
      ],
      "Giải quyết vấn đề": [
        { title: "Creative Problem Solving and Critical Thinking", provider: "Coursera × University of Minnesota", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "210K+", url: "https://www.coursera.org/learn/problem-solving" },
        { title: "Critical Thinking & Problem Solving for Engineers", provider: "edX × MIT", platform: "edX", badgeCls: "platform-edx", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "85K+", url: "https://www.edx.org" }
      ],
      "Mạng máy tính": [
        { title: "The Bits and Bytes of Networking", provider: "Coursera × Google", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "980K+", url: "https://www.coursera.org/learn/computer-networking" },
        { title: "Computer Networks and Network Security", provider: "edX × University of Washington", platform: "edX", badgeCls: "platform-edx", duration: "5 tuần", price: "Miễn phí", rating: 4.7, students: "120K+", url: "https://www.edx.org" }
      ],
      "Làm việc nhóm": [
        { title: "Teamwork Skills: Working in High-Performance Teams", provider: "Coursera × University of Colorado Boulder", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "150K+", url: "https://www.coursera.org/learn/teamwork-skills" }
      ],
      "AI Ethics": [
        { title: "Data Science Ethics", provider: "edX × University of Michigan", platform: "edX", badgeCls: "platform-edx", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "80K+", url: "https://www.edx.org/learn/data-ethics/university-of-michigan-data-science-ethics" },
        { title: "AI Ethics: Global Perspectives", provider: "Coursera × UNESCO", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "45K+", url: "https://www.coursera.org/learn/ai-ethics" }
      ],

      // DU LỊCH & KHÁCH SẠN
      "Tiếng Anh Du lịch": [
        { title: "English for Tourism & Hospitality Management", provider: "British Council LearnEnglish", platform: "British Council", badgeCls: "platform-other", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "250K+", url: "https://learnenglish.britishcouncil.org/" },
        { title: "English for Career Development", provider: "Coursera × University of Pennsylvania", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "1.2M+", url: "https://www.coursera.org/learn/careerdevelopment" }
      ],
      "Hướng dẫn du lịch": [
        { title: "Khóa Đào Tạo Nghiệp Vụ Hướng Dẫn Viên Du Lịch Quốc Tế & Nội Địa", provider: "Trường CĐ Du Lịch Saigontourist", platform: "Saigontourist", badgeCls: "platform-pace", duration: "2 tháng (Thực hành)", price: "2.500.000đ", rating: 4.9, students: "12K+", url: "https://saigontourist.edu.vn/khoa-hoc-nghiep-vu-huong-dan-vien-du-lich/" },
        { title: "Tourism and Travel Management", provider: "edX × University of Queensland", platform: "edX", badgeCls: "platform-edx", duration: "7 tuần", price: "Miễn phí", rating: 4.7, students: "65K+", url: "https://www.edx.org/learn/hospitality-management" }
      ],
      "Quản lý khách sạn": [
        { title: "Hotel Management & Operations Specialization", provider: "edX × Cornell University", platform: "edX", badgeCls: "platform-edx", duration: "3 tháng", price: "Miễn phí (Audit)", rating: 4.8, students: "140K+", url: "https://www.edx.org/learn/hospitality-management" },
        { title: "Hospitality Management: Introduction to Management in the Hospitality Industry", provider: "Coursera × University of North Texas", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "90K+", url: "https://www.coursera.org/learn/hospitality-management" }
      ],
      "Chăm sóc khách hàng": [
        { title: "Customer Service Excellence & Communication Skills", provider: "Coursera × Zendesk", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "180K+", url: "https://www.coursera.org/learn/customer-service-fundamentals" },
        { title: "Kỹ Năng Phục Vụ Khách Hàng Chuẩn Quốc Tế", provider: "Viện Quản Trị PACE", platform: "PACE", badgeCls: "platform-pace", duration: "2 tuần", price: "1.500.000đ", rating: 4.9, students: "15K+", url: "https://www.pace.edu.vn/chuong-trinh-dao-tao/ky-nang-cham-soc-khach-hang" }
      ],
      "Tiếng Trung HSK": [
        { title: "HSK Level 4 Preparation Course", provider: "Coursera × Peking University", platform: "Coursera", badgeCls: "platform-coursera", duration: "10 tuần", price: "Miễn phí", rating: 4.8, students: "310K+", url: "https://www.coursera.org/learn/hsk-4" },
        { title: "Chinese for HSK 3 & 4 (Giao tiếp du lịch & đàm phán)", provider: "Coursera × Shanghai Jiao Tong University", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "150K+", url: "https://www.coursera.org/learn/chineseforbeginners" }
      ],
      "Digital Marketing": [
        { title: "Google Digital Marketing & E-commerce Professional Certificate", provider: "Google Skillshop", platform: "Google", badgeCls: "platform-google", duration: "3 tháng", price: "Miễn phí", rating: 4.9, students: "1.8M+", url: "https://skillshop.exceedlms.com/" },
        { title: "The Complete Digital Marketing Course – 12 Courses in 1", provider: "Udemy × Rob Percival", platform: "Udemy", badgeCls: "platform-udemy", duration: "23 giờ", price: "299.000đ", rating: 4.8, students: "720K+", url: "https://www.udemy.com/course/learn-digital-marketing-course/" }
      ],
      "Lên kế hoạch tour": [
        { title: "Nghiệp Vụ Điều Hành & Thiết Kế Tour Du Lịch Sinh Thái ĐBSCL", provider: "Trung Tâm Bồi Dưỡng ĐH Cần Thơ", platform: "CTU Edu", badgeCls: "platform-pace", duration: "4 tuần", price: "1.800.000đ", rating: 4.8, students: "6K+", url: "https://ctu.edu.vn" },
        { title: "Sustainable Tourism – Destination Management", provider: "edX × Wageningen University", platform: "edX", badgeCls: "platform-edx", duration: "5 tuần", price: "Miễn phí", rating: 4.7, students: "45K+", url: "https://www.edx.org/learn/tourism" }
      ],
      "Revenue Management": [
        { title: "Hotel Distribution & Revenue Management", provider: "Coursera × ESSEC Business School", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "75K+", url: "https://www.coursera.org/learn/hotel-distribution" },
        { title: "Pricing and Revenue Management", provider: "edX × MIT", platform: "edX", badgeCls: "platform-edx", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "35K+", url: "https://www.edx.org/learn/revenue-management" }
      ],
      "F&B Management": [
        { title: "Food & Beverage Management Specialization", provider: "edX × Bocconi University", platform: "edX", badgeCls: "platform-edx", duration: "5 tuần", price: "Miễn phí", rating: 4.8, students: "110K+", url: "https://www.edx.org/learn/hospitality-management" },
        { title: "Quản Trị Nhà Hàng & Tiệc F&B Chuyên Nghiệp", provider: "Trường Saigontourist", platform: "Saigontourist", badgeCls: "platform-pace", duration: "6 tuần", price: "2.200.000đ", rating: 4.8, students: "8K+", url: "https://saigontourist.edu.vn" }
      ],
      "Nghiệp vụ lễ tân": [
        { title: "Front Office Operations in Hospitality", provider: "Coursera × AHLEI Partner", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "50K+", url: "https://www.coursera.org/learn/hospitality-management" },
        { title: "Nghiệp Vụ Lễ Tân Khách Sạn Cao Cấp", provider: "Trường Du Lịch Cần Thơ", platform: "Saigontourist", badgeCls: "platform-pace", duration: "3 tuần", price: "1.200.000đ", rating: 4.8, students: "5K+", url: "https://saigontourist.edu.vn" }
      ],

      // LOGISTICS & XNK
      "Quản lý chuỗi cung ứng": [
        { title: "Supply Chain Principles & Global Logistics", provider: "edX × MIT Center for Transportation & Logistics", platform: "edX", badgeCls: "platform-edx", duration: "10 tuần", price: "Miễn phí", rating: 4.9, students: "240K+", url: "https://www.edx.org/learn/supply-chain-management" },
        { title: "Supply Chain Management Specialization", provider: "Coursera × Rutgers University", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tháng", price: "Miễn phí (Audit)", rating: 4.8, students: "180K+", url: "https://www.coursera.org/specializations/supply-chain-management" }
      ],
      "Tiếng Anh thương mại": [
        { title: "Business English for Global Trade & Logistics", provider: "British Council", platform: "British Council", badgeCls: "platform-other", duration: "8 tuần", price: "Miễn phí", rating: 4.8, students: "350K+", url: "https://learnenglish.britishcouncil.org/" },
        { title: "Business English Communication Skills Specialization", provider: "Coursera × University of Washington", platform: "Coursera", badgeCls: "platform-coursera", duration: "5 tháng", price: "Miễn phí (Audit)", rating: 4.7, students: "420K+", url: "https://www.coursera.org/specializations/business-english" }
      ],
      "SAP/ERP": [
        { title: "SAP S/4HANA Supply Chain & Logistics Overview", provider: "SAP Learning Official Portal", platform: "SAP", badgeCls: "platform-other", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "190K+", url: "https://learning.sap.com/" },
        { title: "SAP ERP: Logistics Execution & Warehouse", provider: "Udemy × SAP Certified Trainer", platform: "Udemy", badgeCls: "platform-udemy", duration: "14 giờ", price: "299.000đ", rating: 4.7, students: "65K+", url: "https://www.udemy.com/topic/sap/" }
      ],
      "Xuất nhập khẩu": [
        { title: "Khóa Học Nghiệp Vụ Xuất Nhập Khẩu Thực Chiến ĐBSCL", provider: "VCCI Chi Nhánh Cần Thơ", platform: "VCCI", badgeCls: "platform-vcci", duration: "6 tuần", price: "2.200.000đ", rating: 4.9, students: "10K+", url: "https://vccicantho.com.vn" },
        { title: "International Trade Operations and Documentation", provider: "edX × International Trade Centre (ITC)", platform: "edX", badgeCls: "platform-edx", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "80K+", url: "https://www.edx.org/learn/international-trade" }
      ],
      "Quản lý kho hàng": [
        { title: "Warehouse Management & Inventory Control Systems", provider: "edX × Delft University of Technology", platform: "edX", badgeCls: "platform-edx", duration: "6 tuần", price: "Miễn phí", rating: 4.7, students: "95K+", url: "https://www.edx.org/learn/supply-chain-management" },
        { title: "Operations & Inventory Management in Logistics", provider: "Coursera × University of Illinois", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "130K+", url: "https://www.coursera.org/learn/operations-management" }
      ],
      "Nghiệp vụ hải quan": [
        { title: "Thủ Tục Hải Quan Điện Tử & Khai Báo VNACCS/VCIS Thực Hành", provider: "VCCI Cần Thơ × Cục Hải Quan", platform: "VCCI", badgeCls: "platform-vcci", duration: "4 tuần", price: "1.500.000đ", rating: 4.9, students: "8K+", url: "https://vccicantho.com.vn" },
        { title: "Customs Compliance & International Trade Law", provider: "World Customs Organization (WCO)", platform: "WCO Academy", badgeCls: "platform-other", duration: "5 tuần", price: "Có chứng chỉ", rating: 4.8, students: "45K+", url: "https://www.wcoomd.org" }
      ],
      "Incoterms 2020": [
        { title: "Incoterms 2020 Masterclass for Trade Professionals", provider: "International Chamber of Commerce (ICC)", platform: "ICC Academy", badgeCls: "platform-other", duration: "2 tuần", price: "Có chứng nhận", rating: 4.9, students: "70K+", url: "https://2go.iccwbo.org/incoterms-2020-english.html" },
        { title: "Incoterms 2020 in Practice for Importers & Exporters", provider: "Udemy", platform: "Udemy", badgeCls: "platform-udemy", duration: "4 giờ", price: "199.000đ", rating: 4.8, students: "35K+", url: "https://www.udemy.com/topic/incoterms/" }
      ],
      "Freight Forwarding": [
        { title: "International Freight Forwarding Operations", provider: "International Air Transport Association (IATA)", platform: "IATA Training", badgeCls: "platform-other", duration: "6 tuần", price: "Có chứng nhận", rating: 4.9, students: "55K+", url: "https://www.iata.org/en/training/subject/cargo/" },
        { title: "Sea Freight & Container Logistics Masterclass", provider: "Coursera", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "60K+", url: "https://www.coursera.org/learn/supply-chain-management" }
      ],
      "Đàm phán & Thương lượng": [
        { title: "Successful Negotiation: Essential Strategies and Skills", provider: "Coursera × University of Michigan", platform: "Coursera", badgeCls: "platform-coursera", duration: "7 tuần", price: "Miễn phí", rating: 4.9, students: "1.6M+", url: "https://www.coursera.org/learn/negotiation" },
        { title: "Kỹ Năng Đàm Phán & Thương Lượng Hợp Đồng Thương Mại", provider: "Viện Quản Trị PACE", platform: "PACE", badgeCls: "platform-pace", duration: "2 tuần", price: "1.800.000đ", rating: 4.8, students: "18K+", url: "https://www.pace.edu.vn" }
      ],

      // KINH TẾ & TÀI CHÍNH
      "Phân tích tài chính": [
        { title: "Financial Analysis and Valuation for Decision Making", provider: "Coursera × Wharton School of the University of Pennsylvania", platform: "Coursera", badgeCls: "platform-coursera", duration: "5 tuần", price: "Miễn phí (Audit)", rating: 4.9, students: "380K+", url: "https://www.coursera.org/learn/wharton-finance" },
        { title: "Corporate Finance Fundamentals", provider: "Corporate Finance Institute (CFI)", platform: "CFI", badgeCls: "platform-other", duration: "8 giờ", price: "Miễn phí", rating: 4.8, students: "450K+", url: "https://corporatefinanceinstitute.com/" }
      ],
      "Excel nâng cao": [
        { title: "Microsoft Excel: Data Analysis with Tables and Pivot", provider: "Microsoft Learn Official", platform: "Microsoft Learn", badgeCls: "platform-microsoft", duration: "10 giờ", price: "Miễn phí", rating: 4.8, students: "1.1M+", url: "https://learn.microsoft.com/vi-vn/training/modules/excel-analyze-data/" },
        { title: "Excel Skills for Business: Advanced", provider: "Coursera × Macquarie University", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tuần", price: "Miễn phí", rating: 4.9, students: "420K+", url: "https://www.coursera.org/learn/advanced-excel" }
      ],
      "Kế toán – MISA": [
        { title: "Khóa Học Kế Toán Doanh Nghiệp & Thực Hành Phần Mềm MISA SME", provider: "Học Viện MISA Academy", platform: "MISA", badgeCls: "platform-other", duration: "4 tuần", price: "800.000đ", rating: 4.8, students: "35K+", url: "https://amis.misa.vn/" },
        { title: "Kế Toán Thực Hành Chuyên Sâu Doanh Nghiệp Sản Xuất", provider: "Hội Kế Toán Cần Thơ", platform: "VCAA", badgeCls: "platform-pace", duration: "6 tuần", price: "2.000.000đ", rating: 4.9, students: "9K+", url: "https://vcaa.edu.vn" }
      ],
      "Data Visualization": [
        { title: "Data Visualization with Microsoft Power BI", provider: "Microsoft Learn Official Track", platform: "Microsoft Learn", badgeCls: "platform-microsoft", duration: "12 giờ", price: "Miễn phí", rating: 4.8, students: "850K+", url: "https://learn.microsoft.com/vi-vn/training/powerplatform/power-bi" },
        { title: "Tableau for Data Science: From Zero to Hero", provider: "Udemy × Kirill Eremenko", platform: "Udemy", badgeCls: "platform-udemy", duration: "10 giờ", price: "249.000đ", rating: 4.8, students: "450K+", url: "https://www.udemy.com/course/tableau10/" }
      ],
      "Nghiên cứu thị trường": [
        { title: "Market Research and Consumer Behavior", provider: "Coursera × IE Business School", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "120K+", url: "https://www.coursera.org/learn/market-research" },
        { title: "Quantitative and Qualitative Research for Business Decisions", provider: "edX × Columbia University", platform: "edX", badgeCls: "platform-edx", duration: "6 tuần", price: "Miễn phí", rating: 4.7, students: "65K+", url: "https://www.edx.org/learn/market-research" }
      ],
      "Quản trị rủi ro": [
        { title: "Financial Risk Management Overview", provider: "Coursera × EDHEC Business School", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "90K+", url: "https://www.coursera.org/learn/financial-risk-management-overview" },
        { title: "Enterprise Risk Management: Enterprise-wide Frameworks", provider: "edX × Babson College", platform: "edX", badgeCls: "platform-edx", duration: "5 tuần", price: "Miễn phí", rating: 4.8, students: "55K+", url: "https://www.edx.org/learn/risk-management" }
      ],
      "Python cho tài chính": [
        { title: "Python and Statistics for Financial Analysis", provider: "Coursera × HKUST", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "190K+", url: "https://www.coursera.org/learn/python-for-finance" },
        { title: "Python for Financial Analysis and Algorithmic Trading", provider: "Udemy × Jose Portilla", platform: "Udemy", badgeCls: "platform-udemy", duration: "17 giờ", price: "299.000đ", rating: 4.8, students: "180K+", url: "https://www.udemy.com/course/python-for-finance-and-algorithmic-trading/" }
      ],
      "Thuế – Pháp luật": [
        { title: "Chính Sách Thuế & Quyết Toán Thuế Doanh Nghiệp Thực Chiến", provider: "Hội Kế Toán & Kiểm Toán Việt Nam (VAA)", platform: "VAA", badgeCls: "platform-pace", duration: "3 tuần", price: "1.200.000đ", rating: 4.8, students: "20K+", url: "https://vcaa.edu.vn" },
        { title: "Corporate & Commercial Law in Emerging Markets", provider: "edX × University of London", platform: "edX", badgeCls: "platform-edx", duration: "6 tuần", price: "Miễn phí", rating: 4.7, students: "45K+", url: "https://www.edx.org/learn/corporate-law" }
      ],
      "CRM & Sales": [
        { title: "Salesforce CRM Fundamentals & Lead Management", provider: "Salesforce Trailhead Official", platform: "Salesforce", badgeCls: "platform-other", duration: "15 giờ", price: "Miễn phí", rating: 4.9, students: "1.2M+", url: "https://trailhead.salesforce.com/" },
        { title: "Inbound Sales Certification", provider: "HubSpot Academy", platform: "HubSpot", badgeCls: "platform-other", duration: "4 giờ", price: "Miễn phí", rating: 4.9, students: "650K+", url: "https://academy.hubspot.com/courses/inbound-sales" }
      ],

      // NÔNG NGHIỆP CÔNG NGHỆ CAO
      "Công nghệ nông nghiệp": [
        { title: "Precision Agriculture Technologies and Data Management", provider: "Coursera × Pennsylvania State University", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "85K+", url: "https://www.coursera.org/learn/precision-agriculture" },
        { title: "Smart Agriculture & IoT Applications in Crop Production", provider: "edX × Wageningen University", platform: "edX", badgeCls: "platform-edx", duration: "7 tuần", price: "Miễn phí", rating: 4.8, students: "60K+", url: "https://www.edx.org/learn/agriculture" }
      ],
      "Drone & IoT": [
        { title: "IoT and Embedded Systems for Agricultural Monitoring", provider: "Microsoft Learn Official IoT Path", platform: "Microsoft Learn", badgeCls: "platform-microsoft", duration: "8 giờ", price: "Miễn phí", rating: 4.8, students: "140K+", url: "https://learn.microsoft.com/vi-vn/training/paths/introduction-iot-edge/" },
        { title: "Drones in Agriculture: Mapping, Spraying and Plant Health", provider: "Udemy × Drone Deploy Certified", platform: "Udemy", badgeCls: "platform-udemy", duration: "6 giờ", price: "199.000đ", rating: 4.7, students: "25K+", url: "https://www.udemy.com/topic/drones/" }
      ],
      "GIS & Bản đồ nông nghiệp": [
        { title: "QGIS for Agriculture and Forestry Mapping", provider: "QGIS Official Training Project", platform: "QGIS", badgeCls: "platform-other", duration: "5 tuần", price: "Miễn phí", rating: 4.8, students: "90K+", url: "https://www.qgis.org/en/site/forusers/trainingmaterial/index.html" },
        { title: "Geographic Information Systems (GIS) Specialization", provider: "Coursera × UC Davis", platform: "Coursera", badgeCls: "platform-coursera", duration: "5 tháng", price: "Miễn phí (Audit)", rating: 4.8, students: "110K+", url: "https://www.coursera.org/specializations/gis" }
      ],
      "Chế biến thực phẩm": [
        { title: "HACCP & ISO 22000 Food Safety Management Standards", provider: "HACCP Official Academy", platform: "HACCP", badgeCls: "platform-other", duration: "3 tuần", price: "1.600.000đ", rating: 4.9, students: "40K+", url: "https://www.haccp.com/" },
        { title: "Food Safety & Quality Control in Agro-processing", provider: "FAO E-learning Academy", platform: "FAO", badgeCls: "platform-other", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "75K+", url: "https://www.fao.org/e-learning/en" }
      ],
      "Xuất khẩu nông sản": [
        { title: "Quy Chuẩn Xuất Khẩu Nông Thủy Sản Sang EU, Mỹ & Trung Quốc", provider: "VCCI Cần Thơ × Cục Xuất Nhập Khẩu", platform: "VCCI", badgeCls: "platform-vcci", duration: "4 tuần", price: "1.600.000đ", rating: 4.9, students: "12K+", url: "https://vccicantho.com.vn" },
        { title: "Standards and Quality in Global Agricultural Value Chains", provider: "edX × Wageningen University", platform: "edX", badgeCls: "platform-edx", duration: "6 tuần", price: "Miễn phí", rating: 4.7, students: "45K+", url: "https://www.edx.org/learn/food-security" }
      ],
      "Quản lý trang trại": [
        { title: "Farm Systems & Sustainable Farm Management Practices", provider: "FAO Agriculture Systems Academy", platform: "FAO", badgeCls: "platform-other", duration: "5 tuần", price: "Miễn phí", rating: 4.8, students: "65K+", url: "https://www.fao.org/farm-systems/en/" },
        { title: "VietGAP / GlobalGAP Farm Certification & Operations", provider: "ĐH Nông Lâm TP.HCM × ĐH Cần Thơ", platform: "CTU Edu", badgeCls: "platform-pace", duration: "4 tuần", price: "1.800.000đ", rating: 4.8, students: "14K+", url: "https://ctu.edu.vn" }
      ],
      "Bảo vệ thực vật": [
        { title: "Integrated Pest Management (IPM) & Biological Control", provider: "Cornell University Online Extension", platform: "Cornell", badgeCls: "platform-other", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "50K+", url: "https://cals.cornell.edu" },
        { title: "An Toàn Dư Lượng Thuốc BVTV Theo Chuẩn Quốc Tế", provider: "Viện Cây Ăn Quả Miền Nam (SOFRI)", platform: "SOFRI", badgeCls: "platform-pace", duration: "3 tuần", price: "1.200.000đ", rating: 4.9, students: "8K+", url: "https://ctu.edu.vn" }
      ],
      "Nuôi trồng thủy sản": [
        { title: "Aquaculture & Shrimp Farming Practices in Southeast Asia", provider: "SEAFDEC Aquaculture Department", platform: "SEAFDEC", badgeCls: "platform-other", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "35K+", url: "https://ctu.edu.vn" },
        { title: "Fish Pathology and Water Quality Management", provider: "Coursera", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "20K+", url: "https://www.coursera.org" }
      ],
      "Tài chính nông nghiệp": [
        { title: "Agricultural Finance and Risk Management in Rural Areas", provider: "World Bank / edX", platform: "edX", badgeCls: "platform-edx", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "30K+", url: "https://www.edx.org" }
      ],
      "Logistics nông sản": [
        { title: "Cold Chain Logistics & Post-Harvest Loss Prevention", provider: "Coursera × Wageningen", platform: "Coursera", badgeCls: "platform-coursera", duration: "5 tuần", price: "Miễn phí", rating: 4.8, students: "45K+", url: "https://www.coursera.org/learn/supply-chain-management" }
      ],

      // KỸ NĂNG MỀM CHUNG
      "Giao tiếp (Communication)": [
        { title: "Kỹ Năng Giao Tiếp & Thuyết Trình Chuyên Nghiệp", provider: "Viện Quản Trị PACE", platform: "PACE", badgeCls: "platform-pace", duration: "3 tuần (Thực hành)", price: "1.500.000đ", rating: 4.9, students: "45K+", url: "https://www.pace.edu.vn/chuong-trinh-dao-tao/ky-nang-giao-tiep-hieu-qua" },
        { title: "Improving Communication Skills", provider: "Coursera × Wharton School", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí (Audit)", rating: 4.8, students: "580K+", url: "https://www.coursera.org/learn/wharton-communication-skills" }
      ],
      "Giải quyết vấn đề": [
        { title: "Design Thinking for Problem Solving & Innovation", provider: "IDEO U × Coursera", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.9, students: "290K+", url: "https://www.coursera.org/learn/creative-thinking-techniques" },
        { title: "Problem Solving and Critical Thinking Skills", provider: "edX × Fullbridge", platform: "edX", badgeCls: "platform-edx", duration: "3 tuần", price: "Miễn phí", rating: 4.7, students: "180K+", url: "https://www.edx.org/learn/critical-thinking" }
      ],
      "Tiếng Anh": [
        { title: "IELTS Academic Band 6.5+ Intensive Preparation", provider: "British Council Vietnam", platform: "British Council", badgeCls: "platform-other", duration: "12 tuần", price: "4.500.000đ", rating: 4.9, students: "50K+", url: "https://learnenglish.britishcouncil.org/" },
        { title: "English for Professional Writing & Speaking", provider: "Coursera × University of Washington", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tháng", price: "Miễn phí", rating: 4.8, students: "340K+", url: "https://www.coursera.org/specializations/business-english" }
      ],
      "Làm việc nhóm": [
        { title: "Teamwork Skills: Communicating Effectively in Groups", provider: "Coursera × University of Colorado Boulder", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "210K+", url: "https://www.coursera.org/learn/teamwork-skills" },
        { title: "High-Performance Collaboration: Leadership, Teamwork", provider: "Coursera × Northwestern University", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "160K+", url: "https://www.coursera.org/learn/leadership-collaboration" }
      ],
      "Tư duy phản biện": [
        { title: "Critical Thinking and Problem Solving in Business", provider: "edX × Rochester Institute of Technology (RIT)", platform: "edX", badgeCls: "platform-edx", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "195K+", url: "https://www.edx.org/learn/critical-thinking" },
        { title: "Introduction to Logic and Critical Reasoning", provider: "Coursera × Duke University", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "320K+", url: "https://www.coursera.org/learn/logic-introduction" }
      ],
      "Quản lý thời gian": [
        { title: "Work Smarter, Not Harder: Time Management for Productivity", provider: "Coursera × University of California, Irvine", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.7, students: "620K+", url: "https://www.coursera.org/learn/work-smarter-not-harder" },
        { title: "Getting Things Done (GTD) Productivity Masterclass", provider: "Udemy", platform: "Udemy", badgeCls: "platform-udemy", duration: "5 giờ", price: "199.000đ", rating: 4.8, students: "110K+", url: "https://www.udemy.com/topic/time-management/" }
      ],
      "Sáng tạo": [
        { title: "Ignite Your Everyday Creativity", provider: "Coursera × State University of New York", platform: "Coursera", badgeCls: "platform-coursera", duration: "6 tuần", price: "Miễn phí", rating: 4.8, students: "140K+", url: "https://www.coursera.org/learn/everyday-creativity" },
        { title: "Creative Thinking: Techniques and Tools for Success", provider: "edX × Imperial College London", platform: "edX", badgeCls: "platform-edx", duration: "7 tuần", price: "Miễn phí", rating: 4.8, students: "280K+", url: "https://www.edx.org/learn/creative-thinking" }
      ],
      "Lãnh đạo": [
        { title: "Leadership Principles and Strategic Influence", provider: "Harvard Business School Online", platform: "Harvard", badgeCls: "platform-other", duration: "6 tuần", price: "Có chứng chỉ", rating: 4.9, students: "85K+", url: "https://online.hbs.edu/courses/leadership-principles/" },
        { title: "Inspiring and Motivating Individuals", provider: "Coursera × University of Michigan", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "220K+", url: "https://www.coursera.org/learn/motivating-people" }
      ],
      "Thích nghi thay đổi": [
        { title: "Adaptability and Resiliency in Modern Workplace", provider: "Coursera × Macquarie University", platform: "Coursera", badgeCls: "platform-coursera", duration: "4 tuần", price: "Miễn phí", rating: 4.8, students: "95K+", url: "https://www.coursera.org/learn/adaptability" },
        { title: "Agile Mindset & Managing Change", provider: "Udemy", platform: "Udemy", badgeCls: "platform-udemy", duration: "6 giờ", price: "199.000đ", rating: 4.7, students: "70K+", url: "https://www.udemy.com/topic/change-management/" }
      ],
      "Dịch vụ khách hàng": [
        { title: "Customer Service Excellence & Retention Strategy", provider: "Coursera × Zendesk", platform: "Coursera", badgeCls: "platform-coursera", duration: "3 tuần", price: "Miễn phí", rating: 4.8, students: "180K+", url: "https://www.coursera.org/learn/customer-service-fundamentals" }
      ]
    };

    let selectedSkills = [];
    let currentIndustry = "IT";
    let currentJobRole = "devops_cloud";
    let currentCourseIndustry = "all";
    let currentCourseSkill = "all";
    let currentCourseSearch = "";
    let overviewChartInst, industryPieInst;
    let softDemandInst, softSupplyInst, softGapInst;
    let indDemandInst, indSupplyInst, indGapInst;

    let workerPage = 1;
    let workerSearchQuery = "";
    let jobPage = 1;
    let jobSearchQuery = "";


    // ══════════════════════════════════════════════════════
    //  NAVIGATION & DUAL LAYOUT ROUTER (TASK 1 - Micro-task 1.3)
    // ══════════════════════════════════════════════════════
    const PAGE_LABELS = {
      dashboard: "Tổng Quan", "employer-ranking": "Nhà Tuyển Dụng", softskills: "Kỹ Năng Mềm Chung",
      industry: "Kỹ Năng Theo Ngành", recommend: "Gợi Ý Nghề & Khóa Học", "candidate-jobs": "Việc Làm & Tuyển Dụng", "cv-upload": "Phân Tích CV (AI Gemini)", cv_upload: "Phân Tích CV (AI Gemini)",
      workers: "Người Lao Động", employers: "Nhà Tuyển Dụng",
      courses: "Khóa Học", admin: "Quản Trị"
    };

