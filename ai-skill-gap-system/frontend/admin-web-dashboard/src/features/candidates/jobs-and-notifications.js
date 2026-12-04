    function initCandidateJobs() {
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

    function selectCandidateCategoryPill(cat) {
      currentCandidateCategory = cat;
      document.querySelectorAll('#candCategoryPillsContainer .cand-cat-pill').forEach(btn => {
        if (btn.getAttribute('data-cat') === cat) {
          btn.style.background = '#042f2e';
          btn.style.color = '#ffffff';
          btn.style.border = '1px solid rgba(255,255,255,0.3)';
          btn.style.fontWeight = '700';
        } else {
          btn.style.background = 'rgba(255,255,255,0.08)';
          btn.style.color = '#d1fae5';
          btn.style.border = '1px solid rgba(255,255,255,0.15)';
          btn.style.fontWeight = '500';
        }
      });
      renderCandidateJobs();
    }

    function renderCandidateJobs() {
      const listEl = document.getElementById('candJobsList');
      const detailEl = document.getElementById('candJobDetailPanel');
      if (!listEl) return;

      const keyword = (document.getElementById('candSearchKeyword')?.value || '').toLowerCase().trim();
      const industry = document.getElementById('candSearchIndustry')?.value || 'all';
      const location = document.getElementById('candSearchLocation')?.value || 'all';

      let allJobs = getAllCandidateJobs();
      const appliedIds = getCandidateAppliedJobIds();

      // Filter
      let filtered = allJobs.filter(j => {
        const jobInd = normalizeIndustryKey(j.industry);
        if (currentCandidateCategory !== 'all' && jobInd !== normalizeIndustryKey(currentCandidateCategory)) return false;
        if (industry !== 'all' && jobInd !== normalizeIndustryKey(industry)) return false;
        if (location !== 'all' && !j.location.toLowerCase().includes(location.toLowerCase())) return false;
        if (keyword) {
          const matchTitle = j.title.toLowerCase().includes(keyword);
          const matchComp = j.company.toLowerCase().includes(keyword);
          const matchSkills = (j.skills || []).some(s => s.toLowerCase().includes(keyword));
          if (!matchTitle && !matchComp && !matchSkills) return false;
        }
        return true;
      });

      // Update counter
      const countEl = document.getElementById('candJobsCount');
      if (countEl) countEl.textContent = `${filtered.length} việc làm`;

      // Check current selection
      if (filtered.length > 0 && !filtered.some(j => j.id === currentSelectedJobId)) {
        currentSelectedJobId = filtered[0].id;
      }

      // Render Left Cards
      if (filtered.length === 0) {
        listEl.innerHTML = `
          <div style="background:#fff;border-radius:18px;border:1.5px dashed #cbd5e1;padding:40px 20px;text-align:center">
            <div style="font-size:36px;margin-bottom:10px">🔍</div>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:6px">Không tìm thấy việc làm phù hợp</div>
            <div style="font-size:13px;color:#64748b">Hãy thử thay đổi từ khóa tìm kiếm hoặc chọn ngành nghề khác</div>
          </div>
        `;
      } else {
        listEl.innerHTML = filtered.map(j => {
          j = window.CandidateApplications.safeView(j);
          const isSelected = j.id === currentSelectedJobId;
          const isApplied = appliedIds.includes(j.id);
          const match = calculateJobMatch(j.skills);

          return `
            <div onclick="selectCandidateJob(${j.id})" id="candJobCard-${j.id}" style="background:#ffffff;border-radius:20px;padding:20px;cursor:pointer;transition:all 0.18s;border:${isSelected ? '2px solid #0a5146' : '1.5px solid #e2e8f0'};box-shadow:${isSelected ? '0 10px 28px rgba(10,81,70,0.14)' : '0 1px 4px rgba(0,0,0,0.03)'}">
              <!-- Top Row: Avatar + Title + Match Badge -->
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:10px">
                <div style="display:flex;align-items:center;gap:12px">
                  <div style="width:42px;height:42px;border-radius:12px;background:${j.avatarBg || '#0d9488'};color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:800;flex-shrink:0">
                    ${j.avatar || j.company.charAt(0)}
                  </div>
                  <div>
                    <h3 style="font-size:15.5px;font-weight:800;color:#0f172a;margin:0 0 2px">${j.title}</h3>
                    <div style="font-size:13px;color:#64748b;font-weight:500">${j.company}</div>
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span style="background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:9999px;white-space:nowrap">
                    Phù hợp ${match.matchPct}%
                  </span>
                  ${isApplied ? `<span style="background:#e0f2fe;color:#0369a1;font-size:10px;font-weight:800;padding:2px 8px;border-radius:9999px;white-space:nowrap">Đã ứng tuyển</span>` : ''}
                </div>
              </div>

              <!-- Metadata Row -->
              <div style="display:flex;align-items:center;gap:14px;font-size:12px;color:#64748b;margin-bottom:12px;flex-wrap:wrap">
                <span>📍 ${j.location}</span>
                <span>💰 ${j.salary}</span>
                <span>🕒 ${j.postedTime}</span>
              </div>

              <!-- AI Match Progress Bar -->
              <div style="background:#f8fafc;border:1px solid #f1f5f9;border-radius:12px;padding:10px 12px;margin-bottom:12px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                  <span style="font-size:11.5px;font-weight:800;color:#0f172a">Bạn có ${match.owned.length} / ${j.skills.length} kỹ năng yêu cầu</span>
                  <span style="font-size:11px;font-weight:700;color:#059669">${match.matchPct}%</span>
                </div>
                <div style="height:7px;border-radius:9999px;background:#e2e8f0;display:flex;overflow:hidden">
                  <div style="width:${match.matchPct}%;background:#10b981;border-radius:9999px 0 0 9999px"></div>
                  <div style="width:${100 - match.matchPct}%;background:#fda4af;border-radius:0 9999px 9999px 0"></div>
                </div>
              </div>

              <!-- Skills Tags -->
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${match.owned.map(s => `
                  <span style="background:#ecfdf5;color:#047857;font-size:11px;font-weight:700;padding:3px 9px;border-radius:9999px;display:inline-flex;align-items:center;gap:3px">
                    <span style="font-weight:900">✓</span> ${s}
                  </span>
                `).join('')}
                ${match.missing.map(s => `
                  <span style="background:#fef2f2;color:#b91c1c;font-size:11px;font-weight:700;padding:3px 9px;border-radius:9999px;display:inline-flex;align-items:center;gap:3px">
                    <span style="font-weight:900">!</span> ${s} - chưa có
                  </span>
                `).join('')}
              </div>
            </div>
          `;
        }).join('');
      }

      // Render Right Detail Panel
      const selectedJob = allJobs.find(j => j.id === currentSelectedJobId) || filtered[0] || allJobs[0];
      if (selectedJob && detailEl) {
        renderCandidateJobDetail(selectedJob, appliedIds.includes(selectedJob.id));
      }
    }

    function selectCandidateJob(id) {
      currentSelectedJobId = id;
      const allJobs = getAllCandidateJobs();
      const appliedIds = getCandidateAppliedJobIds();
      const selectedJob = allJobs.find(j => j.id === id);

      // Update card active classes
      document.querySelectorAll('#candJobsList > div').forEach(card => {
        card.style.border = '1.5px solid #e2e8f0';
        card.style.boxShadow = '0 1px 4px rgba(0,0,0,0.03)';
      });
      const activeCard = document.getElementById(`candJobCard-${id}`);
      if (activeCard) {
        activeCard.style.border = '2px solid #0a5146';
        activeCard.style.boxShadow = '0 10px 28px rgba(10,81,70,0.14)';
      }

      if (selectedJob) {
        renderCandidateJobDetail(selectedJob, appliedIds.includes(selectedJob.id));
      }
    }

    function renderCandidateJobDetail(job, isApplied) {
      job = window.CandidateApplications.safeView(job);
      const detailEl = document.getElementById('candJobDetailPanel');
      if (!detailEl) return;

      const match = calculateJobMatch(job.skills);
      const isSaved = candidateSavedJobIds.includes(job.id);

      detailEl.innerHTML = `
        <!-- Header -->
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:16px">
          <div style="display:flex;align-items:center;gap:14px">
            <div style="width:48px;height:48px;border-radius:14px;background:${job.avatarBg || '#0d9488'};color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;flex-shrink:0">
              ${job.avatar || job.company.charAt(0)}
            </div>
            <div>
              <h2 style="font-size:20px;font-weight:900;color:#0f172a;margin:0 0 4px">${job.title}</h2>
              <div style="font-size:13.5px;color:#64748b;font-weight:600">${job.companyFull || job.company}</div>
            </div>
          </div>
        </div>

        <!-- Key Specs Row -->
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px">
          <span style="background:#f1f5f9;color:#334155;font-size:12.5px;font-weight:700;padding:6px 14px;border-radius:10px">💰 ${job.salaryDetail || job.salary}</span>
          <span style="background:#f1f5f9;color:#334155;font-size:12.5px;font-weight:700;padding:6px 14px;border-radius:10px">📍 ${job.location}</span>
          <span style="background:#f1f5f9;color:#334155;font-size:12.5px;font-weight:700;padding:6px 14px;border-radius:10px">🕒 ${job.postedTime}</span>
          <span style="background:#f1f5f9;color:#334155;font-size:12.5px;font-weight:700;padding:6px 14px;border-radius:10px">💼 ${job.jobType || 'Toàn thời gian'}</span>
        </div>

        <!-- Action Buttons Row -->
        <div style="display:flex;gap:12px;align-items:center;margin-bottom:24px;padding-bottom:20px;border-bottom:1px solid #e2e8f0">
          ${isApplied ? `
            <button disabled style="background:#ccfbf1;color:#0f766e;border:1.5px solid #99f6e4;font-size:13.5px;font-weight:800;padding:12px 28px;border-radius:14px;cursor:default;display:inline-flex;align-items:center;gap:6px">
              <span>✓</span> ĐÃ ỨNG TUYỂN
            </button>
          ` : `
            <button onclick="openCandidateApplyModal(${job.id})" style="background:#094741;color:#ffffff;border:none;font-size:13.5px;font-weight:800;padding:12px 30px;border-radius:14px;cursor:pointer;display:inline-flex;align-items:center;gap:8px;transition:all 0.15s" onmouseover="this.style.background='#06332e'" onmouseout="this.style.background='#094741'">
              <span>ỨNG TUYỂN NGAY</span>
              <span style="font-size:15px">&gt;</span>
            </button>
          `}
          <button onclick="toggleSaveJob(${job.id})" id="btnCandSave-${job.id}" style="background:#ffffff;border:1.5px solid #cbd5e1;color:#334155;font-size:13px;font-weight:700;padding:12px 20px;border-radius:14px;cursor:pointer;display:inline-flex;align-items:center;gap:6px">
            <span>${isSaved ? '★' : '☆'}</span>
            <span>${isSaved ? 'ĐÃ LƯU' : 'LƯU TIN'}</span>
          </button>
        </div>

        <!-- AI SKILL GAP MATCH BOX -->
        <div style="background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:18px;padding:22px;margin-bottom:24px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <div>
              <div style="font-size:11px;font-weight:900;color:#166534;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:2px">ĐỐI CHIẾU KỸ NĂNG VỚI AI</div>
              <div style="font-size:16px;font-weight:900;color:#0f172a">Độ phù hợp: <span style="color:#059669">${match.matchPct}%</span> (Khớp ${match.owned.length} / ${job.skills.length} kỹ năng)</div>
            </div>
            <span style="background:#dcfce7;color:#065f46;border:1px solid #86efac;font-size:11.5px;font-weight:800;padding:4px 12px;border-radius:9999px">AI Verified</span>
          </div>

          <!-- Dual Progress Bar -->
          <div style="height:9px;border-radius:9999px;background:#e2e8f0;display:flex;overflow:hidden;margin-bottom:18px">
            <div style="width:${match.matchPct}%;background:#10b981;border-radius:9999px 0 0 9999px"></div>
            <div style="width:${100 - match.matchPct}%;background:#f87171;border-radius:0 9999px 9999px 0"></div>
          </div>

          <!-- Section 1: Owned Skills -->
          <div style="margin-bottom:16px">
            <div style="font-size:12px;font-weight:800;color:#166534;margin-bottom:8px">
              ✓ KỸ NĂNG BẠN ĐÃ CÓ (${match.owned.length}):
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${match.owned.map(s => `
                <span style="background:#dcfce7;color:#0f766e;border:1px solid #a7f3d0;font-size:11.5px;font-weight:700;padding:4px 12px;border-radius:9999px">✓ ${s}</span>
              `).join('')}
            </div>
          </div>

          <!-- Section 2: Missing Skills with Recommendations -->
          <div>
            <div style="font-size:12px;font-weight:800;color:#991b1b;margin-bottom:8px">
              ⚠️ KỸ NĂNG CẦN BỔ SUNG (${match.missing.length}):
            </div>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${match.missing.length === 0 ? `
                <div style="font-size:12px;color:#166534">🎉 Bạn đã đáp ứng đầy đủ 100% kỹ năng theo yêu cầu tuyển dụng!</div>
              ` : match.missing.map(s => {
                const rec = SKILL_COURSE_RECOMMENDATIONS[s] || { title: `Khóa học chuyên sâu về ${s}`, provider: 'Skill Lens Lab Academy', duration: '4 tuần' };
                return `
                  <div style="background:#ffffff;border:1px solid #fecdd3;border-radius:12px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px">
                    <div>
                      <span style="background:#ffe4e6;color:#e11d48;font-size:11px;font-weight:800;padding:2px 8px;border-radius:9999px;margin-right:6px">✕ ${s}</span>
                      <span style="font-size:12px;color:#475569">Khóa đề xuất: <strong>${rec.title}</strong> (${rec.provider})</span>
                    </div>
                    <button onclick="navigate('/courses')" style="background:#f0fdfa;color:#0d9488;border:1px solid #99f6e4;font-size:11px;font-weight:800;padding:4px 10px;border-radius:8px;cursor:pointer;white-space:nowrap">
                      Xem khóa học →
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <!-- Description Section -->
        <div style="margin-bottom:22px">
          <h3 style="font-size:15px;font-weight:800;color:#0f172a;margin:0 0 8px;text-transform:uppercase;letter-spacing:0.5px">Mô tả công việc</h3>
          <p style="font-size:13.5px;color:#334155;line-height:1.6;margin:0 0 10px">${job.description}</p>
        </div>

        <!-- Requirements Section -->
        <div style="margin-bottom:22px">
          <h3 style="font-size:15px;font-weight:800;color:#0f172a;margin:0 0 8px;text-transform:uppercase;letter-spacing:0.5px">Yêu cầu ứng viên</h3>
          <ul style="margin:0;padding-left:18px;font-size:13.5px;color:#334155;line-height:1.7">
            ${(job.requirements || [
              'Nắm chắc kỹ năng chuyên môn yêu cầu cho vị trí tuyển dụng',
              'Tư duy giải quyết vấn đề tốt, khả năng làm việc nhóm',
              'Chủ động cập nhật công nghệ và quy trình làm việc mới'
            ]).map(r => `<li>${r}</li>`).join('')}
          </ul>
        </div>

        <!-- Benefits Section -->
        <div style="margin-bottom:22px">
          <h3 style="font-size:15px;font-weight:800;color:#0f172a;margin:0 0 8px;text-transform:uppercase;letter-spacing:0.5px">Quyền lợi được hưởng</h3>
          <ul style="margin:0;padding-left:18px;font-size:13.5px;color:#334155;line-height:1.7">
            ${(job.benefits || [
              'Mức lương cạnh tranh, xét tăng lương định kỳ hàng năm',
              'Đầy đủ chế độ bảo hiểm theo quy định pháp luật',
              'Chế độ đào tạo nội bộ và hỗ trợ chi phí học tập phát triển bản thân'
            ]).map(b => `<li>${b}</li>`).join('')}
          </ul>
        </div>

        <!-- Company Info Section -->
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;padding:18px;margin-top:20px">
          <h4 style="font-size:14px;font-weight:800;color:#0f172a;margin:0 0 6px">Về công ty ${job.company}</h4>
          <p style="font-size:12.5px;color:#64748b;line-height:1.6;margin:0 0 10px">${job.companyAbout || 'Đơn vị uy tín hàng đầu tại khu vực Đồng bằng Sông Cửu Long.'}</p>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#64748b">
            <span>📍 <strong>Địa chỉ:</strong> ${job.companyAddress || job.location}</span>
            <span>🌐 <strong>Website:</strong> <a href="${job.companyWebsite || '#'}" target="_blank" style="color:#0d9488;text-decoration:none">${job.companyWebsite || 'Đang cập nhật'}</a></span>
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

    function openSavedJobsDrawer() {
      if (isCandidateGuest()) {
        alert('Vui lòng đăng nhập tài khoản Người tìm việc để xem danh sách việc làm đã lưu!');
        openAuthModal('login');
        return;
      }
      const drawer = document.getElementById('candidateSavedJobsDrawer');
      if (!drawer) return;
      renderSavedJobsList();
      drawer.style.display = 'flex';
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

      container.innerHTML = savedJobs.map(job => {
        const isApplied = appliedIds.includes(job.id);
        const match = calculateJobMatch(job.skills);
        return `
          <div style="background:#ffffff;border:1.5px solid #e2e8f0;border-radius:18px;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 1px 4px rgba(0,0,0,0.03);gap:14px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:12px">
              <div style="width:44px;height:44px;border-radius:12px;background:${job.avatarBg || '#0d9488'};color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:800;flex-shrink:0">
                ${job.avatar || job.company.charAt(0)}
              </div>
              <div>
                <h4 style="font-size:15px;font-weight:800;color:#0f172a;margin:0 0 3px">${job.title}</h4>
                <div style="font-size:12.5px;color:#64748b;margin-bottom:4px">🏢 ${job.company} · 📍 ${job.location} · 💰 ${job.salary}</div>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                  <span style="background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-size:11px;font-weight:800;padding:2px 8px;border-radius:9999px">Phù hợp ${match.matchPct}%</span>
                  ${(job.skills || []).slice(0, 3).map(s => `<span style="background:#f1f5f9;color:#475569;font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:9999px">${s}</span>`).join('')}
                </div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              ${isApplied ? `
                <span style="background:#e0f2fe;color:#0369a1;font-size:12px;font-weight:800;padding:7px 14px;border-radius:10px">✓ Đã ứng tuyển</span>
              ` : `
                <button onclick="closeSavedJobsDrawer();openCandidateApplyModal(${job.id})" style="background:#0a5146;color:#ffffff;border:none;font-size:12.5px;font-weight:800;padding:8px 16px;border-radius:10px;cursor:pointer">Ứng tuyển ngay</button>
              `}
              <button onclick="closeSavedJobsDrawer();navigate('/jobs');selectCandidateJob(${job.id})" style="background:#f8fafc;border:1px solid #cbd5e1;color:#334155;font-size:12px;font-weight:700;padding:7px 12px;border-radius:10px;cursor:pointer">Xem</button>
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

