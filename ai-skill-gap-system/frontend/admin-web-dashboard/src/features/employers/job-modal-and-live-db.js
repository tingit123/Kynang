    function openJobModal() {
      const modal = document.getElementById('jobModal');
      if (modal) modal.classList.add('open');
      const u438Btn = document.getElementById('jobModalSubmitU438');
      if (u438Btn) {
        bindU438ButtonPress(u438Btn);
        resetU438Button(u438Btn, 'Đăng Tin');
      }
      try {
        let comp = '';
        if (typeof currentUser !== 'undefined' && currentUser) {
          comp = currentUser.company_name || (currentUser.role === 'employer' ? (currentUser.full_name || currentUser.username) : '') || '';
        }
        if (!comp) {
          const stored = localStorage.getItem('current_user');
          if (stored) {
            const u = JSON.parse(stored);
            comp = u.company_name || (u.role === 'employer' ? (u.full_name || u.username) : '') || '';
          }
        }
        const compInp = document.getElementById('jobModalCompany');
        if (compInp && comp && !compInp.value) {
          compInp.value = comp;
        }
      } catch (e) {
        console.warn('openJobModal prefill error:', e);
      }
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
    }

    function closeJobModal() {
      const modal = document.getElementById('jobModal');
      if (modal) modal.classList.remove('open');
      const form = modal ? modal.querySelector('form') : null;
      if (form) {
        form.reset();
      } else {
        ['jobModalTitle', 'jobModalCompany', 'jobModalAddress', 'jobModalSalaryMin', 'jobModalSalaryMax', 'jobModalDesc'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        const city = document.getElementById('jobModalCity');
        if (city) city.selectedIndex = 0;
        const ind = document.getElementById('jobModalIndustry');
        if (ind) ind.selectedIndex = 0;
        const sz = document.getElementById('jobModalCompanySize');
        if (sz) sz.selectedIndex = 0;
      }
      const counter = document.getElementById('jobModalAddressCounter');
      if (counter) counter.textContent = '0 / 255';
      window._editingJobId = null;
      const mainTitle = document.getElementById('jobModalMainTitle');
      if (mainTitle) mainTitle.textContent = 'Đăng Tin Tuyển Dụng Mới';
      document.querySelectorAll('#jobModalSkillTags .jm-skill-tag').forEach(el => el.remove());
      if (typeof closeJobModalSkillPicker === 'function') closeJobModalSkillPicker();
      const u438Btn = document.getElementById('jobModalSubmitU438');
      if (u438Btn) resetU438Button(u438Btn, 'Đăng Tin');
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
    }

    function jobModalUpdateAddressCounter() {
      const addr = document.getElementById('jobModalAddress');
      const counter = document.getElementById('jobModalAddressCounter');
      if (counter) {
        const len = addr ? addr.value.length : 0;
        counter.textContent = `${len} / 255`;
      }
    }

    const JOB_MODAL_INDUSTRY_LIST = [
      'Công nghệ thông tin',
      'Du lịch & Khách sạn',
      'Logistics & Xuất nhập khẩu',
      'Kinh tế & Tài chính'
    ];
    const JOB_MODAL_FALLBACK_SKILLS = {
      'Du lịch & Khách sạn': [
        { category: 'Nghiệp vụ Du lịch & Lưu trú', skills: ['Tiếng Anh', 'Giao tiếp', 'Chăm sóc khách hàng', 'Nghiệp vụ lễ tân', 'Đặt phòng', 'Hướng dẫn du lịch', 'Quản trị khách sạn', 'Xử lý tình huống', 'Tổ chức sự kiện', 'Excel'] }
      ],
      'Logistics & Xuất nhập khẩu': [
        { category: 'Chuỗi cung ứng & Xuất nhập khẩu', skills: ['Excel', 'Quản lý kho', 'WMS', 'OMS', 'Quản lý tồn kho', 'Điều phối vận tải', 'Chứng từ xuất nhập khẩu', 'Khai báo hải quan', 'Incoterms', 'Tiếng Anh', 'Đàm phán'] }
      ],
      'Kinh tế & Tài chính': [
        { category: 'Tài chính, Kế toán & Kinh doanh', skills: ['Excel', 'Kế toán', 'Phân tích dữ liệu', 'Power BI', 'SQL', 'Marketing', 'CRM', 'CDP', 'Báo cáo tài chính', 'Kiểm toán', 'Phân tích tài chính', 'Giao tiếp'] }
      ]
    };

    let _jmPickerSelected = [];
    let _jmPickerIndustry = 'Công nghệ thông tin';
    let _jmPickerTarget = 'modal';
    let _jmPickerCustomOpts = null;

    function _jmNormalizeIndustry(ind) {
      const map = {
        'IT': 'Công nghệ thông tin',
        'Du lịch': 'Du lịch & Khách sạn',
        'Logistics': 'Logistics & Xuất nhập khẩu',
        'Kinh tế': 'Kinh tế & Tài chính'
      };
      return map[ind] || ind || 'Công nghệ thông tin';
    }

    function _jmEsc(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function _jmGetSelectedTagsFromModal() {
      const box = document.getElementById('jobModalSkillTags');
      if (!box) return [];
      return Array.from(box.querySelectorAll('.jm-skill-tag'))
        .map(el => (el.firstChild ? el.firstChild.textContent : el.textContent).replace('×', '').trim())
        .filter(Boolean);
    }

    function _jmGetSelectedTagsFromInline() {
      const box = document.getElementById('empSkillTagsContainer');
      if (!box) return [];
      return Array.from(box.querySelectorAll('.emp-form-skill-tag'))
        .map(el => (el.firstChild ? el.firstChild.textContent : el.textContent).replace(/[✕×]/g, '').trim())
        .filter(Boolean);
    }

    function _jmGetGroupsForIndustry(ind) {
      if (ind === 'Công nghệ thông tin') {
        if (typeof IT_SKILL_CATEGORIES_DATA !== 'undefined' && Array.isArray(IT_SKILL_CATEGORIES_DATA)) {
          return IT_SKILL_CATEGORIES_DATA.map(c => ({ category: c.category, skills: c.skills }));
        }
        const itOpts = (window.SkillGapSkillOptions && window.SkillGapSkillOptions.IT) || ['Python', 'SQL', 'JavaScript', 'React', 'FastAPI', 'Docker', 'Git', 'REST API'];
        return [{ category: 'Công nghệ thông tin', skills: itOpts }];
      }
      const keyMap = {
        'Du lịch & Khách sạn': 'tourism',
        'Logistics & Xuất nhập khẩu': 'logistics',
        'Kinh tế & Tài chính': 'economics'
      };
      const k = keyMap[ind];
      if (k && typeof QUICK_SKILLS_BY_INDUSTRY !== 'undefined' && QUICK_SKILLS_BY_INDUSTRY[k]) {
        const reqs = (typeof JOB_REQUIREMENTS !== 'undefined' && JOB_REQUIREMENTS[k])
          ? JOB_REQUIREMENTS[k].flatMap(j => (j.reqSkills || []).map(r => r.name))
          : [];
        const merged = Array.from(new Set([...QUICK_SKILLS_BY_INDUSTRY[k], ...reqs]));
        return [{ category: ind, skills: merged }];
      }
      return JOB_MODAL_FALLBACK_SKILLS[ind] || JOB_MODAL_FALLBACK_SKILLS['Kinh tế & Tài chính'];
    }

    function openJobModalSkillPicker(target = 'modal', opts = {}) {
      _jmPickerTarget = (target === 'inline' || target === 'custom') ? target : 'modal';
      _jmPickerCustomOpts = _jmPickerTarget === 'custom' ? (opts || {}) : null;

      let chosenInd = '';
      if (_jmPickerTarget === 'custom') {
        chosenInd = _jmNormalizeIndustry(opts?.industry || '');
      } else {
        const indSel = document.getElementById(_jmPickerTarget === 'inline' ? 'empJobIndustryInput' : 'jobModalIndustry');
        chosenInd = (indSel && indSel.value || '').trim();
        if (!chosenInd) {
          const box = document.getElementById(_jmPickerTarget === 'inline' ? 'customEmpJobIndBox' : 'u031_box_jobModalIndustry');
          if (box) {
            box.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (typeof setU031Open === 'function') setU031Open(box, true, true);
          }
          alert('Vui lòng chọn Ngành nghề trước khi thêm kỹ năng.');
          return;
        }
      }

      const picker = document.getElementById('jobModalSkillPicker');
      if (!picker) return;
      _jmPickerSelected = _jmPickerTarget === 'custom'
        ? (Array.isArray(opts?.selected) ? [...opts.selected] : [])
        : (_jmPickerTarget === 'inline' ? _jmGetSelectedTagsFromInline() : _jmGetSelectedTagsFromModal());
      _jmPickerIndustry = _jmNormalizeIndustry(chosenInd);
      const subEl = document.getElementById('jobModalSkillPickerSub');
      if (subEl) subEl.textContent = `Ngành: ${_jmPickerIndustry} · Nhấn vào kỹ năng để chọn hoặc bỏ chọn`;
      const searchEl = document.getElementById('jobModalSkillPickerSearch');
      if (searchEl) searchEl.value = '';
      picker.hidden = false;
      renderJobModalSkillPicker();
      setTimeout(() => searchEl?.focus(), 40);
    }

    function closeJobModalSkillPicker() {
      const picker = document.getElementById('jobModalSkillPicker');
      if (picker) picker.hidden = true;
    }

    function setJobModalSkillPickerIndustry(ind) {
      _jmPickerIndustry = ind;
      renderJobModalSkillPicker();
    }

    function toggleJobModalPickerSkill(skill) {
      const idx = _jmPickerSelected.indexOf(skill);
      if (idx >= 0) {
        _jmPickerSelected.splice(idx, 1);
      } else {
        const maxCount = _jmPickerCustomOpts?.maxCount;
        if (maxCount && _jmPickerSelected.length >= maxCount) {
          alert(`Chỉ chọn tối đa ${maxCount} kỹ năng ưu tiên.`);
          return;
        }
        _jmPickerSelected.push(skill);
      }
      renderJobModalSkillPicker();
    }

    function addCustomSkillFromPicker() {
      const searchEl = document.getElementById('jobModalSkillPickerSearch');
      const val = (searchEl?.value || '').trim();
      if (!val) return;
      if (!_jmPickerSelected.includes(val)) _jmPickerSelected.push(val);
      if (searchEl) searchEl.value = '';
      renderJobModalSkillPicker();
    }

    function renderJobModalSkillPicker() {
      const grid = document.getElementById('jobModalSkillPickerGrid');
      const countEl = document.getElementById('jobModalSkillPickerCount');
      const confirmBtn = document.getElementById('jobModalSkillPickerConfirm');
      const q = (document.getElementById('jobModalSkillPickerSearch')?.value || '').trim().toLowerCase();

      if (countEl) countEl.textContent = `Đã chọn: ${_jmPickerSelected.length} kỹ năng`;
      if (confirmBtn) confirmBtn.textContent = _jmPickerSelected.length ? `Xác nhận (${_jmPickerSelected.length})` : 'Xác nhận';
      if (!grid) return;

      const groups = _jmGetGroupsForIndustry(_jmPickerIndustry);
      let html = '';
      groups.forEach(g => {
        const matched = q ? g.skills.filter(s => s.toLowerCase().includes(q)) : g.skills;
        if (!matched.length) return;
        const singleCol = groups.length === 1 ? 'style="grid-column:1 / -1"' : '';
        html += `
          <div class="u029-cat-card" ${singleCol}>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
              <span style="font-weight:800;font-size:12.5px;color:#16151B">${_jmEsc(g.category)}</span>
              <span style="font-size:11px;font-weight:600;color:#8E8A97">${matched.length} kỹ năng</span>
            </div>
            <div class="u019-list">
              ${matched.map(skill => {
                const pressed = _jmPickerSelected.includes(skill);
                return `<button type="button" class="u019-chip" aria-pressed="${pressed}" onclick="toggleJobModalPickerSkill('${_jmEsc(skill).replace(/'/g, "\\'")}')"><i><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 5"/></svg></i><span>${_jmEsc(skill)}</span></button>`;
              }).join('')}
            </div>
          </div>`;
      });

      if (!html) {
        html = `<div style="grid-column:1 / -1;padding:24px;text-align:center;font-size:13px;color:#64748b;">Không tìm thấy kỹ năng khớp "${_jmEsc(q)}". Nhấn <b>Enter</b> để thêm kỹ năng này.</div>`;
      }
      grid.innerHTML = html;
    }

    function confirmJobModalSkillPicker() {
      if (_jmPickerTarget === 'custom') {
        if (typeof _jmPickerCustomOpts?.onConfirm === 'function') {
          _jmPickerCustomOpts.onConfirm([..._jmPickerSelected]);
        }
      } else if (_jmPickerTarget === 'inline') {
        const container = document.getElementById('empSkillTagsContainer');
        const addBtn = document.getElementById('empAddSkillBtn') || (container && container.querySelector('button'));
        if (container) {
          container.querySelectorAll('.emp-form-skill-tag').forEach(el => el.remove());
          _jmPickerSelected.forEach(skill => {
            const span = document.createElement('span');
            span.className = 'emp-form-skill-tag';
            span.style.cssText = 'background:#16151B; color:#ffffff; border:1px solid #16151B; font-size:12px; font-weight:700; padding:5px 12px; border-radius:9999px; display:inline-flex; align-items:center; gap:6px';
            span.innerHTML = `${_jmEsc(skill)} <span onclick="empRemoveTag(this)" style="cursor:pointer; font-weight:900; color:#e2e8f0">✕</span>`;
            if (addBtn) container.insertBefore(span, addBtn);
            else container.appendChild(span);
          });
        }
      } else {
        const container = document.getElementById('jobModalSkillTags');
        const addBtn = document.getElementById('jobModalAddSkillBtn');
        if (container && addBtn) {
          container.querySelectorAll('.jm-skill-tag').forEach(el => el.remove());
          _jmPickerSelected.forEach(skill => {
            const span = document.createElement('span');
            span.className = 'jm-skill-tag';
            span.style.cssText = 'display:inline-flex; align-items:center; gap:6px; background:#16151B; color:#ffffff; border:1px solid #16151B; padding:5px 12px; border-radius:9999px; font-size:12.5px; font-weight:700;';
            span.innerHTML = `${_jmEsc(skill)} <button type="button" onclick="this.parentElement.remove()" style="border:none; background:none; color:#e2e8f0; cursor:pointer; padding:0; font-size:15px; line-height:1; display:inline-flex; align-items:center;">&times;</button>`;
            container.insertBefore(span, addBtn);
          });
        }
      }
      closeJobModalSkillPicker();
    }

    function jobModalAddSkillTag() {
      openJobModalSkillPicker();
    }

    function jobModalRemoveSkillTag(el) {
      if (!el) return;
      const tagSpan = el.closest('.jm-skill-tag') || el.parentElement;
      if (tagSpan) {
        tagSpan.remove();
      }
    }

    function showJobModalToast(message) {
      const toast = document.createElement('div');
      toast.className = 'job-modal-toast';
      toast.innerHTML = `<span style="font-size:16px;">✓</span> <span>${message || 'Đăng tin tuyển dụng thành công!'}</span>`;
      toast.style.cssText = 'position:fixed; top:24px; left:50%; transform:translateX(-50%); background:#10b981; color:#ffffff; padding:12px 24px; border-radius:10px; font-weight:700; font-size:14px; box-shadow:0 10px 25px rgba(0,0,0,0.2); z-index:999999; display:flex; align-items:center; gap:8px; transition:opacity 0.3s ease, transform 0.3s ease;';
      document.body.appendChild(toast);
      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(-50%) translateY(-10px)';
        setTimeout(() => toast.remove(), 300);
      }, 3000);
    }

    async function employerRequest(path, options = {}) {
      const response = await fetch(`${API_BASE}/api${path}`, {
        ...options, credentials: 'include', headers: getAuthHeaders()
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = typeof data?.detail === 'string' ? data.detail : '';
        throw new Error(detail || `Không thể xử lý yêu cầu (HTTP ${response.status}).`);
      }
      return data;
    }

    function employerSalary(value) {
      if (!value) return null;
      const amount = Math.round(Number(value) * 1000000);
      if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Mức lương không hợp lệ.');
      return amount;
    }

    function employerJobView(job) {
      const min = job.salary_min == null ? null : job.salary_min / 1000000;
      const max = job.salary_max == null ? null : job.salary_max / 1000000;
      return {
        ...job,
        salary_text: min != null && max != null ? `${min}–${max} triệu` :
          min != null ? `Từ ${min} triệu` : max != null ? `Đến ${max} triệu` : 'Thỏa thuận',
        applications_count: job.applications_count ?? 0,
        skills: job.skills ?? []
      };
    }

    async function saveEmployerJob(payload, jobId) {
      if (!payload.title || !payload.company) throw new Error('Vui lòng nhập tên vị trí và công ty.');
      const viewer = currentUser;
      await employerRequest(jobId ? `/jobs/${jobId}` : '/jobs/', {
        method: jobId ? 'PUT' : 'POST', body: JSON.stringify(payload)
      });
      if (viewer === currentUser) {
        await loadEmployerPortalJobs();
      }
    }

    function bindU438ButtonPress(btn) {
      if (!btn || btn.dataset.u438Bound) return;
      btn.dataset.u438Bound = '1';
      const down = () => { if (btn.dataset.s === 'idle' && !btn.disabled) btn.classList.add('is-down'); };
      const up = () => btn.classList.remove('is-down');
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && btn.dataset.s === 'idle' && !btn.disabled) {
          btn.classList.add('is-down');
        }
      });
      btn.addEventListener('keyup', up);
    }

    function resetU438Button(btn, defaultLabel) {
      if (!btn) return;
      btn.dataset.s = 'idle';
      btn.classList.remove('is-grow', 'is-down');
      btn.style.removeProperty('--w');
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      const lbl = btn.querySelector('.u438-l');
      if (lbl && defaultLabel) lbl.textContent = defaultLabel;
      const live = btn.closest('.u438')?.querySelector('.u438-live');
      if (live) live.textContent = '';
    }

    async function runU438ButtonAction(btn, asyncWork, opts = {}) {
      if (!btn) return await asyncWork();
      bindU438ButtonPress(btn);
      const lbl = btn.querySelector('.u438-l');
      const live = btn.closest('.u438')?.querySelector('.u438-live');
      const rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const originalLabel = opts.originalLabel || (lbl ? lbl.textContent : 'Đăng Tin');
      const doneLabel = opts.doneLabel || originalLabel;
      const idleW = btn.offsetWidth || 120;

      btn.classList.remove('is-down', 'is-grow');
      btn.style.setProperty('--w', idleW + 'px');
      void btn.offsetWidth;
      btn.style.setProperty('--w', '48px');
      btn.dataset.s = 'busy';
      btn.setAttribute('aria-busy', 'true');
      btn.disabled = true;
      if (live) live.textContent = opts.busyAnnouncement || 'Đang đăng tin…';

      const wait = ms => new Promise(resolve => setTimeout(resolve, rm ? 0 : ms));
      try {
        await Promise.all([asyncWork(), wait(700)]);
        btn.dataset.s = 'ok';
        btn.removeAttribute('aria-busy');
        if (live) live.textContent = opts.doneAnnouncement || 'Đã đăng tin thành công.';
        await wait(950);
        btn.classList.add('is-grow');
        if (lbl) lbl.textContent = doneLabel;
        btn.dataset.s = 'idle';
        btn.style.setProperty('--w', idleW + 'px');
        await wait(520);
        btn.disabled = false;
        return true;
      } catch (err) {
        btn.classList.add('is-grow');
        btn.dataset.s = 'idle';
        btn.style.setProperty('--w', idleW + 'px');
        btn.removeAttribute('aria-busy');
        btn.disabled = false;
        if (lbl) lbl.textContent = originalLabel;
        if (live) live.textContent = err?.message || 'Có lỗi xảy ra.';
        throw err;
      }
    }

    async function submitNewJobFromModal(button) {
      const btn = button || document.getElementById('jobModalSubmitU438');
      if (btn?.disabled || btn?.dataset?.s === 'busy') return;
      try {
        const formValue = id => document.getElementById(id)?.value.trim() || '';
        const jobId = window._editingJobId;
        const skills = [...document.querySelectorAll('#jobModalSkillTags .jm-skill-tag')]
          .map(tag => tag.textContent.replace(/[✕×]/g, '').trim()).filter(Boolean);
        const payload = {
          title: formValue('jobModalTitle'),
          company: formValue('jobModalCompany'),
          location: [formValue('jobModalAddress'), formValue('jobModalCity')].filter(Boolean).join(', ') || 'Cần Thơ',
          industry: formValue('jobModalIndustry') || 'IT',
          salary_min: employerSalary(formValue('jobModalSalaryMin')),
          salary_max: employerSalary(formValue('jobModalSalaryMax')),
          description: formValue('jobModalDesc'),
          skills
        };
        await runU438ButtonAction(btn, () => saveEmployerJob(payload, jobId), {
          originalLabel: 'Đăng Tin',
          doneLabel: 'Đã đăng',
          busyAnnouncement: 'Đang đăng tin tuyển dụng…',
          doneAnnouncement: jobId ? 'Đã lưu thay đổi tin tuyển dụng.' : 'Đã đăng tin tuyển dụng.'
        });
        closeJobModal();
        showJobModalToast(jobId ? 'Đã lưu thay đổi tin tuyển dụng.' : 'Đã đăng tin tuyển dụng.');
      } catch (error) {
        alert(error.message);
      }
    }
    document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open') }));

    // ══════════════════════════════════════════════════════
    //  THEME & SIDEBAR
    // ══════════════════════════════════════════════════════
    function toggleTheme() {
      const html = document.documentElement;
      html.setAttribute('data-theme', html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    }
    function toggleSidebar() {
      const sb = document.getElementById('sidebar');
      const mn = document.getElementById('main');
      sb.classList.toggle('collapsed');
      mn.classList.toggle('expanded');
    }

    function applyGlobalFilter() { }

    // ══════════════════════════════════════════════════════
    //  INIT
    // ══════════════════════════════════════════════════════

    // ══════════════════════════════════════════════════════
    //  DYNAMIC DATA INTEGRATION (1,000 JDs · 500 CVs)
    // ══════════════════════════════════════════════════════
    const API_BASE = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE)
      ? DASHBOARD_AUTH.API_BASE
      : (window.location.protocol + '//' + ((window.location.hostname === 'localhost' || !window.location.hostname) ? '127.0.0.1' : window.location.hostname) + ':8000');
    let RAW_WORKERS = [...WORKERS_DATA];
    let RAW_JOBS = [...JOBS_DATA];

    async function fetchLiveDBData() {
      // 1. Live KPI & Charts được đồng bộ thống nhất qua applyGlobalLocationQuarterUpdate()
      // (Tránh gọi trùng lặp /api/kpi làm ghi đè hoặc hủy request khi reload trang)

      // 2. Load 500 CVs
      try {
        const res = await fetch(`${API_BASE}/api/surveys/?limit=500`);
        if (res.ok) {
          const surveys = await res.json();
          if (surveys.length > 0) {
            RAW_WORKERS = surveys.map(s => ({
              id: s.student_code,
              name: s.full_name,
              major: s.major,
              school: s.institution,
              skills: s.skills || [],
              match: s.recommended_role || 'Chuyên viên nghiệp vụ',
              status: 'active'
            }));
            renderWorkers();

            // Populate quick student select in recommendation page
            const qSel = document.getElementById('recStudentQuick');
            if (qSel) {
              qSel.innerHTML = '<option value="">-- Chọn 1 trong 500 sinh viên mẫu trong CSDL --</option>' +
                RAW_WORKERS.slice(0, 100).map(w => `<option value="${w.id}">${w.id} - ${w.name} (${w.major})</option>`).join('');
            }
          }
        }
      } catch (e) { }

      // 3. Load 1,000 JDs
      try {
        const res = await fetch(`${API_BASE}/api/jobs/?limit=1000`);
        if (res.ok) {
          const jobs = await res.json();
          if (jobs.length > 0) {
            RAW_JOBS = jobs.map(j => {
              const sal = j.salary_min ? `${(j.salary_min / 1000000).toFixed(0)}–${(j.salary_max / 1000000).toFixed(0)}tr/th` : 'Thương lượng';
              const loc = (j.location && j.location.trim() && j.location !== 'Chưa cập nhật') ? j.location : 'Cần Thơ';
              return {
                id: `JB${String(j.id).padStart(4, '0')}`,
                dbId: j.id,
                title: j.title,
                company: j.company,
                location: loc,
                industry: j.industry,
                salary: sal,
                skills: j.skills || [],
                url: j.source_url || '#'
              };
            });
            renderEmployers();
          }
        }
      } catch (e) { }
    }

    function onSelectQuickStudent(code) {
      if (!code) return;
      const s = RAW_WORKERS.find(w => w.id === code);
      if (!s) return;
      document.getElementById('recName').value = s.name;

      // Update Chức vụ lúc trước (hỗ trợ cả select dropdown)
      const prevInput = document.getElementById('recPrevRole');
      if (prevInput) {
        const val = s.match ? `Thực tập sinh (${s.match})` : (s.major ? `Sinh viên ngành ${s.major}` : 'Thực tập sinh Kế toán');
        let exists = Array.from(prevInput.options || []).some(o => o.value === val);
        if (!exists && prevInput.tagName === 'SELECT') {
          const opt = new Option(val, val, true, true);
          prevInput.add(opt);
        }
        prevInput.value = val;
        prevInput.classList.toggle('is-ok', Boolean(val.trim()));
      }

      // Guess industry
      const m = (s.major || '').toLowerCase();
      let ind = 'IT';
      if (m.includes('kế toán') || m.includes('tài chính') || m.includes('kinh tế')) ind = 'economics';
      else if (m.includes('du lịch') || m.includes('khách sạn')) ind = 'tourism';
      else if (m.includes('logistics') || m.includes('vận tải')) ind = 'logistics';
      else if (m.includes('nông nghiệp')) ind = 'agriculture';

      document.getElementById('recMajor').value = ind;
      onMajorChange(ind);

      // Khớp chức vụ mục tiêu với sinh viên mẫu
      if (s.match) {
        const targetSelect = document.getElementById('recTargetRole');
        if (targetSelect) {
          const matchOpt = Array.from(targetSelect.options).find(o =>
            o.value.toLowerCase().includes(s.match.toLowerCase()) ||
            s.match.toLowerCase().includes(o.value.toLowerCase())
          );
          if (matchOpt) {
            targetSelect.value = matchOpt.value;
            updateTargetRoleHint(matchOpt.value);
          }
        }
      }

      selectedSkills = [...(s.skills || [])];
      renderSelectedTags();
      renderCategorySkills('');
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      if (typeof window.syncU434State === 'function') window.syncU434State(false);
    }

    function onWorkerSearch(q) {
      workerSearchQuery = (q || '').trim().toLowerCase();
      workerPage = 1;
      renderWorkers();
    }

    // ══════════════════════════════════════════════════════
    //  DEBOUNCED SEARCH & JOB PAGINATION (API ?q=...&limit=12&offset=0)
    // ══════════════════════════════════════════════════════
    function debounce(func, delay = 500) {
      let timeoutId;
      return function (...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
      };
    }

    const debouncedJobSearch = debounce(async (query) => {
      await fetchJobsPaged(query, 0, 12);
    }, 500);

    function onJobSearch(q) {
      jobSearchQuery = (q || '').trim();
      jobPage = 1;
      debouncedJobSearch(jobSearchQuery);
    }

    async function fetchJobsPaged(query = '', offset = 0, limit = 12) {
      const badge = document.getElementById('jobCountBadge');
      try {
        const params = new URLSearchParams({
          q: query || '',
          limit: limit.toString(),
          offset: offset.toString()
        });
        const res = await fetch(`${API_BASE}/api/jobs/paged?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          const totalCount = (data.total !== undefined) ? data.total : (data.items ? data.items.length : 0);
          const currentLoc = (typeof currentGlobalLocation !== 'undefined') ? currentGlobalLocation : 'all';
          const displayCount = (currentLoc === 'all') ? 3007 : (currentLoc === 'HN' || currentLoc === 'HCM' ? 1000 : (currentLoc === 'CT' ? 1007 : totalCount));
          if (badge) {
            badge.textContent = `${displayCount.toLocaleString()} Tin Tuyển Dụng`;
          }
          if (Array.isArray(data.items)) {
            const mapped = data.items.map(j => {
              const sal = j.salary_min ? `${(j.salary_min / 1000000).toFixed(0)}–${(j.salary_max / 1000000).toFixed(0)}tr/th` : 'Thương lượng';
              const loc = (j.location && j.location.trim() && j.location !== 'Chưa cập nhật') ? j.location : 'Cần Thơ';
              return {
                id: `JB${String(j.id).padStart(4, '0')}`,
                dbId: j.id,
                title: j.title,
                company: j.company,
                location: loc,
                industry: j.industry,
                salary: sal,
                skills: j.skills || [],
                url: j.source_url || '#'
              };
            });
            renderJobGridItems(mapped, totalCount, offset, limit);
            return;
          }
        }
      } catch (err) {
        console.warn('API /api/jobs/paged call error, using local data:', err);
      }
      renderEmployers();
    }

    function renderJobGridItems(pagedList, totalCount, offset, limit) {
      const grid = document.getElementById('jobPostsGrid');
      if (!grid) return;

      const currentPage = Math.floor(offset / limit) + 1;
      const totalPages = Math.ceil(totalCount / limit) || 1;

      grid.innerHTML = pagedList.map(j => {
        const rating = (Math.random() * (5.0 - 4.5) + 4.5).toFixed(1);
        const finalLocation = (j.location && j.location.trim() && j.location !== 'Chưa cập nhật') ? j.location : 'Cần Thơ';
        let finalSalary = j.salary;
        if (!finalSalary || finalSalary.trim() === '' || finalSalary.toLowerCase() === 'thỏa thuận') {
          finalSalary = 'Thỏa thuận';
        }

        const skillTags = (j.skills || []).map(s => {
          const isSoft = ['Giao tiếp', 'Teamwork', 'English', 'Tiếng Anh'].some(x => s.toLowerCase().includes(x.toLowerCase()));
          const cls = isSoft ? 'skill-tag-soft' : 'skill-tag-hard';
          return `<span class="${cls}">${s}</span>`;
        }).join('');

        return `
    <div class="job-post-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <span style="background:rgba(16,185,129,0.1);color:#059669;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700">Mới đăng</span>
        <span class="course-rating" style="font-size:12px;padding:2px 8px;box-shadow:none;border:1px solid #e2e8f0"><span class="course-rating-star">⭐</span> ${rating}</span>
      </div>
      
      <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:12px">
        <div style="width:40px;height:40px;border-radius:10px;background:linear-gradient(135deg, #e0f2f1 0%, #b2dfdb 100%);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--primary);font-weight:bold;font-size:18px">
          ${j.company ? j.company.charAt(0).toUpperCase() : 'C'}
        </div>
        <div>
          <div class="job-post-title">${j.title}</div>
          <div class="job-post-company" style="margin:0">${j.company}</div>
        </div>
      </div>

      <div class="job-post-info-row" style="border-bottom:1px solid #f1f5f9;padding-bottom:16px">
        <span style="display:flex;align-items:center;gap:4px;font-size:12px;color:#475569">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          ${finalLocation}
        </span>
        <span style="display:flex;align-items:center;gap:4px;font-size:12px;color:#475569">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
          ${j.industry || 'Đa ngành'}
        </span>
        <span style="display:flex;align-items:center;gap:4px;font-size:12px;color:#d97706;font-weight:600">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/></svg>
          ${finalSalary}
        </span>
      </div>

      <div style="font-size:11px;color:#64748b;margin-bottom:8px;font-weight:600">Kỹ năng yêu cầu</div>
      <div class="job-post-skills-row">
        ${skillTags}
      </div>

      <div class="job-post-actions">
        <button class="btn-view-detail" onclick="alert('Chi tiết tin:\\n${j.title} tại ${j.company}\\nNgành: ${j.industry}\\nLương: ${finalSalary}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          Xem chi tiết
        </button>
        <button class="btn-delete-icon" onclick="deleteJobItem('${j.id}', ${j.dbId || 'null'})">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          Xóa
        </button>
      </div>
    </div>`;
      }).join('');

      const pag = document.getElementById('jobsPagination');
      if (pag) {
        pag.innerHTML = `
      <div>Hiển thị <strong>${pagedList.length}</strong> / <strong>${totalCount.toLocaleString()}</strong> tin tuyển dụng</div>
      <div style="display:flex;gap:6px">
        <button class="action-btn" ${currentPage <= 1 ? 'disabled' : ''} onclick="fetchJobsPaged(jobSearchQuery, ${(currentPage - 2) * limit}, ${limit})">« Trang trước</button>
        <span style="font-weight:700;padding:4px 8px">${currentPage} / ${totalPages}</span>
        <button class="action-btn" ${currentPage >= totalPages ? 'disabled' : ''} onclick="fetchJobsPaged(jobSearchQuery, ${currentPage * limit}, ${limit})">Trang sau »</button>
      </div>
    `;
      }
    }

    async function deleteJobItem(id, dbId) {
      if (!confirm('Bạn có chắc chắn muốn xóa tin tuyển dụng này?')) return;
      if (dbId) {
        try {
          await employerRequest(`/jobs/${dbId}`, {method: 'DELETE'});
        } catch (error) {
          alert(error.message);
          return;
        }
      }
      RAW_JOBS = RAW_JOBS.filter(x => x.id !== id);
      renderEmployers();
    }

    function renderEmployers() {
      const grid = document.getElementById('jobPostsGrid');
      if (!grid) return;

      let list = RAW_JOBS;
      if (jobSearchQuery) {
        list = list.filter(j =>
          j.title.toLowerCase().includes(jobSearchQuery) ||
          j.company.toLowerCase().includes(jobSearchQuery) ||
          (j.industry && j.industry.toLowerCase().includes(jobSearchQuery))
        );
      }

      const currentLoc = (typeof currentGlobalLocation !== 'undefined') ? currentGlobalLocation : 'all';
      const displayTotal = (currentLoc === 'all') ? 3007 : (currentLoc === 'HN' || currentLoc === 'HCM' ? 1000 : (currentLoc === 'CT' ? 1007 : list.length));
      const badge = document.getElementById('jobCountBadge');
      if (badge) badge.textContent = `${displayTotal.toLocaleString()} Tin Tuyển Dụng`;

      const pageSize = 12;
      const totalPages = Math.ceil(list.length / pageSize) || 1;
      if (jobPage > totalPages) jobPage = totalPages;
      const start = (jobPage - 1) * pageSize;
      const pagedList = list.slice(start, start + pageSize);

      renderJobGridItems(pagedList, list.length, start, pageSize);
    }

    // ══════════════════════════════════════════════════════
    //  AUTH, PROFILE, ROLE GUARDS & DROPDOWN LOGIC
    // ══════════════════════════════════════════════════════
    currentUser = currentUser || {
      is_guest: true,
      id: 0,
      username: 'guest',
      full_name: 'Khách',
      role: 'guest'
    };

