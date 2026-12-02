    function getNormalizedRoute() {
      // Prioritize hash if present (e.g. #/admin or #/jobs), otherwise pathname
      const hash = window.location.hash.replace(/^#/, '');
      if (hash) {
        return hash.startsWith('/') ? hash : '/' + hash;
      }
      return window.location.pathname || '/';
    }

    function navigate(routePath, pushState = true, triggerPageSwitch = true) {
      if (!routePath.startsWith('/')) routePath = '/' + routePath;

      if (pushState) {
        try {
          window.history.pushState({ route: routePath }, '', '#' + routePath);
        } catch(e) {
          window.location.hash = '#' + routePath;
        }
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
      handleRouting(routePath, triggerPageSwitch);
    }

    function updateCandidateNavLinks(path) {
      document.querySelectorAll('.pub-nav-link').forEach(btn => {
        btn.classList.remove('active');
        btn.style.background = 'rgba(255, 255, 255, 0.08)';
        btn.style.color = '#ffffff';
        btn.style.fontWeight = '500';
        btn.style.borderRadius = '9999px';
        btn.style.padding = '6px 14px';
        btn.style.border = '1px solid rgba(255, 255, 255, 0.22)';
        btn.style.boxShadow = 'none';
      });
      let activeId = 'pubNavOverview';
      if (path === '/' || path === '' || path === '/overview' || path.includes('dashboard')) activeId = 'pubNavOverview';
      else if (path.includes('employer-ranking')) activeId = 'pubNavEmployerRanking';
      else if (path.includes('ai-diagnosis') || path.includes('recommend')) activeId = 'pubNavAi';
      else if (path.includes('cv-upload') || path.includes('cv')) activeId = 'pubNavCv';
      else if (path === '/jobs' || path.startsWith('/jobs')) activeId = 'pubNavJobs';
      else if (path.includes('explore-industries') || path.includes('industry')) activeId = 'pubNavOverview';
      else if (path.includes('courses') || path.includes('learning')) activeId = 'pubNavCourses';
      else if (path === '/notifications') activeId = 'pubNavNotifications';
      else if (path.includes('soft-skills') || path.includes('softskills')) activeId = 'pubNavSoft';

      const el = document.getElementById(activeId);
      if (el) {
        el.classList.add('active');
        el.style.background = '#ffffff';
        el.style.color = '#042f2e';
        el.style.fontWeight = '700';
        el.style.border = '1px solid #ffffff';
        el.style.padding = '6px 16px';
        el.style.borderRadius = '9999px';
        el.style.boxShadow = '0 4px 14px rgba(0, 0, 0, 0.18)';
      }
    }

    function normalizeMergedDashboardRoute(path) {
      if (!/^\/(?:admin\/|employer\/)?(?:explore-industries|industry)(?:[/?]|$)/.test(path)) return path;
      return path.startsWith('/admin/') ? '/admin/dashboard' : path.startsWith('/employer/') ? '/employer/dashboard' : '/overview';
    }

    function handleRouting(customPath, triggerPageSwitch = true) {
      let currentPath = customPath || getNormalizedRoute();
      const mergedPath = normalizeMergedDashboardRoute(currentPath);
      if (mergedPath !== currentPath) {
        currentPath = mergedPath;
        window.history.replaceState({route: currentPath}, '', '#' + currentPath);
      }
      
      const userRole = String(currentUser?.role || 'guest').toLowerCase().trim().replace('userrole.', '');
      const isGuest = !currentUser || currentUser.is_guest || userRole === 'guest';

      const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
      const isEmployerRoute = currentPath === '/employer' || currentPath.startsWith('/employer/');
      // Redirect any old /provider route directly to the integrated candidate courses page
      if (currentPath === '/provider' || currentPath.startsWith('/provider/')) {
        navigate('/courses', true, true);
        return;
      }
      const isProviderRoute = false;

      // ── 1. GUEST / ROLE GUARD: BẢO VỆ ROUTE ỨNG VIÊN (/) ──
      // Nếu user là Employer, Admin, Provider mà truy cập vào route '/', tự động chuyển về đúng Dashboard của họ
      if (!isAdminRoute && !isEmployerRoute && (currentPath === '/' || currentPath === '')) {
        if (userRole === 'admin') {
          navigate('/admin/dashboard', true, true);
          return;
        }
        if (userRole === 'employer') {
          navigate('/employer/dashboard', true, true);
          return;
        }
      }

      // ── 2. AUTH GUARD: BẢO VỆ ROUTE QUẢN TRỊ ADMIN (/admin) ──
      if (isAdminRoute && userRole !== 'admin') {
        if (isGuest) {
          openAuthModal('login');
          navigate('/', true, true);
          return;
        } else if (userRole === 'employer') {
          navigate('/employer/dashboard', true, true);
          return;
        
        } else {
          navigate('/', true, true);
          return;
        }
      }

      // ── 3. AUTH GUARD: BẢO VỆ ROUTE DOANH NGHIỆP (/employer) ──
      if (isEmployerRoute && userRole !== 'employer' && userRole !== 'admin') {
        if (isGuest) {
          openAuthModal('login');
          navigate('/', true, true);
          return;
        } else {
          navigate('/', true, true);
          return;
        }
      }



      const adminLayout = document.getElementById('adminLayout');
      const publicNavbar = document.getElementById('publicNavbar');
      const sidebar = document.getElementById('sidebar');
      const adminTopbar = document.querySelector('.topbar');
      const mainEl = document.getElementById('main');
      const publicLayout = document.getElementById('publicLayout');
      const employerLayout = document.getElementById('employerPortalLayout');
      const providerLayout = document.getElementById('providerPortalLayout');

      // Đảm bảo publicNavbar được hiển thị đúng ở top-level body
      if (publicNavbar && publicNavbar.parentElement && publicNavbar.parentElement.id === 'publicLayout') {
        document.body.prepend(publicNavbar);
      }

      if (isEmployerRoute) {
        // ── GIAO DIỆN RIÊNG DÀNH CHO CỔNG DOANH NGHIỆP (KHỚP ẢNH MẪU 100%) ──
        document.body.classList.remove('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'none';
        if (providerLayout) providerLayout.style.display = 'none';
        if (publicNavbar) publicNavbar.style.display = 'none';
        if (employerLayout) {
          employerLayout.style.display = 'flex';
          updateEmployerPortalInfo();
          const cleanEmp = currentPath.replace(/^\/employer\/?/, '');
          const empPart = cleanEmp.split('/').filter(Boolean)[0] || 'dashboard';
          switchEmpTab(empPart);
        }
        return;
      }



      // Ẩn employerLayout & providerLayout khi không ở route tương ứng
      if (typeof restoreSystemDashboardToMain === 'function') restoreSystemDashboardToMain();
      if (employerLayout) employerLayout.style.display = 'none';
      if (providerLayout) providerLayout.style.display = 'none';

      if (isAdminRoute) {
        // ── GIAO DIỆN QUẢN TRỊ ADMIN / ĐÀO TẠO (Sidebar + Topbar) ──
        document.body.classList.remove('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'block';
        if (publicNavbar) publicNavbar.style.display = 'none';
        if (sidebar) sidebar.style.display = 'flex';
        if (adminTopbar) adminTopbar.style.display = 'flex';
        const kpiGrid = document.getElementById('dashboardKpiGrid');
        if (kpiGrid) kpiGrid.style.display = '';
        if (mainEl) {
          mainEl.style.marginLeft = '';
          mainEl.style.paddingTop = '';
          mainEl.style.width = '';
        }

        if (triggerPageSwitch) {
          let subPage = 'dashboard';
          if (isProviderRoute) {
            subPage = 'courses';
          } else {
            const clean = currentPath.replace(/^\/admin\/?/, '');
            const parts = clean.split('/').filter(Boolean);
            subPage = parts[0] || 'dashboard';
            if (subPage === 'jobs') subPage = 'employers';
            if (subPage === 'system') subPage = 'admin';
            if (subPage === 'learning') subPage = 'courses';
            if (!PAGE_LABELS[subPage]) subPage = 'dashboard';
          }

          switchPage(subPage, null, false);
        }
      } else {
        // ── GIAO DIỆN CANDIDATE / PUBLIC (THEME TEAL KHỚP ẢNH MẪU 100%) ──
        document.body.classList.add('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'block';
        if (publicNavbar) publicNavbar.style.display = 'flex';
        if (sidebar) sidebar.style.display = 'none'; // BỎ HOÀN TOÀN THANH SIDEBAR XANH LÁ CÂY
        if (adminTopbar) adminTopbar.style.display = 'none';
        const kpiGrid = document.getElementById('dashboardKpiGrid');
        if (kpiGrid) kpiGrid.style.display = 'none';
        if (mainEl) {
          mainEl.style.marginLeft = '0px';
          mainEl.style.paddingTop = '140px';
          mainEl.style.width = '100%';
          mainEl.style.maxWidth = '100%';
        }

        updateCandidateNavLinks(currentPath);

        // Kích hoạt đúng trang con cho Candidate / Người lao động (Tổng quan đầu tiên)
        if (currentPath === '/notifications') {
          if (window.SkillGapWorkerNotifications) window.SkillGapWorkerNotifications.mountPage(mainEl);
          return;
        }
        if (currentPath === '/' || currentPath === '' || currentPath === '/overview' || currentPath.includes('dashboard')) {
          switchPage('dashboard', null, false);
        } else if (currentPath.includes('employer-ranking')) {
          switchPage('employer-ranking', null, false);
        } else if (currentPath.includes('ai-diagnosis') || currentPath.includes('recommend')) {
          switchPage('recommend', null, false);
        } else if (currentPath.includes('cv-upload') || currentPath.includes('cv')) {
          switchPage('cv-upload', null, false);
        } else if (currentPath === '/jobs' || currentPath.startsWith('/jobs')) {
          switchPage('candidate-jobs', null, false);
        } else if (currentPath.includes('explore-industries') || currentPath.includes('industry')) {
          switchPage('industry', null, false);
        } else if (currentPath.includes('courses') || currentPath.includes('learning')) {
          switchPage('courses', null, false);
        } else if (currentPath.includes('soft-skills') || currentPath.includes('softskills')) {
          switchPage('softskills', null, false);
        } else {
          switchPage('dashboard', null, false);
        }
      }
    }

    function renderPublicRoute(path) {
      const container = document.getElementById('publicPageContainer');
      if (!container) return;

      if (path === '/' || path === '' || path.startsWith('/jobs')) {
        // Trang 1: Tìm Việc Làm (Candidate)
        const jobCards = (DB_JOBS && DB_JOBS.length > 0 ? DB_JOBS : [
          { title: 'Frontend Developer (ReactJS)', company: 'TMA Solutions', location: 'Cần Thơ', salary: '15 - 25 Triệu', skills: ['ReactJS', 'JavaScript', 'HTML/CSS'] },
          { title: 'Python Backend Engineer', company: 'VNG Corporation', location: 'Cần Thơ', salary: '20 - 35 Triệu', skills: ['Python', 'FastAPI', 'MySQL'] },
          { title: 'Data Analyst', company: 'Viettel Digital Cần Thơ', location: 'Cần Thơ', salary: '14 - 22 Triệu', skills: ['SQL', 'Power BI', 'Python'] },
          { title: 'Chuyên Viên Logistics', company: 'DHL Express Cần Thơ', location: 'Cần Thơ', salary: '10 - 18 Triệu', skills: ['Logistics', 'Tiếng Anh', 'Excel'] },
        ]).map(j => `
          <div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px;box-shadow:var(--shadow);display:flex;flex-direction:column;justify-content:space-between;gap:12px;transition:all 0.2s">
            <div>
              <div style="font-size:11px;font-weight:700;color:var(--primary);text-transform:uppercase;margin-bottom:4px">ĐANG TUYỂN DỤNG</div>
              <h3 style="font-size:16px;font-weight:800;color:var(--text);margin-bottom:6px">${j.title}</h3>
              <div style="font-size:13px;font-weight:600;color:var(--text2);margin-bottom:4px">🏢 ${j.company}</div>
              <div style="font-size:12px;color:var(--text3);display:flex;gap:12px;margin-bottom:10px">
                <span>📍 ${j.location || 'Cần Thơ'}</span>
                <span>💰 ${j.salary_min ? (j.salary_min / 1000000) + ' - ' + (j.salary_max / 1000000) + ' Triệu' : (j.salary || 'Thỏa thuận')}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px">
                ${(j.skills && Array.isArray(j.skills) ? j.skills : ['Python', 'Git', 'Kỹ năng số']).map(sk => `<span class="chip blue" style="font-size:10.5px">${sk}</span>`).join('')}
              </div>
            </div>
            <button class="btn btn-primary" onclick="alert('Đã gửi hồ sơ ứng tuyển vị trí: ${j.title}!');" style="width:100%;justify-content:center;padding:8px">Ứng Tuyển Nhanh</button>
          </div>
        `).join('');

        container.innerHTML = `
          <div style="max-width:1160px;margin:0 auto">
            <div style="background:linear-gradient(135deg,rgba(15,163,158,0.1),rgba(15,163,158,0.02));border:1px solid rgba(15,163,158,0.25);border-radius:18px;padding:36px 28px;text-align:center;margin-bottom:30px">
              <span class="chip green" style="font-size:12px;padding:4px 12px;margin-bottom:12px;display:inline-block">🎓 Cổng Thông Tin Việc Làm &amp; Kỹ Năng Cần Thơ</span>
              <h1 style="font-size:28px;font-weight:800;color:var(--text);margin-bottom:10px">Khám Phá Cơ Hội Nghề Nghiệp Dành Cho Bạn</h1>
              <p style="color:var(--text2);font-size:14px;max-width:620px;margin:0 auto 20px;line-height:1.6">
                Hệ thống AI phân tích yêu cầu từ hơn 1,000+ tin tuyển dụng thực tế và đối chiếu với hồ sơ của bạn để tìm ra công việc phù hợp nhất.
              </p>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
                <button class="btn btn-primary" onclick="navigate('/cv-upload')">🤖 Tải CV Lên Để AI Phân Tích</button>
                <button class="btn" style="border:1.5px solid var(--border2);background:var(--bg2);font-weight:700" onclick="navigate('/recommend')">🎯 Khảo Sát &amp; Lộ Trình Học</button>
              </div>
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">
              <div>
                <h2 style="font-size:20px;font-weight:800;color:var(--text)">💼 Danh Sách Việc Làm Mới Nhất</h2>
                <p style="font-size:13px;color:var(--text3)">Cập nhật liên tục từ các doanh nghiệp tại TP. Cần Thơ</p>
              </div>
              <button class="btn" onclick="fetchLiveDBData(); renderPublicRoute('/jobs');" style="border:1px solid var(--border2);background:var(--bg2);font-size:12px">🔄 Làm Mới</button>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:20px">
              ${jobCards}
            </div>
          </div>
        `;
      } else if (path.startsWith('/cv-upload')) {
        // Trang 2: Phân Tích CV (AI Gemini)
        container.innerHTML = `
          <div style="max-width:960px;margin:0 auto;background:var(--bg2);padding:36px;border-radius:18px;border:1px solid var(--border);box-shadow:var(--shadow)">
            <div style="text-align:center;margin-bottom:24px">
              <span class="chip blue" style="font-size:12px;margin-bottom:8px;display:inline-block">🤖 Google Gemini Pro Vision</span>
              <h2 style="font-size:24px;font-weight:800;color:var(--text)">Phân Tích CV &amp; Chẩn Đoán Kỹ Năng Thiếu Hụt</h2>
              <p style="color:var(--text2);font-size:13.5px;max-width:580px;margin:6px auto 0">Tải ảnh chụp CV hoặc dán nội dung để AI bóc tách kỹ năng, đo tỷ lệ khớp và kê đơn khóa học bù đắp.</p>
            </div>
            
            <div style="display:flex;flex-direction:column;gap:16px">
              <div class="drop-zone" onclick="document.getElementById('cvFileInput').click()" style="border:2px dashed var(--primary);border-radius:12px;padding:36px;text-align:center;cursor:pointer;background:rgba(15,163,158,0.03)">
                <div style="font-size:32px;margin-bottom:8px">📄</div>
                <div style="font-weight:700;color:var(--text);font-size:14px" id="pubCvFileName">Kéo thả CV / Ảnh chụp vào đây hoặc click để chọn file</div>
                <div style="font-size:12px;color:var(--text3);margin-top:4px">Hỗ trợ file ảnh (PNG, JPG), PDF hoặc TXT</div>
              </div>
              
              <div>
                <label style="font-size:13px;font-weight:700;color:var(--text);display:block;margin-bottom:6px">Dán nội dung CV (Văn bản):</label>
                <textarea id="pubCvTextContent" class="form-input" rows="5" placeholder="Dán nội dung hồ sơ của bạn vào đây..." style="width:100%;font-size:12.5px"></textarea>
              </div>

              <div style="display:flex;gap:10px;justify-content:center">
                <button class="btn btn-primary" onclick="alert('Đang gửi CV tới AI Gemini phân tích...');" style="padding:10px 24px">✨ Bắt Đầu Phân Tích Bằng AI</button>
                <button class="btn" style="border:1px solid var(--border2);background:var(--bg3)" onclick="navigate('/jobs')">← Xem Danh Sách Việc Làm</button>
              </div>
            </div>
          </div>
        `;
      } else if (path.startsWith('/recommend')) {
        // Trang 3: Gợi Ý Nghề Nghiệp & Lộ Trình Học
        container.innerHTML = `
          <div style="max-width:960px;margin:0 auto;background:var(--bg2);padding:36px;border-radius:18px;border:1px solid var(--border);box-shadow:var(--shadow)">
            <h2 style="font-size:22px;font-weight:800;color:var(--text);margin-bottom:8px">🎯 Khảo Sát &amp; Kê Đơn Khóa Học Bù Đắp Kỹ Năng</h2>
            <p style="color:var(--text2);font-size:13.5px;margin-bottom:20px">Hệ thống chẩn đoán các kỹ năng bạn còn thiếu và đề xuất lộ trình học từ Coursera, edX, Udemy.</p>
            <div style="background:var(--bg3);padding:20px;border-radius:12px;border:1px solid var(--border2);margin-bottom:20px">
              <div style="font-weight:700;color:var(--text);margin-bottom:6px">📘 Lộ trình đào tạo đề xuất cho sinh viên Cần Thơ:</div>
              <ul style="padding-left:20px;font-size:13px;color:var(--text2);line-height:1.8">
                <li>Giai đoạn 1: Bổ sung <strong>Kỹ năng số &amp; Phân tích dữ liệu</strong> (Python, SQL cơ bản)</li>
                <li>Giai đoạn 2: Nâng chuẩn <strong>Tiếng Anh Giao Tiếp &amp; Đọc Hiểu Tài Liệu Kỹ Thuật</strong></li>
                <li>Giai đoạn 3: Thực hành dự án thực tế với doanh nghiệp tuyển dụng</li>
              </ul>
            </div>
            <button class="btn btn-primary" onclick="navigate('/jobs')">Tìm Việc Làm Phù Hợp →</button>
          </div>
        `;
      } else if (path.startsWith('/profile')) {
        // Trang 4: Hồ Sơ Của Tôi
        const rawUser = localStorage.getItem('current_user');
        const userObj = rawUser ? JSON.parse(rawUser) : { full_name: 'Ứng Viên Demo', email: 'candidate@example.com' };
        container.innerHTML = `
          <div style="max-width:800px;margin:0 auto;background:var(--bg2);padding:32px;border-radius:18px;border:1px solid var(--border);box-shadow:var(--shadow)">
            <h2 style="font-size:22px;font-weight:800;color:var(--text);margin-bottom:6px">👤 Hồ Sơ Ứng Viên</h2>
            <p style="color:var(--text2);font-size:13px;margin-bottom:20px">Thông tin snapshot hồ sơ của bạn trên hệ thống Skill Lens Lab</p>
            <div style="display:flex;flex-direction:column;gap:14px;background:var(--bg3);padding:20px;border-radius:12px">
              <div><strong>Họ và tên:</strong> ${userObj.full_name || 'Ứng viên'}</div>
              <div><strong>Email:</strong> ${userObj.email || 'Chưa cập nhật'}</div>
              <div><strong>Vai trò:</strong> 🎓 Ứng Viên / Người Lao Động</div>
              <div><strong>Trạng thái CV:</strong> <span class="chip green">Đã sẵn sàng ứng tuyển</span></div>
            </div>
            <div style="margin-top:20px;display:flex;gap:10px">
              <button class="btn btn-primary" onclick="openProfileModal()">✏️ Chỉnh Sửa Thông Tin</button>
              <button class="btn" style="border:1px solid var(--border2);background:var(--bg2)" onclick="navigate('/jobs')">← Khám Phá Việc Làm</button>
            </div>
          </div>
        `;
      } else {
        container.innerHTML = `
          <div style="max-width:700px;margin:0 auto;text-align:center;padding:40px 20px">
            <h2 style="font-size:22px;font-weight:800;margin-bottom:10px">Đường dẫn: ${path}</h2>
            <p style="color:var(--text2);margin-bottom:16px">Nội dung đang được hiển thị trên Cổng Thông Tin Ứng Viên.</p>
            <button class="btn btn-primary" onclick="navigate('/jobs')">← Về Danh Sách Việc Làm</button>
          </div>
        `;
      }
    }

    function switchPage(name, el, updateRoute = true) {
      if (name === 'industry') name = 'dashboard';
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      const pg = document.getElementById('page-' + name);
      if (pg) pg.classList.add('active');
      const nav = document.getElementById('nav-' + name);
      if (nav) nav.classList.add('active');
      const bc = document.getElementById('breadcrumbText');
      if (bc) bc.textContent = PAGE_LABELS[name] || name;
      if (name === 'dashboard') {
        const isCandidate = document.body.classList.contains('candidate-purple-theme') || (document.getElementById('sidebar') && document.getElementById('sidebar').style.display === 'none');
        const kpiGrid = document.getElementById('dashboardKpiGrid');
        if (kpiGrid) {
          kpiGrid.style.display = isCandidate ? 'none' : '';
        }
      }
      initPage(name);

      if (updateRoute) {
        const isCandidate = (document.getElementById('sidebar') && document.getElementById('sidebar').style.display === 'none');
        if (isCandidate) {
          if (name === 'dashboard') navigate('/', true, false);
          else if (name === 'employer-ranking') navigate('/employer-ranking', true, false);
          else if (name === 'recommend') navigate('/ai-diagnosis', true, false);
          else if (name === 'cv-upload') navigate('/cv-upload', true, false);
          else if (name === 'candidate-jobs') navigate('/jobs', true, false);
          else if (name === 'industry') navigate('/explore-industries', true, false);
          else if (name === 'courses') navigate('/courses', true, false);
          else if (name === 'softskills') navigate('/soft-skills', true, false);
        } else {
          const routeName = (name === 'employers' ? 'jobs' : (name === 'admin' ? 'system' : name));
          navigate(`/admin/${routeName}`, true, false);
        }
      }
    }

    function initPage(name) {
      if (name === 'dashboard') {
        applyRegionalIndustryData(currentGlobalLocation);
        initIndustry(currentIndustry || 'IT');
        initDashboardCharts();
      }
      if (name === 'employer-ranking') {
        if (typeof syncEmployerRankingFiltersUI === 'function') syncEmployerRankingFiltersUI();
        if (typeof loadEmployerRankings === 'function') loadEmployerRankings(true);
      }
      if (name === 'softskills') initSoftSkills();
      if (name === 'industry') {
        applyRegionalIndustryData(currentGlobalLocation);
        initIndustry(currentIndustry);
      }
      if (name === 'recommend') initRecommend();
      if (name === 'candidate-jobs') initCandidateJobs();
      if (name === 'cv-upload') initCvUpload();
      if (name === 'workers') renderWorkers();
      if (name === 'employers') renderEmployers();
      if (name === 'courses') {
        if (typeof provSelectRoleDiagnostic === 'function') provSelectRoleDiagnostic('it');
        if (typeof provFilterPill === 'function') provFilterPill('all');
        renderCourses();
      }
      if (name === 'admin') renderAdmin();
    }

    // ══════════════════════════════════════════════════════
    //  CANDIDATE JOB BOARD & AI SKILL GAP MATCHING (KHỚP 100% MOCKUP)
    // ══════════════════════════════════════════════════════
    const CANDIDATE_SEED_JOBS = [
      {
        id: 1,
        title: 'Python Backend Developer',
        company: 'Mekong Tech',
        companyFull: 'Công ty Cổ phần Công nghệ Mekong',
        avatar: 'M',
        avatarBg: '#0d9488',
        salary: '15–25 triệu',
        salaryDetail: '15–25 triệu / tháng',
        location: 'Quận Ninh Kiều, Cần Thơ',
        postedTime: '3 ngày trước',
        postedDate: '14/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['Python', 'FastAPI', 'Docker', 'SQL', 'Git', 'REST API'],
        description: 'Phát triển và bảo trì các dịch vụ backend bằng Python, làm việc cùng nhóm frontend và DevOps. Thiết kế REST API, tối ưu truy vấn cơ sở dữ liệu và triển khai bằng Docker.',
        requirements: [
          'Thành thạo lập trình Python (3+ năm kinh nghiệm hoặc sinh viên giỏi có đồ án thực tế)',
          'Nắm chắc kiến thức thiết kế RESTful API, tối ưu hóa truy vấn SQL (MySQL, PostgreSQL)',
          'Có kinh nghiệm hoặc hiểu biết cơ bản về FastAPI, Docker và Git flow',
          'Tư duy logic tốt, khả năng làm việc nhóm và giao tiếp hiệu quả'
        ],
        benefits: [
          'Mức lương cạnh tranh 15–25 triệu/tháng + thưởng hiệu suất quý/năm',
          'Được đào tạo bài bản và hỗ trợ kinh phí thi chứng chỉ quốc tế (AWS, Docker, CKA)',
          'Bảo hiểm sức khỏe cao cấp Bảo Việt Care, khám sức khỏe định kỳ hàng năm',
          'Du lịch công ty hàng năm, chế độ làm việc linh hoạt (hybrid work)'
        ],
        companyAbout: 'Mekong Tech là công ty công nghệ tiên phong tại Cần Thơ với hơn 80 kỹ sư phần mềm, tập trung xây dựng các giải pháp số và nền tảng thông minh cho vùng ĐBSCL.',
        companyAddress: 'Đường 3/2, Phường Xuân Khánh, Quận Ninh Kiều, TP. Cần Thơ',
        companyWebsite: 'https://mekongtech.example.vn'
      },
      {
        id: 2,
        title: 'Data Analyst / BI Specialist',
        company: 'Viettel Digital Cần Thơ',
        companyFull: 'Tổng Công ty Dịch vụ Số Viettel – Chi nhánh Cần Thơ',
        avatar: 'V',
        avatarBg: '#0f766e',
        salary: '12–20 triệu',
        salaryDetail: '12–20 triệu / tháng',
        location: 'Quận Cái Răng, Cần Thơ',
        postedTime: '5 ngày trước',
        postedDate: '12/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['SQL', 'Power BI', 'Python', 'Excel'],
        description: 'Xây dựng các dashboard trực quan hóa dữ liệu kinh doanh, phân tích xu hướng tiêu dùng và chuẩn bị báo cáo định kỳ cho ban giám đốc.',
        requirements: [
          'Thành thạo SQL và công cụ trực quan hóa Power BI hoặc Tableau',
          'Có khả năng sử dụng Python phân tích dữ liệu cơ bản (Pandas, Numpy)',
          'Tư duy phân tích số liệu sắc bén, khả năng thuyết trình báo cáo dữ liệu'
        ],
        benefits: [
          'Lương cứng 12–20 triệu + phụ cấp ăn trưa, điện thoại, máy tính',
          'Môi trường làm việc tập đoàn viễn thông hàng đầu Việt Nam',
          'Thưởng lễ tết, thưởng kinh doanh và chế độ đãi ngộ xuất sắc'
        ],
        companyAbout: 'Viettel Digital Cần Thơ dẫn đầu về các giải pháp số, thanh toán điện tử và phân tích dữ liệu cho các doanh nghiệp vùng Tây Nam Bộ.',
        companyAddress: 'Đại lộ Hòa Bình, Quận Ninh Kiều, TP. Cần Thơ',
        companyWebsite: 'https://vietteltelecom.vn'
      },
      {
        id: 3,
        title: 'DevOps & Cloud Engineer',
        company: 'FPT Software Cần Thơ',
        companyFull: 'Công ty TNHH Phần mềm FPT Cần Thơ',
        avatar: 'F',
        avatarBg: '#0d9488',
        salary: '20–35 triệu',
        salaryDetail: '20–35 triệu / tháng',
        location: 'KCN Trà Nóc, Cần Thơ',
        postedTime: '1 tuần trước',
        postedDate: '10/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['Docker', 'Linux', 'CI/CD', 'AWS', 'Kubernetes'],
        description: 'Vận hành hệ thống CI/CD trên nền tảng đám mây, tự động hóa quy trình triển khai phần mềm và đảm bảo độ sẵn sàng cao của hệ thống.',
        requirements: [
          'Hiểu sâu về Linux system administration và containerization với Docker',
          'Kinh nghiệm thiết lập pipeline CI/CD (GitHub Actions, GitLab CI hoặc Jenkins)',
          'Kiến thức về cloud AWS hoặc GCP, tinh thần chịu trách nhiệm cao'
        ],
        benefits: [
          'Thu nhập hấp dẫn 20–35 triệu/tháng, xét tăng lương 2 lần/năm',
          'Cơ hội đi on-site ngắn hạn tại Nhật Bản, Singapore, Châu Âu',
          'Gói chăm sóc y tế toàn diện FPT Care cho bản thân và gia đình'
        ],
        companyAbout: 'FPT Software Cần Thơ là trung tâm phần mềm chiến lược vùng Tây Nam Bộ với hơn 500 nhân sự kỹ thuật cao.',
        companyAddress: 'Khu Công nghiệp Trà Nóc, Quận Bình Thủy, TP. Cần Thơ',
        companyWebsite: 'https://fpt-software.com'
      },
      {
        id: 4,
        title: 'Frontend Developer (React)',
        company: 'TMA Solutions Cần Thơ',
        companyFull: 'Công ty Công nghệ TMA Solutions – Trung tâm ĐBSCL',
        avatar: 'T',
        avatarBg: '#0f766e',
        salary: '15–30 triệu',
        salaryDetail: '15–30 triệu / tháng',
        location: 'Khu Công Nghệ Cao, Cần Thơ',
        postedTime: '1 tuần trước',
        postedDate: '08/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['ReactJS', 'TypeScript', 'Git', 'Tailwind', 'REST API'],
        description: 'Phát triển các ứng dụng Web SPA hiện đại sử dụng ReactJS và TailwindCSS, tối ưu trải nghiệm người dùng và hiệu năng trình duyệt.',
        requirements: [
          'Kinh nghiệm vững chắc về React, React Hooks, TypeScript',
          'Thành thạo HTML5, CSS3, TailwindCSS hoặc CSS modules',
          'Hiểu biết sâu về tối ưu web performance và responsive design'
        ],
        benefits: [
          'Lương 15–30 triệu, lương tháng 13 đảm bảo + thưởng dự án',
          'Trang bị máy Macbook Pro/Dell Precision cấu hình cao',
          'Các câu lạc bộ thể thao: bóng đá, cầu lông, bơi lội, yoga tài trợ 100%'
        ],
        companyAbout: 'TMA Solutions là một trong những công ty gia công xuất khẩu phần mềm lớn nhất Việt Nam với hơn 4,000 kỹ sư.',
        companyAddress: 'Đường Nguyễn Văn Cừ, Quận Ninh Kiều, TP. Cần Thơ',
        companyWebsite: 'https://tmasolutions.com'
      },
      {
        id: 5,
        title: 'Chuyên viên Xuất nhập khẩu & Logistics',
        company: 'Cảng Cái Cui Logistics',
        companyFull: 'Công ty Cổ phần Cảng Cần Thơ – Chi nhánh Cảng Cái Cui',
        avatar: 'C',
        avatarBg: '#0d9488',
        salary: '10–18 triệu',
        salaryDetail: '10–18 triệu / tháng',
        location: 'Quận Cái Răng, Cần Thơ',
        postedTime: '2 tuần trước',
        postedDate: '01/10/2026',
        industry: 'logistics',
        industryLabel: 'Logistics & XNK',
        jobType: 'Toàn thời gian',
        skills: ['Customs Compliance', 'English', 'Logistics Operations', 'Documentation'],
        description: 'Thực hiện thủ tục hải quan xuất nhập khẩu hàng hóa, theo dõi lịch tàu và phối hợp với các hãng vận tải quốc tế.',
        requirements: [
          'Tốt nghiệp Cao đẳng/Đại học chuyên ngành Logistics, Kinh tế đối ngoại',
          'Nắm vững quy trình khai báo hải quan điện tử VNACCS/VCIS',
          'Tiếng Anh giao tiếp và đọc hiểu chứng từ vận tải quốc tế tốt'
        ],
        benefits: [
          'Thu nhập 10–18 triệu/tháng + thưởng theo sản lượng hàng hóa qua cảng',
          'Môi trường làm việc năng động, cơ hội thăng tiến lên Trưởng bộ phận',
          'Đầy đủ chế độ BHXH, BHYT, BHTN theo Luật Lao động'
        ],
        companyAbout: 'Cảng Cái Cui là cảng biển nước sâu trọng điểm của ĐBSCL, cửa ngõ giao thương xuất nhập khẩu nông thủy sản ra quốc tế.',
        companyAddress: 'Phường Tân Phú, Quận Cái Răng, TP. Cần Thơ',
        companyWebsite: 'https://canthoport.com.vn'
      }
    ];

    const CANDIDATE_PROFILE = {
      name: 'Nguyễn Văn An',
      email: 'sinhvien@ctu.edu.vn',
      phone: '0912 345 678',
      university: 'Sinh viên CNTT năm 4 · Đại học Cần Thơ',
      skills: ['Python', 'SQL', 'Git', 'REST API', 'JavaScript', 'HTML/CSS']
    };

    const SKILL_COURSE_RECOMMENDATIONS = {
      'FastAPI': { title: 'Lập trình RESTful API chuyên sâu với FastAPI', provider: 'Đại học Cần Thơ', duration: '6 tuần' },
      'Docker': { title: 'Docker & Containerization Thực chiến cho Backend Developer', provider: 'FPT Software Academy', duration: '4 tuần' },
      'Kubernetes': { title: 'Kubernetes từ cơ bản đến quản trị cụm ứng dụng', provider: 'Viettel Academy', duration: '8 tuần' },
      'CI/CD': { title: 'Tự động hóa CI/CD với GitHub Actions & GitLab', provider: 'Mekong Tech Institute', duration: '4 tuần' },
      'AWS': { title: 'Điện toán đám mây AWS Cloud Practitioner & Solutions Architect', provider: 'AWS Authorized Center', duration: '10 tuần' },
      'Linux': { title: 'Quản trị hệ thống Linux căn bản & nâng cao', provider: 'Trung tâm Tin học ĐH Cần Thơ', duration: '5 tuần' },
      'TypeScript': { title: 'TypeScript nâng cao cho React/Vue Developer', provider: 'TechHub Cần Thơ', duration: '4 tuần' },
      'Tailwind': { title: 'Thiết kế giao diện hiện đại với TailwindCSS', provider: 'Skill Lens Lab Academy', duration: '3 tuần' },
      'Power BI': { title: 'Phân tích & Trực quan hóa dữ liệu chuyên nghiệp với Power BI', provider: 'Viettel Digital', duration: '6 tuần' },
      'Customs Compliance': { title: 'Nghiệp vụ Khai báo Hải quan Điện tử VNACCS', provider: 'Hiệp hội Logistics ĐBSCL', duration: '6 tuần' }
    };

    let currentSelectedJobId = 1;
    let currentCandidateCategory = 'all';
    candidateSavedJobIds = candidateSavedJobIds || [];
    let applyingJobId = null;

    function getCandidateSkills() {
      try {
        const raw = localStorage.getItem('current_user');
        if (raw) {
          const u = JSON.parse(raw);
          if (u.skills && Array.isArray(u.skills) && u.skills.length > 0) return u.skills;
        }
      } catch (e) {}
      return [];
    }

    function calculateJobMatch(jobSkills) {
      const candidateSkills = getCandidateSkills();
      const cSkillsLower = candidateSkills.map(s => (s || '').toLowerCase());
      const owned = [];
      const missing = [];
      (jobSkills || []).forEach(s => {
        if (cSkillsLower.includes((s || '').toLowerCase())) {
          owned.push(s);
        } else {
          missing.push(s);
        }
      });
      const total = (jobSkills || []).length || 1;
      const matchPct = Math.round((owned.length / total) * 100);
      return { owned, missing, matchPct, total };
    }

    function normalizeIndustryKey(ind) {
      if (!ind) return 'IT';
      const s = ind.toLowerCase().trim();
      if (s === 'it' || s.includes('công nghệ') || s.includes('cntt') || s.includes('thông tin') || s.includes('software')) return 'IT';
      if (s === 'tourism' || s.includes('du lịch') || s.includes('khách sạn') || s.includes('nhà hàng')) return 'tourism';
      if (s === 'logistics' || s.includes('logistics') || s.includes('xuất nhập') || s.includes('vận tải') || s.includes('kho vận')) return 'logistics';
      if (s === 'economics' || s.includes('kinh tế') || s.includes('tài chính') || s.includes('kế toán') || s.includes('ngân hàng')) return 'economics';
      if (s === 'agriculture' || s.includes('nông nghiệp') || s.includes('thủy sản') || s.includes('sinh học')) return 'agriculture';
      return ind;
    }

    function getAllCandidateJobs() {
      if (window.CandidateApplications?.jobs !== null && window.CandidateApplications?.jobs) return window.CandidateApplications.jobs;
      let list = [...CANDIDATE_SEED_JOBS];
      try {
        const raw = localStorage.getItem('global_job_postings');
        if (raw) {
          const extra = JSON.parse(raw);
          if (Array.isArray(extra)) {
            extra.forEach(ej => {
              const exists = list.find(x => x.id === ej.id);
              if (!exists) {
                const normInd = normalizeIndustryKey(ej.industry);
                list.unshift({
                  id: ej.id,
                  title: ej.title,
                  company: ej.company || 'Doanh nghiệp Cần Thơ',
                  companyFull: ej.companyFull || ej.company || 'Doanh nghiệp Cần Thơ',
                  avatar: (ej.company || 'D').charAt(0).toUpperCase(),
                  avatarBg: '#0d9488',
                  salary: ej.salary_text || (ej.salary_min && ej.salary_max ? `${(ej.salary_min/1000000).toFixed(0)}–${(ej.salary_max/1000000).toFixed(0)} triệu` : 'Thỏa thuận'),
                  salaryDetail: ej.salary_text ? `${ej.salary_text} / tháng` : 'Thỏa thuận theo năng lực',
                  location: ej.location || 'TP. Cần Thơ',
                  postedTime: 'Mới đăng',
                  postedDate: ej.posted_date || new Date().toLocaleDateString('vi-VN'),
                  industry: normInd,
                  industryLabel: ej.industry || 'IT & Công nghệ',
                  jobType: 'Toàn thời gian',
                  skills: Array.isArray(ej.skills) && ej.skills.length ? ej.skills : ['Kỹ năng số', 'Làm việc nhóm'],
                  description: ej.description || 'Chúng tôi đang tìm kiếm nhân tài gia nhập đội ngũ phát triển sản phẩm.',
                  requirements: [
                    'Có tinh thần trách nhiệm cao, chủ động trong công việc',
                    'Nắm vững các kỹ năng chuyên môn yêu cầu cho vị trí tuyển dụng',
                    'Khả năng làm việc độc lập và phối hợp tốt với đội ngũ'
                  ],
                  benefits: [
                    'Mức lương cạnh tranh theo thỏa thuận và năng lực thực tế',
                    'Đầy đủ chế độ bảo hiểm xã hội, thưởng lễ tết và du lịch công ty',
                    'Môi trường làm việc cởi mở, khuyến khích sáng tạo và phát triển'
                  ],
                  companyAbout: ej.companyAbout || `${ej.company || 'Doanh nghiệp'} là đơn vị uy tín hoạt động trong lĩnh vực ${ej.industry || 'công nghệ'} tại TP. Cần Thơ.`,
                  companyAddress: ej.companyAddress || ej.location || 'TP. Cần Thơ',
                  companyWebsite: ej.companyWebsite || 'https://example.com',
                  applications_count: ej.applications_count || 0
                });
              }
            });
          }
        }
      } catch (e) {}
      return list;
    }

    function isCandidateGuest() {
      const user = typeof currentUser === 'undefined' ? null : currentUser;
      const role = String(user?.role || '').trim().toLowerCase().replace(/^userrole\./, '');
      return !user || user.is_guest || !(user.id || user.user_id) ||
        !['candidate', 'worker', 'admin'].includes(role);
    }

    function getCandidateUserKey() {
      if (isCandidateGuest()) return null;
      const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
      if (!u) return null;
      return String(u.id || u.user_id || u.email || 'user');
    }

    function getCandidateAppliedJobIds() {
      if (window.CandidateApplications?.applications) return window.CandidateApplications.applications.map(a => a.jobId);
      if (isCandidateGuest()) return [];
      const userKey = getCandidateUserKey();
      const userEmail = (currentUser && currentUser.email ? currentUser.email : '').toLowerCase();
      const ids = [];

      try {
        const rawIds = localStorage.getItem('cand_applied_ids_' + userKey);
        if (rawIds) {
          const parsed = JSON.parse(rawIds);
          if (Array.isArray(parsed)) {
            parsed.forEach(id => {
              if (!ids.includes(id)) ids.push(id);
            });
          }
        }
      } catch (e) {}

      try {
        const raw = localStorage.getItem('global_job_applications');
        if (raw) {
          const apps = JSON.parse(raw);
          if (Array.isArray(apps)) {
            apps.forEach(a => {
              const matchUser = (a.userId && String(a.userId) === userKey) ||
                                (a.candidateEmail && userEmail && a.candidateEmail.toLowerCase() === userEmail);
              if (matchUser && a.jobId && !ids.includes(a.jobId)) {
                ids.push(a.jobId);
              }
            });
          }
        }
      } catch (e) {}

      return ids;
    }

