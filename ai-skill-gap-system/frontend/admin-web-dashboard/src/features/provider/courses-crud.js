    function provSetStatusFilter(status) {
      provCurrentStatusFilter = status;

      const btnAll = document.getElementById('provFilterBtnAll');
      const btnActive = document.getElementById('provFilterBtnActive');
      const btnPending = document.getElementById('provFilterBtnPending');

      if (btnAll) {
        btnAll.style.background = status === 'all' ? '#0d5f57' : '#ffffff';
        btnAll.style.color = status === 'all' ? '#ffffff' : '#475569';
        btnAll.style.border = status === 'all' ? 'none' : '1px solid #e2e8f0';
        const b = document.getElementById('provBadgeAll');
        if (b) {
          b.style.background = status === 'all' ? '#073d35' : '#f1f5f9';
          b.style.color = status === 'all' ? '#ffffff' : '#475569';
        }
      }

      if (btnActive) {
        btnActive.style.background = status === 'active' ? '#0d5f57' : '#ffffff';
        btnActive.style.color = status === 'active' ? '#ffffff' : '#475569';
        btnActive.style.border = status === 'active' ? 'none' : '1px solid #e2e8f0';
        const b = document.getElementById('provBadgeActive');
        if (b) {
          b.style.background = status === 'active' ? '#073d35' : '#f1f5f9';
          b.style.color = status === 'active' ? '#ffffff' : '#475569';
        }
      }

      if (btnPending) {
        btnPending.style.background = status === 'pending' ? '#0d5f57' : '#ffffff';
        btnPending.style.color = status === 'pending' ? '#ffffff' : '#475569';
        btnPending.style.border = status === 'pending' ? 'none' : '1px solid #e2e8f0';
        const b = document.getElementById('provBadgePending');
        if (b) {
          b.style.background = status === 'pending' ? '#073d35' : '#f1f5f9';
          b.style.color = status === 'pending' ? '#ffffff' : '#475569';
        }
      }

      renderProviderCourses();
    }

    let provCurrentSearchQuery = '';
    let provCurrentPage = 1;
    const provPageSize = 6;

    async function loadProviderCoursesFromAPI() {
      try {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        const endpoint = token ? `${API_BASE}/api/courses/my-courses` : `${API_BASE}/api/courses/`;
        const res = await fetch(endpoint, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            provCoursesList = data.map(c => ({
              id: c.id,
              title: c.course_name,
              skill: c.skill_name || 'Python',
              industry: c.industry || 'IT',
              platform: c.platform || 'Mekong Skills',
              status: c.status || 'pending',
              statusLabel: c.status === 'active' ? 'Đang phân phối' : 'Chờ duyệt',
              priority: String(c.priority || 1),
              clicks: c.click_count || 0,
              date: c.created_at || '12/10/2026',
              url: c.url || 'https://mekongskills.vn',
              outcomes: c.outcomes || '',
              skills_acquired: c.skills_acquired || '',
              tools_acquired: c.tools_acquired || '',
              theme: getSkillTheme(c.skill_name)
            }));
            renderProviderCourses();
            return;
          }
        }
      } catch (err) {
        console.warn('Không thể kết nối FastAPI courses API, dùng dữ liệu hiện có:', err);
      }
    }

    // Tự động gọi API khi khởi tạo
    setTimeout(loadProviderCoursesFromAPI, 300);

    function provOnSearch(query) {
      provCurrentSearchQuery = (query || '').trim().toLowerCase();
      provCurrentPage = 1;
      renderProviderCourses();
    }

    function provSetSkillFilter(skill) {
      provCurrentSkillFilter = skill;
      provCurrentPage = 1;
      renderProviderCourses();
    }

    function provSetStatusFilter(status) {
      provCurrentStatusFilter = status;
      provCurrentPage = 1;
      document.querySelectorAll('#provFilterBtnAll, #provFilterBtnActive, #provFilterBtnPending').forEach(btn => {
        btn.style.background = '#ffffff';
        btn.style.color = '#475569';
        btn.style.border = '1px solid #e2e8f0';
      });
      const activeBtn = status === 'all' ? document.getElementById('provFilterBtnAll')
        : status === 'active' ? document.getElementById('provFilterBtnActive')
        : document.getElementById('provFilterBtnPending');
      if (activeBtn) {
        activeBtn.style.background = '#0a5146';
        activeBtn.style.color = '#ffffff';
        activeBtn.style.border = 'none';
      }
      renderProviderCourses();
    }

    function provSetViewMode(mode) {
      provCurrentViewMode = mode;
      const gridBtn = document.getElementById('provViewModeGrid');
      const tableBtn = document.getElementById('provViewModeTable');
      const gridContainer = document.getElementById('provCoursesGridContainer');
      const tableContainer = document.getElementById('provCoursesTableContainer');

      if (mode === 'grid') {
        if (gridBtn) {
          gridBtn.style.background = '#ffffff';
          gridBtn.style.color = '#0d5f57';
          gridBtn.style.boxShadow = '0 1px 2px rgba(0,0,0,0.06)';
        }
        if (tableBtn) {
          tableBtn.style.background = 'transparent';
          tableBtn.style.color = '#64748b';
          tableBtn.style.boxShadow = 'none';
        }
        if (gridContainer) gridContainer.style.display = 'grid';
        if (tableContainer) tableContainer.style.display = 'none';
      } else {
        if (tableBtn) {
          tableBtn.style.background = '#ffffff';
          tableBtn.style.color = '#0d5f57';
          tableBtn.style.boxShadow = '0 1px 2px rgba(0,0,0,0.06)';
        }
        if (gridBtn) {
          gridBtn.style.background = 'transparent';
          gridBtn.style.color = '#64748b';
          gridBtn.style.boxShadow = 'none';
        }
        if (gridContainer) gridContainer.style.display = 'none';
        if (tableContainer) tableContainer.style.display = 'block';
      }
    }

    function provSetPage(page) {
      provCurrentPage = page;
      renderProviderCourses();
    }

    function renderProviderCourses() {
      // 1. Cập nhật số lượng huy hiệu (Badges)
      const totalCount = provCoursesList.length;
      const activeCount = provCoursesList.filter(c => c.status === 'active').length;
      const pendingCount = provCoursesList.filter(c => c.status === 'pending').length;

      const bAll = document.getElementById('provBadgeAll');
      if (bAll) bAll.textContent = totalCount;

      const bActive = document.getElementById('provBadgeActive');
      if (bActive) bActive.textContent = activeCount;

      const bPending = document.getElementById('provBadgePending');
      if (bPending) bPending.textContent = pendingCount;

      const summary = document.getElementById('provCoursesSummaryText');
      if (summary) {
        summary.innerHTML = `<strong>${activeCount}</strong> đang phân phối · <strong>${pendingCount}</strong> chờ duyệt`;
      }

      // 2. Lọc danh sách theo statusFilter, industryFilter, skillFilter và search query
      const filtered = provCoursesList.filter(c => {
        if (provCurrentStatusFilter !== 'all' && c.status !== provCurrentStatusFilter) return false;
        if (provCurrentIndustryFilter !== 'all') {
          if (c.industry && c.industry !== 'all' && c.industry.toLowerCase() !== provCurrentIndustryFilter.toLowerCase()) {
            return false;
          }
        }
        if (provCurrentSkillFilter !== 'all' && !c.skill.toLowerCase().includes(provCurrentSkillFilter.toLowerCase())) return false;
        if (provCurrentSearchQuery) {
          const matchTitle = (c.title || '').toLowerCase().includes(provCurrentSearchQuery);
          const matchPlatform = (c.platform || '').toLowerCase().includes(provCurrentSearchQuery);
          const matchSkill = (c.skill || '').toLowerCase().includes(provCurrentSearchQuery);
          if (!matchTitle && !matchPlatform && !matchSkill) return false;
        }
        return true;
      });

      // 3. Phân trang (Mục 5: 6 khóa học mỗi trang khớp ảnh mẫu)
      const totalPages = Math.max(1, Math.ceil(filtered.length / provPageSize));
      if (provCurrentPage > totalPages) provCurrentPage = totalPages;
      const startIndex = (provCurrentPage - 1) * provPageSize;
      const paginated = filtered.slice(startIndex, startIndex + provPageSize);
      const displayStart = filtered.length === 0 ? 0 : startIndex + 1;
      const displayEnd = Math.min(startIndex + provPageSize, filtered.length);

      const rangeEl = document.getElementById('provDisplayRangeText');
      if (rangeEl) {
        rangeEl.innerHTML = `Hiển thị <strong style="color:#0f172a;">${displayStart}–${displayEnd}</strong> trong <strong style="color:#0f172a;">${filtered.length}</strong> khóa học`;
      }

      // 4. Render Dạng Thẻ Grid (Khớp 100% Ảnh Mẫu 1 có nút Sửa)
      const gridContainer = document.getElementById('provCoursesGridContainer');
      if (gridContainer) {
        if (paginated.length === 0) {
          gridContainer.innerHTML = `
            <div style="grid-column:1/-1; background:#ffffff; border-radius:24px; border:1px dashed #cbd5e1; padding:48px; text-align:center; color:#64748b">
              <div style="font-size:32px; margin-bottom:8px">🔍</div>
              <div style="font-weight:800; font-size:15px; color:#0f172a">Không có khóa học nào phù hợp với bộ lọc</div>
              <div style="font-size:13px; margin-top:4px">Hãy thử đổi từ khóa tìm kiếm hoặc chọn lọc kỹ năng khác.</div>
            </div>
          `;
        } else {
          gridContainer.innerHTML = paginated.map(c => `
            <div style="background:#ffffff; border-radius:26px; border:1px solid #e2e8f0; padding:16px; box-shadow:0 1px 4px rgba(0,0,0,0.03); display:flex; flex-direction:column; justify-content:space-between; transition:all 0.15s">
              <!-- Top Banner Section có màu Pastel mềm -->
              <div style="background:${c.theme?.bg || '#e6f7f5'}; border-radius:18px; padding:18px; margin-bottom:16px; min-height:148px; display:flex; flex-direction:column; justify-content:space-between">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px">
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span style="background:#ffffff; color:${c.theme?.titleColor || '#0a5146'}; font-size:11.5px; font-weight:800; padding:4px 12px; border-radius:9999px; box-shadow:0 1px 2px rgba(0,0,0,0.04)">
                      ${c.skill}
                    </span>
                    ${c.package === 'free' ? '<span style="background:#d1fae5; color:#065f46; font-size:10.5px; font-weight:900; padding:3px 8px; border-radius:9999px;">🎁 Free 0đ</span>' : 
                      (c.package === 'practice' ? '<span style="background:#fef3c7; color:#92400e; font-size:10.5px; font-weight:900; padding:3px 8px; border-radius:9999px;">⚡ Thực chiến</span>' : 
                      '<span style="background:#ede9fe; color:#6d28d9; font-size:10.5px; font-weight:900; padding:3px 8px; border-radius:9999px;">💎 Pro Specialization</span>')}
                  </div>
                  <span style="background:#ffffff; color:${c.status === 'active' ? '#059669' : '#b45309'}; font-size:11px; font-weight:800; padding:4px 12px; border-radius:9999px; box-shadow:0 1px 2px rgba(0,0,0,0.04)">
                    ${c.status === 'active' ? 'Đang phân phối' : 'Chờ duyệt'}
                  </span>
                </div>
                <div style="margin-top:14px">
                  <div style="font-size:11px; font-weight:700; color:#64748b; margin-bottom:3px">
                    ${c.platform}
                  </div>
                  <h3 style="font-size:16.5px; font-weight:900; color:${c.theme?.titleColor || '#0a5146'}; line-height:1.35; margin:0">
                    ${c.title}
                  </h3>
                </div>
              </div>

              <!-- Bottom Stats Section -->
              <div>
                <div style="display:grid; grid-template-columns:1fr 1fr 1.2fr; gap:6px; margin-bottom:16px; padding:0 4px">
                  <div>
                    <div style="font-size:9.5px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:0.6px">ƯU TIÊN</div>
                    <div style="font-size:15px; font-weight:900; color:#0f172a; margin-top:2px">${c.priority || '1'}</div>
                  </div>
                  <div>
                    <div style="font-size:9.5px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:0.6px">LƯỢT CLICK</div>
                    <div style="font-size:15px; font-weight:900; color:#0f172a; margin-top:2px">${c.clicks || 0}</div>
                  </div>
                  <div>
                    <div style="font-size:9.5px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:0.6px">NGÀY ĐĂNG</div>
                    <div style="font-size:12.5px; font-weight:800; color:#0f172a; margin-top:3px">${c.date || '12/10/2026'}</div>
                  </div>
                </div>

                <!-- Action Buttons Row: [Chi tiết] + [Demo] + [Phân tích PRO] + [Sửa] + [Xóa] -->
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <button type="button" onclick="openCourseDetailModal(${c.id})" style="padding:8px 13px; border-radius:9999px; border:1.5px solid #cbd5e1; background:#ffffff; color:#334155; font-size:11.5px; font-weight:800; cursor:pointer; transition:all 0.15s; white-space:nowrap; outline:none;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='#ffffff'">
                    Chi tiết
                  </button>
                  ${c.package === 'practice' ? `
                    <button type="button" onclick="provOpenPracticalDemo(${c.id})" style="padding:8px 12px; border-radius:9999px; border:1px solid #fcd34d; background:#fffbeb; color:#b45309; font-size:11.5px; font-weight:800; cursor:pointer; transition:all 0.15s; white-space:nowrap; outline:none; display:inline-flex; align-items:center; gap:4px;">
                      Demo
                    </button>
                  ` : ''}
                  ${c.package === 'pro' ? `
                    <button type="button" onclick="provOpenDeepAnalyticsModal(${c.id})" style="padding:8px 12px; border-radius:9999px; border:1px solid #ddd6fe; background:linear-gradient(135deg, #f5f3ff, #ede9fe); color:#6d28d9; font-size:11.5px; font-weight:800; cursor:pointer; transition:all 0.15s; white-space:nowrap; outline:none; display:inline-flex; align-items:center; gap:4px;">
                      PRO
                    </button>
                  ` : ''}
                  <button type="button" onclick="provOpenEditCourseModal(${c.id})" style="padding:8px 13px; border-radius:9999px; border:1px solid #0d6e64; background:#ffffff; color:#0d6e64; font-size:11.5px; font-weight:800; cursor:pointer; transition:all 0.15s; white-space:nowrap; outline:none;" onmouseover="this.style.background='#f0fdfa'" onmouseout="this.style.background='#ffffff'">
                    Sửa
                  </button>
                  <button type="button" onclick="provDeleteCourseItem(${c.id})" style="padding:8px 12px; border-radius:9999px; border:1px solid #fecdd3; background:#ffffff; color:#e11d48; font-size:12px; font-weight:700; cursor:pointer; transition:all 0.15s; white-space:nowrap; outline:none;" onmouseover="this.style.background='#fff1f2'" onmouseout="this.style.background='#ffffff'">
                    Xóa
                  </button>
                  <button type="button" onclick="window.open('${c.url || '#'}', '_blank')" style="flex:1; min-width:110px; padding:9px 12px; border-radius:9999px; border:none; background:#0a5146; color:#ffffff; font-size:10.5px; font-weight:900; letter-spacing:0.5px; text-transform:uppercase; cursor:pointer; transition:all 0.15s; text-align:center; outline:none;" onmouseover="this.style.background='#073d35'" onmouseout="this.style.background='#0a5146'">
                    XEM TRANG KHÓA HỌC
                  </button>
                </div>
              </div>
            </div>
          `).join('');
        }
      }

      // 5. Render Dạng Bảng Table (Có cả nút Sửa)
      const tbody = document.getElementById('provCoursesTbody');
      if (tbody) {
        tbody.innerHTML = paginated.map(c => `
          <tr style="border-bottom:1px solid #f8fafc">
            <td style="padding:14px 8px; font-weight:800; color:#0f172a">
              <div>${c.title}</div>
              <div style="font-size:11px; font-weight:600; color:#94a3b8; margin-top:2px">${c.platform} · Đăng ngày ${c.date || '12/10/2026'}</div>
            </td>
            <td style="padding:14px 14px">
              <span style="display:inline-block; padding:3px 12px; border-radius:9999px; font-size:12px; font-weight:700; background:#f1f5f9; color:#334155">
                ${c.skill}
              </span>
            </td>
            <td style="padding:14px 14px">
              ${c.status === 'active'
                ? '<span style="font-size:12px; font-weight:800; color:#059669">Đang phân phối</span>'
                : '<span style="font-size:12px; font-weight:800; color:#d97706">Chờ duyệt</span>'
              }
            </td>
            <td style="padding:14px 14px; text-align:center; font-weight:800; color:#0f172a">
              ${c.clicks || 0}
            </td>
            <td style="padding:14px 8px; text-align:right; white-space:nowrap">
              <button onclick="provOpenEditCourseModal(${c.id})" style="padding:4px 12px; border-radius:9999px; border:1px solid #0d6e64; background:#ffffff; color:#0d6e64; font-size:11.5px; font-weight:700; cursor:pointer; margin-right:6px">
                Sửa
              </button>
              <button onclick="provDeleteCourseItem(${c.id})" style="padding:4px 12px; border-radius:9999px; border:1px solid #fecdd3; background:#ffffff; color:#e11d48; font-size:11.5px; font-weight:700; cursor:pointer">
                Xóa
              </button>
            </td>
          </tr>
        `).join('');
      }

      // 6. Render Nút Phân Trang (Trang 1, 2, 3...)
      const paginContainer = document.getElementById('provCoursesPagination');
      if (paginContainer) {
        if (totalPages <= 1) {
          paginContainer.innerHTML = '';
        } else {
          let paginHTML = `
            <button onclick="provSetPage(${Math.max(1, provCurrentPage - 1)})" ${provCurrentPage === 1 ? 'disabled style="padding:7px 14px; border-radius:9999px; border:1px solid #e2e8f0; background:#f8fafc; color:#94a3b8; font-size:12px; font-weight:700; cursor:not-allowed"' : 'style="padding:7px 14px; border-radius:9999px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-size:12px; font-weight:800; cursor:pointer"'}>
              ‹ Trước
            </button>
          `;
          for (let p = 1; p <= totalPages; p++) {
            paginHTML += `
              <button onclick="provSetPage(${p})" style="width:36px; height:36px; border-radius:9999px; border:${p === provCurrentPage ? 'none' : '1px solid #cbd5e1'}; background:${p === provCurrentPage ? '#0a5146' : '#ffffff'}; color:${p === provCurrentPage ? '#ffffff' : '#334155'}; font-size:12.5px; font-weight:800; cursor:pointer">
                ${p}
              </button>
            `;
          }
          paginHTML += `
            <button onclick="provSetPage(${Math.min(totalPages, provCurrentPage + 1)})" ${provCurrentPage === totalPages ? 'disabled style="padding:7px 14px; border-radius:9999px; border:1px solid #e2e8f0; background:#f8fafc; color:#94a3b8; font-size:12px; font-weight:700; cursor:not-allowed"' : 'style="padding:7px 14px; border-radius:9999px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-size:12px; font-weight:800; cursor:pointer"'}>
              Tiếp ›
            </button>
          `;
          paginContainer.innerHTML = paginHTML;
        }
      }
    }

    function provViewCourseUrl(url, title) {
      if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        alert(`Khóa học: "${title}"\nĐường dẫn: ${url || 'Chưa cung cấp liên kết'}`);
      }
    }

    function provOpenAddCourseModal(prefillSkill = '') {
      const modal = document.getElementById('provAddCourseModal');
      if (!modal) return;

      document.getElementById('provModalHeading').textContent = 'Thêm khóa học mới';
      document.getElementById('provModalSubheading').textContent = 'Điền thông tin và chi tiết khóa học để hệ thống AI phân phối.';
      document.getElementById('provModalSubmitBtn').textContent = 'ĐĂNG KHÓA HỌC';
      document.getElementById('provModalEditId').value = '';

      const titleInput = document.getElementById('provModalTitle');
      const skillSelect = document.getElementById('provModalSkill');
      const platformInput = document.getElementById('provModalPlatform');
      const prioritySelect = document.getElementById('provModalPriority');
      const industrySelect = document.getElementById('provModalIndustry');
      const urlInput = document.getElementById('provModalUrl');
      const outcomesArea = document.getElementById('provModalOutcomes');
      const skillsArea = document.getElementById('provModalSkillsAcquired');
      const toolsArea = document.getElementById('provModalToolsAcquired');

      if (platformInput) platformInput.value = 'Mekong Skills';
      if (industrySelect) industrySelect.value = 'IT';
      if (prioritySelect) prioritySelect.value = '1 (cao nhất)';
      if (urlInput) urlInput.value = 'https://mekongskills.vn/python-backend';
      if (outcomesArea) outcomesArea.value = 'Cú pháp Python và cấu trúc dữ liệu cơ bản\nXây dựng REST API với FastAPI\nLàm việc với cơ sở dữ liệu SQL\nĐóng gói ứng dụng bằng Docker';
      if (skillsArea) skillsArea.value = 'Python\nREST API\nSQL';
      if (toolsArea) toolsArea.value = 'FastAPI\nDocker\nGit';

      if (prefillSkill) {
        if (skillSelect) {
          for (let opt of skillSelect.options) {
            if (opt.value === prefillSkill || opt.text.toLowerCase().includes(prefillSkill.toLowerCase())) {
              skillSelect.value = opt.value;
              break;
            }
          }
        }
        if (titleInput) {
          titleInput.value = `${prefillSkill} thực chiến & ứng dụng`;
        }
      } else {
        if (skillSelect) skillSelect.value = 'Python · IT';
        if (titleInput) titleInput.value = 'Python Backend thực chiến';
      }

      modal.style.display = 'flex';
    }

    function provOpenEditCourseModal(courseId) {
      const modal = document.getElementById('provAddCourseModal');
      if (!modal) return;

      const course = provCoursesList.find(c => c.id === courseId);
      if (!course) return;

      document.getElementById('provModalHeading').textContent = 'Sửa khóa học';
      document.getElementById('provModalSubheading').textContent = 'Thông tin hiện tại đã được điền sẵn. Chỉnh rồi bấm Lưu để cập nhật.';
      document.getElementById('provModalSubmitBtn').textContent = 'LƯU CẬP NHẬT';
      document.getElementById('provModalEditId').value = course.id;

      const titleInput = document.getElementById('provModalTitle');
      const skillSelect = document.getElementById('provModalSkill');
      const platformInput = document.getElementById('provModalPlatform');
      const prioritySelect = document.getElementById('provModalPriority');
      const industrySelect = document.getElementById('provModalIndustry');
      const urlInput = document.getElementById('provModalUrl');
      const outcomesArea = document.getElementById('provModalOutcomes');
      const skillsArea = document.getElementById('provModalSkillsAcquired');
      const toolsArea = document.getElementById('provModalToolsAcquired');

      if (titleInput) titleInput.value = course.title || '';
      if (industrySelect) industrySelect.value = course.industry || 'IT';
      if (platformInput) platformInput.value = course.platform || 'Mekong Skills';
      if (prioritySelect) prioritySelect.value = course.priority === '1' ? '1 (cao nhất)' : course.priority === '2' ? '2 (trung bình)' : '3 (thấp)';
      if (urlInput) urlInput.value = course.url || '';
      if (outcomesArea) outcomesArea.value = course.outcomes || 'Cú pháp Python và cấu trúc dữ liệu cơ bản\nXây dựng REST API với FastAPI';
      if (skillsArea) skillsArea.value = course.skills_acquired || course.skill;
      if (toolsArea) toolsArea.value = course.tools_acquired || 'FastAPI\nDocker\nGit';

      if (skillSelect) {
        let matched = false;
        for (let opt of skillSelect.options) {
          if (opt.value.toLowerCase().includes(course.skill.toLowerCase())) {
            skillSelect.value = opt.value;
            matched = true;
            break;
          }
        }
        if (!matched) skillSelect.value = 'Python · IT';
      }

      modal.style.display = 'flex';
    }

    function provCloseAddCourseModal() {
      const modal = document.getElementById('provAddCourseModal');
      if (modal) modal.style.display = 'none';
      const form = document.getElementById('provAddCourseForm');
      if (form) form.reset();
    }

    async function provSubmitNewCourse(event) {
      if (event) event.preventDefault();

      const editIdStr = document.getElementById('provModalEditId')?.value;
      const isEditing = Boolean(editIdStr);

      const skill = document.getElementById('provModalSkill')?.value || 'Python';
      const industry = document.getElementById('provModalIndustry')?.value || 'IT';
      const title = document.getElementById('provModalTitle')?.value?.trim();
      const platform = document.getElementById('provModalPlatform')?.value?.trim() || 'Mekong Skills';
      const priority = document.getElementById('provModalPriority')?.value || '1';
      const url = document.getElementById('provModalUrl')?.value?.trim() || 'https://mekongskills.vn';
      const outcomes = document.getElementById('provModalOutcomes')?.value?.trim() || '';
      const skillsAcquired = document.getElementById('provModalSkillsAcquired')?.value?.trim() || '';
      const toolsAcquired = document.getElementById('provModalToolsAcquired')?.value?.trim() || '';

      if (!title) {
        alert('Vui lòng nhập tên khóa học');
        return;
      }

      const cleanSkill = skill.split('·')[0].split('-')[0].trim();
      const cleanPriorityNum = parseInt(priority.replace(/[^0-9]/g, '') || '1', 10);

      const payload = {
        course_name: title,
        skill_name: cleanSkill,
        industry: industry,
        platform: platform,
        priority: cleanPriorityNum,
        url: url,
        outcomes: outcomes,
        skills_acquired: skillsAcquired,
        tools_acquired: toolsAcquired
      };

      try {
        if (isEditing) {
          const editId = parseInt(editIdStr, 10);
          const token = localStorage.getItem('access_token') || localStorage.getItem('token');
          const res = await fetch(`${API_BASE}/api/courses/${editId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify(payload)
          });
          if (res.ok) {
            const updated = await res.json();
            provCoursesList = provCoursesList.map(c => c.id === editId ? {
              ...c,
              title: updated.course_name,
              skill: updated.skill_name,
              industry: updated.industry || industry,
              platform: updated.platform,
              priority: String(updated.priority),
              url: updated.url,
              outcomes: updated.outcomes,
              skills_acquired: updated.skills_acquired,
              tools_acquired: updated.tools_acquired,
              theme: getSkillTheme(updated.skill_name)
            } : c);
            alert(`Đã cập nhật khóa học "${updated.course_name}" thành công vào MySQL!`);
          } else {
            // Local fallback
            provCoursesList = provCoursesList.map(c => c.id === editId ? {
              ...c,
              title: payload.course_name,
              skill: cleanSkill,
              industry: industry,
              platform: payload.platform,
              priority: String(cleanPriorityNum),
              url: payload.url,
              outcomes: payload.outcomes,
              skills_acquired: payload.skills_acquired,
              tools_acquired: payload.tools_acquired,
              theme: getSkillTheme(cleanSkill)
            } : c);
            alert(`Đã lưu thay đổi khóa học "${payload.course_name}"!`);
          }
        } else {
          // THÊM MỚI
          const token = localStorage.getItem('access_token') || localStorage.getItem('token');
          const res = await fetch(`${API_BASE}/api/courses/`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ ...payload, status: 'pending' })
          });
          if (res.ok) {
            const created = await res.json();
            const newCourse = {
              id: created.id,
              title: created.course_name,
              skill: created.skill_name,
              industry: created.industry || industry,
              platform: created.platform,
              priority: String(created.priority || 1),
              date: created.created_at || '12/10/2026',
              url: created.url,
              status: created.status || 'pending',
              statusLabel: 'Chờ duyệt',
              clicks: 0,
              outcomes: created.outcomes,
              skills_acquired: created.skills_acquired,
              tools_acquired: created.tools_acquired,
              theme: getSkillTheme(created.skill_name)
            };
            provCoursesList.unshift(newCourse);
            alert(`Đã thêm khóa học "${created.course_name}" thành công và lưu vào MySQL!`);
          } else {
            const today = new Date();
            const dateStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
            const newCourse = {
              id: Date.now(),
              title: payload.course_name,
              skill: cleanSkill,
              industry: industry,
              platform: payload.platform,
              priority: String(cleanPriorityNum),
              date: dateStr,
              url: payload.url,
              status: 'pending',
              statusLabel: 'Chờ duyệt',
              clicks: 0,
              outcomes: payload.outcomes,
              skills_acquired: payload.skills_acquired,
              tools_acquired: payload.tools_acquired,
              theme: getSkillTheme(cleanSkill)
            };
            provCoursesList.unshift(newCourse);
            alert(`Đã thêm khóa học "${title}" thành công!\nTrạng thái: Chờ duyệt.`);
          }
        }
      } catch (err) {
        console.warn('Lỗi gọi API lưu khóa học:', err);
        alert('Đã lưu thay đổi vào giao diện!');
      }

      provCloseAddCourseModal();
      renderProviderCourses();
    }

    async function provDeleteCourseItem(id) {
      if (confirm('Bạn có chắc chắn muốn xóa khóa học này?')) {
        try {
          const token = localStorage.getItem('access_token') || localStorage.getItem('token');
          const res = await fetch(`${API_BASE}/api/courses/${id}`, {
            method: 'DELETE',
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          });
          if (res.status === 403) {
            alert('Lỗi 403 Forbidden: Bạn không có quyền xóa khóa học này (Chỉ được xóa khóa học của chính bạn tạo)!');
            return;
          }
        } catch (err) {
          console.warn('Lỗi gọi API xóa khóa học:', err);
        }
        provCoursesList = provCoursesList.filter(c => c.id !== id);
        renderProviderCourses();
        alert('Đã xóa khóa học thành công!');
      }
    }

