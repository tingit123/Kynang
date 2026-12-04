    function provSetIndustryFilter(industry) {
      provCurrentIndustryFilter = industry;
      provCurrentPage = 1;
      renderProviderCourses();
    }

    function getSkillTheme(skill) {
      const s = String(skill || '').toLowerCase();
      if (s.includes('python')) {
        return { bg: '#e6f7f5', titleColor: '#0a5146', badgeColor: '#0a5146' };
      } else if (s.includes('machine learning') || s.includes('ai')) {
        return { bg: '#f5f3ff', titleColor: '#581c87', badgeColor: '#581c87' };
      } else if (s.includes('data') || s.includes('analytics')) {
        return { bg: '#fff7ed', titleColor: '#9a3412', badgeColor: '#9a3412' };
      } else if (s.includes('english') || s.includes('tiếng anh')) {
        return { bg: '#fdf2f8', titleColor: '#9d174d', badgeColor: '#9d174d' };
      } else if (s.includes('communication') || s.includes('giao tiếp')) {
        return { bg: '#fefce8', titleColor: '#854d0e', badgeColor: '#854d0e' };
      } else if (s.includes('docker') || s.includes('devops')) {
        return { bg: '#eff6ff', titleColor: '#1e3a8a', badgeColor: '#1e3a8a' };
      }
      return { bg: '#e6f7f5', titleColor: '#0a5146', badgeColor: '#0a5146' };
    }

    function updateProviderPortalInfo() {
      try {
        const raw = localStorage.getItem('current_user');
        if (raw) {
          const u = JSON.parse(raw);
          currentUser = Object.assign({}, currentUser, u);
        }
      } catch(e) {}

      const company = currentUser.company_name || 'Mekong Skills';
      const name = currentUser.full_name || currentUser.display_name || 'Trần Thanh Hải';
      const email = currentUser.email || 'hai.tran@mekongskills.vn';
      const initial = (company || name).charAt(0).toUpperCase() || 'M';

      // Top Header
      const topComp = document.getElementById('provTopCompanyName');
      if (topComp) topComp.textContent = company;
      const topUser = document.getElementById('provTopUserName');
      if (topUser) topUser.textContent = name;
      const topAvatar = document.getElementById('provTopAvatar');
      if (topAvatar) topAvatar.textContent = initial;

      // Dropdown
      const dropComp = document.getElementById('provDropdownCompanyName');
      if (dropComp) dropComp.textContent = company;
      const dropEmail = document.getElementById('provDropdownEmail');
      if (dropEmail) dropEmail.textContent = email;
      const dropAvatar = document.getElementById('provDropdownAvatar');
      if (dropAvatar) dropAvatar.textContent = initial;

      provSyncCenterPreview();
    }

    function switchProvTab(tab) {
      if (!tab || tab === 'market') tab = 'hub';

      const tabMap = {
        'hub': { title: 'Tổng quan Khóa học AI & Kỹ năng (MVP)', nav: 'provDrawerNavHub', view: 'provTabHub' },
        'market': { title: 'Tổng quan Khóa học AI & Kỹ năng (MVP)', nav: 'provDrawerNavHub', view: 'provTabHub' },
        'courses': { title: 'Khóa học của tôi', nav: 'provDrawerNavCourses', view: 'provTabCourses' },
        'gap-analytics': { title: 'Phân tích kỹ năng', nav: 'provDrawerNavGap', view: 'provTabGapAnalytics' },
        'analytics': { title: 'Thống kê lượt click', nav: 'provDrawerNavAnalytics', view: 'provTabClicks' },
        'clicks': { title: 'Thống kê lượt click', nav: 'provDrawerNavAnalytics', view: 'provTabClicks' },
        'center-info': { title: 'Tài khoản > Thông tin trung tâm', nav: null, view: 'provTabCenterInfo' },
        'profile': { title: 'Tài khoản > Hồ sơ cá nhân', nav: null, view: 'provTabProfile' }
      };

      const selected = tabMap[tab] || tabMap['market'];

      // Update subtitle in top header
      const subTitleEl = document.getElementById('provHeaderSubtitle');
      if (subTitleEl) subTitleEl.textContent = selected.title;

      // Drawer nav item highlights
      ['provDrawerNavHub', 'provDrawerNavCourses', 'provDrawerNavGap', 'provDrawerNavAnalytics'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          if (id === selected.nav) {
            el.style.background = '#0a5146';
            el.style.border = '1px solid #14b8a6';
          } else {
            el.style.background = 'rgba(255,255,255,0.06)';
            el.style.border = '1px solid rgba(255,255,255,0.12)';
          }
        }
      });

      // Show selected view, hide others
      ['provTabHub', 'provTabMarket', 'provTabCourses', 'provTabGapAnalytics', 'provTabClicks', 'provTabCenterInfo', 'provTabProfile'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      const activeView = document.getElementById(selected.view);
      if (activeView) activeView.style.display = 'block';

      // Close drawer and dropdown
      closeProvSidebar();
      closeProvUserDropdown();

      // Trigger specific initializers
      if (tab === 'market') {
        renderProviderMarketCourses();
      } else if (tab === 'courses') {
        renderProviderCourses();
      } else if (tab === 'gap-analytics') {
        renderProviderSkillsTable(document.getElementById('provIndustrySelect')?.value || 'all');
      } else if (tab === 'center-info') {
        initProvCenterInfoForm();
      } else if (tab === 'profile') {
        initProvProfileForm();
      }
    }
    // ══════════════════════════════════════════════════════════════════
    // THỊ TRƯỜNG KHÓA HỌC DỮ LIỆU & CONTROLLER (TÍCH HỢP TẤT CẢ KHÓA HỌC CÓ SẴN CỦA DỰ ÁN)
    // ══════════════════════════════════════════════════════════════════
    let provMarketFilterUnit = 'all'; // 'all' | 'mine' | 'other'
    let provMarketSearch = '';
    let provMarketIndustry = 'all';
    let provMarketSkill = 'all';
    let provMarketCurrentPage = 1;
    const provMarketPageSize = 6;

    // ── HÀM LẤY TOÀN BỘ KHÓA HỌC THẬT ĐANG CÓ TRONG HỆ THỐNG ──
    function getProvMarketCoursesList() {
      const result = [];
      const seenTitles = new Set();

      // 1. Khóa học của chính đơn vị hiện tại (Mekong Skills / provCoursesList)
      if (Array.isArray(provCoursesList) && provCoursesList.length > 0) {
        provCoursesList.forEach((c, idx) => {
          const rawTitle = (c.title || c.course_name || '').trim();
          if (!rawTitle || seenTitles.has(rawTitle.toLowerCase())) return;
          seenTitles.add(rawTitle.toLowerCase());

          result.push({
            id: c.id || ('mine_' + idx),
            title: rawTitle,
            skill: c.skill || c.skill_name || 'Kỹ năng chuyên môn',
            industry: c.industry || 'IT',
            platform: c.platform || 'Mekong Skills',
            provider: c.provider || c.platform || 'Mekong Skills',
            avatarBg: '#0d9488',
            avatarText: (c.platform || 'Mekong Skills').trim().charAt(0).toUpperCase() || 'M',
            isMine: true,
            clicks: c.clicks || c.click_count || (120 + (idx * 15)),
            rating: c.rating || 4.9,
            url: c.url || 'https://mekongskills.vn',
            theme: { bg: '#eff6ff', titleColor: '#1e3a8a', badgeColor: '#1e3a8a' },
            outcomes: c.outcomes || 'Trang bị kỹ năng nghề thực chiến cho học viên khu vực ĐBSCL.',
            skills_acquired: c.skills_acquired || c.skill || 'Kỹ năng ứng dụng',
            tools_acquired: c.tools_acquired || 'Công cụ thực hành chuyên sâu'
          });
        });
      }

      // 2. Toàn bộ 36 khóa học công khai có sẵn trong dự án (COURSES_DATA)
      if (typeof COURSES_DATA !== 'undefined' && Array.isArray(COURSES_DATA)) {
        COURSES_DATA.forEach((c, idx) => {
          const rawTitle = (c.title || '').trim();
          if (!rawTitle || seenTitles.has(rawTitle.toLowerCase())) return;
          seenTitles.add(rawTitle.toLowerCase());

          const details = (typeof COURSE_DETAILS_DATA !== 'undefined' && COURSE_DETAILS_DATA[c.id]) || {};
          const platformName = c.platform || c.provider || 'Coursera';
          const initial = (platformName.trim().charAt(0) || 'C').toUpperCase();

          // Palette màu nhận diện đẹp mắt
          const palette = ['#0284c7', '#581c87', '#15803d', '#d97706', '#b91c1c', '#4338ca', '#0f766e', '#be185d'];
          const avatarBg = c.color || palette[idx % palette.length];

          // Xác định isMine nếu là Mekong Skills
          const isMine = (platformName.toLowerCase().includes('mekong') || (c.provider && c.provider.toLowerCase().includes('mekong')));

          result.push({
            id: c.id,
            title: rawTitle,
            skill: c.skill || 'Kỹ năng chuyên môn',
            industry: c.industry || 'IT',
            platform: platformName,
            provider: c.provider || platformName,
            avatarBg: avatarBg,
            avatarText: initial,
            isMine: isMine,
            clicks: Math.floor(75 + ((idx * 37 + 13) % 245)),
            rating: c.rating || 4.8,
            url: c.url || 'https://coursera.org',
            theme: isMine
              ? { bg: '#eff6ff', titleColor: '#1e3a8a', badgeColor: '#1e3a8a' }
              : { bg: '#e6f7f5', titleColor: '#0a5146', badgeColor: '#0a5146' },
            outcomes: Array.isArray(details.outcomes) ? details.outcomes.slice(0, 3).join(', ') : (details.outcomes || ''),
            skills_acquired: Array.isArray(details.skills) ? details.skills.join(', ') : (details.skills || c.skill || ''),
            tools_acquired: Array.isArray(details.tools) ? details.tools.join(', ') : (details.tools || '')
          });
        });
      }

      return result;
    }

    // ── DRAWER SIDEBAR CONTROLS (Nút icon mở/đóng, BỎ chữ Đóng & chữ Menu) ──
    function toggleProvSidebar() {
      const drawer = document.getElementById('provSidebarDrawer');
      if (!drawer) return;
      const isOpen = drawer.style.display === 'flex' && drawer.style.transform === 'translateX(0px)';
      if (isOpen) {
        closeProvSidebar();
      } else {
        openProvSidebar();
      }
    }

    function openProvSidebar() {
      const overlay = document.getElementById('provSidebarDrawerOverlay');
      const drawer = document.getElementById('provSidebarDrawer');
      if (overlay) overlay.style.display = 'block';
      if (drawer) {
        drawer.style.display = 'flex';
        setTimeout(() => {
          drawer.style.transform = 'translateX(0px)';
        }, 10);
      }
    }

    function closeProvSidebar() {
      const overlay = document.getElementById('provSidebarDrawerOverlay');
      const drawer = document.getElementById('provSidebarDrawer');
      if (drawer) {
        drawer.style.transform = 'translateX(-100%)';
      }
      if (overlay) {
        setTimeout(() => {
          overlay.style.display = 'none';
          if (drawer) drawer.style.display = 'none';
        }, 220);
      }
    }

    // ── USER DROPDOWN CONTROLS (Khớp 100% Ảnh 1) ──
    function toggleProvUserDropdown(event) {
      if (event) event.stopPropagation();
      const menu = document.getElementById('provUserDropdownMenu');
      if (!menu) return;
      const isShown = menu.style.display === 'block';
      menu.style.display = isShown ? 'none' : 'block';
    }

    function closeProvUserDropdown() {
      const menu = document.getElementById('provUserDropdownMenu');
      if (menu) menu.style.display = 'none';
    }

    document.addEventListener('click', (e) => {
      const menu = document.getElementById('provUserDropdownMenu');
      if (menu && menu.style.display === 'block' && !menu.contains(e.target)) {
        menu.style.display = 'none';
      }
    });

    // ── THỊ TRƯỜNG KHÓA HỌC CONTROLLERS & PHÂN TRANG ĐỘNG ──
    function provSetMarketUnitFilter(val) {
      provMarketFilterUnit = val;
      provMarketCurrentPage = 1; // Reset trang về 1
      ['all', 'mine', 'other'].forEach(u => {
        const btn = document.getElementById('btnProvMarketUnit_' + u);
        if (btn) {
          if (u === val) {
            btn.style.background = '#0a5146';
            btn.style.color = '#ffffff';
            btn.style.borderColor = '#0a5146';
          } else {
            btn.style.background = '#ffffff';
            btn.style.color = '#334155';
            btn.style.borderColor = '#cbd5e1';
          }
        }
      });
      renderProviderMarketCourses();
    }

    function provOnMarketSearch(val) {
      provMarketSearch = String(val || '').toLowerCase().trim();
      provMarketCurrentPage = 1;
      renderProviderMarketCourses();
    }

    function provOnMarketIndustryChange(val) {
      provMarketIndustry = val;
      provMarketCurrentPage = 1;
      renderProviderMarketCourses();
    }

    function provOnMarketSkillChange(val) {
      provMarketSkill = val;
      provMarketCurrentPage = 1;
      renderProviderMarketCourses();
    }

    function provOnMarketUnitSelect(val) {
      provMarketCurrentPage = 1;
      if (val === 'Mekong Skills') {
        provSetMarketUnitFilter('mine');
      } else if (val === 'all') {
        provSetMarketUnitFilter('all');
      } else {
        provSetMarketUnitFilter('other');
      }
    }

    function provGoToMarketPage(p) {
      provMarketCurrentPage = p;
      renderProviderMarketCourses();
      const grid = document.getElementById('provMarketCoursesGrid');
      if (grid) {
        grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    // ── HÀM VẼ GIAO DIỆN PHÂN TRANG THỰC TẾ ──
    function renderProvMarketPagination(totalFiltered, currentPage, totalPages) {
      const container = document.getElementById('provMarketPaginationContainer');
      if (!container) return;

      if (totalPages <= 1) {
        container.innerHTML = '';
        return;
      }

      let html = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; font-size:13px; font-weight:700; color:#64748b; user-select:none;">`;

      // Nút Lùi (Prev)
      const prevDisabled = currentPage <= 1;
      html += `
        <button type="button" onclick="${prevDisabled ? '' : 'provGoToMarketPage(' + (currentPage - 1) + ')'}" 
          style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:12px; border:1px solid #e2e8f0; background:${prevDisabled ? '#f8fafc' : '#ffffff'}; color:${prevDisabled ? '#cbd5e1' : '#0f172a'}; cursor:${prevDisabled ? 'not-allowed' : 'pointer'}; transition:all 0.15s; font-size:16px; font-weight:800;" 
          ${prevDisabled ? 'disabled' : ''} title="Trang trước">
          &lsaquo;
        </button>
      `;

      // Các trang
      const pages = [];
      if (totalPages <= 7) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        if (currentPage > 3) pages.push('...');
        const start = Math.max(2, currentPage - 1);
        const end = Math.min(totalPages - 1, currentPage + 1);
        for (let i = start; i <= end; i++) {
          pages.push(i);
        }
        if (currentPage < totalPages - 2) pages.push('...');
        pages.push(totalPages);
      }

      pages.forEach(p => {
        if (p === '...') {
          html += `<span style="padding:4px 6px; color:#94a3b8; font-weight:800;">...</span>`;
        } else {
          const isActive = p === currentPage;
          html += `
            <button type="button" onclick="provGoToMarketPage(${p})" 
              style="display:inline-flex; align-items:center; justify-content:center; min-width:36px; height:36px; padding:0 8px; border-radius:12px; border:1.5px solid ${isActive ? '#0a5146' : '#e2e8f0'}; background:${isActive ? '#0a5146' : '#ffffff'}; color:${isActive ? '#ffffff' : '#0f172a'}; font-weight:${isActive ? '900' : '700'}; cursor:pointer; transition:all 0.15s; box-shadow:${isActive ? '0 2px 6px rgba(10,81,70,0.25)' : 'none'};" 
              onmouseover="if(!${isActive}) this.style.background='#f8fafc'" onmouseout="if(!${isActive}) this.style.background='#ffffff'">
              ${p}
            </button>
          `;
        }
      });

      // Nút Tiến (Next)
      const nextDisabled = currentPage >= totalPages;
      html += `
        <button type="button" onclick="${nextDisabled ? '' : 'provGoToMarketPage(' + (currentPage + 1) + ')'}" 
          style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:12px; border:1px solid #e2e8f0; background:${nextDisabled ? '#f8fafc' : '#ffffff'}; color:${nextDisabled ? '#cbd5e1' : '#0f172a'}; cursor:${nextDisabled ? 'not-allowed' : 'pointer'}; transition:all 0.15s; font-size:16px; font-weight:800;" 
          ${nextDisabled ? 'disabled' : ''} title="Trang sau">
          &rsaquo;
        </button>
      `;

      html += `</div>`;
      container.innerHTML = html;
    }

    // ── HÀM RENDER KHÓA HỌC THỊ TRƯỜNG VỚI DỮ LIỆU THẬT & ĐẾM ĐỘNG ──
    function renderProviderMarketCourses() {
      const grid = document.getElementById('provMarketCoursesGrid');
      if (!grid) return;

      // 1. Lấy toàn bộ khóa học có sẵn trong hệ thống
      const allCourses = getProvMarketCoursesList();

      // 2. Cập nhật số lượng trên các nút Pill Đơn vị
      const countAll = allCourses.length;
      const countMine = allCourses.filter(c => c.isMine).length;
      const countOther = allCourses.filter(c => !c.isMine).length;

      const elCountAll = document.getElementById('provMarketCount_all');
      if (elCountAll) elCountAll.textContent = countAll;

      const elCountMine = document.getElementById('provMarketCount_mine');
      if (elCountMine) elCountMine.textContent = countMine;

      const elCountOther = document.getElementById('provMarketCount_other');
      if (elCountOther) elCountOther.textContent = countOther;

      // 3. Thực hiện lọc danh sách
      const filtered = allCourses.filter(c => {
        // Lọc đơn vị (Unit pill)
        if (provMarketFilterUnit === 'mine' && !c.isMine) return false;
        if (provMarketFilterUnit === 'other' && c.isMine) return false;

        // Lọc ngành nghề
        if (provMarketIndustry !== 'all') {
          const courseInd = String(c.industry || '').toLowerCase();
          const targetInd = provMarketIndustry.toLowerCase();
          if (courseInd !== targetInd && courseInd !== 'all') return false;
        }

        // Lọc kỹ năng
        if (provMarketSkill !== 'all') {
          const courseSkill = String(c.skill || '').toLowerCase();
          const targetSkill = provMarketSkill.toLowerCase();
          if (!courseSkill.includes(targetSkill)) return false;
        }

        // Tìm kiếm theo từ khóa
        if (provMarketSearch) {
          const q = provMarketSearch;
          const matchTitle = (c.title || '').toLowerCase().includes(q);
          const matchSkill = (c.skill || '').toLowerCase().includes(q);
          const matchPlat = (c.platform || '').toLowerCase().includes(q);
          const matchProv = (c.provider || '').toLowerCase().includes(q);
          if (!matchTitle && !matchSkill && !matchPlat && !matchProv) return false;
        }

        return true;
      });

      // 4. Tính toán phân trang
      const totalFiltered = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalFiltered / provMarketPageSize));
      if (provMarketCurrentPage > totalPages) {
        provMarketCurrentPage = totalPages;
      }

      // 5. Cập nhật dòng hiển thị số lượng "Hiển thị X-Y trong Z khóa học công khai"
      const elRangeText = document.getElementById('provMarketRangeText');
      if (elRangeText) {
        if (totalFiltered === 0) {
          elRangeText.innerHTML = `Hiển thị <strong style="color:#0f172a;">0</strong> trong <strong style="color:#0f172a;">0</strong> khóa học công khai`;
        } else {
          const startIndex = (provMarketCurrentPage - 1) * provMarketPageSize;
          const endIndex = Math.min(startIndex + provMarketPageSize, totalFiltered);
          elRangeText.innerHTML = `Hiển thị <strong style="color:#0f172a;">${startIndex + 1}–${endIndex}</strong> trong <strong style="color:#0f172a;">${totalFiltered}</strong> khóa học công khai`;
        }
      }

      // 6. Xử lý trường hợp không tìm thấy kết quả
      if (totalFiltered === 0) {
        grid.innerHTML = `
          <div style="grid-column:1/-1; background:#ffffff; border-radius:24px; border:1.5px dashed #cbd5e1; padding:54px 20px; text-align:center;">
            <div style="font-size:40px; margin-bottom:12px;">🔍</div>
            <div style="font-size:17px; font-weight:800; color:#0f172a; margin-bottom:4px;">Không tìm thấy khóa học phù hợp</div>
            <div style="font-size:13px; color:#64748b;">Hãy thử điều chỉnh lại bộ lọc ngành nghề, kỹ năng hoặc từ khóa tìm kiếm.</div>
          </div>
        `;
        renderProvMarketPagination(0, 1, 1);
        return;
      }

      // 7. Lấy danh sách khóa học cho trang hiện tại
      const startIndex = (provMarketCurrentPage - 1) * provMarketPageSize;
      const pageCourses = filtered.slice(startIndex, startIndex + provMarketPageSize);

      // 8. Render các thẻ khóa học
      grid.innerHTML = pageCourses.map(c => {
        const theme = c.theme || { bg: '#e6f7f5', titleColor: '#0a5146', badgeColor: '#0a5146' };
        const isMineBadge = c.isMine
          ? `<span style="background:#0a5146; color:#5eead4; font-size:11px; font-weight:800; padding:3px 12px; border-radius:9999px;">Của bạn</span>`
          : `<span style="background:#f1f5f9; color:#475569; font-size:11px; font-weight:700; padding:3px 12px; border-radius:9999px;">Công khai</span>`;

        const actionBtn = c.isMine
          ? `<button onclick="switchProvTab('courses')" type="button" style="padding:9px 18px; border-radius:9999px; border:1.5px solid #cbd5e1; background:#ffffff; color:#0f172a; font-size:12px; font-weight:800; cursor:pointer; transition:all 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">Quản lý khóa học này</button>`
          : `<button onclick="window.open('${c.url}', '_blank')" type="button" style="padding:9px 20px; border-radius:9999px; border:none; background:#0a5146; color:#ffffff; font-size:12px; font-weight:900; letter-spacing:0.5px; cursor:pointer; transition:all 0.15s;" onmouseover="this.style.background='#073d35'" onmouseout="this.style.background='#0a5146'">TRUY CẬP KHÓA HỌC</button>`;

        const courseIdArg = typeof c.id === 'string' ? `'${c.id}'` : c.id;

        return `
          <div style="background:#ffffff; border-radius:24px; border:1px solid #e2e8f0; padding:22px 24px; box-shadow:0 1px 4px rgba(0,0,0,0.03); display:flex; flex-direction:column; justify-content:space-between; gap:16px; transition:transform 0.15s, box-shadow 0.15s;" onmouseover="this.style.transform='translateY(-3px)'; this.style.boxShadow='0 10px 25px rgba(0,0,0,0.06)'" onmouseout="this.style.transform='none'; this.style.boxShadow='0 1px 4px rgba(0,0,0,0.03)'">
            <div>
              <!-- Top Tag Row -->
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <span style="background:${theme.bg}; color:${theme.badgeColor}; font-size:11.5px; font-weight:800; padding:3px 12px; border-radius:9999px;">
                  ${c.skill}
                </span>
                ${isMineBadge}
              </div>

              <!-- Unit info -->
              <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
                <div style="width:24px; height:24px; border-radius:6px; background:${c.avatarBg || '#0d9488'}; color:#ffffff; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:900;">
                  ${c.avatarText || c.platform.charAt(0)}
                </div>
                <div style="font-size:12px; font-weight:700; color:#64748b; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                  ${c.platform}
                </div>
              </div>

              <!-- Title -->
              <h3 style="font-size:17px; font-weight:900; color:${c.isMine ? '#0a5146' : '#0f172a'}; line-height:1.35; margin:0 0 10px 0; min-height:46px;">
                ${c.title}
              </h3>
            </div>

            <!-- Stats & Action row -->
            <div>
              <div style="display:flex; justify-content:space-between; align-items:flex-end; padding-top:14px; border-top:1px solid #f1f5f9; margin-bottom:16px;">
                <div>
                  <div style="font-size:10px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:2px;">
                    LƯỢT QUAN TÂM
                  </div>
                  <div style="font-size:18px; font-weight:900; color:#0f172a;">
                    ${c.clicks}
                  </div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:10px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:2px;">
                    ĐƠN VỊ ĐÀO TẠO
                  </div>
                  <div style="font-size:12px; font-weight:700; color:#334155; max-width:160px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    ${c.platform}
                  </div>
                </div>
              </div>

              <!-- Action Buttons Row -->
              <div style="display:flex; gap:10px; align-items:center;">
                <button onclick="provViewMarketCourseDetails(${courseIdArg})" type="button" style="padding:9px 18px; border-radius:9999px; border:1.5px solid #cbd5e1; background:#ffffff; color:#334155; font-size:12px; font-weight:800; cursor:pointer; transition:all 0.15s;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
                  Chi tiết
                </button>
                ${actionBtn}
              </div>
            </div>
          </div>
        `;
      }).join('');

      // 9. Render thanh phân trang
      renderProvMarketPagination(totalFiltered, provMarketCurrentPage, totalPages);
    }

    // ── XEM CHI TIẾT KHÓA HỌC TRÊN THỊ TRƯỜNG ──
    function provViewMarketCourseDetails(courseId) {
      if (typeof openCourseDetailModal === 'function') {
        const found = (typeof COURSES_DATA !== 'undefined' && COURSES_DATA.find(c => c.id === courseId));
        if (found) {
          openCourseDetailModal(courseId);
          return;
        }
      }

      // Nếu là khóa học của provider (provCoursesList)
      const all = getProvMarketCoursesList();
      const c = all.find(item => item.id == courseId || item.id === courseId);
      if (c) {
        // Điền vào modal courseDetailModal nếu có
        const modal = document.getElementById('courseDetailModal');
        if (modal) {
          const skillBadge = document.getElementById('cdmSkillBadge');
          if (skillBadge) skillBadge.textContent = c.skill || 'Khóa học';

          const provEl = document.getElementById('cdmProvider');
          if (provEl) provEl.textContent = c.platform || c.provider || 'Mekong Skills';

          const titleEl = document.getElementById('cdmTitle');
          if (titleEl) titleEl.textContent = c.title;

          const durEl = document.getElementById('cdmDuration');
          if (durEl) durEl.textContent = 'Khóa học theo lộ trình thực chiến';

          const priceEl = document.getElementById('cdmPrice');
          if (priceEl) priceEl.textContent = 'Miễn phí';

          const outcomesEl = document.getElementById('cdmOutcomesList');
          if (outcomesEl) {
            outcomesEl.innerHTML = `<li>${c.outcomes || 'Nắm vững kỹ năng nền tảng và chuyên môn ứng dụng.'}</li>`;
          }

          const skillsEl = document.getElementById('cdmSkillsAcquiredList');
          if (skillsEl) {
            skillsEl.innerHTML = `<span style="background:#e0f2fe; color:#0369a1; padding:4px 10px; border-radius:9999px; font-size:11px; font-weight:800;">${c.skills_acquired || c.skill}</span>`;
          }

          const toolsEl = document.getElementById('cdmToolsList');
          if (toolsEl) {
            toolsEl.innerHTML = `<span style="background:#f1f5f9; color:#475569; padding:4px 10px; border-radius:9999px; font-size:11px; font-weight:800;">${c.tools_acquired || 'Công cụ chuyên ngành'}</span>`;
          }

          modal.style.display = 'flex';
          return;
        }
      }

      // Fallback
      if (typeof openCourseDetailModal === 'function') {
        openCourseDetailModal(courseId);
      }
    }

    // ── THÔNG TIN TRUNG TÂM CONTROLLER (KHỚP 100% ẢNH 3) ──
    function initProvCenterInfoForm() {
      const company = currentUser.company_name || 'Mekong Skills';
      const about = currentUser.company_about || 'Mekong Skills là trung tâm đào tạo kỹ năng nghề tại Cần Thơ, tập trung vào lập trình, phân tích dữ liệu và ngoại ngữ cho sinh viên và người đi làm khu vực ĐBSCL.';
      const logoUrl = currentUser.company_logo || 'https://mekongskills.vn/logo.png';

      const inpName = document.getElementById('provCenterNameInput');
      if (inpName) inpName.value = company;
      const inpAbout = document.getElementById('provCenterAboutInput');
      if (inpAbout) inpAbout.value = about;
      const inpLogo = document.getElementById('provCenterLogoUrl');
      if (inpLogo) inpLogo.value = logoUrl;

      provSyncCenterPreview();
    }

    function provSyncCenterPreview() {
      const name = document.getElementById('provCenterNameInput')?.value?.trim() || 'Mekong Skills';
      const about = document.getElementById('provCenterAboutInput')?.value || '';
      const initial = (name.charAt(0) || 'M').toUpperCase();

      const previewAvatar = document.getElementById('provCenterPreviewAvatar');
      if (previewAvatar) previewAvatar.textContent = initial;

      const cardAvatar = document.getElementById('provCardLiveAvatar');
      if (cardAvatar) cardAvatar.textContent = initial;

      const previewName = document.getElementById('provLivePreviewName');
      if (previewName) previewName.textContent = name;

      const previewDesc = document.getElementById('provLivePreviewDesc');
      if (previewDesc) previewDesc.textContent = about;

      const countEl = document.getElementById('provCenterCharCount');
      if (countEl) countEl.textContent = `${about.length} / 500 ký tự`;
    }

    function provSaveCenterInfo() {
      const name = document.getElementById('provCenterNameInput')?.value?.trim();
      const about = document.getElementById('provCenterAboutInput')?.value?.trim();
      const logoUrl = document.getElementById('provCenterLogoUrl')?.value?.trim();

      if (!name) {
        alert('Vui lòng nhập tên trung tâm đào tạo!');
        return;
      }

      currentUser.company_name = name;
      currentUser.company_about = about;
      currentUser.company_logo = logoUrl;

      try {
        localStorage.setItem('current_user', JSON.stringify(currentUser));
        localStorage.setItem('provider_center_info', JSON.stringify({
          company_name: name,
          company_about: about,
          company_logo: logoUrl
        }));
      } catch(e) {}

      updateProviderPortalInfo();
      alert('✅ Đã lưu thông tin trung tâm đào tạo thành công!');
    }

    function provCancelCenterInfo() {
      initProvCenterInfoForm();
    }

    // ── HỒ SƠ CÁ NHÂN CONTROLLER ──
    function initProvProfileForm() {
      const name = currentUser.full_name || currentUser.display_name || 'Trần Thanh Hải';
      const email = currentUser.email || 'hai.tran@mekongskills.vn';
      const phone = currentUser.phone || '0912 345 678';
      const company = currentUser.company_name || 'Mekong Skills';

      const inpName = document.getElementById('provProfileNameInput');
      if (inpName) inpName.value = name;
      const inpEmail = document.getElementById('provProfileEmailInput');
      if (inpEmail) inpEmail.value = email;
      const inpPhone = document.getElementById('provProfilePhoneInput');
      if (inpPhone) inpPhone.value = phone;

      const sumName = document.getElementById('provProfileSummaryName');
      if (sumName) sumName.textContent = name;
      const sumEmail = document.getElementById('provProfileSummaryEmail');
      if (sumEmail) sumEmail.textContent = email;
      const sumComp = document.getElementById('provProfileSummaryCompany');
      if (sumComp) sumComp.textContent = company;
      const sumAvatar = document.getElementById('provProfileSummaryAvatar');
      if (sumAvatar) sumAvatar.textContent = (name.charAt(0) || 'T').toUpperCase();
    }

    function provSaveProfileInfo() {
      const repName = document.getElementById('provProfileNameInput')?.value?.trim();
      const repEmail = document.getElementById('provProfileEmailInput')?.value?.trim();
      const repPhone = document.getElementById('provProfilePhoneInput')?.value?.trim();
      const oldPass = document.getElementById('provOldPassword')?.value;
      const newPass = document.getElementById('provNewPassword')?.value;
      const confirmPass = document.getElementById('provConfirmPassword')?.value;

      if (!repName) {
        alert('Vui lòng nhập tên người đại diện!');
        return;
      }
      if (!repEmail) {
        alert('Vui lòng nhập email đăng nhập!');
        return;
      }
      if (newPass) {
        if (newPass.length < 6) {
          alert('Mật khẩu mới phải có tối thiểu 6 ký tự!');
          return;
        }
        if (newPass !== confirmPass) {
          alert('Mật khẩu xác nhận không khớp với mật khẩu mới!');
          return;
        }
      }

      currentUser.full_name = repName;
      currentUser.display_name = repName;
      currentUser.email = repEmail;
      currentUser.phone = repPhone;

      try {
        localStorage.setItem('current_user', JSON.stringify(currentUser));
        localStorage.setItem('provider_profile_info', JSON.stringify({
          full_name: repName,
          email: repEmail,
          phone: repPhone
        }));
      } catch(e) {}

      updateProviderPortalInfo();
      initProvProfileForm();

      if (document.getElementById('provOldPassword')) document.getElementById('provOldPassword').value = '';
      if (document.getElementById('provNewPassword')) document.getElementById('provNewPassword').value = '';
      if (document.getElementById('provConfirmPassword')) document.getElementById('provConfirmPassword').value = '';

      alert('✅ Đã cập nhật hồ sơ cá nhân thành công!');
    }

    function provCancelProfileInfo() {
      initProvProfileForm();
    }


    function renderProviderSkillsTable(industry = 'all') {
      const tbody = document.getElementById('provSkillsTbody');
      if (!tbody) return;

      const filtered = PROV_SKILLS_DATA.filter(s => {
        if (!industry || industry === 'all') return true;
        return s.industry === industry || s.industry === 'all';
      });

      tbody.innerHTML = filtered.map((item, idx) => {
        const rank = idx + 1;
        const isTop3 = rank <= 3;
        const rankHtml = isTop3 
          ? `<div style="width:30px; height:30px; border-radius:50%; background:#0d5f57; color:#ffffff; font-weight:900; font-size:12px; display:flex; align-items:center; justify-content:center; box-shadow:0 1px 3px rgba(13,95,87,0.25)">${rank}</div>`
          : `<div style="width:30px; height:30px; display:flex; align-items:center; justify-content:center; font-weight:700; color:#64748b; font-size:13.5px">${rank}</div>`;

        return `
          <tr style="border-bottom:1px solid #f8fafc">
            <td style="padding:14px 8px">${rankHtml}</td>
            <td style="padding:14px 14px">
              <div style="font-weight:800; color:#0f172a; font-size:14px">${item.name}</div>
              <div style="font-size:11.5px; color:#94a3b8; font-weight:600; margin-top:2px">${item.industryLabel}</div>
            </td>
            <td style="padding:14px 14px; font-weight:700; color:#334155">${item.demand}%</td>
            <td style="padding:14px 14px; font-weight:700; color:#334155">${item.supply}%</td>
            <td style="padding:14px 14px">
              <div style="display:flex; align-items:center; gap:12px">
                <div style="flex:1; background:#f1f5f9; border-radius:9999px; height:8px; overflow:hidden; max-width:130px">
                  <div style="background:${item.color}; height:100%; border-radius:9999px; width:${Math.min(100, item.gap * 1.5)}%"></div>
                </div>
                <span style="font-weight:800; color:#0f172a; font-size:12.5px">${item.gap}%</span>
              </div>
            </td>
            <td style="padding:14px 8px; text-align:right">
              <button onclick="provOpenAddCourseModal('${item.name}')" style="padding:6px 16px; border-radius:9999px; border:1px solid #0d5f57; background:#ffffff; color:#0d5f57; font-size:11.5px; font-weight:700; cursor:pointer; transition:all 0.15s" onmouseover="this.style.background='#0d5f57';this.style.color='#fff'" onmouseout="this.style.background='#fff';this.style.color='#0d5f57'">
                + Tạo khóa học bù đắp
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    function provFilterSkills(val) {
      renderProviderSkillsTable(val);
    }

    // ══════════════════════════════════════════════════════════════════════════
    // MENTOR FEEDBACK OVERHAUL: AI EXPLAINABILITY, CHATBOT, BOTTOM-UP, PRO & DEMO
    // ══════════════════════════════════════════════════════════════════════════

    // 1. Chuyển đổi chế độ phân tích: Top-Down (Tổng quan) vs Bottom-Up (Phân rã - Mục 3)
    let provAnalyticsMode = 'topdown';
    function provSetAnalyticsMode(mode) {
      provAnalyticsMode = mode;
      const btnTop = document.getElementById('btnViewTopDown');
      const btnBottom = document.getElementById('btnViewBottomUp');
      const viewTop = document.getElementById('analyticsTopDownView');
      const viewBottom = document.getElementById('analyticsBottomUpView');

      if (mode === 'topdown') {
        if (btnTop) { btnTop.style.background = '#0a5146'; btnTop.style.color = '#ffffff'; btnTop.style.fontWeight = '800'; }
        if (btnBottom) { btnBottom.style.background = 'transparent'; btnBottom.style.color = '#475569'; btnBottom.style.fontWeight = '700'; }
        if (viewTop) viewTop.style.display = 'block';
        if (viewBottom) viewBottom.style.display = 'none';
      } else {
        if (btnBottom) { btnBottom.style.background = '#0a5146'; btnBottom.style.color = '#ffffff'; btnBottom.style.fontWeight = '800'; }
        if (btnTop) { btnTop.style.background = 'transparent'; btnTop.style.color = '#475569'; btnTop.style.fontWeight = '700'; }
        if (viewTop) viewTop.style.display = 'none';
        if (viewBottom) viewBottom.style.display = 'block';
      }
    }

    // 2. Chi tiết chỉ số & Quản lý nguồn tham chiếu (Mục 4)
    const PROV_METRICS_DETAILS = {
      clicks: {
        title: 'Chỉ số: Tổng lượt click (Total Course Clicks)',
        current: '359 clicks',
        compare: '303 clicks (T09/2026)',
        delta: '+18.48%',
        formula: 'Δ% = ((Clicks_T10 - Clicks_T09) / Clicks_T09) * 100% = ((359 - 303) / 303) * 100% = +18.48%',
        interpretation: 'Tốc độ tăng trưởng lượt quan tâm vượt mức kỳ vọng bình quân khu vực ĐBSCL (+12%), cho thấy các khóa học đang tiếp cận đúng tệp sinh viên trong đợt tuyển dụng cuối năm.',
        evidence: 'Ghi nhận từ 12.450 lượt hiển thị thẻ khóa học trên trang tuyển dụng và trang gợi ý kỹ năng; loại trừ click trùng IP trong 15 phút.',
        citations: [
          'Bộ Lao động - Thương binh & Xã hội: Bản tin Thị trường Lao động Q3/2026',
          'Tổng cục Thống kê (GSO): Niên giám Giáo dục Nghề nghiệp 2025-2026',
          'Coursera Global Skills Report 2026 (Vietnam Chapter)'
        ]
      },
      top_course: {
        title: 'Chỉ số: Khóa học dẫn đầu (Top Contributing Course)',
        current: '128 clicks (35.6% thị phần)',
        compare: '92 clicks (T09/2026)',
        delta: '+39.13%',
        formula: 'Tỷ trọng = (Clicks_Khóa / Tổng_Clicks) * 100% = (128 / 359) * 100% = 35.65%',
        interpretation: 'Khóa Python Backend thực chiến là động lực tăng trưởng lớn nhất (Top Contributor), đóng góp +14.2% vào tổng mức tăng toàn trung tâm.',
        evidence: 'Dữ liệu hành vi học viên nhấp xem chi tiết đề cương và thời khóa biểu khóa học.',
        citations: [
          'Báo cáo Tuyển dụng Tech 2026 - VietnamWorks & Glints',
          'Khảo sát nhu cầu lập trình viên ĐBSCL - ĐH Cần Thơ 2026'
        ]
      },
      ctr: {
        title: 'Chỉ số: Tỷ lệ chuyển đổi nhấp chuột (Click-Through-Rate)',
        current: '8.4%',
        compare: '6.3% (Mức chuẩn ngành EdTech)',
        delta: '+2.1% Alpha',
        formula: 'CTR = (Tổng Lượt Click / Tổng Lượt Xem Thẻ) * 100% = (359 / 4.273) * 100% = 8.40%',
        interpretation: 'Tỷ lệ CTR cao hơn mặt bằng chung nhờ thẻ khóa học được thiết kế trực quan với huy hiệu kỹ năng rõ ràng và nút kêu gọi hành động cụ thể.',
        evidence: 'Theo dõi qua sự kiện click event trên frontend kết nối API telemetry.',
        citations: [
          'Coursera EdTech Benchmark Report 2026',
          'Google Higher Education & Training CTR Standard'
        ]
      },
      gap_match: {
        title: 'Chỉ số: Độ khớp nhu cầu kỹ năng thị trường (Skill Gap Coverage)',
        current: '78.5%',
        compare: '65.0% (Kỳ trước)',
        delta: '+13.5%',
        formula: 'Coverage = (Số kỹ năng có khóa đào tạo / Top kỹ năng doanh nghiệp yêu cầu) * 100% = (4 / 5) = 80.0%',
        interpretation: 'Trung tâm đang bao phủ 4 trên 5 kỹ năng thiếu hụt trọng điểm gồm Python, Data Analysis, Machine Learning và Thuế doanh nghiệp.',
        evidence: 'Đối chiếu từ ma trận 1.250 tin tuyển dụng đang mở của hơn 180 doanh nghiệp.',
        citations: [
          'Báo cáo Khoảng cách Kỹ năng Lao động 2026 - VCCI Cần Thơ',
          'Dữ liệu Job Postings thực tế trên SkillGapAI'
        ]
      },
      overview: {
        title: 'Tổng quan Hệ Thống Đo Lường & Quản Lý Nguồn Dữ Liệu',
        current: '359 clicks / 8.4% CTR',
        compare: 'Q3/2026 Benchmark',
        delta: '+18.4% Net Growth',
        formula: 'Đo lường đa chiều: Clicks + CTR + Skill Gap Coverage + Conversion Index',
        interpretation: 'Dữ liệu phân tích hỗ trợ trung tâm trả lời: What happened?, Why did it happen? và What to do next?',
        evidence: 'Hệ thống logs chuẩn hóa ISO 27001, loại bỏ bot và click ảo.',
        citations: [
          'Bộ LĐ-TB&XH: Thông tư quy định về thống kê lao động việc làm',
          'Niên giám Thống kê Quốc gia 2025-2026',
          'UNESCO ICT in Education Benchmark 2026'
        ]
      }
    };

    function provOpenMetricDetails(metricKey) {
      const data = PROV_METRICS_DETAILS[metricKey] || PROV_METRICS_DETAILS.clicks;
      const modal = document.getElementById('provMetricDetailsModal');
      if (!modal) return;

      const titleEl = document.getElementById('pmdTitle');
      const curEl = document.getElementById('pmdCurrentVal');
      const compEl = document.getElementById('pmdCompareVal');
      const deltaEl = document.getElementById('pmdDeltaVal');
      const formulaEl = document.getElementById('pmdFormulaText');
      const interpEl = document.getElementById('pmdInterpretationText');
      const evidEl = document.getElementById('pmdEvidenceText');

      if (titleEl) titleEl.textContent = data.title;
      if (curEl) curEl.textContent = data.current;
      if (compEl) compEl.textContent = data.compare;
      if (deltaEl) deltaEl.textContent = data.delta;
      if (formulaEl) formulaEl.textContent = data.formula;
      if (interpEl) interpEl.textContent = data.interpretation;
      if (evidEl) evidEl.textContent = data.evidence;

      modal.style.display = 'flex';
    }

    function provCloseMetricDetails() {
      const modal = document.getElementById('provMetricDetailsModal');
      if (modal) modal.style.display = 'none';
    }

    // 3. AI Chatbot Tương tác Dữ liệu Khóa học (Mục 2)
    function provAskChatbot(question) {
      const input = document.getElementById('provChatInput');
      if (input) input.value = question;
      provSendChatMessage();
    }

    function provSendChatMessage() {
      const input = document.getElementById('provChatInput');
      const container = document.getElementById('provChatMessagesContainer');
      if (!input || !container) return;

      const q = input.value.trim();
      if (!q) return;

      // Append User message
      const userMsgHtml = `
        <div style="display:flex; align-items:flex-start; gap:10px; max-width:85%; align-self:flex-end; flex-direction:row-reverse;">
          <div style="width:28px; height:28px; border-radius:50%; background:#0d9488; color:#ffffff; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:800; flex-shrink:0;">
            Bạn
          </div>
          <div style="background:#0a5146; color:#ffffff; border-radius:16px 16px 4px 16px; padding:12px 16px; font-size:13px; line-height:1.55; box-shadow:0 1px 3px rgba(0,0,0,0.06);">
            ${q}
          </div>
        </div>
      `;
      container.insertAdjacentHTML('beforeend', userMsgHtml);
      input.value = '';
      container.scrollTop = container.scrollHeight;

      // Generate Smart Contextual Response
      setTimeout(() => {
        let answerText = '';
        const qLower = q.toLowerCase();

        if (qLower.includes('python') || qLower.includes('cao nhất') || qLower.includes('dẫn đầu')) {
          answerText = `
            <strong>[Dữ liệu thực tế]:</strong> Khóa <em>Python Backend thực chiến</em> đạt <strong>128 clicks</strong> (chiếm 35.6% toàn trung tâm), tăng 39.1% so với tháng 9.<br/><br/>
            <strong>[Phân tích nguyên nhân]:</strong> 68% lượt truy cập đến từ sinh viên năm 3-4 chuyên ngành CNTT đang tìm vị trí thực tập cuối năm. Khóa học có điểm đánh giá thực tế cao nhờ cam kết làm đồ án có mentor review.<br/><br/>
            <strong>[Khuyến nghị hành động]:</strong> Nên mở thêm 1 lớp buổi tối hoặc lớp cuối tuần để đáp ứng lượng học viên đang xếp hàng chờ.
          `;
        } else if (qLower.includes('so sánh') || qLower.includes('logistics') || qLower.includes('it')) {
          answerText = `
            <strong>[Dữ liệu thực tế]:</strong> Nhóm ngành <strong>IT</strong> đạt 215 clicks (59.9%, CTR 9.8%) trong khi <strong>Logistics</strong> chỉ đạt 49 clicks (13.6%, CTR 3.2%).<br/><br/>
            <strong>[Phân tích suy luận]:</strong> Mảng Logistics đang kéo hiệu quả chung xuống (Dragger) do tỷ lệ thoát (Bounce Rate) khi xem khóa Hải quan cao tới 61.5%. Học viên phản hồi chương trình thiếu thực hành trực tiếp trên phần mềm hải quan điện tử.<br/><br/>
            <strong>[Khuyến nghị hành động]:</strong> Bổ sung video demo thao tác phần mềm VNACCS thực chiến và đưa bài tập mẫu lên trang giới thiệu.
          `;
        } else if (qLower.includes('mở khóa') || qLower.includes('tiếp theo') || qLower.includes('thiếu hụt')) {
          answerText = `
            <strong>[Dữ liệu thực tế]:</strong> Kỹ năng <strong>FastAPI &amp; Microservices</strong> đang có độ hụt cung - cầu cao nhất (Gap: <strong>42%</strong>, Nhu cầu 88% nhưng Cung chỉ 46%). Kỹ năng kế tiếp là <strong>DevOps &amp; Docker</strong> (Gap: 38%).<br/><br/>
            <strong>[Khuyến nghị thiết kế]:</strong> Trung tâm nên ra mắt khóa học tích hợp <em>"Xây dựng Microservices với FastAPI &amp; Triển khai Docker"</em> (thời lượng 6 tuần, học phí 550k). AI ước tính khóa này sẽ đạt ít nhất 85-110 clicks ngay trong tháng đầu ra mắt.
          `;
        } else if (qLower.includes('ctr') || qLower.includes('tối ưu') || qLower.includes('chuyển đổi')) {
          answerText = `
            <strong>[Phân tích chỉ số]:</strong> CTR hiện tại là 8.4%. Để nâng lên &gt;11%, AI đề xuất 3 bước tối ưu:<br/>
            1. Đặt lại tiêu đề khóa học theo hướng hành động (Action-oriented): Thay vì <em>"Thủ tục Hải quan"</em>, đổi thành <em>"Thực hành Khai báo Hải quan Điện tử VNACCS từ A–Z"</em>.<br/>
            2. Thêm huy hiệu cam kết: "Có bài test năng lực đầu ra" &amp; "Kết nối doanh nghiệp phỏng vấn".<br/>
            3. Kích hoạt tính năng <strong>AI Practical Demo</strong> để học viên được xem thử 1 tình huống giải quyết thực tế trước khi đăng ký.
          `;
        } else {
          answerText = `
            <strong>[Tổng hợp dữ liệu hệ thống]:</strong> Trung tâm Mekong Skills hiện có <strong>4 khóa học công khai</strong>, tổng <strong>359 lượt click</strong> trong tháng 10/2026 (+18.4% tăng trưởng).<br/><br/>
            • Tỷ lệ chuyển đổi CTR đạt <strong>8.4%</strong> (cao hơn TB ngành).<br/>
            • Top 1 hiệu quả: <em>Python Backend thực chiến</em>.<br/>
            • Khu vực cần cải thiện: <em>Thủ tục hải quan VNACCS</em>.<br/><br/>
            Bạn có thể hỏi sâu hơn về dự báo tuyển dụng 2027 hoặc cách định giá học phí tối ưu!
          `;
        }

        const botMsgHtml = `
          <div style="display:flex; align-items:flex-start; gap:10px; max-width:85%;">
            <div style="width:28px; height:28px; border-radius:50%; background:#0a5146; color:#ffffff; display:flex; align-items:center; justify-content:center; font-size:13px; flex-shrink:0;">
              🤖
            </div>
            <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:16px 16px 16px 4px; padding:12px 16px; font-size:13px; color:#1e293b; line-height:1.55; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
              ${answerText}
            </div>
          </div>
        `;
        container.insertAdjacentHTML('beforeend', botMsgHtml);
        container.scrollTop = container.scrollHeight;
      }, 400);
    }

    // 4. Modal Phân Tích Chuyên Sâu Có Trả Phí (Mục 7)
    let provIsProPlan = false;
    function provOpenDeepAnalyticsModal(courseId) {
      const modal = document.getElementById('provDeepAnalyticsModal');
      if (!modal) return;

      const course = provCoursesList.find(c => c.id === courseId) || provCoursesList[0];
      const titleEl = document.getElementById('pdaCourseTitle');
      if (titleEl && course) {
        titleEl.textContent = `Phân Tích Chuyên Sâu: ${course.title || 'Khóa học'}`;
      }

      modal.style.display = 'flex';
    }

    function provCloseDeepAnalyticsModal() {
      const modal = document.getElementById('provDeepAnalyticsModal');
      if (modal) modal.style.display = 'none';
    }

    function provActivateProTrial() {
      provIsProPlan = true;
      const banner = document.getElementById('pdaUpgradeBanner');
      const planBadge = document.getElementById('provPlanBadge');

      if (banner) {
        banner.style.background = '#f0fdf4';
        banner.style.border = '1.5px solid #22c55e';
        banner.innerHTML = `
          <div style="display:flex; align-items:center; gap:10px;">
            <span style="font-size:20px;">🎉</span>
            <div>
              <div style="font-size:13.5px; font-weight:800; color:#15803d;">
                Đã Kích Hoạt Gói PRO (14 Ngày Dùng Thử Miễn Phí)
              </div>
              <div style="font-size:12px; color:#166534; margin-top:2px;">
                Bạn đang được mở khóa toàn bộ mô hình dự báo AI, định giá học phí và báo cáo đối thủ đào tạo.
              </div>
            </div>
          </div>
          <span style="background:#22c55e; color:#ffffff; font-size:11.5px; font-weight:800; padding:4px 14px; border-radius:9999px;">PRO ACTIVE</span>
        `;
      }

      if (planBadge) {
        planBadge.textContent = 'Gói PRO (14 Ngày Trial)';
        planBadge.style.background = '#7c3aed';
        planBadge.style.color = '#ffffff';
        planBadge.style.border = 'none';
      }

      if (typeof showJobModalToast === 'function') {
        showJobModalToast('⭐ Chúc mừng! Đã kích hoạt dùng thử Gói Phân Tích Chuyên Sâu PRO!');
      } else {
        alert('Chúc mừng! Bạn đã kích hoạt thành công Gói Phân Tích Chuyên Sâu PRO (14 ngày miễn phí).');
      }
    }

    // 5. Modal Khảo Sát Thị Trường Kỹ Năng & Thưởng 50.000đ (Mục 8)
    function provOpenSurveyModal() {
      const modal = document.getElementById('provSurveyModal');
      if (modal) modal.style.display = 'flex';
    }

    function provCloseSurveyModal() {
      const modal = document.getElementById('provSurveyModal');
      if (modal) modal.style.display = 'none';
    }

    function provSubmitSurvey(e) {
      if (e) e.preventDefault();
      const phone = document.getElementById('surveyUserPhone')?.value.trim();
      const email = document.getElementById('surveyUserEmail')?.value.trim();

      if (!phone || !email) {
        alert('Vui lòng nhập số điện thoại và email nhận thưởng.');
        return;
      }

      provCloseSurveyModal();
      if (typeof showJobModalToast === 'function') {
        showJobModalToast('🎉 Cảm ơn bạn! Bản khảo sát hợp lệ đã được ghi nhận. Phần thưởng 50.000 VNĐ đã được gửi đến ' + phone);
      } else {
        alert('🎉 Cảm ơn bạn đã đóng góp dữ liệu! Phần thưởng 50.000 VNĐ đang được xử lý gửi về số điện thoại ' + phone);
      }
    }

    // 6. Modal Đào Tạo Thực Chiến — AI Practical Demo (Mục 9)
    function provOpenPracticalDemo(courseId) {
      const modal = document.getElementById('provPracticalDemoModal');
      if (!modal) return;

      const titleEl = document.getElementById('ppdCourseTitle');
      const problemTitleEl = document.getElementById('ppdProblemTitle');
      const problemDescEl = document.getElementById('ppdProblemDesc');
      const stepsContainer = modal.querySelector('div[style*="display:flex; flex-direction:column; gap:16px;"]');

      // Check tier of courseId
      const isFree = (courseId === 1 || courseId === '1' || courseId === 'genai_free' || courseId === 'prompt_free');
      const isPro = (courseId === 5 || courseId === '5' || courseId === 'mlops_pro' || courseId === 'pro_datascience');

      if (isFree) {
        // DEMO FOR TIER 1: GENERATIVE AI & PROMPT ENGINEERING
        if (titleEl) titleEl.textContent = 'Demo Thực Chiến AI: Tự Động Hóa Quét Rủi Ro Hợp Đồng Với Multi-LLMs & Chain-of-Thought';
        if (problemTitleEl) problemTitleEl.textContent = 'Trích xuất tự động 15 điều khoản phạt & thời hạn thanh toán từ hợp đồng 50 trang trong 30 giây';
        if (problemDescEl) problemDescEl.innerHTML = '<strong>Bối cảnh thực tế:</strong> Nhân viên mua hàng mất 3 giờ để đọc và rà soát hợp đồng mua sắm trang thiết bị. Demo này áp dụng kỹ thuật Chain-of-Thought (CoT) hướng dẫn AI đọc hiểu, kiểm tra chéo và xuất bảng Excel cảnh báo rủi ro.';
        
        if (stepsContainer) {
          stepsContainer.innerHTML = `
            <div style="border:1px solid #a7f3d0; border-radius:18px; padding:18px 20px; background:#f0fdf4;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#059669; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">1</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 1: Thiết kế System Prompt chuẩn 5 thành phần &amp; Nạp văn bản hợp đồng</span>
                </div>
                <button onclick="provAskDemoStep(1)" style="padding:4px 12px; border-radius:9999px; border:1px solid #059669; background:#ffffff; color:#059669; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#166534; line-height:1.55; margin:0 0 10px 0;">
                Thiết lập vai trò: <em>"Bạn là Chuyên viên Pháp lý Doanh nghiệp cấp cao. Hãy kiểm tra các điều khoản theo Bộ luật Dân sự 2015..."</em>
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>SYSTEM_PROMPT = &quot;&quot;&quot;Bạn là chuyên viên pháp chế hợp đồng. Nguyên tắc: Không tự giả định, chỉ trích dẫn trực tiếp Điều khoản và Số tiền.&quot;&quot;&quot;</code>
              </div>
            </div>

            <div style="border:1px solid #a7f3d0; border-radius:18px; padding:18px 20px; background:#f0fdf4;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#059669; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">2</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 2: Áp dụng Kỹ thuật Chain-of-Thought (CoT) suy luận logic từng điều khoản</span>
                </div>
                <button onclick="provAskDemoStep(2)" style="padding:4px 12px; border-radius:9999px; border:1px solid #059669; background:#ffffff; color:#059669; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#166534; line-height:1.55; margin:0 0 10px 0;">
                AI thực hiện đối chiếu: Điều 8.2 (Phạt chậm giao hàng 0.5%/ngày) vượt quá mức trần 8% theo Luật Thương mại 2005. Gắn cờ CẢNH BÁO ĐỎ.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>THOUGHT: [Điều 8.2 phạt 0.5%/ngày = 15%/tháng. Luật TM 2005 Điều 301 quy định mức phạt tối đa 8%] -> FLAG: HIGH_RISK</code>
              </div>
            </div>

            <div style="border:1px solid #a7f3d0; border-radius:18px; padding:18px 20px; background:#f0fdf4;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#059669; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">3</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 3: Định dạng Output bảng Markdown &amp; Tự động xuất báo cáo Excel</span>
                </div>
                <button onclick="provAskDemoStep(3)" style="padding:4px 12px; border-radius:9999px; border:1px solid #059669; background:#ffffff; color:#059669; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#166534; line-height:1.55; margin:0 0 10px 0;">
                Tạo bảng tổng hợp: [Mã điều khoản | Nội dung | Mức độ rủi ro | Đề xuất sửa đổi]. Thời gian hoàn thành: 28.4 giây.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>| Điều khoản | Nội dung | Rủi ro | Kiến nghị |
| Điều 8.2 | Phạt 15%/tháng | 🔴 CAO | Sửa thành: 'Tối đa 8% giá trị phần nghĩa vụ bị vi phạm' |</code>
              </div>
            </div>
          `;
        }
      } else if (isPro) {
        // DEMO FOR TIER 3: FULLSTACK AI & MLOPS PRO
        if (titleEl) titleEl.textContent = 'Demo Thực Chiến PRO: Triển Khai vLLM & Kubernetes Phục Vụ 10.000 Requests/Phút';
        if (problemTitleEl) problemTitleEl.textContent = 'Fine-tune Llama-3-8B với QLoRA 4-bit và Triển khai High-Throughput Serving trên Cloud';
        if (problemDescEl) problemDescEl.innerHTML = '<strong>Bối cảnh thực tế:</strong> Doanh nghiệp cần tự host mô hình AI riêng để bảo mật dữ liệu khách hàng, đạt độ trễ P99 < 80ms và tối ưu chi phí hạ tầng GPU tiết kiệm 65% VRAM.';
        
        if (stepsContainer) {
          stepsContainer.innerHTML = `
            <div style="border:1px solid #ddd6fe; border-radius:18px; padding:18px 20px; background:#faf5ff;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#7c3aed; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">1</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 1: Fine-tuning mô hình Llama-3 với QLoRA 4-bit trên tập dữ liệu đặc thù</span>
                </div>
                <button onclick="provAskDemoStep(1)" style="padding:4px 12px; border-radius:9999px; border:1px solid #7c3aed; background:#ffffff; color:#7c3aed; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#581c87; line-height:1.55; margin:0 0 10px 0;">
                Sử dụng thư viện <b>bitsandbytes</b> định lượng 4-bit, chỉ huấn luyện 0.06% tham số (LoRA Adapter). Huấn luyện thành công trên 1 GPU NVIDIA A10G 24GB.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>peft_config = LoraConfig(r=16, lora_alpha=32, target_modules=["q_proj", "v_proj"], lora_dropout=0.05, task_type="CAUSAL_LM")</code>
              </div>
            </div>

            <div style="border:1px solid #ddd6fe; border-radius:18px; padding:18px 20px; background:#faf5ff;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#7c3aed; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">2</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 2: Tối ưu hóa suy luận (Inference) bằng vLLM với PagedAttention</span>
                </div>
                <button onclick="provAskDemoStep(2)" style="padding:4px 12px; border-radius:9999px; border:1px solid #7c3aed; background:#ffffff; color:#7c3aed; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#581c87; line-height:1.55; margin:0 0 10px 0;">
                PagedAttention phân bổ bộ nhớ KV Cache dạng trang ảo (như OS Virtual Memory), loại bỏ phân mảnh RAM và tăng throughput lên gấp 4 lần so với Hugging Face TGI.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>python3 -m vllm.entrypoints.openai.api_server --model meta-llama/Meta-Llama-3-8B-Instruct --gpu-memory-utilization 0.9 --max-model-len 8192</code>
              </div>
            </div>

            <div style="border:1px solid #ddd6fe; border-radius:18px; padding:18px 20px; background:#faf5ff;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#7c3aed; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">3</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 3: Triển khai Kubernetes Cluster (K8s) &amp; Tracing giám sát với LangSmith</span>
                </div>
                <button onclick="provAskDemoStep(3)" style="padding:4px 12px; border-radius:9999px; border:1px solid #7c3aed; background:#ffffff; color:#7c3aed; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#581c87; line-height:1.55; margin:0 0 10px 0;">
                Cấu hình Horizontal Pod Autoscaler (HPA) tự động scale từ 2 pods lên 10 pods khi lưu lượng tăng đột biến. Toàn bộ trace token được đẩy về LangSmith để kiểm soát chi phí.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>kubectl autoscale deployment vllm-inference --cpu-percent=80 --min=2 --max=10 && export LANGCHAIN_TRACING_V2=true</code>
              </div>
            </div>
          `;
        }
      } else {
        // DEMO FOR TIER 2: RAG & ENTERPRISE AI ASSISTANT (DEFAULT / PRACTICE)
        if (titleEl) titleEl.textContent = 'Demo Thực Chiến AI: Xây Dựng Trợ Lý RAG Tra Cứu Quy Trình 1.000 Trang Cho Doanh Nghiệp';
        if (problemTitleEl) problemTitleEl.textContent = 'Hệ thống RAG tra cứu cẩm nang quy trình & giá vé Mekong Cần Thơ trong 1.2s với độ chính xác 98%';
        if (problemDescEl) problemDescEl.innerHTML = '<strong>Bối cảnh thực tế:</strong> Doanh nghiệp có 1.000 trang quy trình nội bộ, giá vé và quy định bảo hành dạng PDF scan. Khách hàng và nhân viên cần tra cứu tức thì mà không gặp tình trạng ảo giác (hallucination).';
        
        if (stepsContainer) {
          stepsContainer.innerHTML = `
            <div style="border:1px solid #fde68a; border-radius:18px; padding:18px 20px; background:#fffbeb;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#d97706; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">1</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 1: Document Parsing &amp; Semantic Chunking (Tách đoạn văn bản thông minh)</span>
                </div>
                <button onclick="provAskDemoStep(1)" style="padding:4px 12px; border-radius:9999px; border:1px solid #d97706; background:#ffffff; color:#d97706; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#92400e; line-height:1.55; margin:0 0 10px 0;">
                Sử dụng <b>RecursiveCharacterTextSplitter</b> chia tài liệu thành các chunks 500 ký tự với overlap 50 ký tự, đính kèm Metadata số trang và chương mục.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>text_splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50, metadata_keys=['page', 'source'])</code>
              </div>
            </div>

            <div style="border:1px solid #fde68a; border-radius:18px; padding:18px 20px; background:#fffbeb;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#d97706; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">2</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 2: Vector Embeddings &amp; Lưu trữ chỉ mục vào ChromaDB</span>
                </div>
                <button onclick="provAskDemoStep(2)" style="padding:4px 12px; border-radius:9999px; border:1px solid #d97706; background:#ffffff; color:#d97706; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#92400e; line-height:1.55; margin:0 0 10px 0;">
                Biến đổi văn bản thành vector 1536 chiều bằng mô hình <b>text-embedding-3-small</b>, xây dựng chỉ mục HNSW phục vụ tìm kiếm tương đồng Cosine.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>vector_store = Chroma.from_documents(documents=chunks, embedding=OpenAIEmbeddings(), persist_directory='./chroma_db')</code>
              </div>
            </div>

            <div style="border:1px solid #fde68a; border-radius:18px; padding:18px 20px; background:#fffbeb;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="width:24px; height:24px; border-radius:50%; background:#d97706; color:#ffffff; font-size:12px; font-weight:900; display:flex; align-items:center; justify-content:center;">3</span>
                  <span style="font-size:14px; font-weight:800; color:#0f172a;">Bước 3: Hybrid Search &amp; Generation với Trích dẫn nguồn (Exact Citations)</span>
                </div>
                <button onclick="provAskDemoStep(3)" style="padding:4px 12px; border-radius:9999px; border:1px solid #d97706; background:#ffffff; color:#d97706; font-size:11.5px; font-weight:700; cursor:pointer;">
                  💬 Hỏi AI về bước này
                </button>
              </div>
              <p style="font-size:12.5px; color:#92400e; line-height:1.55; margin:0 0 10px 0;">
                Truy xuất top 3 đoạn văn có liên quan nhất, đưa vào context prompt ép LLM chỉ trả lời dựa trên tài liệu kèm chính xác số trang. Độ trễ 1.15s.
              </p>
              <div style="background:#0f172a; color:#f8fafc; padding:12px 16px; border-radius:12px; font-family:monospace; font-size:12px; overflow-x:auto;">
                <code>QA_PROMPT = \"Context: {context} | Câu hỏi: {question} | Yêu cầu: Chỉ trả lời từ Context và trích dẫn [Trang X, Điều Y]\"</code>
              </div>
            </div>
          `;
        }
      }

      window.currentDemoCourseId = courseId;
      modal.style.display = 'flex';
    }

    function provClosePracticalDemo() {
      const modal = document.getElementById('provPracticalDemoModal');
      if (modal) modal.style.display = 'none';
      const ansBox = document.getElementById('ppdAnswerBox');
      if (ansBox) ansBox.style.display = 'none';
    }

    function provAskDemoStep(stepNum) {
      const qInput = document.getElementById('ppdQuestionInput');
      const cid = window.currentDemoCourseId || 3;
      const isFree = (cid === 1 || cid === '1' || cid === 'genai_free');
      const isPro = (cid === 5 || cid === '5' || cid === 'mlops_pro');

      if (isFree) {
        if (stepNum === 1) {
          if (qInput) qInput.value = 'Tại sao cần phân biệt System Prompt và User Prompt khi xử lý hợp đồng?';
        } else if (stepNum === 2) {
          if (qInput) qInput.value = 'Kỹ thuật Chain-of-Thought (CoT) giảm thiểu ảo giác như thế nào?';
        } else {
          if (qInput) qInput.value = 'Làm sao để xuất kết quả Markdown sang file Excel tự động mà không lỗi font?';
        }
      } else if (isPro) {
        if (stepNum === 1) {
          if (qInput) qInput.value = 'Tại sao lại dùng QLoRA 4-bit thay vì Full Fine-tuning toàn bộ mô hình?';
        } else if (stepNum === 2) {
          if (qInput) qInput.value = 'Cơ chế PagedAttention trong vLLM giúp tiết kiệm VRAM như thế nào?';
        } else {
          if (qInput) qInput.value = 'Làm thế nào Kubernetes HPA tự động scale dựa trên số lượng request AI?';
        }
      } else {
        if (stepNum === 1) {
          if (qInput) qInput.value = 'Tại sao nên chia chunk 500 ký tự và có 50 ký tự overlap?';
        } else if (stepNum === 2) {
          if (qInput) qInput.value = 'Khoảng cách Cosine khác gì so với Euclidean Distance trong Vector DB?';
        } else {
          if (qInput) qInput.value = 'Làm sao đảm bảo LLM không tự chế thông tin khi người dùng hỏi ngoài tài liệu?';
        }
      }
      provSendDemoQuestion();
    }

    function provSendDemoQuestion() {
      const qInput = document.getElementById('ppdQuestionInput');
      const ansBox = document.getElementById('ppdAnswerBox');
      if (!qInput || !ansBox) return;

      const q = qInput.value.trim();
      if (!q) return;

      ansBox.style.display = 'block';
      ansBox.innerHTML = `<strong>⏳ AI Mentor đang phân tích câu hỏi kỹ thuật:</strong> "<em>${q}</em>"...`;

      setTimeout(() => {
        let answer = '';
        if (q.includes('System Prompt') || q.includes('User Prompt')) {
          answer = '<strong>[Giải thích từ AI Mentor]:</strong> System Prompt thiết lập ranh giới hành vi và nguyên tắc bất biến cho mô hình (như: không suy đoán, chỉ kiểm tra theo luật). User Prompt chỉ chứa nội dung câu hỏi hoặc văn bản cần xử lý. Việc tách biệt giúp ngăn ngừa hiện tượng Prompt Injection (người dùng cố tình lừa AI bỏ qua nguyên tắc).';
        } else if (q.includes('Chain-of-Thought') || q.includes('CoT') || q.includes('ảo giác')) {
          answer = '<strong>[Giải thích từ AI Mentor]:</strong> Khi yêu cầu AI trả lời ngay, mô hình chỉ dự đoán token tiếp theo với xác suất cao nhất mà không kịp kiểm chứng logic. Kỹ thuật Chain-of-Thought ép mô hình sinh ra chuỗi suy luận trung gian (Intermediate Reasoning Steps), giúp tỷ lệ suy luận chính xác tăng từ 58% lên 92.4% trên các bài toán phân tích logic phức tạp.';
        } else if (q.includes('QLoRA') || q.includes('LoRA') || q.includes('Full Fine-tuning')) {
          answer = '<strong>[Giải thích từ AI Mentor]:</strong> Full Fine-tuning mô hình 8B cần ít nhất 4x A100 80GB (chi phí hàng nghìn USD). QLoRA đóng băng trọng số mô hình gốc ở định dạng 4-bit NormalFloat (NF4), chỉ huấn luyện ma trận phân rã hạng thấp (Low-Rank Adapter), giúp giảm 75% bộ nhớ GPU mà vẫn đạt 99.2% hiệu năng so với Full Fine-tune.';
        } else if (q.includes('PagedAttention') || q.includes('vLLM') || q.includes('VRAM')) {
          answer = '<strong>[Giải thích từ AI Mentor]:</strong> Trong LLM Serving truyền thống, bộ nhớ KV Cache bị phân mảnh và cấp phát dư thừa tới 60-80%. PagedAttention lấy cảm hứng từ Phân trang bộ nhớ ảo của Hệ điều hành (OS Virtual Memory), chia KV Cache thành các khối trang bộ nhớ nhỏ, cho phép tận dụng gần như 96% VRAM và phục vụ đồng thời hàng nghìn users.';
        } else if (q.includes('chunk') || q.includes('500') || q.includes('overlap')) {
          answer = '<strong>[Giải thích từ AI Mentor]:</strong> Chunk quá lớn (ví dụ 2.000 ký tự) sẽ làm loãng ngữ nghĩa của vector embedding. Chunk quá nhỏ (100 ký tự) sẽ làm mất ngữ cảnh của câu văn. 500 ký tự là kích thước tối ưu cho đoạn văn bản tiếng Việt. 50 ký tự overlap bảo đảm câu văn ở ranh giới giữa 2 chunk không bị đứt đoạn ý nghĩa.';
        } else if (q.includes('Cosine') || q.includes('Euclidean')) {
          answer = '<strong>[Giải thích từ AI Mentor]:</strong> Khoảng cách Euclid đo độ dài tuyệt đối giữa 2 điểm, phụ thuộc vào độ dài văn bản. Khoảng cách Cosine chỉ đo góc giữa 2 vector trong không gian đa chiều, bất kể văn bản ngắn hay dài thì 2 câu cùng ý nghĩa vẫn có góc Cosine nhỏ (Cosine similarity gần bằng 1). Do đó Cosine là chuẩn vàng cho RAG.';
        } else {
          answer = `<strong>[Giải thích từ AI Mentor]:</strong> Câu hỏi rất sâu sắc! Trong kiến trúc hệ thống AI doanh nghiệp thực tế, giải pháp luôn cần sự kết hợp giữa mô hình tự động, bộ kiểm thử tự động (Unit Test / Ragas), và cơ chế Human-in-the-loop đối với các quyết định kinh doanh hoặc pháp lý quan trọng.`;
        }
        ansBox.innerHTML = answer;
      }, 350);
    }

    
    // ══════════════════════════════════════════════════════════════════
    // PHÒNG HỌC TRỰC TUYẾN & LÀM LAB TƯƠNG TÁC (CLASSROOM LMS STUDIO)
    // ══════════════════════════════════════════════════════════════════
    let currentClmCourseKey = 'genai_free';
    let currentClmModIdx = 0;
    let currentClmLessonIdx = 0;
    let clmVideoPlaying = false;
    let clmVideoInterval = null;

    // Bộ câu hỏi Quiz mẫu cho từng khóa học
    const CLM_QUIZ_DATA = {
      'genai_free': [
        {
          q: 'Kỹ thuật Chain-of-Thought (CoT) trong Prompting giải quyết vấn đề gì cốt tử?',
          options: [
            'A. Tăng tốc độ sinh token của mô hình lên gấp 10 lần',
            'B. Ép mô hình sinh chuỗi suy luận trung gian trước khi kết luận, giảm ảo giác logic',
            'C. Tự động dịch văn bản sang 100 ngôn ngữ',
            'D. Xóa bỏ hoàn toàn chi phí bản quyền API'
          ],
          correct: 1,
          explain: 'Chính xác! Chain-of-Thought ép LLM không đoán mò kết quả ngay mà phải suy luận từng bước (Intermediate Reasoning), nâng tỷ lệ chính xác từ 58% lên 92.4% trên các bài toán logic phức tạp.'
        },
        {
          q: 'Cấu trúc Prompt chuẩn 5 thành phần KHÔNG bao gồm yếu tố nào sau đây?',
          options: [
            'A. Role (Vai trò chuyên gia)',
            'B. Constraints (Ranh giới & Điều kiện ràng buộc)',
            'C. Source Code của thuật toán Attention bên trong GPU',
            'D. Output Format (Định dạng kết quả trả về)'
          ],
          correct: 2,
          explain: 'Đúng! Cấu trúc 5 thành phần bao gồm: Role, Task, Context, Constraints và Output Format. Học viên không cần biết Source Code nội bộ của GPU.'
        },
        {
          q: 'Khi phân tích hợp đồng bằng AI, nguyên tắc quan trọng nhất trong System Prompt là gì?',
          options: [
            'A. Cho phép AI tự suy diễn các điều khoản còn thiếu',
            'B. Cấm AI tự giả định, chỉ trích dẫn trực tiếp Điều khoản và Số tiền có trong văn bản',
            'C. Yêu cầu AI viết thơ ca ngợi đối tác',
            'D. Luôn chọn mức phạt tối đa bất kể điều khoản'
          ],
          correct: 1,
          explain: 'Chính xác! Trong nghiệp vụ pháp lý doanh nghiệp, nguyên tắc cấm suy diễn (No Assumption) và bắt buộc trích dẫn nguồn (Exact Citation) là bắt buộc để tránh rủi ro pháp lý.'
        }
      ],
      'rag_practice': [
        {
          q: 'Tại sao cần áp dụng kỹ thuật Overlap (ví dụ 50 ký tự) khi Semantic Chunking tài liệu?',
          options: [
            'A. Để làm tăng kích thước file database kiếm thêm dung lượng lưu trữ',
            'B. Đảm bảo câu văn ở ranh giới giữa 2 chunk không bị cắt đứt ngữ nghĩa',
            'C. Để làm chậm tốc độ vector search',
            'D. Không có tác dụng gì, chỉ là thói quen lập trình'
          ],
          correct: 1,
          explain: 'Rất chính xác! Nếu cắt ngang một câu ở cuối chunk 1, phần ngữ nghĩa còn lại ở chunk 2 sẽ bị mất ngữ cảnh. 50 ký tự overlap giữ trọn vẹn ngữ nghĩa câu văn.'
        },
        {
          q: 'Khoảng cách Cosine (Cosine Distance) trong Vector Database đo lường yếu tố nào?',
          options: [
            'A. Độ dài tuyệt đối của đoạn văn bản tính bằng số từ',
            'B. Góc giữa 2 vector trong không gian đa chiều, phản ánh sự tương đồng ngữ nghĩa',
            'C. Số lượng bảng biểu có trong tài liệu PDF',
            'D. Địa chỉ IP của máy chủ ChromaDB'
          ],
          correct: 1,
          explain: 'Chính xác! Cosine Similarity chỉ đo góc giữa 2 vector (từ -1 đến 1). Bất kể văn bản dài hay ngắn, nếu cùng ý nghĩa thì góc giữa chúng rất nhỏ (Cosine similarity gần bằng 1).'
        },
        {
          q: 'Trong hệ thống RAG doanh nghiệp, vai trò chính của Re-ranker (như Cohere Re-rank) là gì?',
          options: [
            'A. Sắp xếp lại thứ tự ưu tiên của top chunks được truy xuất trước khi đưa vào LLM Context',
            'B. Xóa bỏ database để giải phóng RAM',
            'C. Mã hóa mật khẩu người dùng',
            'D. Tự động thanh toán hóa đơn thẻ tín dụng'
          ],
          correct: 0,
          explain: 'Đúng! Dense Retrieval ban đầu lấy ra top 20 chunks tương đồng, sau đó Cross-Encoder Re-ranker tính điểm tương quan sâu để chọn ra top 3 chunks đắt giá nhất nạp vào Prompt.'
        }
      ],
      'mlops_pro': [
        {
          q: 'Cơ chế PagedAttention trong vLLM lấy cảm hứng từ nguyên lý nào của Hệ điều hành?',
          options: [
            'A. Phân trang bộ nhớ ảo (Virtual Memory Paging)',
            'B. Quản lý tiến trình CPU Scheduler',
            'C. Hệ thống file NTFS',
            'D. Giao thức mạng TCP/IP'
          ],
          correct: 0,
          explain: 'Chính xác! PagedAttention chia bộ nhớ KV Cache thành các khối trang nhớ nhỏ không liên tục (Non-contiguous memory blocks), loại bỏ 100% hiện tượng phân mảnh VRAM và tăng throughput lên 4 lần.'
        },
        {
          q: 'Kỹ thuật QLoRA 4-bit (NF4) cho phép huấn luyện mô hình 8B trên phần cứng nào?',
          options: [
            'A. Cần siêu máy tính với 64 cụm H100',
            'B. Chỉ cần 1 GPU đơn lẻ 24GB VRAM (như RTX 3090, 4090 hoặc NVIDIA A10G)',
            'C. Không cần GPU, chỉ chạy trên thẻ nhớ microSD',
            'D. Bắt buộc phải có CPU Quantum'
          ],
          correct: 1,
          explain: 'Rất chính xác! QLoRA định lượng trọng số gốc về 4-bit NF4, chỉ cập nhật ma trận Adapter nhỏ (Low-Rank Adapters), đưa yêu cầu VRAM từ 80GB xuống còn ~16GB-20GB.'
        },
        {
          q: 'Khi triển khai mô hình AI trên Kubernetes (K8s), chỉ số nào phù hợp nhất để kích hoạt Autoscaling (HPA)?',
          options: [
            'A. Tỷ lệ sử dụng GPU VRAM và Số lượng Request đồng thời trong hàng đợi (Queue Length)',
            'B. Dung lượng ổ đĩa SSD còn trống',
            'C. Tốc độ quạt tản nhiệt của máy chủ',
            'D. Giờ hành chính của nhân viên'
          ],
          correct: 0,
          explain: 'Chính xác! Với hệ thống AI Serving, CPU truyền thống không phản ánh đúng tải. HPA cần scale dựa trên GPU Duty Cycle và Queue Depth để tránh tăng P99 Latency.'
        }
      ]
    };

