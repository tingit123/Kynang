    let _u438ProfileState = { full: 0, t1: 0, t2: 0, t3: 0, bound: false };

    function initProfileU438Button(resetLabel) {
      const root = document.getElementById('profileSaveU438');
      if (!root) return null;
      const b = root.querySelector('.u438-b');
      const lbl = root.querySelector('.u438-l');
      const live = root.querySelector('.u438-live');
      if (!b || !lbl) return null;

      if (resetLabel) {
        clearTimeout(_u438ProfileState.t1);
        clearTimeout(_u438ProfileState.t2);
        clearTimeout(_u438ProfileState.t3);
        lbl.textContent = 'Lưu Thay Đổi';
        b.dataset.s = 'idle';
        b.classList.remove('is-down', 'is-grow');
        b.removeAttribute('aria-busy');
        b.removeAttribute('aria-disabled');
        if (live) live.textContent = '';
      }

      function measure() {
        if (b.dataset.s !== 'idle') return;
        b.style.setProperty('--w', 'auto');
        const scale = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1;
        const w = lbl.getBoundingClientRect().width / scale;
        if (!w) { _u438ProfileState.full = 0; return; }
        _u438ProfileState.full = Math.ceil(w);
        b.style.setProperty('--w', _u438ProfileState.full + 'px');
      }

      if (!_u438ProfileState.bound) {
        _u438ProfileState.bound = true;
        b.addEventListener('pointerdown', (e) => {
          if (e.button === 0 && b.dataset.s === 'idle') b.classList.add('is-down');
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => {
          b.addEventListener(ev, () => b.classList.remove('is-down'));
        });
        const modal = document.getElementById('profileModal');
        if (modal) {
          modal.querySelectorAll('input, textarea').forEach((inp) => {
            inp.addEventListener('input', () => {
              if (b.dataset.s === 'idle' && lbl.textContent !== 'Lưu Thay Đổi') {
                lbl.textContent = 'Lưu Thay Đổi';
                measure();
              }
            });
          });
        }
      }

      requestAnimationFrame(measure);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => { if (root.isConnected) measure(); });
      }
      return { root, b, lbl, live, measure };
    }

    function openProfileModal() {
      const modal = document.getElementById('profileModal');
      if (!modal) return;
      document.getElementById('profileFullName').value = currentUser.full_name || '';
      document.getElementById('profileEmail').value = currentUser.email || '';
      document.getElementById('profilePhone').value = currentUser.phone || '';

      const compGroup = document.getElementById('profileCompanyGroup');
      const compDescGroup = document.getElementById('profileCompanyDescGroup');
      if (currentUser.role === 'employer') {
        if (compGroup) compGroup.style.display = 'block';
        if (compDescGroup) compDescGroup.style.display = 'block';
        document.getElementById('profileCompanyName').value = currentUser.company_name || '';
        document.getElementById('profileCompanyDesc').value = currentUser.company_description || '';
      } else {
        if (compGroup) compGroup.style.display = 'none';
        if (compDescGroup) compDescGroup.style.display = 'none';
      }
      modal.classList.add('open');
      initProfileU438Button(true);
      const menu = document.getElementById('userDropdownMenu');
      if (menu) menu.classList.remove('show');
    }

    function closeProfileModal() {
      const modal = document.getElementById('profileModal');
      if (modal) modal.classList.remove('open');
      clearTimeout(_u438ProfileState.t1);
      clearTimeout(_u438ProfileState.t2);
      clearTimeout(_u438ProfileState.t3);
    }

    async function saveProfileChanges() {
      const ctrl = initProfileU438Button(false);
      const b = ctrl?.b;
      const lbl = ctrl?.lbl;
      const live = ctrl?.live;
      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (b) {
        if (b.dataset.s !== 'idle') return;
        if (!_u438ProfileState.full && ctrl.measure) ctrl.measure();
        b.classList.remove('is-down', 'is-grow');
        b.dataset.s = 'busy';
        b.setAttribute('aria-busy', 'true');
        b.setAttribute('aria-disabled', 'true');
        b.style.setProperty('--w', '48px');
        if (live) live.textContent = 'Đang lưu';
      }

      const started = performance.now();
      const payload = {
        full_name: document.getElementById('profileFullName').value.trim(),
        phone: document.getElementById('profilePhone').value.trim()
      };
      if (currentUser.role === 'employer') {
        payload.company_name = document.getElementById('profileCompanyName').value.trim();
        payload.company_description = document.getElementById('profileCompanyDesc').value.trim();
      }

      let updatedFromApi = false;
      try {
        const res = await fetch(`${API_BASE}/api/auth/profile`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          Object.assign(currentUser, await res.json());
          currentUser.display_name = currentUser.full_name;
          updatedFromApi = true;
        }
      } catch(e) {}

      if (!updatedFromApi) {
        currentUser.full_name = payload.full_name || currentUser.full_name;
        if (payload.company_name) currentUser.company_name = payload.company_name;
      }
      localStorage.setItem('current_user', JSON.stringify(currentUser));
      updateUserUI();

      const minSpin = rm ? 350 : 1200;
      const waitMs = Math.max(0, minSpin - (performance.now() - started));

      clearTimeout(_u438ProfileState.t1);
      clearTimeout(_u438ProfileState.t2);
      clearTimeout(_u438ProfileState.t3);

      _u438ProfileState.t1 = setTimeout(() => {
        if (!b || !b.isConnected) return;
        b.dataset.s = 'ok';
        b.removeAttribute('aria-busy');
        if (live) live.textContent = 'Đã lưu';

        _u438ProfileState.t2 = setTimeout(() => {
          if (!b.isConnected) return;
          b.classList.add('is-grow');
          b.dataset.s = 'idle';
          b.removeAttribute('aria-disabled');
          if (lbl) {
            lbl.textContent = 'Đã lưu';
            b.style.setProperty('--w', 'auto');
            const doneW = Math.ceil(lbl.getBoundingClientRect().width) || _u438ProfileState.full;
            b.style.setProperty('--w', '48px');
            void b.offsetWidth;
            b.style.setProperty('--w', doneW + 'px');
          } else {
            b.style.setProperty('--w', _u438ProfileState.full + 'px');
          }

          _u438ProfileState.t3 = setTimeout(() => {
            if (b.isConnected) b.classList.remove('is-grow');
          }, rm ? 0 : 700);
        }, rm ? 600 : 1000);
      }, waitMs);
    }

    function openChangePasswordModal() {
      const modal = document.getElementById('changePasswordModal');
      if (!modal) return;
      document.getElementById('pwdCurrent').value = '';
      document.getElementById('pwdNew').value = '';
      document.getElementById('pwdConfirm').value = '';
      modal.classList.add('open');
      const menu = document.getElementById('userDropdownMenu');
      if (menu) menu.classList.remove('show');
    }

    function closeChangePasswordModal() {
      const modal = document.getElementById('changePasswordModal');
      if (modal) modal.classList.remove('open');
    }

    function submitChangePassword() {
      alert('Đổi mật khẩu chưa khả dụng vì máy chủ chưa có API cho chức năng này.');
    }

    function switchAuthTab(tab) {
      const loginTab = document.getElementById('authLoginTab');
      const regTab = document.getElementById('authRegisterTab');
      const loginBtn = document.getElementById('authTabLoginBtn');
      const regBtn = document.getElementById('authTabRegisterBtn');

      if (tab === 'register') {
        if (loginTab) loginTab.style.display = 'none';
        if (regTab) regTab.style.display = 'block';
        if (loginBtn) loginBtn.classList.remove('active');
        if (regBtn) regBtn.classList.add('active');
      } else {
        if (loginTab) loginTab.style.display = 'block';
        if (regTab) regTab.style.display = 'none';
        if (loginBtn) loginBtn.classList.add('active');
        if (regBtn) regBtn.classList.remove('active');
      }
    }

    function openHalloweenAuthModal(tab = 'login', role = '') {
      const halloweenModal = document.getElementById('halloweenAuthModal');
      const frame = document.getElementById('halloweenAuthFrame');
      if (halloweenModal && frame) {
        const viewParam = (tab === 'register') ? 'register' : 'login';
        const roleParam = role ? `&role=${encodeURIComponent(role)}` : '';
        frame.src = `http://${location.hostname || 'localhost'}:8081/?view=${viewParam}${roleParam}&t=${Date.now()}`;
        halloweenModal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
      } else {
        switchToStandardAuthModal(tab, role);
      }
    }

    function openAuthModal(tab = 'login', role = '') {
      openHalloweenAuthModal(tab, role);
      const menu = document.getElementById('userDropdownMenu');
      if (menu) menu.classList.remove('show');
      const demoMenu = document.getElementById('demoDropdownMenu');
      if (demoMenu) demoMenu.classList.remove('show');
      const pubMenu = document.getElementById('publicUserDropdown');
      if (pubMenu) pubMenu.classList.remove('show');
      const pubDemoMenu = document.getElementById('publicDemoDropdownMenu');
      if (pubDemoMenu) pubDemoMenu.style.display = 'none';
      const pubDemoDropdown = document.getElementById('pubDemoRoleDropdown');
      if (pubDemoDropdown) pubDemoDropdown.style.display = 'none';
    }

    function closeHalloweenAuthModal() {
      const modal = document.getElementById('halloweenAuthModal');
      const frame = document.getElementById('halloweenAuthFrame');
      if (modal) modal.style.display = 'none';
      if (frame) frame.src = 'about:blank';
      document.body.style.overflow = '';
    }

    function switchToStandardAuthModal(tab = 'login', role = '') {
      closeHalloweenAuthModal();
      const modal = document.getElementById('authModal');
      if (modal) {
        if (tab === 'register') {
          switchAuthTab('register');
          if (role) {
            const regRole = document.getElementById('regRole');
            if (regRole) {
              regRole.value = role;
              toggleRegCompanyInput();
            }
          }
        } else {
          switchAuthTab('login');
        }
        modal.classList.add('open');
        modal.style.display = 'flex';
      }
      document.body.style.overflow = '';
    }

    function closeAuthModal() {
      closeHalloweenAuthModal();
      const modal = document.getElementById('authModal');
      if (modal) {
        modal.classList.remove('open');
        modal.style.display = 'none';
      }
      document.body.style.overflow = '';
    }

    // Lắng nghe sự kiện đăng nhập / đăng ký thành công từ Giao diện Halloween
    window.addEventListener('message', async (event) => {
      if (event.data && event.data.type === 'SKILLGAP_AUTH_SUCCESS') {
        closeHalloweenAuthModal();
        const authData = event.data.data || {};
        if (authData.access_token) {
          localStorage.setItem('access_token', authData.access_token);
          localStorage.setItem('token', authData.access_token);
        }
        if (authData.user) {
          currentUser = { ...authData.user, is_guest: false };
        } else if (authData.role) {
          currentUser = {
            id: authData.user_id || 1,
            user_id: authData.user_id || 1,
            email: authData.email || '',
            role: authData.role,
            full_name: authData.display_name || '',
            display_name: authData.display_name || '',
            is_verified: authData.is_verified,
            is_guest: false
          };
        }
        localStorage.setItem('current_user', JSON.stringify(currentUser));
        updateUserUI();
        applyRoleGuards();

        const userRole = String(currentUser.role || 'worker').toLowerCase().trim().replace('userrole.', '');
        if (userRole === 'admin') {
          navigate('/admin/dashboard');
        } else if (userRole === 'employer') {
          navigate('/employer/dashboard');
        } else if (userRole === 'course_provider' || userRole === 'provider') {
          navigate('/provider/gap-analytics');
        } else {
          navigate('/');
        }
      } else if (event.data && event.data.type === 'CLOSE_HALLOWEEN_MODAL') {
        closeHalloweenAuthModal();
      }
    });

    function toggleRegCompanyInput() {
      const role = document.getElementById('regRole').value;
      const compGroup = document.getElementById('regCompanyGroup');
      const compLabel = document.getElementById('regCompanyLabel');
      const compInput = document.getElementById('regCompanyName');
      const phoneGroup = document.getElementById('regPhoneGroup');
      const webGroup = document.getElementById('regWebsiteGroup');

      if (role === 'employer') {
        if (compGroup) compGroup.style.display = 'block';
        if (compLabel) compLabel.textContent = 'Tên Công ty / Doanh nghiệp';
        if (compInput) compInput.placeholder = 'VD: Công ty TNHH ABC Cần Thơ';
        if (phoneGroup) phoneGroup.style.display = 'block';
        if (webGroup) webGroup.style.display = 'none';
      } else if (role === 'provider' || role === 'course_provider') {
        if (compGroup) compGroup.style.display = 'block';
        if (compLabel) compLabel.textContent = 'Tên Trung tâm / Đơn vị đào tạo';
        if (compInput) compInput.placeholder = 'VD: Học viện Đào tạo Kỹ năng Mekong';
        if (phoneGroup) phoneGroup.style.display = 'none';
        if (webGroup) webGroup.style.display = 'block';
      } else {
        if (compGroup) compGroup.style.display = 'none';
        if (phoneGroup) phoneGroup.style.display = 'none';
        if (webGroup) webGroup.style.display = 'none';
      }
    }

    async function quickLoginRole(role) {
      if (role === 'worker') role = 'candidate';
      if (role === 'employer') {
        if (window.employerDemoLoginPending) return;
        window.employerDemoLoginPending = true;
        const buttons = [...document.querySelectorAll('[onclick="quickLoginRole(\'employer\')"]')];
        const labels = buttons.map(button => button.textContent);
        buttons.forEach(button => { button.disabled = true; button.textContent = 'Đang đăng nhập…'; });
        let errorBox = document.getElementById('employerDemoLoginError');
        if (errorBox) errorBox.remove();
        try {
          const response = await fetch(`${API_BASE}/api/auth/demo/employer`, {method:'POST', credentials:'include'});
          const data = await response.json();
          if (!response.ok) throw new Error(data.detail || 'Không thể đăng nhập employer demo.');
          if (!data.access_token || data.role !== 'employer' || !data.user) throw new Error('Phiên employer chưa hợp lệ.');
          localStorage.setItem('access_token', data.access_token);
          localStorage.setItem('token', data.access_token);
          currentUser = {...data.user, is_guest:false};
          localStorage.setItem('current_user', JSON.stringify(currentUser));
          updateUserUI(); applyRoleGuards(); closeAuthModal();
          document.getElementById('demoDropdownMenu')?.classList.remove('show');
          const publicMenu = document.getElementById('publicDemoDropdownMenu');
          if (publicMenu) publicMenu.style.display = 'none';
          navigate('/employer/candidates');
        } catch (error) {
          switchToStandardAuthModal('login', 'employer');
          errorBox = document.createElement('p'); errorBox.id = 'employerDemoLoginError';
          errorBox.setAttribute('role', 'alert'); errorBox.style.color = '#b91c1c';
          errorBox.style.marginTop = '12px'; errorBox.textContent = error.message;
          document.getElementById('authLoginTab').appendChild(errorBox);
        } finally {
          window.employerDemoLoginPending = false;
          buttons.forEach((button,index) => { button.disabled = false; button.textContent = labels[index]; });
        }
        return;
      }
      const demoAccounts = {
        admin: { email: 'admin@skillgap.com', password: 'admin123' },
        employer: { email: 'employer_test@skillgap.com', password: '123456' },
        candidate: { email: 'candidate_test@skillgap.com', password: '123456' },
        provider: { email: 'provider_test@skillgap.com', password: '123456' }
      };

      const profiles = {
        admin: { id: 1, username: 'admin', full_name: 'Admin Tổng', role: 'admin', email: 'admin@skillgap.com', is_guest: false },
        employer: { id: 14, username: 'employer_test', full_name: 'Doanh Nghiệp Mẫu', role: 'employer', email: 'employer_test@skillgap.com', company_name: 'Mekong Tech', is_guest: false },
        candidate: { id: 13, username: 'candidate_test', full_name: 'Sinh Viên Mẫu', role: 'candidate', email: 'candidate_test@skillgap.com', is_guest: false },
        provider: { id: 15, username: 'provider_test', full_name: 'Trung Tâm Đào Tạo Mẫu', company_name: 'Mekong Skills', role: 'provider', email: 'provider_test@skillgap.com', is_guest: false }
      };

      const target = demoAccounts[role] || demoAccounts.admin;
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(target)
        });
        if (res.ok) {
          const data = await res.json();
          if (data.access_token) {
            localStorage.setItem('access_token', data.access_token);
            localStorage.setItem('token', data.access_token);
          }
          if (data.user) {
            currentUser = { ...data.user, is_guest: false };
            localStorage.setItem('current_user', JSON.stringify(currentUser));
          }
        } else {
          currentUser = profiles[role] || profiles.admin;
          localStorage.setItem('current_user', JSON.stringify(currentUser));
        }
      } catch (err) {
        console.warn('Quick login API fallback:', err);
        currentUser = profiles[role] || profiles.admin;
        localStorage.setItem('current_user', JSON.stringify(currentUser));
      }

      updateUserUI();
      applyRoleGuards();
      const demoMenu = document.getElementById('demoDropdownMenu');
      if (demoMenu) demoMenu.classList.remove('show');
      const pubDemoMenu = document.getElementById('publicDemoDropdownMenu');
      if (pubDemoMenu) pubDemoMenu.style.display = 'none';
      closeAuthModal();

      const userRole = String(currentUser.role || 'worker').toLowerCase().trim().replace('userrole.', '');
      if (userRole === 'admin') {
        navigate('/admin/dashboard');
      } else if (userRole === 'employer') {
        navigate('/employer/dashboard');
      } else if (userRole === 'provider' || userRole === 'course_provider') {
        navigate('/provider/gap-analytics');
      } else {
        navigate('/');
      }
    }

    async function submitRegister() {
      const fullName = document.getElementById('regFullName').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const password = document.getElementById('regPassword').value;
      const role = document.getElementById('regRole').value;
      const companyName = document.getElementById('regCompanyName') ? document.getElementById('regCompanyName').value.trim() : '';
      const phone = document.getElementById('regPhone') ? document.getElementById('regPhone').value.trim() : '';
      const website = document.getElementById('regWebsite') ? document.getElementById('regWebsite').value.trim() : '';

      if (!fullName) {
        alert('Vui lòng nhập họ và tên.');
        return;
      }
      if (!email || !email.includes('@')) {
        alert('Vui lòng nhập địa chỉ email hợp lệ.');
        return;
      }
      if (!password || password.length < 8) {
        alert('Mật khẩu phải có ít nhất 8 ký tự.');
        return;
      }

      let backendRole = role;
      if (role === 'candidate') backendRole = 'worker';
      if (role === 'provider') backendRole = 'course_provider';

      const payload = {
        full_name: fullName,
        email: email,
        password: password,
        role: backendRole,
        company_name: (role === 'employer') ? companyName : undefined,
        contact_name: (role === 'employer') ? fullName : undefined,
        phone: (role === 'employer') ? phone : undefined,
        provider_name: (role === 'provider' || role === 'course_provider') ? (companyName || fullName) : undefined,
        website: (role === 'provider' || role === 'course_provider') ? website : undefined
      };

      try {
        const res = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          alert('🎉 Đăng ký tài khoản thành công! Đang tự động đăng nhập...');
          // Tự động đăng nhập
          try {
            const loginRes = await fetch(`${API_BASE}/api/auth/login`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: email, password: password })
            });
            if (loginRes.ok) {
              const data = await loginRes.json();
              if (data.access_token) {
                localStorage.setItem('access_token', data.access_token);
                localStorage.setItem('token', data.access_token);
              }
              if (data.user) {
                currentUser = { ...data.user, is_guest: false };
              } else {
                currentUser = {
                  id: data.user_id || 1,
                  user_id: data.user_id || 1,
                  email: data.email || email,
                  role: data.role || role,
                  full_name: data.display_name || fullName,
                  display_name: data.display_name || fullName,
                  is_verified: data.is_verified,
                  is_guest: false
                };
              }
              localStorage.setItem('current_user', JSON.stringify(currentUser));
              updateUserUI();
              applyRoleGuards();
              closeAuthModal();
              alert(`Chào mừng ${currentUser.full_name || currentUser.display_name}! Bạn đã đăng nhập thành công.`);

              const userRole = String(currentUser.role || 'candidate').toLowerCase().trim().replace('userrole.', '');
              if (userRole === 'admin') {
                navigate('/admin/dashboard');
              } else if (userRole === 'employer') {
                navigate('/employer/dashboard');
              } else if (userRole === 'provider' || userRole === 'course_provider') {
                navigate('/provider/gap-analytics');
              } else {
                navigate('/');
              }
              return;
            }
          } catch (autoErr) {
            console.warn('Auto login after register failed:', autoErr);
          }
          switchAuthTab('login');
          document.getElementById('authUsername').value = email;
          document.getElementById('authPassword').value = '';
          return;
        } else {
          const err = await res.json().catch(() => ({}));
          alert(err.detail || 'Đăng ký không thành công. Email này có thể đã được sử dụng.');
          return;
        }
      } catch (e) {
        console.error('Register error:', e);
        alert('Lỗi kết nối máy chủ đăng ký: ' + (e.message || e));
      }
    }

    async function submitLogin() {
      const u = document.getElementById('authUsername').value.trim();
      const p = document.getElementById('authPassword').value;
      if (!u || !p) {
        alert('Vui lòng nhập tên đăng nhập hoặc email và mật khẩu.');
        return;
      }
      try {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: u, password: p })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.access_token) {
            localStorage.setItem('access_token', data.access_token);
            localStorage.setItem('token', data.access_token);
          }
          if (data.user) {
            currentUser = { ...data.user, is_guest: false };
          } else {
            currentUser = {
              id: data.user_id || 1,
              user_id: data.user_id || 1,
              email: data.email || u,
              role: data.role || 'candidate',
              full_name: data.display_name || u,
              display_name: data.display_name || u,
              is_verified: data.is_verified,
              is_guest: false
            };
          }
          localStorage.setItem('current_user', JSON.stringify(currentUser));
          updateUserUI();
          applyRoleGuards();
          closeAuthModal();
          alert(`Đăng nhập thành công! Xin chào ${currentUser.full_name || currentUser.username || currentUser.display_name}`);

          const userRole = String(currentUser.role || 'candidate').toLowerCase().trim().replace('userrole.', '');
          if (userRole === 'admin') {
            navigate('/admin/dashboard');
          } else if (userRole === 'employer') {
            navigate('/employer/dashboard');
          } else if (userRole === 'provider' || userRole === 'course_provider') {
            navigate('/provider/gap-analytics');
          } else {
            navigate('/');
          }
          return;
        } else {
          const err = await res.json().catch(() => ({}));
          alert(err.detail || 'Sai tên đăng nhập hoặc mật khẩu.');
          return;
        }
      } catch (e) {
        console.error('Login error:', e);
        alert('Lỗi kết nối máy chủ auth: ' + (e.message || e));
      }
    }

    window.addEventListener('DOMContentLoaded', async () => {
      initRecommend();
      fetchLiveDBData();
      await initAuth();
      handleRouting();
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      if (typeof initU430RoleSelectors === 'function') initU430RoleSelectors();
      if (typeof updateAppliedCountBadge === 'function') updateAppliedCountBadge();
      if (typeof updateSavedJobsBadges === 'function') updateSavedJobsBadges();
      if (typeof updateNotificationBadges === 'function') updateNotificationBadges();
    });

    window.addEventListener('popstate', () => handleRouting());
    window.addEventListener('hashchange', () => handleRouting());


    // ══════════════════════════════════════════════════════
    //  CV ANALYZER (GEMINI AI + ESCO ROADMAP)
    // ══════════════════════════════════════════════════════
    let currentCvFile = null;

