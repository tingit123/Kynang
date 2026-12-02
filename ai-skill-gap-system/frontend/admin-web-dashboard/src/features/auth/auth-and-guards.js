    function getAuthHeaders() {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      return headers;
    }

    async function initAuth() {
      // auth-web uses an HttpOnly cookie shared across localhost ports.
      // Keep existing Bearer compatibility, but do not require localStorage.
      try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
          credentials: 'include', headers: getAuthHeaders()
        });
        if (!res.ok) {
          if (res.status === 401) {
            localStorage.removeItem('access_token');
            localStorage.removeItem('token');
            localStorage.removeItem('current_user');
          }
          throw new Error('Cannot restore authenticated session');
        }
        const data = await res.json();
        currentUser = {
          id: data.user_id || data.id, user_id: data.user_id || data.id,
          email: data.email, role: data.role,
          full_name: data.display_name || data.full_name,
          display_name: data.display_name || data.full_name,
          is_verified: data.is_verified, is_guest: false,
          company_name: data.company_name,
          company_logo_url: data.company_logo_url,
          company_description: data.company_description,
          company_phone: data.company_phone
        };
        localStorage.setItem('current_user', JSON.stringify(currentUser));
      } catch (_) {
        currentUser = { is_guest: true, id: 0, username: 'guest', full_name: 'Khách', role: 'guest' };
      }
      updateUserUI();
      applyRoleGuards();
    }

    function updateUserUI() {
      const isGuest = !currentUser || currentUser.is_guest || currentUser.role === 'guest' || currentUser.id === 0;

      // Admin Topbar elements
      const guestArea = document.getElementById('topbarGuestArea');
      const userArea = document.getElementById('topbarUserArea');

      // Public Topbar elements (Micro-task 2.2 & 2.3)
      const pubGuestArea = document.getElementById('publicAuthGuest');
      const pubUserArea = document.getElementById('publicAuthUser');

      if (isGuest) {
        if (guestArea) guestArea.style.display = 'flex';
        if (userArea) userArea.style.display = 'none';
        if (pubGuestArea) pubGuestArea.style.display = 'flex';
        if (pubUserArea) pubUserArea.style.display = 'none';
        const recNotice = document.getElementById('recAuthNotice');
        if (recNotice) recNotice.style.display = 'block';
        const cvNotice = document.getElementById('cvAuthNotice');
        if (cvNotice) cvNotice.style.display = 'block';
      } else {
        if (guestArea) guestArea.style.display = 'none';
        if (userArea) userArea.style.display = 'flex';
        if (pubGuestArea) pubGuestArea.style.display = 'none';
        if (pubUserArea) pubUserArea.style.display = 'flex';
        const recNotice = document.getElementById('recAuthNotice');
        if (recNotice) recNotice.style.display = 'none';
        const cvNotice = document.getElementById('cvAuthNotice');
        if (cvNotice) cvNotice.style.display = 'none';

        const name = currentUser.full_name || currentUser.username || 'User';
        const initials = name.split(' ').map(p => p.charAt(0)).filter(Boolean).slice(-2).join('').toUpperCase() || 'AD';

        // 1. Admin Topbar
        const avatarEl = document.getElementById('topUserAvatar');
        const nameEl = document.getElementById('topUserName');
        const roleBadgeEl = document.getElementById('topUserRoleBadge');
        const dropdownName = document.getElementById('userDropdownName');
        const dropdownRole = document.getElementById('userDropdownRole');

        if (avatarEl) avatarEl.textContent = initials;
        if (nameEl) nameEl.textContent = name;
        // Định danh nhãn chức vụ chuẩn hóa cho 4 vai trò
        const standardRoleMap = {
          admin: '👑 Quản trị viên (Admin)',
          worker: '🎓 Người lao động (Worker)',
          candidate: '🎓 Người lao động (Worker)',
          employer: '🏢 Nhà tuyển dụng (Employer)',
          course_provider: '📚 Đơn vị đào tạo (Course Provider)',
          provider: '📚 Đơn vị đào tạo (Provider)'
        };
        const currentRole = String(currentUser.role || 'guest').toLowerCase().trim().replace('userrole.', '');
        const roleLabel = standardRoleMap[currentRole] || `Vai trò: ${currentUser.role}`;

        if (roleBadgeEl) roleBadgeEl.textContent = roleLabel;
        if (dropdownName) dropdownName.textContent = name;
        if (dropdownRole) dropdownRole.textContent = roleLabel;

        // 2. Public Topbar (Header chính của hệ thống)
        const pubAvatar = document.getElementById('publicUserAvatar');
        const pubName = document.getElementById('publicUserName');
        const pubDropdownName = document.getElementById('publicDropdownFullName');
        const pubDropdownRole = document.getElementById('publicDropdownRoleBadge');
        const pubMenuAdmin = document.getElementById('publicMenuAdminPortal');
        const pubMenuEmp = document.getElementById('publicMenuEmployerPortal');
        const pubMenuProv = document.getElementById('publicMenuProviderPortal');
        const pubMenuProfile = document.getElementById('publicMenuProfile');

        if (pubAvatar) pubAvatar.textContent = initials;
        if (pubName) pubName.textContent = name;
        if (pubDropdownName) pubDropdownName.textContent = name;
        if (pubDropdownRole) pubDropdownRole.textContent = roleLabel;

        // Bật/tắt các lối tắt theo chức vụ trong menu
        if (pubMenuAdmin) {
          pubMenuAdmin.style.display = (currentRole === 'admin') ? 'flex' : 'none';
        }
        if (pubMenuEmp) {
          pubMenuEmp.style.display = (currentRole === 'employer' || currentRole === 'admin') ? 'flex' : 'none';
        }
        if (pubMenuProv) {
          pubMenuProv.style.display = 'none';
        }
        if (pubMenuProfile) {
          pubMenuProfile.style.display = (currentRole === 'admin') ? 'none' : 'flex';
        }
      }

      candidateSavedJobIds = getSavedJobIds();
      if (typeof updateAppliedCountBadge === 'function') updateAppliedCountBadge();
      if (typeof updateSavedJobsBadges === 'function') updateSavedJobsBadges();
      if (typeof updateNotificationBadges === 'function') updateNotificationBadges();
      if (typeof renderCandidateJobs === 'function' && document.getElementById('candJobsList')) renderCandidateJobs();

      applyRoleGuards();
    }

    function applyRoleGuards() {
      const isGuest = !currentUser || currentUser.is_guest || currentUser.role === 'guest' || currentUser.id === 0;
      const userRole = String(currentUser?.role || 'guest').toLowerCase().trim().replace('userrole.', '');

      // 1. Nút "+ Đăng Tin Mới" ở Cổng Nhà Tuyển Dụng phải bị ẩn nếu role là 'candidate' HOẶC 'guest'
      const btnCreateJob = document.getElementById('btnCreateJobPosting');
      if (btnCreateJob) {
        if (isGuest || userRole === 'candidate') {
          btnCreateJob.style.display = 'none';
        } else {
          btnCreateJob.style.display = 'inline-flex';
        }
      }

      // 2. Menu "Hồ sơ của tôi" (ẩn nếu là admin hoặc guest)
      const menuMyProfile = document.getElementById('menuMyProfile');
      if (menuMyProfile) {
        if (isGuest || userRole === 'admin') {
          menuMyProfile.style.display = 'none';
        } else {
          menuMyProfile.style.display = 'flex';
        }
      }

      // 3. Phân quyền các mục trên thanh Sidebar Quản Trị theo Role
      const navWorkers = document.getElementById('nav-workers');
      const navAdmin = document.getElementById('nav-admin');
      const navEmployers = document.getElementById('nav-employers');
      const navCourses = document.getElementById('nav-courses');
      const navDashboard = document.getElementById('nav-dashboard');

      if (userRole === 'employer') {
        if (navWorkers) navWorkers.style.display = 'none';
        if (navAdmin) navAdmin.style.display = 'none';
        if (navEmployers) navEmployers.style.display = 'flex';
        if (navCourses) navCourses.style.display = 'flex';
        if (navDashboard) navDashboard.style.display = 'flex';
      } else if (userRole === 'provider') {
        if (navWorkers) navWorkers.style.display = 'none';
        if (navAdmin) navAdmin.style.display = 'none';
        if (navEmployers) navEmployers.style.display = 'none';
        if (navCourses) navCourses.style.display = 'flex';
        if (navDashboard) navDashboard.style.display = 'flex';
      } else {
        // Admin hoặc mặc định
        if (navWorkers) navWorkers.style.display = 'flex';
        if (navAdmin) navAdmin.style.display = 'flex';
        if (navEmployers) navEmployers.style.display = 'flex';
        if (navCourses) navCourses.style.display = 'flex';
        if (navDashboard) navDashboard.style.display = 'flex';
      }
    }

    function toggleUserDropdown(event) {
      if (event) event.stopPropagation();
      const menu = document.getElementById('userDropdownMenu');
      if (menu) menu.classList.toggle('show');
    }

    function toggleDemoDropdown(event) {
      if (event) event.stopPropagation();
      const menu = document.getElementById('demoDropdownMenu');
      if (menu) menu.classList.toggle('show');
    }

    // Public TopNavbar Dropdowns (Task 2)
    
    function togglePubDemoMenu(e) {
      if (e) e.stopPropagation();
      const dd = document.getElementById('pubDemoRoleDropdown');
      if (!dd) return;
      dd.style.display = (dd.style.display === 'block') ? 'none' : 'block';
    }

    function togglePubDemoUserMenu(e) {
      if (e) e.stopPropagation();
      const dd = document.getElementById('pubDemoUserRoleDropdown');
      if (!dd) return;
      dd.style.display = (dd.style.display === 'block') ? 'none' : 'block';
    }

    document.addEventListener('click', () => {
      const dd1 = document.getElementById('pubDemoRoleDropdown');
      if (dd1) dd1.style.display = 'none';
      const dd2 = document.getElementById('pubDemoUserRoleDropdown');
      if (dd2) dd2.style.display = 'none';
    });

    function togglePublicUserDropdown(event) {
      if (event) event.stopPropagation();
      const menu = document.getElementById('publicUserDropdown');
      if (menu) menu.classList.toggle('show');
      const demoMenu = document.getElementById('publicDemoDropdownMenu');
      if (demoMenu) demoMenu.style.display = 'none';
    }

    function togglePublicDemoDropdown(event) {
      if (event) event.stopPropagation();
      const demoMenu = document.getElementById('publicDemoDropdownMenu');
      if (demoMenu) {
        demoMenu.style.display = (demoMenu.style.display === 'flex') ? 'none' : 'flex';
      }
      const userMenu = document.getElementById('publicUserDropdown');
      if (userMenu) userMenu.classList.remove('show');
    }

    function handleEmployerPortalClick() {
      const isGuest = !currentUser || currentUser.is_guest || currentUser.role === 'guest' || currentUser.id === 0;
      if (isGuest) {
        openAuthModal('register', 'employer');
      } else if (currentUser.role === 'employer' || currentUser.role === 'admin') {
        navigate('/employer/dashboard');
      } else {
        alert(`Tài khoản của bạn hiện là [${currentUser.role.toUpperCase()}]. Vui lòng sử dụng tài khoản Nhà tuyển dụng để đăng tin.`);
      }
    }

    document.addEventListener('click', (e) => {
      const userMenu = document.getElementById('userDropdownMenu');
      if (userMenu && !e.target.closest('.user-chip-wrapper')) {
        userMenu.classList.remove('show');
      }
      const demoMenu = document.getElementById('demoDropdownMenu');
      if (demoMenu && !e.target.closest('.demo-selector-wrap')) {
        demoMenu.classList.remove('show');
      }
      const pubUserMenu = document.getElementById('publicUserDropdown');
      if (pubUserMenu && !e.target.closest('#publicAuthUser')) {
        pubUserMenu.classList.remove('show');
      }
      const pubDemoMenu = document.getElementById('publicDemoDropdownMenu');
      if (pubDemoMenu && !e.target.closest('.demo-selector-wrap')) {
        pubDemoMenu.style.display = 'none';
      }
    });

    async function handleLogout() {
      try {
        const apiBase = (typeof DASHBOARD_AUTH !== 'undefined' && DASHBOARD_AUTH.API_BASE) ? DASHBOARD_AUTH.API_BASE : API_BASE;
        await fetch(`${apiBase}/api/auth/logout`, {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders()
        });
      } catch (e) {
        console.warn('Logout API:', e);
      }
      localStorage.removeItem('access_token');
      localStorage.removeItem('token');
      localStorage.removeItem('current_user');
      currentUser = { is_guest: true, id: 0, username: 'guest', full_name: 'Khách', role: 'guest' };
      updateUserUI();
      applyRoleGuards();
      window.location.href = window.location.origin + '/';
    }

    // ══════════════════════════════════════════════════════════════════
    // EMPLOYER PORTAL CONTROLLER FUNCTIONS (MATCHING MOCKUP)
    // ══════════════════════════════════════════════════════════════════
    function updateEmployerPortalInfo() {
      const compName = currentUser.company_name || '';
      const contact = currentUser.full_name || '';
      const initial = compName.charAt(0).toUpperCase() || 'M';

      const dName = document.getElementById('empDashboardCompanyName');
      if (dName) dName.textContent = compName;

      const sComp = document.getElementById('empSidebarCompanyName');
      if (sComp) sComp.textContent = compName;

      const sContact = document.getElementById('empSidebarContactName');
      if (sContact) sContact.textContent = contact;

      const avatar = document.getElementById('empAvatarInitial');
      if (avatar) avatar.textContent = initial;

      // Inputs on profile tab
      const inpRep = document.getElementById('empProfileInputRepresentative');
      if (inpRep) inpRep.value = contact;

      const inpComp = document.getElementById('empProfileInputCompanyName');
      if (inpComp) inpComp.value = compName;

      const inpLogo = document.getElementById('empProfileInputLogoUrl');
      if (inpLogo) inpLogo.value = currentUser.company_logo_url || '';

      const inpCulture = document.getElementById('empProfileInputCulture');
      if (inpCulture) inpCulture.value = currentUser.company_description || '';
      const inpPhone = document.getElementById('empProfileInputPhone');
      if (inpPhone) inpPhone.value = currentUser.company_phone || '';

      empSyncProfilePreview();

      // Load jobs count into KPI
      loadEmployerPortalJobs();

      // Render dynamic KPI and recent jobs table
      setTimeout(() => {
        renderEmpDashboardKPI();
        renderEmpRecentJobsTable();
      }, 300);
    }

    function toggleEmpDemoMenu(event) {
      if (event) event.stopPropagation();
      const dd = document.getElementById('empDemoRoleDropdown');
      if (!dd) return;
      dd.style.display = dd.style.display === 'block' ? 'none' : 'block';
    }
    document.addEventListener('click', (e) => {
      const dd = document.getElementById('empDemoRoleDropdown');
      if (dd && dd.style.display === 'block' && !e.target.closest('#empDemoRoleDropdown')) {
        dd.style.display = 'none';
      }
    });

