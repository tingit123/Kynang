    function getTop10SkillsForIndustry(indKey) {
      if (typeof getFilteredIndustrySkills === 'function') {
        return getFilteredIndustrySkills(indKey).slice(0, 10);
      }
      const ind = INDUSTRY_DATA[indKey || 'IT'];
      if (!ind || !ind.skills) return [];
      const sorted = [...ind.skills].sort((a, b) => (b.gap || 0) - (a.gap || 0));
      return sorted.slice(0, 10);
    }

    function renderIndustryTop10Chart(indKey) {
      const activeKey = indKey || currentIndustry || 'IT';
      const canvas = document.getElementById('industryTop10BarChart');
      if (!canvas) return;

      if (industryTop10ChartInst) {
        industryTop10ChartInst.destroy();
        industryTop10ChartInst = null;
      }

      const ind = INDUSTRY_DATA[activeKey];
      const badge = document.getElementById('industryBarChartBadge');
      if (badge && ind) badge.textContent = ind.label;

      const top10 = dashboardIndustryChartSkills(activeKey, 'industry');
      if (!ind || !top10 || top10.length === 0) {
        const msg = (window.liveDashboardData && window.liveDashboardData.data_availability && window.liveDashboardData.data_availability.empty_message)
          || 'Chưa có dữ liệu kỹ năng ngành cho địa bàn và kỳ báo cáo được lựa chọn.';
        setChartEmptyState(canvas, msg);
        return;
      }

      clearChartEmptyState(canvas);
      const labels = top10.map(s => s.skill);
      const demands = top10.map(s => s.demand);
      const supplies = top10.map(s => s.supply);
      const gaps = top10.map(s => s.gap);
      const validGaps = gaps.filter(g => typeof g === 'number' && !isNaN(g));
      const meanGap = validGaps.length > 0 ? Math.round(validGaps.reduce((a, b) => a + b, 0) / validGaps.length) : 0;

      const avgGapLinePlugin = {
        id: 'avgGapLinePlugin',
        afterDatasetsDraw(chart) {
          if (meanGap <= 0) return;
          const { ctx: c, chartArea: { left, right }, scales: { y } } = chart;
          const yPos = y.getPixelForValue(meanGap);
          c.save();
          // Dashed purple line
          c.beginPath();
          c.setLineDash([4, 4]);
          c.strokeStyle = '#7B42F6';
          c.lineWidth = 1.6;
          c.moveTo(left, yPos);
          c.lineTo(right, yPos);
          c.stroke();
          c.setLineDash([]);

          // Floating purple pill badge on the right: "Avg XX%"
          const label = `Avg ${meanGap}%`;
          c.font = "800 11.5px 'Inter', 'Be Vietnam Pro', sans-serif";
          const txtW = c.measureText(label).width;
          const padX = 12;
          const boxW = txtW + padX * 2;
          const boxH = 26;
          const boxX = right - boxW - 10;
          const boxY = yPos - boxH / 2;

          c.shadowColor = 'rgba(123, 66, 246, 0.35)';
          c.shadowBlur = 10;
          c.shadowOffsetY = 3;
          c.fillStyle = '#7B42F6';
          c.beginPath();
          c.roundRect(boxX, boxY, boxW, boxH, 8);
          c.fill();

          c.shadowColor = 'transparent';
          c.fillStyle = '#FFFFFF';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(label, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
          c.restore();
        }
      };

      industryTop10ChartInst = dashboardCreateSkillChart(canvas, {
        type: 'bar',
        plugins: [avgGapLinePlugin],
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Nhu cầu (Demand)',
              data: demands,
              backgroundColor: '#1D63ED',
              hoverBackgroundColor: '#1550C9',
              borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 },
              borderSkipped: false,
              barPercentage: 0.78,
              categoryPercentage: 0.68
            },
            {
              label: 'Cung lao động (Supply)',
              data: supplies,
              backgroundColor: '#0EA885',
              hoverBackgroundColor: '#0A8B6D',
              borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 },
              borderSkipped: false,
              barPercentage: 0.78,
              categoryPercentage: 0.68
            },
            {
              label: 'Thiếu hụt (Gap)',
              data: gaps,
              backgroundColor: '#7B42F6',
              hoverBackgroundColor: '#662CE3',
              borderRadius: { topLeft: 6, topRight: 6, bottomLeft: 2, bottomRight: 2 },
              borderSkipped: false,
              barPercentage: 0.78,
              categoryPercentage: 0.68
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
            legend: {
              display: false
            },
            tooltip: {
              backgroundColor: 'rgba(22, 21, 27, 0.94)',
              titleFont: { family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif", weight: '800', size: 13 },
              bodyFont: { family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif", weight: '600', size: 12 },
              padding: 12,
              cornerRadius: 12,
              callbacks: {
                label: function(context) {
                  if (context.raw === null || context.raw === undefined) {
                    return `  ${context.dataset.label}: Chưa có dữ liệu`;
                  }
                  return `  ${context.dataset.label}: ${context.raw}%`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: {
                display: true,
                color: 'rgba(22, 21, 27, 0.08)',
                lineWidth: 1
              },
              border: {
                color: 'rgba(22, 21, 27, 0.14)'
              },
              ticks: {
                font: { family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif", weight: '700', size: 11 },
                color: '#57535F',
                maxRotation: 24,
                minRotation: 0
              }
            },
            y: {
              min: 0,
              max: 100,
              grid: {
                display: true,
                color: 'rgba(22, 21, 27, 0.08)'
              },
              border: {
                dash: [3, 3],
                color: 'rgba(22, 21, 27, 0.14)'
              },
              ticks: {
                font: { family: "'Inter', 'Be Vietnam Pro', system-ui, sans-serif", weight: '700', size: 11.5 },
                color: '#57535F',
                stepSize: 10,
                callback: function(val) {
                  return val + '%';
                }
              }
            }
          }
        }
      }, 'industry');
      dashboardOrientSkillChart(industryTop10ChartInst, 'industry');
    }

    function renderAdminIndustryPills() {
      const container = document.getElementById('adminIndustryPills');
      if (!container) return;

      const list = (window.dashboardDataMode === 'mysql')
        ? EXPLORE_INDUSTRIES.filter(item => item.key !== 'agriculture')
        : EXPLORE_INDUSTRIES;

      if (window.dashboardDataMode === 'mysql' && currentAdminIndustry === 'agriculture') {
        currentAdminIndustry = 'IT';
      }

      container.innerHTML = list.map(item => {
        const isActive = item.key === currentAdminIndustry;
        const bgStyle = isActive
          ? 'background:var(--primary);color:#ffffff;border:none;font-weight:700;box-shadow:0 4px 12px rgba(15,163,158,0.3);'
          : 'background:var(--bg3);color:var(--text);border:1px solid var(--border);font-weight:600;';
        return `<button type="button" onclick="switchAdminIndustry('${item.key}')" style="${bgStyle}border-radius:10px;padding:7px 14px;font-size:12.5px;cursor:pointer;transition:all 0.15s ease">${item.name}</button>`;
      }).join('');
    }

    function switchAdminIndustry(key) {
      currentAdminIndustry = key;
      renderAdminIndustryPills();
      renderAdminIndustryChart(key);
    }

    function renderAdminIndustryChart(indKey) {
      const activeKey = indKey || currentAdminIndustry || 'IT';
      const canvas = document.getElementById('adminIndustryTop10BarChart');
      if (!canvas) return;

      if (adminIndustryTop10ChartInst) {
        adminIndustryTop10ChartInst.destroy();
        adminIndustryTop10ChartInst = null;
      }

      const ind = INDUSTRY_DATA[activeKey];
      const activeLabel = document.getElementById('adminIndustryActiveLabel');
      if (activeLabel && ind) activeLabel.textContent = ind.label;

      const top10 = dashboardIndustryChartSkills(activeKey, 'admin');
      if (!ind || !top10 || top10.length === 0) {
        const msg = (window.liveDashboardData && window.liveDashboardData.data_availability && window.liveDashboardData.data_availability.empty_message)
          || 'Chưa có dữ liệu kỹ năng ngành cho địa bàn và kỳ báo cáo được lựa chọn.';
        setChartEmptyState(canvas, msg);
        return;
      }

      clearChartEmptyState(canvas);
      const labels = top10.map(s => s.skill);
      const demands = top10.map(s => s.demand);
      const supplies = top10.map(s => s.supply);
      const gaps = top10.map(s => s.gap);

      const isLiveMode = (window.dashboardDataMode === 'mysql');
      const hasSupply = top10.some(s => s.supply !== null && s.supply !== undefined);

      const chartDatasets = (isLiveMode && !hasSupply)
        ? [
            {
              label: 'Nhu cầu (Demand)',
              data: demands,
              backgroundColor: '#0284c7',
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.85,
              categoryPercentage: 0.75
            }
          ]
        : [
            {
              label: 'Nhu cầu (Demand)',
              data: demands,
              backgroundColor: '#1D63ED',
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.85,
              categoryPercentage: 0.75
            },
            {
              label: 'Nguồn cung (Supply)',
              data: supplies,
              backgroundColor: '#0EA885',
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.85,
              categoryPercentage: 0.75
            },
            {
              label: 'Chênh lệch (Gap)',
              data: gaps,
              backgroundColor: '#7B42F6',
              borderRadius: 6,
              borderSkipped: false,
              barPercentage: 0.85,
              categoryPercentage: 0.75
            }
          ];

      adminIndustryTop10ChartInst = dashboardCreateSkillChart(canvas, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: chartDatasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'index',
            intersect: false
          },
          plugins: {
            legend: {
              display: false
            },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              titleFont: { family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '700', size: 13 },
              bodyFont: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 12 },
              padding: 12,
              cornerRadius: 10,
              callbacks: {
                label: function(context) {
                  if (context.raw === null || context.raw === undefined) {
                    return `  ${context.dataset.label}: Chưa có dữ liệu`;
                  }
                  return `  ${context.dataset.label}: ${context.raw}%`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: {
                display: true,
                color: 'rgba(0, 0, 0, 0.05)'
              },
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
              grid: {
                display: true,
                color: 'rgba(0, 0, 0, 0.06)'
              },
              ticks: {
                font: { family: "'Be Vietnam Pro', system-ui, sans-serif", weight: '600', size: 11 },
                color: '#64748b',
                stepSize: 10,
                callback: function(val) {
                  return val + '%';
                }
              }
            }
          }
        }
      }, 'admin');
      dashboardOrientSkillChart(adminIndustryTop10ChartInst, 'admin');
    }


    // ══════════════════════════════════════════════════════
    //  MULTI-LOCATION & QUARTER SIMULATION ENGINE (2025 – 2026)
    // ══════════════════════════════════════════════════════
    let currentGlobalLocation = (() => {
      try { return localStorage.getItem('skillled.reportingLocation') || 'all'; }
      catch (_) { return 'all'; }
    })();
    let currentGlobalQuarter = (() => {
      try {
        const saved = localStorage.getItem('skillled.reportingPeriod');
        if (saved === '2026_Q1' || saved === '2026_Q4') return '2026_ALL';
        return /^(2025|2026)_(ALL|Q[1-4])$/.test(saved || '') ? saved : '2026_ALL';
      } catch (_) { return '2026_ALL'; }
    })();
    ['publicQuarterSelect', 'empRankQuarterSelect', 'softSkillsQuarterSelect', 'adminQuarterSelect', 'industryQuarterSelect'].forEach(id => {
      const el = document.getElementById(id); if (el && [...el.options].some(o => o.value === currentGlobalQuarter)) el.value = currentGlobalQuarter;
    });

    const SIMULATED_DATA_BY_LOCATION = {
      all: {
        name: "Cả nước (Toàn quốc)",
        kpi: {
          "2026": { jobs: "3,007", cvs: "1,506", gap: "15.0%", skills: "76", salary: "16–38tr", subtitle: "Dữ liệu tổng hợp toàn quốc từ 3.007 Job Postings (TopCV) · 1.506 CV Khảo sát (Hà Nội, TP.HCM, ĐBSCL) · Skill Lens Lab 2026" },
          "2025": { jobs: "2,657", cvs: "1,326", gap: "15.0%", skills: "76", salary: "14–32tr", subtitle: "Dữ liệu đối sánh hệ thống Skill Lens Lab toàn quốc năm 2025" }
        },
        skills: {
          "2026": [
            { skill: "Python (AI/Backend)", demand: 89.4, supply: 33.9, gap: 55.5 },
            { skill: "Machine Learning (AI)", demand: 84.6, supply: 36.6, gap: 48.0 },
            { skill: "Docker & Cloud DevOps", demand: 82.0, supply: 38.0, gap: 44.0 },
            { skill: "Cybersecurity & Mạng", demand: 78.2, supply: 38.2, gap: 40.0 },
            { skill: "Kubernetes & Microservices", demand: 74.0, supply: 38.0, gap: 36.0 },
            { skill: "ReactJS & Mobile App", demand: 72.0, supply: 38.0, gap: 34.0 },
            { skill: "Data Analysis (Phân tích dữ liệu)", demand: 68.0, supply: 34.0, gap: 34.0 },
            { skill: "SQL & Cơ sở dữ liệu lớn", demand: 64.0, supply: 32.0, gap: 32.0 },
            { skill: "IoT & Cảm biến thông minh", demand: 60.0, supply: 30.0, gap: 30.0 },
            { skill: "Git & Quản lý mã nguồn", demand: 50.0, supply: 26.0, gap: 24.0 }
          ],
          "2025": [
            { skill: "Python (AI/Backend)", demand: 74.2, supply: 48.5, gap: 25.7 },
            { skill: "Docker & Cloud DevOps", demand: 69.1, supply: 42.3, gap: 26.8 },
            { skill: "Tiếng Anh chuyên ngành", demand: 78.5, supply: 43.1, gap: 35.4 },
            { skill: "Giải quyết vấn đề", demand: 72.0, supply: 58.2, gap: 13.8 },
            { skill: "Cybersecurity & Mạng", demand: 61.4, supply: 36.2, gap: 25.2 }
          ]
        },
        pie: {
          "2026": [1150, 680, 520, 420, 237],
          "2025": [980, 590, 470, 380, 237]
        }
      },
      HN: {
        name: "Hà Nội",
        kpi: {
          "2026": { jobs: "1,000", cvs: "500", gap: "39.2%", skills: "68", salary: "18–42tr", subtitle: "Dữ liệu Hà Nội 2026 · 1,000 Job Postings (TopCV) · 500 CV · Thế mạnh AI, Big Data & Tài chính" },
          "2025": { jobs: "800", cvs: "400", gap: "31.5%", skills: "56", salary: "15–32tr", subtitle: "Dữ liệu đối sánh năm 2025 tại Hà Nội · 800 Job Postings · 400 CV Sinh viên" }
        },
        skills: {
          "2026": [
            { skill: "Python AI & LLM", demand: 93.5, supply: 44.2, gap: 49.3 },
            { skill: "Tiếng Anh chuyên ngành", demand: 90.2, supply: 48.1, gap: 42.1 },
            { skill: "Cybersecurity (Bảo mật)", demand: 86.4, supply: 36.6, gap: 49.8 },
            { skill: "Giải quyết vấn đề", demand: 85.1, supply: 53.4, gap: 31.7 },
            { skill: "Data Analyst & BI", demand: 81.5, supply: 39.2, gap: 42.3 },
            { skill: "Java / Microservices", demand: 76.2, supply: 45.8, gap: 30.4 },
            { skill: "Tư duy phản biện", demand: 76.8, supply: 58.2, gap: 18.6 },
            { skill: "Cloud Architecture", demand: 72.8, supply: 38.4, gap: 34.4 },
            { skill: "Lãnh đạo đội nhóm", demand: 65.4, supply: 34.2, gap: 31.2 },
            { skill: "Phân tích tài chính", demand: 70.1, supply: 42.5, gap: 27.6 }
          ],
          "2025": [
            { skill: "Tiếng Anh chuyên ngành", demand: 82.4, supply: 46.8, gap: 35.6 },
            { skill: "Java / Web Enterprise", demand: 75.6, supply: 50.4, gap: 25.2 },
            { skill: "Python cơ bản", demand: 68.2, supply: 40.1, gap: 28.1 },
            { skill: "Giải quyết vấn đề", demand: 76.5, supply: 55.1, gap: 21.4 },
            { skill: "SQL Database", demand: 66.4, supply: 38.5, gap: 27.9 },
            { skill: "Quản trị mạng Linux", demand: 63.2, supply: 46.0, gap: 17.2 },
            { skill: "Làm việc nhóm", demand: 72.4, supply: 60.1, gap: 12.3 },
            { skill: "Kế toán thuế", demand: 59.4, supply: 41.2, gap: 18.2 },
            { skill: "Quản lý dự án", demand: 54.2, supply: 35.8, gap: 18.4 },
            { skill: "Giao tiếp công sở", demand: 58.9, supply: 44.1, gap: 14.8 }
          ]
        },
        pie: {
          "2026": [480, 160, 170, 190, 0],
          "2025": [350, 150, 140, 160, 0]
        }
      },
      HCM: {
        name: "TP. Hồ Chí Minh",
        kpi: {
          "2026": { jobs: "1,000", cvs: "500", gap: "41.5%", skills: "70", salary: "20–45tr", subtitle: "Dữ liệu TP.HCM 2026 · 1,000 Job Postings (TopCV) · 500 CV · Thế mạnh Cloud, Fintech & E-Commerce" },
          "2025": { jobs: "850", cvs: "420", gap: "33.2%", skills: "58", salary: "16–35tr", subtitle: "Dữ liệu đối sánh năm 2025 tại TP. Hồ Chí Minh · 850 Job Postings · 420 CV Sinh viên" }
        },
        skills: {
          "2026": [
            { skill: "Cloud (AWS/GCP/Azure)", demand: 95.6, supply: 38.2, gap: 57.4 },
            { skill: "Docker & Kubernetes", demand: 91.1, supply: 42.8, gap: 48.3 },
            { skill: "Python & Golang Backend", demand: 89.4, supply: 43.1, gap: 46.3 },
            { skill: "Thích ứng công nghệ số", demand: 88.8, supply: 46.5, gap: 42.3 },
            { skill: "Chuỗi cung ứng Quốc tế", demand: 82.4, supply: 36.6, gap: 45.8 },
            { skill: "Tiếng Anh thương mại", demand: 81.2, supply: 45.5, gap: 35.7 },
            { skill: "Growth Marketing & Data", demand: 80.5, supply: 52.2, gap: 28.3 },
            { skill: "Đàm phán thương lượng", demand: 74.8, supply: 44.4, gap: 30.4 },
            { skill: "Fintech & Thanh toán số", demand: 75.2, supply: 42.8, gap: 32.4 },
            { skill: "Lãnh đạo đổi mới", demand: 68.1, supply: 36.9, gap: 31.2 }
          ],
          "2025": [
            { skill: "Cloud DevOps cơ bản", demand: 74.4, supply: 41.2, gap: 33.2 },
            { skill: "Digital Marketing", demand: 81.2, supply: 54.5, gap: 26.7 },
            { skill: "Tiếng Anh giao tiếp", demand: 80.1, supply: 43.6, gap: 36.5 },
            { skill: "ReactJS / Frontend", demand: 76.4, supply: 50.8, gap: 25.6 },
            { skill: "Logistics kho bãi", demand: 65.8, supply: 38.2, gap: 27.6 },
            { skill: "Đàm phán kinh doanh", demand: 62.4, supply: 42.8, gap: 19.6 },
            { skill: "Làm việc nhóm", demand: 75.1, supply: 59.4, gap: 15.7 },
            { skill: "Quản lý đơn hàng", demand: 64.2, supply: 45.1, gap: 19.1 },
            { skill: "Sáng tạo nội dung", demand: 61.5, supply: 46.2, gap: 15.3 },
            { skill: "Chăm sóc khách hàng VIP", demand: 56.2, supply: 36.4, gap: 19.8 }
          ]
        },
        pie: {
          "2026": [440, 210, 230, 120, 0],
          "2025": [320, 200, 210, 120, 0]
        }
      },
      CT: {
        name: "Cần Thơ",
        kpi: {
          "2026": { jobs: "1,007", cvs: "506", gap: "15.0%", skills: "76", salary: "12–28tr", subtitle: "Dữ liệu Cần Thơ 2026 · 1.007 Job Postings · 506 CV Khảo sát · Skill Lens Lab" },
          "2025": { jobs: "1,007", cvs: "506", gap: "15.0%", skills: "76", salary: "10–22tr", subtitle: "Dữ liệu đối sánh hệ thống Skill Lens Lab tại Cần Thơ" }
        },
        skills: {
          "2026": [
            { skill: "Data Analysis", demand: 52.3, supply: 18.3, gap: 34.0 },
            { skill: "SQL", demand: 52.0, supply: 20.0, gap: 32.0 },
            { skill: "Git", demand: 47.7, supply: 21.1, gap: 26.6 },
            { skill: "Linux", demand: 33.4, supply: 14.9, gap: 18.5 },
            { skill: "FAST", demand: 75.0, supply: 60.0, gap: 15.0 },
            { skill: "Django", demand: 75.0, supply: 60.0, gap: 15.0 },
            { skill: "JavaScript", demand: 26.6, supply: 17.7, gap: 8.9 },
            { skill: "Python", demand: 29.4, supply: 21.1, gap: 8.3 },
            { skill: "Quản lý chuỗi cung ứng", demand: 48.0, supply: 24.0, gap: 24.0 },
            { skill: "Chăm sóc khách hàng", demand: 28.6, supply: 28.0, gap: 0.6 }
          ],
          "2025": [
            { skill: "Data Analysis", demand: 52.3, supply: 18.3, gap: 34.0 },
            { skill: "SQL", demand: 52.0, supply: 20.0, gap: 32.0 },
            { skill: "Git", demand: 47.7, supply: 21.1, gap: 26.6 },
            { skill: "Linux", demand: 33.4, supply: 14.9, gap: 18.5 },
            { skill: "FAST", demand: 75.0, supply: 60.0, gap: 15.0 }
          ]
        },
        pie: {
          "2026": [355, 250, 201, 201, 0],
          "2025": [355, 250, 201, 201, 0]
        }
      }
    };

    function syncExtraLocationSelects(locations) {
      const normalized = (Array.isArray(locations) ? locations : []).map(loc => {
        let displayName = loc.name;
        if (loc.id === 'all' || displayName === 'Toàn quốc / Toàn bộ địa bàn') {
          displayName = 'Tất cả';
        }
        return { id: loc.id, name: displayName };
      });
      const candLocSel = document.getElementById('candSearchLocation');
      if (candLocSel) {
        const prevCandLoc = candLocSel.value || 'all';
        candLocSel.innerHTML = '';
        normalized.forEach(loc => {
          const opt = document.createElement('option');
          opt.value = loc.id === 'all' ? 'all' : loc.name;
          opt.textContent = loc.name;
          candLocSel.appendChild(opt);
        });
        const hasPrev = Array.from(candLocSel.options).some(o => o.value === prevCandLoc);
        candLocSel.value = hasPrev ? prevCandLoc : 'all';
      }
      const provinces = normalized.filter(loc => loc.id !== 'all' && loc.id !== 'unknown' && loc.name !== 'Chưa xác định');
      ['empJobLocationInput', 'jobModalCity'].forEach(selId => {
        const sel = document.getElementById(selId);
        if (!sel || provinces.length === 0) return;
        const prevVal = sel.value;
        sel.innerHTML = '';
        const nationwideOpt = document.createElement('option');
        nationwideOpt.value = 'Toàn quốc';
        nationwideOpt.textContent = 'Toàn quốc';
        sel.appendChild(nationwideOpt);
        provinces.forEach(loc => {
          const opt = document.createElement('option');
          opt.value = loc.name;
          opt.textContent = loc.name;
          sel.appendChild(opt);
        });
        const hasPrev = Array.from(sel.options).some(o => o.value === prevVal);
        sel.value = hasPrev ? prevVal : 'Toàn quốc';
      });
    }

    let currentDashboardAbortCtrl = null;
    let dashboardRequestSeq = 0;

    async function loadDynamicLocationsFromAPI() {
      const requestId = window.locationRequestId = (window.locationRequestId || 0) + 1;
      const filterIds = ['publicLocationSelect', 'empRankLocationSelect', 'adminLocationSelect', 'softSkillsLocationSelect', 'industryLocationSelect', 'adminPageLocationSelect', 'empLocationSelect'];
      const setLocationMessage = message => filterIds.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.replaceChildren(new Option(message, 'all'));
        sel.disabled = true;
      });
      if (window.dashboardDataMode === 'simulated') {
        const simulated = Object.entries(SIMULATED_DATA_BY_LOCATION || {}).map(([id, value]) => {
          const kpi = value.kpi?.['2026'] || {};
          return { id, name: value.name || id, job_count: Number(String(kpi.jobs || 0).replace(/,/g, '')), cv_count: Number(String(kpi.cvs || 0).replace(/,/g, '')), has_data: true };
        });
        window.liveLocationsList = simulated;
        const ids = ['publicLocationSelect', 'empRankLocationSelect', 'adminLocationSelect', 'softSkillsLocationSelect', 'industryLocationSelect', 'adminPageLocationSelect', 'empLocationSelect'];
        ids.forEach(selectId => { const sel = document.getElementById(selectId); if (!sel) return; sel.innerHTML=''; simulated.forEach(loc => { const opt=document.createElement('option'); opt.value=loc.id; opt.textContent=`${loc.name} (${loc.job_count.toLocaleString('vi-VN')} tin · ${loc.cv_count.toLocaleString('vi-VN')} CV)`; sel.appendChild(opt); }); sel.value=currentGlobalLocation || 'all'; });
        syncExtraLocationSelects(simulated);
        filterIds.forEach(id => { const el = document.getElementById(id); if (el) el.disabled = false; });
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
        return;
      }
      window.liveLocationsList = null;
      const savedLoc = currentGlobalLocation || 'all';
      filterIds.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        if (sel.options.length <= 1) {
          sel.replaceChildren(new Option('Đang tải địa bàn từ MySQL…', savedLoc));
        }
      });
      try {
        const apiBase = (typeof window.getApiBase === 'function') ? window.getApiBase() : '';
        const source = window.dashboardDataMode === 'simulated' ? 'demo' : 'crawler';
        const periodParam = currentGlobalQuarter || '2026_ALL';
        const resp = await fetch(`${apiBase}/api/dashboard/locations?period=${encodeURIComponent(periodParam)}&data_source=${encodeURIComponent(source)}`);
        if (!resp.ok) throw new Error(`Location API HTTP ${resp.status}`);
        let locations = await resp.json();
        if (requestId !== window.locationRequestId) return;
        const allSelectIds = ['publicLocationSelect', 'empRankLocationSelect', 'adminLocationSelect', 'softSkillsLocationSelect', 'industryLocationSelect', 'adminPageLocationSelect', 'empLocationSelect'];
        if (!Array.isArray(locations) || locations.length === 0) {
          locations = [{ id: 'all', name: 'Toàn bộ địa bàn (Chưa có dữ liệu)', job_count: 0, cv_count: 0, has_data: false }];
        }

        window.liveLocationsList = locations;

        allSelectIds.forEach(selectId => {
          const sel = document.getElementById(selectId);
          if (!sel) return;
          sel.disabled = false;
          const currentVal = currentGlobalLocation || sel.value || 'all';
          sel.innerHTML = '';
          locations.forEach(loc => {
            const opt = document.createElement('option');
            opt.value = loc.id;
            let displayName = loc.name;
            if (loc.id === 'all' || displayName === 'Toàn quốc / Toàn bộ địa bàn') {
              displayName = 'Tất cả';
            }
            opt.textContent = displayName;
            if (loc.cv_location_type === 'PROPOSED_ESTIMATE') {
              opt.title = 'Địa bàn CV mang tính tham khảo.';
            }
            sel.appendChild(opt);
          });
          const validVal = locations.some(x => x.id === currentVal) ? currentVal : 'all';
          sel.value = validVal;
          if (selectId === 'publicLocationSelect') {
            currentGlobalLocation = validVal;
            try { localStorage.setItem('skillled.reportingLocation', currentGlobalLocation); } catch (_) {}
          }
        });
        syncExtraLocationSelects(locations);
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      } catch (err) {
        if (requestId !== window.locationRequestId) return;
        setLocationMessage('Không tải được địa bàn MySQL — vui lòng thử lại');
        console.warn('Không thể nạp danh sách địa bàn động từ MySQL API:', err);
      }
    }

    if (typeof window !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadDynamicLocationsFromAPI);
      } else {
        loadDynamicLocationsFromAPI();
      }
    }

    function syncLocationFilter(locVal) {
      currentGlobalLocation = locVal || 'all';
      try { localStorage.setItem('skillled.reportingLocation', currentGlobalLocation); } catch (_) {}
      // Sync all location dropdowns across all pages
      const allSelectIds = ['publicLocationSelect', 'empRankLocationSelect', 'adminLocationSelect', 'softSkillsLocationSelect', 'industryLocationSelect', 'adminPageLocationSelect', 'empLocationSelect'];
      allSelectIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = currentGlobalLocation;
      });
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();

      if (typeof updateAIChatContextBadge === 'function') {
        updateAIChatContextBadge();
      }

      // Truy vấn lại dữ liệu thực tế thống nhất từ Backend & cập nhật toàn bộ biểu đồ
      applyGlobalLocationQuarterUpdate();
    }

    async function loadReportingPeriodsFromAPI() {
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/dashboard/reporting-datasets`);
        if (!resp.ok) return;
        const datasets = await resp.json();
        if (!Array.isArray(datasets)) return;

        const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
        const byId = {};
        datasets.forEach(d => { byId[d.dataset_id] = d; });

        const buildLabel = (id, prefix) => {
          const d = byId[id];
          if (!d) return `${prefix} (Chưa có dữ liệu)`;
          const j = Number(d.cleaned_jobs_count || 0);
          const c = Number(d.validated_cvs_count || 0);
          if (j <= 0 && c <= 0) return `${prefix} (Chưa có dữ liệu)`;
          return `${prefix} (${fmt(j)} JP - ${fmt(c)} CV)`;
        };

        const labels = {
          '2026_ALL': buildLabel('2026_ALL', 'Năm 2026'),
          '2026_Q1': buildLabel('2026_Q1', 'Quý 1/2026'),
          '2026_Q2': buildLabel('2026_Q2', 'Quý 2/2026'),
          '2026_Q3': buildLabel('2026_Q3', 'Quý 3/2026'),
          '2026_Q4': buildLabel('2026_Q4', 'Quý 4/2026'),
          '2025_ALL': buildLabel('2025_ALL', 'Năm 2025'),
          '2025_Q1': buildLabel('2025_Q1', 'Quý 1/2025'),
          '2025_Q2': buildLabel('2025_Q2', 'Quý 2/2025'),
          '2025_Q3': buildLabel('2025_Q3', 'Quý 3/2025'),
          '2025_Q4': buildLabel('2025_Q4', 'Quý 4/2025')
        };

        ['publicQuarterSelect', 'empRankQuarterSelect', 'adminQuarterSelect', 'industryQuarterSelect', 'softSkillsQuarterSelect'].forEach(selId => {
          const sel = document.getElementById(selId);
          if (!sel) return;
          Array.from(sel.options).forEach(opt => {
            if (labels[opt.value]) opt.textContent = labels[opt.value];
          });
          if (typeof currentGlobalQuarter !== 'undefined' && currentGlobalQuarter) {
            sel.value = currentGlobalQuarter;
          }
        });
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      } catch (e) {
        console.warn('loadReportingPeriodsFromAPI error:', e);
      }
    }

    document.addEventListener('DOMContentLoaded', () => {
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      loadReportingPeriodsFromAPI();
    });

    async function syncQuarterFilter(qVal) {
      currentGlobalQuarter = qVal || '2026_ALL';
      try { localStorage.setItem('skillled.reportingPeriod', currentGlobalQuarter); } catch (_) {}
      // Sync all quarter dropdowns
      const pubQ = document.getElementById('publicQuarterSelect');
      const empRankQ = document.getElementById('empRankQuarterSelect');
      const admQ = document.getElementById('adminQuarterSelect');
      const indQ = document.getElementById('industryQuarterSelect');
      const softQ = document.getElementById('softSkillsQuarterSelect');
      if (pubQ) pubQ.value = currentGlobalQuarter;
      if (empRankQ) empRankQ.value = currentGlobalQuarter;
      if (admQ) admQ.value = currentGlobalQuarter;
      if (indQ) indQ.value = currentGlobalQuarter;
      if (softQ) softQ.value = currentGlobalQuarter;
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();

      if (typeof updateAIChatContextBadge === 'function') {
        updateAIChatContextBadge();
      }

      // Nạp lại danh sách địa bàn tương ứng với kỳ báo cáo (2025 chỉ 3 địa bàn; 2026 crawler)
      await loadDynamicLocationsFromAPI();

      // Truy vấn lại dữ liệu thực tế thống nhất từ Backend & cập nhật toàn bộ biểu đồ
      applyGlobalLocationQuarterUpdate();
    }

    function updateExploreIndustryLocation(locVal) {
      applyRegionalIndustryData(locVal);

      // Refresh Explorer Industry unified table & charts with regional data
      if (typeof initIndustry === 'function') {
        initIndustry(currentIndustry || 'IT');
      }
      if (typeof initAdminIndustry === 'function') {
        initAdminIndustry(currentAdminIndustry || 'IT');
      }
      if (typeof renderIndustryTop10Chart === 'function') {
        renderIndustryTop10Chart(currentIndustry || 'IT');
      }
      if (typeof renderAdminIndustryChart === 'function') {
        renderAdminIndustryChart(currentAdminIndustry || 'IT');
      }
    }

    // Chế độ nguồn dữ liệu hiển thị trên Dashboard: mặc định kết nối trực tiếp MySQL 3NF Thực Tế
    window.dashboardDataMode = 'mysql';
    window.currentGlobalSkillType = (() => {
      try { return localStorage.getItem('skillled.reportingSkillType') || 'ALL'; }
      catch (_) { return 'ALL'; }
    })();

    function setGlobalSkillType(type, btn) {
      window.currentGlobalSkillType = type || 'ALL';
      try { localStorage.setItem('skillled.reportingSkillType', window.currentGlobalSkillType); } catch (_) {}
      document.querySelectorAll('.skill-type-filter-btn').forEach(b => {
        b.classList.remove('active');
        b.style.background = '#ffffff';
        b.style.color = '#334155';
        b.style.borderColor = '#cbd5e1';
        b.style.fontWeight = '600';
      });
      if (btn) {
        btn.classList.add('active');
        btn.style.background = '#0d5f57';
        btn.style.color = '#ffffff';
        btn.style.borderColor = '#0d5f57';
        btn.style.fontWeight = '700';
      }
      applyGlobalLocationQuarterUpdate();
    }

    function toggleDashboardDataSource() {
      // Kiến trúc dữ liệu đã thống nhất theo Năm/Quý MySQL
      applyGlobalLocationQuarterUpdate();
    }

    function updateDataModeToggleUI() {
      // Kiến trúc dữ liệu đã thống nhất theo Năm/Quý MySQL
    }

    function generateSimulatedDashboardPayload(locKey, periodKey) {
      locKey = locKey || 'all';
      periodKey = periodKey || '2026_Q3';

      const isConfiguredCity = (locKey === 'all' || locKey === 'HN' || locKey === 'HCM' || locKey === 'CT');
      const cityData = SIMULATED_DATA_BY_LOCATION[locKey] || SIMULATED_DATA_BY_LOCATION['all'];
      const locName = (locKey === 'all')
        ? 'Toàn quốc (Cả nước)'
        : (locKey === 'HN')
        ? 'Hà Nội'
        : (locKey === 'HCM')
        ? 'TP. Hồ Chí Minh'
        : (locKey === 'CT')
        ? 'Cần Thơ'
        : (document.getElementById('publicLocationSelect')?.selectedOptions[0]?.text || locKey);

      const isYear2025 = periodKey.startsWith('2025');
      const yearKey = isYear2025 ? '2025' : '2026';
      const periodLabel = (periodKey === '2026_Q3')
        ? 'Quý 3/2026'
        : (periodKey === '2026_Q2')
        ? 'Quý 2/2026'
        : (periodKey === '2026_Q4')
        ? 'Quý 4/2026'
        : (periodKey === '2026_ALL')
        ? 'Toàn năm 2026'
        : (periodKey === '2025_ALL')
        ? 'Toàn năm 2025'
        : periodKey;

      // 1. Nếu chọn địa bàn chưa có dữ liệu (ví dụ Đà Nẵng, Hải Phòng, An Giang...) -> Empty State chuẩn
      if (!isConfiguredCity) {
        return {
          filters: { location_id: locKey, location_name: locName, period_code: periodKey, period_label: periodLabel },
          data_availability: {
            has_data: false, has_job_data: false, has_survey_data: false, has_gap_data: false,
            empty_message: `Chưa có dữ liệu khảo sát cho địa bàn ${locName} trong kỳ ${periodLabel}.`,
            partial_notice: null, provinces_included_count: 0, provinces_included: []
          },
          kpi: { total_jobs: 0, total_surveys: 0, avg_gap_pct: null, active_skills_count: 0, avg_salary: null },
          top_shortage_skills: [], industry_distribution: [],
          quarterly_trend: { has_data: false, labels: [], datasets: [] },
          period_comparison: { has_data: false, industries: [] },
          soft_skills: [], soft_skills_quarterly_trend: { has_data: false, quarters: [], skills: [] },
          industries_detail: {}
        };
      }

      // 2. Nếu chọn quý chưa có dữ liệu (ví dụ Quý 1/2026, Quý 1/2025) -> Empty State chuẩn
      if (periodKey === '2026_Q1' || periodKey === '2025_Q1') {
        return {
          filters: { location_id: locKey, location_name: locName, period_code: periodKey, period_label: periodLabel },
          data_availability: {
            has_data: false, has_job_data: false, has_survey_data: false, has_gap_data: false,
            empty_message: `Chưa có dữ liệu cho ${periodLabel} tại địa bàn ${locName}. Hệ thống khảo sát bắt đầu từ Quý 2/2026.`,
            partial_notice: null, provinces_included_count: 0, provinces_included: []
          },
          kpi: { total_jobs: 0, total_surveys: 0, avg_gap_pct: null, active_skills_count: 0, avg_salary: null },
          top_shortage_skills: [], industry_distribution: [],
          quarterly_trend: { has_data: false, labels: [], datasets: [] },
          period_comparison: { has_data: false, industries: [] },
          soft_skills: [], soft_skills_quarterly_trend: { has_data: false, quarters: [], skills: [] },
          industries_detail: {}
        };
      }

      // 3. Trích xuất dữ liệu mô phỏng 3.000 tin tuyển dụng & 1.500 CV
      const kpiRaw = cityData.kpi[yearKey] || cityData.kpi['2026'];
      const totalJobs = parseInt((kpiRaw.jobs || '0').replace(/[,.]/g, '')) || 3007;
      const totalSurveys = parseInt((kpiRaw.cvs || '0').replace(/[,.]/g, '')) || 1506;
      const avgGap = parseFloat((kpiRaw.gap || '0').replace('%', '')) || 15.0;

      const rawSkills = (cityData.skills && cityData.skills[yearKey]) || cityData.skills['2026'] || [];
      const topShortage = [...rawSkills].sort((a, b) => (b.gap || 0) - (a.gap || 0)).slice(0, 5).map(s => ({
        skill: s.skill,
        demand: s.demand,
        supply: s.supply,
        gap: s.gap,
        industry: s.industry || 'IT'
      }));

      const pieArr = (cityData.pie && cityData.pie[yearKey]) || [1150, 680, 520, 420, 237];
      const indDist = [
        { industry: 'IT', label: 'IT & Công nghệ', count: pieArr[0] || 0, color: 'rgba(37,99,235,0.85)' },
        { industry: 'tourism', label: 'Du lịch & Khách sạn', count: pieArr[1] || 0, color: 'rgba(15,163,158,0.85)' },
        { industry: 'logistics', label: 'Logistics & XNK', count: pieArr[2] || 0, color: 'rgba(245,158,11,0.85)' },
        { industry: 'economics', label: 'Kinh tế & Tài chính', count: pieArr[3] || 0, color: 'rgba(124,58,237,0.85)' },
        { industry: 'agriculture', label: 'Nông nghiệp CNC', count: pieArr[4] || 0, color: 'rgba(16,185,129,0.85)' }
      ].filter(item => item.count > 0);

      const totalPie = indDist.reduce((a, b) => a + b.count, 0);
      indDist.forEach(item => {
        item.percentage = totalPie > 0 ? Number(((item.count / totalPie) * 100).toFixed(1)) : 0;
      });

      return {
        filters: { location_id: locKey, location_name: locName, period_code: periodKey, period_label: periodLabel },
        data_availability: {
          has_data: true, has_job_data: true, has_survey_data: true, has_gap_data: true,
          empty_message: null, partial_notice: null,
          provinces_included_count: locKey === 'all' ? 3 : 1,
          provinces_included: locKey === 'all'
            ? [{ location_id: 'HN', location_name: 'Hà Nội', job_count: 1000 },
               { location_id: 'HCM', location_name: 'TP. Hồ Chí Minh', job_count: 1000 },
               { location_id: 'CT', location_name: 'Cần Thơ', job_count: 1007 }]
            : [{ location_id: locKey, location_name: locName, job_count: totalJobs, survey_count: totalSurveys }]
        },
        kpi: {
          total_jobs: totalJobs,
          total_surveys: totalSurveys,
          avg_gap_pct: avgGap,
          active_skills_count: parseInt(kpiRaw.skills) || 76,
          avg_salary: kpiRaw.salary || '16–38tr',
          subtitle: kpiRaw.subtitle || `Số liệu tham khảo ${locName} (${totalJobs.toLocaleString('vi-VN')} JP · ${totalSurveys.toLocaleString('vi-VN')} CV)`
        },
        top_shortage_skills: topShortage,
        industry_distribution: indDist,
        quarterly_trend: {
          has_data: true,
          labels: ['Quý 2/2026', 'Quý 3/2026', 'Quý 4/2026'],
          datasets: [
            { key: 'IT', label: 'IT & Công nghệ', color: 'rgba(37,99,235,0.9)', data: [Math.round(totalJobs * 0.12), Math.round(totalJobs * 0.28), Math.round(totalJobs * 0.38)] },
            { key: 'tourism', label: 'Du lịch & Khách sạn', color: 'rgba(15,163,158,0.9)', data: [Math.round(totalJobs * 0.08), Math.round(totalJobs * 0.16), Math.round(totalJobs * 0.22)] },
            { key: 'logistics', label: 'Logistics & XNK', color: 'rgba(245,158,11,0.9)', data: [Math.round(totalJobs * 0.06), Math.round(totalJobs * 0.12), Math.round(totalJobs * 0.18)] },
            { key: 'economics', label: 'Kinh tế & Tài chính', color: 'rgba(124,58,237,0.9)', data: [Math.round(totalJobs * 0.05), Math.round(totalJobs * 0.10), Math.round(totalJobs * 0.14)] }
          ]
        },
        period_comparison: {
          has_data: true,
          industries: [
            { key: 'IT', label: 'IT & Công nghệ', pct_2025: 29.5, pct_2026: 38.2, change: '+8.7%' },
            { key: 'tourism', label: 'Du lịch & Khách sạn', pct_2025: 24.1, pct_2026: 22.6, change: '-1.5%' },
            { key: 'logistics', label: 'Logistics & XNK', pct_2025: 14.8, pct_2026: 17.3, change: '+2.5%' },
            { key: 'economics', label: 'Kinh tế & Tài chính', pct_2025: 21.0, pct_2026: 14.0, change: '-7.0%' },
            { key: 'agriculture', label: 'Nông nghiệp CNC', pct_2025: 10.6, pct_2026: 7.9, change: '-2.7%' }
          ]
        },
        soft_skills: [
          { skill: 'English', demand: 82.5, supply: 45.2, gap: 37.3, industry: 'Tất cả' },
          { skill: 'Problem Solving', demand: 79.0, supply: 48.0, gap: 31.0, industry: 'Tất cả' },
          { skill: 'Communication', demand: 75.4, supply: 52.1, gap: 23.3, industry: 'Tất cả' },
          { skill: 'Teamwork', demand: 71.0, supply: 56.5, gap: 14.5, industry: 'Tất cả' },
          { skill: 'Leadership', demand: 64.2, supply: 38.0, gap: 26.2, industry: 'Tất cả' }
        ],
        industries_detail: (() => {
          const effectiveReg = getEffectiveRegionKey(locKey);
          const regDetail = REGIONAL_INDUSTRY_DATA[effectiveReg] || REGIONAL_INDUSTRY_DATA.CT;
          const indDetailObj = {};
          ['IT', 'tourism', 'logistics', 'economics', 'agriculture'].forEach(k => {
            if (regDetail && regDetail[k]) {
              indDetailObj[k] = {
                label: regDetail[k].label,
                jobs: regDetail[k].jobs,
                surveys: Math.round(regDetail[k].jobs * 0.5),
                has_data: true,
                has_gap_data: true,
                avg_salary: regDetail[k].avgSalary,
                top_missing: regDetail[k].topMissing,
                skills: regDetail[k].skills || []
              };
            }
          });
          return indDetailObj;
        })()
      };
    }

    async function applyGlobalLocationQuarterUpdate() {
      const locKey = currentGlobalLocation || 'all';
      const periodKey = currentGlobalQuarter || '2026_ALL';
      if (typeof loadEmployerRankings === 'function') loadEmployerRankings();

      if (!window.liveLocationsList && !window._locLoadPending) {
        window._locLoadPending = true;
        loadDynamicLocationsFromAPI().finally(() => { window._locLoadPending = false; });
      }

      const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE)
        ? DASHBOARD_AUTH.API_BASE
        : ((typeof window.getApiBase === 'function') ? window.getApiBase() : '');
      const skillType = window.currentGlobalSkillType || 'ALL';
      const url = `${apiBase}/api/dashboard/analytics?data_source=crawler&location_id=${encodeURIComponent(locKey)}&period=${encodeURIComponent(periodKey)}&skill_type=${encodeURIComponent(skillType)}`;

      // Chống gọi trùng lặp cùng 1 URL khi reload trang
      if (window._inFlightDashboardUrl === url && currentDashboardAbortCtrl) {
        return;
      }
      if (currentDashboardAbortCtrl) {
        try { currentDashboardAbortCtrl.abort(); } catch (e) {}
      }
      currentDashboardAbortCtrl = new AbortController();
      window._inFlightDashboardUrl = url;
      const mySeq = ++dashboardRequestSeq;

      const subTitleEl = document.getElementById('dashboardSubtitleText');
      const scopeBadgeText = document.getElementById('overviewDataScopeText');
      const provBadgeText = document.getElementById('overviewDataProvenanceText');
      const provBadgeIcon = document.getElementById('overviewDataProvenanceIcon');

      if (provBadgeText) {
        provBadgeText.textContent = `Đang tải kỳ ${periodKey}...`;
      }

      let data = null;
      try {
        const resp = await fetch(url, { signal: currentDashboardAbortCtrl.signal, cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        data = await resp.json();
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.error('Lỗi tải dữ liệu Dashboard thực tế:', err);
        if (mySeq !== dashboardRequestSeq) return;
        data = {
          filters: { location_id: locKey, location_name: locKey, period_code: periodKey, period_label: periodKey },
          data_availability: {
            has_data: false, has_job_data: false, has_survey_data: false, has_gap_data: false,
            empty_message: 'Không thể kết nối máy chủ dữ liệu. Vui lòng thử lại.'
          },
          kpi: { total_jobs: 0, total_surveys: 0, avg_gap_pct: null, active_skills_count: 0, avg_salary: null },
          top_shortage_skills: [], industry_distribution: [],
          quarterly_trend: { has_data: false, labels: [], datasets: [] },
          period_comparison: { has_data: false, industries: [] },
          soft_skills: [], soft_skills_quarterly_trend: { has_data: false, quarters: [], skills: [] },
          industries_detail: {}
        };
      } finally {
        if (mySeq === dashboardRequestSeq) window._inFlightDashboardUrl = null;
      }

      // Đảm bảo chỉ áp dụng phản hồi của bộ lọc mới nhất
      if (mySeq !== dashboardRequestSeq) return;

      window.liveDashboardData = data;
      if (typeof applyRegionalIndustryData === 'function') applyRegionalIndustryData(locKey);
      if (document.getElementById('marketDetailModal')?.style.display === 'flex') { renderMarketModalHeader(); renderMarketModalTable(); }
      const filters = data.filters || {};
      const avail = data.data_availability || {};
      const kpi = data.kpi || {};
      const analysisNotice = document.getElementById('overviewPartialDataNotice');
      if (analysisNotice) {
        const notice = dashboardAvailabilityText(avail);
        analysisNotice.textContent = notice;
        analysisNotice.style.display = notice ? 'block' : 'none';
      }
      const locName = dashboardLocationLabel(filters.location_name || locKey);
      const periodLabel = filters.period_label || periodKey;

      // 1. Cập nhật tất cả badge địa bàn & kỳ báo cáo trên toàn ứng dụng
      ['softSkillsLocationBadge', 'industryLocationBadge', 'adminPageLocationBadge', 'empLocationBadge'].forEach(badgeId => {
        const b = document.getElementById(badgeId);
        if (b) b.textContent = `📍 ${locName} · ${periodLabel}`;
      });

      const provNames = Array.isArray(avail.provinces_included) && avail.provinces_included.length > 0
        ? avail.provinces_included.map(p => p.location_name).join(', ')
        : '';

      if (scopeBadgeText) {
        if (avail.has_data) {
          scopeBadgeText.textContent = `${locName} · ${periodLabel} (${(kpi.total_jobs || 0).toLocaleString('vi-VN')} JP · ${(kpi.total_surveys || 0).toLocaleString('vi-VN')} CV)`;
        } else {
          scopeBadgeText.textContent = `${locName} · ${periodLabel} · Chưa có dữ liệu (0 JP · 0 CV)`;
        }
      }

      if (subTitleEl) subTitleEl.textContent = DASHBOARD_PRODUCT_INTRO;

      // 2. Cập nhật 4 thẻ KPI Tổng quan (phân biệt rõ 0 thực tế vs Chưa có dữ liệu / Thiếu vế tính)
      const kpiJobs = document.getElementById('kpiOverviewJobs');
      const kpiCvs = document.getElementById('kpiOverviewCvs');
      const kpiGap = document.getElementById('kpiOverviewGap');
      const kpiSkills = document.getElementById('kpiOverviewSkills');
      const kpiJobsSub = document.getElementById('kpiOverviewJobsSub');
      const kpiCvsSub = document.getElementById('kpiOverviewCvsSub');
      const kpiGapSub = document.getElementById('kpiOverviewGapSub');

      if (kpiJobs) kpiJobs.textContent = (kpi.total_jobs || 0).toLocaleString('vi-VN');
      if (kpiCvs) kpiCvs.textContent = (kpi.total_surveys || 0).toLocaleString('vi-VN');
      if (kpiGap) {
        if (avail.has_gap_data && kpi.avg_gap_pct !== null && kpi.avg_gap_pct !== undefined) {
          kpiGap.textContent = `${kpi.avg_gap_pct.toFixed(1)}%`;
        } else {
          kpiGap.textContent = '—';
        }
      }
      if (kpiSkills) kpiSkills.textContent = (kpi.active_skills_count || 0).toLocaleString('vi-VN');

      if (kpiJobsSub) kpiJobsSub.textContent = dashboardRecruitmentCaption(data, periodKey);
      if (kpiCvsSub) {
        kpiCvsSub.textContent = avail.has_survey_data
          ? (data.skill_enrichment?.has_simulated_links
            ? `Hồ sơ và kỹ năng tham khảo · ${locName} · ${periodLabel}`
            : `↗ Hồ sơ khảo sát thực tế · ${locName} · ${periodLabel}`)
          : `Chưa có dữ liệu khảo sát nguồn cung (${periodLabel})`;
      }
      if (kpiGapSub) {
        kpiGapSub.textContent = avail.has_gap_data
          ? `↗ Gap trung bình Top 5 (${periodLabel})`
          : (avail.has_job_data ? 'Chưa đủ dữ liệu cung để tính Gap' : 'Chưa có dữ liệu');
      }

      // 3. Đồng bộ lại toàn bộ dataset ngành nghề & tất cả các biểu đồ
      if (typeof applyRegionalIndustryData === 'function') {
        applyRegionalIndustryData(locKey);
      }

      // Biểu đồ Tổng quan
      try { buildOverviewGapChart(); } catch (e) { console.warn('buildOverviewGapChart err:', e); }
      try { buildIndustryPie(); } catch (e) { console.warn('buildIndustryPie err:', e); }
      try { if (typeof initYearShiftSection === 'function') initYearShiftSection(); else renderYearShiftData(currentShiftPeriodKey); } catch (e) { console.warn('initYearShiftSection err:', e); }
      try { buildIndustryTrendLineChart(); } catch (e) { console.warn('buildIndustryTrendLineChart err:', e); }
      try { buildIndustryShiftCompareChart(currentShiftPeriodKey); } catch (e) { console.warn('buildIndustryShiftCompareChart err:', e); }

      // Biểu đồ & Bảng Kỹ năng mềm
      try { if (typeof initSoftSkills === 'function') initSoftSkills(); } catch (e) {}

      // Khám phá ngành nghề & Admin & Nhà tuyển dụng
      try { if (typeof updateExploreIndustryLocation === 'function') updateExploreIndustryLocation(locKey); } catch (e) {}
      try { if (typeof renderEmployerMarketSkillsTab === 'function') renderEmployerMarketSkillsTab(); } catch (e) {}

      // Thẻ thống kê quản trị & Ngành Admin
      try { if (typeof updateAdminStatCards === 'function') updateAdminStatCards(locKey); } catch (e) {}
      try { if (typeof filterAdminWorkersByLocation === 'function') filterAdminWorkersByLocation(locKey); } catch (e) {}
      try { if (typeof filterAdminJobsByLocation === 'function') filterAdminJobsByLocation(locKey); } catch (e) {}
      try { if (typeof renderAdminIndustryPills === 'function') renderAdminIndustryPills(); } catch (e) {}
      try { if (typeof renderAdminIndustryChart === 'function') renderAdminIndustryChart(currentAdminIndustry || 'IT'); } catch (e) {}
      try { if (typeof updateAIChatContextBadge === 'function') updateAIChatContextBadge(); } catch (e) {}
    }

    function filterAdminWorkersByLocation(locKey) {
      updateAdminWorkerStatCards(locKey);
      const tbody = document.getElementById('workersTableBody');
      if (!tbody) return;

      let filtered = [...WORKERS_DATA];
      if (locKey === 'HN') filtered = WORKERS_DATA.filter(w => w.location === 'Hà Nội');
      else if (locKey === 'HCM') filtered = WORKERS_DATA.filter(w => w.location === 'TP. Hồ Chí Minh');
      else if (locKey === 'CT') filtered = WORKERS_DATA.filter(w => w.location === 'Cần Thơ');
      else if (locKey !== 'all') filtered = []; // other provinces: 0

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--text3)">Chưa có dữ liệu hồ sơ CV ứng viên tại tỉnh thành này</td></tr>';
        return;
      }

      const statusMap = { active: 'active', pending: 'pending', inactive: 'inactive' };
      const statusLabel = { active: '✅ Đã phân tích', pending: '⏳ Chờ xử lý', inactive: '❌ Không hoạt động' };
      tbody.innerHTML = filtered.map(w => {
        const chips = w.skills.map(s => `<span class="chip blue">${s}</span>`).join(' ');
        return `<tr>
          <td>${w.id}</td>
          <td class="skill-name-cell">${w.name}</td>
          <td>${w.major}</td>
          <td style="color:var(--text2)">${w.school} <span style="font-size:11px;color:var(--text3)">(${w.location || '2026'})</span></td>
          <td style="display:flex;flex-wrap:wrap;gap:4px;padding-top:11px">${chips}</td>
          <td><span class="chip green">${w.match}</span></td>
          <td><span class="status-dot ${statusMap[w.status]}"></span>${statusLabel[w.status]}</td>
          <td><button class="action-btn">Chi tiết</button></td>
        </tr>`;
      }).join('');
    }

    function filterAdminJobsByLocation(locKey) {
      updateAdminJobStatCards(locKey);
      const grid = document.getElementById('jobPostsGrid');
      if (!grid) return;

      let filtered = [...JOBS_DATA];
      if (locKey === 'HN') filtered = JOBS_DATA.filter(j => j.location === 'Hà Nội');
      else if (locKey === 'HCM') filtered = JOBS_DATA.filter(j => j.location === 'TP. Hồ Chí Minh');
      else if (locKey === 'CT') filtered = JOBS_DATA.filter(j => j.location === 'Cần Thơ');
      else if (locKey !== 'all') filtered = [];

      if (filtered.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text3);background:var(--bg2);border-radius:16px;border:1px dashed var(--border)">Chưa có tin tuyển dụng nào được thu thập tại tỉnh thành này</div>';
        return;
      }

      grid.innerHTML = filtered.map(j => {
        const skillTagsHTML = j.skills.map(s => `<span class="${getSkillTagClass(s)}">${s}</span>`).join('');
        return `
        <div class="job-post-card">
          <div class="job-post-title">${j.title}</div>
          <div class="job-post-company">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2"/></svg>
            ${j.company} · 📍 <strong>${j.location}</strong> (${j.year || '2026'})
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


    // ══════════════════════════════════════════════════════════════════
    // HUB INTERACTION ENGINE: SKILL GAP DIAGNOSTIC, FILTERS & ENROLL
    // ══════════════════════════════════════════════════════════════════
    const PROV_DIAGNOSTIC_DATA = {
      it: {
        roleName: 'Lập trình viên & AI Engineer',
        gapRate: '64.8%',
        missing: [
          '<strong>Prompt Engineering chưa tối ưu:</strong> Kết quả trả về sơ sài, ảo giác và chưa biết cách cấu trúc system prompt cho sản phẩm.',
          '<strong>Thiếu kỹ năng RAG (Retrieval-Augmented Generation):</strong> 78% doanh nghiệp tuyển dụng yêu cầu AI tra cứu dữ liệu nội bộ.',
          '<strong>Chưa làm quen tích hợp Multi-LLM API:</strong> Chưa biết cách gọi đồng thời Gemini, Groq, OpenAI trong sản phẩm thật.'
        ],
        recTitle: '1. Khóa AI Free: Prompt Engineering Essentials (0đ)',
        recDesc: 'Học trong 1 tuần để làm chủ kỹ thuật prompt chuẩn doanh nghiệp, sau đó tiếp nối lên lớp Masterclass RAG Thực chiến.',
        freeCourseKey: 'prompt_free',
        demoId: 1
      },
      data: {
        roleName: 'Phân tích Dữ liệu (DA/BA)',
        gapRate: '58.2%',
        missing: [
          '<strong>Làm báo cáo Excel thủ công:</strong> Tốn nhiều thời gian xử lý dữ liệu thô thay vì trực quan hóa và đưa ra quyết định.',
          '<strong>Chưa biết ứng dụng AI để phân tích xu hướng:</strong> Bỏ lỡ tính năng dự báo doanh thu và phát hiện giao dịch bất thường bằng LLM.',
          '<strong>Kỹ năng tự động hóa SQL + Python còn yếu:</strong> Chưa kết nối được script Python với database để sinh báo cáo tự động.'
        ],
        recTitle: '2. Khóa Thực chiến: AI Data Analytics với Python & LLM',
        recDesc: 'Học cách phân tích 50.000 bản ghi dữ liệu ĐBSCL và sinh báo cáo quản trị tự động trong 3 phút.',
        freeCourseKey: 'data_practice',
        demoId: 1
      },
      mkt: {
        roleName: 'Marketing & Content Creator AI',
        gapRate: '71.5%',
        missing: [
          '<strong>Viết prompt nội dung chung chung:</strong> Bài viết AI không có cảm xúc, trùng lặp và không chuẩn SEO / Brand voice.',
          '<strong>Chưa biết phối hợp công cụ Multimodal:</strong> Chưa kết hợp tạo ảnh, video và kịch bản bằng AI trong một quy trình thống nhất.',
          '<strong>Thiếu tư duy phân tích tệp khách hàng:</strong> Chưa biết dùng LLM để phân tích insight bình luận của khách hàng.'
        ],
        recTitle: '1. Khóa AI Free: Generative AI Essentials Cho Content & Mkt (0đ)',
        recDesc: 'Xóa bỏ nỗi sợ công nghệ, thành thạo bộ công cụ GenAI và nhận ngay thư viện 150+ Prompts Marketing độc quyền.',
        freeCourseKey: 'genai_free',
        demoId: 1
      },
      ops: {
        roleName: 'Vận hành & Quản trị Chuỗi cung ứng',
        gapRate: '52.0%',
        missing: [
          '<strong>Xử lý chứng từ, hóa đơn thủ công:</strong> Chưa tận dụng AI OCR để trích xuất dữ liệu vận đơn tự động.',
          '<strong>Thiếu khả năng dự báo tồn kho bằng AI:</strong> Chưa biết ứng dụng mô hình dự báo nhu cầu thị trường.',
          '<strong>Quy trình nội bộ rườm rà:</strong> Nhân viên mất nhiều giờ tra cứu quy trình vận hành kho vận.'
        ],
        recTitle: '3. Khóa Thực chiến: Xây Dựng AI Assistant Tra Cứu Quy Trình Kho',
        recDesc: 'Tự tay dựng trợ lý thông minh tra cứu 1.000 trang quy trình vận hành kho trong 1.5 giây.',
        freeCourseKey: 'rag_practice',
        demoId: 1
      }
    };

    function provSelectRoleDiagnostic(roleKey) {
      ['it', 'data', 'mkt', 'ops'].forEach(k => {
        const btn = document.getElementById('btnDiagRole_' + k);
        if (btn) {
          if (k === roleKey) {
            btn.style.background = '#0d9488';
            btn.style.borderColor = '#0d9488';
            btn.style.color = '#ffffff';
          } else {
            btn.style.background = '#ffffff';
            btn.style.borderColor = '#cbd5e1';
            btn.style.color = '#334155';
          }
        }
      });

      const d = PROV_DIAGNOSTIC_DATA[roleKey] || PROV_DIAGNOSTIC_DATA.it;
      const card = document.getElementById('provDiagnosticCard');
      if (!card) return;

      card.innerHTML = `
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:24px; align-items:center;">
          <div>
            <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
              <span style="font-size:18px;">⚠️</span>
              <div style="font-size:15px; font-weight:800; color:#0f766e;">Lỗ hổng kỹ năng phổ biến ngành ${d.roleName}:</div>
            </div>
            <ul style="margin:0 0 14px 20px; padding:0; font-size:13.5px; color:#334155; line-height:1.6;">
              ${d.missing.map(m => `<li>${m}</li>`).join('')}
            </ul>
            <div style="display:inline-flex; align-items:center; gap:8px; background:#e6fffa; border:1px solid #5eead4; padding:6px 12px; border-radius:8px; font-size:12px; font-weight:700; color:#0d9488;">
              <span>📈</span> Tỷ lệ thiếu hụt thị trường: <strong>${d.gapRate} ứng viên</strong> chưa đáp ứng
            </div>
          </div>

          <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:16px; padding:18px 20px; box-shadow:0 4px 14px rgba(0,0,0,0.03);">
            <div style="font-size:12px; font-weight:800; color:#059669; text-transform:uppercase; margin-bottom:4px;">Lộ trình đề xuất tức thì để bù đắp khuyết điểm:</div>
            <div style="font-size:15px; font-weight:900; color:#0f172a; margin-bottom:6px;">
              ${d.recTitle}
            </div>
            <div style="font-size:13px; color:#64748b; margin-bottom:12px;">
              ${d.recDesc}
            </div>
            <div style="display:flex; gap:10px;">
              <button onclick="provOpenQuickEnroll('${d.freeCourseKey}')" style="background:#0d9488; color:#ffffff; border:none; padding:9px 18px; border-radius:9999px; font-size:12.5px; font-weight:800; cursor:pointer;">
                🎁 Đăng ký học Free ngay
              </button>
              <button onclick="provOpenPracticalDemo(${d.demoId})" style="background:#fef3c7; color:#92400e; border:1px solid #f59e0b; padding:9px 16px; border-radius:9999px; font-size:12.5px; font-weight:800; cursor:pointer;">
                ⚡ Xem Live Demo
              </button>
            </div>
          </div>
        </div>
      `;
    }

    function provFilterPill(cat) {
      ['All', 'Free', 'Practice', 'Pro'].forEach(k => {
        const el = document.getElementById('pill' + k);
        if (el) {
          if (k.toLowerCase() === cat.toLowerCase()) {
            el.style.background = '#0d9488';
            el.style.borderColor = '#0d9488';
            el.style.color = '#ffffff';
          } else {
            el.style.background = '#ffffff';
            el.style.borderColor = '#cbd5e1';
            el.style.color = '#334155';
          }
        }
      });

      const cards = document.querySelectorAll('.prov-course-card');
      cards.forEach(c => {
        const cardCat = c.getAttribute('data-category');
        if (cat === 'all' || cardCat === cat) {
          c.style.display = 'flex';
        } else {
          c.style.display = 'none';
        }
      });
    }

    function provScrollToSection(id) {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }

    // Quick Enroll Modal Handlers
    const ENROLL_COURSE_TITLES = {
      'genai_free': 'Generative AI Essentials: Làm Chủ AI Căn Bản (0 VNĐ)',
      'prompt_free': 'Prompt Engineering & Tự Động Hóa với Multi-LLMs (0 VNĐ)',
      'rag_practice': 'Masterclass: Xây Dựng Hệ Thống RAG & AI Assistant (Học thử 0đ)',
      'data_practice': 'AI Data Analytics: Tự Động Hóa Báo Cáo Kinh Doanh (Học thử 0đ)',
      'mlops_pro': 'AI Engineering & MLOps Specialization (Tư vấn 1-1 & Dùng thử PRO)',
      'leader_pro': 'AI Transformation Leader: Quản lý & Vận hành (Tư vấn 1-1)',
      'free_general': 'Gói Khóa Học AI Nền Tảng Toàn Diện (0 VNĐ)'
    };

    function provOpenQuickEnroll(courseKey) {
      const modal = document.getElementById('provQuickEnrollModal');
      const titleBox = document.getElementById('provEnrollCourseName');
      const formArea = document.getElementById('provEnrollFormArea');
      const successArea = document.getElementById('provEnrollSuccessArea');

      if (!modal) return;
      if (titleBox) {
        titleBox.textContent = ENROLL_COURSE_TITLES[courseKey] || 'Khóa Học AI Bù Đắp Kỹ Năng (0 VNĐ)';
      }
      if (formArea) formArea.style.display = 'block';
      if (successArea) successArea.style.display = 'none';

      // Pre-fill user info if logged in
      try {
        const u = currentUser || JSON.parse(localStorage.getItem('current_user') || '{}');
        const nameInput = document.getElementById('provEnrollName');
        const emailInput = document.getElementById('provEnrollEmail');
        if (nameInput && u.full_name) nameInput.value = u.full_name;
        if (emailInput && u.email) emailInput.value = u.email;
      } catch(e) {}

      modal.style.display = 'flex';
    }

    function provCloseQuickEnroll() {
      const modal = document.getElementById('provQuickEnrollModal');
      if (modal) modal.style.display = 'none';
    }

    let currentQuickEnrollKey = 'genai_free';
    function provSubmitQuickEnroll(e) {
      e.preventDefault();
      localStorage.setItem('enrolled_free_' + (currentQuickEnrollKey || 'genai_free'), 'true');
      const formArea = document.getElementById('provEnrollFormArea');
      const successArea = document.getElementById('provEnrollSuccessArea');
      if (formArea) formArea.style.display = 'none';
      if (successArea) successArea.style.display = 'block';
      updatePremiumPlanUI();
      if (document.getElementById('cvCourseRecommendations')) {
        const missingChips = Array.from(document.querySelectorAll('#resCvMissingSkills .chip')).map(c => c.textContent.replace('', '').trim());
        if (missingChips.length) renderCvCourseRecommendations(missingChips);
      }
    }

    
    // ══════════════════════════════════════════════════════════════════
    // PACKAGE-AWARE COURSE DESIGNER & DETAIL VIEW ENGINE
    // ══════════════════════════════════════════════════════════════════
    
    // Switch between 3 packages in the Course Designer Modal
    function provSelectPackage(pkg) {
      document.getElementById('provModalPackage').value = pkg;
      
      const cardFree = document.getElementById('cardPkg_free');
      const cardPractice = document.getElementById('cardPkg_practice');
      const cardPro = document.getElementById('cardPkg_pro');
      
      const cfgFree = document.getElementById('provPkgConfig_free');
      const cfgPractice = document.getElementById('provPkgConfig_practice');
      const cfgPro = document.getElementById('provPkgConfig_pro');
      
      const priceInput = document.getElementById('provModalPrice');
      const policyInput = document.getElementById('provModalPolicy');
      
      // Reset styles
      [cardFree, cardPractice, cardPro].forEach(c => {
        if (c) {
          c.style.border = '1.5px solid #cbd5e1';
          c.style.background = '#ffffff';
        }
      });
      [cfgFree, cfgPractice, cfgPro].forEach(cfg => {
        if (cfg) cfg.style.display = 'none';
      });

      if (pkg === 'free') {
        if (cardFree) {
          cardFree.style.border = '2px solid #10b981';
          cardFree.style.background = '#f0fdf4';
        }
        if (cfgFree) cfgFree.style.display = 'block';
        if (priceInput) {
          priceInput.value = '0 VNĐ';
          priceInput.style.color = '#10b981';
          priceInput.readOnly = true;
        }
        if (policyInput) policyInput.value = 'Miễn phí 100% trọn đời';
      } else if (pkg === 'practice') {
        if (cardPractice) {
          cardPractice.style.border = '2px solid #f59e0b';
          cardPractice.style.background = '#fffbeb';
        }
        if (cfgPractice) cfgPractice.style.display = 'block';
        if (priceInput) {
          priceInput.value = '550.000 VNĐ';
          priceInput.style.color = '#d97706';
          priceInput.readOnly = false;
        }
        if (policyInput) policyInput.value = 'Học thử Free 1 buổi + Tặng Dataset';
      } else if (pkg === 'pro') {
        if (cardPro) {
          cardPro.style.border = '2px solid #7c3aed';
          cardPro.style.background = '#f5f3ff';
        }
        if (cfgPro) cfgPro.style.display = 'block';
        if (priceInput) {
          priceInput.value = '2.450.000 VNĐ';
          priceInput.style.color = '#7c3aed';
          priceInput.readOnly = false;
        }
        if (policyInput) policyInput.value = 'Trả góp 0% · Học bổng 30%';
      }
    }

    // Enhance provOpenAddCourseModal to support Package selection
    const _origProvOpenAddCourseModal = window.provOpenAddCourseModal;
    window.provOpenAddCourseModal = function(prefillSkill = '', defaultPkg = 'free') {
      const modal = document.getElementById('provAddCourseModal');
      if (!modal) return;

      document.getElementById('provModalHeading').textContent = 'Thiết kế khóa học mới theo gói';
      document.getElementById('provModalSubheading').textContent = 'Chọn gói đào tạo và cấu hình quyền lợi phù hợp với đối tượng học viên.';
      document.getElementById('provModalSubmitBtn').textContent = 'LƯU THIẾT KẾ KHÓA HỌC';
      document.getElementById('provModalEditId').value = '';

      // Default fields
      document.getElementById('provModalTitle').value = '';
      document.getElementById('provModalUrl').value = 'https://mekongskills.vn/khoa-hoc-ai';
      document.getElementById('provModalPlatform').value = 'Mekong Skills';
      document.getElementById('provModalOutcomes').value = '';
      document.getElementById('provModalSkillsAcquired').value = '';
      document.getElementById('provModalToolsAcquired').value = '';

      if (prefillSkill) {
        const skillSelect = document.getElementById('provModalSkill');
        if (skillSelect) {
          for (let i = 0; i < skillSelect.options.length; i++) {
            if (skillSelect.options[i].value.toLowerCase().includes(prefillSkill.toLowerCase())) {
              skillSelect.selectedIndex = i;
              break;
            }
          }
        }
      }

      provSelectPackage(defaultPkg);
      modal.style.display = 'flex';
    };

    // Enhance provOpenEditCourseModal to populate package data
    window.provOpenEditCourseModal = function(courseId) {
      const course = provCoursesList.find(c => c.id === courseId);
      if (!course) return;

      const modal = document.getElementById('provAddCourseModal');
      if (!modal) return;

      document.getElementById('provModalHeading').textContent = 'Chỉnh sửa thiết kế khóa học';
      document.getElementById('provModalSubheading').textContent = 'Cập nhật lại quyền lợi gói và nội dung khóa học.';
      document.getElementById('provModalSubmitBtn').textContent = 'LƯU CẬP NHẬT';
      document.getElementById('provModalEditId').value = course.id;

      document.getElementById('provModalTitle').value = course.title || '';
      document.getElementById('provModalPlatform').value = course.platform || 'Mekong Skills';
      document.getElementById('provModalUrl').value = course.url || '';

      const pkg = course.package || (course.price === '0 VNĐ' ? 'free' : (course.price && course.price.includes('2.') ? 'pro' : 'practice'));
      provSelectPackage(pkg);

      const priceInput = document.getElementById('provModalPrice');
      if (priceInput && course.price) priceInput.value = course.price;

      modal.style.display = 'flex';
    };

    // Override provSubmitNewCourse to store package information
    window.provSubmitNewCourse = function(e) {
      e.preventDefault();
      const editId = document.getElementById('provModalEditId').value;
      const title = document.getElementById('provModalTitle').value.trim();
      const skill = document.getElementById('provModalSkill').value;
      const industry = document.getElementById('provModalIndustry').value;
      const pkg = document.getElementById('provModalPackage').value;
      const price = document.getElementById('provModalPrice').value;
      const platform = document.getElementById('provModalPlatform').value.trim() || 'Mekong Skills';
      const url = document.getElementById('provModalUrl').value.trim();
      const outcomes = document.getElementById('provModalOutcomes').value.split('\n').filter(Boolean);
      const skills = document.getElementById('provModalSkillsAcquired').value.split('\n').filter(Boolean);
      const tools = document.getElementById('provModalToolsAcquired').value.split('\n').filter(Boolean);

      const themeMap = {
        free: { bg: '#e6f7f5', titleColor: '#0a5146', badgeColor: '#0a5146' },
        practice: { bg: '#fffbeb', titleColor: '#92400e', badgeColor: '#b45309' },
        pro: { bg: '#f5f3ff', titleColor: '#581c87', badgeColor: '#6d28d9' }
      };

      if (editId) {
        // Edit existing
        const idx = provCoursesList.findIndex(c => c.id == editId);
        if (idx !== -1) {
          provCoursesList[idx].title = title;
          provCoursesList[idx].skill = skill.split('·')[0].trim();
          provCoursesList[idx].industry = industry;
          provCoursesList[idx].package = pkg;
          provCoursesList[idx].price = price;
          provCoursesList[idx].platform = platform;
          provCoursesList[idx].url = url;
          provCoursesList[idx].theme = themeMap[pkg] || themeMap.free;
        }
      } else {
        // Create new
        const newCourse = {
          id: Date.now(),
          title: title,
          skill: skill.split('·')[0].trim(),
          industry: industry,
          package: pkg,
          price: price,
          platform: platform,
          status: 'active',
          statusLabel: 'Đang phân phối',
          priority: pkg === 'pro' ? '1 (VIP)' : '2',
          clicks: 0,
          date: new Date().toLocaleDateString('vi-VN'),
          url: url,
          theme: themeMap[pkg] || themeMap.free,
          outcomes: outcomes,
          skills: skills,
          tools: tools
        };
        provCoursesList.unshift(newCourse);
      }

      provCloseAddCourseModal();
      if (typeof renderProviderCourses === 'function') renderProviderCourses();
      alert('🎉 Lưu thiết kế khóa học thành công! Khóa học đã được phân loại đúng gói và sẵn sàng phục vụ học viên.');
    };

    // Override openCourseDetailModal to tailor view based on Package
    const _origOpenCourseDetailModal = window.openCourseDetailModal;
    window.openCourseDetailModal = function(courseId) {
      // Prioritize rich MVP LMS Studio Courses (genai_free, rag_practice, mlops_pro, leader_pro)
      if (typeof MVP_COURSES_DETAILED !== 'undefined') {
        const isMvp = MVP_COURSES_DETAILED[courseId] ||
          (courseId === 1 || courseId === '1' || courseId === 2 || courseId === '2' ||
           courseId === 3 || courseId === '3' || courseId === 4 || courseId === '4' ||
           courseId === 5 || courseId === '5' || courseId === 6 || courseId === '6' ||
           courseId === 'genai_free' || courseId === 'rag_practice' || courseId === 'mlops_pro' || courseId === 'leader_pro');
        if (isMvp && typeof _origOpenCourseDetailModal === 'function') {
          return _origOpenCourseDetailModal(courseId);
        }
      }

      window.currentCdmCourseId = courseId;
      
      // Lookup in all lists
      let course = provCoursesList.find(c => c.id == courseId);
      if (!course && typeof COURSES_DATA !== 'undefined') {
        course = COURSES_DATA.find(c => c.id == courseId);
      }
      if (!course) {
        course = provCoursesList[0];
      }

      // Determine package: 'free', 'practice', or 'pro'
      const titleLower = (course.title || '').toLowerCase();
      let pkg = course.package || 'free';
      if (!course.package) {
        if (titleLower.includes('pro') || titleLower.includes('specialization') || titleLower.includes('leader') || titleLower.includes('mlops')) {
          pkg = 'pro';
        } else if (titleLower.includes('thực chiến') || titleLower.includes('masterclass') || titleLower.includes('rag') || titleLower.includes('analytics')) {
          pkg = 'practice';
        } else {
          pkg = 'free';
        }
      }

      const modal = document.getElementById('courseDetailModal');
      if (!modal) return;

      // Update Header Badges
      const skillBadge = document.getElementById('cdmSkillBadge');
      if (skillBadge) {
        if (pkg === 'free') {
          skillBadge.textContent = '🎁 GÓI MIỄN PHÍ 100%';
          skillBadge.style.background = '#d1fae5';
          skillBadge.style.color = '#065f46';
        } else if (pkg === 'practice') {
          skillBadge.textContent = '⚡ GÓI THỰC CHIẾN DOANH NGHIỆP';
          skillBadge.style.background = '#fef3c7';
          skillBadge.style.color = '#92400e';
        } else {
          skillBadge.textContent = '💎 GÓI CHUYÊN SÂU PRO';
          skillBadge.style.background = '#ede9fe';
          skillBadge.style.color = '#6d28d9';
        }
      }

      const provEl = document.getElementById('cdmProvider');
      if (provEl) provEl.textContent = course.platform || course.provider || 'Học viện Mekong Skills';

      const titleEl = document.getElementById('cdmTitle');
      if (titleEl) titleEl.textContent = course.title;

      const durEl = document.getElementById('cdmDuration');
      if (durEl) durEl.textContent = course.duration || (pkg === 'free' ? '8–12 giờ' : (pkg === 'practice' ? '4–6 tuần' : '16 tuần'));

      const priceEl = document.getElementById('cdmPrice');
      if (priceEl) {
        if (pkg === 'free') {
          priceEl.textContent = '0 VNĐ (Miễn phí)';
          priceEl.style.color = '#10b981';
        } else if (pkg === 'practice') {
          priceEl.textContent = course.price || '550.000 VNĐ (Học thử 0đ)';
          priceEl.style.color = '#d97706';
        } else {
          priceEl.textContent = course.price || '2.450.000 VNĐ (Trả góp 0%)';
          priceEl.style.color = '#7c3aed';
        }
      }

      // Dynamic Tier Highlight Box (cdmTierFeatureBox)
      const tierBox = document.getElementById('cdmTierFeatureBox');
      if (tierBox) {
        if (pkg === 'free') {
          tierBox.style.background = '#f0fdf4';
          tierBox.style.border = '1.5px solid #86efac';
          tierBox.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
              <span style="font-size:16px;">🎁</span>
              <strong style="color:#065f46; font-size:13.5px;">ĐẶC QUYỀN GÓI HỌC MIỄN PHÍ:</strong>
            </div>
            <div style="font-size:12.5px; color:#166534; line-height:1.5;">
              • Truy cập toàn bộ video bài giảng &amp; tài liệu thực hành không mất phí.<br>
              • <strong>Tặng kèm:</strong> Thư viện 150+ Prompts AI doanh nghiệp + Ebook cẩm nang GenAI 2026.<br>
              • Cấp Giấy chứng nhận hoàn thành sau khi vượt qua bài kiểm tra trắc nghiệm cuối khóa.
            </div>
          `;
        } else if (pkg === 'practice') {
          tierBox.style.background = '#fffbeb';
          tierBox.style.border = '1.5px solid #fde68a';
          tierBox.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
              <span style="font-size:16px;">⚡</span>
              <strong style="color:#92400e; font-size:13.5px;">BÀI TOÁN DOANH NGHIỆP THỰC TẾ:</strong>
            </div>
            <div style="font-size:12.5px; color:#78350f; line-height:1.5;">
              • <strong>Case Study:</strong> Xây dựng giải pháp giải quyết tình huống thật của doanh nghiệp ĐBSCL.<br>
              • Trực tiếp code trên Live Lab, có AI hướng dẫn giải thuật từng bước.<br>
              • Chính sách ưu đãi: <strong>Học thử 1 buổi Free</strong> trước khi quyết định đóng học phí.
            </div>
          `;
        } else {
          tierBox.style.background = '#f5f3ff';
          tierBox.style.border = '1.5px solid #ddd6fe';
          tierBox.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
              <span style="font-size:16px;">👑</span>
              <strong style="color:#5b21b6; font-size:13.5px;">QUYỀN LỢI ĐỘC QUYỀN CHUYÊN SÂU PRO:</strong>
            </div>
            <div style="font-size:12.5px; color:#4c1d95; line-height:1.5;">
              • <strong>Mentor 1-on-1:</strong> Chuyên gia AI chấm và review code chi tiết từng tuần.<br>
              • <strong>Đồ án Capstone:</strong> Sản phẩm hoàn chỉnh để đưa vào Portfolio xin việc cấp Senior.<br>
              • <strong>Cam kết đầu ra:</strong> Kết nối trực tiếp với 95+ doanh nghiệp đối tác tuyển dụng với mức lương mục tiêu 20–35 triệu.
            </div>
          `;
        }
      }

      // Populate outcomes, skills, tools
      const details = (typeof COURSE_DETAILS_DATA !== 'undefined' && COURSE_DETAILS_DATA[course.id]) || {
        outcomes: course.outcomes || [
          'Làm chủ công nghệ và kỹ thuật AI cốt lõi',
          'Tự động hóa tác vụ và tối ưu hóa thời gian xử lý',
          'Ứng dụng trực tiếp vào bài toán thực tế của doanh nghiệp',
          'Xây dựng sản phẩm hoàn thiện sẵn sàng triển khai'
        ],
        skills: course.skills || [course.skill || 'AI', 'Prompt Engineering', 'Automation', 'Problem Solving'],
        tools: course.tools || ['ChatGPT-4o', 'Claude 3.5', 'Python', 'FastAPI']
      };

      const outcomesGrid = document.getElementById('cdmOutcomesGrid');
      if (outcomesGrid) {
        outcomesGrid.innerHTML = details.outcomes.map(item => `
          <div style="display:flex;align-items:flex-start;gap:9px;font-size:13px;color:#1e293b;font-weight:500;line-height:1.45;">
            <span style="width:19px;height:19px;border-radius:50%;background:#ccfbf1;color:#0d9488;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;flex-shrink:0;margin-top:1px;">✓</span>
            <span>${item}</span>
          </div>
        `).join('');
      }

      const skillsList = document.getElementById('cdmSkillsList');
      if (skillsList) {
        skillsList.innerHTML = details.skills.map(s => `
          <span style="background:#ccfbf1;color:#0f766e;border-radius:9999px;padding:6px 14px;font-size:12.5px;font-weight:700;">
            ${s}
          </span>
        `).join('');
      }

      const toolsList = document.getElementById('cdmToolsList');
      if (toolsList) {
        toolsList.innerHTML = details.tools.map(t => `
          <span style="background:#f1f5f9;color:#334155;border-radius:9999px;padding:6px 14px;font-size:12.5px;font-weight:700;">
            ${t}
          </span>
        `).join('');
      }

      // Dynamic Action Buttons according to package
      const enrollBtn = document.getElementById('cdmEnrollLink');
      if (enrollBtn) {
        if (pkg === 'free') {
          enrollBtn.textContent = '🚀 VÀO HỌC NGAY MIỄN PHÍ (0 VNĐ)';
          enrollBtn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
          enrollBtn.onclick = function(e) {
            e.preventDefault();
            closeCourseDetailModal();
            provOpenQuickEnroll('free_general');
          };
        } else if (pkg === 'practice') {
          enrollBtn.textContent = '📝 ĐĂNG KÝ HỌC THỬ 1 BUỔI FREE';
          enrollBtn.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
          enrollBtn.onclick = function(e) {
            e.preventDefault();
            closeCourseDetailModal();
            provOpenQuickEnroll('rag_practice');
          };
        } else {
          enrollBtn.textContent = '💎 NHẬN TƯ VẤN 1-ON-1 VỚI CHUYÊN GIA';
          enrollBtn.style.background = 'linear-gradient(135deg, #7c3aed, #6d28d9)';
          enrollBtn.onclick = function(e) {
            e.preventDefault();
            closeCourseDetailModal();
            provOpenQuickEnroll('mlops_pro');
          };
        }
      }

      modal.style.display = 'flex';
    };

    // Update provCoursesList to ensure diverse packages
    if (typeof provCoursesList !== 'undefined' && Array.isArray(provCoursesList)) {
      if (provCoursesList[0]) provCoursesList[0].package = 'free';
      if (provCoursesList[1]) provCoursesList[1].package = 'practice';
      if (provCoursesList[2]) provCoursesList[2].package = 'practice';
      if (provCoursesList[3]) provCoursesList[3].package = 'pro';
    }

    

// Loc dashboard analytics and AI Chatbox
function setOverviewChartType(type, btn) {
      overviewHoriz = (type === 'horizontal');
      if (btn && btn.parentElement) {
        btn.parentElement.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      }
      buildOverviewGapChart();
    }

function updateAdminWorkerStatCards(locKey) {
      const isLive = (window.dashboardDataMode === 'mysql');
      const live = window.liveDashboardData;
      const total = (live && live.kpi) ? (live.kpi.total_surveys || 0) : 0;
      const locName = (live && live.filters && live.filters.location_name) ? live.filters.location_name : (locKey || 'Toàn quốc');
      const perLabel = (live && live.filters && live.filters.period_label) ? live.filters.period_label : '';
      const totalStr = total.toLocaleString('vi-VN');
      const subText = isLive
        ? (total > 0 ? `${totalStr} hồ sơ CV thực tế từ MySQL (skill_intelligence) tại ${locName} (${perLabel})` : `Chưa có hồ sơ CV tại ${locName} (${perLabel})`)
        : `${totalStr} hồ sơ CV tham khảo toàn quốc (Hà Nội: 500, TP.HCM: 500, Cần Thơ: 506)`;
      const elTotal = document.getElementById('workerStatTotal');
      const elAnalyzed = document.getElementById('workerStatAnalyzed');
      const elPending = document.getElementById('workerStatPending');
      const elSub = document.getElementById('workerPageSub');
      const badge = document.getElementById('navBadgeWorkers');
      if (elTotal) elTotal.textContent = totalStr;
      if (elAnalyzed) elAnalyzed.textContent = totalStr;
      if (elPending) elPending.textContent = isLive ? '0' : '238';
      if (elSub) elSub.textContent = subText;
      if (badge) badge.textContent = totalStr;
    }

function updateAdminJobStatCards(locKey) {
      const isLive = (window.dashboardDataMode === 'mysql');
      const live = window.liveDashboardData;
      const total = (live && live.kpi) ? (live.kpi.total_jobs || 0) : 0;
      const locName = (live && live.filters && live.filters.location_name) ? live.filters.location_name : (locKey || 'Toàn quốc');
      const perLabel = (live && live.filters && live.filters.period_label) ? live.filters.period_label : '';
      const totalStr = total.toLocaleString('vi-VN');
      const subText = isLive
        ? (total > 0 ? `${totalStr} tin tuyển dụng thực tế từ MySQL (skill_intelligence) tại ${locName} (${perLabel})` : `Chưa có tin tuyển dụng tại ${locName} (${perLabel})`)
        : `${totalStr} tin tuyển dụng tham khảo toàn quốc (Hà Nội: 1.000, TP.HCM: 1.000, Cần Thơ: 1.007)`;
      const elTotal = document.getElementById('jobStatTotal');
      const elActive = document.getElementById('jobStatActive');
      const elExpired = document.getElementById('jobStatExpired');
      const elSub = document.getElementById('jobPageSub');
      const elBadge = document.getElementById('jobCountBadge');
      const badge = document.getElementById('navBadgeEmployers');
      if (elTotal) elTotal.textContent = totalStr;
      if (elActive) elActive.textContent = totalStr;
      if (elExpired) elExpired.textContent = isLive ? '0' : '481';
      if (elSub) elSub.textContent = subText;
      if (elBadge) elBadge.textContent = `${totalStr} Tin Tuyển Dụng`;
      if (badge) badge.textContent = totalStr;
    }

function updateAdminStatCards(locKey) {
      const isLive = (window.dashboardDataMode === 'mysql');
      const live = window.liveDashboardData;
      const kpi = (live && live.kpi) ? live.kpi : {};

      const elWorkers = document.getElementById('adminStatWorkersVal');
      const elWorkersLabel = document.getElementById('adminStatWorkersLabel');
      const elJobs = document.getElementById('adminStatJobsVal');
      const elJobsLabel = document.getElementById('adminStatJobsLabel');
      const elEmployers = document.getElementById('adminStatEmployersVal');
      const elEmployersLabel = document.getElementById('adminStatEmployersLabel');

      if (isLive) {
        const totalWorkers = (kpi.total_surveys !== undefined && kpi.total_surveys !== null) ? kpi.total_surveys : 500;
        const totalJobs = (kpi.total_jobs !== undefined && kpi.total_jobs !== null) ? kpi.total_jobs : 1000;
        const totalEmployers = 813; // 813 doanh nghiệp tuyển dụng trong bảng companies (skill_intelligence)

        if (elWorkers) elWorkers.textContent = totalWorkers.toLocaleString('vi-VN');
        if (elWorkersLabel) elWorkersLabel.textContent = 'Hồ Sơ Lao Động / CV (skill_intelligence)';

        if (elJobs) elJobs.textContent = totalJobs.toLocaleString('vi-VN');
        if (elJobsLabel) elJobsLabel.textContent = 'Tin Tuyển Dụng Thực Tế (skill_intelligence)';

        if (elEmployers) elEmployers.textContent = totalEmployers.toLocaleString('vi-VN');
        if (elEmployersLabel) elEmployersLabel.textContent = 'Doanh Nghiệp Tuyển Dụng (skill_intelligence)';
      } else {
        const isCT = (locKey === 'CT');
        const isHN = (locKey === 'HN');
        const isHCM = (locKey === 'HCM');

        let totalWorkers = 1500;
        let totalJobs = 3000;
        let totalEmployers = 261;

        if (isHN) {
          totalWorkers = 500;
          totalJobs = 1000;
          totalEmployers = 95;
        } else if (isHCM) {
          totalWorkers = 500;
          totalJobs = 1000;
          totalEmployers = 110;
        } else if (isCT) {
          totalWorkers = 500;
          totalJobs = 1000;
          totalEmployers = 56;
        }

        if (elWorkers) elWorkers.textContent = totalWorkers.toLocaleString('vi-VN');
        if (elWorkersLabel) elWorkersLabel.textContent = 'Người Lao Động (Demo 2026: HN, HCM, CT)';

        if (elJobs) elJobs.textContent = totalJobs.toLocaleString('vi-VN');
        if (elJobsLabel) elJobsLabel.textContent = 'Tin Tuyển Dụng (Demo 2026: TopCV Toàn quốc)';

        if (elEmployers) elEmployers.textContent = totalEmployers.toLocaleString('vi-VN');
        if (elEmployersLabel) elEmployersLabel.textContent = 'Nhà Tuyển Dụng (Demo 3 Đô Thị Điểm)';
      }
    }

// Chatbox state and upload logic live in /src/chatbox-cv.js.
function toggleAIChatMicrophone() {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        alert('Trình duyệt của bạn chưa hỗ trợ nhận diện giọng nói (Web Speech API). Vui lòng nhập bằng bàn phím.');
        return;
      }

      const micBtn = document.getElementById('aiChatMicBtn');
      if (aiChatboxState.isListening) {
        aiChatboxState.isListening = false;
        if (micBtn) {
          micBtn.style.background = 'var(--bg3)';
          micBtn.style.color = 'var(--text2)';
        }
        return;
      }

      try {
        const recognition = new SpeechRecognition();
        recognition.lang = 'vi-VN';
        recognition.interimResults = false;

        recognition.onstart = () => {
          aiChatboxState.isListening = true;
          if (micBtn) {
            micBtn.style.background = '#ef4444';
            micBtn.style.color = '#ffffff';
          }
        };

        recognition.onresult = (e) => {
          const text = e.results[0][0].transcript;
          const inp = document.getElementById('aiChatInputText');
          if (inp) {
            inp.value = text;
            handleSendAIChat(text);
          }
          aiChatboxState.isListening = false;
          if (micBtn) {
            micBtn.style.background = 'var(--bg3)';
            micBtn.style.color = 'var(--text2)';
          }
        };

        recognition.onerror = () => {
          aiChatboxState.isListening = false;
          if (micBtn) {
            micBtn.style.background = 'var(--bg3)';
            micBtn.style.color = 'var(--text2)';
          }
        };

        recognition.onend = () => {
          aiChatboxState.isListening = false;
          if (micBtn) {
            micBtn.style.background = 'var(--bg3)';
            micBtn.style.color = 'var(--text2)';
          }
        };

        recognition.start();
      } catch (e) {
        console.warn('SpeechRecognition error:', e);
        aiChatboxState.isListening = false;
      }
    }

    // ── Document Preview & Download Modal Controller ──
    const LOCAL_DOCUMENTS_FALLBACK = {
      it: {
        id: "it",
        title: "IT & Công nghệ – Bằng chứng xu hướng 2025–2026",
        industry: "IT & Công nghệ",
        filename: "IT_CongNghe.docx",
        file_size: "25.5 KB",
        source_reference: "Báo cáo Lương & Thị trường Tuyển dụng IT Việt Nam 2025–2026 (ITviec) & Bộ TT&TT",
        summary: "Báo cáo toàn cảnh thị trường CNTT & Công nghệ số giai đoạn 2025–2026, phân tích thực trạng phục hồi tuyển dụng có chọn lọc, tác động của AI đến nhu cầu nhân sự kỹ thuật cao và chiến lược phát triển kinh tế số quốc gia.",
        key_points: [
          "66,1% doanh nghiệp mở rộng nhân sự IT năm 2025; 69,6% có kế hoạch tiếp tục mở rộng trong năm 2026.",
          "73% doanh nghiệp đang ứng dụng AI; 65,1% tăng ngân sách cho AI và 62% mở rộng đội ngũ nhân sự chuyên môn AI.",
          "Tuyển dụng chuyển dịch từ số lượng sang chất lượng cao: ưu tiên năng lực giải quyết vấn đề (44,6%) và thích nghi công nghệ mới (43,4%).",
          "Doanh thu kinh tế số năm 2025 ước đạt 198 tỷ USD, đóng góp trên 1,07 triệu tỷ đồng vào GDP cả nước."
        ],
        download_url: "/api/insights/documents/it/download"
      },
      logistics: {
        id: "logistics",
        title: "Logistics & XNK – Bằng chứng xu hướng 2025–2026",
        industry: "Logistics & XNK",
        filename: "Logistics_XNK_FINAL_HOAN_CHINH.docx",
        file_size: "37.4 KB",
        source_reference: "Cục Thống kê, Bộ Công Thương & Báo cáo Thị trường Logistics ManpowerGroup 2026",
        summary: "Nghiên cứu thị trường dịch vụ Logistics và hoạt động thương mại quốc tế xuất nhập khẩu Việt Nam 2025–2026, đà tăng trưởng kim ngạch kỷ lục và nhu cầu nhân lực số hóa chuỗi cung ứng.",
        key_points: [
          "Kim ngạch xuất nhập khẩu 10 tháng năm 2026 vượt mốc 1.010,6 tỷ USD (tăng 32,3% so với cùng kỳ).",
          "Thị trường dịch vụ logistics ước đạt quy mô 45–50 tỷ USD (~10% GDP), duy trì tăng trưởng 14–16%/năm.",
          "Triển vọng tuyển dụng Trade & Logistics phục hồi mạnh nhất trong khảo sát ManpowerGroup Q3/2026 (tăng 26 điểm %).",
          "61% doanh nghiệp tăng nhân sự cho biết động lực chính là mở rộng quy mô hoạt động thương mại và kho bãi."
        ],
        download_url: "/api/insights/documents/logistics/download"
      },
      finance: {
        id: "finance",
        title: "Kinh tế & Tài chính – Bằng chứng xu hướng 2025–2026",
        industry: "Kinh tế & Tài chính",
        filename: "KinhTe_TaiChinh_Final.docx",
        file_size: "38.8 KB",
        source_reference: "Nghiên cứu Học viện Ngân hàng trên 28 NHTM & Hiệp hội Kế toán Việt Nam",
        summary: "Phân tích tác động của tự động hóa nghiệp vụ (RPA/AI) và số hóa quy trình quản trị tài chính – ngân hàng đến cơ cấu việc làm, giải thích nguyên nhân giảm số tin tuyển dụng kế toán truyền thống.",
        key_points: [
          "Nghiên cứu trên 28 ngân hàng thương mại: tổng tài sản tăng trung vị 117% nhưng nhân sự chỉ tăng 11% (tối ưu hóa năng suất lao động).",
          "Các vị trí tác vụ lặp lại (nhập liệu, hạch toán cơ bản, thu ngân) chịu sự thay thế mạnh của phần mềm kế toán tự động và RPA.",
          "Ngành tài chính không suy thoái mà chuyển hướng tái cơ cấu: giảm số lượng việc làm phổ thông, gia tăng nhu cầu phân tích tài chính số và kiểm soát rủi ro.",
          "Đây là biến động theo số tin tuyển dụng trong mẫu phân tích, không đồng nghĩa AI là nguyên nhân duy nhất."
        ],
        download_url: "/api/insights/documents/finance/download"
      },
      tourism: {
        id: "tourism",
        title: "Du lịch & Khách sạn – Bằng chứng xu hướng 2025–2026",
        industry: "Du lịch & Khách sạn",
        filename: "DuLich_KhachSan_Final.docx",
        file_size: "38.7 KB",
        source_reference: "Cục Du lịch Quốc gia Việt Nam & Khảo sát Hoteljob 2025–2026",
        summary: "Đánh giá sự phục hồi của thị trường du lịch quốc tế và nội địa, đối chiếu giữa đà tăng trưởng doanh thu vượt mốc trước dịch và cơ chế tuyển dụng mang tính ổn định, mùa vụ.",
        key_points: [
          "Lượng khách quốc tế năm 2025 đạt 21,2 triệu lượt (+20,4%); 10 tháng năm 2026 đạt 19,5 triệu lượt (+13,8%).",
          "Tổng thu du lịch vượt 1.000 nghìn tỷ đồng, tăng trưởng 19% so với năm 2024.",
          "Tuyển dụng việc làm tăng trưởng ổn định (+3,8% trong biểu đồ) do doanh nghiệp ưu tiên tối ưu năng suất và tuyển bù nhân sự thời vụ.",
          "Nhu cầu tập trung cao ở các vị trí trực tiếp phục vụ: buồng phòng (31%), nhà hàng & bếp (28%), lễ tân tiền sảnh (22%)."
        ],
        download_url: "/api/insights/documents/tourism/download"
      }
    };

    async function openDocumentPreviewModal(docId, filename) {
      const modal = document.getElementById('documentPreviewModal');
      if (!modal) return;
      modal.style.display = 'flex';

      let key = (docId || '').toLowerCase();
      if (filename) {
        const fnLow = filename.toLowerCase();
        if (fnLow.includes('it')) key = 'it';
        else if (fnLow.includes('logistics') || fnLow.includes('xnk')) key = 'logistics';
        else if (fnLow.includes('dulich') || fnLow.includes('khachsan')) key = 'tourism';
        else if (fnLow.includes('kinhte') || fnLow.includes('taichinh')) key = 'finance';
      }

      let docData = LOCAL_DOCUMENTS_FALLBACK[key] || LOCAL_DOCUMENTS_FALLBACK['it'];

      try {
        const apiUrl = `${DASHBOARD_AUTH.API_BASE}/api/insights/documents/${key}/preview`;
        const res = await fetch(apiUrl);
        if (res.ok) {
          const json = await res.json();
          if (json && json.document) {
            docData = json.document;
          }
        }
      } catch (err) {
        console.log('Using local fallback preview data:', err);
      }

      const titleEl = document.getElementById('docPreviewTitle');
      if (titleEl) titleEl.textContent = docData.title || filename;

      const fnEl = document.getElementById('docPreviewFilename');
      if (fnEl) fnEl.textContent = docData.filename || filename;

      const indEl = document.getElementById('docPreviewIndustry');
      if (indEl) indEl.textContent = docData.industry || 'Ngành Trọng Điểm';

      const sizeEl = document.getElementById('docPreviewSize');
      if (sizeEl) sizeEl.textContent = docData.file_size || 'Word (.docx)';

      const srcEl = document.getElementById('docPreviewSource');
      if (srcEl) srcEl.textContent = docData.source_reference || 'Tài liệu nghiên cứu';

      const sumEl = document.getElementById('docPreviewSummary');
      if (sumEl) sumEl.textContent = docData.summary || '';

      const pointsList = document.getElementById('docPreviewKeyPoints');
      if (pointsList && docData.key_points) {
        pointsList.innerHTML = docData.key_points.map(pt => `<li style="margin-bottom:6px;line-height:1.5">${pt}</li>`).join('');
      }

      const dlBtn = document.getElementById('docPreviewDownloadBtn');
      if (dlBtn) {
        const dlUrl = `${DASHBOARD_AUTH.API_BASE}/api/insights/documents/${key}/download`;
        dlBtn.href = dlUrl;
        dlBtn.setAttribute('download', docData.filename || filename);
      }
    }

    function closeDocumentPreviewModal() {
      const modal = document.getElementById('documentPreviewModal');
      if (modal) modal.style.display = 'none';
    }

    async function openForecastReportModal(reportKey) {
      const modal = document.getElementById('documentPreviewModal');
      if (!modal) return;
      modal.style.display = 'flex';

      const titleEl = document.getElementById('docPreviewTitle');
      const fnEl = document.getElementById('docPreviewFilename');
      const indEl = document.getElementById('docPreviewIndustry');
      const sizeEl = document.getElementById('docPreviewSize');
      const srcEl = document.getElementById('docPreviewSource');
      const sumEl = document.getElementById('docPreviewSummary');
      const pointsList = document.getElementById('docPreviewKeyPoints');
      const dlBtn = document.getElementById('docPreviewDownloadBtn');

      if (titleEl) titleEl.textContent = 'Đang tải báo cáo nguồn 2026–2027...';
      if (sumEl) sumEl.textContent = '';
      if (pointsList) pointsList.innerHTML = '';

      const res = await fetch(`${DASHBOARD_AUTH.API_BASE}/api/dashboard/forecast-reports/${encodeURIComponent(reportKey)}/preview`);
      if (!res.ok) {
        if (titleEl) titleEl.textContent = 'Không tải được báo cáo nguồn';
        return;
      }
      const json = await res.json();
      const docData = json.document || {};
      if (titleEl) titleEl.textContent = docData.title || '';
      if (fnEl) fnEl.textContent = docData.filename || '';
      if (indEl) indEl.textContent = docData.industry || '';
      if (sizeEl) sizeEl.textContent = docData.file_size || 'Word (.docx)';
      if (srcEl) srcEl.textContent = docData.source_reference || '';
      if (sumEl) sumEl.textContent = docData.summary || '';
      if (pointsList && Array.isArray(docData.key_points)) {
        pointsList.innerHTML = '';
        docData.key_points.forEach(pt => {
          const li = document.createElement('li');
          li.style.marginBottom = '6px';
          li.style.lineHeight = '1.5';
          li.textContent = pt;
          pointsList.appendChild(li);
        });
      }
      if (dlBtn) {
        dlBtn.href = `${DASHBOARD_AUTH.API_BASE}/api/dashboard/forecast-reports/${encodeURIComponent(reportKey)}/download`;
        dlBtn.setAttribute('download', docData.filename || '');
      }
    }

// ── Tin UI Enhancements (Checkout Steps, Floating Gooey #u450, Profile Autocomplete) ──
    (function initU444CheckoutSteps() {
      const root = document.querySelector('[data-u444-steps]');
      if (!root) return;
      const st = root.querySelector('.u444-st');
      const live = root.querySelector('.u444-live');
      const S = Array.from(st.querySelectorAll('.u444-s'));
      const L = Array.from(st.querySelectorAll('.u444-ln'));
      const D = Array.from(st.querySelectorAll('.u444-dot'));
      const C = Array.from(st.querySelectorAll('.u444-card'));
      const LABELS = [
        'Cung Cấp CV / Hồ Sơ',
        'Gemini AI Quét Năng Lực',
        'Nhận Kết Quả & Kê Đơn',
        'Hoàn Tất Lộ Trình Học'
      ];
      let cur = 0;

      function go(n, focus) {
        const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const clamped = Math.max(0, Math.min(S.length - 1, Number(n) || 0));
        const from = cur;
        const step = rm ? 0 : 0.26;
        cur = clamped;

        L.forEach((ln, k) => {
          const on = k < cur;
          const d = on && k >= from ? (k - from) * step : !on && k < from ? (from - 1 - k) * step * 0.6 : 0;
          ln.style.setProperty('--d', d + 's');
          ln.classList.toggle('is-on', on);
        });

        S.forEach((li, k) => {
          const done = k < cur;
          const isCur = k === cur;
          const d = done && k >= from ? (k - from) * step + step : 0;
          li.style.setProperty('--d', d + 's');
          if (D[k]) D[k].style.setProperty('--d', d + 's');
          li.classList.toggle('is-done', done);
          li.classList.toggle('is-cur', isCur);
          if (D[k]) {
            D[k].setAttribute(
              'aria-label',
              LABELS[k] + (done ? ', đã hoàn thành' : isCur ? ', bước hiện tại' : '')
            );
            D[k].tabIndex = isCur ? 0 : -1;
          }
          if (isCur) li.setAttribute('aria-current', 'step');
          else li.removeAttribute('aria-current');
        });

        if (live) live.textContent = LABELS[cur] || '';
        if (focus && D[cur]) D[cur].focus({ preventScroll: true });
      }

      D.forEach((btn, i) => {
        btn.addEventListener('click', () => {
          if (i !== cur) go(i, false);
        });
      });

      C.forEach((card, i) => {
        card.addEventListener('click', () => {
          if (i !== cur) go(i, false);
        });
      });

      st.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        e.stopPropagation();
        const next = Math.max(0, Math.min(S.length - 1, cur + d));
        if (next !== cur) go(next, true);
      });

      window.setCvWizardStep = function (stepIndex, focus) {
        go(stepIndex, Boolean(focus));
      };

      go(0, false);
    })();

    (function initU450BackToTopSupport() {
      const root = document.querySelector('#u450RootWrap .u450');
      if (!root) return;
      const topBtn = root.querySelector('.u450-top');
      const openBtn = root.querySelector('.u450-open');
      const panel = root.querySelector('.u450-p');
      const closeBtn = root.querySelector('.u450-x');
      const form = root.querySelector('.u450-f');
      const input = root.querySelector('.u450-in');
      const msgs = root.querySelector('.u450-msgs');
      let gen = 0;

      function isReducedMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }

      function computeScrollProgress() {
        const doc = document.documentElement;
        const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
        return maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      }

      function setProgress(v, ms) {
        topBtn.style.setProperty('--pd', (ms || 250) + 'ms');
        topBtn.style.setProperty('--p', Number(v || 0).toFixed(3));
      }

      function later(fn, ms) {
        const g = gen;
        setTimeout(() => {
          if (root.isConnected && g === gen) fn();
        }, ms);
      }

      let isFlying = false;
      function syncScroll() {
        if (!isFlying) {
          setProgress(computeScrollProgress(), isReducedMotion() ? 1 : 220);
        }
      }
      window.addEventListener('scroll', syncScroll, { passive: true });
      syncScroll();

      topBtn.addEventListener('click', () => {
        const rm = isReducedMotion();
        gen += 1;
        isFlying = true;
        topBtn.classList.remove('is-fly');
        void topBtn.offsetWidth;
        topBtn.classList.add('is-fly');
        setProgress(0, rm ? 1 : 700);
        window.scrollTo({ top: 0, behavior: rm ? 'auto' : 'smooth' });

        later(() => { topBtn.classList.add('is-hide'); }, rm ? 300 : 850);
        later(() => {
          topBtn.classList.remove('is-hide', 'is-fly');
          isFlying = false;
          setProgress(computeScrollProgress(), rm ? 1 : 1000);
        }, rm ? 1400 : 1950);
      });

      function openPanel() {
        const rm = isReducedMotion();
        root.classList.add('is-open');
        openBtn.setAttribute('aria-expanded', 'true');
        panel.inert = false;
        setTimeout(() => {
          if (root.classList.contains('is-open')) input.focus({ preventScroll: true });
        }, rm ? 0 : 320);
      }

      function closePanel() {
        root.classList.remove('is-open');
        openBtn.setAttribute('aria-expanded', 'false');
        panel.inert = true;
        openBtn.focus({ preventScroll: true });
      }

      openBtn.addEventListener('click', () => {
        if (typeof toggleAIChatbox === 'function') {
          toggleAIChatbox(true);
        } else if (panel) {
          openPanel();
        }
      });
      if (closeBtn) closeBtn.addEventListener('click', closePanel);
      if (panel) {
        panel.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closePanel();
          }
        });
      }

      if (form) {
        form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = input.value.trim();
        if (!q) return;

        const userMsg = document.createElement('p');
        userMsg.className = 'u450-bb is-me';
        userMsg.textContent = q;
        msgs.appendChild(userMsg);
        input.value = '';
        msgs.scrollTop = msgs.scrollHeight;

        const botReply = document.createElement('p');
        botReply.className = 'u450-bb';
        botReply.textContent = 'Đang phân tích dữ liệu...';
        msgs.appendChild(botReply);
        msgs.scrollTop = msgs.scrollHeight;

        try {
          const base = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) || (typeof window.getApiBase === 'function' ? window.getApiBase() : '');
          const ctx = typeof getAIChatContext === 'function' ? getAIChatContext() : {};
          const headers = { 'Content-Type': 'application/json' };

          const resp = await fetch(`${base}/api/insights/chat`, {
            credentials: 'include',
            method: 'POST',
            headers,
            body: JSON.stringify({
              message: q,
              conversation_id: (typeof aiChatboxState !== 'undefined' && aiChatboxState.conversationId) || ('u450_' + Date.now()),
              context: ctx,
              history: []
            })
          });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          const data = await resp.json();
          const ans = String(data.answer || 'Đã phân tích xong dữ liệu.');
          botReply.textContent = ans.length > 260 ? ans.slice(0, 257) + '...' : ans;
        } catch (err) {
          botReply.textContent = 'Đã tiếp nhận câu hỏi. Nhấn nút mở rộng ở góc trên để mở AI Chatbot đầy đủ.';
        }
        msgs.scrollTop = msgs.scrollHeight;
        });
      }
    })();

    (function initU434NameInput() {
      const wrap = document.getElementById('u434NameWrap');
      const box = document.getElementById('u434NameBox');
      const inp = document.getElementById('recName');
      const resetBtn = document.getElementById('btnResetRecForm');
      if (!wrap || !box || !inp) return;
      let touched = false;

      function sync(shakeOnErr) {
        const val = (inp.value || '').trim();
        const isOk = val.length >= 2;
        const isErr = touched && !isOk;
        box.classList.toggle('is-ok', isOk);
        box.classList.toggle('is-err', isErr);
        wrap.setAttribute('data-s', isOk ? 'ok' : isErr ? 'err' : 'idle');
        if (resetBtn) resetBtn.style.display = val.length > 0 ? 'inline-flex' : 'none';
        if (shakeOnErr && isErr) {
          box.classList.remove('is-shaking');
          void box.offsetWidth;
          box.classList.add('is-shaking');
        }
      }

      inp.addEventListener('focus', () => {
        box.classList.add('is-focus');
      });
      inp.addEventListener('input', () => {
        if ((inp.value || '').trim().length > 0) touched = true;
        sync(false);
      });
      inp.addEventListener('blur', () => {
        box.classList.remove('is-focus');
        touched = true;
        sync(true);
      });

      window.syncU434State = function (markTouched) {
        if (typeof markTouched === 'boolean') touched = markTouched;
        sync(false);
      };
      sync(false);
    })();

    (function initU029AndU019Events() {
      const catBox = document.getElementById('categorySkillsContainer');
      const tagBox = document.getElementById('selectedSkillTags');
      const tagInput = document.getElementById('skillSearchInput');

      if (catBox) {
        catBox.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-skill]');
          if (!btn) return;
          const sk = btn.getAttribute('data-skill');
          if (sk) toggleCategorySkill(sk);
        });
      }

      if (tagBox) {
        tagBox.addEventListener('click', (e) => {
          const rmBtn = e.target.closest('[data-remove-skill]');
          if (!rmBtn) return;
          e.stopPropagation();
          const sk = rmBtn.getAttribute('data-remove-skill');
          if (sk) removeSkill(sk);
        });
      }

      if (tagInput) {
        tagInput.addEventListener('keydown', (e) => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            const rawVal = tagInput.value.trim().replace(/^#/, '');
            if (!rawVal) return;
            if (selectedSkills.length >= U029_MAX_SKILLS) {
              u029Say(`Bạn có thể chọn tối đa ${U029_MAX_SKILLS} kỹ năng`, true);
              const f = document.getElementById('u029TagField');
              if (f) { f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); }
              return;
            }
            if (selectedSkills.some(t => t.toLowerCase() === rawVal.toLowerCase())) {
              u029Say(`Kỹ năng "#${rawVal}" đã có trong danh sách`, true);
              return;
            }
            u029ArmedIndex = null;
            selectedSkills.push(rawVal);
            tagInput.value = '';
            u029Say(`Đã thêm #${rawVal}`, false);
            renderSelectedTags();
            renderCategorySkills('');
          } else if (e.key === 'Backspace' && !tagInput.value) {
            if (!selectedSkills.length) return;
            const lastIdx = selectedSkills.length - 1;
            if (u029ArmedIndex === lastIdx) {
              const removed = selectedSkills[lastIdx];
              removeSkill(removed);
            } else {
              u029ArmedIndex = lastIdx;
              renderSelectedTags();
            }
          } else {
            if (u029ArmedIndex !== null) {
              u029ArmedIndex = null;
              renderSelectedTags();
            }
          }
        });
      }
    })();

    (function initU422StudentStack() {
      const root = document.getElementById('u422StudentDeck');
      if (!root) return;
      const stEl = root.querySelector('.u422-st');
      const dotsEl = root.querySelector('.u422-hint-dots');
      if (!stEl || !dotsEl) return;

      const BASE_PROFILES = [
        {
          id: 'sv-it',
          name: 'Trần Văn An',
          role: 'Sinh viên CNTT • Năm 4',
          badge: 'IT & CÔNG NGHỆ',
          quote: 'Sinh viên CNTT muốn định hướng thăng tiến lên Backend Python Developer tại Mekong Tech.',
          initial: 'VA',
          color: '#6A57F2',
          major: 'IT',
          targetRole: 'Backend Developer',
          level: '4',
          currentRole: 'Sinh viên CNTT / Thực tập',
          skills: ['Java', 'Python', 'Git', 'SQL', 'MySQL', 'Object-Oriented Programming (OOP)', 'REST API', 'Docker']
        },
        {
          id: 'sv-acc',
          name: 'Nguyễn Thị Thu Hà',
          role: 'Cử nhân Kế toán • Fresher',
          badge: 'KẾ TOÁN – TÀI CHÍNH',
          quote: 'Thực tập sinh Kế toán cần bổ sung chuyên môn lên Kế Toán Tổng Hợp vững vàng.',
          initial: 'TH',
          color: '#E11D48',
          major: 'economics',
          targetRole: 'Kế toán tổng hợp',
          level: '4',
          currentRole: 'Thực tập sinh Kế toán',
          skills: ['Kế toán tổng hợp', 'MISA', 'Excel nâng cao', 'Lập báo cáo tài chính', 'Thuế GTGT']
        },
        {
          id: 'sv-log',
          name: 'Lê Hoàng Nam',
          role: 'Kinh doanh quốc tế • Logistics',
          badge: 'LOGISTICS & XNK',
          quote: 'Thực tập kho vận ĐBSCL muốn bứt phá lên Chuyên Viên Xuất Nhập Khẩu.',
          initial: 'HN',
          color: '#0284C7',
          major: 'logistics',
          targetRole: 'Chuyên viên Xuất nhập khẩu',
          level: '5',
          currentRole: 'Thực tập kho vận',
          skills: ['Incoterms 2020', 'Tiếng Anh thương mại', 'Quản lý kho bãi', 'Khai báo hải quan']
        },
        {
          id: 'sv-ai',
          name: 'Lê Thảo Vy',
          role: 'Khoa học dữ liệu • Năm 3',
          badge: 'AI & MACHINE LEARNING',
          quote: 'Sinh viên muốn bứt phá lên AI / Machine Learning Engineer chuyên sâu.',
          initial: 'TV',
          color: '#10B981',
          major: 'IT',
          targetRole: 'AI Engineer',
          level: '3',
          currentRole: 'Sinh viên Khoa học dữ liệu',
          skills: ['Python', 'Machine Learning', 'PyTorch', 'SQL', 'Docker', 'Git']
        }
      ];

      const STAR_PATH = 'm7 1.2 1.75 3.6 3.95.55-2.86 2.78.68 3.92L7 10.2l-3.52 1.85.68-3.92L1.3 5.35l3.95-.55z';
      const DEPTH = [[0, 1, 1], [10, 0.94, 1], [20, 0.88, 1], [20, 0.86, 0]];
      let order = [];
      let busy = false;
      let held = false;
      let autoTimer = null;
      let drag = null;
      let topIndex = 0;

      function applyStudentProfile(profile) {
        const nameEl = document.getElementById('recName');
        const prevEl = document.getElementById('recPrevRole');
        const majorEl = document.getElementById('recMajor');
        const levelEl = document.getElementById('recLevel');
        if (nameEl) { nameEl.value = profile.name; }
        if (prevEl) {
          prevEl.value = profile.currentRole || '';
          prevEl.classList.toggle('is-ok', Boolean(prevEl.value.trim()));
        }
        if (majorEl && profile.major) {
          majorEl.value = profile.major;
          onMajorChange(profile.major);
        }
        const roleEl = document.getElementById('recTargetRole');
        if (roleEl && profile.targetRole) {
          const hit = Array.from(roleEl.options).find(o =>
            o.value.toLowerCase().includes(profile.targetRole.toLowerCase()) ||
            o.textContent.toLowerCase().includes(profile.targetRole.toLowerCase())
          );
          if (hit) {
            roleEl.value = hit.value;
            updateTargetRoleHint(hit.value);
          }
        }
        if (levelEl && profile.level) {
          levelEl.value = String(profile.level);
        }
        selectedSkills = Array.isArray(profile.skills) ? [...profile.skills] : [];
        u029ArmedIndex = null;
        renderSelectedTags();
        renderCategorySkills('');
        if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
        if (typeof window.syncU434State === 'function') window.syncU434State(true);
        u029Say(`Đã nạp hồ sơ: ${profile.name} (${selectedSkills.length} kỹ năng)`, false);
      }

      function place(el, depth) {
        const p = DEPTH[Math.min(depth, 3)];
        el.style.setProperty('--dy', `${p[0]}px`);
        el.style.setProperty('--s', p[1]);
        el.style.setProperty('--o', p[2]);
        el.style.zIndex = 10 - depth;
        el.classList.toggle('is-top', depth === 0);
        el.setAttribute('aria-hidden', String(depth !== 0));
      }

      function layout() {
        order.forEach((el, idx) => place(el, idx));
      }

      function triggerStars(el) {
        el.classList.remove('is-on');
        void el.offsetWidth;
        el.classList.add('is-on');
      }

      function clearPose(el) {
        ['--x', '--y', '--r'].forEach(k => el.style.removeProperty(k));
      }

      function syncDots() {
        dotsEl.querySelectorAll('.u422-hint-dot').forEach((d, idx) => {
          d.classList.toggle('is-active', idx === topIndex);
          d.setAttribute('aria-selected', String(idx === topIndex));
        });
      }

      function schedule() {
        if (autoTimer) clearTimeout(autoTimer);
        const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (rm || held || order.length < 2) return;
        autoTimer = setTimeout(() => {
          if (!held) nextCard(-1);
        }, 4000);
      }

      function nextCard(dir = -1) {
        if (busy || order.length < 2) return;
        busy = true;
        const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const topEl = order[0];
        topEl.classList.add('is-fly');
        topEl.style.zIndex = 12;
        topEl.style.setProperty('--x', `${dir * 130}%`);
        topEl.style.setProperty('--y', '-14px');
        topEl.style.setProperty('--r', `${dir * 14}deg`);
        topEl.style.setProperty('--o', '0');

        const first = order.shift();
        order.push(first);
        order.slice(0, -1).forEach((el, idx) => place(el, idx));

        const newTop = order[0];
        triggerStars(newTop);
        topIndex = Number(newTop.dataset.idx || 0);
        syncDots();

        setTimeout(() => {
          topEl.classList.remove('is-fly');
          topEl.style.transition = 'none';
          clearPose(topEl);
          place(topEl, order.length - 1);
          void topEl.offsetWidth;
          topEl.style.transition = '';
          busy = false;
          schedule();
        }, rm ? 0 : 460);
      }

      function prevCard() {
        if (busy || order.length < 2) return;
        busy = true;
        const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const lastEl = order.pop();
        lastEl.style.transition = 'none';
        lastEl.style.setProperty('--x', '-130%');
        lastEl.style.setProperty('--y', '-14px');
        lastEl.style.setProperty('--r', '-14deg');
        lastEl.style.setProperty('--o', '0');
        lastEl.style.zIndex = 11;
        void lastEl.offsetWidth;
        lastEl.style.transition = '';

        order.unshift(lastEl);
        clearPose(lastEl);
        layout();
        triggerStars(lastEl);
        topIndex = Number(lastEl.dataset.idx || 0);
        syncDots();

        setTimeout(() => {
          busy = false;
          schedule();
        }, rm ? 0 : 400);
      }

      const starsHtml = Array.from({ length: 5 }).map((_, k) => `
        <i style="--i:${k}">
          <svg class="bg" viewBox="0 0 14 14" aria-hidden="true"><path d="${STAR_PATH}"/></svg>
          <svg class="fg" viewBox="0 0 14 14" aria-hidden="true"><path d="${STAR_PATH}"/></svg>
        </i>
      `).join('');

      stEl.innerHTML = BASE_PROFILES.map((s, idx) => `
        <figure class="u422-cd" data-idx="${idx}">
          <div class="u422-top-bar">
            <div class="u422-sr" role="img" aria-label="5 trên 5 sao">${starsHtml}</div>
            <span class="u422-badge">${escHtmlU(s.badge)}</span>
          </div>
          <blockquote class="u422-q">${escHtmlU(s.quote)}</blockquote>
          <figcaption class="u422-by">
            <div class="u422-user">
              <span class="u422-av" style="background:${s.color}">${escHtmlU(s.initial)}</span>
              <div class="u422-user-info">
                <b>${escHtmlU(s.name)}</b>
                <small>${escHtmlU(s.role)}</small>
              </div>
            </div>
            <button type="button" class="u422-btn-load" data-load-idx="${idx}">Nạp hồ sơ →</button>
          </figcaption>
        </figure>
      `).join('');

      dotsEl.innerHTML = BASE_PROFILES.map((s, idx) => `
        <button type="button" class="u422-hint-dot ${idx === 0 ? 'is-active' : ''}" role="tab" aria-selected="${idx === 0}" aria-label="Xem hồ sơ ${escHtmlU(s.name)}" data-dot-idx="${idx}"></button>
      `).join('');

      order = Array.from(stEl.querySelectorAll('.u422-cd'));
      layout();
      if (order[0]) triggerStars(order[0]);
      schedule();

      stEl.addEventListener('click', (e) => {
        const loadBtn = e.target.closest('[data-load-idx]');
        if (loadBtn) {
          e.stopPropagation();
          const idx = Number(loadBtn.getAttribute('data-load-idx'));
          if (BASE_PROFILES[idx]) applyStudentProfile(BASE_PROFILES[idx]);
          return;
        }
        const card = e.target.closest('.u422-cd.is-top');
        if (card && !drag) {
          const idx = Number(card.dataset.idx);
          if (BASE_PROFILES[idx]) applyStudentProfile(BASE_PROFILES[idx]);
        }
      });

      dotsEl.addEventListener('click', (e) => {
        const dot = e.target.closest('[data-dot-idx]');
        if (!dot || busy) return;
        const target = Number(dot.getAttribute('data-dot-idx'));
        if (target === topIndex) return;
        const pos = order.findIndex(el => Number(el.dataset.idx) === target);
        if (pos > 0) {
          order = [...order.slice(pos), ...order.slice(0, pos)];
          layout();
          triggerStars(order[0]);
          topIndex = target;
          syncDots();
          schedule();
        }
      });

      stEl.addEventListener('pointerdown', (e) => {
        const topEl = order[0];
        if (busy || !topEl || !topEl.contains(e.target) || (e.button && e.button !== 0)) return;
        if (e.target.closest('.u422-btn-load')) return;
        const rect = stEl.getBoundingClientRect();
        drag = { x: e.clientX, y: e.clientY, lx: e.clientX, lt: performance.now(), dx: 0, v: 0, k: rect ? rect.width / (stEl.offsetWidth || 1) : 1 };
        topEl.classList.add('is-drag');
        try { stEl.setPointerCapture(e.pointerId); } catch {}
        held = true;
        if (autoTimer) clearTimeout(autoTimer);
      });

      stEl.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const topEl = order[0];
        if (!topEl) return;
        drag.dx = (e.clientX - drag.x) / drag.k;
        const dy = ((e.clientY - drag.y) / drag.k) * 0.25;
        drag.v = (e.clientX - drag.lx) / Math.max(1, performance.now() - drag.lt);
        drag.lx = e.clientX;
        drag.lt = performance.now();
        topEl.style.setProperty('--x', `${drag.dx}px`);
        topEl.style.setProperty('--y', `${dy}px`);
        topEl.style.setProperty('--r', `${drag.dx / 18}deg`);
        const p = Math.min(1, Math.abs(drag.dx) / 140);
        if (order[1]) {
          order[1].style.setProperty('--dy', `${10 - 10 * p}px`);
          order[1].style.setProperty('--s', `${0.94 + 0.06 * p}`);
        }
      });

      function endDrag() {
        if (!drag) return;
        const topEl = order[0];
        const d = drag;
        drag = null;
        if (topEl) {
          topEl.classList.remove('is-drag');
          if (Math.abs(d.dx) > 60 || Math.abs(d.v || 0) > 0.45) {
            nextCard(d.dx < 0 ? -1 : 1);
          } else {
            clearPose(topEl);
            if (order[1]) place(order[1], 1);
          }
        }
        held = stEl.matches(':hover') || stEl.matches(':focus-visible');
        if (!held) schedule();
      }
      stEl.addEventListener('pointerup', endDrag);
      stEl.addEventListener('pointercancel', endDrag);
      stEl.addEventListener('pointerenter', () => { held = true; if (autoTimer) clearTimeout(autoTimer); });
      stEl.addEventListener('pointerleave', () => { if (!drag) { held = false; schedule(); } });
      stEl.addEventListener('focus', () => { held = true; if (autoTimer) clearTimeout(autoTimer); });
      stEl.addEventListener('blur', () => { held = false; schedule(); });
      stEl.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); nextCard(-1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); prevCard(); }
        else if (e.key === 'Enter') {
          const p = BASE_PROFILES[topIndex];
          if (p) applyStudentProfile(p);
        }
      });

      // Hydrate initial clean view for #recMajor / #recTargetRole / #recLevel & skills
      if (typeof onMajorChange === 'function') onMajorChange(document.getElementById('recMajor')?.value || 'IT');
      if (typeof renderSelectedTags === 'function') renderSelectedTags();
    })();
