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
      if (typeof renderExploreSkillFilterPills === 'function') {
        try { renderExploreSkillFilterPills(); } catch (_) {}
      }
      if (typeof renderOverviewPage === 'function') {
        try { renderOverviewPage(); } catch (_) {}
      }
      if (!window.liveDashboardData && typeof applyGlobalLocationQuarterUpdate === 'function') {
        try { applyGlobalLocationQuarterUpdate(); } catch (_) {}
      }
      if (typeof syncCustomSelectMenus === 'function') {
        try { syncCustomSelectMenus(); } catch (_) {}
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

    /* Lucian UX/UI Prompt #460 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#460 */
    function initEmpU460NewJobMenu() {
      const root = document.getElementById('empU460NewJobMenu');
      if (!root || root.dataset.u460Bound === '1') return;
      root.dataset.u460Bound = '1';
      const q = (s) => root.querySelector(s);
      const fab = q('.u460-fab');
      const group = q('.u460-ic');
      const filt = q('.u460-f');
      const goo = q('.u460-goo');
      const fabBlob = q('.u460-bb.is-fab');
      const live = q('.u460-live');
      const blobs = Array.from(root.querySelectorAll('.u460-bb:not(.is-fab)'));
      const acts = Array.from(root.querySelectorAll('.u460-a'));
      if (!fab || !group || !filt || !goo || !fabBlob || blobs.length < 4 || acts.length < 4) return;
      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const uid = 'u460' + Math.random().toString(36).slice(2, 7);
      filt.id = uid + 'g';
      group.id = uid + 'm';
      fab.setAttribute('aria-controls', group.id);
      let gooT = 0;
      let open = false;
      const R = 94;
      function gooOn(v) {
        clearTimeout(gooT);
        if (v) goo.style.filter = 'url(#' + uid + 'g)';
        else gooT = setTimeout(() => { if (root.isConnected && !open) goo.style.filter = ''; }, rm ? 0 : 900);
      }
      [155, 132, 109, 86].forEach((deg, i) => {
        const rad = deg * Math.PI / 180;
        acts[i].dataset.x = (Math.cos(rad) * R).toFixed(1) + 'px';
        acts[i].dataset.y = (Math.sin(rad) * R).toFixed(1) + 'px';
      });
      function squish(k) {
        if (rm || !fabBlob.animate) return;
        fabBlob.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(' + k + ')', offset: 0.3 }, { transform: 'scale(1.06)', offset: 0.65 }, { transform: 'scale(1)' }],
          { duration: 560, easing: 'ease-out' }
        );
      }
      function setOpen(v, focusFab) {
        if (open === v) return;
        open = v;
        gooOn(v);
        root.classList.toggle('is-open', v);
        fab.setAttribute('aria-expanded', v ? 'true' : 'false');
        if (live) live.textContent = v ? 'Đã mở menu tùy chọn đăng tin mới' : 'Đã đóng menu tùy chọn';
        [blobs, acts].forEach((list) => {
          list.forEach((el, i) => {
            el.style.setProperty('--u460-tx', v ? acts[i].dataset.x : '0px');
            el.style.setProperty('--u460-ty', v ? acts[i].dataset.y : '0px');
          });
        });
        acts.forEach((b) => { b.tabIndex = v ? 0 : -1; });
        blobs.forEach((b) => { b.classList.remove('is-hov'); });
        squish(v ? 0.86 : 0.9);
        if (!v && focusFab) fab.focus({ preventScroll: true });
      }
      function runAction(action) {
        if (action === 'modal') {
          if (typeof openJobModal === 'function') openJobModal();
        } else if (action === 'focus-form') {
          const inp = document.getElementById('empJobTitleInput');
          if (inp) {
            inp.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'center' });
            setTimeout(() => inp.focus({ preventScroll: true }), rm ? 0 : 240);
          }
        } else if (action === 'add-skill') {
          if (typeof empPromptAddTag === 'function') empPromptAddTag();
        } else if (action === 'quick-hire') {
          if (typeof navigate === 'function') navigate('/employer/recruitment');
        }
      }
      fab.addEventListener('click', () => setOpen(!open));
      acts.forEach((b, i) => {
        const on = () => { if (open) blobs[i].classList.add('is-hov'); };
        const off = () => { blobs[i].classList.remove('is-hov'); };
        b.addEventListener('pointerenter', on);
        b.addEventListener('pointerleave', off);
        b.addEventListener('focus', on);
        b.addEventListener('blur', off);
        b.addEventListener('click', () => {
          if (!open) return;
          const had = document.activeElement === b;
          const action = b.dataset.u460Action;
          if (!rm && blobs[i].animate) {
            blobs[i].animate(
              [
                { transform: 'translate(' + b.dataset.x + ',' + b.dataset.y + ') scale(1.1)' },
                { transform: 'translate(' + b.dataset.x + ',' + b.dataset.y + ') scale(1.28)' },
                { transform: 'translate(' + b.dataset.x + ',' + b.dataset.y + ') scale(1)' }
              ],
              { duration: 260, easing: 'ease-out' }
            );
          }
          setTimeout(() => {
            if (root.isConnected) setOpen(false, had);
            runAction(action);
          }, rm ? 0 : 200);
        });
      });
      root.addEventListener('keydown', (e) => {
        if (!open) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false, true);
          return;
        }
        const i = acts.indexOf(document.activeElement);
        if (/^Arrow(Left|Up|Right|Down)$/.test(e.key)) {
          e.preventDefault();
          const d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
          acts[i < 0 ? (d > 0 ? 0 : 3) : (i + d + 4) % 4].focus({ preventScroll: true });
        }
      });
      root.addEventListener('focusout', (e) => {
        if (open && e.relatedTarget && !root.contains(e.relatedTarget)) setOpen(false);
      });
      document.addEventListener('pointerdown', (e) => {
        if (open && !root.contains(e.target)) setOpen(false);
      });
    }
    const EMP_TAB_KEYS = ['dashboard', 'jobs', 'candidates', 'recruitment', 'skills', 'profile'];
    let empU048Controller = null;

    function activateEmpTabContent(tab, updateHash) {
      if (tab === 'dashboard') {
        mountSystemDashboardIntoEmployer();
      } else if (tab === 'jobs') {
        initEmpU460NewJobMenu();
        renderEmployerPortalJobsTab();
      } else if (tab === 'candidates' || tab === 'recruitment') {
        renderEmployerCandidatesList(tab);
      } else if (tab === 'skills' || tab === 'market-skills') {
        renderEmployerMarketSkillsTab();
      } else if (tab === 'profile') {
        renderEmployerProfileTab();
      }
      const viewMap = {
        dashboard: 'empTabDashboard',
        jobs: 'empTabJobs',
        candidates: 'empTabCandidates',
        recruitment: 'empTabRecruitment',
        skills: 'empTabSkills',
        profile: 'empTabProfile'
      };
      const activeView = document.getElementById(viewMap[tab] || 'empTabDashboard');
      if (activeView && typeof window.replayU419InContainer === 'function') {
        requestAnimationFrame(() => window.replayU419InContainer(activeView));
      }
      if (updateHash) {
        const routeMap = {
          dashboard: '#/employer/dashboard',
          jobs: '#/employer/jobs',
          candidates: '#/employer/candidates',
          recruitment: '#/employer/recruitment',
          skills: '#/employer/skills',
          profile: '#/employer/profile'
        };
        const targetHash = routeMap[tab];
        if (targetHash && location.hash !== targetHash && typeof history?.replaceState === 'function') {
          history.replaceState(null, '', targetHash);
        }
      }
    }

    function initEmpU048Tabs() {
      const root = document.getElementById('employerPortalLayout');
      if (!root) return null;
      if (empU048Controller && empU048Controller.root === root) return empU048Controller;

      const bar = root.querySelector('.u048-tabs');
      const line = root.querySelector('.u048-line');
      const pages = root.querySelector('.u048-pages');
      if (!bar || !line || !pages) return null;

      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const tabs = Array.prototype.slice.call(bar.querySelectorAll('.u048-tab'));
      const panels = Array.prototype.slice.call(pages.children);
      let act = -1;
      let programmatic = false;
      let targetIdx = null;
      let hasInit = false;

      function select(n, fromScroll) {
        act = n;
        tabs.forEach((t, k) => {
          t.setAttribute('aria-selected', String(k === n));
          t.tabIndex = k === n ? 0 : -1;
          t.classList.toggle('active', k === n);
        });
        panels.forEach((p, k) => {
          p.inert = k !== n;
          p.classList.toggle('is-active', k === n);
        });
        const t = tabs[n];
        if (t) {
          bar.scrollTo({
            left: t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2,
            behavior: rm ? 'auto' : 'smooth'
          });
        }
        if (fromScroll && !programmatic) {
          activateEmpTabContent(EMP_TAB_KEYS[n] || 'dashboard', true);
        }
      }

      function sync() {
        const w = pages.clientWidth || 1;
        const f = Math.max(0, Math.min(tabs.length - 1, pages.scrollLeft / w));
        const i = Math.floor(f);
        const t = f - i;
        const a = tabs[i];
        const b = tabs[Math.min(i + 1, tabs.length - 1)];
        if (a && b) {
          const l = a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t + 10;
          const wd = Math.max(20, (a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t) - 20 + Math.sin(t * Math.PI) * 26);
          line.style.transform = 'translateX(' + (l - Math.sin(t * Math.PI) * 6).toFixed(1) + 'px)';
          line.style.width = wd.toFixed(1) + 'px';
        }
        if (targetIdx !== null) {
          if (Math.abs(f - targetIdx) < 0.02) {
            targetIdx = null;
            programmatic = false;
          }
          return;
        }
        const n = Math.round(f);
        if (n !== act) select(n, true);
      }

      function edges() {
        const max = bar.scrollWidth - bar.clientWidth;
        bar.parentNode.style.setProperty('--fl', bar.scrollLeft > 4 ? '1' : '0');
        bar.parentNode.style.setProperty('--fr', bar.scrollLeft < max - 4 ? '1' : '0');
      }

      function goTo(i, focus, instant) {
        i = Math.max(0, Math.min(tabs.length - 1, i));
        if (focus && tabs[i]) tabs[i].focus({ preventScroll: true });
        programmatic = true;
        targetIdx = i;
        select(i, false);
        pages.scrollTo({
          left: i * pages.clientWidth,
          behavior: (rm || instant) ? 'auto' : 'smooth'
        });
        sync();
        edges();
        clearTimeout(goTo._tm);
        goTo._tm = setTimeout(() => {
          targetIdx = null;
          programmatic = false;
        }, (rm || instant) ? 20 : 1200);
      }

      pages.addEventListener('scroll', sync, { passive: true });
      bar.addEventListener('scroll', edges, { passive: true });
      tabs.forEach((t, i) => {
        t.addEventListener('keydown', (e) => {
          let d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (e.key === 'Home') d = -i;
          else if (e.key === 'End') d = tabs.length - 1 - i;
          if (d) {
            e.preventDefault();
            const next = Math.max(0, Math.min(tabs.length - 1, i + d));
            goTo(next, true, false);
            activateEmpTabContent(EMP_TAB_KEYS[next] || 'dashboard', true);
          }
        });
      });

      let sx = 0, sl = 0, v = 0, lx = 0, dragging = false, moved = false, dragPid = null;
      pages.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        if (e.target.closest('input, textarea, select, button, a, label, [contenteditable], .rc-row, .pp-person, [data-pp-card], .ev-row, .ev-app, .ev-card, .pp-panel, .pp-filters')) return;
        dragging = true;
        moved = false;
        dragPid = e.pointerId;
        sx = lx = e.clientX;
        sl = pages.scrollLeft;
        v = 0;
      });
      pages.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        if (!moved) {
          if (Math.abs(e.clientX - sx) <= 6) return;
          moved = true;
          pages.classList.add('drag');
          try { if (dragPid !== null) pages.setPointerCapture(dragPid); } catch (_) {}
        }
        v = e.clientX - lx;
        lx = e.clientX;
        pages.scrollLeft = sl - (e.clientX - sx);
      });
      function end() {
        if (!dragging) return;
        const didMove = moved;
        const prevAct = act;
        dragging = false;
        moved = false;
        dragPid = null;
        if (!didMove) {
          pages.classList.remove('drag');
          return;
        }
        const w = pages.clientWidth || 1;
        const f = pages.scrollLeft / w;
        const n = Math.abs(v) > 4 ? (v < 0 ? Math.ceil(f) : Math.floor(f)) : Math.round(f);
        goTo(n, false, false);
        if (n !== prevAct) {
          activateEmpTabContent(EMP_TAB_KEYS[n] || 'dashboard', true);
        }
        const done = () => {
          pages.removeEventListener('scrollend', done);
          clearTimeout(tm);
          if (!dragging) pages.classList.remove('drag');
        };
        const tm = setTimeout(done, 700);
        pages.addEventListener('scrollend', done);
      }
      pages.addEventListener('pointerup', end);
      pages.addEventListener('pointercancel', end);

      if (window.ResizeObserver) {
        new ResizeObserver(() => {
          if (act >= 0 && pages.clientWidth > 0) {
            pages.scrollLeft = act * pages.clientWidth;
          }
          sync();
          edges();
        }).observe(pages);
      }

      empU048Controller = {
        root,
        goTo,
        sync,
        edges,
        markInit: () => { hasInit = true; },
        isInit: () => hasInit
      };
      return empU048Controller;
    }

    function switchEmpTab(tab) {
      if (!tab) tab = 'dashboard';
      if (tab === 'interviews' || tab === 'reports') {
        location.replace('#/employer/dashboard');
        return;
      }
      if (tab === 'market-skills') tab = 'skills';
      const idx = Math.max(0, EMP_TAB_KEYS.indexOf(tab));
      const normalized = EMP_TAB_KEYS[idx];

      activateEmpTabContent(normalized, false);
      if (window.scrollY > 80) window.scrollTo({ top: 0, behavior: 'smooth' });
      const ctrl = initEmpU048Tabs();
      if (ctrl) {
        const instant = !ctrl.isInit();
        ctrl.markInit();
        requestAnimationFrame(() => ctrl.goTo(idx, false, instant));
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
      const navBadge = document.getElementById('empNavJobsBadge');
      if (navBadge) navBadge.textContent = empPortalJobsData.length;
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
            <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap">
              <button onclick="empViewJobCandidates(${j.id})" style="padding:8px 18px; border-radius:10px; border:0; color:#ffffff; background:linear-gradient(135deg, #00B4D8 0%, #0056D2 100%); font-size:13px; font-weight:700; cursor:pointer; box-shadow:0 3px 10px rgba(0,86,210,0.26); transition:transform 0.15s ease, filter 0.15s ease" onmouseover="this.style.filter='brightness(1.06)';this.style.transform='translateY(-1px)'" onmouseout="this.style.filter='';this.style.transform=''" title="Xem danh sách ứng viên đã nộp vào tin này">Ứng viên (${realAppCount})</button>
              <button onclick="empEditJob(${j.id})" style="padding:8px 18px; border-radius:10px; border:0; color:#ffffff; background:linear-gradient(135deg, #3A7BD5 0%, #244F9B 100%); font-size:13px; font-weight:700; cursor:pointer; box-shadow:0 3px 10px rgba(36,79,155,0.22); transition:transform 0.15s ease, filter 0.15s ease" onmouseover="this.style.filter='brightness(1.08)';this.style.transform='translateY(-1px)'" onmouseout="this.style.filter='';this.style.transform=''" title="Chỉnh sửa tin tuyển dụng">Sửa</button>
              <button onclick="empToggleJobStatus(${j.id})" style="padding:8px 18px; border-radius:10px; border:0; color:#ffffff; background:linear-gradient(135deg, #BDBDBD 0%, #7A7A7A 100%); font-size:13px; font-weight:700; cursor:pointer; box-shadow:0 3px 10px rgba(0,0,0,0.14); transition:transform 0.15s ease, filter 0.15s ease" onmouseover="this.style.filter='brightness(1.06)';this.style.transform='translateY(-1px)'" onmouseout="this.style.filter='';this.style.transform=''" title="${isPaused ? 'Mở lại tin tuyển dụng' : 'Tạm dừng tuyển dụng'}">${isPaused ? 'Mở lại' : 'Tạm dừng'}</button>
              <button onclick="empDeleteJobCard(this, ${j.id})" style="padding:8px 18px; border-radius:10px; border:0; color:#ffffff; background:linear-gradient(135deg, #B417FF 0%, #FF1493 100%); font-size:13px; font-weight:700; cursor:pointer; box-shadow:0 3px 10px rgba(217,20,170,0.24); transition:transform 0.15s ease, filter 0.15s ease" onmouseover="this.style.filter='brightness(1.08)';this.style.transform='translateY(-1px)'" onmouseout="this.style.filter='';this.style.transform=''" title="Xóa tin tuyển dụng">Xóa</button>
            </div>
          </div>
        </div>`;
      }).join('');
    }

    async function renderEmployerPortalJobsTab() {
      await loadEmployerPortalJobs();
    }

    function empPromptAddTag() {
      if (typeof openJobModalSkillPicker === 'function') {
        openJobModalSkillPicker('inline');
      }
    }

    function empRemoveTag(el) {
      if (el && el.parentElement) {
        el.parentElement.remove();
      }
    }

    let _empU428Timers = [];
    let _empU428Busy = false;

    function empResetU428Form() {
      _empU428Timers.forEach(clearTimeout);
      _empU428Timers = [];
      _empU428Busy = false;
      const root = document.getElementById('empU428Wrapper');
      const cd = document.getElementById('empU428Card');
      const fm = document.getElementById('empJobPostForm');
      const btn = document.getElementById('empPostSubmitBtn');
      const lbl = document.getElementById('empPostSubmitLabel');
      const err = document.getElementById('empU428Error');
      const again = document.getElementById('empU428AgainBtn');
      if (root) root.classList.remove('is-sent');
      if (cd) {
        cd.classList.remove('is-fold', 'is-fly', 'is-bad');
        cd.style.width = '';
        cd.style.height = '';
      }
      if (fm) {
        fm.inert = false;
        fm.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
      }
      if (btn) {
        if (typeof resetU438Button === 'function' && btn.classList.contains('u438-b')) {
          resetU438Button(btn, 'Đăng tin');
        } else {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
        btn.removeAttribute('aria-label');
      }
      if (lbl) lbl.textContent = 'Đăng tin';
      if (err) err.textContent = '';
      if (again) again.tabIndex = -1;
      const titleEl = document.getElementById('empJobTitleInput');
      if (titleEl) titleEl.focus({ preventScroll: true });
    }

    async function empHandleSubmitJob(event) {
      if (event) event.preventDefault();
      if (_empU428Busy) return;

      const root = document.getElementById('empU428Wrapper');
      const cd = document.getElementById('empU428Card');
      const fm = document.getElementById('empJobPostForm');
      const errEl = document.getElementById('empU428Error');
      const btn = document.getElementById('empPostSubmitBtn') || event?.submitter;
      const lbl = document.getElementById('empPostSubmitLabel');
      const again = document.getElementById('empU428AgainBtn');

      const titleEl = document.getElementById('empJobTitleInput');
      const companyEl = document.getElementById('empJobCompanyInput');
      const descEl = document.getElementById('empJobDescInput');

      [titleEl, companyEl, descEl].forEach(el => {
        if (el && !el.dataset.u428Bound) {
          el.dataset.u428Bound = '1';
          el.addEventListener('input', () => {
            if (el.getAttribute('aria-invalid')) {
              el.removeAttribute('aria-invalid');
              if (fm && !fm.querySelector('[aria-invalid]') && errEl) errEl.textContent = '';
            }
          });
        }
      });

      const formValue = id => document.getElementById(id)?.value.trim() || '';
      const title = formValue('empJobTitleInput');
      const company = formValue('empJobCompanyInput');
      const location = formValue('empJobLocationInput') || 'Cần Thơ';
      const industry = formValue('empJobIndustryInput') || 'Công nghệ thông tin';
      const salaryMinRaw = formValue('empJobSalaryMinInput');
      const salaryMaxRaw = formValue('empJobSalaryMaxInput');
      const description = formValue('empJobDescInput');
      const skills = [...document.querySelectorAll('#empSkillTagsContainer .emp-form-skill-tag')]
        .map(tag => tag.textContent.replace('✕', '').trim()).filter(Boolean);

      const bad = [];
      if (!title && titleEl) bad.push(titleEl);
      if (!company && companyEl) bad.push(companyEl);
      if (description.length < 2 && descEl) bad.push(descEl);

      [titleEl, companyEl, descEl].forEach(el => {
        if (!el) return;
        if (bad.indexOf(el) >= 0) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
      });

      if (bad.length) {
        if (errEl) errEl.textContent = 'Vui lòng điền đầy đủ Tiêu đề, Tên công ty và Mô tả công việc';
        if (cd) {
          cd.classList.remove('is-bad');
          void cd.offsetWidth;
          cd.classList.add('is-bad');
        }
        bad[0].focus({ preventScroll: true });
        return;
      }

      if (errEl) errEl.textContent = '';
      _empU428Busy = true;
      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const later = (fn, ms) => {
        _empU428Timers.push(setTimeout(() => { if (!root || root.isConnected) fn(); }, rm ? 0 : ms));
      };

      const saveWork = () => saveEmployerJob({
        title,
        company: company || currentUser?.company_name || 'Mekong Tech',
        location,
        industry,
        salary_min: employerSalary(salaryMinRaw),
        salary_max: employerSalary(salaryMaxRaw),
        description,
        skills
      });

      let ok = false;
      try {
        if (typeof runU438ButtonAction === 'function' && btn && btn.classList.contains('u438-b')) {
          await runU438ButtonAction(btn, saveWork, {
            originalLabel: 'Đăng tin',
            doneLabel: 'Đã đăng',
            busyAnnouncement: 'Đang đăng tin…',
            doneAnnouncement: 'Đã đăng tin thành công.'
          });
        } else {
          if (btn) {
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
            btn.setAttribute('aria-label', 'Đang đăng…');
          }
          if (lbl) lbl.textContent = 'Đang đăng…';
          await Promise.all([saveWork(), new Promise(resolve => setTimeout(resolve, rm ? 30 : 450))]);
        }
        ok = true;
      } catch (error) {
        if (errEl) errEl.textContent = error.message || 'Không thể đăng tin, vui lòng thử lại';
      }

      if (ok && cd && root) {
        later(() => {
          cd.style.width = cd.offsetWidth + 'px';
          cd.style.height = cd.offsetHeight + 'px';
          void cd.offsetWidth;
          cd.classList.add('is-fold');
          if (fm) fm.inert = true;
        }, 0);
        later(() => { cd.classList.add('is-fly'); }, 1450);
        later(() => {
          root.classList.add('is-sent');
          if (again) {
            again.tabIndex = 0;
            again.focus({ preventScroll: true });
          }
        }, 2100);
      } else {
        _empU428Busy = false;
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
          btn.removeAttribute('aria-label');
        }
        if (lbl) lbl.textContent = 'Đăng tin';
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
      document.querySelectorAll('#empSkillsIndustryPills .u039-tab').forEach(btn => {
        const isActive = btn.id === `empIndBtn-${indId}`;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
      });
      if (typeof positionU039DashPill === 'function') {
        requestAnimationFrame(() => positionU039DashPill('empSkillsIndustryPills', 'u039EmpIndPill'));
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
        empBadge.textContent = `${locName}${perLabel}`;
      }
      if (typeof positionU039DashPill === 'function') {
        requestAnimationFrame(() => positionU039DashPill('empSkillsIndustryPills', 'u039EmpIndPill'));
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
                    if (context.datasetIndex === 2 && context.raw !== null && Number(context.raw) < 0) {
                      return `  Thừa (Surplus): ${Math.abs(Number(context.raw))}%`;
                    }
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

          const gapNum = (s.gap !== null && s.gap !== undefined && !isNaN(Number(s.gap))) ? Number(s.gap) : null;
          const absGap = gapNum !== null ? Math.abs(gapNum) : 0;
          const isSurplus = gapNum !== null && gapNum < 0;
          const isBalanced = gapNum === 0;

          let badgeBg = '#ffe4e6';
          let badgeColor = '#e11d48';
          let barTrackBg = '#ffe4e6';
          let barFillBg = '#e11d48';
          let gapLabel = '—';

          if (gapNum === null) {
            badgeBg = '#f1f5f9';
            badgeColor = '#64748b';
            barTrackBg = '#e2e8f0';
            barFillBg = '#94a3b8';
            gapLabel = 'Chưa có';
          } else if (isSurplus) {
            badgeBg = '#dcfce7';
            badgeColor = '#047857';
            barTrackBg = '#dcfce7';
            barFillBg = '#059669';
            gapLabel = `Thừa ${absGap}%`;
          } else if (isBalanced) {
            badgeBg = '#f1f5f9';
            badgeColor = '#475569';
            barTrackBg = '#e2e8f0';
            barFillBg = '#64748b';
            gapLabel = 'Cân bằng 0%';
          } else {
            gapLabel = `Thiếu ${gapNum}%`;
            if (gapNum < 25) {
              badgeBg = '#dcfce7';
              badgeColor = '#0f766e';
            } else if (gapNum < 40) {
              badgeBg = '#fef3c7';
              badgeColor = '#b45309';
            }
          }

          const demandVal = (s.demand !== null && s.demand !== undefined && !isNaN(Number(s.demand))) ? Number(s.demand) : null;
          const supplyVal = (s.supply !== null && s.supply !== undefined && !isNaN(Number(s.supply))) ? Number(s.supply) : null;
          const demandDenom = s.demand_denom || data.jobs || 0;
          const supplyDenom = s.supply_denom || (liveInd && liveInd.surveys) || 0;
          const countDemandHtml = (s.demand_count !== undefined && s.demand_count !== null && demandDenom > 0)
            ? `<div style="font-size:10.5px;color:#64748b;margin-top:3px;font-weight:600">${s.demand_count} / ${demandDenom} JD</div>`
            : '';
          const countSupplyHtml = (s.supply_count !== undefined && s.supply_count !== null && supplyDenom > 0)
            ? `<div style="font-size:10.5px;color:#64748b;margin-top:3px;font-weight:600">${s.supply_count} / ${supplyDenom} CV</div>`
            : (supplyDenom === 0 ? '<div style="font-size:10.5px;color:#94a3b8;margin-top:3px;font-weight:600">0 CV</div>' : '');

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
                  <span style="font-weight:800; color:#0d5f57; font-size:12.5px">${demandVal !== null ? demandVal + '%' : '—'}</span>
                </div>
                <div style="width:100%; height:7px; background:#e2e8f0; border-radius:4px; overflow:hidden">
                  <div style="width:${demandVal !== null ? Math.min(demandVal, 100) : 0}%; height:100%; background:#0d5f57; border-radius:4px"></div>
                </div>
                ${countDemandHtml}
              </td>
              <td style="padding:12px 10px">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px">
                  <span style="font-weight:800; color:#d97706; font-size:12.5px">${supplyVal !== null ? supplyVal + '%' : '—'}</span>
                </div>
                <div style="width:100%; height:7px; background:#e2e8f0; border-radius:4px; overflow:hidden">
                  <div style="width:${supplyVal !== null ? Math.min(supplyVal, 100) : 0}%; height:100%; background:#f59e0b; border-radius:4px"></div>
                </div>
                ${countSupplyHtml}
              </td>
              <td style="padding:12px 10px">
                <div style="margin-bottom:3px">
                  <span style="background:${badgeBg}; color:${badgeColor}; font-size:11px; font-weight:800; padding:2px 8px; border-radius:9999px; display:inline-block">
                    ${gapLabel}
                  </span>
                </div>
                <div style="width:100%; height:6px; background:${barTrackBg}; border-radius:4px; overflow:hidden">
                  <div style="width:${Math.min(absGap * 1.3, 100)}%; height:100%; background:${barFillBg}; border-radius:4px"></div>
                </div>
              </td>
              <td style="padding:12px 6px; text-align:center">${trendHtml}</td>
              <td style="padding:12px 8px; text-align:right">
                <button type="button" class="u211-bt" onclick="empApplyAiSuggestionToJob('${skillName.replace(/'/g, "\\'")}')" aria-label="Tạo tin cho kỹ năng ${escapeHtml(skillName)}">
                  <span class="u211-wv" aria-hidden="true"></span>
                  <span class="u211-in">
                    <span class="u211-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                    <svg class="u211-ck" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    <span class="u211-lb">Tạo tin</span>
                    <svg class="u211-ar" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7h8M7.5 3.5 11 7l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </span>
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
          logoBox.innerHTML = `<img src="${logoUrl}" alt="${comp}" style="width:100%; height:100%; border-radius:12px; object-fit:cover" onerror="if(this.parentElement) this.parentElement.textContent='${(comp.trim() || 'M').charAt(0).toUpperCase()}'">`;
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
        let u = (typeof currentUser !== 'undefined' && currentUser && !currentUser.is_guest) ? currentUser : null;
        if (!u) {
          const raw = localStorage.getItem('current_user');
          u = raw ? JSON.parse(raw) : null;
        }
        if (u) {
          const repVal = u.full_name || u.display_name || '';
          const inpRep = document.getElementById('empProfileInputRepresentative');
          if (inpRep) inpRep.value = repVal;
          const inpComp = document.getElementById('empProfileInputCompanyName');
          if (inpComp) inpComp.value = u.company_name || '';
          const inpLogo = document.getElementById('empProfileInputLogoUrl');
          if (inpLogo) inpLogo.value = u.company_logo_url || '';
          const inpCulture = document.getElementById('empProfileInputCulture');
          if (inpCulture) inpCulture.value = u.company_description || '';
          const inpPhone = document.getElementById('empProfileInputPhone');
          if (inpPhone) inpPhone.value = u.company_phone || '';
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
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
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

    let _empU438State = { full: 0, t1: 0, t2: 0, t3: 0, bound: false };

    function initEmpProfileU438Button(resetLabel) {
      const root = document.getElementById('empProfileSaveU438');
      if (!root) return null;
      const b = root.querySelector('.u438-b');
      const lbl = root.querySelector('.u438-l');
      const live = root.querySelector('.u438-live');
      if (!b || !lbl) return null;

      if (resetLabel) {
        clearTimeout(_empU438State.t1);
        clearTimeout(_empU438State.t2);
        clearTimeout(_empU438State.t3);
        lbl.textContent = 'Lưu Thay Đổi';
        b.dataset.s = 'idle';
        b.classList.remove('is-down', 'is-grow');
        b.removeAttribute('aria-busy');
        b.removeAttribute('aria-disabled');
        if (live) live.textContent = '';
      }

      function measure() {
        if (b.dataset.s !== 'idle') return;
        b.style.setProperty('--w', 'auto');
        const scale = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1;
        const w = lbl.getBoundingClientRect().width / scale;
        if (!w) { _empU438State.full = 0; return; }
        _empU438State.full = Math.ceil(w);
        b.style.setProperty('--w', _empU438State.full + 'px');
      }

      if (!_empU438State.bound) {
        _empU438State.bound = true;
        b.addEventListener('pointerdown', (e) => {
          if (e.button === 0 && b.dataset.s === 'idle') b.classList.add('is-down');
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => {
          b.addEventListener(ev, () => b.classList.remove('is-down'));
        });
        const form = b.closest('form');
        if (form) {
          form.querySelectorAll('input, textarea').forEach((inp) => {
            inp.addEventListener('input', () => {
              if (b.dataset.s === 'idle' && lbl.textContent !== 'Lưu Thay Đổi') {
                lbl.textContent = 'Lưu Thay Đổi';
                measure();
              }
            });
          });
        }
      }

      requestAnimationFrame(measure);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => { if (root.isConnected) measure(); });
      }
      return { root, b, lbl, live, measure };
    }

    let _empProfileU428Timers = [];
    let _empProfileU428Busy = false;

    function empResetProfileU428Form() {
      _empProfileU428Timers.forEach(clearTimeout);
      _empProfileU428Timers = [];
      _empProfileU428Busy = false;
      const root = document.getElementById('empProfileU428Wrapper');
      const cd = document.getElementById('empProfileU428Card');
      const fm = document.getElementById('empProfileForm');
      const btn = document.getElementById('empProfileSaveBtn');
      const err = document.getElementById('empProfileU428Error');
      const again = document.getElementById('empProfileU428AgainBtn');
      if (root) root.classList.remove('is-sent');
      if (cd) {
        cd.classList.remove('is-fold', 'is-fly', 'is-bad');
        cd.style.width = '';
        cd.style.height = '';
      }
      if (fm) {
        fm.inert = false;
        fm.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
      }
      if (btn) {
        if (typeof resetU438Button === 'function' && btn.classList.contains('u438-b')) {
          resetU438Button(btn, 'Lưu Thay Đổi');
        } else {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
        btn.removeAttribute('aria-label');
      }
      if (err) err.textContent = '';
      if (again) again.tabIndex = -1;
      document.getElementById('empProfileInputRepresentative')?.focus({ preventScroll: true });
    }

    async function empHandleSaveProfile(event) {
      if (event) event.preventDefault();
      if (_empProfileU428Busy) return;

      const root = document.getElementById('empProfileU428Wrapper');
      const cd = document.getElementById('empProfileU428Card');
      const fm = document.getElementById('empProfileForm');
      const errEl = document.getElementById('empProfileU428Error');
      const btn = document.getElementById('empProfileSaveBtn');
      const again = document.getElementById('empProfileU428AgainBtn');
      const repEl = document.getElementById('empProfileInputRepresentative');
      const compEl = document.getElementById('empProfileInputCompanyName');

      [repEl, compEl].forEach(el => {
        if (el && !el.dataset.u428Bound) {
          el.dataset.u428Bound = '1';
          el.addEventListener('input', () => {
            if (el.getAttribute('aria-invalid')) {
              el.removeAttribute('aria-invalid');
              if (fm && !fm.querySelector('[aria-invalid]') && errEl) errEl.textContent = '';
            }
          });
        }
      });

      const formValue = id => document.getElementById(id)?.value.trim() || '';
      const payload = {
        full_name: formValue('empProfileInputRepresentative'),
        company_name: formValue('empProfileInputCompanyName'),
        company_logo_url: formValue('empProfileInputLogoUrl'),
        company_description: formValue('empProfileInputCulture'),
        company_phone: formValue('empProfileInputPhone')
      };

      const bad = [];
      if (!payload.full_name && repEl) bad.push(repEl);
      if (!payload.company_name && compEl) bad.push(compEl);
      [repEl, compEl].forEach(el => {
        if (!el) return;
        if (bad.indexOf(el) >= 0) el.setAttribute('aria-invalid', 'true');
        else el.removeAttribute('aria-invalid');
      });

      if (bad.length) {
        if (errEl) errEl.textContent = 'Vui lòng nhập Tên người đại diện và Tên doanh nghiệp';
        if (cd) {
          cd.classList.remove('is-bad');
          void cd.offsetWidth;
          cd.classList.add('is-bad');
        }
        bad[0].focus({ preventScroll: true });
        return;
      }

      if (errEl) errEl.textContent = '';
      _empProfileU428Busy = true;
      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const later = (fn, ms) => {
        _empProfileU428Timers.push(setTimeout(() => { if (!root || root.isConnected) fn(); }, rm ? 0 : ms));
      };

      const saveWork = async () => {
        const saved = await employerRequest('/auth/employer/profile', {
          method: 'PUT', body: JSON.stringify(payload)
        });
        if (viewer !== currentUser) return null;
        Object.assign(currentUser, saved, { display_name: saved.full_name, company_profile_saved: true });
        localStorage.setItem('current_user', JSON.stringify(currentUser));
        updateEmployerPortalInfo();
        empSyncProfilePreview();
        return saved;
      };

      const viewer = currentUser;
      try {
        if (typeof runU438ButtonAction === 'function' && btn && btn.classList.contains('u438-b')) {
          await runU438ButtonAction(btn, saveWork, {
            originalLabel: 'Lưu Thay Đổi',
            doneLabel: 'Đã lưu',
            busyAnnouncement: 'Đang lưu hồ sơ…',
            doneAnnouncement: 'Đã lưu hồ sơ công ty.'
          });
        } else {
          if (btn) {
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
            btn.setAttribute('aria-label', 'Đang lưu…');
          }
          await Promise.all([saveWork(), new Promise(resolve => setTimeout(resolve, rm ? 30 : 450))]);
        }

        if (cd && root) {
          later(() => {
            cd.style.width = cd.offsetWidth + 'px';
            cd.style.height = cd.offsetHeight + 'px';
            void cd.offsetWidth;
            cd.classList.add('is-fold');
            if (fm) fm.inert = true;
          }, 0);
          later(() => { cd.classList.add('is-fly'); }, 1450);
          later(() => {
            root.classList.add('is-sent');
            if (again) {
              again.tabIndex = 0;
              again.focus({ preventScroll: true });
            }
          }, 2100);
        } else {
          _empProfileU428Busy = false;
          if (btn) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            btn.removeAttribute('aria-label');
          }
        }
      } catch (error) {
        _empProfileU428Busy = false;
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
          btn.removeAttribute('aria-label');
        }
        if (errEl) errEl.textContent = error.message || 'Không thể lưu hồ sơ, vui lòng thử lại';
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

