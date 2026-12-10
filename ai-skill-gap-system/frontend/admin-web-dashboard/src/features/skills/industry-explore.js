    // Khôi phục loại kỹ năng đã chọn sau F5 (HARD / TOOL / KNOWLEDGE / CERTIFICATION)
    try {
      const savedExploreType = localStorage.getItem('skillled.exploreSkillType');
      if (savedExploreType && ['HARD', 'TOOL', 'KNOWLEDGE', 'CERTIFICATION'].includes(savedExploreType)) {
        window.exploreSkillTypeFilter = savedExploreType;
      }
    } catch (_) {}

    function selectExploreSkillGroup(group) {
      selectExploreSkillType(group);
    }

    function selectExploreSkillType(tcode) {
      window.exploreSkillTypeFilter = tcode || 'HARD';
      try { localStorage.setItem('skillled.exploreSkillType', window.exploreSkillTypeFilter); } catch (_) {}
      initIndustry(currentIndustry);
    }

    function selectDashboardIndustryU416(key) {
      const prevKey = currentIndustry || 'IT';
      const indKeys = EXPLORE_INDUSTRIES.map(i => i.key);
      const prevIdx = indKeys.indexOf(prevKey);
      const nextIdx = indKeys.indexOf(key);
      const d = (prevIdx >= 0 && nextIdx < prevIdx) ? -1 : 1;

      // Glide animation for dashboard panels
      const pn = document.getElementById('dashboardIndustryGlidePanel');
      if (pn && prevKey !== key) {
        pn.style.setProperty('--d', -d);
        pn.classList.remove('is-on');
        pn.style.transition = 'none';
        pn.style.setProperty('--d', d);
        void pn.offsetWidth;
        pn.style.transition = '';
        pn.classList.add('is-on');
      }

      selectIndustry(key);
    }

    function positionU039DashPill(tlId, pillId) {
      const tl = document.getElementById(tlId);
      const pill = document.getElementById(pillId);
      if (!tl || !pill) return;
      const activeBtn = tl.querySelector('.u039-tab[aria-selected="true"]') || tl.querySelector('.u039-tab.active') || tl.querySelector('.u039-tab');
      if (!activeBtn) return;
      pill.style.setProperty('--x', activeBtn.offsetLeft + 'px');
      pill.style.setProperty('--w', activeBtn.offsetWidth + 'px');
    }

    function selectDashboardSkillTypeU416(tcode) {
      const types = ['HARD', 'TOOL', 'KNOWLEDGE', 'CERTIFICATION'];
      const prevType = window.exploreSkillTypeFilter || 'HARD';
      const prevIdx = types.indexOf(prevType);
      const nextIdx = types.indexOf(tcode);
      const d = (prevIdx >= 0 && nextIdx < prevIdx) ? -1 : 1;

      positionU039DashPill('industrySkillFilterPills', 'u039DashSkillPill');

      const tableCard = document.getElementById('dashboardIndustryGlidePanel');
      if (tableCard && prevType !== tcode) {
        tableCard.style.setProperty('--d', -d);
        tableCard.classList.remove('is-on');
        tableCard.style.transition = 'none';
        tableCard.style.setProperty('--d', d);
        void tableCard.offsetWidth;
        tableCard.style.transition = '';
        tableCard.classList.add('is-on');
      }

      selectExploreSkillType(tcode);
    }

    function renderExploreSkillFilterPills() {
      const container = document.getElementById('industrySkillFilterPills');
      if (!container) return;

      const currentType = window.exploreSkillTypeFilter || 'HARD';

      // DUY NHẤT 1 HÀNG 4 NÚT theo đúng thứ tự (#416 Tabs):
      // 1. Chuyên môn (HARD)
      // 2. Công cụ (TOOL)
      // 3. Kiến thức (KNOWLEDGE)
      // 4. Chứng chỉ (CERTIFICATION)
      const types = [
        { key: 'HARD', name: 'Chuyên môn (HARD)' },
        { key: 'TOOL', name: 'Công cụ (TOOL)' },
        { key: 'KNOWLEDGE', name: 'Kiến thức (KNOWLEDGE)' },
        { key: 'CERTIFICATION', name: 'Chứng chỉ (CERTIFICATION)' }
      ];

      container.innerHTML = `
        <div class="u039-pill" id="u039DashSkillPill" aria-hidden="true"></div>
        ${types.map((t) => {
          const isActive = t.key === currentType;
          return `<button class="u039-tab ${isActive ? 'active' : ''}" type="button" role="tab" data-tab-val="${t.key}" aria-selected="${String(isActive)}" tabindex="${isActive ? '0' : '-1'}" onclick="selectDashboardSkillTypeU416('${t.key}')">${t.name}</button>`;
        }).join('')}
      `;
      attachU416KeyNav('industrySkillFilterPills');
      requestAnimationFrame(() => positionU039DashPill('industrySkillFilterPills', 'u039DashSkillPill'));
    }

    function selectIndustry(key, el) {
      currentIndustry = key;
      if (key === 'IT') {
        currentJobRole = 'cybersecurity';
      } else {
        currentJobRole = 'all';
      }
      initIndustry(key);
      if (typeof setEmployerRankingIndustry === 'function') setEmployerRankingIndustry(key);
    }

    function selectJobRole(roleId) {
      currentJobRole = roleId;
      initIndustry(currentIndustry, roleId);
    }

    function initIndustry(key, roleId) {
      const isLiveMode = (window.dashboardDataMode === 'mysql');
      let activeKey = key || currentIndustry || 'IT';
      if (isLiveMode && activeKey === 'agriculture') {
        activeKey = 'IT';
      }
      currentIndustry = activeKey;
      if (roleId) currentJobRole = roleId;
      if (!currentJobRole) {
        currentJobRole = (activeKey === 'IT') ? 'devops_cloud' : 'all';
      }

      const ind = INDUSTRY_DATA[activeKey];
      if (!ind) return;

      const roles = INDUSTRY_ROLES[activeKey] || [];
      const selectedRole = roles.find(r => r.id === currentJobRole) || null;

      const pubIndSel = document.getElementById('publicIndustrySelect');
      if (pubIndSel && pubIndSel.value !== activeKey) {
        pubIndSel.value = activeKey;
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      }

      // 2. Bộ lọc kỹ năng chuyên môn (4 loại duy nhất)
      const skillFilterSection = document.getElementById('industrySkillFilterSection');
      if (skillFilterSection) {
        skillFilterSection.style.display = 'block';
        renderExploreSkillFilterPills();
      }

      // 3. Render Row 2: 3 KPI Cards
      const kpiJobsEl = document.getElementById('exploreKpiJobs');
      const kpiSalaryEl = document.getElementById('exploreKpiSalary');
      const kpiMissingEl = document.getElementById('exploreKpiMissing');
      const kpiJobsSubEl = document.getElementById('exploreKpiJobsSub');
      const kpiMissingSubEl = document.getElementById('exploreKpiMissingSub');

      if (kpiJobsEl) kpiJobsEl.textContent = (ind.jobs || 0).toLocaleString('vi-VN');
      if (kpiSalaryEl) kpiSalaryEl.textContent = ind.avgSalary || 'Chưa có dữ liệu';
      if (kpiMissingEl) kpiMissingEl.textContent = isLiveMode ? (getFilteredIndustrySkills(activeKey).find(s => s.gap !== null && s.gap > 0)?.skill || 'Chưa đủ dữ liệu') : (ind.topMissing || 'Chưa có dữ liệu');
      if (kpiJobsSubEl) kpiJobsSubEl.textContent = dashboardRecruitmentCaption(window.liveDashboardData, currentGlobalQuarter, isLiveMode);
      if (kpiMissingSubEl) {
        kpiMissingSubEl.textContent = isLiveMode ? 'Thiếu hụt trong nhóm kỹ năng đang chọn' : 'Gap cao nhất ngành';
      }

      const chartSourceNotice = document.getElementById('industryMarketSubtitle');
      if (chartSourceNotice) chartSourceNotice.textContent = dashboardMarketSubtitle(currentGlobalQuarter);
      const dataNote = document.getElementById('dashboardDataNote');
      if (dataNote) dataNote.textContent = dashboardDataNote(window.liveDashboardData, currentGlobalQuarter);
      // 4. Render Row 3: Bảng Đối Sánh Kỹ Năng Ngành Duy Nhất (Top 10 / Toàn bộ)
      renderExploreIndustrySkillsTable();

      // Render Top 10 Clustered Column Chart for explore industry page
      renderIndustryTop10Chart(activeKey);
    }

    let exploreSkillsShowAll = false;

    function toggleExploreIndustrySkillsView() {
      exploreSkillsShowAll = !exploreSkillsShowAll;
      renderExploreIndustrySkillsTable();
    }

    function getFilteredIndustrySkills(indKey) {
      const activeKey = indKey || currentIndustry || 'IT';
      const ind = INDUSTRY_DATA[activeKey];
      if (!ind || !ind.skills) return [];

      let skills = Array.isArray(ind.skills) ? [...ind.skills] : [];
      // Khám phá ngành nghề CHỈ lọc 4 loại kỹ năng chuyên môn: HARD, TOOL, KNOWLEDGE, CERTIFICATION
      skills = skills.filter(s => ['HARD', 'TOOL', 'KNOWLEDGE', 'CERTIFICATION'].includes(s.skill_type || s.type));

      const typeFilter = window.exploreSkillTypeFilter || 'HARD';
      skills = skills.filter(s => (s.skill_type || s.type) === typeFilter);

      // Deduplicate by skill name (DISTINCT)
      const seen = new Set();
      const distinctSkills = [];
      for (const s of skills) {
        const sName = (s.skill || s.skill_name || '').trim();
        if (!sName || seen.has(sName.toLowerCase())) continue;
        seen.add(sName.toLowerCase());
        distinctSkills.push(s);
      }

      distinctSkills.sort((a, b) => {
        const ga = (a.gap !== null && a.gap !== undefined) ? a.gap : -9999;
        const gb = (b.gap !== null && b.gap !== undefined) ? b.gap : -9999;
        if (gb !== ga && (ga !== -9999 || gb !== -9999)) return gb - ga;
        return (b.demand || 0) - (a.demand || 0);
      });

      return distinctSkills;
    }

    function renderExploreIndustrySkillsTable() {
      const activeKey = currentIndustry || 'IT';
      const ind = INDUSTRY_DATA[activeKey];
      const tbody = document.getElementById('exploreUnifiedSkillsTableBody');
      if (!tbody) return;

      if (!ind || !ind.skills) {
        tbody.innerHTML = `<tr><td colspan="7" style="padding:28px 16px;text-align:center;color:#64748b;font-size:13px">📭 Chưa có dữ liệu kỹ năng ngành cho lựa chọn hiện tại.</td></tr>`;
        return;
      }

      const isLiveMode = (window.dashboardDataMode === 'mysql');
      const filteredSkills = getFilteredIndustrySkills(activeKey);
      if (filteredSkills.length === 0) {
        const msg = isLiveMode
          ? `Chưa có kỹ năng nào thuộc nhóm/loại đã chọn trong ngành ${ind.label || activeKey}.`
          : 'Chưa có dữ liệu kỹ năng ngành cho địa bàn và kỳ báo cáo được lựa chọn.';
        tbody.innerHTML = `<tr><td colspan="7" style="padding:28px 16px;text-align:center;color:#64748b;font-size:13px">📭 ${msg}</td></tr>`;
        return;
      }

      const displaySkills = exploreSkillsShowAll ? filteredSkills : filteredSkills.slice(0, 10);

      tbody.innerHTML = displaySkills.map((s, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : (idx + 1);
        const hasDem = s.demand !== null && s.demand !== undefined;
        const hasSup = s.supply !== null && s.supply !== undefined;
        const hasGap = s.gap !== null && s.gap !== undefined;
        const gapVal = hasGap ? Number(s.gap).toFixed(1) : null;
        const numGap = hasGap ? parseFloat(gapVal) : 0;
        const isNegative = hasGap && numGap < 0;

        let typeBadge = '';
        if (s.skill_type) {
          const typeBg = {
            HARD: '#eff6ff', TOOL: '#f0fdf4', KNOWLEDGE: '#fefce8',
            CERTIFICATION: '#faf5ff', SOFT: '#fdf4ff', LANGUAGE: '#fff7ed'
          }[s.skill_type] || '#f1f5f9';
          const typeColor = {
            HARD: '#2563eb', TOOL: '#16a34a', KNOWLEDGE: '#ca8a04',
            CERTIFICATION: '#7c3aed', SOFT: '#c026d3', LANGUAGE: '#ea580c'
          }[s.skill_type] || '#475569';
          const typeBorder = {
            HARD: '#bfdbfe', TOOL: '#bbf7d0', KNOWLEDGE: '#fef08a',
            CERTIFICATION: '#e9d5ff', SOFT: '#f5d0fe', LANGUAGE: '#fed7aa'
          }[s.skill_type] || '#cbd5e1';
          const viLabel = s.skill_type_vi || s.skill_type;
          typeBadge = `<span style="background:${typeBg};color:${typeColor};border:1px solid ${typeBorder};font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;margin-left:6px">${s.skill_type} · ${viLabel}</span>`;
        } else {
          typeBadge = '<span style="background:#eff6ff;color:#2563eb;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;margin-left:6px">Kỹ năng cứng</span>';
        }

        const groupLabel = s.main_group || s.group || ind.label;

        const trendHtml = s.trend
          ? `<span style="font-weight:700;color:${s.trend.startsWith('+') ? '#059669' : '#dc2626'};font-size:12px">${s.trend.startsWith('+') ? '🔺' : '🔻'} ${s.trend}</span>`
          : '<span style="color:#94a3b8;font-size:12px">—</span>';

        const courseBtn = `<button type="button" onclick="openSkillCoursesModal('${s.skill}','${activeKey}')" style="padding:4px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font-size:11.5px;font-weight:700;color:#1D63ED;cursor:pointer;transition:all 0.15s ease;" onmouseover="this.style.background='#eff6ff';this.style.borderColor='#93c5fd'" onmouseout="this.style.background='#f8fafc';this.style.borderColor='#cbd5e1'">
          Xem khóa học →
        </button>`;

        const gapColor = !hasGap ? '#64748b' : (isNegative ? '#0284c7' : '#7B42F6');
        const gapBg = !hasGap ? '#f1f5f9' : (isNegative ? '#e0f2fe' : '#EDE9FE');
        const gapLabel = marketMetricText(s.gap, true);
        const gapStatusTag = !hasGap
          ? ''
          : (numGap === 0 ? '<span>Cân bằng</span>' : isNegative
            ? `<span style="font-size:10.5px;font-weight:700;color:#0369a1;background:#e0f2fe;border:1px solid #bae6fd;padding:2px 6px;border-radius:4px;margin-left:5px">Dư cung</span>`
            : `<span style="font-size:10.5px;font-weight:700;color:#6D28D9;background:#F3E8FF;border:1px solid #DDD6FE;padding:2px 6px;border-radius:4px;margin-left:5px">Thiếu hụt</span>`);
        const barWidth = hasGap ? Math.min(Math.max(Math.abs(numGap) * 1.3, 8), 100) : 0;

        const countDetail = (isLiveMode && s.demand_count !== undefined && s.demand_denom)
          ? `<div style="font-size:11px;color:#64748b;margin-top:2px;font-weight:600">${s.demand_count} / ${s.demand_denom} JD</div>`
          : '';

        return `
          <tr style="border-bottom:1px solid #f1f5f9;transition:background 0.15s ease" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
            <td style="padding:14px 10px;text-align:center;font-weight:800;color:${idx < 3 ? '#b45309' : '#64748b'};font-size:15px">${medal}</td>
            <td style="padding:14px">
              <div style="font-weight:800;color:#0f172a;font-size:14px">${s.skill} ${typeBadge}</div>
              <div style="font-size:11.5px;color:#64748b;margin-top:2px">Nhóm: <strong>${groupLabel}</strong></div>
            </td>
            <td style="padding:14px">
              ${hasDem ? `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-weight:800;color:#1D63ED;font-size:13.5px">${Number(s.demand).toFixed(1)}%</span>
                </div>
                <div style="width:100%;height:8px;background:#F5F3EF;border-radius:999px;overflow:hidden">
                  <div style="width:${Math.min(s.demand, 100)}%;height:100%;background:#1D63ED;border-radius:999px"></div>
                </div>
                ${countDetail}
              ` : '<span style="color:#94a3b8;font-size:12px">Chưa có dữ liệu</span>'}
            </td>
            <td style="padding:14px">
              ${hasSup ? `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                  <span style="font-weight:800;color:#0EA885;font-size:13.5px">${Number(s.supply).toFixed(1)}%</span>
                </div>
                <div style="width:100%;height:8px;background:#F5F3EF;border-radius:999px;overflow:hidden">
                  <div style="width:${Math.min(s.supply, 100)}%;height:100%;background:#0EA885;border-radius:999px"></div>
                </div>
                ${(isLiveMode && s.supply_count !== undefined && s.supply_count !== null && s.supply_denom) ? `<div style="font-size:11px;color:#64748b;margin-top:2px;font-weight:600">${s.supply_count} / ${s.supply_denom} CV</div>` : ''}
              ` : '<span style="color:#94a3b8;font-size:12px">— Chưa đủ dữ liệu</span>'}
            </td>
            <td style="padding:14px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                <span style="font-weight:900;color:${gapColor};font-size:${hasGap ? '14px' : '12px'}">${gapLabel}</span>
                ${gapStatusTag}
              </div>
              ${hasGap ? `
                <div style="width:100%;height:8px;background:#F5F3EF;border-radius:999px;overflow:hidden">
                  <div style="width:${barWidth}%;height:100%;background:${gapColor};border-radius:999px"></div>
                </div>
              ` : ''}
            </td>
            <td style="padding:14px;text-align:center">${trendHtml}</td>
            <td style="padding:14px;text-align:right">${courseBtn}</td>
          </tr>
        `;
      }).join('');

      // Update toggle buttons and badges
      const countBadge = document.getElementById('exploreSkillsCountBadge');
      const tableSub = document.getElementById('exploreSkillsTableSub');
      const inlineText = document.getElementById('btnToggleIndustrySkillsInlineText');
      const bottomBtnText = document.getElementById('btnExploreViewAllSkillsText');

      const modeTitle = 'Kỹ Năng';
      if (exploreSkillsShowAll) {
        if (countBadge) {
          countBadge.textContent = `Toàn Bộ ${filteredSkills.length} ${modeTitle}`;
          countBadge.style.background = '#e0f2fe';
          countBadge.style.color = '#0369a1';
          countBadge.style.borderColor = '#7dd3fc';
        }
        if (tableSub) tableSub.textContent = `Đang hiển thị toàn bộ ${filteredSkills.length} kỹ năng của ngành ${ind.label} (xếp theo mức thiếu hụt Gap giảm dần). Bấm nút để thu gọn về Top 10.`;
        if (inlineText) inlineText.textContent = 'Thu gọn Top 10 ↑';
        if (bottomBtnText) bottomBtnText.textContent = 'Thu gọn về Top 10 kỹ năng';
      } else {
        if (countBadge) {
          countBadge.textContent = `Top 10 ${modeTitle}`;
          countBadge.style.background = '#ecfdf5';
          countBadge.style.color = '#065f46';
          countBadge.style.borderColor = '#a7f3d0';
        }
        if (tableSub) tableSub.textContent = `Đang hiển thị Top 10 kỹ năng thiếu hụt lớn nhất (xếp theo Gap giảm dần, trùng Gap xếp theo Nhu cầu giảm dần) của ngành ${ind.label}. Bấm "Xem Toàn Bộ" để xem tất cả ${filteredSkills.length} kỹ năng.`;
        if (inlineText) inlineText.textContent = `📋 Xem Toàn Bộ (${filteredSkills.length})`;
        if (bottomBtnText) bottomBtnText.textContent = `Xem chi tiết tất cả ${filteredSkills.length} kỹ năng`;
      }
    }

    // ══════════════════════════════════════════════════════
    //  MODAL: CHI TIẾT THỊ TRƯỜNG (IMAGE 2)
    // ══════════════════════════════════════════════════════
    let marketModalCategory = 'all';

    function openMarketDetailModal() {
      const modal = document.getElementById('marketDetailModal');
      if (!modal) return;
      modal.classList.add('open');
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';

      if (!currentIndustry) currentIndustry = 'IT';
      if (!currentJobRole) currentJobRole = 'devops_cloud';

      // Sync modal selects with active industry & role
      const indSelect = document.getElementById('modalFilterIndustry');
      if (indSelect) indSelect.value = currentIndustry;
      updateMarketModalRoleDropdown();

      marketModalCategory = 'all';
      updateMarketModalCategoryTabs();
      renderMarketModalHeader();
      renderMarketModalTable();
    }

    function closeMarketDetailModal() {
      const modal = document.getElementById('marketDetailModal');
      if (modal) {
        modal.classList.remove('open');
        modal.style.display = 'none';
      }
      document.body.style.overflow = '';
    }

    function updateMarketModalRoleDropdown() {
      const roleSelect = document.getElementById('modalFilterRole');
      if (!roleSelect) return;
      if (window.dashboardDataMode === 'mysql') {
        currentJobRole = 'all';
        roleSelect.innerHTML = '<option value="all">Tất cả chức vụ (phạm vi ngành)</option>';
        roleSelect.value = 'all';
        roleSelect.title = 'Chưa có mapping chức vụ đã kiểm định cho bộ lọc này.';
        return;
      }
      const roles = INDUSTRY_ROLES[currentIndustry] || [];
      roleSelect.innerHTML = roles.map(r => `
        <option value="${r.id}">${r.id === 'all' ? 'Tất cả chức vụ' : r.name}</option>
      `).join('');
      roleSelect.value = currentJobRole;
    }

    function onMarketModalIndustryChange(newInd) {
      currentIndustry = newInd;
      currentJobRole = (newInd === 'IT') ? 'devops_cloud' : 'all';
      updateMarketModalRoleDropdown();
      initIndustry(newInd);
      renderMarketModalHeader();
      renderMarketModalTable();
    }

    function onMarketModalRoleChange(newRole) {
      currentJobRole = newRole;
      initIndustry(currentIndustry, newRole);
      renderMarketModalHeader();
      renderMarketModalTable();
    }

    function filterMarketCategory(cat) {
      marketModalCategory = cat;
      updateMarketModalCategoryTabs();
      renderMarketModalTable();
    }

    function updateMarketModalCategoryTabs() {
      const btnAll = document.getElementById('modalTabAll');
      const btnHard = document.getElementById('modalTabHard');
      const btnSoft = document.getElementById('modalTabSoft');

      const ind = INDUSTRY_DATA[currentIndustry];
      const allSkills = getMarketScopeSkills();
      const hardCount = allSkills.filter(s => !isMarketSoftSkill(s)).length;
      const softCount = allSkills.filter(s => isMarketSoftSkill(s)).length;

      if (btnAll) {
        btnAll.textContent = `Tất cả (${allSkills.length})`;
        btnAll.style.background = marketModalCategory === 'all' ? '#0f172a' : '#f1f5f9';
        btnAll.style.color = marketModalCategory === 'all' ? '#ffffff' : '#475569';
        btnAll.style.fontWeight = marketModalCategory === 'all' ? '700' : '600';
      }
      if (btnHard) {
        btnHard.textContent = `Chuyên môn (${hardCount})`;
        btnHard.style.background = marketModalCategory === 'hard' ? '#0f172a' : '#f1f5f9';
        btnHard.style.color = marketModalCategory === 'hard' ? '#ffffff' : '#475569';
        btnHard.style.fontWeight = marketModalCategory === 'hard' ? '700' : '600';
      }
      if (btnSoft) {
        btnSoft.textContent = `Kỹ năng mềm (${softCount})`;
        btnSoft.style.background = marketModalCategory === 'soft' ? '#0f172a' : '#f1f5f9';
        btnSoft.style.color = marketModalCategory === 'soft' ? '#ffffff' : '#475569';
        btnSoft.style.fontWeight = marketModalCategory === 'soft' ? '700' : '600';
      }
    }

    function getMarketScopeSkills() {
      if (window.dashboardDataMode === 'mysql') return getFilteredIndustrySkills(currentIndustry);
      return INDUSTRY_DATA[currentIndustry]?.skills || [];
    }
    function isMarketSoftSkill(s) { return ['SOFT', 'LANGUAGE'].includes(s.skill_type) || s.type === 'Kỹ năng mềm'; }
    function marketMetricText(value, gap = false) {
      return value === null || value === undefined ? 'Chưa đủ dữ liệu' : `${gap && value > 0 ? '+' : ''}${Number(value).toFixed(1)}${gap ? ' điểm %' : '%'}`;
    }
    function marketGapState(value) {
      return value === null || value === undefined ? 'Chưa đủ dữ liệu' : value > 0 ? 'Thiếu hụt' : value < 0 ? 'Dư thừa' : 'Cân bằng';
    }

    function renderMarketModalHeader() {
      const ind = INDUSTRY_DATA[currentIndustry];
      if (!ind) return;
      const roles = INDUSTRY_ROLES[currentIndustry] || [];
      const roleObj = roles.find(r => r.id === currentJobRole);
      const roleName = roleObj ? (roleObj.id === 'all' ? 'TẤT CẢ CHỨC VỤ' : roleObj.name) : 'DEVOPS & CLOUD ENGINEER';

      // Breadcrumb tag
      const tagEl = document.getElementById('marketModalTag');
      if (tagEl) {
        tagEl.textContent = `${ind.label.toUpperCase()} › ${roleName.toUpperCase()}`;
      }

      // Title as requested by user: "Chi Tiết Thị Trường: nhu cầu · cung · khoảng cách"
      const titleEl = document.getElementById('marketModalTitle');
      if (titleEl) {
        titleEl.textContent = 'Chi Tiết Thị Trường: nhu cầu · cung · khoảng cách';
      }

      // 5 KPI summary boxes
      const allSkills = getMarketScopeSkills();
      const totalSkills = allSkills.length;
      const validGaps = allSkills.filter(s => s.gap !== null && s.gap !== undefined);
      const avgGap = validGaps.length ? validGaps.reduce((a,s) => a+s.gap,0)/validGaps.length : null;
      const severeCount = allSkills.filter(s => s.gap > 30).length;
      const sortedByDemand = [...allSkills].sort((a, b) => b.demand - a.demand);
      const topDemandName = sortedByDemand[0] ? sortedByDemand[0].skill : 'Chưa có dữ liệu';

      const elTotal = document.getElementById('modalKpiTotalSkills');
      const elAvg = document.getElementById('modalKpiAvgGap');
      const elSevere = document.getElementById('modalKpiSevereGap');
      const elTop = document.getElementById('modalKpiTopDemand');
      const elJobs = document.getElementById('modalKpiAnalyzedJobs');

      if (elTotal) elTotal.textContent = totalSkills;
      if (elAvg) elAvg.textContent = marketMetricText(avgGap, true);
      if (elSevere) elSevere.textContent = validGaps.length ? `${severeCount} kỹ năng` : 'Chưa đủ dữ liệu';
      if (elTop) elTop.textContent = topDemandName;
      if (elJobs) elJobs.textContent = ind.jobs;
      updateMarketModalCategoryTabs();
      const scope = document.getElementById('marketScopeNote');
      if (scope) scope.textContent = window.liveDashboardData?.filters?.period_label || 'Theo kỳ báo cáo đang chọn';
      const industrySelect = document.getElementById('modalFilterIndustry');
      if (industrySelect && window.dashboardDataMode === 'mysql') {
        for (const option of industrySelect.options) option.disabled = option.value === 'agriculture';
      }
    }

    function renderMarketModalTable() {
      const tbody = document.getElementById('modalMarketTableBody');
      if (!tbody) return;

      const ind = INDUSTRY_DATA[currentIndustry];
      if (!ind) return;

      let skills = [...getMarketScopeSkills()];

      // 1. Filter by category
      if (marketModalCategory === 'hard') {
        skills = skills.filter(s => !isMarketSoftSkill(s));
      } else if (marketModalCategory === 'soft') {
        skills = skills.filter(s => isMarketSoftSkill(s));
      }

      // 2. Filter by search query
      const searchEl = document.getElementById('modalSearchSkill');
      const query = (searchEl ? searchEl.value : '').trim().toLowerCase();
      if (query) {
        skills = skills.filter(s => s.skill.toLowerCase().includes(query) || (s.group && s.group.toLowerCase().includes(query)));
      }

      // 3. Sort
      const sortEl = document.getElementById('modalFilterSort');
      const sortVal = sortEl ? sortEl.value : 'gap-desc';
      if (sortVal === 'gap-desc') {
        skills.sort((a, b) => b.gap - a.gap);
      } else if (sortVal === 'demand-desc') {
        skills.sort((a, b) => b.demand - a.demand);
      } else if (sortVal === 'supply-desc') {
        skills.sort((a, b) => b.supply - a.supply);
      } else if (sortVal === 'name-asc') {
        skills.sort((a, b) => a.skill.localeCompare(b.skill));
      }

      tbody.innerHTML = skills.map((s, idx) => {
        // Rank badge: pink circle for top 5 (severe gap), subtle for others
        const isTop = idx < 5;
        const rankBadge = isTop
          ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:#ffe4e6;color:#e11d48;font-size:11px;font-weight:800">${idx + 1}</span>`
          : `<span style="color:#64748b;font-weight:700;font-size:12px;padding-left:6px">${idx + 1}</span>`;

        // Type badge: Chuyên môn (blue) vs Kỹ năng mềm (purple)
        const isSoft = isMarketSoftSkill(s);
        const typeBadge = isSoft
          ? `<span style="background:#f3e8ff;color:#7e22ce;font-size:11px;font-weight:700;padding:3px 8px;border-radius:6px;white-space:nowrap">Kỹ năng mềm</span>`
          : `<span style="background:#e0f2fe;color:#0369a1;font-size:11px;font-weight:700;padding:3px 8px;border-radius:6px;white-space:nowrap">Chuyên môn</span>`;

        // Level text: Rất thiếu (red), Thiếu (amber), Ổn định (teal)
        const levelStatus = marketGapState(s.gap);
        const levelColor = s.gap > 30 ? '#dc2626' : s.gap >= 15 ? '#d97706' : '#059669';

        return `
          <tr style="border-bottom:1px solid #f1f5f9;transition:background 0.15s ease;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
            <td style="padding:12px 6px;">${rankBadge}</td>
            <td style="padding:12px;font-weight:700;color:#0f172a;white-space:nowrap;">
              ${s.skill}
            </td>
            <td style="padding:12px 10px;">${typeBadge}</td>
            <td style="padding:12px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <div style="width:70px;height:7px;background:#F5F3EF;border-radius:999px;overflow:hidden">
                  <div style="width:${s.demand ?? 0}%;height:100%;background:#1D63ED;border-radius:999px"></div>
                </div>
                <span style="font-weight:700;color:#1D63ED;font-size:12px">${marketMetricText(s.demand)}</span>
              </div>
            </td>
            <td style="padding:12px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <div style="width:70px;height:7px;background:#F5F3EF;border-radius:999px;overflow:hidden">
                  <div style="width:${s.supply ?? 0}%;height:100%;background:#0EA885;border-radius:999px"></div>
                </div>
                <span style="font-weight:700;color:#0EA885;font-size:12px">${marketMetricText(s.supply)}</span>
              </div>
            </td>
            <td style="padding:12px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <div style="width:70px;height:7px;background:#F5F3EF;border-radius:999px;overflow:hidden">
                  <div style="width:${Math.min(Math.abs(s.gap ?? 0) * 1.4, 100)}%;height:100%;background:#7B42F6;border-radius:999px"></div>
                </div>
                <span style="font-weight:800;color:#7B42F6;font-size:12.5px">${marketMetricText(s.gap, true)}</span>
              </div>
            </td>
            <td style="padding:12px 10px;font-weight:700;color:${levelColor};white-space:nowrap;font-size:12px">
              ${levelStatus}
            </td>
            <td style="padding:12px 10px;font-weight:700;color:#059669;white-space:nowrap;font-size:12px">
              ${s.trend || '—'}
            </td>
            <td style="padding:12px 10px;text-align:right;font-weight:700;color:#334155;font-size:12.5px">
              ${window.dashboardDataMode === 'mysql' ? (s.demand_count ?? 'Chưa có dữ liệu') : (s.jobs || Math.round(s.demand * 3.85))}
            </td>
            <td style="padding:10px 12px;text-align:center;">
              <button type="button" onclick="openSkillCoursesModal('${s.skill.replace(/'/g, "\\'")}', '${currentIndustry}')"
                style="display:inline-flex;align-items:center;gap:5px;padding:6px 12px;background:#ecfdf5;border:1.5px solid #a7f3d0;color:#065f46;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;transition:all 0.15s ease;"
                onmouseover="this.style.background='#d1fae5'" onmouseout="this.style.background='#ecfdf5'">
                🎓 <span>Xem khóa học</span>
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    function exportMarketExcel() {
      const ind = INDUSTRY_DATA[currentIndustry];
      if (!ind) return;
      const skills = getMarketScopeSkills();
      let csv = "STT,Ky Nang,Loai,Nhu Cau (Demand),Cung (Supply),Khoang Cach (Gap),Muc Do,Xu Huong,Tin Yeu Cau\n";
      skills.forEach((s, idx) => {
        const isSoft = s.type === 'Kỹ năng mềm' || s.group === 'Kỹ năng mềm';
        const typeStr = isSoft ? 'Kỹ năng mềm' : 'Chuyên môn';
        const levelStatus = marketGapState(s.gap);
        const jobs = window.dashboardDataMode === 'mysql' ? (s.demand_count ?? '') : (s.jobs || Math.round(s.demand * 3.85));
        csv += `${idx + 1},"${s.skill}","${typeStr}",${marketMetricText(s.demand)},${marketMetricText(s.supply)},${marketMetricText(s.gap, true)},"${levelStatus}","${s.trend}",${jobs}\n`;
      });
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `Chi_Tiet_Thi_Truong_${currentIndustry}_${new Date().toISOString().slice(0,10)}.csv`;
      link.click();
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMarketDetailModal();
    });

    function renderRoleToolbar(key) {
      // Compatibility stub
    }

    function renderIndustryTable(skills, activeRole) {
      // Compatibility stub
    }

    // ══════════════════════════════════════════════════════
    //  MODAL CHI TIẾT KHÓA HỌC & ĐƯỜNG LINK TRỰC TIẾP
    // ══════════════════════════════════════════════════════
    function openSkillCoursesModal(skillName, industry) {
      const modal = document.getElementById('courseModal');
      const titleEl = document.getElementById('courseModalTitle');
      const subEl = document.getElementById('courseModalSub');
      const bodyEl = document.getElementById('courseModalBody');
      if (!modal || !bodyEl) return;

      // Find courses for this skill in SKILL_COURSES_CATALOG or COURSES_DATA
      let courses = SKILL_COURSES_CATALOG[skillName];
      if (!courses || courses.length === 0) {
        // Search by partial match in SKILL_COURSES_CATALOG
        const foundKey = Object.keys(SKILL_COURSES_CATALOG).find(k =>
          k.toLowerCase() === skillName.toLowerCase() ||
          skillName.toLowerCase().includes(k.toLowerCase()) ||
          k.toLowerCase().includes(skillName.toLowerCase())
        );
        if (foundKey) courses = SKILL_COURSES_CATALOG[foundKey];
      }

      if (!courses || courses.length === 0) {
        // Fallback: create direct search courses on Coursera and Udemy
        courses = [
          {
            title: `Khóa học chuyên sâu: ${skillName} Masterclass 2026`,
            provider: "Coursera Professional Learning",
            platform: "Coursera",
            badgeCls: "platform-coursera",
            duration: "4 tuần (Online)",
            price: "Miễn phí (Audit)",
            rating: 4.8,
            students: "50,000+",
            url: `https://www.coursera.org/search?query=${encodeURIComponent(skillName)}`
          },
          {
            title: `Thực hành ${skillName} từ Cơ Bản đến Nâng Cao`,
            provider: "Udemy Certified Academy",
            platform: "Udemy",
            badgeCls: "platform-udemy",
            duration: "16 giờ thực hành",
            price: "249.000đ",
            rating: 4.8,
            students: "30,000+",
            url: `https://www.udemy.com/courses/search/?q=${encodeURIComponent(skillName)}`
          }
        ];
      }

      if (titleEl) {
        titleEl.innerHTML = `🎓 Khóa Học Đào Tạo Kỹ Năng: <span style="color:var(--primary);margin-left:4px">${skillName}</span>`;
      }
      if (subEl) {
        subEl.innerHTML = `Tìm thấy <strong>${courses.length} chương trình đào tạo</strong> trực tuyến &amp; thực chiến uy tín · Bấm <strong>"Truy Cập Khóa Học Ngay ↗"</strong> để mở trực tiếp trang học`;
      }

      bodyEl.innerHTML = `
    <div class="skill-course-list">
      ${courses.map((c, idx) => `
        <div class="skill-course-card">
          <div class="skill-course-header">
            <div>
              <span class="skill-course-platform-badge ${c.badgeCls || 'platform-other'}">
                ${c.platform || 'Online'}
              </span>
              <div class="skill-course-title" style="margin-top:6px">${c.title}</div>
            </div>
            <span class="chip green" style="font-weight:700">${c.rating || 4.8}</span>
          </div>
          <div class="skill-course-meta">
            <span><strong>Đơn vị:</strong> ${c.provider}</span>
            <span><strong>Thời lượng:</strong> ${c.duration}</span>
            <span><strong>Học phí:</strong> ${c.price}</span>
            ${c.students ? `<span>${c.students} học viên</span>` : ''}
          </div>
          <div class="skill-course-actions">
            <!-- NÚT LINK TRỰC TIẾP MỞ TRANG KHÓA HỌC -->
            <a href="${c.url}" target="_blank" rel="noopener noreferrer" class="btn-course-direct">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              Truy Cập Khóa Học Ngay Trên ${c.platform} ↗
            </a>
            <button class="btn-course-secondary" onclick="navigateToCoursesWithSkill('${skillName}')">
              📚 Xem Trong Thư Viện Khóa Học
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

      modal.classList.add('open');
    }

    function closeCourseModal() {
      const modal = document.getElementById('courseModal');
      if (modal) modal.classList.remove('open');
    }

    function navigateToCoursesWithSkill(skillName) {
      closeCourseModal();
      switchPage('courses', document.getElementById('nav-courses'));
      setTimeout(() => {
        currentCourseSkill = skillName;
        const selectEl = document.getElementById('courseSkillSelect');
        if (selectEl) {
          // Check if option exists, otherwise add it
          let found = false;
          for (let opt of selectEl.options) {
            if (opt.value.toLowerCase() === skillName.toLowerCase()) {
              selectEl.value = opt.value;
              found = true;
              break;
            }
          }
          if (!found) {
            const newOpt = document.createElement('option');
            newOpt.value = skillName;
            newOpt.textContent = `⭐ ${skillName}`;
            newOpt.selected = true;
            selectEl.appendChild(newOpt);
          }
        }
        renderCourses();
      }, 100);
    }

    // ══════════════════════════════════════════════════════
    //  RECOMMENDATION (CASCADING FORM: NGÀNH -> CHỨC VỤ -> 12 NHÓM KỸ NĂNG)
    // ══════════════════════════════════════════════════════
    const IT_SKILL_CATEGORIES_DATA = [
      {
        category: "Lập trình",
        icon: "💻",
        skills: [
          "Python", "Java", "JavaScript", "TypeScript", "C", "C++", "C#", "PHP", "Go", "Rust",
          "Kotlin", "Swift", "Ruby", "SQL", "Object-Oriented Programming (OOP)",
          "Data Structures & Algorithms", "Design Patterns", "Functional Programming", "Multithreading & Concurrency"
        ]
      },
      {
        category: "Phát triển phần mềm và Web",
        icon: "🌐",
        skills: [
          "HTML", "CSS", "React.js", "Angular", "Vue.js", "Node.js", "Express.js", "Next.js",
          "Django", "Flask", "FastAPI", "Spring Boot", "ASP.NET Core", "Laravel", "REST API",
          "GraphQL", "Microservices Architecture", "WebSocket", "Authentication & Authorization", "Software Architecture"
        ]
      },
      {
        category: "Cơ sở dữ liệu",
        icon: "🗄️",
        skills: [
          "MySQL", "PostgreSQL", "Microsoft SQL Server", "Oracle Database", "MongoDB", "Redis",
          "Elasticsearch", "Database Design", "Database Normalization", "Query Optimization",
          "Database Indexing", "Database Replication", "Database Backup & Recovery"
        ]
      },
      {
        category: "AI và Machine Learning",
        icon: "🤖",
        skills: [
          "Artificial Intelligence (AI)", "Machine Learning", "Deep Learning", "Natural Language Processing (NLP)",
          "Computer Vision", "Generative AI", "Large Language Models (LLM)", "AI Agent Development",
          "Prompt Engineering", "TensorFlow", "PyTorch", "Scikit-learn", "Feature Engineering",
          "Model Training & Evaluation", "Model Deployment", "Retrieval-Augmented Generation (RAG)",
          "Vector Databases", "MLOps"
        ]
      },
      {
        category: "Data Engineering và phân tích dữ liệu",
        icon: "📊",
        skills: [
          "Data Cleaning", "Data Processing", "Data Mining", "Data Modeling", "ETL / ELT",
          "Data Pipeline Development", "Data Warehouse", "Data Lake", "Apache Spark", "Apache Kafka",
          "Apache Airflow", "Hadoop", "Pandas", "NumPy", "Data Visualization", "Power BI", "Tableau"
        ]
      },
      {
        category: "Kiểm thử phần mềm",
        icon: "🧪",
        skills: [
          "Manual Testing", "Automated Testing", "Unit Testing", "Integration Testing",
          "System Testing", "Regression Testing", "API Testing", "Performance Testing",
          "Security Testing", "Selenium", "Playwright", "Cypress", "JUnit", "Pytest",
          "Test Automation Frameworks"
        ]
      },
      {
        category: "DevOps và Cloud Computing",
        icon: "☁️",
        skills: [
          "Linux Administration", "Docker", "Kubernetes", "Git", "GitHub", "GitLab CI/CD",
          "Jenkins", "Continuous Integration / Continuous Deployment (CI/CD)",
          "Infrastructure as Code (IaC)", "Terraform", "Ansible", "AWS", "Microsoft Azure",
          "Google Cloud Platform (GCP)", "Cloud Architecture", "Serverless Computing",
          "Monitoring & Logging", "Site Reliability Engineering (SRE)"
        ]
      },
      {
        category: "Mạng máy tính và hệ thống",
        icon: "🖥️",
        skills: [
          "TCP/IP", "Routing & Switching", "DNS", "DHCP", "VLAN", "VPN",
          "Firewall Configuration", "Network Troubleshooting", "Windows Server Administration",
          "System Administration", "Virtualization", "VMware", "Proxmox", "Load Balancing",
          "Distributed Systems"
        ]
      },
      {
        category: "An ninh mạng",
        icon: "🔒",
        skills: [
          "Network Security", "Application Security", "Penetration Testing", "Vulnerability Assessment",
          "Ethical Hacking", "Cryptography", "Identity & Access Management (IAM)",
          "Security Information and Event Management (SIEM)", "Incident Response",
          "Malware Analysis", "Digital Forensics", "Secure Coding", "DevSecOps"
        ]
      },
      {
        category: "Phân tích và thiết kế hệ thống",
        icon: "📐",
        skills: [
          "System Analysis", "Requirements Engineering", "UML", "BPMN", "System Design",
          "Software Design Patterns", "Domain-Driven Design (DDD)", "API Design",
          "Enterprise Architecture", "Solution Architecture"
        ]
      },
      {
        category: "Phát triển ứng dụng di động và hệ thống nhúng",
        icon: "📱",
        skills: [
          "Android Development", "iOS Development", "Flutter", "React Native", "Android SDK",
          "SwiftUI", "Embedded Systems Programming", "Firmware Development",
          "Internet of Things (IoT)", "Arduino", "Raspberry Pi", "RTOS"
        ]
      },
      {
        category: "Blockchain và công nghệ chuyên biệt",
        icon: "⛓️",
        skills: [
          "Blockchain Development", "Smart Contract Development", "Solidity", "Web3 Development",
          "Cryptographic Algorithms", "Unity", "Unreal Engine", "Game Development",
          "Computer Graphics", "Augmented Reality / Virtual Reality (AR/VR)"
        ]
      }
    ];

