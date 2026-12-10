    function renderWorkers() {
      const tbody = document.getElementById('workersTableBody');
      if (!tbody) return;
      tbody.innerHTML = WORKERS_DATA.map(w => {
        const chips = w.skills.map(s => `<span class="chip blue">${s}</span>`).join(' ');
        const statusMap = { active: 'active', pending: 'pending', inactive: 'inactive' };
        const statusLabel = { active: '✅ Đã phân tích', pending: '⏳ Chờ xử lý', inactive: '❌ Không hoạt động' };
        return `<tr>
      <td>${w.id}</td>
      <td class="skill-name-cell">${w.name}</td>
      <td>${w.major}</td>
      <td style="color:var(--text2)">${w.school}</td>
      <td style="display:flex;flex-wrap:wrap;gap:4px;padding-top:11px">${chips}</td>
      <td><span class="chip green">${w.match}</span></td>
      <td><span class="status-dot ${statusMap[w.status]}"></span>${statusLabel[w.status]}</td>
      <td><button class="action-btn">Chi tiết</button></td>
    </tr>`;
      }).join('');
    }

    // ══════════════════════════════════════════════════════
    //  EMPLOYERS
    // ══════════════════════════════════════════════════════
    function renderEmployers() {
      const grid = document.getElementById('jobPostsGrid');
      if (!grid) return;
      grid.innerHTML = JOBS_DATA.map(j => {
        const skillTagsHTML = j.skills.map(s => {
          const cls = getSkillTagClass(s);
          return `<span class="${cls}">${s}</span>`;
        }).join('');
        return `
    <div class="job-post-card">
      <div class="job-post-title">${j.title}</div>
      <div class="job-post-company">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/></svg>
        ${j.company}
      </div>
      <div class="job-post-info-row">
        <span class="job-post-info-badge industry">📁 ${j.industry}</span>
        <span class="job-post-info-badge salary">💰 ${j.salary}</span>
      </div>
      <div class="job-post-skills-row">${skillTagsHTML}</div>
      <div class="job-post-actions">
        <button class="btn-view-detail">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          Xem chi tiết
        </button>
        <button class="btn-delete-icon" title="Xóa tin tuyển dụng">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
        </button>
      </div>
    </div>`;
      }).join('');
    }

    // ══════════════════════════════════════════════════════
    //  COURSES & DIRECT LEARNING LINKS
    // ══════════════════════════════════════════════════════
    let coursesSkillDropdownPopulated = false;

    function populateCourseSkillDropdown() {
      const select = document.getElementById('courseSkillSelect');
      if (!select) return;
      select.innerHTML = '<option value="all">Tất cả kỹ năng</option>';

      // Get unique skills
      const skills = Array.from(new Set(COURSES_DATA.map(c => c.skill))).sort();
      skills.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        if (s.toLowerCase() === currentCourseSkill.toLowerCase()) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });
      coursesSkillDropdownPopulated = true;
    }

    function filterCoursesByIndustry(ind, el) {
      currentCourseIndustry = ind;
      document.querySelectorAll('#courseIndustryFilters .course-filter-chip').forEach(c => c.classList.remove('active'));
      if (el) el.classList.add('active');
      renderCourses();
    }

    function onCourseSkillSelect(skill) {
      currentCourseSkill = skill;
      renderCourses();
    }

    function onCourseSearch(query) {
      currentCourseSearch = query.trim().toLowerCase();
      renderCourses();
    }

    // ── Helper: xác định loại kỹ năng để color-code
    const SOFT_SKILL_KEYWORDS = ['problem solving', 'teamwork', 'giao tiếp', 'communication', 'lãnh đạo', 'leadership', 'sáng tạo', 'quản lý thời gian', 'thích nghi', 'dịch vụ khách hàng', 'customer service', 'làm việc nhóm', 'tư duy', 'critical', 'xử lý', 'phân tích vấn đề'];
    const LANG_SKILL_KEYWORDS = ['english', 'tiếng anh', 'tiếng anh thương mại', 'ielts', 'toeic', 'french', 'tiếng trung', 'japanese'];
    function getSkillTagClass(skill) {
      const s = skill.toLowerCase();
      if (LANG_SKILL_KEYWORDS.some(k => s.includes(k))) return 'skill-tag-lang';
      if (SOFT_SKILL_KEYWORDS.some(k => s.includes(k))) return 'skill-tag-soft';
      return 'skill-tag-hard';
    }

    // ── Helper: map industry/group → accent color bar
    function getCourseAccentColor(c) {
      if (!c.industry) return '#0fa39e';
      const ind = c.industry.toLowerCase();
      const grp = (c.group || '').toLowerCase();
      if (ind === 'it' || grp.includes('lập') || grp.includes('ai') || grp.includes('data')) {
        if (grp.includes('ai') || grp.includes('data') || c.skill.toLowerCase().includes('machine') || c.skill.toLowerCase().includes('data')) return '#10b981';
        if (grp.includes('frontend') || c.skill.toLowerCase().includes('react') || c.skill.toLowerCase().includes('javascript')) return '#3b82f6';
        if (grp.includes('devops') || grp.includes('infra') || c.skill.toLowerCase().includes('docker') || c.skill.toLowerCase().includes('cloud')) return '#f59e0b';
        return '#0fa39e';
      }
      if (ind === 'tourism') return '#ec4899';
      if (ind === 'logistics') return '#8b5cf6';
      if (ind === 'economics') return '#dc2626';
      if (ind === 'agriculture') return '#16a34a';
      if (ind === 'softskills') return '#64748b';
      return c.color || '#0fa39e';
    }

    function getCourseColorTheme(skillName, group, industry) {
      const s = (skillName || '').toLowerCase();
      const g = (group || '').toLowerCase();
      const ind = (industry || '').toLowerCase();

      // Python / IT
      if (s === 'python' || s.includes('python')) {
        return {
          bg: '#f0fdfa',
          tagColor: '#0d6e64',
          providerColor: '#0d6e64',
          titleColor: '#042f2e'
        };
      }

      // Machine Learning / AI
      if (s.includes('machine learning') || s.includes('ai') || g.includes('ai')) {
        return {
          bg: '#f3e8ff',
          tagColor: '#7c3aed',
          providerColor: '#7c3aed',
          titleColor: '#581c87'
        };
      }

      // Data Analysis / SQL / Power BI
      if (s.includes('data') || s.includes('sql') || s.includes('bi')) {
        return {
          bg: '#e0f2fe',
          tagColor: '#0284c7',
          providerColor: '#0284c7',
          titleColor: '#1e3a8a'
        };
      }

      // React / Web / Frontend
      if (s.includes('react') || s.includes('frontend') || s.includes('ui/ux') || s.includes('javascript')) {
        return {
          bg: '#ecfeff',
          tagColor: '#0891b2',
          providerColor: '#0891b2',
          titleColor: '#164e63'
        };
      }

      // Docker / DevOps / Cloud / AWS / Git
      if (s.includes('docker') || s.includes('devops') || s.includes('cloud') || s.includes('aws') || s.includes('git')) {
        return {
          bg: '#fff7ed',
          tagColor: '#ea580c',
          providerColor: '#ea580c',
          titleColor: '#7c2d12'
        };
      }

      // Cybersecurity / Security
      if (s.includes('security') || s.includes('cyber')) {
        return {
          bg: '#fef2f2',
          tagColor: '#dc2626',
          providerColor: '#dc2626',
          titleColor: '#991b1b'
        };
      }

      // Tourism & Hospitality
      if (ind === 'tourism' || s.includes('du lịch') || s.includes('khách sạn') || s.includes('tour') || s.includes('tourism') || s.includes('hospitality')) {
        return {
          bg: '#fdf2f8',
          tagColor: '#db2777',
          providerColor: '#db2777',
          titleColor: '#831843'
        };
      }

      // Logistics & Supply Chain
      if (ind === 'logistics' || s.includes('logistics') || s.includes('chuỗi cung ứng') || s.includes('hải quan') || s.includes('kho')) {
        return {
          bg: '#fef3c7',
          tagColor: '#d97706',
          providerColor: '#d97706',
          titleColor: '#78350f'
        };
      }

      // Economics / Finance / Marketing / Accounting
      if (ind === 'economics' || s.includes('marketing') || s.includes('tài chính') || s.includes('kế toán') || s.includes('excel')) {
        return {
          bg: '#ecfdf5',
          tagColor: '#059669',
          providerColor: '#059669',
          titleColor: '#064e3b'
        };
      }

      // Agriculture
      if (ind === 'agriculture' || s.includes('nông nghiệp') || s.includes('farm') || s.includes('gis')) {
        return {
          bg: '#f0fdf4',
          tagColor: '#16a34a',
          providerColor: '#16a34a',
          titleColor: '#14532d'
        };
      }

      // Soft skills
      if (ind === 'softskills' || s.includes('giao tiếp') || s.includes('tư duy') || s.includes('quản lý thời gian') || s.includes('kỹ năng')) {
        return {
          bg: '#f5f3ff',
          tagColor: '#8b5cf6',
          providerColor: '#8b5cf6',
          titleColor: '#4c1d95'
        };
      }

      // Default pastel
      return {
        bg: '#f1f5f9',
        tagColor: '#475569',
        providerColor: '#475569',
        titleColor: '#0f172a'
      };
    }

    async function loadApprovedCoursesForUsers() {
      try {
        const apiBase = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : ((typeof window.getApiBase === 'function') ? window.getApiBase() : '');
        const res = await fetch(`${apiBase}/api/courses/?status=active`, {
          method: 'GET',
          credentials: 'include'
        });
        if (!res.ok) return;
        const rows = await res.json();
        if (!Array.isArray(rows)) return;

        // Xóa các item MySQL đã sync trước đó để luôn đồng bộ trạng thái mới nhất (ẩn nếu Admin thu hồi)
        for (let i = COURSES_DATA.length - 1; i >= 0; i--) {
          if (COURSES_DATA[i] && COURSES_DATA[i]._fromMysql) {
            COURSES_DATA.splice(i, 1);
          }
        }

        const existingTitles = new Set(COURSES_DATA.map(c => String(c.title || '').trim().toLowerCase()));
        rows.forEach(r => {
          const title = String(r.course_name || '').trim();
          if (!title || existingTitles.has(title.toLowerCase())) return;
          existingTitles.add(title.toLowerCase());

          const itemId = 'MYSQL-' + r.id;
          const ind = r.industry || 'IT';
          COURSES_DATA.unshift({
            id: itemId,
            mysqlId: r.id,
            _fromMysql: true,
            title: title,
            skill: r.skill_name || 'Kỹ năng chuyên môn',
            group: ind,
            industry: ind,
            provider: r.platform || 'Đơn vị đào tạo',
            platform: r.platform || 'Đơn vị đào tạo',
            duration: 'Theo lộ trình',
            price: 'Liên hệ / Miễn phí',
            rating: 4.9,
            color: '#0d9488',
            url: r.url || '#'
          });

          if (typeof COURSE_DETAILS_DATA !== 'undefined' && COURSE_DETAILS_DATA) {
            const splitLines = (v, fallback) => {
              const arr = String(v || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
              return arr.length ? arr : fallback;
            };
            COURSE_DETAILS_DATA[itemId] = {
              outcomes: splitLines(r.outcomes, ['Trang bị kiến thức và kỹ năng thực hành theo nhu cầu tuyển dụng.']),
              skills: splitLines(r.skills_acquired, [r.skill_name || 'Chuyên môn']),
              tools: splitLines(r.tools_acquired, ['Công cụ thực hành chuyên ngành'])
            };
          }
        });

        coursesSkillDropdownPopulated = false;
        if (document.getElementById('courseGrid')) {
          renderCourses();
        }
      } catch (err) {
        console.warn('loadApprovedCoursesForUsers warning:', err);
      }
    }
    window.loadApprovedCoursesForUsers = loadApprovedCoursesForUsers;
    document.addEventListener('DOMContentLoaded', loadApprovedCoursesForUsers);

    function renderCourses() {
      const grid = document.getElementById('courseGrid');
      if (!grid) return;

      if (!coursesSkillDropdownPopulated) {
        populateCourseSkillDropdown();
      }

      const statEl = document.getElementById('courseStatCount');

      // Filter logic
      const filtered = COURSES_DATA.filter(c => {
        // 1. Industry filter
        if (currentCourseIndustry !== 'all') {
          const matchInd = (c.industry && c.industry.toLowerCase() === currentCourseIndustry.toLowerCase()) ||
            (c.group && c.group.toLowerCase().includes(currentCourseIndustry.toLowerCase()));
          if (!matchInd) return false;
        }

        // 2. Skill filter
        if (currentCourseSkill !== 'all') {
          const matchSkill = c.skill.toLowerCase() === currentCourseSkill.toLowerCase() ||
            c.skill.toLowerCase().includes(currentCourseSkill.toLowerCase()) ||
            currentCourseSkill.toLowerCase().includes(c.skill.toLowerCase());
          if (!matchSkill) return false;
        }

        // 3. Search query
        if (currentCourseSearch) {
          const matchSearch = c.title.toLowerCase().includes(currentCourseSearch) ||
            c.skill.toLowerCase().includes(currentCourseSearch) ||
            (c.provider && c.provider.toLowerCase().includes(currentCourseSearch)) ||
            (c.platform && c.platform.toLowerCase().includes(currentCourseSearch));
          if (!matchSearch) return false;
        }

        return true;
      });

      if (statEl) {
        statEl.textContent = `Đang hiển thị: ${filtered.length} / ${COURSES_DATA.length} khóa học`;
      }

      if (filtered.length === 0) {
        grid.innerHTML = `
      <div style="grid-column:1/-1" class="card">
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <div style="font-size:15px;font-weight:700;color:var(--text);margin-bottom:6px">Không tìm thấy khóa học phù hợp</div>
          <div style="font-size:12px;color:var(--text3);margin-bottom:14px">Thử chọn "Tất cả ngành" hoặc tìm từ khóa khác</div>
          <button class="btn btn-outline" onclick="resetCourseFilters()" style="margin:0 auto">Đặt Lại Bộ Lọc</button>
        </div>
      </div>
    `;
        return;
      }

      grid.innerHTML = filtered.map(c => {
        const isFree = c.price && (c.price.toLowerCase().includes('miễn phí') || c.price.toLowerCase().includes('free') || c.price.toLowerCase().includes('audit'));
        const priceText = isFree ? 'Miễn phí' : c.price;
        const theme = getCourseColorTheme(c.skill, c.group, c.industry);

        return `
    <div class="course-card" style="background:#ffffff; border-radius:24px; padding:16px; display:flex; flex-direction:column; box-shadow:0 8px 24px rgba(0,0,0,0.06); transition:transform 0.2s ease, box-shadow 0.2s ease;">
      <div class="course-banner" onclick="openCourseDetailModal('${c.id}')" style="cursor:pointer; background:${theme.bg}; border-radius:20px; padding:18px 18px 22px 18px; min-height:175px; display:flex; flex-direction:column; justify-content:space-between; margin-bottom:14px; position:relative; overflow:hidden;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; z-index:1;">
          <span style="background:#ffffff; color:${theme.tagColor}; padding:5px 16px; border-radius:9999px; font-size:12.5px; font-weight:700; box-shadow:0 2px 6px rgba(0,0,0,0.04); display:inline-block;">
            ${c.skill}
          </span>
          <span style="background:#ffffff; color:#0f172a; padding:5px 14px; border-radius:9999px; font-size:12.5px; font-weight:800; box-shadow:0 2px 6px rgba(0,0,0,0.04); display:inline-block;">
            ${c.rating || 4.8}
          </span>
        </div>
        <div style="z-index:1; margin-top:20px;">
          <div style="font-size:13px; font-weight:700; color:${theme.providerColor}; margin-bottom:8px;">
            ${c.provider}
          </div>
          <div style="font-size:19px; font-weight:800; color:${theme.titleColor}; line-height:1.3; letter-spacing:-0.2px;">
            ${c.title}
          </div>
        </div>
      </div>
      
      <div style="display:flex; justify-content:space-between; align-items:flex-end; padding:6px 6px 16px 6px;">
        <div style="display:flex; flex-direction:column; gap:4px;">
          <span style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.5px;">THỜI LƯỢNG</span>
          <span style="font-size:15px; font-weight:800; color:#0f172a;">${c.duration}</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:4px; align-items:flex-end;">
          <span style="font-size:11px; font-weight:800; color:#64748b; text-transform:uppercase; letter-spacing:0.5px;">HỌC PHÍ</span>
          <span style="font-size:15px; font-weight:800; color:#0d6e64;">${priceText}</span>
        </div>
      </div>
      
      <!-- Hàng nút: [Chi tiết] & [TRUY CẬP KHÓA HỌC NGAY] -->
      <div style="display:flex; align-items:center; gap:12px; margin-top:auto;">
        <button type="button" onclick="openCourseDetailModal('${c.id}')" style="background:#ffffff; color:#0d6e64; border:1.5px solid #0d6e64; border-radius:9999px; padding:11px 22px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; outline:none; transition:all 0.15s;" onmouseover="this.style.background='#f0fdfa'" onmouseout="this.style.background='#ffffff'">
          Chi tiết
        </button>
        <a href="${c.url}" target="_blank" rel="noopener noreferrer" style="flex:1; text-align:center; background:#0d6e64; color:#ffffff; border:none; border-radius:9999px; padding:11px 16px; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:0.3px; text-decoration:none; cursor:pointer; white-space:nowrap; display:inline-block; transition:all 0.15s;" onmouseover="this.style.background='#0a564e'" onmouseout="this.style.background='#0d6e64'">
          TRUY CẬP KHÓA HỌC NGAY
        </a>
      </div>
    </div>`;
      }).join('');
    }

    function resetCourseFilters() {
      currentCourseIndustry = 'all';
      currentCourseSkill = 'all';
      currentCourseSearch = '';
      document.querySelectorAll('#courseIndustryFilters .course-filter-chip').forEach((c, idx) => {
        if (idx === 0) c.classList.add('active');
        else c.classList.remove('active');
      });
      const searchInput = document.getElementById('courseSearchInput');
      if (searchInput) searchInput.value = '';
      const select = document.getElementById('courseSkillSelect');
      if (select) select.value = 'all';
      renderCourses();
    }

    // ══════════════════════════════════════════════════════
    //  ADMIN
    // ══════════════════════════════════════════════════════
    // ══════════════════════════════════════════════════════════════════════
    //  ADMIN AUTO-CRAWLER & 2-TIER LAKEHOUSE INGESTION MANAGEMENT (V5.1)
    // ══════════════════════════════════════════════════════════════════════
    let currentAdminSubtab = 'crawler';
    let crawlerPollingTimer = null;
    let activeCrawlerJobId = null;
    let selectedCrawlerDataType = 'JP';
    let crawlerDurationMinutes = 30;
    let crawlerEventSource = null;
    let crawlerTimerInterval = null;
    let crawlerJobStartTime = null;
    let crawlerJobDurationSeconds = 1800;
    let crawlerCurrentJobCode = null;

