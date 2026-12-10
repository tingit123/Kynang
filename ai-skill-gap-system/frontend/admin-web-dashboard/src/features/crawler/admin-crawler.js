    function switchAdminSubtab(tabKey) {
      currentAdminSubtab = tabKey;
      ['crawler', 'skills', 'users', 'courses'].forEach(k => {
        const btn = document.getElementById('adminTabBtn' + k.charAt(0).toUpperCase() + k.slice(1));
        const view = document.getElementById('adminSubtabView' + k.charAt(0).toUpperCase() + k.slice(1));
        if (btn) {
          if (k === tabKey) {
            btn.classList.add('active');
            btn.style.background = '#0d9488';
            btn.style.color = '#ffffff';
            btn.style.fontWeight = '800';
            btn.style.boxShadow = '0 4px 12px rgba(13,148,136,0.25)';
          } else {
            btn.classList.remove('active');
            btn.style.background = '#f1f5f9';
            btn.style.color = '#475569';
            btn.style.fontWeight = '700';
            btn.style.boxShadow = 'none';
          }
        }
        if (view) {
          view.style.display = (k === tabKey) ? 'block' : 'none';
        }
      });

      if (tabKey === 'crawler') {
        initAdminCrawlerView();
      } else if (tabKey === 'skills') {
        renderAdminIndustryPills();
        renderAdminIndustryChart(currentAdminIndustry || 'IT');
      } else if (tabKey === 'courses') {
        if (typeof loadAdminProviderCoursesFromAPI === 'function') loadAdminProviderCoursesFromAPI();
        if (typeof renderAdminCourseStudio === 'function') renderAdminCourseStudio();
      }
    }

    function openAdminCourseStudioPage(navEl) {
      const targetNav = navEl || document.getElementById('nav-admin-courses');
      if (typeof switchPage === 'function') {
        try {
          switchPage('admin', targetNav, true);
        } catch (err) {
          console.warn('switchPage(admin) warning:', err);
          document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
          document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
          const pg = document.getElementById('page-admin');
          if (pg) pg.classList.add('active');
          if (targetNav) targetNav.classList.add('active');
        }
      }
      switchAdminSubtab('courses');
      const bc = document.getElementById('breadcrumbText');
      if (bc) bc.textContent = 'Quản Trị Khóa Học';
    }
    window.openAdminCourseStudioPage = openAdminCourseStudioPage;
    window.switchAdminSubtab = switchAdminSubtab;

    async function initAdminCrawlerView() {
      await refreshCrawlerStatus();
      await refreshCrawlerLogs();
      connectLiveSyncSSE();
    }

    function selectCrawlerDataType(type) {
      selectedCrawlerDataType = type;
      const cardJP = document.getElementById('crawlerTypeCardJP');
      const cardCV = document.getElementById('crawlerTypeCardCV');
      const titleEl = document.getElementById('crawlerProgressTitle');
      const warningNotice = document.getElementById('crawlerCvWarningNotice');

      if (type === 'JP') {
        if (cardJP) {
          cardJP.style.background = '#ecfdf5';
          cardJP.style.border = '2px solid #10b981';
          const t = cardJP.querySelector('div:nth-child(2)');
          if (t) t.style.color = '#059669';
          const sub = cardJP.querySelector('div:nth-child(3)');
          if (sub) sub.style.color = '#047857';
        }
        if (cardCV) {
          cardCV.style.background = '#f8fafc';
          cardCV.style.border = '1.5px solid #e2e8f0';
          const t = cardCV.querySelector('div:nth-child(2)');
          if (t) t.style.color = '#64748b';
          const sub = cardCV.querySelector('div:nth-child(3)');
          if (sub) sub.style.color = '#94a3b8';
        }
        if (titleEl) titleEl.textContent = 'Đang cào dữ liệu: JP (Tin tuyển dụng)';
        if (warningNotice) warningNotice.style.display = 'none';
      } else {
        if (cardCV) {
          cardCV.style.background = '#eff6ff';
          cardCV.style.border = '2px solid #3b82f6';
          const t = cardCV.querySelector('div:nth-child(2)');
          if (t) t.style.color = '#2563eb';
          const sub = cardCV.querySelector('div:nth-child(3)');
          if (sub) sub.style.color = '#1d4ed8';
        }
        if (cardJP) {
          cardJP.style.background = '#f8fafc';
          cardJP.style.border = '1.5px solid #e2e8f0';
          const t = cardJP.querySelector('div:nth-child(2)');
          if (t) t.style.color = '#64748b';
          const sub = cardJP.querySelector('div:nth-child(3)');
          if (sub) sub.style.color = '#94a3b8';
        }
        if (titleEl) titleEl.textContent = 'Thu thập dữ liệu: CV (Hồ sơ ứng viên)';
        if (warningNotice) warningNotice.style.display = 'block';
      }
      updateCrawlerNoticeText();
    }

    function onCrawlerDurationChange(val) {
      const customWrap = document.getElementById('crawlerCustomDurationWrap');
      if (val === 'custom') {
        if (customWrap) customWrap.style.display = 'block';
        const customInput = document.getElementById('crawlerCustomDurationInput');
        crawlerDurationMinutes = parseInt(customInput?.value || '45', 10);
      } else {
        if (customWrap) customWrap.style.display = 'none';
        crawlerDurationMinutes = parseInt(val, 10);
      }
      updateCrawlerNoticeText();
      if (!activeCrawlerJobId) {
        const elElapsed = document.getElementById('crawlerMetaElapsed');
        const elRemaining = document.getElementById('crawlerMetaRemaining');
        const durStr = formatMinutesSeconds(crawlerDurationMinutes * 60);
        if (elElapsed) elElapsed.textContent = 'Đã chạy: 00:00 / ' + durStr;
        if (elRemaining) elRemaining.textContent = 'Còn lại: ' + durStr;
      }
    }

    function onCustomDurationInput(val) {
      crawlerDurationMinutes = Math.max(1, Math.min(720, parseInt(val, 10) || 30));
      updateCrawlerNoticeText();
      if (!activeCrawlerJobId) {
        const elElapsed = document.getElementById('crawlerMetaElapsed');
        const elRemaining = document.getElementById('crawlerMetaRemaining');
        const durStr = formatMinutesSeconds(crawlerDurationMinutes * 60);
        if (elElapsed) elElapsed.textContent = 'Đã chạy: 00:00 / ' + durStr;
        if (elRemaining) elRemaining.textContent = 'Còn lại: ' + durStr;
      }
    }

    function updateCrawlerNoticeText() {
      const notice = document.getElementById('crawlerInfoNoticeText');
      if (!notice) return;
      const targetTable = (selectedCrawlerDataType === 'JP') ? 'jobs_raw' : 'cvs_raw';
      notice.textContent = `Hệ thống tự động cào trong ${crawlerDurationMinutes} phút, phân tích trùng lặp và lưu dữ liệu thô vào ${targetTable}.`;
    }

    function formatMinutesSeconds(totalSec) {
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function startCrawlerTimer(durationMinutes, elapsedSec = 0) {
      if (crawlerTimerInterval) clearInterval(crawlerTimerInterval);
      crawlerJobDurationSeconds = durationMinutes * 60;
      crawlerJobStartTime = Date.now() - (elapsedSec * 1000);
      updateCrawlerTimerUI();
      crawlerTimerInterval = setInterval(updateCrawlerTimerUI, 1000);
    }

    function updateCrawlerTimerUI() {
      if (!crawlerJobStartTime) return;
      const elapsed = Math.floor((Date.now() - crawlerJobStartTime) / 1000);
      const remaining = Math.max(0, crawlerJobDurationSeconds - elapsed);

      const elElapsed = document.getElementById('crawlerMetaElapsed');
      const elRemaining = document.getElementById('crawlerMetaRemaining');
      const durStr = formatMinutesSeconds(crawlerJobDurationSeconds);

      if (elElapsed) elElapsed.textContent = 'Đã chạy: ' + formatMinutesSeconds(elapsed) + ' / ' + durStr;
      if (elRemaining) elRemaining.textContent = 'Còn lại: ' + formatMinutesSeconds(remaining);

      const pct = Math.min(100, Math.round((elapsed / Math.max(1, crawlerJobDurationSeconds)) * 100));
      const bar = document.getElementById('crawlerProgressBarInner');
      const pctText = document.getElementById('crawlerProgressPercentText');
      if (bar && pct < 100) bar.style.width = pct + '%';
      if (pctText && pct < 100) pctText.textContent = pct + '%';

      if (remaining <= 0) {
        if (crawlerTimerInterval) {
          clearInterval(crawlerTimerInterval);
          crawlerTimerInterval = null;
        }
      }
    }

    function connectLiveSyncSSE() {
      if (crawlerEventSource && crawlerEventSource.readyState === EventSource.OPEN) return;
      if (crawlerEventSource) {
        try { crawlerEventSource.close(); } catch (e) {}
      }

      const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
      try {
        crawlerEventSource = new EventSource(`${apiBase}/api/crawler/stream`);

        crawlerEventSource.onopen = function() {
          console.log('[SSE] Live Sync Log stream opened.');
        };

        crawlerEventSource.addEventListener('log', function(e) {
          try {
            const l = JSON.parse(e.data);
            appendLiveSyncLog(l);
            if (l.counter_snapshot && l.counter_snapshot.scanned !== undefined) {
              updateCrawlerCounters(
                l.counter_snapshot.scanned,
                l.counter_snapshot.new,
                l.counter_snapshot.duplicate !== undefined ? l.counter_snapshot.duplicate : l.counter_snapshot.duplicates,
                l.counter_snapshot.updated,
                l.counter_snapshot.error !== undefined ? l.counter_snapshot.error : l.counter_snapshot.errors
              );
            }
            if (l.job_id && activeCrawlerJobId && l.job_id == activeCrawlerJobId && (l.stage === 'STOPPED' || l.stage === 'SUCCESS' || l.log_level === 'STOPPED')) {
              setCrawlerJobFinished(l.stage);
            }
          } catch (err) {
            console.warn('[SSE] Parse log error:', err);
          }
        });

        crawlerEventSource.onerror = function() {
          // EventSource automatically retries
        };
      } catch (err) {
        console.warn('[SSE] EventSource init error:', err);
      }
    }

    function appendLiveSyncLog(l) {
      const consoleEl = document.getElementById('crawlerLogsConsole');
      if (!consoleEl) return;

      if (consoleEl.children.length === 1 && consoleEl.innerText.includes('Đang chờ')) {
        consoleEl.innerHTML = '';
      }

      const t = l.time_str || (l.created_at ? l.created_at.slice(11, 19) : new Date().toLocaleTimeString('vi-VN'));
      const stage = (l.stage || l.log_level || 'INFO').toUpperCase();

      let badgeBg = '#f0f9ff';
      let badgeColor = '#0284c7';

      if (stage === 'START') { badgeBg = '#ecfdf5'; badgeColor = '#059669'; }
      else if (stage === 'SCAN') { badgeBg = '#eff6ff'; badgeColor = '#2563eb'; }
      else if (stage === 'NEW') { badgeBg = '#f0fdf4'; badgeColor = '#16a34a'; }
      else if (stage === 'SAVE') { badgeBg = '#f0fdfa'; badgeColor = '#0d9488'; }
      else if (stage === 'DUP') { badgeBg = '#fffbeb'; badgeColor = '#d97706'; }
      else if (stage === 'UPDATE') { badgeBg = '#faf5ff'; badgeColor = '#9333ea'; }
      else if (stage === 'WARNING') { badgeBg = '#fff7ed'; badgeColor = '#ea580c'; }
      else if (stage === 'ERROR') { badgeBg = '#fef2f2'; badgeColor = '#dc2626'; }
      else if (stage === 'STOP' || stage === 'STOPPED') { badgeBg = '#fff1f2'; badgeColor = '#e11d48'; }
      else if (stage === 'SUCCESS') { badgeBg = '#ecfdf5'; badgeColor = '#059669'; }
      else if (stage === 'SUMMARY') { badgeBg = '#f0f9ff'; badgeColor = '#0284c7'; }
      else if (stage === 'CLEAN' || stage === 'ESCO' || stage === 'SKILL') { badgeBg = '#f0fdfa'; badgeColor = '#0d9488'; }
      else if (stage === 'VALIDATE') { badgeBg = '#faf5ff'; badgeColor = '#7c3aed'; }
      else if (stage === 'CLOUD' || stage === 'UPLOAD') { badgeBg = '#f1f5f9'; badgeColor = '#475569'; }
      else if (stage === 'PUBLISH' || stage === 'VERIFY') { badgeBg = '#ecfdf5'; badgeColor = '#059669'; }

      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:flex-start;gap:6px;margin-bottom:3px;font-family:monospace;word-break:break-word;font-size:11.5px';
      row.innerHTML = `<span style="color:#64748b;flex-shrink:0">[${t}]</span> <span style="background:${badgeBg};color:${badgeColor};border:1px solid ${badgeColor}40;padding:1px 6px;border-radius:4px;font-weight:800;font-size:10px;flex-shrink:0">[${stage}]</span> <span style="color:#1e293b;font-weight:600">${escapeHtml(l.message)}</span>`;

      consoleEl.appendChild(row);

      const cb = document.getElementById('autoScrollLogsCheckbox');
      if (cb && cb.checked) {
        consoleEl.scrollTop = consoleEl.scrollHeight;
      }
    }

    function clearLiveSyncLogs() {
      const consoleEl = document.getElementById('crawlerLogsConsole');
      if (consoleEl) {
        consoleEl.innerHTML = '<div style="color:#64748b;font-style:italic">Nhật ký đã được xóa. Sẵn sàng nhận sự kiện mới...</div>';
      }
    }

    async function refreshCrawlerStatus() {
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/status`);
        if (!resp.ok) return;
        const data = await resp.json();

        // Active Job Status
        const active = data.active_job;
        const startBtn = document.getElementById('btnStartCrawler');
        const stopBtn = document.getElementById('btnStopCrawler');
        const badge = document.getElementById('crawlerStatusBadge');
        const dot = document.getElementById('crawlerProgressDot');
        const pctEl = document.getElementById('crawlerProgressPercentText');
        const barInner = document.getElementById('crawlerProgressBarInner');
        const jobIdEl = document.getElementById('crawlerMetaJobId');

        if (active && (active.status === 'running' || active.status === 'stopping')) {
          activeCrawlerJobId = active.id;
          crawlerCurrentJobCode = active.job_code || `CRAWL_2026_Q4_${String(active.id).padStart(4, '0')}`;

          if (startBtn) {
            startBtn.disabled = true;
            startBtn.style.cursor = 'not-allowed';
            startBtn.style.opacity = '0.6';
          }
          if (stopBtn) {
            stopBtn.disabled = false;
            stopBtn.style.cursor = 'pointer';
            stopBtn.style.background = 'linear-gradient(135deg, #dc2626 0%, #ef4444 100%)';
            stopBtn.style.color = '#ffffff';
            stopBtn.style.border = 'none';
          }
          if (badge) {
            badge.textContent = active.status.toUpperCase();
            badge.style.background = '#ecfdf5';
            badge.style.color = '#059669';
            badge.style.borderColor = '#a7f3d0';
          }
          if (dot) dot.style.background = '#10b981';
          if (jobIdEl) jobIdEl.textContent = 'Job ID: ' + crawlerCurrentJobCode;

          const pct = Math.round(active.progress_pct || 0);
          if (pctEl) pctEl.textContent = `${pct}%`;
          if (barInner) barInner.style.width = `${pct}%`;

          updateCrawlerCounters(active.scanned_count, active.new_count, active.duplicate_count, active.updated_count, active.error_count);

          if (!crawlerTimerInterval && active.duration_minutes) {
            const started = active.started_at ? new Date(active.started_at).getTime() : Date.now();
            const elapsed = Math.floor((Date.now() - started) / 1000);
            startCrawlerTimer(active.duration_minutes, Math.max(0, elapsed));
          }

          if (!crawlerPollingTimer) {
            crawlerPollingTimer = setInterval(() => pollCrawlerProgress(activeCrawlerJobId), 2000);
          }
        } else {
          setCrawlerJobFinished(active ? active.status : 'IDLE');
        }

        // Render Batches Table
        renderCrawlerBatchesTable(data.batches || []);

      } catch (e) {
        console.warn('Lỗi tải trạng thái crawler:', e);
      }
    }

    function setCrawlerJobFinished(status) {
      if (crawlerTimerInterval) {
        clearInterval(crawlerTimerInterval);
        crawlerTimerInterval = null;
      }
      if (crawlerPollingTimer) {
        clearInterval(crawlerPollingTimer);
        crawlerPollingTimer = null;
      }
      activeCrawlerJobId = null;

      const startBtn = document.getElementById('btnStartCrawler');
      const stopBtn = document.getElementById('btnStopCrawler');
      const badge = document.getElementById('crawlerStatusBadge');
      const dot = document.getElementById('crawlerProgressDot');
      const barInner = document.getElementById('crawlerProgressBarInner');
      const pctEl = document.getElementById('crawlerProgressPercentText');
      const elElapsed = document.getElementById('crawlerMetaElapsed');
      const elRemaining = document.getElementById('crawlerMetaRemaining');
      const jobIdEl = document.getElementById('crawlerMetaJobId');

      if (startBtn) {
        startBtn.disabled = false;
        startBtn.style.cursor = 'pointer';
        startBtn.style.opacity = '1';
      }
      if (stopBtn) {
        stopBtn.disabled = true;
        stopBtn.style.cursor = 'not-allowed';
        stopBtn.style.background = '#f1f5f9';
        stopBtn.style.color = '#94a3b8';
        stopBtn.style.border = '1px solid #e2e8f0';
        stopBtn.textContent = '⏹ Dừng Cào';
      }
      if (badge) {
        const isFinished = status === 'completed' || status === 'COMPLETED' || status === 'SUCCESS';
        badge.textContent = (status && status !== 'IDLE') ? status.toUpperCase() : 'IDLE';
        badge.style.background = isFinished ? '#ecfdf5' : '#f1f5f9';
        badge.style.color = isFinished ? '#059669' : '#64748b';
        badge.style.borderColor = isFinished ? '#a7f3d0' : '#e2e8f0';
      }
      if (dot) dot.style.background = '#94a3b8';

      // Reset progress bar & timer if IDLE
      const durMinutes = crawlerDurationMinutes || 30;
      const durStr = formatMinutesSeconds(durMinutes * 60);
      if (!status || status === 'IDLE') {
        if (barInner) barInner.style.width = '0%';
        if (pctEl) pctEl.textContent = '0%';
        if (elElapsed) elElapsed.textContent = 'Đã chạy: 00:00 / ' + durStr;
        if (elRemaining) elRemaining.textContent = 'Còn lại: ' + durStr;
        if (jobIdEl) jobIdEl.textContent = 'Job ID: CHƯA CHẠY';
      }
    }

    function updateCrawlerCounters(scanned, newCount, dupCount, updatedCount, errCount) {
      const s = document.getElementById('counterScanned');
      if (s) s.textContent = Number(scanned || 0).toLocaleString('vi-VN');
      const n = document.getElementById('counterNew');
      if (n) n.textContent = Number(newCount || 0).toLocaleString('vi-VN');
      const d = document.getElementById('counterDuplicates');
      if (d) d.textContent = Number(dupCount || 0).toLocaleString('vi-VN');
      const u = document.getElementById('counterUpdated');
      if (u) u.textContent = Number(updatedCount || 0).toLocaleString('vi-VN');
      const er = document.getElementById('counterErrors');
      if (er) er.textContent = Number(errCount || 0).toLocaleString('vi-VN');
    }

    function renderCrawlerBatchesTable(batches) {
      const tbody = document.getElementById('crawlerBatchesTableBody');
      if (!tbody) return;
      tbody.innerHTML = batches.map(b => {
        let badgeColor = '#64748b';
        let badgeBg = '#f1f5f9';
        if (b.status === 'PUBLISHED') { badgeColor = '#15803d'; badgeBg = '#dcfce7'; }
        else if (b.status === 'VALIDATED') { badgeColor = '#7c3aed'; badgeBg = '#f3e8ff'; }
        else if (b.status === 'CLEANING') { badgeColor = '#0284c7'; badgeBg = '#e0f2fe'; }
        else if (b.status === 'RAW') { badgeColor = '#d97706'; badgeBg = '#fef3c7'; }

        const qgBadge = b.quality_gate_passed ? '<span style="color:#16a34a;font-weight:700">✅ ĐẠT</span>' : '<span style="color:#94a3b8">Chưa duyệt</span>';

        return `<tr>
          <td><code style="font-weight:800;color:var(--text, #0f172a)">${b.batch_code}</code></td>
          <td><span style="font-weight:700;color:var(--primary)">${b.period_code}</span></td>
          <td style="font-weight:600">${b.batch_name}</td>
          <td style="text-align:right">${Number(b.raw_jobs_count || 0).toLocaleString('vi-VN')}</td>
          <td style="text-align:right;font-weight:700;color:#059669">${Number(b.cleaned_jobs_count || 0).toLocaleString('vi-VN')}</td>
          <td style="text-align:right;font-weight:700;color:#7c3aed">${Number(b.raw_cvs_count || b.cleaned_workers_count || 0).toLocaleString('vi-VN')}</td>
          <td><span style="background:${badgeBg};color:${badgeColor};font-weight:800;padding:3px 8px;border-radius:6px;font-size:11px">${b.status}</span></td>
          <td>${qgBadge}</td>
          <td>
            <button class="action-btn" onclick="triggerCleaningPipeline('${b.batch_code}')" style="font-size:11px;padding:3px 8px">Làm sạch</button>
            <button class="action-btn" onclick="triggerQualityGate('${b.batch_code}')" style="font-size:11px;padding:3px 8px">Kiểm thử</button>
          </td>
        </tr>`;
      }).join('');
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    async function refreshCrawlerLogs() {
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/logs?limit=50`);
        if (!resp.ok) return;
        const logs = await resp.json();
        const consoleEl = document.getElementById('crawlerLogsConsole');
        if (!consoleEl) return;
        
        consoleEl.innerHTML = '';
        if (logs.length === 0) {
          consoleEl.innerHTML = '<div style="color:#64748b;font-style:italic">Đang chờ khởi chạy tác vụ thu thập dữ liệu...</div>';
          return;
        }

        logs.forEach(l => appendLiveSyncLog(l));
      } catch (e) {
        console.warn('Lỗi tải nhật ký crawler:', e);
      }
    }

    async function startCrawlerJob() {
      const startBtn = document.getElementById('btnStartCrawler');
      const stopBtn = document.getElementById('btnStopCrawler');
      if (startBtn) {
        startBtn.disabled = true;
        startBtn.style.cursor = 'not-allowed';
        startBtn.style.opacity = '0.6';
      }

      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/jobs/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            data_type: selectedCrawlerDataType,
            duration_minutes: crawlerDurationMinutes,
            period_code: '2026_Q4'
          })
        });

        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const res = await resp.json();
        activeCrawlerJobId = res.job_id;
        crawlerCurrentJobCode = res.job_code;

        if (stopBtn) {
          stopBtn.disabled = false;
          stopBtn.style.cursor = 'pointer';
          stopBtn.style.background = 'linear-gradient(135deg, #7f1d1d 0%, #dc2626 100%)';
          stopBtn.style.color = '#ffffff';
          stopBtn.textContent = '⏹ Dừng Cào';
        }

        const badge = document.getElementById('crawlerStatusBadge');
        if (badge) {
          badge.textContent = 'RUNNING';
          badge.style.background = 'rgba(16,185,129,0.2)';
          badge.style.color = '#34d399';
          badge.style.borderColor = 'rgba(16,185,129,0.4)';
        }

        const dot = document.getElementById('crawlerProgressDot');
        if (dot) dot.style.background = '#10b981';

        const jobIdEl = document.getElementById('crawlerMetaJobId');
        if (jobIdEl) jobIdEl.textContent = 'Job ID: ' + res.job_code;

        // Start live timer
        startCrawlerTimer(crawlerDurationMinutes);

        // Ensure SSE is connected
        connectLiveSyncSSE();

        // Fallback polling
        if (crawlerPollingTimer) clearInterval(crawlerPollingTimer);
        crawlerPollingTimer = setInterval(() => pollCrawlerProgress(activeCrawlerJobId), 2000);

      } catch (err) {
        alert('Lỗi khởi chạy tác vụ cào: ' + (err.message || err));
        if (startBtn) {
          startBtn.disabled = false;
          startBtn.style.cursor = 'pointer';
          startBtn.style.opacity = '1';
        }
      }
    }

    async function stopCrawlerJob() {
      if (!activeCrawlerJobId) return;
      const stopBtn = document.getElementById('btnStopCrawler');
      if (stopBtn) {
        stopBtn.disabled = true;
        stopBtn.textContent = '⏹ Đang dừng...';
      }

      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/jobs/${activeCrawlerJobId}/stop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        });
        if (resp.ok) {
          console.log('[Crawler] Stop requested.');
        }
      } catch (err) {
        console.warn('Lỗi khi gửi lệnh dừng:', err);
      }
    }

    async function pollCrawlerProgress(jobId) {
      if (!jobId) return;
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/jobs/${jobId}/status`);
        if (!resp.ok) return;
        const job = await resp.json();

        updateCrawlerCounters(job.scanned_count, job.new_count, job.duplicate_count, job.updated_count, job.error_count);

        if (job.status === 'completed' || job.status === 'stopped' || job.status === 'failed') {
          setCrawlerJobFinished(job.status);
          refreshCrawlerStatus();
        }
      } catch (e) {
        console.warn('Lỗi poll tiến trình crawler:', e);
      }
    }

    // ══ ACTION BUTTONS HANDLERS (3-STEP POST-CRAWL LAKEHOUSE PIPELINE) ══
    let cleaningPollTimer = null;

    function showLakehouseStatus(title, htmlBody, variant = 'info') {
      const panel = document.getElementById('lakehouseStatusPanel');
      const titleEl = document.getElementById('lakehouseStatusTitle');
      const bodyEl = document.getElementById('lakehouseStatusBody');
      const timeEl = document.getElementById('lakehouseStatusTime');
      if (!panel || !titleEl || !bodyEl) return;

      const styles = {
        success: { bg: '#ecfdf5', border: '#10b981', color: '#065f46' },
        warning: { bg: '#fffbeb', border: '#f59e0b', color: '#92400e' },
        error: { bg: '#fef2f2', border: '#ef4444', color: '#991b1b' },
        info: { bg: '#f8fafc', border: '#cbd5e1', color: '#0f172a' }
      }[variant] || { bg: '#f8fafc', border: '#cbd5e1', color: '#0f172a' };

      panel.style.display = 'block';
      panel.style.background = styles.bg;
      panel.style.borderColor = styles.border;
      titleEl.style.color = styles.color;
      titleEl.textContent = title;
      if (timeEl) timeEl.textContent = 'Cập nhật: ' + new Date().toLocaleTimeString('vi-VN');
      bodyEl.innerHTML = htmlBody;
    }

    function updateCleaningUI(job) {
      const cTotal = document.getElementById('cleanMetricTotal');
      const cProc = document.getElementById('cleanMetricProcessed');
      const cSucc = document.getElementById('cleanMetricSuccess');
      const cRej = document.getElementById('cleanMetricRejected');
      const cErr = document.getElementById('cleanMetricErrors');
      const cPct = document.getElementById('cleanProgressPctText');
      const cBar = document.getElementById('cleanProgressBarInner');
      const cSub = document.getElementById('cleanProgressSubtext');

      const total = Number(job.total_raw || 0);
      const proc = Number(job.processed || 0);
      const succ = Number(job.success || 0);
      const rej = Number(job.rejected || 0);
      const err = Number(job.error || 0);
      const pct = Number(job.progress_pct || 0);

      if (cTotal) cTotal.textContent = total.toLocaleString('vi-VN');
      if (cProc) cProc.textContent = proc.toLocaleString('vi-VN');
      if (cSucc) cSucc.textContent = succ.toLocaleString('vi-VN');
      if (cRej) cRej.textContent = rej.toLocaleString('vi-VN');
      if (cErr) cErr.textContent = err.toLocaleString('vi-VN');
      if (cPct) cPct.textContent = pct.toFixed(1).replace(/\.0$/, '') + '%';
      if (cBar) cBar.style.width = Math.min(100, pct) + '%';
      if (cSub) cSub.textContent = job.message || `Đang xử lý ${proc} / ${total} bản ghi...`;
    }

    async function triggerCleaningPipeline(batchCode) {
      const bCode = batchCode || 'BATCH_2026_Q4_INGEST';
      const btn = document.getElementById('btnCleaningPipeline');
      if (btn) { btn.disabled = true; btn.style.opacity = '0.7'; }

      const s1 = document.getElementById('procStepBadge1');
      if (s1) { s1.style.background = '#ecfdf5'; s1.style.borderColor = '#10b981'; }

      showLakehouseStatus(`🧹 Đang khởi tạo Pipeline làm sạch 3NF (${bCode})`, 'Đang gửi yêu cầu tới Backend API...', 'info');

      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/cleaning/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch_code: bCode, limit: 500 })
        });
        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          throw new Error(`HTTP ${resp.status} ${errText ? '- ' + errText.slice(0, 120) : ''}`);
        }
        const job = await resp.json();
        updateCleaningUI(job);

        if (job.status === 'completed') {
          if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
          showLakehouseStatus(
            `🧹 Hoàn tất kiểm tra làm sạch (${bCode})`,
            `<div><strong>Job ID:</strong> ${job.cleaning_job_id}</div><div>${job.message}</div><div><strong>Hành động tiếp theo:</strong> Nhấn <em>Kiểm Tra Dữ Liệu</em>.</div>`,
            'success'
          );
          refreshCrawlerStatus();
          return;
        }

        if (cleaningPollTimer) clearInterval(cleaningPollTimer);
        cleaningPollTimer = setInterval(async () => {
          try {
            const pResp = await fetch(`${apiBase}/api/crawler/cleaning/${job.cleaning_job_id}/status`);
            if (!pResp.ok) return;
            const pJob = await pResp.json();
            updateCleaningUI(pJob);

            if (pJob.status === 'completed' || pJob.status === 'failed') {
              clearInterval(cleaningPollTimer);
              cleaningPollTimer = null;
              if (btn) { btn.disabled = false; btn.style.opacity = '1'; }

              if (pJob.status === 'completed') {
                const s2 = document.getElementById('procStepBadge2');
                if (s2) { s2.style.background = '#eff6ff'; s2.style.borderColor = '#3b82f6'; }
                showLakehouseStatus(
                  `✅ Hoàn tất Pipeline làm sạch 3NF (${bCode})`,
                  `<div><strong>Job ID:</strong> ${pJob.cleaning_job_id}</div>
                   <div><strong>Thành công:</strong> ${pJob.success} tin | <strong>Bị loại:</strong> ${pJob.rejected} | <strong>Lỗi:</strong> ${pJob.error} | <strong>Kỹ năng liên kết:</strong> ${pJob.skills_linked_count}</div>
                   <div><strong>Hành động tiếp theo:</strong> Nhấn <em>Kiểm Tra Dữ Liệu</em> để thẩm định Quality Gate.</div>`,
                  'success'
                );
              } else {
                showLakehouseStatus(`❌ Pipeline làm sạch thất bại (${bCode})`, `<div>${pJob.message}</div>`, 'error');
              }
              refreshCrawlerStatus();
            }
          } catch (pollErr) {
            console.warn('Poll cleaning error:', pollErr);
          }
        }, 1000);
      } catch (err) {
        if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
        const msg = (err && err.message === 'Failed to fetch')
          ? 'Không thể kết nối tới Backend API (Failed to fetch). Vui lòng kiểm tra container skillgap_api trên cổng 8000.'
          : err.message;
        showLakehouseStatus(`❌ Lỗi Pipeline làm sạch (${bCode})`, `<div>${msg}</div>`, 'error');
      }
    }

    async function triggerQualityGate(batchCode) {
      const bCode = batchCode || 'BATCH_2026_Q4_INGEST';
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/quality-gate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch_code: bCode })
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const res = await resp.json();

        const s2 = document.getElementById('procStepBadge2');
        const s3 = document.getElementById('procStepBadge3');
        const btnCloud = document.getElementById('btnCloudSync');

        if (res.overall_passed) {
          if (s2) { s2.style.background = '#ecfdf5'; s2.style.borderColor = '#10b981'; }
          if (s3) { s3.style.background = '#eff6ff'; s3.style.borderColor = '#3b82f6'; }
          if (btnCloud) { btnCloud.disabled = false; btnCloud.style.opacity = '1'; btnCloud.style.cursor = 'pointer'; }
        } else {
          if (s2) { s2.style.background = '#fef2f2'; s2.style.borderColor = '#ef4444'; }
          if (btnCloud) { btnCloud.disabled = true; btnCloud.style.opacity = '0.5'; btnCloud.style.cursor = 'not-allowed'; }
        }

        const checksHtml = (res.checks || []).map(c =>
          `<div style="margin-bottom:4px"><strong>${c.passed ? '✅ PASS' : '❌ FAIL'}</strong>: ${c.name} <span style="color:#64748b">(${c.details})</span></div>`
        ).join('');

        const nextStepHtml = res.overall_passed
          ? '<div style="margin-top:8px"><strong>Hành động tiếp theo:</strong> Nhấn <em>Đưa lên Dashboard</em> để công bố dữ liệu.</div>'
          : '<div style="margin-top:8px;color:#b91c1c"><strong>Bị chặn:</strong> Quality Gate ở trạng thái <strong>REJECTED</strong>. Không cho phép đưa lên Dashboard. Hãy xử lý các tiêu chí FAIL ở trên rồi kiểm tra lại.</div>';

        showLakehouseStatus(
          `🛡️ Kết quả Quality Gate (${bCode}): ${res.overall_passed ? 'PASS (APPROVED)' : 'REJECTED'}`,
          `${checksHtml}${nextStepHtml}`,
          res.overall_passed ? 'success' : 'error'
        );
        refreshCrawlerStatus();
      } catch (err) {
        showLakehouseStatus(`❌ Lỗi kiểm tra Quality Gate (${bCode})`, `<div>${err.message}</div>`, 'error');
      }
    }

    async function triggerCloudSync(batchCode) {
      const bCode = batchCode || 'BATCH_2026_Q4_INGEST';
      const targetPeriod = '2026_Q4';
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : '';
        const resp = await fetch(`${apiBase}/api/crawler/publish-dashboard`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch_code: bCode, target_period: targetPeriod })
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const res = await resp.json();

        const s3 = document.getElementById('procStepBadge3');
        if (res.success) {
          // Xác minh lại trực tiếp API Dashboard đã nhận dữ liệu trước khi thông báo thành công
          const verifyResp = await fetch(`${apiBase}/api/dashboard/analytics?period=${encodeURIComponent(targetPeriod)}&location_id=all`);
          const verifyData = verifyResp.ok ? await verifyResp.json() : null;
          const verifiedJobs = verifyData && verifyData.kpi ? Number(verifyData.kpi.total_jobs || 0) : 0;
          if (!verifyResp.ok || !verifyData || verifyData.is_published === false || verifiedJobs <= 0) {
            if (s3) { s3.style.background = '#fef2f2'; s3.style.borderColor = '#ef4444'; }
            showLakehouseStatus(
              `❌ Dashboard chưa xác nhận dữ liệu (${targetPeriod})`,
              `<div>API Dashboard chưa phản hồi dữ liệu đã công bố cho kỳ ${targetPeriod}. Không hiển thị thành công giả.</div>`,
              'error'
            );
            refreshCrawlerStatus();
            return;
          }

          if (s3) { s3.style.background = '#ecfdf5'; s3.style.borderColor = '#10b981'; }
          const cvNote = res.validated_cvs_count > 0
            ? `CV xác thực: <strong>${res.validated_cvs_count}</strong> (Đủ dữ liệu Supply/Gap)`
            : `CV xác thực: <strong>0</strong> (Chưa đủ dữ liệu Supply/Gap)`;
          showLakehouseStatus(
            `🚀 ${res.message}`,
            `<div><strong>Batch:</strong> ${bCode} | <strong>Kỳ báo cáo:</strong> ${res.target_period}</div>
             <div><strong>JP sạch trên Dashboard:</strong> ${verifiedJobs} | ${cvNote}</div>`,
            'success'
          );
          if (typeof loadReportingPeriodsFromAPI === 'function') loadReportingPeriodsFromAPI();
        } else {
          if (s3) { s3.style.background = '#fef2f2'; s3.style.borderColor = '#ef4444'; }
          showLakehouseStatus(
            `❌ Không thể đưa lên Dashboard (${bCode})`,
            `<div><strong>Lý do:</strong> ${res.message}</div>`,
            'error'
          );
        }
        refreshCrawlerStatus();
      } catch (err) {
        showLakehouseStatus(`❌ Lỗi khi đưa lên Dashboard (${bCode})`, `<div>${err.message}</div>`, 'error');
      }
    }

    function renderAdmin() {
      if (typeof initAdminCrawlerView === 'function') {
        initAdminCrawlerView();
      }
      renderAdminIndustryPills();
      renderAdminIndustryChart(currentAdminIndustry || 'IT');
      if (typeof updateAdminStatCards === 'function') {
        updateAdminStatCards(currentGlobalLocation);
      }

      const tbody = document.getElementById('adminUsersBody');
      if (!tbody) return;
      const roleMap = { admin: 'Admin', employer: 'Nhà Tuyển Dụng', course_provider: 'Nhà Cung Cấp KH', worker: 'Người Lao Động' };
      const roleColor = { admin: 'purple', employer: 'blue', course_provider: 'cyan', worker: 'green' };
      tbody.innerHTML = ADMIN_USERS.map(u => `<tr>
    <td>${u.id}</td>
    <td class="skill-name-cell">${u.name}</td>
    <td><span class="chip ${roleColor[u.role]}">${roleMap[u.role]}</span></td>
    <td style="color:var(--text2)">${u.joined}</td>
    <td><span class="status-dot ${u.status}"></span>${u.status === 'active' ? 'Hoạt động' : u.status === 'pending' ? 'Chờ duyệt' : 'Không hoạt động'}</td>
    <td style="display:flex;gap:4px">
      <button class="action-btn">Sửa</button>
      <button class="action-btn danger">Xóa</button>
    </td>
  </tr>`).join('');
    }

    // ══════════════════════════════════════════════════════
    //  MODALS
    // ══════════════════════════════════════════════════════
