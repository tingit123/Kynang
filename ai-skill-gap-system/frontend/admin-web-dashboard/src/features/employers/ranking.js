    function exportDashboardReport() {
      // Print the live Dashboard, including the selected industry's chart/table.
      document.body.classList.add('printing-dashboard');
      const cleanup = () => document.body.classList.remove('printing-dashboard');
      window.addEventListener('afterprint', cleanup, {once: true});
      try { window.print(); } catch (error) { cleanup(); throw error; }
    }

    const employerRankingState = {
      industry: (() => {
        try { return localStorage.getItem('skillled.employerRankingIndustry') || 'all'; }
        catch (_) { return 'all'; }
      })(),
      key:null, sequence:0, controller:null, detailSequence:0, detailController:null, chartInst:null
    };
    function employerText(value) {
      return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function employerLocationLabel(value) {
      return String(value).replace(/(^|\s)\S/g, c => c.toLocaleUpperCase('vi'));
    }
    function syncEmployerRankingFiltersUI() {
      const locSel = document.getElementById('empRankLocationSelect');
      const pubLoc = document.getElementById('publicLocationSelect');
      if (locSel && pubLoc && locSel.options.length <= 1 && pubLoc.options.length > 0) {
        locSel.innerHTML = pubLoc.innerHTML;
      }
      if (locSel) locSel.value = currentGlobalLocation || 'all';
      const qSel = document.getElementById('empRankQuarterSelect');
      if (qSel) qSel.value = currentGlobalQuarter || '2026_ALL';
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      document.querySelectorAll('#empRankIndustryTabs .tab-btn').forEach(btn => {
        const isAct = btn.getAttribute('data-emp-ind') === (employerRankingState.industry || 'all');
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', String(isAct));
        btn.setAttribute('aria-selected', String(isAct));
        btn.tabIndex = isAct ? 0 : -1;
      });
      attachU416KeyNav('empRankIndustryTabs');
      const activeEmpBtn = document.querySelector('#empRankIndustryTabs .tab-btn.active') || document.querySelector('#empRankIndustryTabs .tab-btn');
      if (activeEmpBtn && typeof positionEmpRankPill === 'function') {
        requestAnimationFrame(() => positionEmpRankPill(activeEmpBtn));
      }
    }
    function employerRankingQuery() {
      return new URLSearchParams({period:currentGlobalQuarter || '2026_Q2',location_id:currentGlobalLocation || 'all',industry:employerRankingState.industry || 'all'});
    }
    function setEmployerRankingIndustry(industry) {
      employerRankingState.industry = industry || 'all';
      try { localStorage.setItem('skillled.employerRankingIndustry', employerRankingState.industry); } catch (_) {}
      syncEmployerRankingFiltersUI();
      loadEmployerRankings(true);
    }
    function closeEmployerRankingDetail() {
      document.getElementById('employerRankingModal')?.classList.remove('open');
      employerRankingState.detailController?.abort();
      employerRankingState.detailSequence++;
    }
    function renderEmployerRankingChart(items, scopeLabel) {
      const canvas = document.getElementById('employerRankingChart');
      const wrap = document.getElementById('employerRankingChartWrap');
      const emptyEl = document.getElementById('employerRankingEmptyState');
      if (!canvas || !wrap || !emptyEl) return;
      if (employerRankingState.chartInst) {
        employerRankingState.chartInst.destroy();
        employerRankingState.chartInst = null;
      }
      if (!items || !items.length) {
        wrap.style.display = 'none';
        emptyEl.style.display = 'block';
        return;
      }
      emptyEl.style.display = 'none';
      wrap.style.display = 'block';
      const labels = items.map(r => {
        const name = String(r.company_name || '');
        return name.length > 26 ? name.slice(0, 24) + '…' : name;
      });
      employerRankingState.chartInst = new Chart(canvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Số tin tuyển dụng (JP)',
            data: items.map(r => Number(r.job_count || 0)),
            backgroundColor: 'rgba(15, 163, 158, 0.85)',
            hoverBackgroundColor: 'rgba(13, 148, 136, 1)',
            borderRadius: 6,
            maxBarThickness: 44
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          onClick: (_evt, elements) => {
            if (elements && elements.length > 0) {
              const idx = elements[0].index;
              const target = items[idx];
              if (target && target.company_id) openEmployerRankingDetail(Number(target.company_id));
            }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: ctx => {
                  const idx = ctx[0]?.dataIndex ?? 0;
                  return items[idx]?.company_name || '';
                },
                label: ctx => {
                  const idx = ctx.dataIndex ?? 0;
                  const row = items[idx];
                  if (!row) return '';
                  return [
                    ` Số tin tuyển dụng: ${Number(row.job_count).toLocaleString('vi-VN')} JP`,
                    ` Tỷ trọng: ${Number(row.share_pct || 0).toLocaleString('vi-VN', {maximumFractionDigits:2})}%`,
                    ` Phạm vi: ${scopeLabel}`
                  ];
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#334155', font: { size: 11, weight: '600', family: "'Be Vietnam Pro', system-ui, sans-serif" }, maxRotation: 25, autoSkip: false }
            },
            y: {
              beginAtZero: true,
              ticks: { precision: 0, color: '#64748b', font: { size: 11 } },
              grid: { color: 'rgba(0,0,0,0.06)' }
            }
          }
        }
      });
    }
    async function loadEmployerRankings(force = false) {
      const listEl = document.getElementById('employerRankingRows');
      if (!listEl) return;
      syncEmployerRankingFiltersUI();
      const query = employerRankingQuery();
      const key = query.toString();
      if (!force && employerRankingState.key === key) return;
      employerRankingState.key = key;
      employerRankingState.controller?.abort();
      employerRankingState.controller = new AbortController();
      const sequence = ++employerRankingState.sequence;
      closeEmployerRankingDetail();
      listEl.innerHTML = '<div style="padding:18px;text-align:center;color:#64748b">Đang tải dữ liệu nhà tuyển dụng…</div>';
      const emptyEl = document.getElementById('employerRankingEmptyState');
      const wrapEl = document.getElementById('employerRankingChartWrap');
      if (emptyEl) emptyEl.style.display = 'none';
      if (wrapEl) wrapEl.style.display = 'block';
      const scope = document.getElementById('employerRankingScope');
      const notice = document.getElementById('employerRankingNotice');
      const badgeText = document.getElementById('empRankProvenanceText');
      const periodCode = query.get('period');
      const periodLabel = (document.getElementById('empRankQuarterSelect')?.selectedOptions[0]?.textContent || periodCode).split(' (')[0];
      const locationLabel = query.get('location_id') === 'all' ? 'Toàn quốc' : (document.getElementById('empRankLocationSelect')?.selectedOptions[0]?.textContent || query.get('location_id'));
      const indNameMap = {all:'Tất cả ngành', IT:'IT & Công nghệ', TOURISM:'Du lịch & Khách sạn', LOGISTICS:'Logistics & XNK', ACCOUNTING:'Kế toán & Tài chính'};
      const industryLabel = indNameMap[employerRankingState.industry] || employerRankingState.industry;
      const scopeBase = `${periodLabel} · ${locationLabel} · ${industryLabel}`;
      if (scope) scope.textContent = scopeBase;
      if (badgeText) badgeText.textContent = scopeBase;
      try {
        const apiBase = (typeof window.getApiBase === 'function') ? window.getApiBase() : ((typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : '');
        const response = await fetch(`${apiBase}/api/dashboard/employers?${key}`, {signal:employerRankingState.controller.signal});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (sequence !== employerRankingState.sequence) return;
        const fullScope = `${scopeBase} · ${Number(data.total_scope_jobs).toLocaleString('vi-VN')} JD hợp lệ · ${Number(data.total_companies).toLocaleString('vi-VN')} doanh nghiệp`;
        if (scope) scope.textContent = fullScope;
        if (badgeText) badgeText.textContent = `${periodLabel} · ${Number(data.total_scope_jobs).toLocaleString('vi-VN')} JP`;
        if (notice) {
          notice.textContent = data.status === 'MISSING_COMPANY_IDENTITY' ? 'Chưa đủ thông tin doanh nghiệp để xếp hạng.' : '';
        }
        renderEmployerRankingChart(data.items || [], scopeBase);
        let emptyMsg = 'Chưa có doanh nghiệp với JD hợp lệ trong phạm vi đã chọn.';
        if (periodCode === '2026_Q1') emptyMsg = 'Không có dữ liệu tuyển dụng trong Quý 1/2026.';
        else if (periodCode === '2026_Q4' && (!data.items || data.items.length === 0)) emptyMsg = 'Không có dữ liệu tuyển dụng hợp lệ trong Quý 4/2026.';
        else if (data.status === 'MISSING_COMPANY_IDENTITY') emptyMsg = 'Chưa đủ thông tin doanh nghiệp năm 2025 để xếp hạng.';
        if (emptyEl && (!data.items || data.items.length === 0)) emptyEl.textContent = emptyMsg;
        listEl.innerHTML = (data.items && data.items.length) ? data.items.map((row, idx) => {
          const rankBg = [
            'linear-gradient(140deg,#8B6CFF,#5B8CFF)',
            'linear-gradient(140deg,#22C3A6,#0EA5E9)',
            'linear-gradient(140deg,#FF7A93,#B04FD0)',
            'linear-gradient(140deg,#FFB547,#FF7A45)',
            'linear-gradient(140deg,#3D8BFF,#22C3A6)'
          ][idx % 5];
          return `
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:14px 18px;border:1.5px solid #e2e8f0;border-radius:14px;background:#f8fafc">
            <div style="display:flex;align-items:center;gap:14px;min-width:260px;flex:1">
              <span style="min-width:34px;height:34px;border-radius:11px;background:${rankBg};color:#fff;font-weight:850;font-size:13.5px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 6px 14px -6px rgba(40,30,80,0.32)">${row.rank}</span>
              <div>
                <div style="font-weight:800;font-size:14.5px;color:#0f172a">${employerText(row.company_name)}</div>
                <div style="font-size:12.5px;color:#475569;margin-top:2px">${employerText(row.industries.join(' · '))} &nbsp;|&nbsp; 📍 ${employerText(row.locations.map(employerLocationLabel).join(' · ') || 'Chưa rõ địa bàn')}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
              <div style="text-align:right">
                <div style="font-weight:800;font-size:15px;color:#0f766e">${Number(row.job_count).toLocaleString('vi-VN')} tin</div>
                <div style="font-size:12px;color:#64748b">Tỷ trọng: ${Number(row.share_pct).toLocaleString('vi-VN',{maximumFractionDigits:2})}%</div>
              </div>
              <button type="button" class="action-btn" onclick="openEmployerRankingDetail(${Number(row.company_id)})">Xem chi tiết</button>
            </div>
          </div>`; }).join('')
          : `<div style="text-align:center;padding:24px;color:#475569;font-weight:600">${employerText(emptyMsg)}</div>`;
      } catch (error) {
        if (error.name === 'AbortError' || sequence !== employerRankingState.sequence) return;
        employerRankingState.key = null;
        renderEmployerRankingChart([], scopeBase);
        if (emptyEl) { emptyEl.style.display = 'block'; emptyEl.textContent = 'Không tải được dữ liệu nhà tuyển dụng. Vui lòng thử lại bộ lọc.'; }
        listEl.innerHTML = '<div style="text-align:center;padding:18px;color:#dc2626">Không tải được dữ liệu nhà tuyển dụng. Vui lòng thử lại bộ lọc.</div>';
        if (notice) notice.textContent = 'Chưa truy cập được dữ liệu. Vui lòng thử lại.';
      }
    }
    async function openEmployerRankingDetail(companyId) {
      employerRankingState.detailController?.abort();
      employerRankingState.detailController = new AbortController();
      const sequence = ++employerRankingState.detailSequence;
      const modal = document.getElementById('employerRankingModal');
      const body = document.getElementById('employerRankingDetailBody');
      document.getElementById('employerRankingDetailTitle').textContent = 'Chi tiết nhà tuyển dụng';
      document.getElementById('employerRankingDetailScope').textContent = document.getElementById('employerRankingScope').textContent;
      body.textContent = 'Đang tải danh sách vị trí và kỹ năng yêu cầu…';
      modal.classList.add('open');
      try {
        const apiBase = (typeof window.getApiBase === 'function') ? window.getApiBase() : ((typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : '');
        const response = await fetch(`${apiBase}/api/dashboard/employers/${encodeURIComponent(companyId)}?${employerRankingQuery()}`, {signal:employerRankingState.detailController.signal});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (sequence !== employerRankingState.detailSequence) return;
        document.getElementById('employerRankingDetailTitle').textContent = data.company_name;
        const jobListHtml = (data.jobs && data.jobs.length) ? `
          <h4 style="margin:16px 0 8px;font-size:13.5px;color:#0f172a">Danh sách ${data.jobs.length} tin tuyển dụng trong phạm vi lọc</h4>
          <table style="width:100%;min-width:760px;text-align:left;font-size:12.5px"><thead><tr><th>ID</th><th>Chức danh</th><th>Cấp bậc</th><th>Ngày đăng</th><th>Nguồn / Batch</th><th>Link gốc</th></tr></thead><tbody>
          ${data.jobs.map(j => `<tr>
            <td>#${j.job_id}</td>
            <td style="font-weight:600">${employerText(j.title)}</td>
            <td>${employerText(j.chuc_vu || 'N/A')}</td>
            <td>${employerText(j.posted_date || 'Chưa có dữ liệu')}</td>
            <td>${employerText(j.batch_id || j.period_code || 'N/A')}</td>
            <td>${j.job_url && /^https?:\/\//i.test(j.job_url) ? `<a href="${employerText(j.job_url)}" target="_blank" rel="noopener noreferrer" style="color:#0f766e;font-weight:700">Xem tin gốc ↗</a>` : 'Không có URL'}</td>
          </tr>`).join('')}</tbody></table>` : '';
        body.innerHTML = `<p style="margin-bottom:10px"><strong>${data.job_count} JD phân biệt</strong> trong phạm vi đang lọc. Ngày đăng được giữ nguyên từ nguồn; kỳ báo cáo xác định theo batch.</p>
          <table style="width:100%;min-width:850px;text-align:left"><thead><tr><th>Vị trí / Chức danh</th><th>Số JP</th><th>Kỹ năng yêu cầu</th><th>Ngành nghề</th><th>Địa bàn</th><th>Ngày đăng</th></tr></thead><tbody>
          ${data.positions.map(row => `<tr><td><strong>${employerText(row.position_name || 'Chưa có dữ liệu')}</strong><br>${employerText(row.job_level || '')}
            ${row.titles.map(t=>`<div>${employerText(t.title)} (${t.job_count} JP)</div>`).join('')}</td>
            <td>${row.job_count}</td><td>${row.skills.map(s=>`${employerText(s.name)} · ${employerText(s.type)} (${s.job_count} JP)`).join('<br>') || 'Chưa có dữ liệu'}</td>
            <td>${employerText(row.industry)}</td><td>${employerText(row.locations.map(employerLocationLabel).join(' · ') || 'Chưa có dữ liệu')}</td>
            <td>${employerText(row.posted_dates.join(' · ') || 'Chưa có dữ liệu')}</td></tr>`).join('')}</tbody></table>${jobListHtml}`;
      } catch (error) {
        if (error.name === 'AbortError' || sequence !== employerRankingState.detailSequence) return;
        body.textContent = 'Không tải được chi tiết doanh nghiệp trong phạm vi này. Vui lòng thử lại.';
      }
    }

