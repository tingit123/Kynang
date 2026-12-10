/**
 * AI Courses 2-Track Marketplace & Classic Classroom Sync Engine
 * Supports BOTH:
 *  1) Platform Self-Designed Courses (course_source='platform', currently Free 0đ, classic interactive Classroom + Lab + Quiz)
 *  2) External Seller Courses (course_source='seller', Paid + external course_url + Platform Commission)
 */
(function () {
  'use strict';

  const ALIAS_SLUGS = {
    free_general: 'genai_free',
    genai_free: 'genai_free',
    prompt_practice: 'prompt_office_pro',
    rag_practice: 'rag_practice',
    data_pro: 'data_bi_ai',
    agentic_pro: 'ai_agent_n8n',
    mlops_pro: 'mlops_pro',
    fullstack_free: 'python_ai_starter',
    premium_all_access: 'mlops_pro',
  };

  // Preserve the classic interactive classroom opener from classroom-and-cert.js BEFORE overriding
  const _legacyOpenCourseClassroom =
    typeof window.openCourseClassroom === 'function' ? window.openCourseClassroom : null;

  const state = {
    mode: 'explore', // 'explore' | 'my-courses' | 'seller'
    sellerSubTab: 'courses',
    adminSubTab: 'courses',
    selectedSource: 'all', // 'all' | 'platform' | 'seller'
    selectedCategory: 'all',
    courses: [],
    enrolledIds: new Set(),
    myOrders: [],
    sellerDashboard: null,
    adminOverview: null,
    activeDetailCourse: null,
    activeOrderCourse: null,
    searchTimer: null,
    adminSearchTimer: null,
  };

  function _apiBase() {
    return typeof window.API_BASE === 'string' ? window.API_BASE : '';
  }

  function _esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _safeUrl(url) {
    const raw = String(url ?? '').trim();
    return /^https?:\/\//i.test(raw) ? raw : '#';
  }

  function _fmtVnd(amount) {
    const n = Number(amount || 0);
    if (!Number.isFinite(n) || n <= 0) return 'Miễn phí (0đ)';
    return n.toLocaleString('vi-VN') + 'đ';
  }

  function _fmtVndPlain(amount) {
    const n = Number(amount || 0);
    return (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN') + 'đ';
  }

  function _fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return _esc(String(iso).slice(0, 16));
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function _getRole() {
    const u = window.currentUser;
    if (!u || u.is_guest) return 'guest';
    return String(u.role || 'guest').toLowerCase().trim().replace('userrole.', '');
  }

  function _isSellerOrAdmin() {
    const role = _getRole();
    return role === 'course_provider' || role === 'provider' || role === 'admin';
  }

  function _isAdmin() {
    return _getRole() === 'admin';
  }

  async function _apiFetch(path, options) {
    const opts = Object.assign(
      {
        method: 'GET',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      },
      options || {}
    );
    const res = await fetch(`${_apiBase()}${path}`, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && (data.detail || data.message)) || `Lỗi API (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  }

  function _statusLabel(st) {
    if (st === 'published') return 'Đang mở bán';
    if (st === 'draft') return 'Bản nháp';
    if (st === 'paused') return 'Tạm dừng';
    return st || '—';
  }

  function _syncCourseToClassroomRegistry(c) {
    if (!c) return 'genai_free';
    const key = c.slug || `mkt_${c.id}`;
    const rawModules = Array.isArray(c.syllabus) ? c.syllabus : [];
    const normalizedSyllabus = rawModules.length
      ? rawModules.map((m, idx) => ({
          module: m.module || `Module ${idx + 1}`,
          week: m.week || `Phần ${idx + 1}`,
          title: m.title || `Bài học ${idx + 1}`,
          duration: m.duration || '2 giờ',
          lectures:
            Array.isArray(m.lectures) && m.lectures.length
              ? m.lectures
              : Array.isArray(m.lessons) && m.lessons.length
              ? m.lessons
              : [m.title || 'Nội dung thực hành'],
          lab: m.lab || `Lab ${idx + 1}: Thực hành kiến thức ${m.title || ''}`,
          deliverable: m.deliverable || 'Hoàn thành sản phẩm thực hành cuối module',
        }))
      : [
          {
            module: 'Module 1',
            week: 'Phần 1',
            title: c.title || 'Bài học mở đầu',
            duration: c.duration || '2 giờ',
            lectures: [c.subtitle || c.description || 'Kiến thức nền tảng'],
            lab: 'Lab 1: Thực hành trực tiếp tại phòng Lab',
            deliverable: 'Sản phẩm thực hành cá nhân',
          },
        ];

    if (typeof window.MVP_COURSES_DETAILED !== 'undefined') {
      window.MVP_COURSES_DETAILED[key] = Object.assign(
        {},
        window.MVP_COURSES_DETAILED[key] || {},
        {
          id: key,
          numericId: c.id,
          tier: Number(c.price || 0) <= 0 ? 'free' : 'practice',
          tierBadge:
            Number(c.price || 0) <= 0
              ? '🎁 KHÓA MIỄN PHÍ TRÊN WEB (0Đ)'
              : _fmtVnd(c.price),
          title: c.title,
          provider: c.seller_name || 'Skill Lens Lab Academy',
          duration: c.duration || '10 giờ',
          price: _fmtVnd(c.price),
          outcomes: c.outcomes || [],
          skills: c.skills || [],
          tools: c.tools || [],
          syllabus: normalizedSyllabus,
        }
      );
    }

    if (typeof window.CLM_QUIZ_DATA !== 'undefined') {
      const quizItems = Array.isArray(c.quiz) ? c.quiz : [];
      if (quizItems.length) {
        window.CLM_QUIZ_DATA[key] = quizItems.map((q) => ({
          q: q.q || 'Câu hỏi kiểm tra',
          options: Array.isArray(q.options) ? q.options : ['A', 'B'],
          correct: Number.isFinite(Number(q.correct)) ? Number(q.correct) : 0,
          explain: q.explain || 'Đáp án chuẩn theo nội dung bài học.',
        }));
      } else if (!window.CLM_QUIZ_DATA[key] && window.CLM_QUIZ_DATA['genai_free']) {
        window.CLM_QUIZ_DATA[key] = window.CLM_QUIZ_DATA['genai_free'];
      }
    }
    return key;
  }

  async function aiMktEnterPlatformCourse(idOrSlug) {
    const resolved = ALIAS_SLUGS[String(idOrSlug)] || idOrSlug;
    let c = state.courses.find(
      (x) => Number(x.id) === Number(resolved) || x.slug === String(resolved)
    );
    try {
      c = await _apiFetch(`/api/courses/marketplace/${encodeURIComponent(resolved)}`);
    } catch (err) {
      if (!c) {
        alert('Không thể mở phòng học: ' + err.message);
        return;
      }
    }

    // If paid self-designed course and user hasn't bought yet, route to order checkout first
    if (Number(c.price || 0) > 0 && !c.is_enrolled) {
      aiMktOpenOrderModal(c.id);
      return;
    }

    // Auto-record free enrollment quietly when user is signed in
    if (Number(c.price || 0) <= 0 && !c.is_enrolled && _getRole() !== 'guest') {
      try {
        await _apiFetch(`/api/courses/marketplace/${c.id}/orders`, {
          method: 'POST',
          body: JSON.stringify({ payment_method: 'free_enroll' }),
        });
        state.enrolledIds.add(Number(c.id));
        aiMktLoadMarketplace();
        aiMktLoadMyOrders();
      } catch (_) {
        // Ignore duplicate (409) or guest fallback
      }
    }

    const key = _syncCourseToClassroomRegistry(c);
    aiMktCloseDetailModal();
    if (_legacyOpenCourseClassroom) {
      _legacyOpenCourseClassroom(key, 0, 0);
    } else {
      window.open(_safeUrl(c.course_url), '_blank', 'noopener,noreferrer');
    }
  }

  function _renderModeButtons() {
    const expBtn = document.getElementById('aiMktTabExploreBtn');
    const enrBtn = document.getElementById('aiMktTabEnrolledBtn');
    const selBtn = document.getElementById('aiMktTabSellerBtn');
    const expPanel = document.getElementById('aiMktExplorePanel');
    const enrPanel = document.getElementById('aiMktMyCoursesPanel');
    const selPanel = document.getElementById('aiMktSellerPanel');
    const adminBar = document.getElementById('adminCourseQuickBar');

    if (adminBar) adminBar.style.display = _isAdmin() ? 'flex' : 'none';
    if (selBtn) {
      selBtn.innerHTML = _isSellerOrAdmin()
        ? '<span>🏫 Kênh Người Bán</span>'
        : '<span>💼 Đăng bán khóa học</span>';
    }

    if (expBtn) expBtn.classList.toggle('active', state.mode === 'explore');
    if (enrBtn) enrBtn.classList.toggle('active', state.mode === 'my-courses');
    if (selBtn) selBtn.classList.toggle('active', state.mode === 'seller');

    if (expPanel) expPanel.style.display = state.mode === 'explore' ? 'block' : 'none';
    if (enrPanel) enrPanel.style.display = state.mode === 'my-courses' ? 'block' : 'none';
    if (selPanel) selPanel.style.display = state.mode === 'seller' ? 'block' : 'none';
  }

  function aiMktSwitchMode(mode) {
    state.mode = mode || 'explore';
    window.__aiMktRouteMode = state.mode === 'seller' ? 'provider' : 'courses';
    _renderModeButtons();

    if (state.mode === 'explore') {
      aiMktLoadMarketplace();
    } else if (state.mode === 'my-courses') {
      aiMktLoadMyOrders();
    } else if (state.mode === 'seller') {
      aiMktLoadSellerDashboard();
    }
  }

  function aiMktSetSource(sourceKey, btnEl) {
    state.selectedSource = sourceKey || 'all';
    document.querySelectorAll('#aiMktSourcePills .ai-mkt-pill').forEach((p) => p.classList.remove('active'));
    if (btnEl) {
      btnEl.classList.add('active');
    } else {
      document.getElementById(`aiMktSrcBtn_${state.selectedSource}`)?.classList.add('active');
    }
    aiMktLoadMarketplace();
  }

  function aiMktSetCategory(category, btnEl) {
    state.selectedCategory = category || 'all';
    document.querySelectorAll('#aiMktCategoryPills .ai-mkt-pill').forEach((p) => p.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    aiMktLoadMarketplace();
  }

  function aiMktDebouncedLoad() {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => aiMktLoadMarketplace(), 220);
  }

  function aiMktAdminDebouncedLoad() {
    clearTimeout(state.adminSearchTimer);
    state.adminSearchTimer = setTimeout(() => renderAdminCourseStudio(), 220);
  }

  async function aiMktLoadMarketplace() {
    const grid = document.getElementById('aiMktCourseGrid');
    if (!grid) return;

    const q = (document.getElementById('aiMktSearchInput')?.value || '').trim();
    const level = document.getElementById('aiMktLevelSelect')?.value || 'all';
    const priceType = document.getElementById('aiMktPriceSelect')?.value || 'all';
    const sort = document.getElementById('aiMktSortSelect')?.value || 'featured';

    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (state.selectedSource && state.selectedSource !== 'all') {
      params.set('course_source', state.selectedSource);
    }
    if (state.selectedCategory && state.selectedCategory !== 'all') {
      params.set('category', state.selectedCategory);
    }
    if (level !== 'all') params.set('level', level);
    if (priceType !== 'all') params.set('price_type', priceType);
    params.set('sort', sort);

    try {
      const data = await _apiFetch(`/api/courses/marketplace?${params.toString()}`);
      state.courses = Array.isArray(data.items) ? data.items : [];
      state.enrolledIds = new Set(
        state.courses.filter((c) => c.is_enrolled).map((c) => Number(c.id))
      );

      // Sync built-in courses into classic classroom registry immediately
      state.courses.forEach((c) => {
        if (c.course_source === 'platform') _syncCourseToClassroomRegistry(c);
      });

      const totalBadge = document.getElementById('aiMktTotalBadge');
      const enrBadge = document.getElementById('aiMktEnrolledBadge');
      const countLabel = document.getElementById('aiMktResultCount');
      const setTxt = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(v);
      };

      if (totalBadge) totalBadge.textContent = String(data.all_published_total ?? data.total ?? state.courses.length);
      if (enrBadge && typeof data.enrolled_count === 'number') enrBadge.textContent = String(data.enrolled_count);
      if (countLabel) countLabel.textContent = `Hiển thị ${state.courses.length} khóa học`;

      setTxt('aiMktSrcCount_all', data.all_published_total ?? state.courses.length);
      setTxt('aiMktSrcCount_platform', data.platform_count ?? 0);
      setTxt('aiMktSrcCount_seller', data.seller_count ?? 0);

      _renderCategoryPills(data.categories || []);
      _renderCourseGrid(grid, state.courses);
    } catch (err) {
      grid.innerHTML = `<div style="grid-column:1/-1; background:#fff1f2; border:1px solid #fecdd3; color:#be123c; border-radius:14px; padding:24px; text-align:center; font-weight:700;">Không thể tải danh sách khóa học AI: ${_esc(err.message)}</div>`;
    }
  }

  function _renderCategoryPills(categories) {
    const container = document.getElementById('aiMktCategoryPills');
    if (!container) return;
    const allCats = ['all', ...categories];
    container.innerHTML = allCats
      .map((cat) => {
        const isActive = state.selectedCategory === cat ? ' active' : '';
        const label = cat === 'all' ? 'Tất cả chủ đề' : cat;
        return `<button type="button" class="ai-mkt-pill${isActive}" onclick="aiMktSetCategory('${_esc(cat)}', this)">${_esc(label)}</button>`;
      })
      .join('');
  }

  function _renderCourseGrid(grid, courses) {
    if (!courses.length) {
      grid.innerHTML = `
        <div style="grid-column:1/-1; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:42px 24px; text-align:center;">
          <div style="font-size:32px; margin-bottom:8px;">🔍</div>
          <div style="font-size:16px; font-weight:800; color:#0f172a; margin-bottom:6px;">Không tìm thấy khóa học AI phù hợp</div>
          <div style="font-size:13px; color:#64748b;">Hãy thử xóa bớt bộ lọc hoặc chọn chủ đề khác.</div>
        </div>`;
      return;
    }

    grid.innerHTML = courses
      .map((c) => {
        const isPlatform = c.course_source === 'platform';
        const isFree = Number(c.price || 0) <= 0;
        const badgeText = isPlatform
          ? '🎓 TỰ THIẾT KẾ TRÊN WEB'
          : (c.cover_badge || '🏫 NGƯỜI BÁN ĐỐI TÁC');
        const badgeStyle = isPlatform
          ? 'background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;'
          : 'background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;';

        const priceHtml = isFree
          ? `<span style="font-size:18px; font-weight:900; color:#059669;">Miễn phí (0đ)</span>`
          : `<div style="display:flex; align-items:baseline; gap:8px; flex-wrap:wrap;">
               <span style="font-size:18px; font-weight:900; color:#0f172a;">${_fmtVnd(c.price)}</span>
               ${c.original_price > c.price ? `<span style="font-size:12.5px; color:#94a3b8; text-decoration:line-through;">${_fmtVnd(c.original_price)}</span>` : ''}
               ${c.discount_percent > 0 ? `<span style="font-size:11px; font-weight:800; color:#dc2626; background:#fef2f2; padding:2px 6px; border-radius:6px;">-${c.discount_percent}%</span>` : ''}
             </div>`;

        let actionBtn = '';
        if (isPlatform && (isFree || c.is_enrolled)) {
          actionBtn = `<button type="button" onclick="aiMktEnterPlatformCourse(${c.id})" style="flex:1.25; background:#059669; color:#ffffff; border:none; padding:10px 12px; border-radius:10px; font-size:13px; font-weight:800; cursor:pointer;">▶ Vào học ngay</button>`;
        } else if (!isPlatform && c.is_enrolled) {
          actionBtn = `<a href="${_esc(_safeUrl(c.course_url))}" target="_blank" rel="noopener noreferrer" style="flex:1.25; text-align:center; text-decoration:none; background:#059669; color:#ffffff; padding:10px 12px; border-radius:10px; font-size:13px; font-weight:800;">🔗 Vào khóa học ↗</a>`;
        } else {
          actionBtn = `<button type="button" onclick="aiMktOpenOrderModal(${c.id})" style="flex:1.25; background:#0fa39e; color:#ffffff; border:none; padding:10px 12px; border-radius:10px; font-size:13px; font-weight:800; cursor:pointer;">${isFree ? 'Đăng ký học (0đ)' : '🛒 Mua khóa học'}</button>`;
        }

        const deliveryNote = isPlatform
          ? `<div style="font-size:11.5px; color:#0f766e; font-weight:700;">💻 Phòng học tương tác + Lab AI + Quiz</div>`
          : `<div style="font-size:11.5px; color:#475569; font-weight:600;">🔗 Nhận link vào khóa học ngay sau khi đăng ký</div>`;

        const skillsPreview = (c.skills || []).slice(0, 3);

        return `
          <div class="ai-mkt-card" style="${isPlatform ? 'border-top:3px solid #10b981;' : 'border-top:3px solid #3b82f6;'}">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                <span class="ai-mkt-badge" style="${badgeStyle}">${_esc(badgeText)}</span>
                <span style="font-size:11.5px; font-weight:700; color:#334155; background:#f8fafc; border:1px solid #e2e8f0; padding:3px 9px; border-radius:9999px;">${_esc(c.category)}</span>
              </div>

              <h3 onclick="openCourseDetailModal(${c.id})" style="margin:0 0 8px; font-size:16.5px; font-weight:800; color:#0f172a; line-height:1.38; cursor:pointer;">
                ${_esc(c.title)}
              </h3>

              <p style="margin:0 0 12px; font-size:13px; color:#64748b; line-height:1.5; min-height:38px;">
                ${_esc(c.subtitle || c.description || '')}
              </p>

              <div style="display:flex; flex-direction:column; gap:5px; font-size:12.5px; color:#475569; margin-bottom:10px;">
                <div>🏫 <strong>${_esc(c.seller_name)}</strong> · 👨‍🏫 ${_esc(c.instructor || c.seller_name)}</div>
                <div>⏱ ${_esc(c.duration)} · 📊 ${_esc(c.level)} · ⭐ ${c.rating} (${c.enroll_count} HV)</div>
                ${deliveryNote}
              </div>

              ${skillsPreview.length ? `
                <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:14px;">
                  ${skillsPreview.map((s) => `<span style="background:#f8fafc; border:1px solid #e2e8f0; color:#334155; font-size:11px; font-weight:600; padding:2px 8px; border-radius:6px;">${_esc(s)}</span>`).join('')}
                </div>` : ''}
            </div>

            <div style="padding-top:12px; border-top:1px solid #f1f5f9;">
              <div style="margin-bottom:12px;">${priceHtml}</div>
              <div style="display:flex; gap:8px;">
                <button type="button" onclick="openCourseDetailModal(${c.id})" style="flex:1; background:#f8fafc; color:#0f172a; border:1px solid #cbd5e1; padding:10px 12px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer;">Xem chi tiết</button>
                ${actionBtn}
              </div>
            </div>
          </div>`;
      })
      .join('');
  }

  async function openCourseDetailModal(idOrSlug) {
    const resolved = ALIAS_SLUGS[String(idOrSlug)] || idOrSlug;
    const modal = document.getElementById('aiMktDetailModal');
    if (!modal) return;

    try {
      const c = await _apiFetch(`/api/courses/marketplace/${encodeURIComponent(resolved)}`);
      state.activeDetailCourse = c;
      if (c.course_source === 'platform') _syncCourseToClassroomRegistry(c);

      const isPlatform = c.course_source === 'platform';
      const isFree = Number(c.price || 0) <= 0;

      const tagsEl = document.getElementById('aiMktDetailTags');
      const titleEl = document.getElementById('aiMktDetailTitle');
      const subEl = document.getElementById('aiMktDetailSubtitle');
      const descEl = document.getElementById('aiMktDetailDesc');
      const outEl = document.getElementById('aiMktDetailOutcomes');
      const stEl = document.getElementById('aiMktDetailSkillsTools');
      const sylEl = document.getElementById('aiMktDetailSyllabus');
      const priceEl = document.getElementById('aiMktDetailPriceBox');
      const actEl = document.getElementById('aiMktDetailActions');
      const metaEl = document.getElementById('aiMktDetailMetaCard');

      if (tagsEl) {
        tagsEl.innerHTML = `
          <span style="background:rgba(20,184,166,0.22); color:#99f6e4; border:1px solid rgba(94,234,212,0.4); padding:3px 10px; border-radius:9999px; font-size:11.5px; font-weight:800;">${isPlatform ? '🎓 Khóa tự thiết kế trên Web' : '🏫 Khóa đối tác / Người bán'}</span>
          <span style="background:rgba(255,255,255,0.14); color:#ffffff; padding:3px 10px; border-radius:9999px; font-size:11.5px; font-weight:700;">${_esc(c.category)} · ${_esc(c.level)}</span>
          <span style="background:rgba(255,255,255,0.14); color:#fde68a; padding:3px 10px; border-radius:9999px; font-size:11.5px; font-weight:700;">⭐ ${c.rating} · ${c.enroll_count} học viên</span>`;
      }
      if (titleEl) titleEl.textContent = c.title || '';
      if (subEl) subEl.textContent = c.subtitle || '';
      if (descEl) descEl.textContent = c.description || c.subtitle || '';

      if (outEl) {
        const outs = Array.isArray(c.outcomes) && c.outcomes.length
          ? c.outcomes
          : ['Áp dụng thực chiến vào công việc ngay sau khi học'];
        outEl.innerHTML = outs.map((o) => `<li>${_esc(o)}</li>`).join('');
      }

      if (stEl) {
        const chips = [
          ...(c.skills || []).map((s) => `<span style="background:#f0fdfa; color:#0f766e; border:1px solid #99f6e4; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:700;">Kỹ năng: ${_esc(s)}</span>`),
          ...(c.tools || []).map((t) => `<span style="background:#f8fafc; color:#334155; border:1px solid #cbd5e1; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:600;">Công cụ: ${_esc(t)}</span>`),
        ];
        stEl.innerHTML = chips.join('') || '<span style="color:#64748b; font-size:12.5px;">Đang cập nhật.</span>';
      }

      if (sylEl) {
        const syl = Array.isArray(c.syllabus) ? c.syllabus : [];
        sylEl.innerHTML = syl.length
          ? syl
              .map((mod, idx) => {
                const subLessons = Array.isArray(mod.lectures) && mod.lectures.length
                  ? mod.lectures
                  : (mod.lessons || []);
                return `
                  <div class="ai-mkt-syllabus-item">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                      <strong style="font-size:13.5px; color:#0f172a;">${_esc(mod.title || `Phần ${idx + 1}`)}</strong>
                      ${mod.duration ? `<span style="font-size:11.5px; font-weight:700; color:#0f766e;">${_esc(mod.duration)}</span>` : ''}
                    </div>
                    ${subLessons.length ? `<ul style="margin:0; padding-left:18px; font-size:12.5px; color:#475569; line-height:1.5;">${subLessons.map((l) => `<li>${_esc(l)}</li>`).join('')}</ul>` : ''}
                    ${mod.lab ? `<div style="margin-top:6px; font-size:12px; font-weight:700; color:#0f766e;">💻 ${_esc(mod.lab)}</div>` : ''}
                  </div>`;
              })
              .join('')
          : '<div style="font-size:13px; color:#64748b;">Giảng viên cung cấp tài liệu và lộ trình học chi tiết.</div>';
      }

      if (priceEl) {
        priceEl.innerHTML = isFree
          ? `<div style="font-size:26px; font-weight:900; color:#059669;">Miễn phí (0đ)</div>
             <div style="font-size:12px; color:#047857; margin-top:2px;">${isPlatform ? 'Mở ngay Phòng học Tương tác + Lab + Quiz trên Web' : 'Mở khóa truy cập ngay sau khi đăng ký'}</div>`
          : `<div style="display:flex; align-items:baseline; gap:10px; flex-wrap:wrap;">
               <span style="font-size:26px; font-weight:900; color:#0f172a;">${_fmtVnd(c.price)}</span>
               ${c.original_price > c.price ? `<span style="font-size:14px; color:#94a3b8; text-decoration:line-through;">${_fmtVnd(c.original_price)}</span>` : ''}
             </div>
             ${!isPlatform ? '<div style="font-size:12px; color:#0f766e; margin-top:4px;">🔗 Link đi vào khóa học của Người bán được cấp ngay khi mua thành công</div>' : ''}`;
      }

      if (actEl) {
        const uid = Number(window.currentUser?.id || window.currentUser?.user_id || 0);
        const canEdit = _isAdmin() || (_isSellerOrAdmin() && uid > 0 && uid === Number(c.seller_id));

        let primaryBtn = '';
        if (isPlatform && (isFree || c.is_enrolled)) {
          primaryBtn = `<button type="button" onclick="aiMktEnterPlatformCourse(${c.id})" style="width:100%; background:#059669; color:#ffffff; border:none; padding:12px 16px; border-radius:11px; font-size:14px; font-weight:800; cursor:pointer;">▶ Vào Phòng Học Tương Tác Ngay</button>`;
        } else if (!isPlatform && c.is_enrolled) {
          primaryBtn = `<a href="${_esc(_safeUrl(c.course_url))}" target="_blank" rel="noopener noreferrer" style="display:block; text-align:center; background:#059669; color:#ffffff; text-decoration:none; padding:12px 16px; border-radius:11px; font-size:14px; font-weight:800;">✓ Đã mua · Mở link khóa học ngay ↗</a>`;
        } else {
          primaryBtn = `<button type="button" onclick="aiMktCloseDetailModal(); aiMktOpenOrderModal(${c.id});" style="width:100%; background:#0fa39e; color:#ffffff; border:none; padding:12px 16px; border-radius:11px; font-size:14px; font-weight:800; cursor:pointer;">${isFree ? 'Đăng ký học miễn phí ngay' : '🛒 Mua khóa học · Nhận link truy cập'}</button>`;
        }

        actEl.innerHTML =
          primaryBtn +
          (canEdit
            ? `<button type="button" onclick="aiMktCloseDetailModal(); aiMktOpenEditor(${c.id}, '${_isAdmin() ? 'admin' : 'seller'}');" style="width:100%; background:#f8fafc; color:#0f172a; border:1px solid #cbd5e1; padding:9px 14px; border-radius:10px; font-size:12.5px; font-weight:700; cursor:pointer;">✏️ Chỉnh sửa khóa học này</button>`
            : '');
      }

      if (metaEl) {
        metaEl.innerHTML = `
          <div><strong>${isPlatform ? '🎓 Nền tảng:' : '🏫 Người bán:'}</strong> ${_esc(c.seller_name)}</div>
          <div><strong>👨‍🏫 Giảng viên:</strong> ${_esc(c.instructor || c.seller_name)}</div>
          <div><strong>📞 Liên hệ hỗ trợ:</strong> ${_esc(c.seller_contact || 'Qua kênh hỗ trợ học viên')}</div>
          <div><strong>⏱ Thời lượng:</strong> ${_esc(c.duration)}</div>
          <div><strong>💻 Hình thức:</strong> ${_esc(c.format)}</div>
          <div><strong>👁 Lượt xem:</strong> ${Number(c.view_count || 0).toLocaleString('vi-VN')} lượt</div>`;
      }

      modal.style.display = 'flex';
    } catch (err) {
      alert('Không thể mở chi tiết khóa học: ' + err.message);
    }
  }

  function aiMktCloseDetailModal() {
    const modal = document.getElementById('aiMktDetailModal');
    if (modal) modal.style.display = 'none';
  }

  async function aiMktOpenOrderModal(idOrSlug) {
    const resolved = ALIAS_SLUGS[String(idOrSlug)] || idOrSlug;
    let c = state.courses.find((x) => Number(x.id) === Number(resolved) || x.slug === resolved);
    if (!c) {
      try {
        c = await _apiFetch(`/api/courses/marketplace/${encodeURIComponent(resolved)}`);
      } catch (err) {
        alert('Không tìm thấy khóa học: ' + err.message);
        return;
      }
    }
    state.activeOrderCourse = c;

    const isFree = Number(c.price || 0) <= 0;
    const summaryEl = document.getElementById('aiMktOrderSummaryBox');
    const headingEl = document.getElementById('aiMktOrderHeading');
    const payGroup = document.getElementById('aiMktOrderPaymentGroup');
    const formWrap = document.getElementById('aiMktOrderFormWrap');
    const successBox = document.getElementById('aiMktOrderSuccessBox');
    const submitBtn = document.getElementById('aiMktOrderSubmitBtn');

    if (headingEl) headingEl.textContent = isFree ? 'Đăng Ký Khóa Học Miễn Phí' : 'Thanh Toán & Nhận Link Khóa Học';
    if (summaryEl) {
      summaryEl.innerHTML = `
        <div style="font-weight:800; font-size:14.5px; color:#0f172a; margin-bottom:4px;">${_esc(c.title)}</div>
        <div style="font-size:12.5px; color:#475569;">Đơn vị bán: <strong>${_esc(c.seller_name)}</strong> · Thời lượng: ${_esc(c.duration)}</div>
        <div style="margin-top:8px; font-size:16px; font-weight:900; color:${isFree ? '#059669' : '#0f172a'};">
          Học phí: ${_fmtVnd(c.price)}
        </div>`;
    }
    if (payGroup) payGroup.style.display = isFree ? 'none' : 'block';
    if (formWrap) formWrap.style.display = 'flex';
    if (successBox) successBox.style.display = 'none';
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = isFree ? 'Xác Nhận Đăng Ký (0đ)' : `Thanh Toán ${_fmtVnd(c.price)}`;
    }

    const nameInput = document.getElementById('aiMktOrderName');
    const emailInput = document.getElementById('aiMktOrderEmail');
    const u = window.currentUser;
    if (u && !u.is_guest) {
      if (nameInput && !nameInput.value) nameInput.value = u.full_name || u.display_name || '';
      if (emailInput && !emailInput.value) emailInput.value = u.email || '';
    }

    const modal = document.getElementById('aiMktOrderModal');
    if (modal) modal.style.display = 'flex';
  }

  function aiMktCloseOrderModal() {
    const modal = document.getElementById('aiMktOrderModal');
    if (modal) modal.style.display = 'none';
  }

  async function aiMktSubmitOrder() {
    const c = state.activeOrderCourse;
    if (!c) return;

    const name = (document.getElementById('aiMktOrderName')?.value || '').trim();
    const email = (document.getElementById('aiMktOrderEmail')?.value || '').trim();
    const phone = (document.getElementById('aiMktOrderPhone')?.value || '').trim();
    const note = (document.getElementById('aiMktOrderNote')?.value || '').trim();
    const method =
      Number(c.price || 0) <= 0
        ? 'free_enroll'
        : document.getElementById('aiMktOrderPaymentMethod')?.value || 'platform_checkout';

    if (name.length < 2) {
      alert('Vui lòng nhập họ và tên học viên.');
      return;
    }
    if (!email.includes('@')) {
      alert('Vui lòng nhập email hợp lệ để nhận thông tin khóa học.');
      return;
    }

    const btn = document.getElementById('aiMktOrderSubmitBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';
    }

    try {
      const order = await _apiFetch(`/api/courses/marketplace/${c.id}/orders`, {
        method: 'POST',
        body: JSON.stringify({
          buyer_name: name,
          buyer_email: email,
          buyer_phone: phone,
          buyer_note: note,
          payment_method: method,
        }),
      });

      const formWrap = document.getElementById('aiMktOrderFormWrap');
      const successBox = document.getElementById('aiMktOrderSuccessBox');
      const detailsEl = document.getElementById('aiMktOrderSuccessDetails');
      const openLinkEl = document.getElementById('aiMktOrderOpenUrl');

      if (formWrap) formWrap.style.display = 'none';
      if (successBox) successBox.style.display = 'block';
      if (detailsEl) {
        detailsEl.innerHTML = `
          <div>• Mã đơn hàng: <strong>${_esc(order.order_code)}</strong></div>
          <div>• Khóa học: <strong>${_esc(order.course_title)}</strong></div>
          <div>• Số tiền đã thanh toán: <strong>${_fmtVnd(order.gross_amount)}</strong></div>
          <div>• Liên hệ người bán hỗ trợ: <strong>${_esc(order.seller_contact || order.seller_name)}</strong></div>`;
      }
      if (openLinkEl) {
        if (c.course_source === 'platform') {
          openLinkEl.href = '#';
          openLinkEl.removeAttribute('target');
          openLinkEl.textContent = '▶ Vào Phòng Học Ngay';
          openLinkEl.onclick = (e) => {
            e.preventDefault();
            aiMktCloseOrderModal();
            aiMktEnterPlatformCourse(c.id);
          };
        } else {
          openLinkEl.href = _safeUrl(order.course_url || c.course_url);
          openLinkEl.target = '_blank';
          openLinkEl.textContent = '🔗 Mở Link Vào Khóa Học Ngay ↗';
          openLinkEl.onclick = null;
        }
      }

      state.enrolledIds.add(Number(c.id));
      aiMktLoadMarketplace();
      aiMktLoadMyOrders();
    } catch (err) {
      if (err.status === 409) {
        alert('Bạn đã đăng ký khóa học này trước đó! Mở mục "Khóa học đã đăng ký" để học ngay.');
        aiMktCloseOrderModal();
        aiMktSwitchMode('my-courses');
        return;
      }
      alert('Không thể tạo đơn đăng ký: ' + err.message);
      if (btn) {
        btn.disabled = false;
        btn.textContent = Number(c.price || 0) <= 0 ? 'Xác Nhận Đăng Ký (0đ)' : `Thanh Toán ${_fmtVnd(c.price)}`;
      }
    }
  }

  async function aiMktLoadMyOrders() {
    const container = document.getElementById('aiMktMyCoursesList');
    if (!container) return;

    if (_getRole() === 'guest') {
      container.innerHTML = `
        <div style="text-align:center; padding:32px 20px; background:#f8fafc; border-radius:14px; border:1px solid #e2e8f0;">
          <div style="font-size:32px; margin-bottom:8px;">🔐</div>
          <div style="font-size:15px; font-weight:800; color:#0f172a; margin-bottom:6px;">Đăng nhập để quản lý khóa học đã mua</div>
          <div style="font-size:13px; color:#64748b; margin-bottom:16px;">Bạn vẫn có thể học thử các khóa Miễn phí Tự Thiết Kế trên Web mà không cần đăng nhập.</div>
          <button type="button" onclick="openAuthModal('login')" style="background:#0f172a; color:#ffffff; border:none; padding:10px 20px; border-radius:10px; font-size:13px; font-weight:800; cursor:pointer;">Đăng nhập ngay</button>
        </div>`;
      return;
    }

    try {
      const data = await _apiFetch('/api/courses/orders/my');
      state.myOrders = Array.isArray(data.items) ? data.items : [];
      state.enrolledIds = new Set(state.myOrders.map((o) => Number(o.course_id)));

      const enrBadge = document.getElementById('aiMktEnrolledBadge');
      if (enrBadge) enrBadge.textContent = String(state.myOrders.length);

      if (!state.myOrders.length) {
        container.innerHTML = `
          <div style="text-align:center; padding:32px 20px; background:#f8fafc; border-radius:14px; border:1px solid #e2e8f0;">
            <div style="font-size:15px; font-weight:800; color:#0f172a; margin-bottom:6px;">Bạn chưa đăng ký khóa học AI nào</div>
            <div style="font-size:13px; color:#64748b; margin-bottom:16px;">Hãy chọn khóa Miễn phí tự học trên web hoặc khóa chuyên sâu từ Người bán ngay!</div>
            <button type="button" onclick="aiMktSwitchMode('explore')" style="background:#0fa39e; color:#ffffff; border:none; padding:10px 20px; border-radius:10px; font-size:13px; font-weight:800; cursor:pointer;">Khám phá khóa học ngay</button>
          </div>`;
        return;
      }

      container.innerHTML = `
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(310px, 1fr)); gap:16px;">
          ${state.myOrders
            .map((o) => {
              const matched = state.courses.find((x) => Number(x.id) === Number(o.course_id));
              const isPlat = matched && matched.course_source === 'platform';
              const accessBtn = isPlat
                ? `<button type="button" onclick="aiMktEnterPlatformCourse(${o.course_id})" style="flex:1.4; background:#059669; color:#ffffff; border:none; padding:9px 12px; border-radius:9px; font-size:12.5px; font-weight:800; cursor:pointer;">▶ Vào phòng học trên Web</button>`
                : `<a href="${_esc(_safeUrl(o.course_url))}" target="_blank" rel="noopener noreferrer" style="flex:1.4; text-align:center; background:#059669; color:#ffffff; text-decoration:none; padding:9px 12px; border-radius:9px; font-size:12.5px; font-weight:800;">🔗 Mở link học ngay ↗</a>`;

              return `
                <div style="border:1px solid #e2e8f0; border-radius:14px; padding:18px; background:#ffffff; display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
                  <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                      <span style="font-size:11.5px; font-weight:800; color:#0f766e; background:#f0fdfa; padding:3px 9px; border-radius:9999px;">${_esc(o.order_code)}</span>
                      <span style="font-size:12px; color:#64748b;">${_fmtDate(o.created_at)}</span>
                    </div>
                    <h4 style="margin:0 0 6px; font-size:15.5px; font-weight:800; color:#0f172a; line-height:1.4;">${_esc(o.course_title)}</h4>
                    <div style="font-size:12.5px; color:#475569; line-height:1.5;">
                      <div>Đơn vị cung cấp: <strong>${_esc(o.seller_name)}</strong></div>
                      <div>Liên hệ hỗ trợ: ${_esc(o.seller_contact || '—')}</div>
                      <div>Học phí: <strong>${_fmtVnd(o.gross_amount)}</strong></div>
                    </div>
                  </div>
                  <div style="display:flex; gap:8px;">
                    <button type="button" onclick="openCourseDetailModal(${o.course_id})" style="flex:1; background:#f8fafc; color:#0f172a; border:1px solid #cbd5e1; padding:9px 12px; border-radius:9px; font-size:12.5px; font-weight:700; cursor:pointer;">Xem đề cương</button>
                    ${accessBtn}
                  </div>
                </div>`;
            })
            .join('')}
        </div>`;
    } catch (err) {
      container.innerHTML = `<div style="color:#be123c; padding:16px;">Lỗi tải khóa học của bạn: ${_esc(err.message)}</div>`;
    }
  }

  // ══════════════════════════════════════════════════════════════════════
  // SELLER CONSOLE (/provider) — Paid External-Link Courses
  // ══════════════════════════════════════════════════════════════════════

  function aiMktOpenSellerRegister() {
    if (typeof window.openAuthModal === 'function') {
      window.openAuthModal('register', 'course_provider');
      setTimeout(() => {
        const sel = document.getElementById('regRole');
        if (sel) {
          sel.value = 'course_provider';
          if (typeof window.toggleRegCompanyInput === 'function') window.toggleRegCompanyInput();
        }
      }, 60);
    }
  }

  function aiMktSwitchSellerTab(tab) {
    state.sellerSubTab = tab;
    const cBtn = document.getElementById('aiMktSellerSubTab_courses');
    const oBtn = document.getElementById('aiMktSellerSubTab_orders');
    const cPan = document.getElementById('aiMktSellerCoursesPanel');
    const oPan = document.getElementById('aiMktSellerOrdersPanel');

    if (cBtn) {
      cBtn.style.background = tab === 'courses' ? '#0f172a' : '#f8fafc';
      cBtn.style.color = tab === 'courses' ? '#ffffff' : '#475569';
    }
    if (oBtn) {
      oBtn.style.background = tab === 'orders' ? '#0f172a' : '#f8fafc';
      oBtn.style.color = tab === 'orders' ? '#ffffff' : '#475569';
    }
    if (cPan) cPan.style.display = tab === 'courses' ? 'block' : 'none';
    if (oPan) oPan.style.display = tab === 'orders' ? 'block' : 'none';
  }

  async function aiMktLoadSellerDashboard() {
    const guard = document.getElementById('aiMktSellerGuard');
    const workspace = document.getElementById('aiMktSellerWorkspace');
    if (!guard || !workspace) return;

    if (!_isSellerOrAdmin()) {
      guard.style.display = 'block';
      workspace.style.display = 'none';
      return;
    }

    guard.style.display = 'none';
    workspace.style.display = 'block';

    try {
      const data = await _apiFetch('/api/courses/seller/dashboard');
      state.sellerDashboard = data;
      const s = data.stats || {};

      const pill = document.getElementById('aiMktSellerCommissionPill');
      if (pill) pill.textContent = `Hoa hồng sàn mặc định: ${data.default_commission_rate}%`;

      const kpiWrap = document.getElementById('aiMktSellerKpis');
      if (kpiWrap) {
        kpiWrap.innerHTML = `
          <div class="ai-mkt-kpi">
            <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Khóa học của bạn</div>
            <div style="font-size:23px; font-weight:900; color:#0f172a; margin-top:4px;">${s.total_courses || 0}</div>
            <div style="font-size:11.5px; color:#475569; margin-top:2px;">Đang mở bán: ${s.published_courses || 0} · Nháp/Dừng: ${(s.draft_courses || 0) + (s.paused_courses || 0)}</div>
          </div>
          <div class="ai-mkt-kpi">
            <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Lượt học &amp; Đơn hàng</div>
            <div style="font-size:23px; font-weight:900; color:#2563eb; margin-top:4px;">${s.total_orders || 0} đơn</div>
            <div style="font-size:11.5px; color:#475569; margin-top:2px;">Tổng học viên: ${s.total_enrollments || 0}</div>
          </div>
          <div class="ai-mkt-kpi">
            <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Doanh thu gộp (GMV)</div>
            <div style="font-size:23px; font-weight:900; color:#0f172a; margin-top:4px;">${_fmtVndPlain(s.gross_revenue)}</div>
            <div style="font-size:11.5px; color:#475569; margin-top:2px;">Trước khi trừ hoa hồng</div>
          </div>
          <div class="ai-mkt-kpi">
            <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Hoa hồng sàn</div>
            <div style="font-size:23px; font-weight:900; color:#d97706; margin-top:4px;">-${_fmtVndPlain(s.platform_commission)}</div>
            <div style="font-size:11.5px; color:#475569; margin-top:2px;">Tỷ lệ chuẩn: ${data.default_commission_rate}%</div>
          </div>
          <div class="ai-mkt-kpi" style="background:#ecfdf5; border-color:#a7f3d0;">
            <div style="font-size:11px; font-weight:800; color:#047857; text-transform:uppercase;">Bạn thực nhận (Net)</div>
            <div style="font-size:23px; font-weight:900; color:#047857; margin-top:4px;">${_fmtVndPlain(s.net_revenue)}</div>
            <div style="font-size:11.5px; color:#065f46; margin-top:2px;">Đã đối soát: ${_fmtVndPlain(s.settled_commission)}</div>
          </div>`;
      }

      _renderSellerCoursesTable(data.courses || []);
      _renderSellerOrdersTable(data.orders || []);
    } catch (err) {
      const tbody = document.getElementById('aiMktSellerCoursesBody');
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="7" style="color:#be123c; padding:18px;">Lỗi tải Kênh Người Bán: ${_esc(err.message)}</td></tr>`;
      }
    }
  }

  function _renderSellerCoursesTable(courses) {
    const tbody = document.getElementById('aiMktSellerCoursesBody');
    if (!tbody) return;
    if (!courses.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:28px; color:#64748b;">Bạn chưa đăng khóa học nào. Nhấn <strong>“＋ Đăng Bán Khóa Học Mới”</strong> để đăng khóa có phí và link học!</td></tr>`;
      return;
    }

    tbody.innerHTML = courses
      .map((c) => {
        const nextStatus = c.status === 'published' ? 'paused' : 'published';
        const toggleLabel = c.status === 'published' ? 'Tạm dừng' : 'Mở bán';
        return `
          <tr>
            <td>
              <div style="font-weight:800; color:#0f172a;">${_esc(c.title)}</div>
              <div style="font-size:12px; color:#64748b;">${_esc(c.category)} · ${_esc(c.level)} · 🔗 <a href="${_esc(_safeUrl(c.course_url))}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;">Link khóa học</a></div>
            </td>
            <td style="font-weight:700;">${_fmtVnd(c.price)}</td>
            <td><span style="font-weight:700; color:#0f766e;">${c.effective_commission_rate}%</span></td>
            <td><strong>${c.total_orders || 0}</strong> đơn · ${c.enroll_count || 0} HV</td>
            <td style="font-weight:800; color:#059669;">${_fmtVndPlain(c.seller_net_revenue || 0)}</td>
            <td><span class="ai-mkt-badge ${_esc(c.status)}">${_esc(_statusLabel(c.status))}</span></td>
            <td>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" class="action-btn" onclick="aiMktOpenEditor(${c.id}, 'seller', 'seller')">Sửa</button>
                <button type="button" class="action-btn" onclick="aiMktToggleStatus(${c.id}, '${nextStatus}', 'seller')">${toggleLabel}</button>
                <button type="button" class="action-btn" onclick="openCourseDetailModal(${c.id})">Xem</button>
                <button type="button" class="action-btn danger" onclick="aiMktDeleteCourse(${c.id}, 'seller')">Xóa</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function _renderSellerOrdersTable(orders) {
    const tbody = document.getElementById('aiMktSellerOrdersBody');
    if (!tbody) return;
    if (!orders.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:28px; color:#64748b;">Chưa có học viên mua hoặc đăng ký khóa học của bạn.</td></tr>`;
      return;
    }

    tbody.innerHTML = orders
      .map(
        (o) => `
        <tr>
          <td>
            <div style="font-weight:800; color:#0f172a;">${_esc(o.order_code)}</div>
            <div style="font-size:11.5px; color:#64748b;">${_fmtDate(o.created_at)}</div>
          </td>
          <td style="font-weight:700; color:#0f172a;">${_esc(o.course_title)}</td>
          <td>
            <div style="font-weight:700;">${_esc(o.buyer_name)}</div>
            <div style="font-size:11.5px; color:#64748b;">${_esc(o.buyer_email)}${o.buyer_phone ? ' · ' + _esc(o.buyer_phone) : ''}</div>
          </td>
          <td style="font-weight:700;">${_fmtVnd(o.gross_amount)}</td>
          <td style="color:#d97706; font-weight:700;">-${_fmtVndPlain(o.commission_amount)} (${o.commission_rate}%)</td>
          <td style="color:#059669; font-weight:800;">${_fmtVndPlain(o.seller_net_amount)}</td>
          <td><span class="ai-mkt-badge ${o.commission_settled ? 'settled' : 'unsettled'}">${o.commission_settled ? 'Đã đối soát' : 'Chờ đối soát'}</span></td>
        </tr>`
      )
      .join('');
  }

  // ══════════════════════════════════════════════════════════════════════
  // ADMIN CONSOLE (/admin -> #adminCourseStudio)
  // ══════════════════════════════════════════════════════════════════════

  function adminSwitchCsTab(tab) {
    state.adminSubTab = tab || 'courses';
    ['courses', 'orders', 'sellers'].forEach((name) => {
      const btn = document.getElementById(`adminCsTabBtn_${name}`);
      const panel = document.getElementById(`adminCsPanel_${name}`);
      const active = state.adminSubTab === name;
      if (btn) {
        btn.style.background = active ? '#0f172a' : '#f8fafc';
        btn.style.color = active ? '#ffffff' : '#475569';
      }
      if (panel) panel.style.display = active ? 'block' : 'none';
    });
  }

  async function renderAdminCourseStudio() {
    const coursesTbody = document.getElementById('adminCoursesTableBody');
    if (!coursesTbody) return;
    if (!_isAdmin()) {
      coursesTbody.innerHTML = '<tr><td colspan="7" style="color:#64748b; padding:18px;">Vui lòng đăng nhập với vai trò Admin để quản lý đồng bộ Sàn Khóa Học.</td></tr>';
      return;
    }

    const q = (document.getElementById('adminCsSearchInput')?.value || '').trim();
    const sourceFilter = document.getElementById('adminCsSourceFilter')?.value || 'all';
    const sellerId = document.getElementById('adminCsSellerFilter')?.value || '';
    const statusFilter = document.getElementById('adminCsStatusFilter')?.value || 'all';

    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (sourceFilter !== 'all') params.set('course_source', sourceFilter);
    if (sellerId) params.set('seller_id', sellerId);
    if (statusFilter !== 'all') params.set('status', statusFilter);

    try {
      const data = await _apiFetch(`/api/courses/admin/overview?${params.toString()}`);
      state.adminOverview = data;
      const s = data.stats || {};

      const setTxt = (id, txt) => {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
      };

      setTxt('adminCsKpiTotal', String(s.total_courses || 0));
      setTxt('adminCsKpiBreakdown', `Tự thiết kế: ${s.platform_courses || 0} · Người bán: ${s.seller_courses || 0}`);
      setTxt('adminCsKpiSellers', String(s.active_sellers || 0));
      setTxt('adminCsKpiOrders', String(s.total_orders || 0));
      setTxt('adminCsKpiGross', `GMV: ${_fmtVndPlain(s.total_gross)}`);
      setTxt('adminCsKpiCommission', _fmtVndPlain(s.total_commission));
      setTxt('adminCsKpiCommSplit', `Đã đối soát: ${_fmtVndPlain(s.settled_commission)} · Chờ: ${_fmtVndPlain(s.unsettled_commission)}`);
      setTxt('adminCsKpiSellerNet', _fmtVndPlain(s.total_seller_net));
      setTxt('adminCsCountLabel', `Hiển thị ${(data.courses || []).length} khóa học`);

      const commInput = document.getElementById('adminDefaultCommRate');
      if (commInput && document.activeElement !== commInput) {
        commInput.value = String(data.default_commission_rate ?? 15);
      }

      const sellerSelect = document.getElementById('adminCsSellerFilter');
      if (sellerSelect) {
        const prev = sellerSelect.value;
        sellerSelect.innerHTML =
          '<option value="">Tất cả Người bán</option>' +
          (data.sellers || [])
            .map((sel) => `<option value="${sel.id}">${_esc(sel.name)} (${sel.course_count} khóa)</option>`)
            .join('');
        sellerSelect.value = prev;
      }

      _renderAdminCoursesTable(data.courses || []);
      _renderAdminOrdersTable(data.orders || []);
      _renderAdminSellerBreakdown(data.seller_breakdown || []);
    } catch (err) {
      coursesTbody.innerHTML = `<tr><td colspan="7" style="color:#be123c; padding:18px;">Lỗi đồng bộ dữ liệu Admin: ${_esc(err.message)}</td></tr>`;
    }
  }

  function _renderAdminCoursesTable(courses) {
    const tbody = document.getElementById('adminCoursesTableBody');
    if (!tbody) return;
    if (!courses.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:26px; color:#64748b;">Không có khóa học nào khớp bộ lọc.</td></tr>';
      return;
    }

    tbody.innerHTML = courses
      .map((c) => {
        const nextStatus = c.status === 'published' ? 'paused' : 'published';
        const isPlat = c.course_source === 'platform';
        const hasCustomComm = c.commission_rate !== null && c.commission_rate !== undefined;
        return `
          <tr>
            <td>
              <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:2px;">
                <span class="ai-mkt-badge" style="${isPlat ? 'background:#ecfdf5; color:#047857;' : 'background:#eff6ff; color:#1d4ed8;'}">${isPlat ? '🎓 Tự thiết kế (Web)' : '🏫 Người bán (Link)'}</span>
              </div>
              <div style="font-weight:800; color:#0f172a;">${c.is_featured ? '⭐ ' : ''}${_esc(c.title)}</div>
              <div style="font-size:11.5px; color:#64748b;">${_esc(c.category)} · ${_esc(c.level)} · ${_esc(c.duration)}</div>
            </td>
            <td>
              <div style="font-weight:700; color:#0f172a;">${_esc(c.seller_name)}</div>
              <div style="font-size:11px; color:#64748b;">${_esc(c.instructor || '')}</div>
            </td>
            <td style="font-weight:700;">${_fmtVnd(c.price)}</td>
            <td>
              <span style="font-weight:800; color:#0f766e;">${isPlat && Number(c.price || 0) <= 0 ? '0% (Miễn phí)' : c.effective_commission_rate + '%'}</span>
              <div style="font-size:11px; color:#64748b;">${hasCustomComm ? 'Tùy chỉnh riêng' : 'Mặc định sàn'}</div>
            </td>
            <td>
              <div><strong>${c.total_orders || 0}</strong> đơn (${_fmtVndPlain(c.gross_revenue || 0)})</div>
              <div style="font-size:11px; color:#059669; font-weight:700;">Hoa hồng: ${_fmtVndPlain(c.commission_amount || 0)}</div>
            </td>
            <td><span class="ai-mkt-badge ${_esc(c.status)}">${_esc(_statusLabel(c.status))}</span></td>
            <td>
              <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <button type="button" class="action-btn" onclick="aiMktOpenEditor(${c.id}, 'admin')">Sửa</button>
                <button type="button" class="action-btn" onclick="aiMktToggleFeatured(${c.id}, ${!c.is_featured})">${c.is_featured ? 'Bỏ ⭐' : 'Đặt ⭐'}</button>
                <button type="button" class="action-btn" onclick="aiMktToggleStatus(${c.id}, '${nextStatus}', 'admin')">${c.status === 'published' ? 'Ẩn' : 'Mở bán'}</button>
                <button type="button" class="action-btn danger" onclick="aiMktDeleteCourse(${c.id}, 'admin')">Xóa</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function _renderAdminOrdersTable(orders) {
    const tbody = document.getElementById('adminOrdersTableBody');
    if (!tbody) return;
    if (!orders.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:26px; color:#64748b;">Chưa có đơn hàng nào trên hệ thống.</td></tr>';
      return;
    }

    tbody.innerHTML = orders
      .map(
        (o) => `
        <tr>
          <td>
            <div style="font-weight:800; color:#0f172a;">${_esc(o.order_code)}</div>
            <div style="font-size:11.5px; color:#64748b;">${_fmtDate(o.created_at)}</div>
          </td>
          <td>
            <div style="font-weight:700; color:#0f172a;">${_esc(o.course_title)}</div>
            <div style="font-size:11.5px; color:#64748b;">Người bán: ${_esc(o.seller_name)}</div>
          </td>
          <td>
            <div style="font-weight:700;">${_esc(o.buyer_name)}</div>
            <div style="font-size:11.5px; color:#64748b;">${_esc(o.buyer_email)}</div>
          </td>
          <td style="font-weight:700;">${_fmtVnd(o.gross_amount)}</td>
          <td style="font-weight:800; color:#047857;">+${_fmtVndPlain(o.commission_amount)} (${o.commission_rate}%)</td>
          <td style="font-weight:700;">${_fmtVndPlain(o.seller_net_amount)}</td>
          <td>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span class="ai-mkt-badge ${o.commission_settled ? 'settled' : 'unsettled'}">${o.commission_settled ? 'Đã đối soát' : 'Chờ đối soát'}</span>
              <button type="button" class="action-btn" onclick="aiMktAdminToggleSettle(${o.id}, ${!o.commission_settled})">${o.commission_settled ? 'Hoàn tác' : 'Xác nhận'}</button>
            </div>
          </td>
        </tr>`
      )
      .join('');
  }

  function _renderAdminSellerBreakdown(rows) {
    const tbody = document.getElementById('adminSellerBreakdownBody');
    if (!tbody) return;
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:26px; color:#64748b;">Chưa có dữ liệu người bán.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td style="font-weight:800; color:#0f172a;">${_esc(r.seller_name)}</td>
          <td>${r.course_count || 0} khóa</td>
          <td>${r.orders || 0} đơn</td>
          <td style="font-weight:700;">${_fmtVndPlain(r.gross_revenue)}</td>
          <td style="font-weight:800; color:#047857;">+${_fmtVndPlain(r.commission_amount)}</td>
          <td style="font-weight:700;">${_fmtVndPlain(r.seller_net_revenue)}</td>
          <td style="font-weight:700; color:#d97706;">${_fmtVndPlain(r.unsettled_commission)}</td>
        </tr>`
      )
      .join('');
  }

  async function aiMktAdminSaveCommissionRate() {
    const rate = parseFloat(document.getElementById('adminDefaultCommRate')?.value || '15');
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
      alert('Tỷ lệ hoa hồng hợp lệ từ 0% đến 50%.');
      return;
    }
    try {
      const res = await _apiFetch('/api/courses/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ default_commission_rate: rate }),
      });
      alert(res.message || 'Đã cập nhật tỷ lệ hoa hồng.');
      renderAdminCourseStudio();
    } catch (err) {
      alert('Không thể lưu cấu hình: ' + err.message);
    }
  }

  async function aiMktAdminToggleSettle(orderId, settled) {
    try {
      await _apiFetch(`/api/courses/admin/orders/${orderId}/settle`, {
        method: 'PUT',
        body: JSON.stringify({ commission_settled: Boolean(settled) }),
      });
      renderAdminCourseStudio();
    } catch (err) {
      alert('Không thể cập nhật trạng thái đối soát: ' + err.message);
    }
  }

  // ══════════════════════════════════════════════════════════════════════
  // EDITOR MODAL (SHARED BY SELLER & ADMIN WITH 2-TRACK SUPPORT)
  // ══════════════════════════════════════════════════════════════════════

  function _findCourseInMemory(courseId) {
    const idNum = Number(courseId);
    const lists = [
      state.courses,
      state.sellerDashboard?.courses || [],
      state.adminOverview?.courses || [],
    ];
    for (const lst of lists) {
      const found = lst.find((c) => Number(c.id) === idNum);
      if (found) return found;
    }
    return state.activeDetailCourse && Number(state.activeDetailCourse.id) === idNum
      ? state.activeDetailCourse
      : null;
  }

  function aiMktOnEditorSourceChange() {
    const src = document.getElementById('aiMktEdCourseSource')?.value || 'seller';
    const scope = document.getElementById('aiMktEdScope')?.value || 'seller';
    const isPlat = scope === 'admin' && src === 'platform';

    const quizWrap = document.getElementById('aiMktEdPlatformQuizWrap');
    const urlLabel = document.getElementById('aiMktEdUrlLabel');
    const sellerNameInput = document.getElementById('aiMktEdSellerName');
    const priceInput = document.getElementById('aiMktEdPrice');

    if (quizWrap) quizWrap.style.display = isPlat ? 'block' : 'none';
    if (urlLabel) {
      urlLabel.textContent = isPlat
        ? 'Link tài liệu bổ trợ thêm (không bắt buộc với khóa học trực tiếp trên Web)'
        : 'Link đi vào khóa học của Người bán (http/https) *';
    }
    if (!document.getElementById('aiMktEdId')?.value && isPlat) {
      if (priceInput && !priceInput.value) priceInput.value = '0';
      if (sellerNameInput && !sellerNameInput.value) sellerNameInput.value = 'Skill Lens Lab Academy';
    }
  }

  async function aiMktOpenEditor(courseId, scope, defaultSource) {
    const effectiveScope = scope === 'admin' && _isAdmin() ? 'admin' : 'seller';
    let course = courseId ? _findCourseInMemory(courseId) : null;
    if (courseId && !course) {
      try {
        course = await _apiFetch(`/api/courses/marketplace/${courseId}`);
      } catch (err) {
        alert('Không tải được thông tin khóa học: ' + err.message);
        return;
      }
    }

    const chosenSource = course
      ? course.course_source || 'seller'
      : effectiveScope === 'admin'
      ? defaultSource || 'platform'
      : 'seller';

    document.getElementById('aiMktEdId').value = course ? String(course.id) : '';
    document.getElementById('aiMktEdScope').value = effectiveScope;
    document.getElementById('aiMktEditorTitleHeading').textContent = course
      ? `Chỉnh Sửa Khóa Học: ${course.title}`
      : chosenSource === 'platform'
      ? 'Tự Thiết Kế Khóa Học Mới Trên Web (Mặc định Miễn Phí)'
      : 'Đăng Bán Khóa Học Mới (Có Link Khóa Học)';

    const srcWrap = document.getElementById('aiMktEdCourseSourceWrap');
    const srcSel = document.getElementById('aiMktEdCourseSource');
    if (srcWrap) srcWrap.style.display = effectiveScope === 'admin' ? 'block' : 'none';
    if (srcSel) srcSel.value = chosenSource;

    const u = window.currentUser;
    const defaultSeller =
      chosenSource === 'platform'
        ? 'Skill Lens Lab Academy'
        : (u && (u.company_name || u.full_name || u.email)) || 'Đơn vị đào tạo';
    const defaultContact = (u && u.email) || '';

    document.getElementById('aiMktEdTitle').value = course ? course.title : '';
    document.getElementById('aiMktEdSubtitle').value = course ? course.subtitle || '' : '';
    document.getElementById('aiMktEdCategory').value = course ? course.category || 'AI Cơ Bản' : 'AI Cơ Bản';
    document.getElementById('aiMktEdLevel').value = course ? course.level || 'Cơ bản' : 'Cơ bản';
    document.getElementById('aiMktEdPrice').value = course
      ? String(course.price ?? 0)
      : chosenSource === 'platform'
      ? '0'
      : '490000';
    document.getElementById('aiMktEdOriginalPrice').value = course ? String(course.original_price ?? 0) : '0';
    document.getElementById('aiMktEdDuration').value = course ? course.duration || '10 giờ học' : '10 giờ học';
    document.getElementById('aiMktEdFormat').value = course
      ? course.format || 'Online Video + Thực hành'
      : chosenSource === 'platform'
      ? 'Phòng học tương tác trên Web (Video + Lab AI + Quiz)'
      : 'Online Video + Link khóa học';
    document.getElementById('aiMktEdInstructor').value = course ? course.instructor || '' : defaultSeller;
    document.getElementById('aiMktEdSellerName').value = course ? course.seller_name || '' : defaultSeller;
    document.getElementById('aiMktEdSellerContact').value = course ? course.seller_contact || '' : defaultContact;
    document.getElementById('aiMktEdStatus').value = course ? course.status || 'published' : 'published';
    document.getElementById('aiMktEdUrl').value = course
      ? course.course_url || ''
      : chosenSource === 'platform'
      ? ''
      : 'https://coursera.org';
    document.getElementById('aiMktEdDesc').value = course ? course.description || '' : '';
    document.getElementById('aiMktEdOutcomes').value =
      course && Array.isArray(course.outcomes) ? course.outcomes.join('\n') : '';
    document.getElementById('aiMktEdSkills').value =
      course && Array.isArray(course.skills) ? course.skills.join(', ') : '';
    document.getElementById('aiMktEdTools').value =
      course && Array.isArray(course.tools) ? course.tools.join(', ') : '';

    const sylLines =
      course && Array.isArray(course.syllabus)
        ? course.syllabus
            .map((m) => {
              const ls = Array.isArray(m.lectures) && m.lectures.length ? m.lectures : m.lessons || [];
              return `${m.title || ''} | ${m.duration || ''} | ${ls.join('; ')}${m.lab ? ' | ' + m.lab : ''}`;
            })
            .join('\n')
        : '';
    document.getElementById('aiMktEdSyllabus').value = sylLines;

    const quizEl = document.getElementById('aiMktEdQuiz');
    if (quizEl) {
      quizEl.value =
        course && Array.isArray(course.quiz)
          ? course.quiz
              .map((q) => `${q.q || ''} | ${(q.options || []).join('; ')} | ${q.correct ?? 0} | ${q.explain || ''}`)
              .join('\n')
          : '';
    }

    const adminFields = document.getElementById('aiMktEditorAdminFields');
    const sellerIdWrap = document.getElementById('aiMktEdSellerIdWrap');
    const sellerIdSel = document.getElementById('aiMktEdSellerId');
    if (adminFields) {
      adminFields.style.display = effectiveScope === 'admin' ? 'block' : 'none';
      if (effectiveScope === 'admin') {
        document.getElementById('aiMktEdCommissionRate').value =
          course && course.commission_rate !== null && course.commission_rate !== undefined
            ? String(course.commission_rate)
            : '';
        document.getElementById('aiMktEdFeatured').checked = Boolean(course && course.is_featured);
        if (sellerIdWrap && sellerIdSel) {
          const showOwnerSelect =
            !course &&
            state.adminOverview &&
            Array.isArray(state.adminOverview.sellers) &&
            state.adminOverview.sellers.length > 0;
          sellerIdWrap.style.display = showOwnerSelect ? 'block' : 'none';
          if (showOwnerSelect) {
            sellerIdSel.innerHTML =
              '<option value="">Tài khoản Admin hiện tại (Tự thiết kế)</option>' +
              state.adminOverview.sellers
                .map((s) => `<option value="${s.id}">${_esc(s.name)} (${_esc(s.email)})</option>`)
                .join('');
          }
        }
      }
    }

    aiMktOnEditorSourceChange();
    const modal = document.getElementById('aiMktEditorModal');
    if (modal) modal.style.display = 'flex';
  }

  function aiMktCloseEditorModal() {
    const modal = document.getElementById('aiMktEditorModal');
    if (modal) modal.style.display = 'none';
  }

  function _parseSyllabusLines(raw) {
    return String(raw || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const parts = line.split('|').map((p) => p.trim());
        const title = parts[0] || `Module ${idx + 1}`;
        const duration = parts[1] || '2 giờ';
        const listItems = parts[2]
          ? parts[2].split(';').map((x) => x.trim()).filter(Boolean)
          : [title];
        const lab = parts[3] || `Lab ${idx + 1}: Thực hành ${title}`;
        return {
          module: `Module ${idx + 1}`,
          week: `Phần ${idx + 1}`,
          title,
          duration,
          lessons: listItems,
          lectures: listItems,
          lab,
          deliverable: `Hoàn thành thực hành ${title}`,
        };
      });
  }

  function _parseQuizLines(raw) {
    return String(raw || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('|').map((p) => p.trim());
        const q = parts[0] || 'Câu hỏi';
        const options = parts[1]
          ? parts[1].split(';').map((x) => x.trim()).filter(Boolean)
          : ['A. Đúng', 'B. Sai'];
        const correct = Math.max(0, parseInt(parts[2] || '0', 10) || 0);
        const explain = parts[3] || '';
        return { q, options, correct, explain };
      });
  }

  async function aiMktSubmitEditor() {
    const courseId = (document.getElementById('aiMktEdId')?.value || '').trim();
    const scope = (document.getElementById('aiMktEdScope')?.value || 'seller') === 'admin' ? 'admin' : 'seller';
    const courseSource =
      scope === 'admin'
        ? document.getElementById('aiMktEdCourseSource')?.value || 'platform'
        : 'seller';
    const title = (document.getElementById('aiMktEdTitle')?.value || '').trim();
    const courseUrl = (document.getElementById('aiMktEdUrl')?.value || '').trim();

    if (title.length < 3) {
      alert('Tên khóa học phải có ít nhất 3 ký tự.');
      return;
    }
    if (courseSource === 'seller' && !courseUrl) {
      alert('Khóa học Người bán cần có Link đi vào khóa học (http/https).');
      return;
    }
    if (courseUrl && !/^https?:\/\//i.test(courseUrl)) {
      alert('Link khóa học phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    const splitComma = (val) => String(val || '').split(',').map((s) => s.trim()).filter(Boolean);
    const splitLines = (val) => String(val || '').split('\n').map((s) => s.trim()).filter(Boolean);

    const payload = {
      course_source: courseSource,
      title,
      subtitle: document.getElementById('aiMktEdSubtitle')?.value || '',
      category: document.getElementById('aiMktEdCategory')?.value || 'AI Cơ Bản',
      level: document.getElementById('aiMktEdLevel')?.value || 'Cơ bản',
      price: Math.max(0, parseInt(document.getElementById('aiMktEdPrice')?.value || '0', 10) || 0),
      original_price: Math.max(0, parseInt(document.getElementById('aiMktEdOriginalPrice')?.value || '0', 10) || 0),
      duration: document.getElementById('aiMktEdDuration')?.value || '10 giờ học',
      format: document.getElementById('aiMktEdFormat')?.value || 'Online Video + Thực hành',
      instructor: document.getElementById('aiMktEdInstructor')?.value || '',
      seller_name: document.getElementById('aiMktEdSellerName')?.value || '',
      seller_contact: document.getElementById('aiMktEdSellerContact')?.value || '',
      status: document.getElementById('aiMktEdStatus')?.value || 'published',
      course_url: courseUrl || 'https://coursera.org',
      description: document.getElementById('aiMktEdDesc')?.value || '',
      outcomes: splitLines(document.getElementById('aiMktEdOutcomes')?.value),
      skills: splitComma(document.getElementById('aiMktEdSkills')?.value),
      tools: splitComma(document.getElementById('aiMktEdTools')?.value),
      syllabus: _parseSyllabusLines(document.getElementById('aiMktEdSyllabus')?.value),
    };

    if (scope === 'admin') {
      payload.quiz = _parseQuizLines(document.getElementById('aiMktEdQuiz')?.value);
      const rawComm = (document.getElementById('aiMktEdCommissionRate')?.value || '').trim();
      if (rawComm === '') {
        if (courseId) payload.clear_custom_commission = true;
      } else {
        const parsedRate = parseFloat(rawComm);
        if (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 50) {
          alert('Hoa hồng riêng phải nằm trong khoảng 0% - 50%.');
          return;
        }
        payload.commission_rate = parsedRate;
      }
      payload.is_featured = Boolean(document.getElementById('aiMktEdFeatured')?.checked);
      if (!courseId) {
        const chosenSeller = document.getElementById('aiMktEdSellerId')?.value;
        if (chosenSeller) payload.seller_id = parseInt(chosenSeller, 10);
      }
    }

    const saveBtn = document.getElementById('aiMktEditorSaveBtn');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';
    }

    try {
      const basePath = scope === 'admin' ? '/api/courses/admin/courses' : '/api/courses/seller/courses';
      if (courseId) {
        await _apiFetch(`${basePath}/${courseId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await _apiFetch(basePath, { method: 'POST', body: JSON.stringify(payload) });
      }
      aiMktCloseEditorModal();
      await Promise.all([
        aiMktLoadMarketplace(),
        scope === 'admin' ? renderAdminCourseStudio() : aiMktLoadSellerDashboard(),
      ]);
      alert(courseId ? 'Đã cập nhật khóa học thành công!' : 'Đã đăng khóa học mới thành công!');
    } catch (err) {
      alert('Không thể lưu khóa học: ' + err.message);
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Lưu & Đồng Bộ Ngay';
      }
    }
  }

  async function aiMktToggleStatus(courseId, nextStatus, scope) {
    const path =
      scope === 'admin'
        ? `/api/courses/admin/courses/${courseId}`
        : `/api/courses/seller/courses/${courseId}`;
    try {
      await _apiFetch(path, { method: 'PUT', body: JSON.stringify({ status: nextStatus }) });
      await aiMktLoadMarketplace();
      if (scope === 'admin') await renderAdminCourseStudio();
      else await aiMktLoadSellerDashboard();
    } catch (err) {
      alert('Không thể đổi trạng thái: ' + err.message);
    }
  }

  async function aiMktToggleFeatured(courseId, featured) {
    try {
      await _apiFetch(`/api/courses/admin/courses/${courseId}`, {
        method: 'PUT',
        body: JSON.stringify({ is_featured: Boolean(featured) }),
      });
      await aiMktLoadMarketplace();
      await renderAdminCourseStudio();
    } catch (err) {
      alert('Không thể cập nhật trạng thái nổi bật: ' + err.message);
    }
  }

  async function aiMktDeleteCourse(courseId, scope) {
    if (!confirm('Bạn có chắc muốn xóa khóa học này? Người dùng sẽ không còn thấy khóa học trên trang.')) return;
    const path =
      scope === 'admin'
        ? `/api/courses/admin/courses/${courseId}`
        : `/api/courses/seller/courses/${courseId}`;
    try {
      await _apiFetch(path, { method: 'DELETE' });
      await aiMktLoadMarketplace();
      if (scope === 'admin') await renderAdminCourseStudio();
      else await aiMktLoadSellerDashboard();
    } catch (err) {
      alert('Không thể xóa khóa học: ' + err.message);
    }
  }

  function renderCourses() {
    if (window.__aiMktRouteMode === 'provider') {
      state.mode = 'seller';
    } else if (state.mode !== 'my-courses' && state.mode !== 'seller') {
      state.mode = 'explore';
    }
    _renderModeButtons();
    aiMktLoadMarketplace();
    if (_getRole() !== 'guest') aiMktLoadMyOrders();
    if (state.mode === 'seller') aiMktLoadSellerDashboard();
  }

  function isCourseEnrolled(idOrSlug) {
    const num = Number(idOrSlug);
    if (Number.isFinite(num) && state.enrolledIds.has(num)) return true;
    const slug = ALIAS_SLUGS[String(idOrSlug)] || String(idOrSlug);
    const match = state.courses.find((c) => c.slug === slug);
    return Boolean(match && state.enrolledIds.has(Number(match.id)));
  }

  function navigateToCoursesWithSkill(skillName) {
    if (typeof window.closeCourseModal === 'function') window.closeCourseModal();
    if (typeof window.navigate === 'function') {
      window.navigate('/courses');
    } else if (typeof window.switchPage === 'function') {
      window.switchPage('courses', document.getElementById('nav-courses'));
    }
    setTimeout(() => {
      state.mode = 'explore';
      const input = document.getElementById('aiMktSearchInput');
      if (input) input.value = skillName || '';
      _renderModeButtons();
      aiMktLoadMarketplace();
    }, 120);
  }

  function openCourseClassroomUnified(idOrSlug, modIdx, lessonIdx) {
    const resolved = ALIAS_SLUGS[String(idOrSlug)] || idOrSlug;
    const found = state.courses.find(
      (c) => Number(c.id) === Number(resolved) || c.slug === String(resolved)
    );
    if (found && found.course_source === 'seller') {
      openCourseDetailModal(found.id);
      return;
    }
    if (found && found.course_source === 'platform') {
      const key = _syncCourseToClassroomRegistry(found);
      if (_legacyOpenCourseClassroom) {
        _legacyOpenCourseClassroom(key, modIdx || 0, lessonIdx || 0);
        return;
      }
    }
    if (_legacyOpenCourseClassroom) {
      _legacyOpenCourseClassroom(idOrSlug, modIdx || 0, lessonIdx || 0);
    } else {
      openCourseDetailModal(idOrSlug);
    }
  }

  // Expose public handlers
  window.aiMktSwitchMode = aiMktSwitchMode;
  window.aiMktSetSource = aiMktSetSource;
  window.aiMktSetCategory = aiMktSetCategory;
  window.aiMktDebouncedLoad = aiMktDebouncedLoad;
  window.aiMktAdminDebouncedLoad = aiMktAdminDebouncedLoad;
  window.aiMktLoadMarketplace = aiMktLoadMarketplace;
  window.aiMktLoadMyOrders = aiMktLoadMyOrders;
  window.aiMktLoadSellerDashboard = aiMktLoadSellerDashboard;
  window.aiMktSwitchSellerTab = aiMktSwitchSellerTab;
  window.aiMktOpenSellerRegister = aiMktOpenSellerRegister;
  window.aiMktEnterPlatformCourse = aiMktEnterPlatformCourse;
  window.aiMktCloseDetailModal = aiMktCloseDetailModal;
  window.aiMktOpenOrderModal = aiMktOpenOrderModal;
  window.aiMktCloseOrderModal = aiMktCloseOrderModal;
  window.aiMktSubmitOrder = aiMktSubmitOrder;
  window.aiMktOpenEditor = aiMktOpenEditor;
  window.aiMktOnEditorSourceChange = aiMktOnEditorSourceChange;
  window.aiMktCloseEditorModal = aiMktCloseEditorModal;
  window.aiMktSubmitEditor = aiMktSubmitEditor;
  window.aiMktToggleStatus = aiMktToggleStatus;
  window.aiMktToggleFeatured = aiMktToggleFeatured;
  window.aiMktDeleteCourse = aiMktDeleteCourse;
  window.adminSwitchCsTab = adminSwitchCsTab;
  window.aiMktAdminSaveCommissionRate = aiMktAdminSaveCommissionRate;
  window.aiMktAdminToggleSettle = aiMktAdminToggleSettle;

  // Compatibility hooks
  window.renderCourses = renderCourses;
  window.renderAdminCourseStudio = renderAdminCourseStudio;
  window.adminOpenCourseEditor = (courseId) => aiMktOpenEditor(courseId, 'admin');
  window.openCourseDetailModal = openCourseDetailModal;
  window.openCourseClassroom = openCourseClassroomUnified;
  window.openZaloPayModal = aiMktOpenOrderModal;
  window.provOpenQuickEnroll = aiMktEnterPlatformCourse;
  window.isCourseEnrolled = isCourseEnrolled;
  window.navigateToCoursesWithSkill = navigateToCoursesWithSkill;

  const _origRenderAdmin = typeof window.renderAdmin === 'function' ? window.renderAdmin : null;
  window.renderAdmin = function () {
    if (_origRenderAdmin) _origRenderAdmin.apply(this, arguments);
    renderAdminCourseStudio();
  };

  document.addEventListener('DOMContentLoaded', () => {
    window.renderCourses = renderCourses;
    window.renderAdminCourseStudio = renderAdminCourseStudio;
    window.openCourseDetailModal = openCourseDetailModal;
    window.openCourseClassroom = openCourseClassroomUnified;
    window.openZaloPayModal = aiMktOpenOrderModal;
    window.provOpenQuickEnroll = aiMktEnterPlatformCourse;
    window.navigateToCoursesWithSkill = navigateToCoursesWithSkill;

    const p = window.location.pathname || '';
    if (p === '/courses' || p.startsWith('/courses/')) {
      renderCourses();
    } else if (p === '/provider' || p.startsWith('/provider/')) {
      window.__aiMktRouteMode = 'provider';
      renderCourses();
    } else if (p === '/admin' || p.startsWith('/admin/')) {
      renderAdminCourseStudio();
    }
  });
})();
