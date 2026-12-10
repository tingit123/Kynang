    function onSoftSkillsIndustryChange(indKey) {
      window.softSkillsActiveIndustry = indKey || 'all';
      initSoftSkills();
    }

    function getEffectiveSoftSkills() {
      const isLiveMode = (window.dashboardDataMode === 'mysql');
      const live = window.liveDashboardData;
      const activeInd = window.softSkillsActiveIndustry || 'all';

      if (isLiveMode && live) {
        if (activeInd !== 'all' && live.soft_skills_by_industry && Array.isArray(live.soft_skills_by_industry[activeInd])) {
          return live.soft_skills_by_industry[activeInd];
        }
        if (Array.isArray(live.soft_skills) && live.soft_skills.length > 0) {
          return live.soft_skills;
        }
      }

      // Chế độ mô phỏng (Demo) - Giữ nguyên mảng demo
      let list = [...SOFT_SKILLS];
      if (activeInd !== 'all') {
        const indMap = {
          IT: ['it', 'công nghệ', 'cntt', 'tech'],
          tourism: ['du lịch', 'khách sạn', 'dịch vụ'],
          logistics: ['logistics', 'xnk', 'xuất nhập khẩu'],
          economics: ['kinh tế', 'tài chính', 'ngân hàng']
        };
        const keywords = indMap[activeInd] || [activeInd.toLowerCase()];
        const matched = list.filter(s => {
          const str = ((s.shortIndustry || '') + ' ' + (s.industry || '')).toLowerCase();
          return keywords.some(kw => str.includes(kw));
        });
        if (matched.length > 0) return matched;
      }
      return list;
    }

    function initSoftSkills() {
      const list = getEffectiveSoftSkills();
      buildSoftCharts();
      renderSoftTable(list);
      updateDataModeToggleUI();
    }

    function buildSoftCharts() {
      buildSoftCombinedBarChart();
      buildSoftTrendLineChart();
    }

    function toggleSoftSkillsInlineCount() {
      softSkillsDisplayCount = (softSkillsDisplayCount === 5) ? 10 : 5;
      const btnText = document.getElementById('btnToggleSoftInlineText');
      const subTitle = document.getElementById('softBarChartSubTitle');
      const note = document.getElementById('softBarStatusNote');
      
      if (softSkillsDisplayCount === 5) {
        if (btnText) btnText.textContent = 'Xem Top 5 (Mặc định)';
        if (subTitle) subTitle.textContent = 'Đang xem Top 5 kỹ năng nghề trọng điểm · Hiện rõ tên ngành tương ứng bên dưới';
        if (note) note.innerHTML = 'Hiển thị thoáng <strong>Top 5 kỹ năng</strong> để đọc rõ tên nghề &amp; ngành. Bấm <strong>"Xem Chi Tiết"</strong> để mở toàn cảnh 10 skill.';
      } else {
        if (btnText) btnText.textContent = 'Thu Gọn Top 5 Skill';
        if (subTitle) subTitle.textContent = 'Đang hiển thị toàn cảnh 10 kỹ năng nghề · Bấm nút để thu gọn Top 5 thoáng hơn';
        if (note) note.innerHTML = 'Đang hiển thị <strong>Tất cả 10 kỹ năng nghề</strong>. Bạn có thể bấm <strong>"Thu Gọn Top 5"</strong> hoặc mở <strong>"Xem Chi Tiết"</strong> toàn màn hình.';
      }
      buildSoftCombinedBarChart();
    }

    function toggleSoftBarAxis() {
      softBarChartAxis = (softBarChartAxis === 'x') ? 'y' : 'x';
      const icon = document.getElementById('softBarAxisIcon');
      if (icon) {
        icon.textContent = (softBarChartAxis === 'x') ? 'Cột Dọc' : 'Thanh Ngang';
      }
      buildSoftCombinedBarChart();
    }

    function switchSoftTrendMetric(metric) {
      softTrendActiveMetric = metric;
      const btnGap = document.getElementById('btnSoftTrendGap');
      const btnDemand = document.getElementById('btnSoftTrendDemand');
      const subTitle = document.getElementById('softTrendSubTitle');

      if (btnGap && btnDemand) {
        if (metric === 'gap') {
          btnGap.style.background = '#7c3aed';
          btnGap.style.color = '#ffffff';
          btnGap.style.borderColor = '#7c3aed';
          btnDemand.style.background = '#ffffff';
          btnDemand.style.color = '#64748b';
          btnDemand.style.borderColor = '#cbd5e1';
          if (subTitle) subTitle.textContent = 'Quỹ đạo biến động độ thiếu hụt (Gap %) qua 7 quý gần nhất';
        } else {
          btnDemand.style.background = '#1D63ED';
          btnDemand.style.color = '#ffffff';
          btnDemand.style.borderColor = '#1D63ED';
          btnGap.style.background = '#ffffff';
          btnGap.style.color = '#64748b';
          btnGap.style.borderColor = '#cbd5e1';
          if (subTitle) subTitle.textContent = 'Quỹ đạo tăng trưởng nhu cầu tuyển dụng (Demand %) qua 7 quý gần nhất';
        }
      }
      buildSoftTrendLineChart();
    }

    function buildSoftCombinedBarChart() {
      const ctx = document.getElementById('softCombinedBarChart');
      if (!ctx) return;
      if (ctx._chart) {
        ctx._chart.destroy();
        ctx._chart = null;
      }

      const isLiveMode = (window.dashboardDataMode === 'mysql');
      const live = window.liveDashboardData;
      const avail = live && live.data_availability ? live.data_availability : null;
      const list = getEffectiveSoftSkills();

      if (isLiveMode && (!live || !avail || !avail.has_data || list.length === 0)) {
        const msg = (avail && avail.empty_message)
          ? avail.empty_message
          : 'Chưa có dữ liệu kỹ năng mềm cho địa bàn và kỳ báo cáo được lựa chọn.';
        setChartEmptyState(ctx, msg);
        return;
      }
      if (!list || list.length === 0) {
        setChartEmptyState(ctx, 'Chưa có dữ liệu kỹ năng mềm.');
        return;
      }

      clearChartEmptyState(ctx);

      const sortedAll = [...list].sort((a, b) => (b.demand || 0) - (a.demand || 0));
      const dataToShow = sortedAll.slice(0, softSkillsDisplayCount);
      const isHorizontal = softBarChartAxis === 'y';

      const labels = dataToShow.map(s => {
        let cleanName = s.skill || '';
        if (cleanName.length > 18) cleanName = cleanName.substring(0, 17) + '…';
        const indName = s.shortIndustry || s.industry || 'Liên ngành';
        return isHorizontal ? `${cleanName} [${indName}]` : [cleanName, `[${indName}]`];
      });

      const hasSurvey = isLiveMode ? (avail && avail.has_survey_data) : true;
      const hasGap = isLiveMode ? (avail && avail.has_gap_data) : true;

      const datasets = [
        {
          label: 'Nhu Cầu (Demand %)',
          data: dataToShow.map(s => s.demand),
          backgroundColor: 'rgba(29, 99, 237, 0.90)',
          borderColor: '#1D63ED',
          borderWidth: 1,
          borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 }
        }
      ];
      if (hasSurvey && dataToShow.some(s => s.supply !== null && s.supply !== undefined)) {
        datasets.push({
          label: 'Cung Hiện Có (Supply %)',
          data: dataToShow.map(s => s.supply),
          backgroundColor: 'rgba(14, 168, 133, 0.90)',
          borderColor: '#0EA885',
          borderWidth: 1,
          borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 }
        });
      }
      if (hasGap && dataToShow.some(s => s.gap !== null && s.gap !== undefined)) {
        datasets.push({
          label: 'Thiếu Hụt (Gap %)',
          data: dataToShow.map(s => s.gap),
          backgroundColor: 'rgba(123, 66, 246, 0.88)',
          borderColor: '#7B42F6',
          borderWidth: 1,
          borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 }
        });
      }

      ctx._chart = new Chart(ctx, {
        type: 'bar',
        data: { labels: labels, datasets: datasets },
        options: {
          indexAxis: softBarChartAxis,
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: {
                boxWidth: 12,
                boxHeight: 12,
                usePointStyle: true,
                pointStyle: 'rectRounded',
                font: { size: 11, family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '600' },
                color: '#334155'
              }
            },
            tooltip: {
              callbacks: {
                title: items => {
                  const idx = items[0]?.dataIndex ?? 0;
                  const item = dataToShow[idx];
                  return item ? `${item.skill} — [${item.industry}]` : '';
                },
                label: c => {
                  if (c.raw === null || c.raw === undefined) return ` ${c.dataset.label}: Chưa có dữ liệu`;
                  return ` ${c.dataset.label}: ${Number(c.raw).toFixed(1)}%`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: isHorizontal, color: 'rgba(0,0,0,0.04)' },
              ticks: {
                color: isHorizontal ? '#64748b' : '#0f172a',
                font: {
                  size: (softSkillsDisplayCount === 5 && !isHorizontal) ? 11 : 9.5,
                  family: "'Be Vietnam Pro', system-ui, sans-serif",
                  weight: isHorizontal ? 'normal' : '700'
                },
                maxRotation: isHorizontal ? 0 : (softSkillsDisplayCount === 5 ? 0 : 35),
                minRotation: 0,
                autoSkip: false,
                callback: function(val) {
                  if (isHorizontal) return val + '%';
                  return this.getLabelForValue(val);
                }
              }
            },
            y: {
              grid: { display: !isHorizontal, color: 'rgba(0,0,0,0.04)' },
              ticks: {
                color: isHorizontal ? '#0f172a' : '#64748b',
                font: { size: 10.5, family: "'Be Vietnam Pro', system-ui, sans-serif", weight: isHorizontal ? '700' : 'normal' },
                autoSkip: false,
                callback: function(val) {
                  if (!isHorizontal) return val + '%';
                  return this.getLabelForValue(val);
                }
              }
            }
          }
        }
      });
    }

    function buildSoftTrendLineChart() {
      const ctx = document.getElementById('softTrendLineChart');
      if (!ctx) return;
      if (ctx._chart) {
        ctx._chart.destroy();
        ctx._chart = null;
      }

      if (window.dashboardDataMode === 'mysql') {
        setChartEmptyState(ctx, 'Chưa đủ dữ liệu để hiển thị xu hướng qua nhiều quý.');
        return;
      }

      const live = window.liveDashboardData;
      const avail = live && live.data_availability ? live.data_availability : null;
      const st = live && live.soft_skills_quarterly_trend ? live.soft_skills_quarterly_trend : null;

      if (!live || !avail || !avail.has_data || !st || !st.has_data || !st.skills || st.skills.length === 0) {
        const msg = (avail && avail.empty_message)
          ? avail.empty_message
          : 'Chưa có dữ liệu xu hướng kỹ năng mềm cho địa bàn và năm được lựa chọn.';
        setChartEmptyState(ctx, msg);
        return;
      }

      clearChartEmptyState(ctx);
      const isGap = softTrendActiveMetric === 'gap';

      const datasets = st.skills.map(s => ({
        label: s.name,
        data: isGap ? s.gap_series : s.demand_series,
        borderColor: s.color,
        backgroundColor: s.color + '15',
        borderWidth: 2.2,
        tension: 0.35,
        fill: false,
        spanGaps: false,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: '#ffffff',
        pointBorderColor: s.color,
        pointBorderWidth: 2
      }));

      ctx._chart = new Chart(ctx, {
        type: 'line',
        data: {
          labels: st.quarters,
          datasets: datasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: {
                boxWidth: 10,
                usePointStyle: true,
                font: { size: 10.5, family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '600' },
                color: '#475569'
              }
            },
            tooltip: {
              callbacks: {
                label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)}%`
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#64748b', font: { size: 10.5 } }
            },
            y: {
              grid: { color: 'rgba(0,0,0,0.04)' },
              ticks: {
                color: '#64748b',
                font: { size: 10.5 },
                callback: v => `${v}%`
              },
              title: {
                display: true,
                text: isGap ? 'Mức độ thiếu hụt Gap (%)' : 'Nhu cầu tuyển dụng (%)',
                color: '#94a3b8',
                font: { size: 10 }
              }
            }
          }
        }
      });
    }

    // ══ MODAL CHI TIẾT TOÀN BỘ KỸ NĂNG & NGÀNH NGHỀ ══
    function openSoftSkillsDetailModal() {
      const modal = document.getElementById('modalSoftSkillsDetail');
      if (!modal) return;
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
      renderModalSoftChart();
      renderModalSoftTable();
    }

    function closeSoftSkillsDetailModal() {
      const modal = document.getElementById('modalSoftSkillsDetail');
      if (!modal) return;
      modal.style.display = 'none';
      document.body.style.overflow = '';
    }

    function filterModalSoftSkills(indKey, btnEl) {
      modalSoftFilterIndustry = indKey;
      if (btnEl && btnEl.parentElement) {
        btnEl.parentElement.querySelectorAll('.btn-soft-filter').forEach(b => {
          b.style.background = '#ffffff';
          b.style.color = '#475569';
          b.style.borderColor = '#cbd5e1';
          b.style.fontWeight = '600';
        });
        btnEl.style.background = '#0fa39e';
        btnEl.style.color = '#ffffff';
        btnEl.style.borderColor = '#0fa39e';
        btnEl.style.fontWeight = '700';
      }
      renderModalSoftChart();
      renderModalSoftTable();
    }

    function toggleModalSoftBarAxis() {
      modalSoftBarAxis = (modalSoftBarAxis === 'y') ? 'x' : 'y';
      const icon = document.getElementById('modalSoftBarAxisIcon');
      if (icon) {
        icon.textContent = (modalSoftBarAxis === 'y') ? 'Chuyển Cột Dọc' : 'Chuyển Thanh Ngang';
      }
      renderModalSoftChart();
    }

    function renderModalSoftChart() {
      const ctx = document.getElementById('modalSoftFullBarChart');
      if (!ctx) return;
      if (ctx._chart) ctx._chart.destroy();

      let items = [...SOFT_SKILLS].sort((a, b) => b.demand - a.demand);
      if (modalSoftFilterIndustry !== 'all') {
        items = items.filter(s => (s.shortIndustry || s.industry).toLowerCase().includes(modalSoftFilterIndustry.toLowerCase()));
      }

      const isHorizontal = modalSoftBarAxis === 'y';
      const labels = items.map(s => {
        const ind = s.shortIndustry || s.industry;
        if (isHorizontal) {
          return `${s.skill} [${ind}]`;
        } else {
          return [s.skill.split('(')[0].trim(), `[${ind}]`];
        }
      });

      ctx._chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Nhu Cầu (Demand %)',
              data: items.map(s => s.demand),
              backgroundColor: 'rgba(29, 99, 237, 0.90)',
              borderColor: '#1D63ED',
              borderWidth: 1,
              borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 }
            },
            {
              label: 'Cung Hiện Có (Supply %)',
              data: items.map(s => s.supply),
              backgroundColor: 'rgba(14, 168, 133, 0.90)',
              borderColor: '#0EA885',
              borderWidth: 1,
              borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 }
            },
            {
              label: 'Thiếu Hụt (Gap %)',
              data: items.map(s => s.gap),
              backgroundColor: 'rgba(123, 66, 246, 0.88)',
              borderColor: '#7B42F6',
              borderWidth: 1,
              borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 }
            }
          ]
        },
        options: {
          indexAxis: modalSoftBarAxis,
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: {
                boxWidth: 12,
                font: { size: 11, family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '600' }
              }
            },
            tooltip: {
              callbacks: {
                title: list => {
                  const item = items[list[0].dataIndex];
                  return `${item.skill} (Ngành: ${item.industry})`;
                },
                label: c => ` ${c.dataset.label}: ${c.parsed[isHorizontal ? 'x' : 'y'].toFixed(1)}%`
              }
            }
          },
          scales: {
            x: {
              grid: { display: isHorizontal, color: 'rgba(0,0,0,0.04)' },
              ticks: {
                color: isHorizontal ? '#64748b' : '#0f172a',
                font: { size: 10.5, family: "'Be Vietnam Pro', system-ui, sans-serif" },
                autoSkip: false,
                callback: function(val, idx) {
                  if (isHorizontal) return val + '%';
                  return this.getLabelForValue(val);
                }
              }
            },
            y: {
              grid: { display: !isHorizontal, color: 'rgba(0,0,0,0.04)' },
              ticks: {
                color: isHorizontal ? '#0f172a' : '#64748b',
                font: { size: 11, family: "'Be Vietnam Pro', system-ui, sans-serif", weight: isHorizontal ? '700' : 'normal' },
                autoSkip: false,
                callback: function(val, idx) {
                  if (!isHorizontal) return val + '%';
                  return this.getLabelForValue(val);
                }
              },
              max: !isHorizontal ? 100 : undefined
            }
          }
        }
      });
    }

    function renderModalSoftTable() {
      const tbody = document.getElementById('modalSoftTableBody');
      if (!tbody) return;
      let items = [...SOFT_SKILLS].sort((a, b) => b.demand - a.demand);
      if (modalSoftFilterIndustry !== 'all') {
        items = items.filter(s => (s.shortIndustry || s.industry).toLowerCase().includes(modalSoftFilterIndustry.toLowerCase()));
      }

      tbody.innerHTML = items.map((s, idx) => {
        const gapColor = s.gap > 35 ? 'red' : s.gap > 20 ? 'amber' : 'green';
        return `
          <tr style="border-bottom:1px solid #f1f5f9;font-size:12px">
            <td style="padding:10px 12px;font-weight:700;color:#0f172a">#${idx + 1} ${s.skill}</td>
            <td style="padding:10px 12px">
              <span style="display:inline-block;padding:2px 8px;border-radius:6px;background:#f0fdfa;color:#0f766e;font-weight:600;font-size:11px;border:1px solid #ccfbf1">
                ${s.industry}
              </span>
            </td>
            <td style="padding:10px 12px;font-weight:700;color:#1D63ED">${s.demand}%</td>
            <td style="padding:10px 12px;font-weight:700;color:#0EA885">${s.supply}%</td>
            <td style="padding:10px 12px">
              <span class="chip ${gapColor}" style="font-weight:700">${s.gap.toFixed(1)}%</span>
            </td>
            <td style="padding:10px 12px;font-weight:700;color:#0EA885">${s.trend}</td>
          </tr>
        `;
      }).join('');
    }

    function buildSmallBarChart(canvasId, data, field, color) {
      const ctx = document.getElementById(canvasId);
      if (!ctx) return;
      if (ctx._chart) {
        ctx._chart.destroy();
        ctx._chart = null;
      }
      const valid = Array.isArray(data) ? data.filter(s => s && s[field] !== null && s[field] !== undefined) : [];
      if (valid.length === 0) {
        const msg = (window.liveDashboardData && window.liveDashboardData.data_availability && window.liveDashboardData.data_availability.empty_message)
          || 'Chưa có dữ liệu cho địa bàn và kỳ báo cáo được lựa chọn.';
        setChartEmptyState(ctx, msg);
        return;
      }
      clearChartEmptyState(ctx);
      const sorted = [...valid].sort((a, b) => (b[field] || 0) - (a[field] || 0)).slice(0, 10);
      ctx._chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: sorted.map(s => s.skill.length > 14 ? s.skill.substring(0, 14) + '…' : s.skill),
          datasets: [{ data: sorted.map(s => s[field]), backgroundColor: color, borderRadius: 4 }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${Number(c.parsed.x).toFixed(1)}%` } } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 9 }, callback: v => `${v}%` } },
            y: { grid: { display: false }, ticks: { color: '#334155', autoSkip: false, font: { size: 9.5 }, callback: function(val) { return this.getLabelForValue(val); } } }
          }
        }
      });
    }

    function renderSoftTable(data, searchQuery = '') {
      const tbody = document.getElementById('softSkillTableBody');
      if (!tbody) return;
      const list = Array.isArray(data) ? data : [];
      const qTrim = String(searchQuery || '').trim();
      if (list.length === 0) {
        let msg;
        if (qTrim) {
          const safeQ = qTrim.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
          msg = `🔍 Không tìm thấy kỹ năng nào khớp với từ khóa "<strong>${safeQ}</strong>". Hãy thử từ khóa khác.`;
        } else {
          msg = (window.liveDashboardData && window.liveDashboardData.data_availability && window.liveDashboardData.data_availability.empty_message)
            || 'Chưa có dữ liệu kỹ năng mềm cho địa bàn và kỳ báo cáo được lựa chọn.';
        }
        tbody.innerHTML = `<tr><td colspan="8" style="padding:24px;text-align:center;color:var(--text2)">${msg}</td></tr>`;
        return;
      }
      const isLiveMode = (window.dashboardDataMode === 'mysql');
      const sorted = [...list].sort((a, b) => (b.demand || 0) - (a.demand || 0));
      tbody.innerHTML = sorted.map((s, i) => {
        const medal = i + 1;
        const hasGap = s.gap !== null && s.gap !== undefined;
        const hasDemand = s.demand !== null && s.demand !== undefined;
        const hasSupply = s.supply !== null && s.supply !== undefined;

        let typeBadge = '';
        if (s.skill_type === 'LANGUAGE') {
          typeBadge = '<span style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;margin-left:6px">LANGUAGE · Ngoại ngữ</span>';
        } else if (s.skill_type === 'SOFT') {
          typeBadge = '<span style="background:#fdf4ff;color:#c026d3;border:1px solid #f5d0fe;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;margin-left:6px">SOFT · Kỹ năng mềm</span>';
        }

        const countDemand = (isLiveMode && s.demand_count !== undefined && s.demand_denom)
          ? `<div style="font-size:10.5px;color:#64748b;margin-top:2px;font-weight:600">${s.demand_count} / ${s.demand_denom} JD</div>`
          : '';
        const countSupply = (isLiveMode && s.supply_count !== undefined && s.supply_count !== null && s.supply_denom)
          ? `<div style="font-size:10.5px;color:#64748b;margin-top:2px;font-weight:600">${s.supply_count} / ${s.supply_denom} CV</div>`
          : '';

        const gapVal = hasGap ? Number(s.gap).toFixed(1) : null;
        const gapColor = !hasGap ? '#64748b' : (s.gap > 0 ? '#7B42F6' : s.gap < 0 ? '#0284c7' : '#0f766e');
        const gapBg = !hasGap ? '#f1f5f9' : (s.gap > 0 ? '#F3E8FF' : s.gap < 0 ? '#e0f2fe' : '#f0fdfa');
        const gapBorder = !hasGap ? '#cbd5e1' : (s.gap > 0 ? '#DDD6FE' : s.gap < 0 ? '#bae6fd' : '#ccfbf1');

        const trendStr = s.trend || '—';
        const courseBtn = `<button class="action-btn" onclick="openSkillCoursesModal('${s.skill}','softskills')" style="display:inline-flex;align-items:center;gap:4px">
      <span>Xem ${s.courses ? s.courses.length : 3} khóa học</span>
    </button>`;
        return `<tr>
      <td class="rank-cell">${medal}</td>
      <td class="skill-name-cell" style="font-weight:700">
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px">
          <span>${s.skill}</span>
          ${typeBadge}
        </div>
      </td>
      <td><span class="chip" style="background:#f0fdfa;color:#0f766e;border:1px solid #ccfbf1;font-weight:600;font-size:11px">${s.shortIndustry || s.industry || 'Liên ngành'}</span></td>
      <td>${hasDemand ? `<div class="pct-bar-wrap" style="display:flex;align-items:center;gap:6px"><div class="pct-bar demand" style="width:${Math.min(100, s.demand) * 0.8}px;max-width:120px;height:7px;background:#1D63ED;border-radius:999px"></div><span class="pct-val" style="font-weight:700;color:#1D63ED">${Number(s.demand).toFixed(1)}%</span></div>${countDemand}` : '<span style="color:#94a3b8">—</span>'}</td>
      <td>${hasSupply ? `<div class="pct-bar-wrap" style="display:flex;align-items:center;gap:6px"><div class="pct-bar supply" style="width:${Math.min(100, s.supply) * 0.8}px;max-width:120px;height:7px;background:#0EA885;border-radius:999px"></div><span class="pct-val" style="font-weight:700;color:#0EA885">${Number(s.supply).toFixed(1)}%</span></div>${countSupply}` : '<span style="color:#94a3b8;font-size:12px">— Chưa đủ dữ liệu</span>'}</td>
      <td><span class="chip" style="background:${gapBg};color:${gapColor};border:1px solid ${gapBorder};font-weight:800;font-size:11.5px;padding:3px 8px;border-radius:6px">${hasGap ? (s.gap > 0 ? '+' : '') + gapVal + ' điểm %' : 'Chưa đủ dữ liệu'}</span></td>
      <td><span class="${trendStr.startsWith('+') ? 'trend-up' : 'trend-dn'}">${trendStr}</span></td>
      <td>${courseBtn}</td>
    </tr>`;
      }).join('');
    }

    function filterSoftTable(q) {
      const qLow = (q || '').trim().toLowerCase();
      const currentList = getEffectiveSoftSkills();
      if (!qLow) {
        renderSoftTable(currentList, '');
        return;
      }
      const filtered = currentList.filter(s => 
        s.skill.toLowerCase().includes(qLow) || 
        (s.industry && s.industry.toLowerCase().includes(qLow)) ||
        (s.shortIndustry && s.shortIndustry.toLowerCase().includes(qLow))
      );
      renderSoftTable(filtered, q);
    }

    // ══════════════════════════════════════════════════════
    //  INDUSTRY & JOB ROLES (KHÁM PHÁ NGÀNH NGHỀ & CHỨC VỤ)
    // ══════════════════════════════════════════════════════
    const EXPLORE_INDUSTRIES = [
      { key: "IT", name: "IT & Công nghệ" },
      { key: "tourism", name: "Du lịch & Khách sạn" },
      { key: "logistics", name: "Logistics & XNK" },
      { key: "economics", name: "Kinh tế & Tài chính" }
    ];

    window.exploreSkillTypeFilter = (() => {
      try {
        const saved = localStorage.getItem('skillled.exploreSkillType');
        return ['HARD', 'TOOL', 'KNOWLEDGE', 'CERTIFICATION'].includes(saved) ? saved : 'HARD';
      } catch (_) { return 'HARD'; }
    })();

