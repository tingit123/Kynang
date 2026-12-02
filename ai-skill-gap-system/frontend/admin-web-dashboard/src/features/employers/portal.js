    function mountSystemDashboardIntoEmployer() {
      const host = document.getElementById('empSystemDashboardHost');
      const dashPage = document.getElementById('page-dashboard');
      if (!host || !dashPage) return;
      if (dashPage.parentElement !== host) {
        host.appendChild(dashPage);
      }
      dashPage.classList.add('active');
      dashPage.style.display = 'block';
      const kpiGrid = document.getElementById('dashboardKpiGrid');
      if (kpiGrid) kpiGrid.style.display = '';
      if (typeof renderOverviewPage === 'function') {
        try { renderOverviewPage(); } catch (_) {}
      }
      setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    }

    function restoreSystemDashboardToMain() {
      const mainEl = document.getElementById('main');
      const dashPage = document.getElementById('page-dashboard');
      if (!mainEl || !dashPage) return;
      if (dashPage.parentElement !== mainEl) {
        const header = mainEl.querySelector('header.topbar');
        if (header && header.nextSibling) {
          mainEl.insertBefore(dashPage, header.nextSibling);
        } else {
          mainEl.prepend(dashPage);
        }
        dashPage.style.display = '';
      }
    }

    function switchEmpTab(tab) {
      if (!tab) tab = 'dashboard';
      if (tab === 'interviews' || tab === 'reports') {
        location.replace('#/employer/dashboard');
        return;
      }
      const tabMap = {
        'dashboard': { nav: 'empNavDashboard', view: 'empTabDashboard' },
        'jobs': { nav: 'empNavJobs', view: 'empTabJobs' },
        'candidates': { nav: 'empNavCandidates', view: 'empTabCandidates' },
        'recruitment': { nav: 'empNavRecruitment', view: 'empTabRecruitment' },
        'skills': { nav: 'empNavSkills', view: 'empTabSkills' },
        'market-skills': { nav: 'empNavSkills', view: 'empTabSkills' },
        'profile': { nav: 'empNavProfile', view: 'empTabProfile' }
      };

      const selected = tabMap[tab] || tabMap['dashboard'];

      // Update Nav active classes
      document.querySelectorAll('.emp-nav-item').forEach(el => el.classList.remove('active'));
      const activeNav = document.getElementById(selected.nav);
      if (activeNav) activeNav.classList.add('active');

      // Update Views
      document.querySelectorAll('.emp-tab-view').forEach(el => el.style.display = 'none');
      const activeView = document.getElementById(selected.view);
      if (activeView) activeView.style.display = 'block';

      // Specific tab initializations
      if (tab === 'dashboard') {
        mountSystemDashboardIntoEmployer();
      } else {
        restoreSystemDashboardToMain();
      }
      if (tab === 'jobs') {
        renderEmployerPortalJobsTab();
      } else if (tab === 'candidates' || tab === 'recruitment') {
        renderEmployerCandidatesList(tab);
      } else if (tab === 'skills' || tab === 'market-skills') {
        renderEmployerMarketSkillsTab();
      } else if (tab === 'profile') {
        renderEmployerProfileTab();
      }
    }

    async function loadEmployerPortalJobs() {
      const viewer = currentUser;
      const viewerId = viewer?.id || viewer?.user_id;
      const version = ++employerJobsLoadVersion;
      if (employerJobsViewerId !== viewerId) {
        employerJobsViewerId = viewerId;
        empPortalJobsData = [];
        employerJobsError = '';
        renderEmployerJobsList();
        renderEmpDashboardKPI();
        renderEmpRecentJobsTable();
      }
      try {
        const list = await employerRequest('/jobs/my-jobs');
        if (viewer !== currentUser || version !== employerJobsLoadVersion) return;
        empPortalJobsData = list.map(employerJobView);
        employerJobsError = '';
      } catch (error) {
        if (viewer !== currentUser || version !== employerJobsLoadVersion) return;
        empPortalJobsData = [];
        employerJobsError = error.message;
      }
      renderEmployerJobsList();
      renderEmpDashboardKPI();
      renderEmpRecentJobsTable();
    }

    let empPortalJobsData = [];
    let employerJobsError = '';
    let employerJobsLoadVersion = 0;
    let employerJobsViewerId = null;

    // Existing fixture kept for reference outside the live Recruitment views.
    const EMPLOYER_SAMPLE_JOBS = [
      {
        id: 1,
        title: 'Python Backend Developer',
        location: 'Quận Ninh Kiều, Cần Thơ',
        salary_min: 15000000,
        salary_max: 25000000,
        salary_text: '15–25 triệu',
        posted_date: '14/10/2026',
        skills: ['Python', 'FastAPI', 'Docker', 'SQL'],
        applications_count: 34
      },
      {
        id: 2,
        title: 'Data Analyst / BI Specialist',
        location: 'Quận Ninh Kiều, Cần Thơ',
        salary_min: 15000000,
        salary_max: 25000000,
        salary_text: '15–25 triệu',
        posted_date: '10/10/2026',
        skills: ['SQL', 'Power BI', 'Python'],
        applications_count: 21
      },
      {
        id: 3,
        title: 'DevOps & Cloud Engineer',
        location: 'Quận Ninh Kiều, Cần Thơ',
        salary_min: 15000000,
        salary_max: 25000000,
        salary_text: '15–25 triệu',
        posted_date: '05/10/2026',
        skills: ['Docker', 'Linux', 'CI/CD', 'Cloud'],
        applications_count: 40
      }
    ];

    function renderEmployerJobsList() {
      const container = document.getElementById('empJobsListContainer');
      const countHeader = document.getElementById('empPostedJobsCountHeader');
      if (countHeader) countHeader.textContent = `Tin đã đăng (${empPortalJobsData.length})`;
      if (!container) return;

      if (employerJobsError) {
        container.textContent = employerJobsError;
        return;
      }
      if (!empPortalJobsData.length) {
        container.textContent = 'Chưa có tin tuyển dụng.';
        return;
      }
      container.innerHTML = empPortalJobsData.map(j => {
        const status = j.status || 'Đang mở';
        const isPaused = status === 'Tạm dừng';
        const isExpired = status === 'Đã hết hạn';
        const statusClass = isPaused ? 'emp-status-expiring' : (isExpired ? 'emp-status-expired' : 'emp-status-open');
        const statusText = isPaused ? 'Tạm dừng' : (isExpired ? 'Đã hết hạn' : 'Đang mở');

        const realAppCount = j.applications_count;

        return `
        <div class="emp-job-card" id="empJobCard-${j.id}" style="background:#ffffff; border-radius:22px; border:1px solid #e2e8f0; padding:22px 24px; box-shadow:0 1px 4px rgba(0,0,0,0.04); opacity:${isPaused ? '0.7' : '1'}">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px">
            <h3 style="font-size:16px; font-weight:800; color:#0f172a">${escapeHtml(j.title)}</h3>
            <span class="emp-status-badge ${statusClass}">${statusText}</span>
          </div>
          <div style="font-size:12px; color:#64748b; margin-bottom:12px">${escapeHtml(j.location || 'Cần Thơ')} · ${j.salary_text || 'Thỏa thuận'} · Đăng ${j.posted_date}</div>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px">
            ${(j.skills || []).map(s => `<span style="background:#dcfce7; color:#0f766e; font-size:11.5px; font-weight:700; padding:3px 10px; border-radius:9999px">${escapeHtml(s)}</span>`).join('')}
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; padding-top:12px; border-top:1px solid #f8fafc; flex-wrap:wrap; gap:8px">
            <span style="font-size:12.5px; color:#475569"><strong>${realAppCount}</strong> hồ sơ đã nộp</span>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap">
              <button onclick="empViewJobCandidates(${j.id})" style="padding:5px 14px; border-radius:9999px; border:1px solid #0d9488; color:#0d5f57; background:#f0fdfa; font-size:11.5px; font-weight:700; cursor:pointer" title="Xem danh sách ứng viên đã nộp vào tin này">👥 Ứng viên (${realAppCount})</button>
              <button onclick="empEditJob(${j.id})" style="padding:5px 14px; border-radius:9999px; border:1px solid #cbd5e1; color:#334155; background:#fff; font-size:11.5px; font-weight:700; cursor:pointer" title="Chỉnh sửa tin tuyển dụng">✏️ Sửa</button>
              <button onclick="empToggleJobStatus(${j.id})" style="padding:5px 14px; border-radius:9999px; border:1px solid ${isPaused ? '#a7f3d0' : '#fde68a'}; color:${isPaused ? '#047857' : '#b45309'}; background:${isPaused ? '#ecfdf5' : '#fffbeb'}; font-size:11.5px; font-weight:700; cursor:pointer" title="${isPaused ? 'Mở lại tin tuyển dụng' : 'Tạm dừng tuyển dụng'}">${isPaused ? '▶ Mở lại' : '⏸ Tạm dừng'}</button>
              <button onclick="empDeleteJobCard(this, ${j.id})" style="padding:5px 14px; border-radius:9999px; border:1px solid #fecdd3; color:#e11d48; background:#fff; font-size:11.5px; font-weight:700; cursor:pointer" title="Xóa tin tuyển dụng">🗑 Xóa</button>
            </div>
          </div>
        </div>`;
      }).join('');
    }

    async function renderEmployerPortalJobsTab() {
      await loadEmployerPortalJobs();
    }

    function empPromptAddTag() {
      const tag = prompt("Nhập tên kỹ năng cần thêm (ví dụ: Redis, Kubernetes, React):");
      if (!tag || !tag.trim()) return;
      const trimmed = tag.trim();
      const container = document.getElementById("empSkillTagsContainer");
      if (!container) return;
      const span = document.createElement("span");
      span.className = "emp-form-skill-tag";
      span.style.cssText = "background:#dcfce7; color:#0f766e; font-size:12px; font-weight:700; padding:4px 12px; border-radius:9999px; display:inline-flex; align-items:center; gap:6px";
      span.innerHTML = `${trimmed} <span onclick="empRemoveTag(this)" style="cursor:pointer; font-weight:900">✕</span>`;
      const addBtn = container.querySelector("button");
      if (addBtn) {
        container.insertBefore(span, addBtn);
      } else {
        container.appendChild(span);
      }
    }

    function empRemoveTag(el) {
      if (el && el.parentElement) {
        el.parentElement.remove();
      }
    }

    async function empHandleSubmitJob(event) {
      event.preventDefault();
      const button = event.submitter;
      if (button?.disabled) return;
      if (button) button.disabled = true;
      try {
        const formValue = id => document.getElementById(id)?.value.trim() || '';
        const skills = [...document.querySelectorAll('#empSkillTagsContainer .emp-form-skill-tag')]
          .map(tag => tag.textContent.replace('✕', '').trim()).filter(Boolean);
        await saveEmployerJob({
          title: formValue('empJobTitleInput'),
          company: formValue('empJobCompanyInput') || currentUser?.company_name,
          location: formValue('empJobLocationInput') || 'Cần Thơ',
          industry: formValue('empJobIndustryInput') || 'IT',
          salary_min: employerSalary(formValue('empJobSalaryMinInput')),
          salary_max: employerSalary(formValue('empJobSalaryMaxInput')),
          description: formValue('empJobDescInput'),
          skills
        });
        alert('Đăng tin tuyển dụng thành công!');
      } catch (error) {
        alert(error.message);
      } finally {
        if (button) button.disabled = false;
      }
    }

    async function empDeleteJobCard(button, id) {
      if (button.disabled || !confirm('Bạn có chắc chắn muốn xóa tin tuyển dụng này?')) return;
      button.disabled = true;
      try {
        await employerRequest(`/jobs/${id}`, {method: 'DELETE'});
        await loadEmployerPortalJobs();
      } catch (error) {
        alert(error.message);
      } finally {
        button.disabled = false;
      }
    }

    // Candidate Management logic matching Mockup Media 2
    function getEmployerCandidatesList() {
      return (window.SkillGapEvidence?.applications() || []).map(a => ({
        ...a, name: a.candidate_name, email: a.candidate_email, jobId: a.job_id
      }));
    }
    function renderEmployerCandidatesList(tab = 'candidates') {
      if (!window.SkillGapEvidence) {
        window.evidenceMountPending = tab || 'candidates';
        return;
      }
      const targetId = tab === 'recruitment' ? 'empTabRecruitment' : 'empTabCandidates';
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        targetEl.style.display = 'block';
        window.SkillGapEvidence.mount(targetEl, window.evidencePreferredJob, tab === 'recruitment' ? 'quick' : 'evidence');
      }
      window.evidencePreferredJob = null;
    }

    const EMP_MARKET_SKILLS = {
      IT: {
        skills: [
          { name: 'Python', demand: 91.1, supply: 32.4, gap: 58.7 },
          { name: 'Machine Learning', demand: 78.4, supply: 18.1, gap: 60.3 },
          { name: 'Data Analysis', demand: 74.2, supply: 29.8, gap: 44.4 },
          { name: 'ReactJS', demand: 68.7, supply: 38.3, gap: 30.4 },
          { name: 'Docker & DevOps', demand: 62.4, supply: 21.9, gap: 40.5 },
          { name: 'SQL & Database', demand: 58.7, supply: 44.6, gap: 14.1 },
          { name: 'Cloud (AWS/GCP)', demand: 52.6, supply: 15.5, gap: 37.1 },
          { name: 'Cybersecurity', demand: 48.4, supply: 12.3, gap: 36.1 }
        ],
        aiSuggestions: [
          {
            title: 'Machine Learning · thiếu 60,3%',
            content: 'Cân nhắc nhận ứng viên có nền tảng Python và đào tạo ML trong 3 tháng đầu, thay vì bắt buộc kinh nghiệm ML trong mô tả công việc.'
          },
          {
            title: 'Python · thiếu 58,7%',
            content: 'Đây là kỹ năng khan hiếm nhất. Nên nêu rõ lộ trình thử việc và cân nhắc mức lương cao hơn khung 15–25 triệu để cạnh tranh.'
          },
          {
            title: 'Cloud · thiếu 37,1%',
            content: 'Chuyển Cloud từ "bắt buộc" sang "ưu tiên" để mở rộng nguồn ứng viên mà vẫn giữ chất lượng.'
          }
        ]
      },
      tourism: {
        skills: [
          { name: 'Tiếng Anh giao tiếp Quốc tế', demand: 88.5, supply: 41.2, gap: 47.3 },
          { name: 'Quản trị Khách sạn & PMS', demand: 72.4, supply: 33.0, gap: 39.4 },
          { name: 'Tiếng Trung du lịch', demand: 58.0, supply: 21.5, gap: 36.5 },
          { name: 'Xử lý khủng hoảng dịch vụ', demand: 65.2, supply: 38.1, gap: 27.1 },
          { name: 'Digital Marketing & OTA Channel', demand: 54.0, supply: 30.5, gap: 23.5 }
        ],
        aiSuggestions: [
          {
            title: 'Tiếng Anh giao tiếp · thiếu 47,3%',
            content: 'Nguồn nhân lực thạo ngoại ngữ tại ĐBSCL có sự phân hóa lớn. Doanh nghiệp có thể tài trợ khóa đào tạo tiếng Anh chuyên ngành sau khi nhận việc.'
          },
          {
            title: 'PMS System · thiếu 39,4%',
            content: 'Nên kiểm tra khả năng tiếp thu công nghệ thay vì đòi hỏi chứng chỉ phần mềm quản lý phòng cụ thể.'
          }
        ]
      },
      logistics: {
        skills: [
          { name: 'Quản lý chuỗi cung ứng SCM', demand: 82.0, supply: 29.4, gap: 52.6 },
          { name: 'Khai báo Hải quan & Incoterms', demand: 76.5, supply: 35.0, gap: 41.5 },
          { name: 'Phần mềm ERP / SAP Logistics', demand: 64.0, supply: 25.2, gap: 38.8 },
          { name: 'Tiếng Anh Logistics thương mại', demand: 71.0, supply: 38.5, gap: 32.5 },
          { name: 'Quản trị Kho bãi WMS', demand: 59.0, supply: 34.0, gap: 25.0 }
        ],
        aiSuggestions: [
          {
            title: 'Quản lý chuỗi cung ứng · thiếu 52,6%',
            content: 'Ưu tiên tuyển các ứng viên có tư duy phân tích luồng vận tải và đào tạo nghiệp vụ cảng thực tế theo quy trình công ty.'
          },
          {
            title: 'Phần mềm ERP · thiếu 38,8%',
            content: 'Có thể tuyển nhân sự biết Excel nâng cao hoặc các phần mềm kho cơ bản rồi chuyển giao hướng dẫn SAP.'
          }
        ]
      },
      economics: {
        skills: [
          { name: 'Phân tích Dữ liệu Power BI', demand: 85.0, supply: 32.0, gap: 53.0 },
          { name: 'Phần mềm Kế toán MISA / FAST', demand: 78.0, supply: 42.0, gap: 36.0 },
          { name: 'Phân tích Báo cáo Tài chính', demand: 68.0, supply: 35.0, gap: 33.0 },
          { name: 'Digital Marketing đa kênh', demand: 74.0, supply: 45.0, gap: 29.0 },
          { name: 'Kỹ năng Đàm phán & Thuyết trình', demand: 66.0, supply: 40.0, gap: 26.0 }
        ],
        aiSuggestions: [
          {
            title: 'Phân tích Power BI · thiếu 53,0%',
            content: 'Nhu cầu BI tăng vọt nhưng sinh viên chủ yếu được dạy Excel. Cân nhắc hỗ trợ ứng viên nâng cấp kỹ năng Dashboarding trong kỳ thử việc.'
          }
        ]
      },
      agriculture: {
        skills: [
          { name: 'IoT & Cảm biến Nông nghiệp', demand: 75.0, supply: 18.0, gap: 57.0 },
          { name: 'Tiêu chuẩn VietGAP / GlobalGAP', demand: 82.0, supply: 34.0, gap: 48.0 },
          { name: 'Bảo quản chế biến sau thu hoạch', demand: 69.0, supply: 28.0, gap: 41.0 },
          { name: 'Thương mại điện tử nông sản', demand: 63.0, supply: 31.0, gap: 32.0 }
        ],
        aiSuggestions: [
          {
            title: 'IoT Nông nghiệp · thiếu 57,0%',
            content: 'Kỹ sư nông nghiệp kết hợp công nghệ cao rất hiếm tại ĐBSCL. Hãy hợp tác trực tiếp với các viện nghiên cứu hoặc trường ĐH để đặt hàng trước.'
          }
        ]
      }
    };

    let empCurrentSelectedIndustry = 'IT';

    function empSelectSkillsIndustry(indId) {
      empCurrentSelectedIndustry = indId;
      document.querySelectorAll('#empSkillsIndustryPills .emp-ind-btn').forEach(btn => {
        btn.style.background = '#fff';
        btn.style.color = '#334155';
        btn.style.border = '1px solid #e2e8f0';
        btn.style.fontWeight = '600';
      });
      const activeBtn = document.getElementById(`empIndBtn-${indId}`);
      if (activeBtn) {
        activeBtn.style.background = '#115e59';
        activeBtn.style.color = '#fff';
        activeBtn.style.border = 'none';
        activeBtn.style.fontWeight = '700';
      }
      renderEmployerMarketSkillsTab();
    }

    let empIndustryTop10ChartInst = null;

    function renderEmployerMarketSkillsTab() {
      dashboardUpdateSkillGroupTitle('employer');
      const live = window.liveDashboardData;
      const avail = live && live.data_availability ? live.data_availability : null;
      const liveInd = live && live.industries_detail ? live.industries_detail[empCurrentSelectedIndustry] : null;
      const data = liveInd ? {
        label: liveInd.label,
        jobs: liveInd.jobs || 0,
        avgSalary: liveInd.avg_salary || 'Chưa có dữ liệu',
        topMissing: liveInd.top_missing || 'Chưa có dữ liệu',
        skills: liveInd.skills || [],
        has_data: !!liveInd.has_data,
        has_survey_data: !!liveInd.has_survey_data,
        has_gap_data: !!liveInd.has_gap_data
      } : {
        label: empCurrentSelectedIndustry,
        jobs: 0,
        avgSalary: 'Chưa có dữ liệu',
        topMissing: 'Chưa có dữ liệu',
        skills: [],
        has_data: false,
        has_survey_data: false,
        has_gap_data: false
      };

      // 1. Đồng bộ Badge và Select box Tỉnh / Vùng miền của Employer
      const empSelect = document.getElementById('empLocationSelect');
      if (empSelect && currentGlobalLocation) empSelect.value = currentGlobalLocation;

      const empBadge = document.getElementById('empLocationBadge');
      if (empBadge) {
        const locName = (live && live.filters && live.filters.location_name) ? live.filters.location_name : 'Toàn quốc (Cả nước)';
        const perLabel = (live && live.filters && live.filters.period_label) ? ` · ${live.filters.period_label}` : '';
        empBadge.textContent = `📍 ${locName}${perLabel}`;
      }

      // 2. Cập nhật 3 Thẻ KPI thị trường của Nhà tuyển dụng
      const kpiJobsEl = document.getElementById('empExploreKpiJobs');
      const kpiSalaryEl = document.getElementById('empExploreKpiSalary');
      const kpiMissingEl = document.getElementById('empExploreKpiMissing');

      if (kpiJobsEl) kpiJobsEl.textContent = (data.jobs || 0).toLocaleString('vi-VN');
      if (kpiSalaryEl) kpiSalaryEl.textContent = data.avgSalary || 'Chưa có dữ liệu';
      if (kpiMissingEl) kpiMissingEl.textContent = data.topMissing || 'Chưa có dữ liệu';

      // 3. Cập nhật Badge tiêu đề biểu đồ
      const barBadge = document.getElementById('empIndustryBarChartBadge');
      if (barBadge) barBadge.textContent = data.label || empCurrentSelectedIndustry;

      // 4. Render Biểu đồ cột Top 10 Kỹ Năng (Chart.js)
      const canvas = document.getElementById('empIndustryTop10BarChart');
      if (canvas && typeof Chart !== 'undefined') {
        if (empIndustryTop10ChartInst) {
          empIndustryTop10ChartInst.destroy();
          empIndustryTop10ChartInst = null;
        }
        if (!data.has_data || !data.skills || data.skills.length === 0) {
          const msg = (avail && avail.empty_message)
            ? avail.empty_message
            : 'Chưa có dữ liệu kỹ năng ngành cho địa bàn và kỳ báo cáo được lựa chọn.';
          setChartEmptyState(canvas, msg);
          return;
        }
        clearChartEmptyState(canvas);
        const top10 = dashboardSelectSkillGroup(data.skills, window.dashboardSkillChartGroup.employer);
        const labels = top10.map(s => s.skill || s.name);
        const demands = top10.map(s => s.demand);
        const supplies = top10.map(s => s.supply);
        const gaps = top10.map(s => s.gap);

        empIndustryTop10ChartInst = dashboardCreateSkillChart(canvas, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [
              {
                label: 'Nhu cầu (Demand)',
                data: demands,
                backgroundColor: '#e11d48',
                borderRadius: 6,
                borderSkipped: false,
                barPercentage: 0.85,
                categoryPercentage: 0.75
              },
              {
                label: 'Nguồn cung (Supply)',
                data: supplies,
                backgroundColor: '#0d9488',
                borderRadius: 6,
                borderSkipped: false,
                barPercentage: 0.85,
                categoryPercentage: 0.75
              },
              {
                label: 'Chênh lệch (Gap)',
                data: gaps,
                backgroundColor: '#8b5cf6',
                borderRadius: 6,
                borderSkipped: false,
                barPercentage: 0.85,
                categoryPercentage: 0.75
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
              mode: 'index',
              intersect: false
            },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                titleFont: { family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '700', size: 13 },
                bodyFont: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 12 },
                padding: 12,
                cornerRadius: 10,
                callbacks: {
                  label: function(context) {
                    return `  ${context.dataset.label}: ${context.raw}%`;
                  }
                }
              }
            },
            scales: {
              x: {
                grid: { display: true, color: 'rgba(0, 0, 0, 0.05)' },
                ticks: {
                  font: { family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '600', size: 11 },
                  color: '#334155',
                  maxRotation: 30,
                  minRotation: 0
                }
              },
              y: {
                min: 0,
                max: 100,
                grid: { display: true, color: 'rgba(0, 0, 0, 0.06)' },
                ticks: {
                  font: { family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '600', size: 11 },
                  color: '#64748b',
                  stepSize: 10,
                  callback: function(val) { return val + '%'; }
                }
              }
            }
          }
        }, 'employer');
      }

      // 5. Render Bảng Đối Sánh Kỹ Năng Trọng Điểm
      const tableBody = document.getElementById('empUnifiedSkillsTableBody');
      if (tableBody) {
        const sortedSkills = [...(data.skills || [])].sort((a, b) => (b.gap || 0) - (a.gap || 0));
        tableBody.innerHTML = sortedSkills.map((s, idx) => {
          const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : (idx + 1);
          const skillName = s.skill || s.name;
          const isSoft = s.type === 'Kỹ năng mềm' || s.group === 'Kỹ năng mềm' || s.group === 'Mềm' || s.group === 'Ngoại ngữ';
          const typeBadge = isSoft
            ? '<span style="background:#f3e8ff;color:#7e22ce;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;margin-left:6px">Kỹ năng mềm</span>'
            : '<span style="background:#eff6ff;color:#2563eb;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;margin-left:6px">Chuyên môn</span>';

          const trendHtml = s.trend
            ? `<span style="font-weight:800;color:${s.trend.startsWith('+') ? '#059669' : '#dc2626'};font-size:11.5px">${s.trend.startsWith('+') ? '🔺' : '🔻'} ${s.trend}</span>`
            : '<span style="color:#94a3b8;font-size:11.5px">—</span>';

          let badgeBg = '#ffe4e6';
          let badgeColor = '#e11d48';
          if (s.gap < 25) {
            badgeBg = '#dcfce7';
            badgeColor = '#0f766e';
          } else if (s.gap < 40) {
            badgeBg = '#fef3c7';
            badgeColor = '#b45309';
          }

          return `
            <tr style="border-bottom:1px solid #f1f5f9; transition:background 0.15s ease" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
              <td style="padding:12px 6px; text-align:center; font-weight:800; color:${idx < 3 ? '#b45309' : '#64748b'}; font-size:13.5px">${medal}</td>
              <td style="padding:12px 10px">
                <div style="font-weight:800; color:#0f172a; font-size:13.5px; display:flex; align-items:center; flex-wrap:wrap">
                  ${skillName} ${typeBadge}
                </div>
                <div style="font-size:11px; color:#64748b; margin-top:2px">Nhóm: <strong>${s.group || data.label}</strong></div>
              </td>
              <td style="padding:12px 10px">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px">
                  <span style="font-weight:800; color:#0d5f57; font-size:12.5px">${s.demand}%</span>
                </div>
                <div style="width:100%; height:7px; background:#e2e8f0; border-radius:4px; overflow:hidden">
                  <div style="width:${Math.min(s.demand, 100)}%; height:100%; background:#0d5f57; border-radius:4px"></div>
                </div>
              </td>
              <td style="padding:12px 10px">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px">
                  <span style="font-weight:800; color:#d97706; font-size:12.5px">${s.supply}%</span>
                </div>
                <div style="width:100%; height:7px; background:#e2e8f0; border-radius:4px; overflow:hidden">
                  <div style="width:${Math.min(s.supply, 100)}%; height:100%; background:#f59e0b; border-radius:4px"></div>
                </div>
              </td>
              <td style="padding:12px 10px">
                <div style="margin-bottom:3px">
                  <span style="background:${badgeBg}; color:${badgeColor}; font-size:11px; font-weight:800; padding:2px 8px; border-radius:9999px; display:inline-block">
                    Thiếu ${s.gap}%
                  </span>
                </div>
                <div style="width:100%; height:6px; background:#ffe4e6; border-radius:4px; overflow:hidden">
                  <div style="width:${Math.min(s.gap * 1.3, 100)}%; height:100%; background:#e11d48; border-radius:4px"></div>
                </div>
              </td>
              <td style="padding:12px 6px; text-align:center">${trendHtml}</td>
              <td style="padding:12px 8px; text-align:right">
                <button type="button" onclick="empApplyAiSuggestionToJob('${skillName.replace(/'/g, "\\'")}')" style="padding:5px 12px; background:#f0fdfa; border:1px solid #0d9488; color:#0d5f57; border-radius:9999px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap; transition:all 0.15s" onmouseover="this.style.background='#ccfbf1'" onmouseout="this.style.background='#f0fdfa'">
                  ✨ Tạo tin
                </button>
              </td>
            </tr>
          `;
        }).join('');
      }

      // 6. Render Khối GỢI Ý TỪ AI
      const sugContainer = document.getElementById('empAiSuggestionsContainer');
      if (sugContainer) {
        const suggestions = data.aiSuggestions || [];
        sugContainer.innerHTML = suggestions.map(sug => `
          <div style="background:#f8fafc; border-radius:18px; border:1px solid #e2e8f0; padding:18px; box-shadow:0 2px 8px rgba(0,0,0,0.03)">
            <div style="font-size:13.5px; font-weight:800; color:#0f172a; margin-bottom:6px">
              ${sug.title}
            </div>
            <p style="font-size:12.5px; color:#475569; line-height:1.6; margin:0 0 12px">
              ${sug.content}
            </p>
            <button onclick="empApplyAiSuggestionToJob('${sug.title.replace(/'/g, "\\'")}')" style="background:#0d5f57; border:none; color:#ffffff; font-size:11.5px; font-weight:800; padding:7px 16px; border-radius:9999px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 2px 8px rgba(13,95,87,0.25); transition:all 0.15s" onmouseover="this.style.background='#0a4b44'" onmouseout="this.style.background='#0d5f57'">
              ✨ Tạo tin theo gợi ý AI
            </button>
          </div>
        `).join('');
      }
      dashboardOrientSkillChart(empIndustryTop10ChartInst, 'employer');
    }

    // ══════════════════════════════════════════════════════════════════
    // TAB 5: HỒ SƠ CÔNG TY (KHỚP 100% MOCKUP IMAGE 2)
    // ══════════════════════════════════════════════════════════════════
    function empSyncProfilePreview() {
      const rep = document.getElementById('empProfileInputRepresentative')?.value || 'Nguyễn Minh Khoa';
      const comp = document.getElementById('empProfileInputCompanyName')?.value || 'Mekong Tech';
      const culture = document.getElementById('empProfileInputCulture')?.value || '';
      const size = document.getElementById('empProfileInputSize')?.value || '51-200 nhân viên';
      const address = document.getElementById('empProfileInputAddress')?.value || 'Cần Thơ';
      const perks = document.getElementById('empProfileInputPerks')?.value || '';
      const logoUrl = document.getElementById('empProfileInputLogoUrl')?.value || '';

      const nameEl = document.getElementById('empPreviewCompanyName');
      if (nameEl) nameEl.textContent = comp;

      const repEl = document.getElementById('empPreviewRepresentative');
      if (repEl) repEl.textContent = `Người đại diện: ${rep}`;

      const metaEl = document.getElementById('empPreviewMeta');
      if (metaEl) {
        metaEl.textContent = `🏢 ${size} · 📍 ${address.split(',').pop()?.trim() || 'Cần Thơ'}`;
      }

      const descEl = document.getElementById('empPreviewDescription');
      if (descEl) {
        descEl.textContent = culture || 'Mekong Tech là công ty phần mềm tại Cần Thơ, hơn 80 kỹ sư...';
      }

      const subEl = document.getElementById('empPreviewJobSub');
      if (subEl) {
        subEl.textContent = `${comp} · Cần Thơ · 15–25 triệu`;
      }

      const logoBox = document.getElementById('empPreviewLogoBox');
      if (logoBox) {
        if (logoUrl && (logoUrl.startsWith('http') || logoUrl.startsWith('data:image'))) {
          logoBox.innerHTML = `<img src="${logoUrl}" alt="${comp}" style="width:100%; height:100%; border-radius:12px; object-fit:cover" onerror="this.parentElement.textContent='${(comp.trim() || 'M').charAt(0).toUpperCase()}'">`;
        } else {
          logoBox.textContent = (comp.trim() || 'M').charAt(0).toUpperCase();
        }
      }

      const perksContainer = document.getElementById('empPreviewPerksTags');
      if (perksContainer && perks) {
        const perkItems = perks.split(',').map(p => p.trim()).filter(Boolean);
        perksContainer.innerHTML = perkItems.map(p => `
          <span style="background:#f0fdfa; color:#0d5f57; font-size:11px; font-weight:700; padding:3px 10px; border-radius:9999px">🎁 ${p}</span>
        `).join('');
      }
    }

    function empHandleLogoFileSelect(event) {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = e => {
        const dataUrl = e.target.result;
        const logoInp = document.getElementById('empProfileInputLogoUrl');
        if (logoInp) logoInp.value = dataUrl;
        empSyncProfilePreview();
        if (typeof showJobModalToast === 'function') showJobModalToast('📁 Đã tải logo công ty thành công!');
      };
      reader.readAsDataURL(file);
    }

    function empApplyAiSuggestionToJob(suggestionTitle) {
      openJobModal();
      setTimeout(() => {
        const titleEl = document.getElementById('jobModalTitle');
        const indEl = document.getElementById('jobModalIndustry');
        const descEl = document.getElementById('jobModalDesc');

        let jobName = 'Software Engineer (AI Recommended)';
        let industryName = 'Công nghệ thông tin';
        let recommendedSkills = ['Python', 'SQL', 'Git', 'REST API', 'Docker'];

        if (suggestionTitle.includes('DevOps') || suggestionTitle.includes('Docker')) {
          jobName = 'Backend Engineer (Tối ưu kỹ năng)';
          recommendedSkills = ['Python', 'FastAPI', 'SQL', 'Git'];
        } else if (suggestionTitle.includes('Nông nghiệp') || empCurrentSelectedIndustry === 'agriculture') {
          jobName = 'Kỹ sư Nông nghiệp Công nghệ cao';
          industryName = 'Nông nghiệp công nghệ cao';
          recommendedSkills = ['IoT Nông nghiệp', 'Phân tích dữ liệu mùa vụ', 'Cảm biến'];
        } else if (suggestionTitle.includes('Logistics') || empCurrentSelectedIndustry === 'logistics') {
          jobName = 'Chuyên viên Vận hành Logistics';
          industryName = 'Logistics & Xuất nhập khẩu';
          recommendedSkills = ['Quản lý kho WMS', 'Khai báo Hải quan', 'Excel nâng cao'];
        }

        if (titleEl) titleEl.value = jobName;
        if (indEl) indEl.value = industryName;
        if (descEl) descEl.value = `Tuyển dụng vị trí ${jobName} được tối ưu hóa cấu trúc kỹ năng dựa theo phân tích khoảng cách cung - cầu thị trường lao động ĐBSCL.`;

        // Pre-fill skills
        const tagsContainer = document.getElementById('jobModalSkillTags');
        if (tagsContainer) {
          tagsContainer.querySelectorAll('.jm-skill-tag').forEach(t => t.remove());
          recommendedSkills.forEach(skill => {
            const span = document.createElement('span');
            span.className = 'jm-skill-tag';
            span.style.cssText = 'background:#dcfce7;color:#065f46;font-size:12.5px;font-weight:700;padding:5px 12px;border-radius:9999px;display:inline-flex;align-items:center;gap:6px';
            span.innerHTML = escapeHtml(skill) + ' <span onclick="jobModalRemoveSkillTag(this)" style="cursor:pointer;font-weight:900;color:#dc2626;font-size:14px">✕</span>';
            const addBtn = tagsContainer.querySelector('button');
            if (addBtn) tagsContainer.insertBefore(span, addBtn);
            else tagsContainer.appendChild(span);
          });
        }

        if (typeof showJobModalToast === 'function') {
          showJobModalToast('✨ Đã tự động tạo mẫu tin theo khuyến nghị AI!');
        }
      }, 150);
    }

    function renderEmployerProfileTab() {
      try {
        const raw = localStorage.getItem('current_user');
        if (raw) {
          const u = JSON.parse(raw);
          if (u.full_name) {
            const inpRep = document.getElementById('empProfileInputRepresentative');
            if (inpRep) inpRep.value = u.full_name;
          }
          if (u.company_name) {
            const inpComp = document.getElementById('empProfileInputCompanyName');
            if (inpComp) inpComp.value = u.company_name;
          }
          if (u.company_logo_url) {
            const inpLogo = document.getElementById('empProfileInputLogoUrl');
            if (inpLogo) inpLogo.value = u.company_logo_url;
          }
          if (u.company_description) {
            const inpCulture = document.getElementById('empProfileInputCulture');
            if (inpCulture) inpCulture.value = u.company_description;
          }
        }
      } catch(e) {}
      empSyncProfilePreview();
    }

    // ══════════════════════════════════════════════════════════════════
    // EMPLOYER UTILITY ACTIONS: View Candidates, Edit Job, Toggle Status
    // ══════════════════════════════════════════════════════════════════

    function empViewJobCandidates(jobId) {
      window.evidencePreferredJob = jobId;
      switchEmpTab('candidates');
    }

    function empEditJob(jobId) {
      const job = empPortalJobsData.find(j => j.id === jobId);
      if (!job) return;
      window._editingJobId = jobId;
      openJobModal();
      const mainTitle = document.getElementById('jobModalMainTitle');
      if (mainTitle) mainTitle.textContent = '✏️ Chỉnh Sửa Tin Tuyển Dụng';
      setTimeout(() => {
        const titleEl = document.getElementById('jobModalTitle');
        if (titleEl) titleEl.value = job.title || '';
        const compEl = document.getElementById('jobModalCompany');
        if (compEl) compEl.value = job.company || currentUser?.company_name || '';
        const cityEl = document.getElementById('jobModalCity');
        if (cityEl) cityEl.value = '';
        const addressEl = document.getElementById('jobModalAddress');
        if (addressEl) {
          addressEl.value = job.location || '';
          if (typeof jobModalUpdateAddressCounter === 'function') jobModalUpdateAddressCounter();
        }
        const industryEl = document.getElementById('jobModalIndustry');
        if (industryEl && job.industry) industryEl.value = job.industry;
        const minEl = document.getElementById('jobModalSalaryMin');
        if (minEl && job.salary_min) minEl.value = (job.salary_min / 1000000).toFixed(0);
        const maxEl = document.getElementById('jobModalSalaryMax');
        if (maxEl && job.salary_max) maxEl.value = (job.salary_max / 1000000).toFixed(0);
        const descEl = document.getElementById('jobModalDesc');
        if (descEl && job.description) descEl.value = job.description;

        // Clear existing skill tags and add this job's skills
        const tagsContainer = document.getElementById('jobModalSkillTags');
        if (tagsContainer) {
          tagsContainer.querySelectorAll('.jm-skill-tag').forEach(t => t.remove());
          (job.skills || []).forEach(skill => {
            const span = document.createElement('span');
            span.className = 'jm-skill-tag';
            span.style.cssText = 'background:#dcfce7;color:#065f46;font-size:12.5px;font-weight:700;padding:5px 12px;border-radius:9999px;display:inline-flex;align-items:center;gap:6px';
            span.innerHTML = skill + ' <span onclick="jobModalRemoveSkillTag(this)" style="cursor:pointer;font-weight:900;color:#dc2626;font-size:14px">✕</span>';
            const addBtn = tagsContainer.querySelector('button');
            if (addBtn) tagsContainer.insertBefore(span, addBtn);
            else tagsContainer.appendChild(span);
          });
        }

        // Store editing job id for update logic
        window._editingJobId = jobId;
      }, 200);
    }

    function empToggleJobStatus(jobId) {
      const job = empPortalJobsData.find(j => j.id === jobId);
      if (!job) return;
      const currentStatus = job.status || 'Đang mở';
      if (currentStatus === 'Tạm dừng') {
        job.status = 'Đang mở';
        if (typeof showJobModalToast === 'function') showJobModalToast('✅ Tin tuyển dụng đã được mở lại!');
      } else {
        job.status = 'Tạm dừng';
        if (typeof showJobModalToast === 'function') showJobModalToast('⏸ Tin tuyển dụng đã được tạm dừng.');
      }
      // Sync with global_job_postings
      try {
        const raw = localStorage.getItem('global_job_postings');
        if (raw) {
          const list = JSON.parse(raw);
          const found = list.find(x => x.id === jobId);
          if (found) {
            found.status = job.status;
            localStorage.setItem('global_job_postings', JSON.stringify(list));
          }
        }
      } catch(e) {}
      renderEmployerJobsList();
      renderEmpDashboardKPI();
      renderEmpRecentJobsTable();
    }

    // ══════════════════════════════════════════════════════════════════
    // DYNAMIC DASHBOARD KPI & RECENT JOBS TABLE
    // ══════════════════════════════════════════════════════════════════

    function renderEmpDashboardKPI() {
      // Count open jobs (not paused, not expired)
      const openJobs = empPortalJobsData.filter(j => !j.status || j.status === 'Đang mở').length;
      const kpiJobs = document.getElementById('empKpiOpenJobs');
      if (kpiJobs) kpiJobs.textContent = employerJobsError ? '—' : openJobs;

      // Count total applications from real DB jobs
      let totalApps = 0;
      empPortalJobsData.forEach(j => { totalApps += (j.applications_count || 0); });
      const kpiApps = document.getElementById('empKpiApplications');
      if (kpiApps) kpiApps.textContent = employerJobsError ? '—' : totalApps;

      // Sub-text for KPI cards
      const pausedCount = empPortalJobsData.filter(j => j.status === 'Tạm dừng').length;
      const kpiJobsSub = document.getElementById('empKpiOpenJobsSub');
      if (kpiJobsSub) {
        kpiJobsSub.textContent = openJobs === 0
          ? 'Chưa có tin tuyển dụng nào'
          : (pausedCount > 0 ? `${pausedCount} tin đang tạm dừng` : 'Tất cả tin đang hoạt động');
      }
      const kpiAppsSub = document.getElementById('empKpiApplicationsSub');
      if (kpiAppsSub) {
        kpiAppsSub.textContent = totalApps > 0 ? `Trên ${empPortalJobsData.length} tin tuyển dụng` : 'Chưa có hồ sơ nộp vào';
      }

      // Sync real market KPIs from window.liveDashboardData
      const live = window.liveDashboardData;
      const marketJobsEl = document.getElementById('empKpiViews');
      const marketSubEl = document.getElementById('empKpiMarketSub');
      const topMissingEl = document.getElementById('empKpiTopMissing');
      const syncTextEl = document.getElementById('empOverviewSyncText');
      if (live) {
        const totalMarketJobs = live.kpi?.total_jobs ?? live.total_jobs ?? null;
        if (marketJobsEl && totalMarketJobs !== null) marketJobsEl.textContent = Number(totalMarketJobs).toLocaleString('vi-VN');
        const periodLbl = live.filters?.period_label || 'Kỳ hiện tại';
        const locLbl = live.filters?.location_name || 'Toàn quốc';
        if (marketSubEl) marketSubEl.textContent = `${locLbl} · ${periodLbl}`;
        if (syncTextEl) syncTextEl.textContent = `${periodLbl} · ${locLbl}`;
        const ind = live.industries_detail?.[empCurrentSelectedIndustry || 'IT'] || live.industries_detail?.IT;
        if (topMissingEl) topMissingEl.textContent = ind?.top_missing || 'Chưa có dữ liệu';
      }

      // Update company name on dashboard header
      const dashName = document.getElementById('empDashboardCompanyName');
      if (dashName && currentUser?.company_name) dashName.textContent = currentUser.company_name;
    }

    function renderEmpRecentJobsTable() {
      const tbody = document.getElementById('empRecentJobsTbody');
      if (!tbody) return;

      const recent = [...empPortalJobsData].slice(0, 5);
      if (!recent.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="4" style="padding:32px 14px; text-align:center; color:#64748b">
              <div style="font-size:14px; font-weight:700; color:#334155; margin-bottom:6px">Chưa có tin tuyển dụng nào</div>
              <div style="font-size:12.5px; margin-bottom:14px">Bắt đầu đăng tin tuyển dụng để tiếp nhận hồ sơ và đối chiếu kỹ năng bằng AI.</div>
              <button type="button" onclick="openJobModal()" style="padding:8px 16px; border-radius:10px; border:1.5px solid #0d5f57; background:#f0fdfa; color:#0d5f57; font-size:12.5px; font-weight:800; cursor:pointer">+ Đăng tin đầu tiên</button>
            </td>
          </tr>`;
        return;
      }

      tbody.innerHTML = recent.map((j, idx) => {
        const status = j.status || 'Đang mở';
        const statusClass = status === 'Tạm dừng' ? 'emp-status-expiring' : (status === 'Đã hết hạn' ? 'emp-status-expired' : 'emp-status-open');
        const appCount = j.applications_count || 0;

        return `
          <tr style="border-bottom:${idx < recent.length - 1 ? '1px solid #f1f5f9' : 'none'}">
            <td style="padding:14px 8px; font-weight:700; color:#0f172a">${escapeHtml(j.title)}</td>
            <td style="padding:14px 8px; color:#64748b">${j.posted_date || 'Chưa có ngày đăng'}</td>
            <td style="padding:14px 8px; color:#334155"><strong>${appCount}</strong> hồ sơ</td>
            <td style="padding:14px 8px; text-align:right"><span class="emp-status-badge ${statusClass}">${status}</span></td>
          </tr>`;
      }).join('');
    }

    async function empHandleSaveProfile(event) {
      event.preventDefault();
      const button = event.submitter;
      if (button?.disabled) return;
      const formValue = id => document.getElementById(id)?.value.trim() || '';
      const payload = {
        full_name: formValue('empProfileInputRepresentative'),
        company_name: formValue('empProfileInputCompanyName'),
        company_logo_url: formValue('empProfileInputLogoUrl'),
        company_description: formValue('empProfileInputCulture'),
        company_phone: formValue('empProfileInputPhone')
      };
      if (!payload.full_name || !payload.company_name) {
        alert('Vui lòng nhập họ tên người đại diện và tên doanh nghiệp.');
        return;
      }
      const viewer = currentUser;
      if (button) button.disabled = true;
      try {
        const saved = await employerRequest('/auth/employer/profile', {
          method: 'PUT', body: JSON.stringify(payload)
        });
        if (viewer !== currentUser) return;
        Object.assign(currentUser, saved, { display_name: saved.full_name });
        localStorage.setItem('current_user', JSON.stringify(currentUser));
        updateEmployerPortalInfo();
        alert('Đã lưu hồ sơ công ty.');
      } catch (error) {
        alert(error.message);
      } finally {
        if (button) button.disabled = false;
      }
    }

    // ══════════════════════════════════════════════════════════════════
    // PROVIDER PORTAL CONTROLLER (TRUNG TÂM KHÓA HỌC - KHỚP 100% MOCKUP)
    // ══════════════════════════════════════════════════════════════════
    const PROV_SKILLS_DATA = [
      { id: 1, name: 'Python', industry: 'IT', industryLabel: 'IT', demand: 92, supply: 32, gap: 60, color: '#be123c' },
      { id: 2, name: 'Data Analysis', industry: 'IT', industryLabel: 'IT', demand: 68, supply: 24, gap: 44, color: '#be123c' },
      { id: 3, name: 'Machine Learning', industry: 'IT', industryLabel: 'IT', demand: 55, supply: 12, gap: 43, color: '#be123c' },
      { id: 4, name: 'English', industry: 'all', industryLabel: 'Tất cả', demand: 76.6, supply: 42, gap: 34.6, color: '#d97706' },
      { id: 5, name: 'AI Ethics', industry: 'IT', industryLabel: 'IT', demand: 38, supply: 8, gap: 30, color: '#d97706' },
      { id: 6, name: 'Logistics', industry: 'logistics', industryLabel: 'Logistics', demand: 45, supply: 28, gap: 17, color: '#0d9488' },
      { id: 7, name: 'Communication', industry: 'all', industryLabel: 'Tất cả', demand: 35.3, supply: 18.3, gap: 17, color: '#0d9488' },
      { id: 8, name: 'Digital Marketing', industry: 'economics', industryLabel: 'Kinh tế', demand: 42.7, supply: 26.7, gap: 16, color: '#0d9488' },
      { id: 9, name: 'Problem Solving', industry: 'all', industryLabel: 'Tất cả', demand: 38.1, supply: 22.8, gap: 15.3, color: '#0d9488' },
      { id: 10, name: 'Customer Service', industry: 'tourism', industryLabel: 'Du lịch', demand: 30, supply: 20, gap: 10, color: '#0d9488' }
    ];

    let provCoursesList = [
      {
        id: 1,
        title: 'Generative AI Essentials: Làm Chủ AI Căn Bản Cho Người Mới Bắt Đầu',
        skill: 'Generative AI',
        industry: 'IT',
        package: 'free',
        price: '0 VNĐ',
        platform: 'Mekong Skills',
        status: 'active',
        statusLabel: 'Đang phân phối',
        priority: '1',
        clicks: 128,
        date: '12/10/2026',
        url: 'https://mekongskills.vn/genai-free',
        theme: {
          bg: '#e6f7f5',
          titleColor: '#0a5146',
          badgeColor: '#0a5146'
        },
        outcomes: [
          'Hiểu đúng nguyên lý vận hành của các mô hình GenAI phổ biến',
          'Tự tin ứng dụng ChatGPT, Claude, Gemini vào công việc văn phòng',
          'Soạn thảo văn bản và tóm tắt báo cáo 50 trang trong 30 giây',
          'Đạt điểm tối đa bài test trắc nghiệm và nhận Giấy chứng nhận số'
        ],
        skills: ['Generative AI', 'Prompt căn bản', 'Văn phòng thông minh', 'AI Ethics'],
        tools: ['ChatGPT-4o', 'Claude 3.5 Sonnet', 'Gemini 1.5 Flash']
      },
      {
        id: 2,
        title: 'Masterclass: Xây Dựng Hệ Thống RAG & AI Assistant Doanh Nghiệp',
        skill: 'RAG Architecture',
        industry: 'IT',
        package: 'practice',
        price: '550.000 VNĐ',
        platform: 'Mekong Skills Enterprise Lab',
        status: 'active',
        statusLabel: 'Đang phân phối',
        priority: '1',
        clicks: 96,
        date: '08/10/2026',
        url: 'https://mekongskills.vn/rag-masterclass',
        theme: {
          bg: '#fffbeb',
          titleColor: '#92400e',
          badgeColor: '#b45309'
        },
        outcomes: [
          'Tự tay xây dựng và triển khai Trợ lý tra cứu văn bản nội bộ 1.000 trang',
          'Làm chủ Vector Database (ChromaDB, Pinecone) và LangChain',
          'Tối ưu hóa thời gian phản hồi dưới 1.5 giây và hạn chế ảo giác',
          'Deploy hoàn thiện sản phẩm lên môi trường Docker'
        ],
        skills: ['RAG Pipeline', 'LangChain', 'Vector DB', 'FastAPI'],
        tools: ['ChromaDB', 'LangChain', 'FastAPI', 'Docker']
      },
      {
        id: 3,
        title: 'AI Data Analytics: Tự Động Hóa Báo Cáo Kinh Doanh với Python & LLM',
        skill: 'Data Analysis',
        industry: 'economics',
        package: 'practice',
        price: '650.000 VNĐ',
        platform: 'Mekong Skills & TMA',
        status: 'active',
        statusLabel: 'Đang phân phối',
        priority: '2',
        clicks: 74,
        date: '02/10/2026',
        url: 'https://mekongskills.vn/ai-data-analytics',
        theme: {
          bg: '#fffbeb',
          titleColor: '#92400e',
          badgeColor: '#b45309'
        },
        outcomes: [
          'Chấm dứt việc làm báo cáo Excel thủ công hàng tuần',
          'Ứng dụng Python và LLM API để trích xuất insight từ dữ liệu thô',
          'Tự động vẽ biểu đồ trực quan hóa doanh thu và xu hướng thị trường ĐBSCL',
          'Phát hiện giao dịch tài chính bất thường với độ chính xác 96%'
        ],
        skills: ['Python Data', 'LLM API', 'Business Intelligence', 'Data Automation'],
        tools: ['Python', 'Pandas', 'Gemini API', 'PowerBI']
      },
      {
        id: 4,
        title: 'AI Engineering & MLOps Specialization: Triển Khai Hệ Thống AI Quy Mô Lớn',
        skill: 'MLOps & Cloud',
        industry: 'IT',
        package: 'pro',
        price: '2.450.000 VNĐ',
        platform: 'Mekong Skills Academy',
        status: 'active',
        statusLabel: 'Đang phân phối',
        priority: '1 (VIP)',
        clicks: 61,
        date: '25/09/2026',
        url: 'https://mekongskills.vn/mlops-pro',
        theme: {
          bg: '#f5f3ff',
          titleColor: '#581c87',
          badgeColor: '#6d28d9'
        },
        outcomes: [
          'Làm chủ quy trình đưa mô hình AI vào môi trường Production thực tế',
          'Xây dựng CI/CD pipeline tự động hóa kiểm thử và deploy mô hình',
          'Được Mentor 1-on-1 Code Review hàng tuần cùng chuyên gia',
          'Hoàn thành đồ án Capstone và được cam kết giới thiệu 95+ doanh nghiệp đối tác'
        ],
        skills: ['MLOps', 'Model Serving', 'CI/CD for ML', 'Cloud Architecture'],
        tools: ['Docker', 'Kubernetes', 'MLflow', 'FastAPI', 'AWS/GCP']
      }];

    let provCurrentStatusFilter = 'all';
    let provCurrentIndustryFilter = 'all';
    let provCurrentSkillFilter = 'all';
    let provCurrentViewMode = 'grid';

