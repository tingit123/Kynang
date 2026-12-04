    function initDashboardCharts() {
      initYearShiftSection();
      if (typeof applyGlobalLocationQuarterUpdate === 'function') {
        applyGlobalLocationQuarterUpdate();
      } else {
        buildOverviewGapChart();
        buildIndustryPie();
      }
    }

    async function buildOverviewGapChart() {
      const ctx = document.getElementById('overviewGapChart');
      if (!ctx) return;
      if (overviewChartInst) {
        overviewChartInst.destroy();
        overviewChartInst = null;
      }

      const live = window.liveDashboardData;
      const avail = live && live.data_availability ? live.data_availability : null;
      const filters = live && live.filters ? live.filters : null;
      const topSkills = live && Array.isArray(live.top_shortage_skills) ? live.top_shortage_skills : [];

      const subEl = document.getElementById('overviewGapChartSub');
      if (subEl && filters) {
        const typeLabel = (live && live.filters && live.filters.skill_type && live.filters.skill_type !== 'ALL') ? ` · Nhóm: ${live.filters.skill_type}` : '';
        subEl.textContent = `Gap = Demand – Supply · ${dashboardLocationLabel(filters.location_name)} · ${filters.period_label}${typeLabel}`;
      }

      const noticeEl = document.getElementById('overviewPartialDataNotice');
      if (noticeEl) {
        if (avail && avail.partial_notice) {
          noticeEl.textContent = dashboardAvailabilityText(avail);
          noticeEl.style.display = 'block';
        } else {
          noticeEl.style.display = 'none';
          noticeEl.textContent = '';
        }
      }

      if (!live || !avail || !avail.has_data || topSkills.length === 0) {
        const msg = (avail && avail.empty_message)
          ? avail.empty_message
          : 'Chưa có dữ liệu cho địa bàn và kỳ báo cáo được lựa chọn.';
        setChartEmptyState(ctx, msg);
        return;
      }

      clearChartEmptyState(ctx);

      const isHoriz = !!overviewHoriz;
      const shortIndMap = {
        IT: 'IT',
        TOURISM: 'Du lịch',
        LOGISTICS: 'Logistics',
        ACCOUNTING: 'Kế toán',
        ALL: '4 ngành'
      };
      const labels = topSkills.map(s => {
        const baseName = String(s.skill || s.skill_name || '').trim();
        const tag = (s.industry_code && s.industry_code !== 'ALL')
          ? ` [${shortIndMap[s.industry_code] || s.industry || s.industry_code}]`
          : '';
        return `${baseName}${tag}`;
      });

      const datasets = [
        {
          label: 'Nhu cầu (Demand)',
          data: topSkills.map(s => (s.demand !== null && s.demand !== undefined) ? s.demand : null),
          backgroundColor: 'rgba(220,38,38,0.85)',
          borderRadius: 5
        }
      ];

      if (avail.has_survey_data) {
        datasets.push({
          label: 'Cung lao động (Supply)',
          data: topSkills.map(s => (s.supply !== null && s.supply !== undefined) ? s.supply : null),
          backgroundColor: 'rgba(15,163,158,0.85)',
          borderRadius: 5
        });
      }

      if (avail.has_gap_data) {
        datasets.push({
          label: 'Thiếu hụt (Gap)',
          data: topSkills.map(s => (s.gap !== null && s.gap !== undefined) ? s.gap : null),
          backgroundColor: 'rgba(124,58,237,0.75)',
          borderRadius: 5
        });
      }

      // Tính biên trục giá trị hợp lý (hỗ trợ cả gap âm nếu cung vượt cầu thực tế)
      const allVals = datasets.flatMap(ds => ds.data).filter(v => v !== null && v !== undefined && !isNaN(v));
      const minVal = allVals.length ? Math.min(0, Math.floor(Math.min(...allVals) / 10) * 10) : 0;
      const maxVal = allVals.length ? Math.max(50, Math.min(100, Math.ceil(Math.max(...allVals) / 10) * 10 + 10)) : 100;

      const valueAxisConfig = {
        min: minVal,
        max: maxVal,
        grid: { color: 'var(--grid-color,rgba(0,0,0,0.05))' },
        ticks: {
          color: '#64748b',
          font: { size: 10.5, family: "'Be Vietnam Pro', system-ui, sans-serif" },
          callback: v => `${v}%`
        }
      };

      const categoryAxisConfig = {
        grid: { display: false },
        ticks: {
          color: '#334155',
          autoSkip: false,
          font: { size: 11, weight: '600', family: "'Be Vietnam Pro', system-ui, sans-serif" },
          callback: function(val) {
            return this.getLabelForValue(val);
          }
        }
      };

      overviewChartInst = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: datasets
        },
        options: {
          indexAxis: isHoriz ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: items => {
                  const idx = items[0]?.dataIndex ?? 0;
                  const item = topSkills[idx];
                  if (!item) return '';
                  const typeVi = item.skill_type_vi ? ` [${item.skill_type_vi}]` : '';
                  const indVi = item.industry ? ` · ${item.industry}` : '';
                  return `${item.skill}${typeVi}${indVi}`;
                },
                label: c => {
                  const raw = c.raw;
                  if (raw === null || raw === undefined) return ` ${c.dataset.label}: Chưa có dữ liệu`;
                  return ` ${c.dataset.label}: ${Number(raw).toFixed(1)}%`;
                }
              }
            }
          },
          scales: isHoriz
            ? { x: valueAxisConfig, y: categoryAxisConfig }
            : { x: categoryAxisConfig, y: valueAxisConfig }
        }
      });
    }

    function buildIndustryPie() {
      const ctx = document.getElementById('industryPieChart');
      if (!ctx) return;
      if (industryPieInst) {
        industryPieInst.destroy();
        industryPieInst = null;
      }

      const live = window.liveDashboardData;
      const avail = live && live.data_availability ? live.data_availability : null;
      const filters = live && live.filters ? live.filters : null;
      const dist = live && Array.isArray(live.industry_distribution) ? live.industry_distribution : [];
      const totalJobs = dist.reduce((acc, item) => acc + (item.count || 0), 0);

      const subEl = document.getElementById('industryPieChartSub');
      if (subEl && filters) {
        subEl.textContent = `Tỷ lệ tin tuyển dụng theo ngành · ${dashboardLocationLabel(filters.location_name)} · ${filters.period_label}`;
      }

      if (!live || !avail || !avail.has_job_data || totalJobs <= 0) {
        const msg = (avail && avail.empty_message)
          ? avail.empty_message
          : 'Chưa có dữ liệu tin tuyển dụng cho địa bàn và kỳ báo cáo được lựa chọn.';
        setChartEmptyState(ctx, msg);
        return;
      }

      clearChartEmptyState(ctx);

      const nonZeroOrAll = dist;
      const distinctColors = {
        'IT': '#3B82F6',
        'TOURISM': '#14B8A6',
        'LOGISTICS': '#F59E0B',
        'ACCOUNTING': '#8B5CF6',
        'tourism': '#14B8A6',
        'logistics': '#F59E0B',
        'economics': '#8B5CF6'
      };
      const palette = ['#3B82F6', '#14B8A6', '#F59E0B', '#8B5CF6'];
      industryPieInst = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: nonZeroOrAll.map(d => `${d.label} (${d.count.toLocaleString('vi-VN')})`),
          datasets: [{
            data: nonZeroOrAll.map(d => d.count),
            backgroundColor: nonZeroOrAll.map((d, idx) => d.color || distinctColors[d.key] || palette[idx % palette.length]),
            borderWidth: 0,
            hoverOffset: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { color: '#64748b', font: { size: 11, family: "'Be Vietnam Pro', system-ui, sans-serif" }, padding: 12 } },
            tooltip: {
              callbacks: {
                label: c => {
                  const pct = totalJobs > 0 ? ((c.raw / totalJobs) * 100).toFixed(1) : '0.0';
                  return ` ${nonZeroOrAll[c.dataIndex]?.label || c.label}: ${c.raw.toLocaleString('vi-VN')} tin (${pct}%)`;
                }
              }
            }
          }
        }
      });
    }

    // ══════════════════════════════════════════════════════
    //  YEAR-OVER-YEAR INDUSTRY SHIFT & TREND ANALYSIS (XU HƯỚNG CHUYỂN DỊCH NGÀNH — CHỈ JP 2025–2027)
    //  2025: 3,000 JP (SYNTHETIC_RECONSTRUCTED_2025) | 2026: 3,000 JP (998 Q2 Published + 2,002 Q3 RAW) | 2027: 3,000 JP (V1 Forecast)
    // ══════════════════════════════════════════════════════
    const TREND_DATA_MODE = 'jp_mysql_v1_forecast';

    function computeTrendBadge(growth, sharePp, isForecast = false) {
      if (sharePp >= 6 || growth >= 30) {
        return { text: '📈 Tăng tỷ trọng mạnh', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' };
      }
      if (growth >= 15 || sharePp >= 4) {
        return { text: '🚀 Tăng trưởng mạnh', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0' };
      }
      if (growth >= 5 || sharePp >= 1.5) {
        return { text: isForecast ? '🚀 Tăng trưởng rõ' : '🌱 Tăng trưởng nhẹ', color: '#0d9488', bg: '#f0fdfa', border: '#99f6e4' };
      }
      if (growth > -2 && growth < 5) {
        return { text: isForecast && growth > 0 ? '⚖️ Ổn định / Chọn lọc' : '⚖️ Ổn định', color: '#475569', bg: '#f1f5f9', border: '#cbd5e1' };
      }
      if (sharePp <= -5 || growth <= -15) {
        return { text: '📉 Giảm tỷ trọng', color: '#dc2626', bg: '#fef2f2', border: '#fecdd3' };
      }
      return { text: '📉 Giảm nhẹ tỷ trọng', color: '#d97706', bg: '#fffbeb', border: '#fde68a' };
    }

    function buildShiftModelsFromApi(payload) {
      const inds = payload.industries || [];
      const byCode = Object.fromEntries(inds.map(i => [i.code, i]));
      const it = byCode.IT || {};
      const log = byCode.LOGISTICS || {};
      const tou = byCode.TOURISM || {};
      const acc = byCode.ACCOUNTING || {};

      const fmtPct = v => `${v >= 0 ? '+' : ''}${Number(v).toFixed(2).replace('.', ',')}%`;

      return {
        yearShift: {
          '2025-2026': {
            fromYear: '2025',
            toYear: '2026',
            bannerTitle: 'KẾT LUẬN XU HƯỚNG TUYỂN DỤNG 2025–2026',
            bannerPeriod: 'Giai đoạn 2025 – 2026',
            tableSub: 'So sánh cơ cấu tin tuyển dụng 4 ngành trọng điểm trên phạm vi toàn quốc (2025 – 2026)',
            summary: `Trong bộ dữ liệu tuyển dụng giai đoạn 2025–2026, <strong>Kế toán – Tài chính (${fmtPct(acc.growth_2025_2026_pct)})</strong> và <strong>Logistics &amp; Xuất nhập khẩu (${fmtPct(log.growth_2025_2026_pct)})</strong> ghi nhận mức tăng số lượng JP rõ rệt. <strong>Du lịch &amp; Khách sạn tăng nhẹ (${fmtPct(tou.growth_2025_2026_pct)})</strong>, trong khi <strong>IT &amp; Công nghệ giảm (${String(it.growth_2025_2026_pct).replace('-', '−').replace('.', ',')}%)</strong> so với năm 2025.`,
            topWinner: { badge: '📊 KẾ TOÁN – TÀI CHÍNH', name: acc.name, growth: `${acc.growth_2025_2026_pct >= 0 ? '+' : ''}${acc.growth_2025_2026_pct}%`, unit: `JP (${acc.jp_2025.toLocaleString('vi-VN')} → ${acc.jp_2026.toLocaleString('vi-VN')})`, sub: `Tỷ trọng: ${acc.pct_2025}% → ${acc.pct_2026}% (${acc.share_pp_2025_2026 >= 0 ? '+' : ''}${acc.share_pp_2025_2026} đpt)` },
            runnerUp: { badge: '🚢 LOGISTICS & XNK', name: log.name, growth: `${log.growth_2025_2026_pct >= 0 ? '+' : ''}${log.growth_2025_2026_pct}%`, unit: `JP (${log.jp_2025.toLocaleString('vi-VN')} → ${log.jp_2026.toLocaleString('vi-VN')})`, sub: `Tỷ trọng: ${log.pct_2025}% → ${log.pct_2026}% (${log.share_pp_2025_2026 >= 0 ? '+' : ''}${log.share_pp_2025_2026} đpt)` },
            tourism: { badge: '✈️ DU LỊCH & KHÁCH SẠN', name: tou.name, growth: `${tou.growth_2025_2026_pct >= 0 ? '+' : ''}${tou.growth_2025_2026_pct}%`, unit: `JP (${tou.jp_2025.toLocaleString('vi-VN')} → ${tou.jp_2026.toLocaleString('vi-VN')})`, sub: `Tỷ trọng: ${tou.pct_2025}% → ${tou.pct_2026}% (${tou.share_pp_2025_2026 >= 0 ? '+' : ''}${tou.share_pp_2025_2026} đpt)` },
            decliner: { badge: '💻 IT & CÔNG NGHỆ', name: it.name, growth: `${it.growth_2025_2026_pct >= 0 ? '+' : ''}${it.growth_2025_2026_pct}%`, unit: `JP (${it.jp_2025.toLocaleString('vi-VN')} → ${it.jp_2026.toLocaleString('vi-VN')})`, sub: `Tỷ trọng: ${it.pct_2025}% → ${it.pct_2026}% (${it.share_pp_2025_2026 >= 0 ? '+' : ''}${it.share_pp_2025_2026} đpt)` },
            industries: inds.map(i => {
              const badge = computeTrendBadge(i.growth_2025_2026_pct, i.share_pp_2025_2026, false);
              return {
                key: i.code === 'LOGISTICS' ? 'logistics' : (i.code === 'TOURISM' ? 'tourism' : (i.code === 'ACCOUNTING' ? 'economics' : 'IT')),
                name: i.name,
                icon: i.icon,
                countFrom: i.jp_2025,
                pctFrom: i.pct_2025,
                countTo: i.jp_2026,
                pctTo: i.pct_2026,
                growth: i.growth_2025_2026_pct,
                sharePp: i.share_pp_2025_2026,
                trend: badge.text,
                trendColor: badge.color,
                trendBg: badge.bg,
                trendBorder: badge.border,
                color: i.color,
                drivers: (i.top_explicit_skills && i.top_explicit_skills.length)
                  ? `Kỹ năng JP nổi bật: ${i.top_explicit_skills.map(s => String(s).replace(/\s*\(\d+\)\s*$/, '').trim()).filter(Boolean).join(', ')}`
                  : 'Dữ liệu JP kiểm kê từ hệ thống'
              };
            })
          },
          '2026-2027': {
            fromYear: '2026',
            toYear: '2027 (Dự báo)',
            bannerTitle: 'KẾT LUẬN XU HƯỚNG TUYỂN DỤNG 2026–2027',
            versionBadge: 'PHIÊN BẢN V1 · CẬP NHẬT 11/2026 · DỰ BÁO THAM KHẢO',
            bannerPeriod: 'Giai đoạn 2026 – 2027 (Dự báo)',
            tableSub: 'Đối chiếu cơ cấu 4 ngành năm 2026 với kịch bản dự báo tham khảo V1 năm 2027 (3.000 JP)',
            summary: '<div style="margin-bottom:6px">Thị trường lao động Việt Nam đang chuyển dịch theo hướng <strong>ưu tiên kỹ năng số, AI và nhân lực chất lượng cao</strong>.</div><div style="margin-bottom:6px"><strong>Logistics</strong> có triển vọng tăng tuyển dụng; <strong>Du lịch – Khách sạn</strong> duy trì nhu cầu cao; <strong>Kinh tế – Tài chính</strong> tăng trưởng chọn lọc, tập trung vào Fintech và dữ liệu; trong khi <strong>IT – Công nghệ</strong> ổn định hoặc tăng nhẹ, ưu tiên AI, Cloud và DevOps.</div><div style="font-style:italic; color:var(--text2); margin-bottom:6px">Dự báo 2027 mang tính tham khảo, tổng hợp từ 4 báo cáo ngành.</div><div style="font-size:12px; color:var(--text3); line-height:1.5"><strong>Nguồn tổng hợp:</strong> TopCV, TopDev, ITviec, VietnamWorks, VietnamNet/VIR và các báo cáo thị trường lao động; Fitch Ratings được sử dụng làm nguồn tham khảo kinh tế vĩ mô.</div>',
            topWinner: { badge: '🚀 DỰ BÁO · LOGISTICS & XNK', name: log.name, growth: `${log.growth_2026_2027_pct >= 0 ? '+' : ''}${log.growth_2026_2027_pct}%`, unit: `JP dự báo (${log.jp_2026} → ${log.jp_2027_forecast})`, sub: `Tỷ trọng dự báo: ${log.pct_2026}% → ${log.pct_2027_forecast}% (${log.share_pp_2026_2027 >= 0 ? '+' : ''}${log.share_pp_2026_2027} đpt)` },
            runnerUp: { badge: '🔄 DỰ BÁO · KẾ TOÁN – TÀI CHÍNH', name: acc.name, growth: `${acc.growth_2026_2027_pct >= 0 ? '+' : ''}${acc.growth_2026_2027_pct}%`, unit: `JP dự báo (${acc.jp_2026} → ${acc.jp_2027_forecast})`, sub: `Tỷ trọng dự báo: ${acc.pct_2026}% → ${acc.pct_2027_forecast}% (${acc.share_pp_2026_2027 >= 0 ? '+' : ''}${acc.share_pp_2026_2027} đpt)` },
            tourism: { badge: '✈️ DỰ BÁO · DU LỊCH & KHÁCH SẠN', name: tou.name, growth: `${tou.growth_2026_2027_pct >= 0 ? '+' : ''}${tou.growth_2026_2027_pct}%`, unit: `JP dự báo (${tou.jp_2026} → ${tou.jp_2027_forecast})`, sub: `Tỷ trọng dự báo: ${tou.pct_2026}% → ${tou.pct_2027_forecast}% (${tou.share_pp_2026_2027 >= 0 ? '+' : ''}${tou.share_pp_2026_2027} đpt)` },
            decliner: { badge: '💻 DỰ BÁO · IT & CÔNG NGHỆ', name: it.name, growth: `${it.growth_2026_2027_pct >= 0 ? '+' : ''}${it.growth_2026_2027_pct}%`, unit: `JP dự báo (${it.jp_2026} → ${it.jp_2027_forecast})`, sub: `Tỷ trọng dự báo: ${it.pct_2026}% → ${it.pct_2027_forecast}% (${it.share_pp_2026_2027 >= 0 ? '+' : ''}${it.share_pp_2026_2027} đpt)` },
            industries: inds.map(i => {
              const badge = computeTrendBadge(i.growth_2026_2027_pct, i.share_pp_2026_2027, true);
              return {
                key: i.code === 'LOGISTICS' ? 'logistics' : (i.code === 'TOURISM' ? 'tourism' : (i.code === 'ACCOUNTING' ? 'economics' : 'IT')),
                name: i.name,
                icon: i.icon,
                countFrom: i.jp_2026,
                pctFrom: i.pct_2026,
                countTo: i.jp_2027_forecast,
                pctTo: i.pct_2027_forecast,
                growth: i.growth_2026_2027_pct,
                sharePp: i.share_pp_2026_2027,
                trend: badge.text,
                trendColor: badge.color,
                trendBg: badge.bg,
                trendBorder: badge.border,
                color: i.color,
                drivers: i.forecast_drivers
              };
            })
          }
        },
        lineData: {
          labels: ['2025', '2026', '2027 (Dự báo)'],
          datasets: inds.map(i => ({
            label: i.name,
            data: [i.jp_2025, i.jp_2026, i.jp_2027_forecast],
            borderColor: i.color,
            backgroundColor: i.color + '1A',
            tension: 0.28,
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 7,
            segment: {
              borderDash: ctx => ctx.p1DataIndex === 2 ? [6, 5] : undefined
            }
          }))
        }
      };
    }

    const _DEFAULT_SHIFT_PAYLOAD = {
      totals: { '2025': 3000, '2026': 3000, '2026_q2_published': 998, '2026_q3_raw': 2002, '2027_forecast': 3000 },
      industries: [
        { code: 'IT', name: 'IT & Công nghệ', icon: '💻', color: '#3B82F6', jp_2025: 1157, pct_2025: 38.57, jp_2026: 734, jp_2026_q2: 233, jp_2026_q3: 501, pct_2026: 24.47, jp_2027_forecast: 730, pct_2027_forecast: 24.33, growth_2025_2026_pct: -36.56, share_pp_2025_2026: -14.1, growth_2026_2027_pct: -0.54, share_pp_2026_2027: -0.14, top_explicit_skills: [], forecast_trend: '⚖️ Ổn định, ưu tiên AI/Cloud', forecast_drivers: 'Ưu tiên kỹ sư AI, Cloud, DevOps và An toàn thông tin' },
        { code: 'LOGISTICS', name: 'Logistics & XNK', icon: '🚢', color: '#F59E0B', jp_2025: 622, pct_2025: 20.73, jp_2026: 784, jp_2026_q2: 277, jp_2026_q3: 507, pct_2026: 26.13, jp_2027_forecast: 850, pct_2027_forecast: 28.33, growth_2025_2026_pct: 26.05, share_pp_2025_2026: 5.4, growth_2026_2027_pct: 8.42, share_pp_2026_2027: 2.2, top_explicit_skills: [], forecast_trend: '🚀 Triển vọng tăng tuyển dụng', forecast_drivers: 'Mở rộng hạ tầng logistics, chuỗi lạnh và xuất nhập khẩu' },
        { code: 'TOURISM', name: 'Du lịch & Khách sạn', icon: '✈️', color: '#14B8A6', jp_2025: 677, pct_2025: 22.57, jp_2026: 738, jp_2026_q2: 238, jp_2026_q3: 500, pct_2026: 24.6, jp_2027_forecast: 675, pct_2027_forecast: 22.5, growth_2025_2026_pct: 9.01, share_pp_2025_2026: 2.03, growth_2026_2027_pct: -8.54, share_pp_2026_2027: -2.1, top_explicit_skills: [], forecast_trend: '⚖️ Duy trì nhu cầu cao', forecast_drivers: 'Duy trì nhu cầu dịch vụ lưu trú, lữ hành và vận hành số' },
        { code: 'ACCOUNTING', name: 'Kế toán – Tài chính', icon: '📊', color: '#8B5CF6', jp_2025: 544, pct_2025: 18.13, jp_2026: 744, jp_2026_q2: 250, jp_2026_q3: 494, pct_2026: 24.8, jp_2027_forecast: 745, pct_2027_forecast: 24.83, growth_2025_2026_pct: 36.76, share_pp_2025_2026: 6.67, growth_2026_2027_pct: 0.13, share_pp_2026_2027: 0.03, top_explicit_skills: [], forecast_trend: '🔄 Tăng trưởng rất chọn lọc', forecast_drivers: 'Chọn lọc vị trí Fintech, phân tích dữ liệu tài chính & kiểm soát rủi ro' }
      ]
    };

    let _shiftModels = buildShiftModelsFromApi(_DEFAULT_SHIFT_PAYLOAD);
    let YEAR_SHIFT_DATA = _shiftModels.yearShift;
    let MULTI_YEAR_LINE_DATA = _shiftModels.lineData;

    let industryTrendLineInst = null;
    let industryShiftCompareInst = null;
    let currentShiftPeriodKey = '2025-2026';

    async function initYearShiftSection() {
      renderYearShiftData(currentShiftPeriodKey);
      buildIndustryTrendLineChart();
      buildIndustryShiftCompareChart(currentShiftPeriodKey);
      try {
        const apiBase = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : 'http://localhost:8000';
        const activePeriod = (typeof currentPeriod !== 'undefined' && currentPeriod) ? String(currentPeriod) : '2026_ALL';
        const shiftYear = activePeriod.startsWith('2025') ? 2025 : 2026;
        const resp = await fetch(`${apiBase}/api/dashboard/industry-shift-jp?year=${shiftYear}`);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.industries && data.industries.length === 4) {
            _shiftModels = buildShiftModelsFromApi(data);
            YEAR_SHIFT_DATA = _shiftModels.yearShift;
            MULTI_YEAR_LINE_DATA = _shiftModels.lineData;
            renderYearShiftData(currentShiftPeriodKey);
            buildIndustryTrendLineChart();
            buildIndustryShiftCompareChart(currentShiftPeriodKey);
          }
        }
      } catch (e) {
        console.warn('industry-shift-jp fetch fallback:', e);
      }
    }

    function selectShiftPeriod(periodKey, btnEl) {
      currentShiftPeriodKey = periodKey;
      document.querySelectorAll('.shift-period-pill').forEach(btn => {
        btn.classList.remove('active');
        btn.style.background = 'none';
        btn.style.color = 'var(--text2)';
        btn.style.fontWeight = '600';
        btn.style.boxShadow = 'none';
      });
      if (btnEl) {
        btnEl.classList.add('active');
        btnEl.style.background = 'var(--primary)';
        btnEl.style.color = '#ffffff';
        btnEl.style.fontWeight = '800';
        btnEl.style.boxShadow = '0 2px 8px rgba(15,163,158,0.3)';
      }
      renderYearShiftData(periodKey);
      buildIndustryShiftCompareChart(periodKey);
    }

    function toggleSourceReportsPanel() {
      const panel = document.getElementById('sourceReportsPanel');
      if (!panel) return;
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    }

    function toggleMethodNotePanel() {
      const panel = document.getElementById('methodNotePanel');
      if (!panel) return;
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    }

    function toggleShiftFormulaPopover() {
      const pop = document.getElementById('shiftFormulaPopover');
      if (!pop) return;
      pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
    }

    function renderYearShiftData(periodKey) {
      const shiftData = YEAR_SHIFT_DATA[periodKey] || YEAR_SHIFT_DATA['2025-2026'];
      if (!shiftData) return;

      const titleWrapEl = document.getElementById('shiftBannerTitleWrap');
      const versionBadgeEl = document.getElementById('shiftBannerVersionBadge');
      const periodTextEl = document.getElementById('shiftBannerPeriodText');
      const descEl = document.getElementById('shiftBannerDescription');
      const chartTitleEl = document.getElementById('shiftCompareChartTitle');
      const thFrom = document.getElementById('thYearFrom');
      const thTo = document.getElementById('thYearTo');
      const tableSub = document.getElementById('shiftTableSubText');
      const tbody = document.getElementById('industryShiftTableBody');

      if (titleWrapEl) {
        if (shiftData.bannerTitle) {
          titleWrapEl.textContent = shiftData.bannerTitle;
        } else {
          titleWrapEl.innerHTML = `KẾT LUẬN CHUYỂN DỊCH TỪ HỆ THỐNG AI (<span id="shiftBannerPeriodText">${shiftData.bannerPeriod}</span>)`;
        }
      }
      if (versionBadgeEl) {
        if (shiftData.versionBadge) {
          versionBadgeEl.textContent = shiftData.versionBadge;
          versionBadgeEl.style.display = 'block';
        } else {
          versionBadgeEl.style.display = 'none';
        }
      }
      if (periodTextEl && !shiftData.bannerTitle) periodTextEl.textContent = shiftData.bannerPeriod;
      if (descEl) descEl.innerHTML = shiftData.summary;

      const setCard = (prefix, obj) => {
        if (!obj) return;
        const badgeEl = document.getElementById(prefix + 'Badge');
        const nameEl = document.getElementById(prefix + 'Name');
        const grEl = document.getElementById(prefix + 'Growth');
        const unitEl = document.getElementById(prefix + 'Unit');
        const subEl = document.getElementById(prefix + 'Sub');
        if (badgeEl && obj.badge) badgeEl.textContent = obj.badge;
        if (nameEl) nameEl.textContent = obj.name;
        if (grEl) {
          grEl.textContent = obj.growth;
          if (String(obj.growth).startsWith('-')) grEl.style.color = '#dc2626';
          else if (String(obj.growth).startsWith('+')) grEl.style.color = '#059669';
        }
        if (unitEl && obj.unit) unitEl.textContent = obj.unit;
        if (subEl) subEl.textContent = obj.sub;
      };

      setCard('shiftStatTopWinner', shiftData.topWinner);
      setCard('shiftStatRunnerUp', shiftData.runnerUp);
      // Card 3: Du lịch & Khách sạn (hỗ trợ cả id shiftStatAgri và shiftStatTourism)
      setCard('shiftStatAgri', shiftData.tourism);
      setCard('shiftStatTourism', shiftData.tourism);
      setCard('shiftStatDecliner', shiftData.decliner);

      const scopeChipEl = document.getElementById('shiftTableScopeChip');
      if (scopeChipEl && shiftData.scopeChip) scopeChipEl.textContent = shiftData.scopeChip;
      if (chartTitleEl) chartTitleEl.textContent = `So Sánh Cơ Cấu Tỷ Trọng (${shiftData.fromYear} vs ${shiftData.toYear})`;
      if (thFrom) thFrom.textContent = `NĂM ${shiftData.fromYear}`;
      if (thTo) thTo.textContent = `NĂM ${shiftData.toYear}`;
      if (tableSub) tableSub.textContent = shiftData.tableSub || `Bộ số liệu đối sánh 4 ngành (${shiftData.fromYear} – ${shiftData.toYear})`;

      const iconMap = { IT: '💻', logistics: '🚢', tourism: '✈️', economics: '📊' };

      if (tbody) {
        tbody.innerHTML = (shiftData.industries || []).map(ind => {
          const hasGrowth = ind.growth !== null && ind.growth !== undefined;
          const isPos = hasGrowth ? ind.growth >= 0 : true;
          const deltaColor = hasGrowth ? (isPos ? '#059669' : '#dc2626') : '#64748b';
          const deltaBg = hasGrowth ? (isPos ? '#ecfdf5' : '#fef2f2') : '#f1f5f9';
          const deltaBorder = hasGrowth ? (isPos ? '#a7f3d0' : '#fecdd3') : '#e2e8f0';
          const deltaLabel = hasGrowth ? `${ind.growth > 0 ? '+' : ''}${ind.growth}% ${isPos ? '↗' : '↘'}` : '—';
          const ppLabel = (ind.sharePp !== null && ind.sharePp !== undefined)
            ? `<div style="font-size:11px; color:var(--text3); margin-top:3px">${ind.sharePp > 0 ? '+' : ''}${ind.sharePp} đpt</div>`
            : '';

          const fromCell = `<strong>${Number(ind.countFrom).toLocaleString('vi-VN')}</strong> tin <br/><span style="font-size:11px; color:var(--text3)">(${ind.pctFrom !== null ? ind.pctFrom + '%' : '—'})</span>`;
          const toCell = `<strong>${Number(ind.countTo).toLocaleString('vi-VN')}</strong> tin <br/><span style="font-size:11px; color:var(--primary); font-weight:800">(${ind.pctTo !== null ? ind.pctTo + '%' : '—'})</span>`;
          const toPct = ind.pctTo !== null ? ind.pctTo : 0;
          const fromPct = ind.pctFrom !== null ? ind.pctFrom : 0;
          const statusText = ind.trend || (ind.growth > 15 ? '🚀 Tăng trưởng mạnh' : (ind.growth >= 0 ? '⚖️ Ổn định' : '📉 Thu hẹp'));

          return `
            <tr style="border-bottom:1px solid var(--border); transition:background 0.15s" onmouseover="this.style.background='var(--bg3)'" onmouseout="this.style.background='transparent'">
              <td style="padding:14px 12px; font-weight:800; color:var(--text)">
                <span style="font-size:16px; margin-right:6px">${ind.icon || iconMap[ind.key] || '📌'}</span> ${ind.name}
              </td>
              <td style="padding:14px 12px; text-align:center; color:var(--text2)">${fromCell}</td>
              <td style="padding:14px 12px; text-align:center; color:var(--text); font-weight:700">
                ${toCell}
              </td>
              <td style="padding:14px 12px; text-align:center">
                <span style="background:${deltaBg}; border:1px solid ${deltaBorder}; color:${deltaColor}; padding:4px 10px; border-radius:9999px; font-weight:700; font-size:11.5px; display:inline-flex; align-items:center; gap:4px">
                  ${deltaLabel}
                </span>
                ${ppLabel}
              </td>
              <td style="padding:14px 12px; min-width:180px">
                <div style="font-size:11px; color:var(--text3); margin-bottom:4px; display:flex; justify-content:space-between">
                  <span>${fromPct}%</span>
                  <span style="color:var(--primary); font-weight:700">${toPct}%</span>
                </div>
                <div style="height:8px; border-radius:9999px; background:var(--bg3); display:flex; overflow:hidden">
                  <div style="width:${Math.min(100, toPct)}%; background:${ind.color || '#0fa39e'}; border-radius:9999px"></div>
                </div>
              </td>
              <td style="padding:14px 12px">
                <span style="padding:4px 10px; border-radius:9999px; font-size:11.5px; white-space:nowrap; background:${ind.trendBg || '#f1f5f9'}; border:1px solid ${ind.trendBorder || '#e2e8f0'}; color:${ind.trendColor || '#334155'}; font-weight:700; display:inline-block">
                  ${statusText}
                </span>
              </td>
              <td style="padding:14px 12px; font-size:12px; color:var(--text2); max-width:260px; line-height:1.4">
                ${ind.drivers || 'Dữ liệu tham khảo chuyển dịch cơ cấu ngành'}
              </td>
            </tr>
          `;
        }).join('');
      }
    }

    function buildIndustryTrendLineChart() {
      const ctx = document.getElementById('industryTrendLineChart');
      if (!ctx) return;
      if (industryTrendLineInst) {
        industryTrendLineInst.destroy();
        industryTrendLineInst = null;
      }
      clearChartEmptyState(ctx);

      industryTrendLineInst = new Chart(ctx, {
        type: 'line',
        data: {
          labels: MULTI_YEAR_LINE_DATA.labels,
          datasets: MULTI_YEAR_LINE_DATA.datasets.map(ds => ({
            label: ds.label,
            data: ds.data,
            borderColor: ds.borderColor,
            backgroundColor: ds.backgroundColor,
            tension: ds.tension || 0.28,
            borderWidth: ds.borderWidth || 3,
            pointRadius: ds.pointRadius || 5,
            pointHoverRadius: ds.pointHoverRadius || 7,
            segment: ds.segment
          }))
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: '#64748b', font: { size: 11, family: 'Be Vietnam Pro' }, padding: 12, usePointStyle: true, boxWidth: 8 }
            },
            tooltip: {
              callbacks: {
                title: items => {
                  const idx = items && items.length ? items[0].dataIndex : 0;
                  if (idx === 0) return '2025 — Số liệu tham khảo (3.000 JP)';
                  if (idx === 1) return '2026 — Dữ liệu thu thập (3.000 JP)';
                  return '2027 (Dự báo) — Dự báo tham khảo V1 (3.000 JP)';
                },
                label: c => {
                  const idx = c.dataIndex;
                  const unit = idx === 2 ? 'tin dự báo' : 'tin tuyển dụng';
                  return ` ${c.dataset.label}: ${Number(c.parsed.y).toLocaleString('vi-VN')} ${unit}`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { color: 'var(--grid-color, rgba(0,0,0,0.04))' },
              ticks: { color: '#64748b', font: { size: 11, family: 'Be Vietnam Pro', weight: '600' } }
            },
            y: {
              beginAtZero: true,
              suggestedMax: 1400,
              grid: { color: 'var(--grid-color, rgba(0,0,0,0.04))' },
              ticks: { color: '#64748b', font: { size: 10 } },
              title: { display: true, text: 'Số lượng tin tuyển dụng (JP)', color: '#64748b', font: { size: 10 } }
            }
          }
        }
      });
    }

    function buildIndustryShiftCompareChart(periodKey) {
      const ctx = document.getElementById('industryShiftCompareChart');
      if (!ctx) return;
      if (industryShiftCompareInst) {
        industryShiftCompareInst.destroy();
        industryShiftCompareInst = null;
      }
      clearChartEmptyState(ctx);

      const shiftData = YEAR_SHIFT_DATA[periodKey] || YEAR_SHIFT_DATA['2025-2026'];
      const inds = shiftData.industries || [];

      const labels = inds.map(i => {
        if (i.name.includes(' & ')) {
          const parts = i.name.split(' & ');
          return [parts[0], '& ' + parts[1]];
        }
        if (i.name.includes(' – ')) {
          const parts = i.name.split(' – ');
          return [parts[0], '– ' + parts[1]];
        }
        return i.name;
      });

      const datasets = [
        {
          label: `Năm ${shiftData.fromYear} (%)`,
          data: inds.map(i => i.pctFrom),
          backgroundColor: 'rgba(148, 163, 184, 0.72)',
          borderRadius: 5,
          barPercentage: 0.8,
          categoryPercentage: 0.75
        },
        {
          label: `Năm ${shiftData.toYear} (%)`,
          data: inds.map(i => i.pctTo),
          backgroundColor: inds.map(i => i.color || '#0fa39e'),
          borderRadius: 5,
          barPercentage: 0.8,
          categoryPercentage: 0.75
        }
      ];

      industryShiftCompareInst = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: datasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: '#64748b', font: { size: 11, family: 'Be Vietnam Pro' }, padding: 10 }
            },
            tooltip: {
              callbacks: {
                label: c => {
                  if (c.raw === null || c.raw === undefined) return ` ${c.dataset.label}: Chưa có dữ liệu`;
                  return ` ${c.dataset.label}: ${Number(c.raw).toFixed(1)}% thị phần (4 ngành)`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { color: 'var(--grid-color, rgba(0,0,0,0.04))' },
              ticks: {
                color: '#64748b',
                font: { size: 10.5, family: 'Be Vietnam Pro', weight: '600' },
                autoSkip: false,
                maxRotation: 0,
                minRotation: 0
              }
            },
            y: {
              beginAtZero: true,
              grid: { color: 'var(--grid-color, rgba(0,0,0,0.04))' },
              ticks: {
                color: '#64748b',
                font: { size: 10 },
                callback: v => `${v}%`
              },
              title: { display: true, text: 'Tỷ trọng thị phần 4 ngành (%)', color: '#64748b', font: { size: 10 } }
            }
          }
        }
      });
    }

    // ══════════════════════════════════════════════════════
    //  SOFT SKILLS CHARTS (TOP 5 GỘP CỘT & ĐƯỜNG XU HƯỚNG)
    // ══════════════════════════════════════════════════════
    let softSkillsDisplayCount = 5; // Mặc định hiển thị Top 5 skill nghề trọng điểm để không bị sít
    let softBarChartAxis = 'x'; // 'x' for vertical column, 'y' for horizontal bar
    let softTrendActiveMetric = 'gap'; // 'gap' or 'demand'
    let modalSoftFilterIndustry = 'all';
    let modalSoftBarAxis = 'y'; // Trong modal mở rộng mặc định thanh ngang thoáng đãng

    // Dữ liệu chuỗi thời gian 7 quý gần nhất (Q1/2025 -> Q3/2026)
    const SOFT_SKILLS_TREND_DATA = {
      quarters: ['Q1/2025', 'Q2/2025', 'Q3/2025', 'Q4/2025', 'Q1/2026', 'Q2/2026', 'Q3/2026 (Hiện tại)'],
      skills: [
        {
          name: 'Tiếng Anh (IT & Logistics)',
          color: '#8b5cf6',
          demandHistory: [65.0, 68.4, 71.2, 74.0, 76.5, 78.0, 79.8],
          gapHistory: [28.0, 31.2, 33.5, 36.0, 38.2, 39.5, 40.6]
        },
        {
          name: 'Tư duy phản biện (Fintech & AI)',
          color: '#0ea5e9',
          demandHistory: [48.0, 52.5, 57.0, 61.8, 65.4, 68.7, 71.3],
          gapHistory: [18.5, 22.0, 26.1, 29.8, 33.0, 35.2, 36.7]
        },
        {
          name: 'Giao tiếp (Du lịch & Dịch vụ)',
          color: '#ef4444',
          demandHistory: [78.0, 80.2, 82.5, 84.1, 85.8, 87.2, 88.4],
          gapHistory: [30.5, 31.8, 32.9, 34.0, 35.1, 35.8, 36.3]
        },
        {
          name: 'Giải quyết vấn đề (CNTT & Kỹ thuật)',
          color: '#f59e0b',
          demandHistory: [70.0, 72.5, 75.0, 77.2, 79.5, 81.0, 82.6],
          gapHistory: [26.0, 27.8, 29.5, 31.2, 32.8, 33.6, 34.3]
        },
        {
          name: 'Thích nghi (Tech & GenAI)',
          color: '#10b981',
          demandHistory: [35.0, 38.5, 42.0, 46.2, 49.8, 52.5, 55.4],
          gapHistory: [8.0, 9.5, 10.8, 12.0, 13.1, 13.8, 14.2]
        }
      ]
    };

    window.softSkillsActiveIndustry = 'all';

