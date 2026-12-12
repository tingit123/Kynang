    function saveRecommendationSessionState(viewMode) {
      try {
        const state = {
          major: document.getElementById('recMajor')?.value || '',
          name: document.getElementById('recName')?.value || '',
          prevRole: document.getElementById('recPrevRole')?.value || '',
          targetRole: document.getElementById('recTargetRole')?.value || '',
          level: document.getElementById('recLevel')?.value || '',
          skills: Array.isArray(selectedSkills) ? [...selectedSkills] : Array.from(selectedSkills || []),
          view: viewMode || 'form',
          savedAt: Date.now()
        };
        sessionStorage.setItem('skillled.recState', JSON.stringify(state));
      } catch (_) {}
    }

    function restoreRecommendationFromSession() {
      try {
        const raw = sessionStorage.getItem('skillled.recState');
        if (!raw) return false;
        const st = JSON.parse(raw);
        if (!st || !st.major || !Array.isArray(st.skills) || st.skills.length === 0) return false;
        const majorEl = document.getElementById('recMajor');
        if (majorEl) {
          majorEl.value = st.major;
          onMajorChange(st.major);
        }
        const nameEl = document.getElementById('recName');
        if (nameEl && st.name) nameEl.value = st.name;
        const prevEl = document.getElementById('recPrevRole');
        if (prevEl && st.prevRole) prevEl.value = st.prevRole;
        const targetEl = document.getElementById('recTargetRole');
        if (targetEl && st.targetRole) targetEl.value = st.targetRole;
        const levelEl = document.getElementById('recLevel');
        if (levelEl && st.level) {
          levelEl.value = st.level;
          if (typeof onRecLevelChange === 'function') onRecLevelChange(st.level);
        }
        if (Array.isArray(selectedSkills)) {
          selectedSkills.length = 0;
          st.skills.forEach(sk => selectedSkills.push(sk));
        }
        renderSelectedTags();
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
        if (st.view === 'result' && !(typeof isCandidateGuest === 'function' && isCandidateGuest())) {
          runRecommendation({ silentRestore: true });
          return true;
        }
      } catch (_) {}
      return false;
    }

    function initRecommend() {
      const majorEl = document.getElementById('recMajor');
      const major = majorEl ? majorEl.value : '';
      onMajorChange(major);
      const levelEl = document.getElementById('recLevel');
      if (typeof onRecLevelChange === 'function') onRecLevelChange(levelEl ? levelEl.value : '');
      renderSelectedTags();

      if (restoreRecommendationFromSession()) return;

      // Mặc định hiển thị Form nếu chưa có kết quả
      const jobCards = document.getElementById('recJobCards');
      if (!jobCards || jobCards.children.length === 0) {
        if (typeof toggleRecView === 'function') toggleRecView('form');
      }
    }

    function onRecLevelChange(val) {
      const wrap = document.getElementById('recLevelWrap');
      if (wrap) wrap.classList.toggle('is-ok', Boolean(val));
    }

    function onMajorChange(majorVal) {
      const majorEl = document.getElementById('recMajor');
      const major = (majorVal !== undefined && majorVal !== null) ? majorVal : (majorEl ? majorEl.value : '');
      const box1 = document.getElementById('recStep1Box');
      const badge1 = document.getElementById('recStep1Badge');
      if (box1) box1.classList.toggle('is-ok', Boolean(major));
      if (badge1) {
        badge1.textContent = major ? '✓ Đã chọn' : 'Bắt buộc';
        badge1.classList.toggle('is-req', !major);
      }
      updateTargetRoleDropdown(major);
      renderCategorySkills('');
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
    }

    function updateTargetRoleDropdown(majorVal) {
      const majorEl = document.getElementById('recMajor');
      const major = (majorVal !== undefined && majorVal !== null) ? majorVal : (majorEl ? majorEl.value : '');
      const jobs = major ? (JOB_REQUIREMENTS[major] || []) : [];
      const sel = document.getElementById('recTargetRole');
      const box2 = document.getElementById('recStep2Box');
      const roleBadge = document.getElementById('targetRoleCountBadge');
      if (!sel) return;

      if (!major || jobs.length === 0) {
        sel.innerHTML = '<option value="">-- Chọn chức vụ mục tiêu --</option>';
        sel.value = '';
        sel.disabled = true;
        if (box2) box2.classList.remove('is-ok');
        if (roleBadge) {
          roleBadge.textContent = 'Bắt buộc';
          roleBadge.classList.add('is-req');
          roleBadge.style.display = 'none';
        }
        updateTargetRoleHint(null);
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
        return;
      }

      sel.disabled = false;
      sel.innerHTML = '<option value="">-- Chọn chức vụ mục tiêu --</option>' +
        jobs.map(j => `<option value="${escHtmlU(j.job)}">${escHtmlU(j.job)} (${escHtmlU(j.nameVN || j.job)})</option>`).join('');
      sel.value = '';
      if (box2) box2.classList.remove('is-ok');
      if (roleBadge) {
        roleBadge.style.display = '';
        roleBadge.textContent = 'Bắt buộc';
        roleBadge.classList.add('is-req');
      }
      updateTargetRoleHint(null);
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
    }

    function updateTargetRoleHint(jobName) {
      const hintEl = document.getElementById('targetRoleSkillsHint');
      if (!hintEl) return;
      if (!jobName) {
        hintEl.innerHTML = '';
        return;
      }
      const major = document.getElementById('recMajor') ? document.getElementById('recMajor').value : 'IT';
      const jobs = JOB_REQUIREMENTS[major] || [];
      const found = jobs.find(j => j.job === jobName) || jobs[0];
      if (!found) {
        hintEl.innerHTML = '';
        return;
      }
      const skillsList = found.reqSkills.map(s =>
        `<span style="display:inline-flex;align-items:center;gap:4px;background:#e6fffa;border:1px solid #a7f3d0;border-radius:9999px;padding:4px 12px;font-size:11px;margin:3px;font-weight:600;color:#065f46">
          <span>${s.name}</span>
          <span style="color:#0d9488;font-size:10px;font-weight:500">${s.importance}</span>
        </span>`
      ).join('');
      hintEl.innerHTML = `
        <div style="font-weight:700;color:#0f172a;margin-bottom:6px;font-size:12px">
          Tiêu chuẩn kỹ năng bắt buộc vị trí ${found.job}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:2px">${skillsList}</div>
      `;
    }

    function onTargetRoleChange(val) {
      const box2 = document.getElementById('recStep2Box');
      const roleBadge = document.getElementById('targetRoleCountBadge');
      const hasVal = Boolean(val);
      if (box2) box2.classList.toggle('is-ok', hasVal);
      if (roleBadge) {
        roleBadge.style.display = '';
        roleBadge.textContent = hasVal ? '✓ Đã chọn' : 'Bắt buộc';
        roleBadge.classList.toggle('is-req', !hasVal);
      }
      updateTargetRoleHint(val);
    }

    // ── RENDER DANH MỤC KỸ NĂNG (#019 INTEREST CHIPS) & COLORED TAGS (#029) ──
    const U029_PALETTE = ['#7B61FF', '#E0457B', '#0E9F8E', '#D6731E', '#2F7FE0', '#B04FD0'];
    const U029_MAX_SKILLS = 35;
    let u029MsgTimer = null;
    let u029ArmedIndex = null;

    function u029ColorOf(str) {
      let h = 0;
      const s = String(str || '');
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
      return U029_PALETTE[h % U029_PALETTE.length];
    }

    function u029Say(text, warn = false) {
      const msgEl = document.getElementById('u029FeedbackMsg');
      if (!msgEl) return;
      msgEl.textContent = text || '';
      msgEl.classList.toggle('warn', Boolean(warn));
      clearTimeout(u029MsgTimer);
      u029MsgTimer = setTimeout(() => {
        msgEl.textContent = '';
        msgEl.classList.remove('warn');
      }, 1800);
    }

    function renderCategorySkills(searchQuery = '') {
      const container = document.getElementById('categorySkillsContainer');
      if (!container) return;
      const major = document.getElementById('recMajor') ? document.getElementById('recMajor').value : 'IT';
      const q = (searchQuery || '').trim().toLowerCase();

      const makeChipBtn = (skill) => {
        const isActive = selectedSkills.includes(skill);
        const safeSkill = escHtmlU(skill);
        return `
          <button type="button" class="u019-chip" aria-pressed="${isActive}" data-skill="${safeSkill}">
            <i><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 5"/></svg></i>
            <span>${safeSkill}</span>
          </button>
        `;
      };

      if (major !== 'IT') {
        const baseSkills = QUICK_SKILLS_BY_INDUSTRY[major] || QUICK_SKILLS_BY_INDUSTRY.economics;
        const matched = q ? baseSkills.filter(s => s.toLowerCase().includes(q)) : baseSkills;
        const jobReqSkills = (JOB_REQUIREMENTS[major] || []).flatMap(j => (j.reqSkills || []).map(r => r.name));
        const allIndSkills = Array.from(new Set([...baseSkills, ...jobReqSkills]));
        const filteredInd = q ? allIndSkills.filter(s => s.toLowerCase().includes(q)) : allIndSkills;
        container.innerHTML = filteredInd.length ? `
          <div class="u029-cat-card" style="grid-column:1 / -1">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
              <span style="font-weight:800;font-size:12.5px;color:var(--ux-ink,#16151B)">Kỹ năng chuyên môn theo ngành</span>
              <span style="font-size:11px;font-weight:600;color:#8E8A97">${filteredInd.length} kỹ năng</span>
            </div>
            <div class="u019-list">${filteredInd.map(makeChipBtn).join('')}</div>
          </div>
        ` : `<div style="grid-column:1 / -1;padding:18px;text-align:center;font-size:12px;color:#8E8A97">Không tìm thấy kỹ năng khớp "${escHtmlU(searchQuery)}". Nhấn Enter để tự thêm kỹ năng này.</div>`;
        return;
      }

      let html = '';
      let matchCount = 0;

      IT_SKILL_CATEGORIES_DATA.forEach(cat => {
        const matched = q ? cat.skills.filter(s => s.toLowerCase().includes(q)) : cat.skills;
        if (matched.length > 0) {
          matchCount += matched.length;
          html += `
            <div class="u029-cat-card">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
                <span style="font-weight:800;font-size:12.5px;color:var(--ux-ink,#16151B)">${escHtmlU(cat.category)}</span>
                <span style="font-size:11px;font-weight:600;color:#8E8A97">${matched.length} kỹ năng</span>
              </div>
              <div class="u019-list">${matched.map(makeChipBtn).join('')}</div>
            </div>
          `;
        }
      });

      if (matchCount === 0) {
        html = `<div style="grid-column:1 / -1;padding:18px;text-align:center;font-size:12px;color:#8E8A97">Không tìm thấy kỹ năng nào khớp với "${escHtmlU(searchQuery)}". Nhấn Enter để tự thêm kỹ năng này.</div>`;
      }

      container.innerHTML = html;
    }

    function filterSkillsByCategory(query) {
      renderCategorySkills(query);
    }

    function toggleCategorySkill(skill) {
      u029ArmedIndex = null;
      if (selectedSkills.includes(skill)) {
        selectedSkills = selectedSkills.filter(s => s !== skill);
        u029Say(`Đã gỡ #${skill}`, false);
      } else {
        if (selectedSkills.length >= U029_MAX_SKILLS) {
          u029Say(`Bạn có thể chọn tối đa ${U029_MAX_SKILLS} kỹ năng`, true);
          const f = document.getElementById('u029TagField');
          if (f) { f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); }
          return;
        }
        selectedSkills.push(skill);
        u029Say(`Đã thêm #${skill}`, false);
      }
      renderSelectedTags();
      const searchVal = document.getElementById('skillSearchInput') ? document.getElementById('skillSearchInput').value : '';
      renderCategorySkills(searchVal);
    }

    function clearAllRecSkills() {
      u029ArmedIndex = null;
      selectedSkills = [];
      u029Say('Đã bỏ chọn tất cả kỹ năng', false);
      renderSelectedTags();
      const searchVal = document.getElementById('skillSearchInput') ? document.getElementById('skillSearchInput').value : '';
      renderCategorySkills(searchVal);
    }

    function renderSelectedTags() {
      const el = document.getElementById('selectedSkillTags');
      const badge = document.getElementById('selectedSkillsCountBadge');
      const clearBtn = document.getElementById('btnClearRecSkills');
      if (badge) {
        badge.textContent = `${selectedSkills.length} / ${U029_MAX_SKILLS}`;
        badge.classList.toggle('full', selectedSkills.length >= U029_MAX_SKILLS);
      }
      if (clearBtn) {
        clearBtn.style.display = selectedSkills.length > 0 ? 'inline-block' : 'none';
      }
      if (!el) return;

      el.innerHTML = selectedSkills.map((s, idx) => {
        const safeS = escHtmlU(s);
        const col = u029ColorOf(s);
        const armedCls = u029ArmedIndex === idx ? 'armed' : '';
        return `
          <span class="u029-tag ${armedCls}" style="--c:${col}" data-idx="${idx}">
            <span>#${safeS}</span>
            <button type="button" class="u029-x" data-remove-skill="${safeS}" aria-label="Gỡ bỏ ${safeS}">
              <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8"/></svg>
            </button>
          </span>
        `;
      }).join('');
    }

    function removeSkill(skill) {
      u029ArmedIndex = null;
      selectedSkills = selectedSkills.filter(s => s !== skill);
      u029Say(`Đã gỡ #${skill}`, false);
      renderSelectedTags();
      const searchVal = document.getElementById('skillSearchInput') ? document.getElementById('skillSearchInput').value : '';
      renderCategorySkills(searchVal);
    }

    function resetDiagnosisForm() {
      const nameEl = document.getElementById('recName');
      const prevEl = document.getElementById('recPrevRole');
      const majorEl = document.getElementById('recMajor');
      const levelEl = document.getElementById('recLevel');
      if (nameEl) { nameEl.value = ''; nameEl.dispatchEvent(new Event('input', { bubbles: true })); }
      if (prevEl) { prevEl.value = ''; prevEl.classList.remove('is-ok'); }
      if (majorEl) { majorEl.value = ''; onMajorChange(''); }
      if (levelEl) { levelEl.value = ''; onRecLevelChange(''); }
      selectedSkills = [];
      u029ArmedIndex = null;
      renderSelectedTags();
      renderCategorySkills('');
      const resetBtn = document.getElementById('btnResetRecForm');
      if (resetBtn) resetBtn.style.display = 'none';
      if (typeof window.syncU434State === 'function') window.syncU434State(false);
    }

    // ── Dữ liệu yêu cầu kỹ năng theo từng vị trí (ĐẦY ĐỦ 20 CHỨC VỤ IT)
    const JOB_REQUIREMENTS = {
      IT: [
        {
          job: 'Software Engineer', nameVN: 'Kỹ sư phần mềm', icon: '💻',
          reqSkills: [
            { name: 'Java', importance: 'Bắt buộc' },
            { name: 'C++', importance: 'Bắt buộc' },
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'Object-Oriented Programming (OOP)', importance: 'Bắt buộc' },
            { name: 'Data Structures & Algorithms', importance: 'Bắt buộc' },
            { name: 'Design Patterns', importance: 'Quan trọng' },
            { name: 'Git', importance: 'Quan trọng' },
            { name: 'SQL', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Frontend Developer', nameVN: 'Lập trình viên giao diện', icon: '🎨',
          reqSkills: [
            { name: 'HTML', importance: 'Bắt buộc' },
            { name: 'CSS', importance: 'Bắt buộc' },
            { name: 'JavaScript', importance: 'Bắt buộc' },
            { name: 'TypeScript', importance: 'Quan trọng' },
            { name: 'React.js', importance: 'Bắt buộc' },
            { name: 'REST API', importance: 'Quan trọng' },
            { name: 'Git', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Backend Developer', nameVN: 'Lập trình viên phía máy chủ', icon: '⚙️',
          reqSkills: [
            { name: 'Node.js', importance: 'Bắt buộc' },
            { name: 'Express.js', importance: 'Bắt buộc' },
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'FastAPI', importance: 'Quan trọng' },
            { name: 'MySQL', importance: 'Bắt buộc' },
            { name: 'PostgreSQL', importance: 'Bắt buộc' },
            { name: 'REST API', importance: 'Bắt buộc' },
            { name: 'Authentication & Authorization', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Full-stack Developer', nameVN: 'Lập trình viên toàn diện', icon: '🚀',
          reqSkills: [
            { name: 'HTML', importance: 'Bắt buộc' },
            { name: 'CSS', importance: 'Bắt buộc' },
            { name: 'JavaScript', importance: 'Bắt buộc' },
            { name: 'React.js', importance: 'Bắt buộc' },
            { name: 'Node.js', importance: 'Bắt buộc' },
            { name: 'MySQL', importance: 'Bắt buộc' },
            { name: 'REST API', importance: 'Bắt buộc' },
            { name: 'Docker', importance: 'Quan trọng' },
            { name: 'Git', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Mobile Developer', nameVN: 'Lập trình viên ứng dụng di động', icon: '📱',
          reqSkills: [
            { name: 'Android Development', importance: 'Bắt buộc' },
            { name: 'iOS Development', importance: 'Bắt buộc' },
            { name: 'Flutter', importance: 'Bắt buộc' },
            { name: 'React Native', importance: 'Bắt buộc' },
            { name: 'Kotlin', importance: 'Quan trọng' },
            { name: 'Swift', importance: 'Quan trọng' },
            { name: 'REST API', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'AI Engineer', nameVN: 'Kỹ sư trí tuệ nhân tạo', icon: '🧠',
          reqSkills: [
            { name: 'Artificial Intelligence (AI)', importance: 'Bắt buộc' },
            { name: 'Machine Learning', importance: 'Bắt buộc' },
            { name: 'Deep Learning', importance: 'Bắt buộc' },
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'PyTorch', importance: 'Quan trọng' },
            { name: 'TensorFlow', importance: 'Quan trọng' },
            { name: 'Large Language Models (LLM)', importance: 'Quan trọng' },
            { name: 'Prompt Engineering', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Data Analyst', nameVN: 'Chuyên viên phân tích dữ liệu', icon: '📊',
          reqSkills: [
            { name: 'SQL', importance: 'Bắt buộc' },
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'Pandas', importance: 'Bắt buộc' },
            { name: 'NumPy', importance: 'Quan trọng' },
            { name: 'Data Visualization', importance: 'Bắt buộc' },
            { name: 'Power BI', importance: 'Bắt buộc' },
            { name: 'Tableau', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Data Engineer', nameVN: 'Kỹ sư dữ liệu', icon: '🗄️',
          reqSkills: [
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'SQL', importance: 'Bắt buộc' },
            { name: 'ETL / ELT', importance: 'Bắt buộc' },
            { name: 'Data Pipeline Development', importance: 'Bắt buộc' },
            { name: 'Data Warehouse', importance: 'Bắt buộc' },
            { name: 'Apache Spark', importance: 'Quan trọng' },
            { name: 'Apache Kafka', importance: 'Quan trọng' },
            { name: 'Apache Airflow', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Machine Learning Engineer', nameVN: 'Kỹ sư học máy', icon: '🤖',
          reqSkills: [
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'Machine Learning', importance: 'Bắt buộc' },
            { name: 'Scikit-learn', importance: 'Bắt buộc' },
            { name: 'Deep Learning', importance: 'Bắt buộc' },
            { name: 'PyTorch', importance: 'Quan trọng' },
            { name: 'TensorFlow', importance: 'Quan trọng' },
            { name: 'MLOps', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'QA Engineer / Tester', nameVN: 'Kỹ sư kiểm thử phần mềm', icon: '🧪',
          reqSkills: [
            { name: 'Manual Testing', importance: 'Bắt buộc' },
            { name: 'Automated Testing', importance: 'Bắt buộc' },
            { name: 'Unit Testing', importance: 'Bắt buộc' },
            { name: 'API Testing', importance: 'Bắt buộc' },
            { name: 'Selenium', importance: 'Quan trọng' },
            { name: 'Playwright', importance: 'Quan trọng' },
            { name: 'Postman', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Cybersecurity Engineer', nameVN: 'Kỹ sư an ninh mạng', icon: '🔒',
          reqSkills: [
            { name: 'Network Security', importance: 'Bắt buộc' },
            { name: 'Application Security', importance: 'Bắt buộc' },
            { name: 'Penetration Testing', importance: 'Bắt buộc' },
            { name: 'Vulnerability Assessment', importance: 'Bắt buộc' },
            { name: 'Firewall Configuration', importance: 'Quan trọng' },
            { name: 'Cryptography', importance: 'Quan trọng' },
            { name: 'Incident Response', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Network Engineer', nameVN: 'Kỹ sư mạng máy tính', icon: '🌐',
          reqSkills: [
            { name: 'TCP/IP', importance: 'Bắt buộc' },
            { name: 'Routing & Switching', importance: 'Bắt buộc' },
            { name: 'DNS', importance: 'Bắt buộc' },
            { name: 'DHCP', importance: 'Bắt buộc' },
            { name: 'VLAN', importance: 'Quan trọng' },
            { name: 'VPN', importance: 'Quan trọng' },
            { name: 'Firewall Configuration', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'System Administrator', nameVN: 'Quản trị viên hệ thống', icon: '🖥️',
          reqSkills: [
            { name: 'Linux Administration', importance: 'Bắt buộc' },
            { name: 'Windows Server Administration', importance: 'Bắt buộc' },
            { name: 'System Administration', importance: 'Bắt buộc' },
            { name: 'Virtualization', importance: 'Quan trọng' },
            { name: 'VMware', importance: 'Quan trọng' },
            { name: 'Backup & Recovery', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'DevOps Engineer', nameVN: 'Kỹ sư DevOps', icon: '⚡',
          reqSkills: [
            { name: 'Linux Administration', importance: 'Bắt buộc' },
            { name: 'Docker', importance: 'Bắt buộc' },
            { name: 'Kubernetes', importance: 'Bắt buộc' },
            { name: 'Git', importance: 'Bắt buộc' },
            { name: 'Continuous Integration / Continuous Deployment (CI/CD)', importance: 'Bắt buộc' },
            { name: 'GitHub', importance: 'Quan trọng' },
            { name: 'Jenkins', importance: 'Quan trọng' },
            { name: 'Terraform', importance: 'Quan trọng' },
            { name: 'AWS', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Cloud Engineer', nameVN: 'Kỹ sư điện toán đám mây', icon: '☁️',
          reqSkills: [
            { name: 'AWS', importance: 'Bắt buộc' },
            { name: 'Microsoft Azure', importance: 'Bắt buộc' },
            { name: 'Google Cloud Platform (GCP)', importance: 'Bắt buộc' },
            { name: 'Cloud Architecture', importance: 'Bắt buộc' },
            { name: 'Serverless Computing', importance: 'Quan trọng' },
            { name: 'Terraform', importance: 'Quan trọng' },
            { name: 'Docker', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Database Administrator', nameVN: 'Quản trị cơ sở dữ liệu', icon: '💾',
          reqSkills: [
            { name: 'MySQL', importance: 'Bắt buộc' },
            { name: 'PostgreSQL', importance: 'Bắt buộc' },
            { name: 'Microsoft SQL Server', importance: 'Bắt buộc' },
            { name: 'Oracle Database', importance: 'Bắt buộc' },
            { name: 'Database Design', importance: 'Bắt buộc' },
            { name: 'Query Optimization', importance: 'Quan trọng' },
            { name: 'Database Indexing', importance: 'Quan trọng' },
            { name: 'Database Backup & Recovery', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Business Analyst - BA', nameVN: 'Chuyên viên phân tích nghiệp vụ', icon: '📋',
          reqSkills: [
            { name: 'System Analysis', importance: 'Bắt buộc' },
            { name: 'Requirements Engineering', importance: 'Bắt buộc' },
            { name: 'UML', importance: 'Bắt buộc' },
            { name: 'BPMN', importance: 'Bắt buộc' },
            { name: 'API Design', importance: 'Quan trọng' },
            { name: 'SQL', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'UI/UX Designer', nameVN: 'Nhà thiết kế giao diện và trải nghiệm', icon: '🎨',
          reqSkills: [
            { name: 'HTML', importance: 'Bắt buộc' },
            { name: 'CSS', importance: 'Bắt buộc' },
            { name: 'System Design', importance: 'Bắt buộc' },
            { name: 'Requirements Engineering', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'Project Manager', nameVN: 'Quản lý dự án', icon: '🎯',
          reqSkills: [
            { name: 'Continuous Integration / Continuous Deployment (CI/CD)', importance: 'Quan trọng' },
            { name: 'System Analysis', importance: 'Bắt buộc' },
            { name: 'Requirements Engineering', importance: 'Bắt buộc' },
            { name: 'Git', importance: 'Quan trọng' }
          ]
        },
        {
          job: 'IT Manager', nameVN: 'Quản lý CNTT', icon: '👔',
          reqSkills: [
            { name: 'Enterprise Architecture', importance: 'Bắt buộc' },
            { name: 'Cloud Architecture', importance: 'Bắt buộc' },
            { name: 'Solution Architecture', importance: 'Bắt buộc' },
            { name: 'Network Security', importance: 'Quan trọng' },
            { name: 'System Administration', importance: 'Quan trọng' }
          ]
        }
      ],
      tourism: [
        {
          job: 'Hướng Dẫn Viên Du Lịch', icon: '🗺️',
          reqSkills: [
            { name: 'Tiếng Anh', importance: 'Bắt buộc' },
            { name: 'Giao tiếp', importance: 'Bắt buộc' },
            { name: 'Customer Service', importance: 'Bắt buộc' },
            { name: 'Problem Solving', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Quản Lý Khách Sạn', icon: '🏨',
          reqSkills: [
            { name: 'Tiếng Anh', importance: 'Bắt buộc' },
            { name: 'Customer Service', importance: 'Bắt buộc' },
            { name: 'Lãnh đạo', importance: 'Bắt buộc' },
            { name: 'Quản lý thời gian', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Chuyên Viên Điều Hành Tour', icon: '✈️',
          reqSkills: [
            { name: 'Lên kế hoạch tour', importance: 'Bắt buộc' },
            { name: 'Tiếng Anh', importance: 'Bắt buộc' },
            { name: 'Giao tiếp', importance: 'Bắt buộc' },
            { name: 'Customer Service', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Digital Marketing Tour', icon: '📱',
          reqSkills: [
            { name: 'Digital Marketing', importance: 'Bắt buộc' },
            { name: 'Tiếng Anh', importance: 'Bắt buộc' },
            { name: 'Sáng tạo', importance: 'Quan trọng' },
            { name: 'Excel', importance: 'Hữu ích' },
          ]
        },
      ],
      logistics: [
        {
          job: 'Chuyên Viên Xuất Nhập Khẩu', icon: '📦',
          reqSkills: [
            { name: 'Tiếng Anh', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'Logistics', importance: 'Bắt buộc' },
            { name: 'SAP', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Quản Lý Kho Hàng & WMS', icon: '🏭',
          reqSkills: [
            { name: 'Logistics', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'Quản lý thời gian', importance: 'Quan trọng' },
            { name: 'SAP', importance: 'Hữu ích' },
          ]
        },
        {
          job: 'Điều Phối Đội Xe & Vận Tải', icon: '🚚',
          reqSkills: [
            { name: 'Logistics', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'Quản lý thời gian', importance: 'Bắt buộc' },
            { name: 'Giao tiếp', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Quản Trị Chuỗi Cung Ứng', icon: '🌐',
          reqSkills: [
            { name: 'Quản lý chuỗi cung ứng', importance: 'Bắt buộc' },
            { name: 'Logistics', importance: 'Bắt buộc' },
            { name: 'SAP', importance: 'Quan trọng' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
      ],
      economics: [
        {
          job: 'Kế Toán Tổng Hợp', icon: '📒',
          reqSkills: [
            { name: 'Kế toán', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'MISA', importance: 'Bắt buộc' },
            { name: 'Báo cáo tài chính', importance: 'Bắt buộc' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Kế Toán Thuế & Báo Cáo', icon: '📑',
          reqSkills: [
            { name: 'Thuế', importance: 'Bắt buộc' },
            { name: 'Báo cáo tài chính', importance: 'Bắt buộc' },
            { name: 'Kế toán', importance: 'Bắt buộc' },
            { name: 'MISA', importance: 'Quan trọng' },
            { name: 'Excel', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Chuyên Viên Phân Tích Tài Chính', icon: '📈',
          reqSkills: [
            { name: 'Phân tích tài chính', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'Báo cáo tài chính', importance: 'Bắt buộc' },
            { name: 'Power BI', importance: 'Quan trọng' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Kiểm Toán Viên Nội Bộ', icon: '🛡️',
          reqSkills: [
            { name: 'Kiểm toán', importance: 'Bắt buộc' },
            { name: 'Báo cáo tài chính', importance: 'Bắt buộc' },
            { name: 'Quản trị rủi ro', importance: 'Quan trọng' },
            { name: 'Excel', importance: 'Quan trọng' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Business Analyst (BA Tài Chính)', icon: '🔍',
          reqSkills: [
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'SQL', importance: 'Bắt buộc' },
            { name: 'Power BI', importance: 'Bắt buộc' },
            { name: 'Giao tiếp', importance: 'Quan trọng' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Digital Marketing Manager', icon: '📣',
          reqSkills: [
            { name: 'Digital Marketing', importance: 'Bắt buộc' },
            { name: 'Sáng tạo', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Bắt buộc' },
            { name: 'Power BI', importance: 'Quan trọng' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
      ],
      agriculture: [
        {
          job: 'Kỹ Sư Nông Nghiệp Công Nghệ Cao', icon: '🌾',
          reqSkills: [
            { name: 'Python', importance: 'Bắt buộc' },
            { name: 'IoT', importance: 'Bắt buộc' },
            { name: 'Excel', importance: 'Quan trọng' },
            { name: 'Tiếng Anh', importance: 'Quan trọng' },
          ]
        },
        {
          job: 'Chuyên Viên Xuất Khẩu Nông Sản', icon: '✈️',
          reqSkills: [
            { name: 'Tiếng Anh', importance: 'Bắt buộc' },
            { name: 'Logistics', importance: 'Bắt buộc' },
            { name: 'Giao tiếp', importance: 'Quan trọng' },
            { name: 'Excel', importance: 'Hữu ích' },
          ]
        },
      ],
    };

    // ── Bảng nối Skill → Khóa học (Kê đơn thuốc)
    const SKILL_COURSES_MAP = {
      'Quản lý thời gian': [{ title: 'Work Smarter, Not Harder: Time Management', src: 'Coursera × UC Irvine', dur: '3 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.coursera.org/learn/work-smarter-not-harder' }],
      'Problem Solving': [{ title: 'Effective Problem-Solving and Decision-Making', src: 'Coursera × UC Irvine', dur: '4 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.coursera.org/learn/problem-solving' }],
      'Bảo vệ thực vật': [{ title: 'Nghiệp Vụ Kiểm Dịch & Bảo Vệ Thực Vật Ứng Dụng', src: 'ĐH Cần Thơ (CTU)', dur: '4 tuần', price: '1.5tr', rating: 4.8, url: 'https://ctu.edu.vn' }],
      'Nông nghiệp công nghệ cao': [{ title: 'Smart Agriculture & IoT Systems', src: 'Wageningen / edX', dur: '6 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.edx.org/learn/agriculture' }],
      'Báo cáo tài chính': [{ title: 'Đọc Hiểu & Phân Tích Báo Cáo Tài Chính', src: 'Viện PACE', dur: '4 tuần', price: '1.8tr', rating: 4.9, url: 'https://pace.edu.vn' }],
      'Thuế': [{ title: 'Chính Sách Thuế & Quyết Toán Thuế Doanh Nghiệp', src: 'Hội Kế Toán Cần Thơ', dur: '3 tuần', price: '1.2tr', rating: 4.8, url: 'https://vcaa.edu.vn' }],
      'Phân tích tài chính': [{ title: 'Corporate Financial Analysis', src: 'Coursera × Wharton', dur: '5 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://coursera.org' }],
      'Kiểm toán': [{ title: 'Internal Auditing Fundamentals', src: 'IIA / edX', dur: '6 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://edx.org' }],
      'Quản trị rủi ro': [{ title: 'Financial Risk Management', src: 'GARP / Coursera', dur: '4 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://coursera.org' }],
      'Nghiệp vụ hải quan': [{ title: 'Thủ Tục Hải Quan & Khai Báo VNACCS/VCIS', src: 'VCCI Cần Thơ', dur: '4 tuần', price: '1.5tr', rating: 4.8, url: 'https://vccicantho.com.vn' }],
      'Xuất nhập khẩu': [{ title: 'Nghiệp Vụ Xuất Nhập Khẩu Thực Chiến', src: 'VCCI Cần Thơ', dur: '6 tuần', price: '2.2tr', rating: 4.9, url: 'https://vccicantho.com.vn' }],
      'Quản lý chuỗi cung ứng': [{ title: 'Supply Chain Management Specialization', src: 'Coursera × Rutgers', dur: '6 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://coursera.org' }],
      'Lên kế hoạch tour': [{ title: 'Nghiệp Vụ Điều Hành & Thiết Kế Tour', src: 'ĐH Cần Thơ (CTU)', dur: '4 tuần', price: '1.6tr', rating: 4.8, url: 'https://ctu.edu.vn' }],
      'Quản lý khách sạn': [{ title: 'Hotel Operations & Management', src: 'edX × Cornell', dur: '5 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://edx.org' }],
      'Customer Service': [{ title: 'Customer Service Excellence in Hospitality', src: 'Coursera', dur: '3 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.coursera.org/learn/customer-service-fundamentals' }],
      'Hướng dẫn du lịch': [{ title: 'Kỹ Năng Hướng Dẫn Viên Du Lịch Chuyên Nghiệp', src: 'Saigontourist Academy', dur: '6 tuần', price: '2.0tr', rating: 4.9, url: 'https://saigontourist.edu.vn/khoa-hoc-nghiep-vu-huong-dan-vien-du-lich/' }],

      'Python': [{ title: 'Python for Everybody', src: 'Coursera × Michigan', dur: '4 tuần', price: 'Miễn phí', rating: 4.9, url: 'https://www.coursera.org/specializations/python' }],
      'SQL': [{ title: 'SQL for Data Science', src: 'Coursera × UC Davis', dur: '4 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.coursera.org/learn/sql-for-data-science' }],
      'Git': [{ title: 'Git & GitHub Complete Guide', src: 'Udemy', dur: '2 tuần', price: '199K', rating: 4.8, url: 'https://www.udemy.com/course/git-and-github-bootcamp/' }],
      'Docker': [{ title: 'Docker & Kubernetes Guide', src: 'Udemy', dur: '3 tuần', price: '299K', rating: 4.9, url: 'https://www.udemy.com/course/docker-mastery/' }],
      'Power BI': [{ title: 'Power BI Data Analytics', src: 'Microsoft Learn', dur: '6 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://learn.microsoft.com/vi-vn/training/powerplatform/power-bi' }],
      'Machine Learning': [{ title: 'ML Specialization', src: 'DeepLearning.AI', dur: '8 tuần', price: 'Miễn phí', rating: 4.9, url: 'https://www.coursera.org/specializations/machine-learning-introduction' }],
      'TensorFlow': [{ title: 'TensorFlow Developer Cert', src: 'Google', dur: '6 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.coursera.org/professional-certificates/tensorflow-in-practice' }],
      'ReactJS': [{ title: 'React – The Complete Guide', src: 'Udemy', dur: '5 tuần', price: '399K', rating: 4.9, url: 'https://www.udemy.com/course/react-the-complete-guide-incl-redux/' }],
      'JavaScript': [{ title: 'JavaScript Algorithms & DS', src: 'freeCodeCamp', dur: '4 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures/' }],
      'CSS': [{ title: 'CSS – The Complete Guide', src: 'Udemy', dur: '3 tuần', price: '249K', rating: 4.7, url: 'https://www.udemy.com/course/css-the-complete-guide-incl-flexbox-grid-compiler/' }],
      'AWS': [{ title: 'AWS Cloud Practitioner', src: 'AWS Training', dur: '4 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://aws.amazon.com/training/digital/aws-cloud-practitioner-essentials/' }],
      'Tiếng Anh': [{ title: 'IELTS Academic Band 6.5+', src: 'British Council', dur: '12 tuần', price: '4.5tr', rating: 4.9, url: 'https://learnenglish.britishcouncil.org/' }],
      'Excel': [{ title: 'Excel & Power Query', src: 'Microsoft Learn', dur: '3 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://learn.microsoft.com/vi-vn/training/modules/excel-analyze-data/' }],
      'Digital Marketing': [{ title: 'Google Digital Marketing', src: 'Google Skillshop', dur: '4 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://skillshop.exceedlms.com/' }],
      'Giao tiếp': [{ title: 'Business Communication', src: 'PACE Institute', dur: '2 tuần', price: '1.5tr', rating: 4.8, url: 'https://www.pace.edu.vn/chuong-trinh-dao-tao/ky-nang-giao-tiep-hieu-qua' }],
      'SAP': [{ title: 'SAP S/4HANA Fundamentals', src: 'SAP Learning', dur: '5 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://learning.sap.com/' }],
      'Logistics': [{ title: 'Supply Chain Management', src: 'MIT OpenCourseWare', dur: '6 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://www.edx.org/learn/supply-chain-management' }],
      'Kế toán': [{ title: 'Kế Toán Tổng Hợp Thực Hành', src: 'ACCA Vietnam', dur: '8 tuần', price: '2.5tr', rating: 4.8, url: 'https://amis.misa.vn/' }],
      'MISA': [{ title: 'MISA SME Certified', src: 'MISA Academy', dur: '2 tuần', price: '800K', rating: 4.7, url: 'https://amis.misa.vn/' }],
      'FastAPI': [{ title: 'FastAPI Modern Python API', src: 'FastAPI Official', dur: '2 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://fastapi.tiangolo.com/tutorial/' }],
      'Statistics': [{ title: 'Statistics with Python', src: 'Coursera × Michigan', dur: '5 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://www.coursera.org/learn/statistics-with-python' }],
      'Figma': [{ title: 'Figma UI/UX Design', src: 'Udemy', dur: '3 tuần', price: '299K', rating: 4.8, url: 'https://www.udemy.com/topic/figma/' }],
      'Linux': [{ title: 'Linux Command Line Basics', src: 'Linux Foundation', dur: '3 tuần', price: 'Miễn phí', rating: 4.8, url: 'https://www.edx.org/learn/linux/the-linux-foundation-introduction-to-linux' }],
      'CI/CD': [{ title: 'CI/CD with GitHub Actions', src: 'GitHub Learning', dur: '2 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://docs.github.com/en/actions' }],
      'Sáng tạo': [{ title: 'Design Thinking', src: 'IDEO + Coursera', dur: '3 tuần', price: 'Miễn phí', rating: 4.9, url: 'https://www.coursera.org/learn/creative-thinking-techniques' }],
      'Lãnh đạo': [{ title: 'Leadership Skills', src: 'Harvard Online', dur: '4 tuần', price: 'Miễn phí', rating: 4.9, url: 'https://online.hbs.edu/courses/leadership-principles/' }],
      'IoT': [{ title: 'IoT for Beginners', src: 'Microsoft Learn', dur: '4 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://learn.microsoft.com/vi-vn/training/paths/introduction-iot-edge/' }],
    };

    function toggleRecView(mode) {
      const formCard = document.getElementById('recFormCardContainer');
      const resultCard = document.getElementById('recResultContainer');
      const pageRec = document.getElementById('page-recommend');
      if (mode === 'result') {
        if (formCard) formCard.style.display = 'none';
        if (resultCard) {
          resultCard.style.display = 'block';
          if (pageRec) {
            window.scrollTo({ top: pageRec.offsetTop - 20, behavior: 'smooth' });
          }
        }
      } else {
        saveRecommendationSessionState('form');
        if (resultCard) resultCard.style.display = 'none';
        if (formCard) {
          formCard.style.display = 'block';
          if (pageRec) {
            window.scrollTo({ top: pageRec.offsetTop - 20, behavior: 'smooth' });
          }
        }
      }
    }

    function runRecommendation(opts = {}) {
      // 🔒 YÊU CẦU ĐĂNG NHẬP: Người dùng bắt buộc phải đăng nhập tài khoản mới được sử dụng tính năng Chẩn đoán
      if (typeof isCandidateGuest === 'function' && isCandidateGuest()) {
        if (!opts.silentRestore) {
          alert('🔒 Bạn cần đăng nhập tài khoản để sử dụng tính năng Chẩn đoán kỹ năng!');
          if (typeof openAuthModal === 'function') openAuthModal('login');
        }
        return;
      }

      const major = document.getElementById('recMajor').value || 'economics';
      const name = document.getElementById('recName').value || 'Bạn';
      const prevRole = (document.getElementById('recPrevRole') ? document.getElementById('recPrevRole').value : '') || 'Thực tập sinh Kế toán';
      const targetRoleName = (document.getElementById('recTargetRole') ? document.getElementById('recTargetRole').value : '') || '';
      const level = document.getElementById('recLevel');
      const levelTxt = level ? level.options[level.selectedIndex].text : 'Năm 1';
      if (!major) { if (!opts.silentRestore) alert('Vui lòng chọn chuyên ngành!'); return; }
      if (selectedSkills.length === 0) { if (!opts.silentRestore) alert('Vui lòng chọn ít nhất 1 kỹ năng bạn đang có!'); return; }

      saveRecommendationSessionState('result');

      const jobs = JOB_REQUIREMENTS[major] || [];
      const userSkillsLow = selectedSkills.map(s => s.toLowerCase());

      // Chuyển sang View Kết quả riêng biệt
      toggleRecView('result');
      if (document.getElementById('recEmptyState')) document.getElementById('recEmptyState').style.display = 'none';
      if (document.getElementById('recResultHeader')) document.getElementById('recResultHeader').style.display = 'block';
      const resNameEl = document.getElementById('recResultName');
      if (resNameEl) resNameEl.textContent = `Kết quả phân tích khoảng cách kỹ năng: ${name}`;
      const resSubEl = document.getElementById('recResultSub');
      if (resSubEl) resSubEl.textContent = `Xuất phát điểm: ${prevRole} ➔ Chức vụ mục tiêu: ${targetRoleName || 'Vị trí đã chọn'} · ${levelTxt} · ${selectedSkills.length} kỹ năng đã có`;

      const container = document.getElementById('recJobCards');
      container.innerHTML = '';

      // Đánh giá tất cả vị trí và sắp xếp đưa đúng vị trí đã chọn lên ĐẦU TIÊN
      const sorted = jobs.map(j => {
        const userHas = j.reqSkills.filter(sk => userSkillsLow.some(u => u === sk.name.toLowerCase() || sk.name.toLowerCase().includes(u) || u.includes(sk.name.toLowerCase())));
        const missing = j.reqSkills.filter(sk => !userSkillsLow.some(u => u === sk.name.toLowerCase() || sk.name.toLowerCase().includes(u) || u.includes(sk.name.toLowerCase())));
        const pct = Math.round((userHas.length / j.reqSkills.length) * 100);
        const isTarget = (targetRoleName && j.job === targetRoleName);
        return { ...j, userHas, missing, pct, isTarget };
      }).sort((a, b) => {
        if (a.isTarget) return -1;
        if (b.isTarget) return 1;
        return b.pct - a.pct;
      });

      const targetJob = sorted.find(j => j.isTarget) || sorted[0];

      // ══════════════════════════════════════════════════════════
      // 🌟 KHỐI TIÊU ĐIỂM: KẾT QUẢ ĐÁNH GIÁ CHÍNH XÁC CHỨC VỤ ĐÃ CHỌN
      // ══════════════════════════════════════════════════════════
      const targetPctColor = targetJob.pct >= 70 ? 'var(--green)' : targetJob.pct >= 40 ? 'var(--amber)' : 'var(--red)';
      const targetFillGrad = targetJob.pct >= 70 ? 'linear-gradient(90deg,#10b981,#34d399)' : targetJob.pct >= 40 ? 'linear-gradient(90deg,#f59e0b,#fbbf24)' : 'linear-gradient(90deg,#dc2626,#ef4444)';

      const spotlightCard = document.createElement('div');
      spotlightCard.className = 'diag-card';
      spotlightCard.style.cssText = 'border:2.5px solid var(--primary);box-shadow:0 8px 30px var(--primary-glow);position:relative;background:var(--bg2);margin-bottom:24px;overflow:hidden';

      spotlightCard.innerHTML = `
    <div style="position:absolute;top:0;right:0;background:var(--primary);color:#fff;font-size:11px;font-weight:800;padding:6px 18px;border-bottom-left-radius:14px;letter-spacing:0.5px">
      🎯 CHỨC VỤ BẠN ĐÃ CHỌN ĐÁNH GIÁ
    </div>

    <!-- Header chức vụ -->
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;padding-right:160px;flex-wrap:wrap">
      <span style="font-size:38px">${targetJob.icon || '💼'}</span>
      <div>
        <div style="font-size:20px;font-weight:800;color:var(--text);display:flex;align-items:center;gap:8px">
          <span>Chức Vụ Mục Tiêu:</span>
          <span style="color:var(--primary)">${targetJob.job}</span>
        </div>
        <div style="font-size:12px;color:var(--text2);margin-top:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span>Chức vụ lúc trước / Hiện tại:</span>
          <span class="chip" style="font-size:11px;font-weight:700">${prevRole}</span>
          <span style="color:var(--primary);font-weight:800">➔</span>
          <span style="color:var(--text3)">Tiêu chuẩn đánh giá:</span>
          <span class="chip blue" style="font-size:11px;font-weight:700">${targetJob.reqSkills.length} kỹ năng trọng yếu</span>
        </div>
      </div>
    </div>

    <!-- Thanh tiến độ phù hợp -->
    <div style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px;margin-bottom:18px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-size:13px;font-weight:700;color:var(--text)">Mức độ đáp ứng tiêu chuẩn tuyển dụng Toàn quốc:</span>
        <span style="font-size:16px;font-weight:800;color:${targetPctColor}">${targetJob.pct}% Phù Hợp</span>
      </div>
      <div class="diag-progress-track" style="height:10px;border-radius:10px">
        <div class="diag-progress-fill" style="width:${targetJob.pct}%;background:${targetFillGrad};border-radius:10px"></div>
      </div>
      <div style="font-size:11px;color:var(--text3);margin-top:6px;display:flex;justify-content:space-between">
        <span>Đã có: <strong>${targetJob.userHas.length}/${targetJob.reqSkills.length}</strong> kỹ năng</span>
        <span>${targetJob.missing.length === 0 ? '✅ Đã đạt chuẩn tuyệt đối' : `⚠️ Còn thiếu: <strong>${targetJob.missing.length}</strong> kỹ năng cốt lõi`}</span>
      </div>
    </div>

    <!-- 2 CỘT: CHỨC VỤ ĐANG THIẾU GÌ (ĐỎ) vs KỸ NĂNG ĐÃ ĐÁP ỨNG (XANH) -->
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
      
      <!-- CỘT 1: CHỨC VỤ ĐANG THIẾU GÌ -->
      <div style="background:rgba(239,68,68,0.06);border:1.5px solid rgba(239,68,68,0.25);border-radius:var(--radius-sm);padding:16px">
        <div style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:var(--red);margin-bottom:12px">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
          ĐỐI VỚI VỊ TRÍ "${targetJob.job}", BẠN ĐANG THIẾU (${targetJob.missing.length} KỸ NĂNG):
        </div>
        ${targetJob.missing.length === 0 ? `
          <div style="background:var(--bg2);border:1px solid rgba(16,185,129,0.3);border-radius:8px;padding:14px;color:var(--green);font-size:13px;font-weight:700">
            🎉 Chúc mừng! Bạn đã đáp ứng đầy đủ 100% kỹ năng bắt buộc của vị trí ${targetJob.job}. Bạn hoàn toàn tự tin nộp hồ sơ ứng tuyển ngay hôm nay!
          </div>
        ` : targetJob.missing.map(sk => `
          <div style="background:var(--bg2);border:1px solid rgba(239,68,68,0.2);border-radius:8px;padding:10px 14px;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:14px;color:var(--red);display:flex;align-items:center;gap:6px">
                <span>❌</span> ${sk.name}
              </strong>
              <span style="font-size:10px;font-weight:700;background:rgba(239,68,68,0.12);color:var(--red);padding:2px 8px;border-radius:10px">${sk.importance}</span>
            </div>
            <div style="font-size:11px;color:var(--text2);margin-top:4px;line-height:1.4">
              📌 <em>Lý do thiếu hụt:</em> Doanh nghiệp trên Toàn quốc yêu cầu ứng viên vị trí <strong>${targetJob.job}</strong> phải sử dụng thành thạo để giải quyết công việc thực tế.
            </div>
          </div>
        `).join('')}
      </div>

      <!-- CỘT 2: KỸ NĂNG ĐÃ ĐÁP ỨNG -->
      <div style="background:rgba(16,185,129,0.06);border:1.5px solid rgba(16,185,129,0.25);border-radius:var(--radius-sm);padding:16px">
        <div style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:var(--green);margin-bottom:12px">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="9 11 12 14 22 4"/></svg>
          KỸ NĂNG BẠN ĐÃ ĐÁP ỨNG ĐƯỢC CHO CHỨC VỤ NÀY (${targetJob.userHas.length} KỸ NĂNG):
        </div>
        ${targetJob.userHas.length === 0 ? `
          <div style="background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:14px;color:var(--text3);font-size:12px">
            Chưa có kỹ năng nào trong hồ sơ của bạn trùng với tiêu chuẩn của vị trí này. Hãy chọn thêm kỹ năng bạn đã tích lũy ở cột bên trái hoặc tham gia đào tạo bổ sung.
          </div>
        ` : targetJob.userHas.map(sk => `
          <div style="background:var(--bg2);border:1px solid rgba(16,185,129,0.25);border-radius:8px;padding:10px 14px;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:14px;color:var(--green);display:flex;align-items:center;gap:6px">
                <span>✓</span> ${sk.name}
              </strong>
              <span style="font-size:10px;font-weight:700;background:rgba(16,185,129,0.12);color:var(--green);padding:2px 8px;border-radius:10px">Đã đạt chuẩn</span>
            </div>
            <div style="font-size:11px;color:var(--text3);margin-top:4px">
              Điểm cộng quan trọng giúp bạn cạnh tranh trong hồ sơ ứng tuyển vị trí ${targetJob.job}.
            </div>
          </div>
        `).join('')}
      </div>

    </div>

    <!-- KHỐI 3: ĐƠN THUỐC ĐÀO TẠO — CÁC KHÓA HỌC BÙ ĐẮP ĐÚNG NHỮNG GÌ CHỨC VỤ ĐANG THIẾU -->
    <div class="prescription-zone" style="background:var(--bg3);border:1.5px dashed var(--primary);border-radius:var(--radius-sm);padding:18px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:8px">
        <div style="font-size:14px;font-weight:800;color:var(--primary);display:flex;align-items:center;gap:8px">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
          KÊ ĐƠN KHÓA HỌC — BÙ ĐẮP ĐÚNG CÁC KỸ NĂNG THIẾU CỦA CHỨC VỤ "${targetJob.job}"
        </div>
        <span style="font-size:11px;color:var(--text2);background:var(--bg2);padding:3px 10px;border-radius:20px;border:1px solid var(--border)">
          🔗 Nhấn "Vào Học Ngay ↗" để mở khóa học trực tiếp
        </span>
      </div>

      ${targetJob.missing.length === 0 ? `
        <div style="text-align:center;padding:20px;color:var(--green);font-size:13px;font-weight:700">
          🎉 Bạn không có khoảng cách kỹ năng (Gap = 0) đối với vị trí này. Hãy xuất CV và nộp ngay!
        </div>
      ` : targetJob.missing.map(sk => {
        const courses = SKILL_COURSES_MAP[sk.name] || [{
          title: `Khóa Đào Tạo Kỹ Năng ${sk.name} Chuyên Sâu Cho ${targetJob.job}`,
          src: 'Coursera / edX / PACE',
          dur: '4 tuần',
          price: 'Miễn phí',
          rating: 4.8,
          url: 'https://www.coursera.org'
        }];
        return courses.map(c => `
          <div class="mini-course-card" style="margin-bottom:10px;background:var(--bg2);border:1px solid var(--border2);border-radius:var(--radius-sm);padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:14px;box-shadow:0 2px 8px rgba(0,0,0,0.04)">
            <div class="mini-course-left" style="flex:1">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                <span class="mini-course-skill-tag" style="background:rgba(239,68,68,0.1);color:var(--red);border:1px solid rgba(239,68,68,0.25);font-size:11px;font-weight:700;padding:2px 8px;border-radius:12px">
                  Bù đắp khoảng cách kỹ năng: ${sk.name}
                </span>
                <span style="font-size:11px;color:var(--primary);font-weight:600">Chuẩn chức vụ ${targetJob.job}</span>
              </div>
              <div class="mini-course-title" style="font-size:14px;font-weight:700;color:var(--text);margin-bottom:6px" title="${c.title}">${c.title}</div>
              <div class="mini-course-meta" style="font-size:11px;color:var(--text3);display:flex;gap:14px;flex-wrap:wrap">
                <span>🎓 Nền tảng: <strong style="color:var(--text2)">${c.src}</strong></span>
                <span>⏱ Thời lượng: <strong style="color:var(--text2)">${c.dur}</strong></span>
                <span>💰 Học phí: <strong style="color:var(--text2)">${c.price}</strong></span>
                <span>⭐ Đánh giá: <strong style="color:var(--amber)">${c.rating}</strong></span>
              </div>
            </div>
            <button class="action-btn" onclick="window.open('${c.url}','_blank')" style="background:var(--primary);color:#fff;border-color:var(--primary);padding:8px 16px;font-weight:700;border-radius:var(--radius-sm);white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:6px">
              Vào Học Ngay ↗
            </button>
          </div>
        `).join('');
      }).join('')}
    </div>
  `;

      container.appendChild(spotlightCard);

      // ══════════════════════════════════════════════════════════
      // 📚 PHẦN CÁC VỊ TRÍ KHÁC CÙNG NGÀNH ĐỂ THAM KHẢO THÊM
      // ══════════════════════════════════════════════════════════
      const otherJobs = sorted.filter(j => !j.isTarget);
      if (otherJobs.length > 0) {
        const sectionHeader = document.createElement('div');
        sectionHeader.style.cssText = 'margin:30px 0 16px 0;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:10px';
        sectionHeader.innerHTML = `
      <div style="font-size:15px;font-weight:800;color:var(--text);display:flex;align-items:center;gap:8px">
        <span>📊</span> CÁC VỊ TRÍ KHÁC TRONG NGÀNH ĐỂ BẠN THAM KHẢO THÊM (${otherJobs.length} vị trí)
      </div>
      <span style="font-size:11px;color:var(--text3)">So sánh tỷ lệ phù hợp với kỹ năng hiện có</span>
    `;
        container.appendChild(sectionHeader);

        otherJobs.forEach(j => {
          const pctColor = j.pct >= 70 ? 'var(--green)' : j.pct >= 40 ? 'var(--amber)' : 'var(--red)';
          const badgeCls = j.pct >= 70 ? 'high' : j.pct >= 40 ? 'mid' : 'low';
          const fillGrad = j.pct >= 70 ? 'linear-gradient(90deg,#10b981,#34d399)' : j.pct >= 40 ? 'linear-gradient(90deg,#f59e0b,#fbbf24)' : 'linear-gradient(90deg,#ef4444,#f87171)';

          const hasHTML = j.userHas.map(sk => `<span class="diag-skill-item have">✅ ${sk.name}<span style="font-size:9px;opacity:.7;margin-left:3px">${sk.importance}</span></span>`).join('');
          const missingHTML = j.missing.map(sk => `<span class="diag-skill-item missing">❌ ${sk.name}<span style="font-size:9px;opacity:.7;margin-left:3px">${sk.importance}</span></span>`).join('');

          let prescHTML = '';
          if (j.missing.length === 0) {
            prescHTML = `<div class="no-gap-msg">🎉 Bạn đã đáp ứng đầy đủ yêu cầu của vị trí này.</div>`;
          } else {
            prescHTML = j.missing.map(sk => {
              const courses = SKILL_COURSES_MAP[sk.name] || [{ title: `Học ${sk.name}`, src: 'Coursera / edX', dur: '4 tuần', price: 'Miễn phí', rating: 4.7, url: 'https://www.coursera.org' }];
              return courses.map(c => `
            <div class="mini-course-card" style="margin-bottom:6px">
              <div class="mini-course-left">
                <div class="mini-course-skill-tag">Bù đắp: ${sk.name}</div>
                <div class="mini-course-title" title="${c.title}">${c.title}</div>
                <div class="mini-course-meta">
                  <span>🎓 ${c.src}</span>
                  <span>⏱ ${c.dur}</span>
                  <span>💰 ${c.price}</span>
                  <span>⭐ ${c.rating}</span>
                </div>
              </div>
              <button class="mini-course-enroll" onclick="window.open('${c.url}','_blank')">Vào Học Ngay ↗</button>
            </div>
          `).join('');
            }).join('');
          }

          const card = document.createElement('div');
          card.className = 'diag-card';
          card.innerHTML = `
        <div class="diag-header">
          <div>
            <div class="diag-job-name">${j.icon} ${j.job}</div>
            <div style="font-size:11px;color:var(--text2);margin-top:3px">
              <span style="color:var(--text3)">Mục tiêu phụ:</span> <span class="chip blue" style="font-size:10px;padding:1px 6px">${j.job}</span>
            </div>
          </div>
          <span class="diag-match-badge ${badgeCls}">${j.pct}% Phù Hợp</span>
        </div>
        <div class="diag-progress-wrap">
          <div class="diag-progress-track">
            <div class="diag-progress-fill" style="width:${j.pct}%;background:${fillGrad}"></div>
          </div>
        </div>
        <div class="diag-section">
          <div class="diag-section-title diagnosis">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            CHẨN ĐOÁN KỸ NĂNG — ${j.reqSkills.length} kỹ năng yêu cầu
          </div>
          ${j.userHas.length > 0 ? `<div style="margin-bottom:8px">${hasHTML}</div>` : ''}
          ${j.missing.length > 0 ? missingHTML : `<div style="font-size:11px;color:var(--green);font-weight:600">✅ Bạn đã có đủ tất cả kỹ năng!</div>`}
        </div>
        <div class="prescription-zone">
          <div class="diag-section-title prescription" style="margin-bottom:12px">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
            KÊ ĐƠN KHÓA HỌC BÙ ĐẮP
          </div>
          ${prescHTML}
        </div>
      `;
          container.appendChild(card);
        });
      }

      // Cuộn lên đầu view kết quả để xem rõ báo cáo phân tích
      const resContainer = document.getElementById('recResultContainer');
      if (resContainer) {
        resContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        spotlightCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    // ══════════════════════════════════════════════════════
    //  WORKERS TABLE
    // ══════════════════════════════════════════════════════
