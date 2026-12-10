    const JOBS_CATEGORY_ORDER = ['all', 'IT', 'tourism', 'logistics', 'economics'];
    const JOBS_CATEGORY_LABELS = {
      all: 'Tất cả',
      IT: 'IT & Công nghệ',
      tourism: 'Du lịch & Khách sạn',
      logistics: 'Logistics & XNK',
      economics: 'Kinh tế & Tài chính'
    };
    const U012_PARTICLES = [
      { angle: '0deg', color: '#FFC14D' },
      { angle: '45deg', color: '#FF6B6B' },
      { angle: '90deg', color: '#8B6CFF' },
      { angle: '135deg', color: '#22C3A6' },
      { angle: '180deg', color: '#FFC14D' },
      { angle: '225deg', color: '#FF6B6B' },
      { angle: '270deg', color: '#3D8BFF' },
      { angle: '315deg', color: '#FF9F5A' }
    ];
    let jobsLucianWired = false;
    let jobsPrevCatIndex = 0;
    let jobsSlideDirection = 0;
    let jobsShouldSlideCards = false;
    let u429ActiveIdx = -1;
    let u429IsOpen = false;
    let u429CurrentList = [];
    let candJobsPageLimit = 24;
    let candJobsLastFilterSig = '';

    function loadMoreCandidateJobs() {
      candJobsPageLimit += 24;
      renderCandidateJobs();
    }

    function escAttrSafe(val) {
      return String(val || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function positionJobsPill(activeBtn) {
      const container = document.getElementById('candCategoryPillsContainer');
      const pill = document.getElementById('u039JobsPill');
      if (!container || !pill || !activeBtn) return;
      pill.style.setProperty('--x', activeBtn.offsetLeft + 'px');
      pill.style.setProperty('--w', activeBtn.offsetWidth + 'px');
    }

    function buildJobsAutocompleteDataset() {
      const jobs = getAllCandidateJobs();
      const map = new Map();
      const addItem = (type, label, badge) => {
        if (!label) return;
        const k = `${type}|${label.toLowerCase()}`;
        if (!map.has(k)) map.set(k, [type, label, badge]);
      };
      jobs.forEach(j => {
        addItem('company', j.company, 'Công ty');
        addItem('job', j.title, 'Việc làm');
        (j.skills || []).forEach(sk => addItem('skill', sk, 'Kỹ năng'));
      });
      return Array.from(map.values());
    }

    function getU429IconSvg(type) {
      if (type === 'company') {
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1M14 9h1M9 13h1M14 13h1M9 17h1M14 17h1"></path></svg>';
      }
      if (type === 'job') {
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="7" width="17" height="12.5" rx="2.5"></rect><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"></path></svg>';
      }
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>';
    }

    function highlightU429Match(text, query) {
      const safeText = escAttrSafe(text);
      if (!query) return safeText;
      const idx = text.toLowerCase().indexOf(query.toLowerCase());
      if (idx < 0) return safeText;
      return escAttrSafe(text.slice(0, idx)) + '<mark>' + escAttrSafe(text.slice(idx, idx + query.length)) + '</mark>' + escAttrSafe(text.slice(idx + query.length));
    }

    function updateU429Pill(idx) {
      u429ActiveIdx = idx;
      const pill = document.getElementById('u429JobsPill');
      if (pill) {
        pill.style.setProperty('--py', Math.max(0, idx) * 40 + 'px');
        pill.style.setProperty('--po', idx >= 0 ? '1' : '0');
      }
      document.querySelectorAll('#u429JobsListbox .u429-o').forEach((row, i) => {
        row.setAttribute('aria-selected', String(i === idx));
      });
      const input = document.getElementById('candSearchKeyword');
      if (input) {
        if (idx >= 0) input.setAttribute('aria-activedescendant', 'u429_opt_' + idx);
        else input.removeAttribute('aria-activedescendant');
      }
    }

    function setU429Open(open) {
      const root = document.getElementById('u429JobsRoot');
      const input = document.getElementById('candSearchKeyword');
      const query = (input?.value || '').trim();
      u429IsOpen = Boolean(open && query);
      if (root) root.classList.toggle('is-open', u429IsOpen);
      if (input) input.setAttribute('aria-expanded', String(u429IsOpen));
    }

    function renderU429Suggestions() {
      const input = document.getElementById('candSearchKeyword');
      const lb = document.getElementById('u429JobsListbox');
      if (!input || !lb) return;
      const q = input.value.trim().toLowerCase();
      if (!q) {
        u429CurrentList = [];
        lb.innerHTML = '';
        setU429Open(false);
        return;
      }
      const dataset = buildJobsAutocompleteDataset();
      u429CurrentList = dataset
        .filter(d => d[1].toLowerCase().includes(q) || d[2].toLowerCase().includes(q))
        .sort((a, b) => (a[1].toLowerCase().startsWith(q) ? 0 : 1) - (b[1].toLowerCase().startsWith(q) ? 0 : 1))
        .slice(0, 5);

      if (u429CurrentList.length === 0) {
        lb.innerHTML = '<div class="u429-no">Không tìm thấy từ khóa phù hợp</div>';
        updateU429Pill(-1);
        return;
      }
      lb.innerHTML = u429CurrentList.map((item, i) => `
        <div id="u429_opt_${i}" class="u429-o" role="option" aria-selected="${i === u429ActiveIdx}" style="--i:${i}"
          onmouseenter="updateU429Pill(${i})" onmousedown="event.preventDefault();chooseU429Suggestion(${i})">
          <span class="u429-ic" aria-hidden="true">${getU429IconSvg(item[0])}</span>
          <span class="u429-t">${highlightU429Match(item[1], q)}</span>
          <span class="u429-m">${escAttrSafe(item[2])}</span>
          <span class="u429-en" aria-hidden="true">↵</span>
        </div>
      `).join('');
    }

    function chooseU429Suggestion(idx) {
      const item = u429CurrentList[idx];
      const input = document.getElementById('candSearchKeyword');
      if (!item || !input) return;
      input.value = item[1];
      setU429Open(false);
      filterCandidateJobs();
    }

    function initJobsLucianControls() {
      const kbd = document.getElementById('u429JobsKbd');
      if (kbd) {
        const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
        kbd.textContent = isMac ? '⌘K' : 'Ctrl K';
      }
      const activeTab = document.querySelector('#candCategoryPillsContainer .cand-cat-pill[data-cat="' + currentCandidateCategory + '"]')
        || document.querySelector('#candCategoryPillsContainer .cand-cat-pill');
      if (activeTab) requestAnimationFrame(() => positionJobsPill(activeTab));

      if (jobsLucianWired) return;
      jobsLucianWired = true;

      const input = document.getElementById('candSearchKeyword');
      const root = document.getElementById('u429JobsRoot');
      if (input) {
        input.addEventListener('input', () => {
          u429ActiveIdx = 0;
          renderU429Suggestions();
          setU429Open(true);
          updateU429Pill(u429CurrentList.length ? 0 : -1);
          filterCandidateJobs();
        });
        input.addEventListener('click', () => {
          if (input.value.trim()) {
            renderU429Suggestions();
            setU429Open(true);
          }
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown' && u429CurrentList.length > 0) {
            e.preventDefault();
            if (!u429IsOpen) { setU429Open(true); updateU429Pill(0); return; }
            updateU429Pill((u429ActiveIdx + 1) % u429CurrentList.length);
          } else if (e.key === 'ArrowUp' && u429CurrentList.length > 0) {
            e.preventDefault();
            if (!u429IsOpen) { setU429Open(true); updateU429Pill(0); return; }
            updateU429Pill((u429ActiveIdx - 1 + u429CurrentList.length) % u429CurrentList.length);
          } else if (e.key === 'Enter') {
            if (u429IsOpen && u429ActiveIdx >= 0 && u429CurrentList[u429ActiveIdx]) {
              e.preventDefault();
              chooseU429Suggestion(u429ActiveIdx);
            } else {
              setU429Open(false);
              filterCandidateJobs();
            }
          } else if (e.key === 'Escape' && u429IsOpen) {
            e.preventDefault();
            e.stopPropagation();
            setU429Open(false);
          }
        });
      }

      document.addEventListener('pointerdown', (e) => {
        if (root && !root.contains(e.target)) setU429Open(false);
      });

      window.addEventListener('keydown', (e) => {
        const jobsPage = document.getElementById('page-candidate-jobs');
        if (!jobsPage || !jobsPage.classList.contains('active')) return;
        if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
          e.preventDefault();
          const kw = document.getElementById('candSearchKeyword');
          if (kw) { kw.focus({ preventScroll: true }); kw.select(); }
        }
      });

      window.addEventListener('resize', () => {
        const curBtn = document.querySelector('#candCategoryPillsContainer .cand-cat-pill[aria-selected="true"]');
        if (curBtn) positionJobsPill(curBtn);
      });

      const magWrap = document.getElementById('u002JobsSearchBtn');
      const magInner = magWrap?.querySelector('.u002-mag');
      const magBtn = magWrap?.querySelector('.u002-btn');
      const magTxt = magWrap?.querySelector('.u002-txt');
      if (magWrap && magInner && magBtn) {
        const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        magWrap.addEventListener('pointermove', (e) => {
          if (reducedMotion()) return;
          const r = magWrap.getBoundingClientRect();
          const x = e.clientX - r.left - r.width / 2;
          const y = e.clientY - r.top - r.height / 2;
          magInner.style.translate = (x * 0.14).toFixed(1) + 'px ' + (y * 0.22).toFixed(1) + 'px';
          if (magTxt) magTxt.style.translate = (x * 0.04).toFixed(1) + 'px ' + (y * 0.07).toFixed(1) + 'px';
        });
        magWrap.addEventListener('pointerleave', () => {
          magInner.style.translate = '0px 0px';
          if (magTxt) magTxt.style.translate = '0px 0px';
        });
        let goTimer = null;
        magBtn.addEventListener('click', () => {
          filterCandidateJobs();
          if (!reducedMotion()) {
            magWrap.setAttribute('data-state', 'go');
            if (goTimer) clearTimeout(goTimer);
            goTimer = setTimeout(() => magWrap.setAttribute('data-state', 'idle'), 1150);
          }
        });
      }
    }

    function initCandidateJobs() {
      initJobsLucianControls();
      window.CandidateApplications?.load();
      candidateSavedJobIds = getSavedJobIds();
      updateAppliedCountBadge();
      updateSavedJobsBadges();
      updateNotificationBadges();
      renderCandidateJobs();
    }

    function filterCandidateJobs() {
      renderCandidateJobs();
    }

    function onCandidateIndustryDropdownChange() {
      const indEl = document.getElementById('candSearchIndustry');
      const val = indEl ? indEl.value : 'all';
      selectCandidateCategoryPill(val, true);
    }

    function selectCandidateCategoryPill(cat, fromDropdown = false) {
      const prevIdx = jobsPrevCatIndex;
      const nextIdx = Math.max(0, JOBS_CATEGORY_ORDER.indexOf(cat));
      jobsSlideDirection = nextIdx >= prevIdx ? 1 : -1;
      jobsPrevCatIndex = nextIdx;
      jobsShouldSlideCards = cat !== currentCandidateCategory;
      currentCandidateCategory = cat;

      if (!fromDropdown) {
        const indEl = document.getElementById('candSearchIndustry');
        if (indEl) {
          indEl.value = cat;
          if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
        }
      }

      document.querySelectorAll('#candCategoryPillsContainer .cand-cat-pill').forEach(btn => {
        const isSel = btn.getAttribute('data-cat') === cat;
        btn.setAttribute('aria-selected', String(isSel));
        if (isSel) positionJobsPill(btn);
      });
      renderCandidateJobs();
    }

    function renderBookmarkRibbonHtml(job, opts = {}) {
      const size = opts.size === 'sm' ? 'sm' : 'md';
      const showMeta = Boolean(opts.showMeta);
      const isSaved = candidateSavedJobIds.includes(job.id);
      const baseSaves = Number(job.saves || (size === 'sm' ? 32 : 48));
      const displayCount = isSaved ? baseSaves + 1 : baseSaves;
      const gradId = `u012_g_${size}_${job.id}`;
      const aria = escAttrSafe((isSaved ? 'Bỏ lưu việc làm ' : 'Lưu việc làm ') + job.title);

      return `
        <div class="ux u012 ${size === 'sm' ? 'is-sm' : ''} ${isSaved ? 'is-on' : ''}" data-u012-job="${job.id}" data-u012-base="${baseSaves}">
          <button type="button" class="u012-btn" aria-pressed="${isSaved}" aria-label="${aria}"
            title="${isSaved ? 'Bỏ lưu việc làm' : 'Lưu việc làm'}"
            onclick="handleBookmarkRibbonClick(event, ${job.id})">
            <span class="u012-ring" aria-hidden="true"></span>
            <span class="u012-icon" aria-hidden="true">
              <svg viewBox="0 0 44 56">
                <defs>
                  <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#FFC14D" />
                    <stop offset="100%" stop-color="#FF6B6B" />
                  </linearGradient>
                </defs>
                <path class="u012-in" fill="url(#${gradId})" d="M6 4h32a2 2 0 0 1 2 2v46l-18-12L4 52V6a2 2 0 0 1 2-2z"></path>
                <path class="u012-out" d="M6 4h32a2 2 0 0 1 2 2v46l-18-12L4 52V6a2 2 0 0 1 2-2z"></path>
              </svg>
            </span>
            ${U012_PARTICLES.map(p => `<span class="u012-p" style="--a:${p.angle};--c:${p.color}" aria-hidden="true"></span>`).join('')}
          </button>
          ${showMeta ? `
            <p class="u012-meta" aria-live="polite">
              <span class="u012-roll u012-lab">
                <span>Lưu tin</span>
                <span>Đã lưu</span>
              </span>
              <span class="u012-dot" aria-hidden="true"></span>
              <span class="u012-num">${displayCount}</span>
            </p>
          ` : ''}
        </div>
      `;
    }

    function handleBookmarkRibbonClick(e, jobId) {
      if (e) e.stopPropagation();
      if (isCandidateGuest()) {
        toggleSaveJob(jobId);
        return;
      }
      const userKey = getCandidateUserKey();
      candidateSavedJobIds = getSavedJobIds();
      const nextSaved = !candidateSavedJobIds.includes(jobId);
      if (nextSaved) candidateSavedJobIds.push(jobId);
      else candidateSavedJobIds = candidateSavedJobIds.filter(id => id !== jobId);
      try {
        localStorage.setItem('candidate_saved_jobs_' + userKey, JSON.stringify(candidateSavedJobIds));
      } catch (err) {}
      updateSavedJobsBadges();
      if (typeof renderSavedJobsList === 'function') renderSavedJobsList();

      const rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.querySelectorAll(`.u012[data-u012-job="${jobId}"]`).forEach(el => {
        el.classList.toggle('is-on', nextSaved);
        const btn = el.querySelector('.u012-btn');
        if (btn) btn.setAttribute('aria-pressed', String(nextSaved));
        const num = el.querySelector('.u012-num');
        const base = Number(el.getAttribute('data-u012-base') || 48);
        if (num) num.textContent = String(nextSaved ? base + 1 : base);
        if (nextSaved && !rm) {
          el.classList.remove('is-burst');
          void el.offsetWidth;
          el.classList.add('is-burst');
          setTimeout(() => el.classList.remove('is-burst'), 850);
        } else {
          el.classList.remove('is-burst');
        }
      });
    }

    function scrollToJobDescription() {
      const box = document.getElementById('candJobDescriptionSection');
      if (!box) return;
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      box.classList.add('is-highlighted');
      setTimeout(() => box.classList.remove('is-highlighted'), 1600);
    }

    function openCourseForJobSkill(skill) {
      if (typeof navigate === 'function') navigate('/courses');
      setTimeout(() => {
        const sel = document.getElementById('courseSkillSelect');
        if (sel && skill) {
          const target = skill.toLowerCase();
          const matchOpt = Array.from(sel.options).find(o => o.value.toLowerCase() === target || o.textContent.toLowerCase().includes(target));
          if (matchOpt) {
            sel.value = matchOpt.value;
            if (typeof onCourseSkillSelect === 'function') onCourseSkillSelect(matchOpt.value);
            if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
          }
        }
      }, 60);
    }

    function renderCandidateJobs() {
      initJobsLucianControls();
      const listEl = document.getElementById('candJobsList');
      const detailEl = document.getElementById('candJobDetailPanel');
      if (!listEl) return;

      const profile = getCandidateProfileSummary();
      const badgeEl = document.getElementById('candProfileBadge');
      if (badgeEl) {
        const labelSpan = badgeEl.querySelector('span');
        if (labelSpan) {
          labelSpan.textContent = profile.hasProfileSkills
            ? `${profile.name} (${profile.skills.length} kỹ năng)`
            : `${profile.name} · Chưa có kỹ năng đối chiếu`;
        }
      }

      const keyword = (document.getElementById('candSearchKeyword')?.value || '').toLowerCase().trim();
      const industry = document.getElementById('candSearchIndustry')?.value || 'all';
      const locationVal = document.getElementById('candSearchLocation')?.value || 'all';

      const jobsStillLoading = window.CandidateApplications && window.CandidateApplications.jobs === null;
      if (jobsStillLoading) {
        const countEl = document.getElementById('candJobsCount');
        if (countEl) countEl.textContent = 'Đang tải...';
        listEl.innerHTML = `
          <div style="background:var(--ux-surface-2);border-radius:20px;border:1px solid var(--ux-line);padding:38px 20px;text-align:center">
            <div style="font-size:28px;margin-bottom:8px">⏳</div>
            <div style="font-size:14.5px;font-weight:800;color:var(--ux-ink);margin-bottom:4px">Đang tải danh sách việc làm thật từ hệ thống...</div>
            <div style="font-size:12px;color:var(--ux-ink-3)">Vui lòng chờ trong giây lát</div>
          </div>
        `;
        if (detailEl) {
          detailEl.innerHTML = '<div style="text-align:center;padding:36px 16px;color:var(--ux-ink-3);font-size:13px">Đang tải chi tiết việc làm...</div>';
        }
        return;
      }

      const allJobs = getAllCandidateJobs();
      const appliedIds = getCandidateAppliedJobIds();

      let filtered = allJobs.filter(j => {
        const jobInd = normalizeIndustryKey(j.industry);
        if (currentCandidateCategory !== 'all' && jobInd !== normalizeIndustryKey(currentCandidateCategory)) return false;
        if (industry !== 'all' && jobInd !== normalizeIndustryKey(industry)) return false;
        if (locationVal !== 'all' && !(j.location || '').toLowerCase().includes(locationVal.toLowerCase())) return false;
        if (keyword) {
          const matchTitle = (j.title || '').toLowerCase().includes(keyword);
          const matchComp = (j.company || '').toLowerCase().includes(keyword);
          const matchDesc = (j.description || '').toLowerCase().includes(keyword);
          const matchSkills = (j.skills || []).some(s => (s || '').toLowerCase().includes(keyword));
          if (!matchTitle && !matchComp && !matchSkills && !matchDesc) return false;
        }
        return true;
      });

      // Rank by AI skill match % descending (when user has profile skills), preferring direct employer postings on ties
      filtered = filtered
        .map(j => ({ job: j, match: calculateJobMatch(j.skills) }))
        .sort((a, b) => {
          const aPct = a.match.hasProfileSkills ? a.match.matchPct : -1;
          const bPct = b.match.hasProfileSkills ? b.match.matchPct : -1;
          const pctDiff = bPct - aPct;
          if (pctDiff !== 0) return pctDiff;
          return (b.job.isDirectEmployer ? 1 : 0) - (a.job.isDirectEmployer ? 1 : 0);
        })
        .map(item => item.job);

      const countEl = document.getElementById('candJobsCount');
      if (countEl) countEl.textContent = `${filtered.length} việc làm`;
      const catEl = document.getElementById('candJobsCatLabel');
      if (catEl) catEl.textContent = JOBS_CATEGORY_LABELS[currentCandidateCategory] || 'Tất cả';

      if (filtered.length > 0 && !filtered.some(j => j.id === currentSelectedJobId)) {
        currentSelectedJobId = filtered[0].id;
      }

      const animateSlide = jobsShouldSlideCards && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      jobsShouldSlideCards = false;

      const filterSig = `${currentCandidateCategory}|${industry}|${locationVal}|${keyword}`;
      if (filterSig !== candJobsLastFilterSig) {
        candJobsLastFilterSig = filterSig;
        candJobsPageLimit = 24;
      }

      if (filtered.length === 0) {
        listEl.innerHTML = `
          <div style="background:var(--ux-surface-2);border-radius:20px;border:1.5px dashed var(--ux-line-2);padding:38px 20px;text-align:center">
            <div style="font-size:32px;margin-bottom:8px">🔍</div>
            <div style="font-size:15px;font-weight:800;color:var(--ux-ink);margin-bottom:6px">Không tìm thấy việc làm phù hợp</div>
            <div style="font-size:12.5px;color:var(--ux-ink-3)">Hãy thử thay đổi từ khóa tìm kiếm hoặc chọn ngành nghề khác</div>
          </div>
        `;
      } else {
        const visibleJobs = filtered.slice(0, candJobsPageLimit);
        const remainingCount = Math.max(0, filtered.length - visibleJobs.length);
        listEl.innerHTML = visibleJobs.map((rawJob, idx) => {
          const j = window.CandidateApplications.safeView(rawJob);
          const isSelected = j.id === currentSelectedJobId;
          const isApplied = appliedIds.includes(j.id);
          const match = calculateJobMatch(rawJob.skills);
          const totalReq = (j.skills || []).length;

          return `
            <div role="button" tabindex="0" onclick="selectCandidateJob(${j.id}, true)"
              onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();selectCandidateJob(${j.id}, true);}"
              id="candJobCard-${j.id}"
              class="job-card-item u039-slide-row ${isSelected ? 'is-selected' : ''}"
              style="${animateSlide ? `transform:translateX(${jobsSlideDirection * 40}%);opacity:0;` : ''}transition-delay:${Math.min(idx, 8) * 45}ms">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
                <div style="display:flex;align-items:flex-start;gap:12px;min-width:0">
                  <div class="job-logo-badge">${j.avatar || (j.company || 'D').charAt(0)}</div>
                  <div style="min-width:0">
                    <h3 style="font-size:14.5px;font-weight:900;color:var(--ux-ink);margin:0 0 2px;line-height:1.35">${j.title}</h3>
                    <div style="font-size:12px;color:var(--ux-ink-3);font-weight:600">${j.company}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
                  ${match.hasProfileSkills
                    ? `<span class="job-match-chip">${match.matchPct}%</span>`
                    : `<span class="job-match-chip" style="background:#f1f5f9;color:#475569;border-color:#cbd5e1;font-size:11px">Chưa đối chiếu</span>`}
                  ${renderBookmarkRibbonHtml(rawJob, { size: 'sm', showMeta: false })}
                </div>
              </div>

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:11.5px;color:var(--ux-ink-2);margin-top:12px;font-weight:500">
                <span style="display:inline-flex;align-items:center;gap:4px">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  ${j.location}
                </span>
                <span>${j.salary}</span>
                <span style="display:inline-flex;align-items:center;gap:4px;color:var(--ux-ink-3)">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  ${j.postedTime}
                </span>
                ${isApplied ? `<span class="job-applied-pill">✓ Đã ứng tuyển</span>` : (rawJob.isDirectEmployer ? `<span class="job-source-pill">Tuyển trực tiếp</span>` : '')}
              </div>

              ${match.hasProfileSkills ? `
                <div class="job-progress-box">
                  <div style="display:flex;align-items:baseline;gap:5px">
                    <span style="font-size:22px;font-weight:900;letter-spacing:-0.02em;color:var(--ux-ink)">${match.owned.length}</span>
                    <span style="font-size:16px;font-weight:800;color:var(--ux-ink-2)">/ ${totalReq}</span>
                    <span style="font-size:11.5px;font-weight:600;color:var(--ux-ink-3);margin-left:2px">kỹ năng yêu cầu</span>
                  </div>
                  <div class="job-progress-track">
                    <div class="job-progress-fill" style="width:${match.matchPct}%"></div>
                  </div>
                  <div style="margin-top:8px;font-size:13px;font-weight:500;color:var(--ux-ink-2)">
                    <strong style="color:var(--ux-ink);font-weight:900">${match.matchPct}%</strong> mức độ đáp ứng
                  </div>
                </div>
                ${match.missing.length > 0 ? `
                  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:11px">
                    ${match.missing.slice(0, 4).map(s => `<span class="job-missing-chip">! ${escAttrSafe(s)} - chưa có</span>`).join('')}
                  </div>
                ` : `
                  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:11px">
                    <span class="job-owned-chip">✓ Đáp ứng 100% kỹ năng yêu cầu</span>
                  </div>
                `}
              ` : `
                <div style="margin-top:11px;padding:10px 12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11.5px;color:#475569">
                  <div style="font-weight:700;color:#334155;margin-bottom:6px">Yêu cầu ${totalReq} kỹ năng · Đăng nhập hoặc tải CV để tính % phù hợp</div>
                  <div style="display:flex;flex-wrap:wrap;gap:5px">
                    ${(j.skills || []).slice(0, 4).map(s => `<span style="background:#ffffff;border:1px solid #cbd5e1;color:#334155;font-size:11px;font-weight:600;padding:2px 8px;border-radius:9999px">${s}</span>`).join('')}
                  </div>
                </div>
              `}
            </div>
          `;
        }).join('') + (remainingCount > 0 ? `
          <div style="text-align:center;padding:14px 0 6px">
            <button type="button" id="candJobsLoadMoreBtn" onclick="loadMoreCandidateJobs()"
              style="padding:10px 20px;border-radius:12px;border:1.5px solid var(--ux-line-2);background:#fff;color:var(--ux-ink);font-weight:800;font-size:13px;cursor:pointer">
              Xem thêm việc làm (còn ${remainingCount} tin)
            </button>
          </div>
        ` : '');

        if (animateSlide) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              listEl.querySelectorAll('.u039-slide-row').forEach(row => {
                row.style.transform = 'none';
                row.style.opacity = '1';
              });
            });
          });
        }
      }

      const selectedJob = filtered.find(j => j.id === currentSelectedJobId) || filtered[0] || allJobs[0];
      if (selectedJob && detailEl) {
        renderCandidateJobDetail(selectedJob, appliedIds.includes(selectedJob.id));
      } else if (detailEl) {
        detailEl.innerHTML = '<div style="text-align:center;padding:36px 16px;color:var(--ux-ink-3);font-size:13px">Chọn một việc làm ở cột bên trái để xem phân tích kỹ năng và mô tả chi tiết.</div>';
      }
    }

    function selectCandidateJob(id, scrollOnMobile) {
      currentSelectedJobId = id;
      const allJobs = getAllCandidateJobs();
      const appliedIds = getCandidateAppliedJobIds();
      const selectedJob = allJobs.find(j => j.id === id);

      document.querySelectorAll('#candJobsList .job-card-item').forEach(card => {
        card.classList.remove('is-selected');
      });
      const activeCard = document.getElementById(`candJobCard-${id}`);
      if (activeCard) activeCard.classList.add('is-selected');

      if (selectedJob) {
        renderCandidateJobDetail(selectedJob, appliedIds.includes(selectedJob.id));
        if (scrollOnMobile && window.innerWidth <= 960) {
          const detailEl = document.getElementById('candJobDetailPanel');
          if (detailEl && typeof detailEl.scrollIntoView === 'function') {
            detailEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
      }
    }

    function renderCandidateJobDetail(rawJob, isApplied) {
      const job = window.CandidateApplications.safeView(rawJob);
      const detailEl = document.getElementById('candJobDetailPanel');
      if (!detailEl) return;

      const match = calculateJobMatch(rawJob.skills);
      const totalReq = (job.skills || []).length;
      const externalUrl = rawJob.source_url && /^https?:\/\//i.test(rawJob.source_url) ? escAttrSafe(rawJob.source_url) : '';

      const applyActionHtml = isApplied
        ? `<button type="button" disabled class="jobs-apply-btn is-done">✓ ĐÃ ỨNG TUYỂN</button>`
        : rawJob.isDirectEmployer
          ? `<button type="button" onclick="openCandidateApplyModal(${job.id})" class="jobs-apply-btn">ỨNG TUYỂN NGAY <span aria-hidden="true">→</span></button>`
          : externalUrl
            ? `<a href="${externalUrl}" target="_blank" rel="noopener noreferrer" class="jobs-apply-btn">ỨNG TUYỂN (${job.source_platform || 'NGUỒN GỐC'}) ↗</a>`
            : rawJob.canApply === false
              ? `<span class="jobs-apply-btn" style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;cursor:default" title="Tin tổng hợp thị trường chưa có Nhà tuyển dụng tiếp nhận trực tiếp trên hệ thống">📊 Tin tham khảo thị trường</span>`
              : `<button type="button" onclick="openCandidateApplyModal(${job.id})" class="jobs-apply-btn">ỨNG TUYỂN NGAY <span aria-hidden="true">→</span></button>`;

      detailEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap">
          <div style="display:flex;align-items:flex-start;gap:14px;min-width:0">
            <div class="job-logo-badge" style="width:48px;height:48px;font-size:18px">${job.avatar || (job.company || 'D').charAt(0)}</div>
            <div style="min-width:0">
              <h2 style="font-size:19px;font-weight:900;color:var(--ux-ink);margin:0 0 3px;line-height:1.3">${job.title}</h2>
              <div style="font-size:13px;color:var(--ux-ink-3);font-weight:600">${job.companyFull || job.company}</div>
            </div>
          </div>
          <div style="flex-shrink:0">
            ${renderBookmarkRibbonHtml(rawJob, { size: 'md', showMeta: true })}
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">
          <span class="jobs-detail-meta-pill">${job.salaryDetail || job.salary}</span>
          <span class="jobs-detail-meta-pill">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            ${job.location}
          </span>
          <span class="jobs-detail-meta-pill">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${job.postedTime}
          </span>
          <button type="button" onclick="scrollToJobDescription()" class="jobs-scroll-btn" title="Bấm để cuộn xuống xem mô tả công việc chi tiết">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ux-accent)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            <span>Xem mô tả công việc</span>
            <span style="color:var(--ux-accent);font-weight:900">↓</span>
          </button>
          ${applyActionHtml}
        </div>

        <div class="jobs-gap-card">
          ${match.hasProfileSkills ? `
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
              <div style="display:flex;align-items:baseline;gap:6px">
                <span style="font-size:24px;font-weight:900;letter-spacing:-0.02em;color:var(--ux-ink)">${match.owned.length}</span>
                <span style="font-size:18px;font-weight:800;color:var(--ux-ink-2)">/ ${totalReq}</span>
                <span style="font-size:12px;font-weight:600;color:var(--ux-ink-3);margin-left:3px">kỹ năng yêu cầu</span>
              </div>
              <span class="job-match-chip">${match.matchPct}%</span>
            </div>

            <div class="job-progress-track" style="margin-bottom:16px">
              <div class="job-progress-fill" style="width:${match.matchPct}%"></div>
            </div>

            <div style="font-size:12px;font-weight:900;color:var(--ux-mint);margin-bottom:8px">
              KỸ NĂNG BẠN ĐÃ CÓ (${match.owned.length}):
            </div>
            ${match.owned.length > 0 ? `
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px">
                ${match.owned.map(s => `<span class="job-owned-chip">${escAttrSafe(s)}</span>`).join('')}
              </div>
            ` : `
              <div style="font-size:12px;color:var(--ux-ink-3);margin-bottom:14px">Chưa khớp kỹ năng nào trong nhóm yêu cầu của tin này.</div>
            `}

            <div style="font-size:12px;font-weight:900;color:#e11d48;margin-bottom:10px">
              KỸ NĂNG CẦN BỔ SUNG (${match.missing.length}):
            </div>
            <div style="display:flex;flex-direction:column;gap:9px">
              ${match.missing.length === 0 ? `
                <div style="font-size:12.5px;color:var(--ux-mint);font-weight:700">🎉 Hồ sơ của bạn đã đáp ứng 100% kỹ năng yêu cầu cho vị trí này!</div>
              ` : match.missing.map(s => {
                const rec = SKILL_COURSE_RECOMMENDATIONS[s] || { title: `Khóa học chuyên sâu về ${s}`, provider: 'Skill Lens Lab Academy', duration: '4 tuần' };
                const safeSkillArg = escAttrSafe(s).replace(/'/g, '&#39;');
                return `
                  <div class="jobs-course-row">
                    <div style="font-size:11.5px;line-height:1.55;color:var(--ux-ink-2);flex:1;min-width:200px">
                      <span class="job-missing-chip" style="margin-right:6px">${escAttrSafe(s)}</span>
                      <span style="color:var(--ux-ink-3)">Khóa đề xuất: </span>
                      <strong style="color:var(--ux-ink)">${escAttrSafe(rec.title)}</strong>
                      <span style="color:var(--ux-ink-3)"> (${escAttrSafe(rec.provider)})</span>
                    </div>
                    <button type="button" onclick="openCourseForJobSkill('${safeSkillArg}')" class="jobs-course-btn">
                      Xem khóa học →
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
              <div>
                <div style="font-size:14px;font-weight:900;color:var(--ux-ink)">Kỹ năng yêu cầu của tin tuyển dụng (${totalReq})</div>
                <div style="font-size:12px;color:var(--ux-ink-3);margin-top:2px">Hãy đăng nhập, tải CV hoặc thực hiện Chẩn đoán để tính điểm phù hợp cá nhân của bạn.</div>
              </div>
              <button type="button" onclick="navigate('/cv-upload')" style="padding:7px 14px;border-radius:10px;border:1.5px solid var(--ux-accent);background:#fff;color:var(--ux-accent);font-size:12px;font-weight:800;cursor:pointer">Tải CV đối chiếu →</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${(job.skills || []).map(s => `<span style="background:#f8fafc;border:1px solid #cbd5e1;color:#334155;font-size:12px;font-weight:700;padding:4px 10px;border-radius:9999px">${s}</span>`).join('')}
            </div>
          `}
        </div>

        <div id="candJobDescriptionSection" class="jobs-desc-block">
          <div style="margin-bottom:18px">
            <h3 style="font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:0.04em;color:var(--ux-ink);margin:0 0 6px">MÔ TẢ CÔNG VIỆC</h3>
            <p style="font-size:12.5px;line-height:1.65;color:var(--ux-ink-2);margin:0">${job.description}</p>
          </div>

          <div style="margin-bottom:18px">
            <h3 style="font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:0.04em;color:var(--ux-ink);margin:0 0 6px">YÊU CẦU ỨNG VIÊN</h3>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.7;color:var(--ux-ink-2)">
              ${(job.requirements || []).map(r => `<li>${r}</li>`).join('')}
            </ul>
          </div>

          <div style="margin-bottom:16px">
            <h3 style="font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:0.04em;color:var(--ux-ink);margin:0 0 6px">QUYỀN LỢI ĐƯỢC HƯỞNG</h3>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.7;color:var(--ux-ink-2)">
              ${(job.benefits || []).map(b => `<li>${b}</li>`).join('')}
            </ul>
          </div>

          <div class="jobs-company-box">
            <h4 style="font-size:12.5px;font-weight:900;color:var(--ux-ink);margin:0 0 4px">Về công ty ${job.company}</h4>
            <p style="font-size:11.5px;line-height:1.55;color:var(--ux-ink-3);margin:0">${job.companyAbout || ''}</p>
          </div>
        </div>
      `;
    }

    function getSavedJobIds() {
      if (isCandidateGuest()) return [];
      const userKey = getCandidateUserKey();
      try {
        const raw = localStorage.getItem('candidate_saved_jobs_' + userKey);
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) return list;
        }
      } catch (e) {}
      return [];
    }

    candidateSavedJobIds = getSavedJobIds();

    function updateSavedJobsBadges() {
      candidateSavedJobIds = getSavedJobIds();
      const count = candidateSavedJobIds.length;
      document.querySelectorAll('.pubSavedCountBadge').forEach(b => {
        b.textContent = count;
      });
      const drawerBadge = document.getElementById('savedDrawerCountBadge');
      if (drawerBadge) drawerBadge.textContent = `${count} tin`;
    }

    function toggleSaveJob(jobId) {
      if (isCandidateGuest()) {
        alert('Vui lòng đăng nhập tài khoản Người tìm việc để lưu tin tuyển dụng!');
        openAuthModal('login');
        return;
      }
      const userKey = getCandidateUserKey();
      candidateSavedJobIds = getSavedJobIds();
      if (candidateSavedJobIds.includes(jobId)) {
        candidateSavedJobIds = candidateSavedJobIds.filter(id => id !== jobId);
      } else {
        candidateSavedJobIds.push(jobId);
      }
      try {
        localStorage.setItem('candidate_saved_jobs_' + userKey, JSON.stringify(candidateSavedJobIds));
      } catch(e) {}
      updateSavedJobsBadges();
      renderCandidateJobs();
      if (typeof renderSavedJobsList === 'function') renderSavedJobsList();
    }

    async function openSavedJobsDrawer() {
      if (isCandidateGuest()) {
        alert('Vui lòng đăng nhập tài khoản Người tìm việc để xem danh sách việc làm đã lưu!');
        openAuthModal('login');
        return;
      }
      const drawer = document.getElementById('candidateSavedJobsDrawer');
      if (!drawer) return;
      drawer.style.display = 'flex';
      if (window.CandidateApplications && window.CandidateApplications.jobs === null && typeof window.CandidateApplications.load === 'function') {
        const container = document.getElementById('candidateSavedJobsList');
        if (container) container.innerHTML = '<div style="padding:32px;text-align:center;color:#64748b;font-size:13px">⏳ Đang tải danh sách tin tuyển dụng thật...</div>';
        await window.CandidateApplications.load();
      }
      renderSavedJobsList();
    }

    function openSavedJobDetail(jobId) {
      currentSelectedJobId = jobId;
      currentCandidateCategory = 'all';
      const indEl = document.getElementById('candSearchIndustry');
      if (indEl) indEl.value = 'all';
      const locEl = document.getElementById('candSearchLocation');
      if (locEl) locEl.value = 'all';
      const kwEl = document.getElementById('candSearchKeyword');
      if (kwEl) kwEl.value = '';
      closeSavedJobsDrawer();
      navigate('/jobs');
      setTimeout(() => {
        renderCandidateJobs();
        selectCandidateJob(jobId);
      }, 40);
    }

    function closeSavedJobsDrawer() {
      const drawer = document.getElementById('candidateSavedJobsDrawer');
      if (drawer) drawer.style.display = 'none';
    }

    function renderSavedJobsList() {
      const container = document.getElementById('candidateSavedJobsList');
      if (!container) return;
      if (isCandidateGuest()) {
        container.innerHTML = `
          <div style="background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:18px;padding:40px 20px;text-align:center">
            <div style="font-size:36px;margin-bottom:10px">🔒</div>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:6px">Vui lòng đăng nhập</div>
            <div style="font-size:13px;color:#64748b;margin-bottom:16px">Đăng nhập tài khoản để xem các tin tuyển dụng bạn đã lưu</div>
            <button onclick="closeSavedJobsDrawer();openAuthModal('login')" style="background:#0a5146;color:#ffffff;border:none;font-weight:700;font-size:13px;padding:9px 20px;border-radius:9999px;cursor:pointer">Đăng nhập ngay</button>
          </div>
        `;
        return;
      }
      candidateSavedJobIds = getSavedJobIds();
      const allJobs = getAllCandidateJobs();
      const savedJobs = allJobs.filter(j => candidateSavedJobIds.includes(j.id));
      const appliedIds = getCandidateAppliedJobIds();
      updateSavedJobsBadges();

      if (savedJobs.length === 0) {
        container.innerHTML = `
          <div style="background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:18px;padding:40px 20px;text-align:center">
            <div style="font-size:36px;margin-bottom:10px">⭐</div>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:6px">Chưa có việc làm nào được lưu</div>
            <div style="font-size:13px;color:#64748b;margin-bottom:16px">Hãy bấm "Lưu tin" tại các việc làm bạn quan tâm để dễ dàng theo dõi sau này</div>
            <button onclick="closeSavedJobsDrawer();navigate('/jobs')" style="background:#0a5146;color:#ffffff;border:none;font-weight:700;font-size:13px;padding:9px 20px;border-radius:9999px;cursor:pointer">Khám phá việc làm ngay</button>
          </div>
        `;
        return;
      }

      container.innerHTML = savedJobs.map(rawJob => {
        const job = window.CandidateApplications.safeView(rawJob);
        const isApplied = appliedIds.includes(job.id);
        const match = calculateJobMatch(rawJob.skills);
        return `
          <div style="background:#ffffff;border:1.5px solid #e2e8f0;border-radius:18px;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 1px 4px rgba(0,0,0,0.03);gap:14px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:12px">
              <div style="width:44px;height:44px;border-radius:12px;background:${job.avatarBg || '#0d9488'};color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:800;flex-shrink:0">
                ${job.avatar || (job.company || 'D').charAt(0)}
              </div>
              <div>
                <h4 style="font-size:15px;font-weight:800;color:#0f172a;margin:0 0 3px">${job.title}</h4>
                <div style="font-size:12.5px;color:#64748b;margin-bottom:4px">🏢 ${job.company} · 📍 ${job.location} · 💰 ${job.salary}</div>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                  ${match.hasProfileSkills ? `<span style="background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-size:11px;font-weight:800;padding:2px 8px;border-radius:9999px">Phù hợp ${match.matchPct}%</span>` : ''}
                  ${(job.skills || []).slice(0, 3).map(s => `<span style="background:#f1f5f9;color:#475569;font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:9999px">${s}</span>`).join('')}
                </div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              ${isApplied ? `
                <span style="background:#e0f2fe;color:#0369a1;font-size:12px;font-weight:800;padding:7px 14px;border-radius:10px">✓ Đã ứng tuyển</span>
              ` : (rawJob.isDirectEmployer || rawJob.canApply !== false ? `
                <button onclick="closeSavedJobsDrawer();openCandidateApplyModal(${job.id})" style="background:#0a5146;color:#ffffff;border:none;font-size:12.5px;font-weight:800;padding:8px 16px;border-radius:10px;cursor:pointer">Ứng tuyển ngay</button>
              ` : '')}
              <button onclick="openSavedJobDetail(${job.id})" style="background:#f8fafc;border:1px solid #cbd5e1;color:#334155;font-size:12px;font-weight:700;padding:7px 12px;border-radius:10px;cursor:pointer">Xem</button>
              <button onclick="toggleSaveJob(${job.id})" title="Bỏ lưu việc làm này" style="background:#fee2e2;border:none;color:#ef4444;font-size:12px;font-weight:800;padding:7px 10px;border-radius:10px;cursor:pointer">✕</button>
            </div>
          </div>
        `;
      }).join('');
    }

    function openCandidateApplyModal(jobId) {
      if (isCandidateGuest()) {
        alert('Vui lòng đăng nhập tài khoản Người tìm việc để nộp hồ sơ ứng tuyển!');
        openAuthModal('login');
        return;
      }
      applyingJobId = jobId;
      const allJobs = getAllCandidateJobs();
      const job = allJobs.find(j => j.id === jobId);
      if (!job) return;

      const modal = document.getElementById('candidateApplyModal');
      if (!modal) return;

      const match = calculateJobMatch(job.skills);
      const candidate = {};
      window.CandidateApplications.resetFile();
      document.getElementById("candApplyNote").value="";
      document.getElementById("candApplyError").textContent="";

      const titleEl = document.getElementById('candApplyJobTitle');
      if (titleEl) titleEl.textContent = job.title;

      const compEl = document.getElementById('candApplyCompany');
      if (compEl) compEl.textContent = `${job.company} · ${job.location}`;

      const avatarEl = document.getElementById('candApplyAvatar');
      if (avatarEl) {
        avatarEl.textContent = job.avatar || job.company.charAt(0);
        avatarEl.style.background = job.avatarBg || '#0d9488';
      }

      const scoreEl = document.getElementById('candApplyMatchScore');
      if (scoreEl) scoreEl.textContent = "Đính kèm CV của bạn";

      const nameEl = document.getElementById('candApplyName');
      if (nameEl) nameEl.value = (currentUser.full_name || currentUser.display_name || candidate.name || '').trim();

      const emailEl = document.getElementById('candApplyEmail');
      if (emailEl) emailEl.value = (currentUser.email || candidate.email || '').trim();


      modal.style.display = 'flex';
    }

    function closeCandidateApplyModal() {
      const modal = document.getElementById('candidateApplyModal');
      if (modal) modal.style.display = 'none';
      window.CandidateApplications.resetFile();
      applyingJobId = null;
    }

    async function confirmSubmitApply() {
      await window.CandidateApplications.submit();
    }

    function updateAppliedCountBadge() {
      const appliedIds = getCandidateAppliedJobIds();
      const count = appliedIds.length;
      document.querySelectorAll('.pubAppliedBadge, #pubAppliedBadge').forEach(badge => {
        badge.textContent = count;
      });
      const drawerBadge = document.getElementById('appliedDrawerCountBadge');
      if (drawerBadge) drawerBadge.textContent = `${count} việc làm`;
    }

    function openAppliedDrawer() {
      if (isCandidateGuest()) {
        alert('Vui lòng đăng nhập tài khoản Người tìm việc để xem danh sách việc làm đã nộp!');
        openAuthModal('login');
        return;
      }
      const drawer = document.getElementById('candidateAppliedDrawer');
      if (!drawer) return;
      renderAppliedJobsList();
      drawer.style.display = 'flex';
    }

    function closeAppliedDrawer() {
      const drawer = document.getElementById('candidateAppliedDrawer');
      if (drawer) drawer.style.display = 'none';
    }

    function renderAppliedJobsList() {
      const container = document.getElementById('candidateAppliedList');
      if (!container) return;

      if (isCandidateGuest()) {
        container.innerHTML = `
          <div style="background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:18px;padding:40px 20px;text-align:center">
            <div style="font-size:36px;margin-bottom:10px">🔒</div>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:6px">Vui lòng đăng nhập</div>
            <div style="font-size:13px;color:#64748b;margin-bottom:16px">Đăng nhập tài khoản để xem các vị trí bạn đã ứng tuyển</div>
            <button onclick="closeAppliedDrawer();openAuthModal('login')" style="background:#0a5146;color:#ffffff;border:none;font-weight:700;font-size:13px;padding:9px 20px;border-radius:9999px;cursor:pointer">Đăng nhập ngay</button>
          </div>
        `;
        return;
      }

      const userKey = getCandidateUserKey();
      const userEmail = (currentUser && currentUser.email ? currentUser.email : '').toLowerCase();

      let apps = [];
      try {
        const raw = localStorage.getItem('global_job_applications');
        if (raw) apps = JSON.parse(raw);
      } catch (e) {}

      apps = window.CandidateApplications?.applications || [];
      const userApps = apps.filter(a => {
        if (a.userId && String(a.userId) === userKey) return true;
        if (a.candidateEmail && userEmail && a.candidateEmail.toLowerCase() === userEmail) return true;
        return false;
      });

      updateAppliedCountBadge();

      if (!userApps || userApps.length === 0) {
        container.innerHTML = `
          <div style="background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:18px;padding:40px 20px;text-align:center">
            <div style="font-size:36px;margin-bottom:10px">📋</div>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:6px">Chưa nộp hồ sơ nào</div>
            <div style="font-size:13px;color:#64748b;margin-bottom:16px">Bạn chưa ứng tuyển vị trí nào. Hãy khám phá và nộp hồ sơ vào các việc làm phù hợp!</div>
            <button onclick="closeAppliedDrawer();navigate('/jobs')" style="background:#0a5146;color:#ffffff;border:none;font-weight:700;font-size:13px;padding:9px 20px;border-radius:9999px;cursor:pointer">Tìm việc ngay</button>
          </div>
        `;
        return;
      }

      container.innerHTML = userApps.map(app => {
        app = window.CandidateApplications.safeView(app);
        let badgeStyle = 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd';
        let statusText = app.status || 'Đang xét duyệt';
        if (statusText === 'Mời phỏng vấn' || statusText.includes('mời') || statusText.includes('trúng')) {
          badgeStyle = 'background:#dcfce7;color:#047857;border:1px solid #86efac';
          statusText = '🎉 Mời phỏng vấn';
        } else if (statusText === 'Chưa phù hợp' || statusText.includes('từ chối')) {
          badgeStyle = 'background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5';
          statusText = '✕ Chưa phù hợp';
        }

        return `
          <div style="background:#ffffff;border:1.5px solid #e2e8f0;border-radius:18px;padding:18px 20px;box-shadow:0 1px 4px rgba(0,0,0,0.03);display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
              <div>
                <div style="font-size:15.5px;font-weight:800;color:#0f172a;margin-bottom:2px">${app.jobTitle}</div>
                <div style="font-size:13px;color:#64748b;margin-bottom:6px">🏢 ${app.company} · Nộp ngày ${app.appliedDate || app.appliedDateFull || '14/10/2026'}</div>
                <div style="display:flex;gap:6px;align-items:center">
                  
                  <span style="background:#f1f5f9;color:#475569;font-size:11px;font-weight:700;padding:2px 8px;border-radius:9999px">📄 Hồ sơ nộp trực tuyến</span>
                </div>
              </div>
              <span style="${badgeStyle};font-size:12px;font-weight:800;padding:6px 14px;border-radius:9999px;white-space:nowrap">
                ${statusText}
              </span>
            </div>

            ${app.interviewInfo ? `
              <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:11px 16px;display:flex;align-items:center;gap:10px">
                <span style="font-size:20px">📅</span>
                <div style="font-size:13px;color:#166534">
                  <strong>Lịch hẹn phỏng vấn:</strong> ${app.interviewInfo}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');
    }

    // ══════════════════════════════════════════════════════
    //  NOTIFICATION CENTER (HỆ THỐNG THÔNG BÁO ỨNG TUYỂN)
    // ══════════════════════════════════════════════════════
    const DEFAULT_NOTIFICATIONS = [
      {
        id: 1,
        title: '🎉 Lời mời phỏng vấn từ Mekong Tech',
        message: 'Bạn được mời tham gia vòng phỏng vấn kỹ thuật vị trí Python Backend Developer. Lịch hẹn: 09:30 AM ngày 24/10/2026 qua Google Meet.',
        time: '15 phút trước',
        timestamp: Date.now() - 900000,
        type: 'interview',
        isRead: false,
        linkText: 'Xem chi tiết lịch hẹn',
        linkAction: 'openAppliedDrawer()'
      },
      {
        id: 2,
        title: '📋 Hồ sơ đã được xét duyệt',
        message: 'FPT Software Cần Thơ đã mở xem CV ứng tuyển vị trí DevOps & Cloud Engineer của bạn.',
        time: '2 giờ trước',
        timestamp: Date.now() - 7200000,
        type: 'review',
        isRead: false,
        linkText: 'Xem hồ sơ đã nộp',
        linkAction: 'openAppliedDrawer()'
      },
      {
        id: 3,
        title: '✨ Gợi ý việc làm phù hợp AI',
        message: 'TMA Solutions vừa đăng tuyển vị trí "Frontend Developer (React)" có độ phù hợp kỹ năng 85% với hồ sơ của bạn.',
        time: '1 ngày trước',
        timestamp: Date.now() - 86400000,
        type: 'job_match',
        isRead: true,
        linkText: 'Xem tin tuyển dụng',
        linkAction: "navigate('/jobs');selectCandidateJob(4)"
      }
    ];

    function getNotifications() {
      if (isCandidateGuest()) return [];
      const userKey = getCandidateUserKey();
      try {
        const raw = localStorage.getItem('candidate_notifications_' + userKey);
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) return list;
        }
      } catch (e) {}
      return [];
    }

    function saveNotifications(list) {
      if (isCandidateGuest()) return;
      const userKey = getCandidateUserKey();
      try {
        localStorage.setItem('candidate_notifications_' + userKey, JSON.stringify(list));
      } catch (e) {}
      updateNotificationBadges();
      renderNotificationList();
    }

    function updateNotificationBadges() {
      const list = getNotifications();
      const unreadCount = list.filter(n => !n.isRead).length;
      document.querySelectorAll('.notifBadge').forEach(b => {
        b.textContent = unreadCount;
        b.style.display = unreadCount > 0 ? 'inline-block' : 'none';
      });
      const unreadHeader = document.getElementById('notifUnreadBadge');
      if (unreadHeader) {
        unreadHeader.textContent = `${unreadCount} mới`;
      }
    }

    function toggleNotificationDropdown(event) {
      if (isCandidateGuest()) {
        if (event) event.stopPropagation();
        alert('Vui lòng đăng nhập để xem thông báo!');
        openAuthModal('login');
        return;
      }
      if (event) event.stopPropagation();
      const dropdown = document.getElementById('candidateNotificationDropdown');
      if (!dropdown) return;
      if (dropdown.style.display === 'none' || !dropdown.style.display) {
        renderNotificationList();
        dropdown.style.display = 'block';
      } else {
        dropdown.style.display = 'none';
      }
    }

    function closeNotificationDropdown() {
      const dropdown = document.getElementById('candidateNotificationDropdown');
      if (dropdown) dropdown.style.display = 'none';
    }

    function renderNotificationList() {
      const container = document.getElementById('candidateNotificationList');
      if (!container) return;
      const list = getNotifications();
      updateNotificationBadges();

      if (list.length === 0) {
        container.innerHTML = `
          <div style="padding:40px 20px;text-align:center;color:#64748b">
            <div style="font-size:32px;margin-bottom:8px">📭</div>
            <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:4px">Chưa có thông báo nào</div>
            <div style="font-size:12px">Các thông báo cập nhật hồ sơ và lịch phỏng vấn sẽ hiển thị tại đây</div>
          </div>
        `;
        return;
      }

      container.innerHTML = list.map(n => `
        <div onclick="markNotificationAsRead(${n.id})" style="padding:14px 20px;border-bottom:1px solid #f1f5f9;background:${n.isRead ? '#ffffff' : '#f0fdfa'};cursor:pointer;transition:background 0.15s;display:flex;gap:12px;align-items:flex-start" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='${n.isRead ? '#ffffff' : '#f0fdfa'}'">
          <div style="width:36px;height:36px;border-radius:10px;background:${n.type === 'interview' ? '#dcfce7' : (n.type === 'reject' ? '#fee2e2' : '#e0f2fe')};color:${n.type === 'interview' ? '#047857' : (n.type === 'reject' ? '#b91c1c' : '#0369a1')};display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">
            ${n.type === 'interview' ? '🎉' : (n.type === 'reject' ? '📩' : (n.type === 'job_match' ? '✨' : '📋'))}
          </div>
          <div style="flex:1">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px">
              <span style="font-size:13.5px;font-weight:800;color:#0f172a">${n.title}</span>
              ${!n.isRead ? '<span style="width:8px;height:8px;border-radius:50%;background:#0d9488;display:inline-block"></span>' : ''}
            </div>
            <p style="font-size:12.5px;color:#475569;margin:0 0 6px;line-height:1.5">${n.message}</p>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:11px;color:#94a3b8">${n.time || 'Vừa xong'}</span>
              ${n.linkText ? `<a href="javascript:void(0)" onclick="${n.linkAction};closeNotificationDropdown()" style="font-size:11.5px;font-weight:700;color:#0d9488;text-decoration:none">${n.linkText} →</a>` : ''}
            </div>
          </div>
        </div>
      `).join('');
    }

    function markNotificationAsRead(id) {
      let list = getNotifications();
      list = list.map(n => n.id === id ? { ...n, isRead: true } : n);
      saveNotifications(list);
    }

    function markAllNotificationsAsRead() {
      let list = getNotifications();
      list = list.map(n => ({ ...n, isRead: true }));
      saveNotifications(list);
    }

    function clearAllNotifications() {
      if (!confirm('Bạn có chắc muốn xóa tất cả thông báo?')) return;
      saveNotifications([]);
    }

    function addCandidateNotification(notif, targetUserKey) {
      const userKey = targetUserKey || getCandidateUserKey();
      if (!userKey) return;
      try {
        const raw = localStorage.getItem('candidate_notifications_' + userKey);
        let list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) list = [];
        const newNotif = {
          id: Date.now(),
          title: notif.title || 'Thông báo mới',
          message: notif.message || '',
          time: 'Vừa xong',
          timestamp: Date.now(),
          type: notif.type || 'info',
          isRead: false,
          linkText: notif.linkText || 'Xem chi tiết',
          linkAction: notif.linkAction || 'openAppliedDrawer()'
        };
        list.unshift(newNotif);
        localStorage.setItem('candidate_notifications_' + userKey, JSON.stringify(list));
        if (userKey === getCandidateUserKey()) {
          updateNotificationBadges();
          renderNotificationList();
          if (typeof showJobModalToast === 'function') {
            showJobModalToast(`🔔 ${newNotif.title}`);
          }
        }
      } catch (e) {}
    }

    document.addEventListener('click', function(e) {
      const notifDropdown = document.getElementById('candidateNotificationDropdown');
      const notifBtn = e.target.closest('[title="Thông báo ứng tuyển"]');
      if (notifDropdown && notifDropdown.style.display === 'block' && !notifDropdown.contains(e.target) && !notifBtn) {
        notifDropdown.style.display = 'none';
      }
    });

    // ══════════════════════════════════════════════════════
    //  DASHBOARD CHARTS (100% REAL DATA FROM /api/dashboard/analytics)
    // ══════════════════════════════════════════════════════
    let overviewHoriz = false;
    window.liveDashboardData = null;

    function setChartEmptyState(canvasEl, message) {
      if (!canvasEl || !canvasEl.parentElement) return;
      canvasEl.style.display = 'none';
      const parent = canvasEl.parentElement;
      if (getComputedStyle(parent).position === 'static') {
        parent.style.position = 'relative';
      }
      let box = parent.querySelector('.chart-empty-state');
      if (!box) {
        box = document.createElement('div');
        box.className = 'chart-empty-state';
        box.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;min-height:220px;height:100%;padding:24px 18px;border:1.5px dashed var(--border,#cbd5e1);border-radius:14px;background:var(--bg3,#f8fafc);color:var(--text2,#64748b);gap:8px;box-sizing:border-box;';
        parent.appendChild(box);
      }
      box.style.display = 'flex';
      box.innerHTML = `
        <div style="font-size:28px;opacity:0.75">📭</div>
        <div style="font-size:13.5px;font-weight:700;color:var(--text,#0f172a)">Chưa có dữ liệu hiển thị</div>
        <div style="font-size:12px;color:var(--text2,#64748b);max-width:340px;line-height:1.5">${message || 'Chưa có dữ liệu cho địa bàn và kỳ báo cáo được lựa chọn.'}</div>
      `;
    }

    function clearChartEmptyState(canvasEl) {
      if (!canvasEl || !canvasEl.parentElement) return;
      canvasEl.style.display = 'block';
      const box = canvasEl.parentElement.querySelector('.chart-empty-state');
      if (box) box.style.display = 'none';
    }

