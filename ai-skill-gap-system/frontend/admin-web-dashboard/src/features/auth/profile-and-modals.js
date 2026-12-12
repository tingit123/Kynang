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
        full_name: document.getElementById('profileFullName').value.trim()
      };
      if (!payload.full_name) {
        if (b) { b.dataset.s = 'idle'; b.removeAttribute('aria-busy'); b.removeAttribute('aria-disabled'); b.style.setProperty('--w', _u438ProfileState.full + 'px'); }
        alert('Vui lòng nhập họ và tên.');
        return;
      }
      if (currentUser.role === 'employer') {
        const phoneVal = (document.getElementById('profilePhone')?.value || '').trim();
        payload.company_name = document.getElementById('profileCompanyName').value.trim();
        payload.company_description = document.getElementById('profileCompanyDesc').value.trim();
        if (phoneVal) payload.company_phone = phoneVal;
      }

      let updatedFromApi = false;
      let apiErrorMsg = '';
      try {
        const res = await fetch(`${API_BASE}/api/auth/profile`, {
          method: 'PUT',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          Object.assign(currentUser, data);
          currentUser.display_name = currentUser.full_name;
          updatedFromApi = true;
        } else {
          apiErrorMsg = typeof data?.detail === 'string'
            ? data.detail
            : (Array.isArray(data?.detail) && data.detail[0]?.msg ? data.detail[0].msg : `Không thể lưu hồ sơ (HTTP ${res.status}).`);
        }
      } catch(e) {
        apiErrorMsg = 'Không thể kết nối máy chủ để lưu hồ sơ.';
      }

      if (!updatedFromApi) {
        if (b) {
          b.dataset.s = 'idle';
          b.removeAttribute('aria-busy');
          b.removeAttribute('aria-disabled');
          b.style.setProperty('--w', _u438ProfileState.full + 'px');
          if (live) live.textContent = 'Lưu thất bại';
        }
        alert(apiErrorMsg || 'Lưu hồ sơ thất bại. Vui lòng thử lại.');
        return;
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

    async function submitChangePassword() {
      const current_password = (document.getElementById('pwdCurrent')?.value || '').trim();
      const new_password = (document.getElementById('pwdNew')?.value || '').trim();
      const confirm_password = (document.getElementById('pwdConfirm')?.value || '').trim();

      if (!current_password || !new_password || !confirm_password) {
        alert('Vui lòng nhập đầy đủ mật khẩu hiện tại, mật khẩu mới và xác nhận mật khẩu.');
        return;
      }
      if (new_password.length < 8) {
        alert('Mật khẩu mới phải có ít nhất 8 ký tự.');
        return;
      }
      if (new_password !== confirm_password) {
        alert('Mật khẩu mới và xác nhận mật khẩu không khớp.');
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/api/auth/change-password`, {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: JSON.stringify({ current_password, new_password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = typeof data?.detail === 'string'
            ? data.detail
            : (Array.isArray(data?.detail) && data.detail[0]?.msg ? data.detail[0].msg : `Đổi mật khẩu thất bại (HTTP ${res.status}).`);
          alert(msg);
          return;
        }
        alert(data.message || 'Đổi mật khẩu thành công!');
        closeChangePasswordModal();
      } catch (err) {
        alert('Không thể kết nối máy chủ để đổi mật khẩu.');
      }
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
      if (halloweenModal) {
        const viewParam = (tab === 'register') ? 'register' : 'login';
        const roleParam = role ? `&role=${encodeURIComponent(role)}` : '';
        const authBase = (typeof window.getAuthUrl === 'function') ? window.getAuthUrl() : '/auth';
        const targetUrl = `${authBase}/?view=${viewParam}${roleParam}&t=${Date.now()}`;

        // Tạo mới iframe thay vì đổi frame.src trên iframe đã gắn DOM để KHÔNG chèn rác vào lịch sử nút Back của trình duyệt
        const oldFrame = document.getElementById('halloweenAuthFrame');
        if (oldFrame) oldFrame.remove();
        const newFrame = document.createElement('iframe');
        newFrame.id = 'halloweenAuthFrame';
        newFrame.style.cssText = 'width:100vw;height:100vh;border:none;display:block';
        newFrame.src = targetUrl;
        newFrame.addEventListener('load', () => {
          try {
            if (halloweenModal.style.display === 'flex' && newFrame.contentWindow && newFrame.contentWindow.location.href === 'about:blank') {
              closeHalloweenAuthModal();
            }
          } catch (_) {}
        });
        halloweenModal.appendChild(newFrame);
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
      if (frame) frame.remove();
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

    // Lắng nghe sự kiện đăng nhập / đăng ký thành công từ Giao diện Halloween (kiểm tra chặt origin + source)
    window.addEventListener('message', async (event) => {
      const expectedOrigin = (typeof window.getAllowedAuthOrigin === 'function')
        ? window.getAllowedAuthOrigin()
        : window.location.origin;
      const frame = document.getElementById('halloweenAuthFrame');
      if (event.origin !== expectedOrigin) return;
      if (frame && frame.contentWindow && event.source !== frame.contentWindow) return;
      if (event.data && event.data.type === 'SKILLGAP_AUTH_SUCCESS') {
        closeHalloweenAuthModal();
        const authData = event.data.data || {};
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
        if (compInput) compInput.placeholder = 'VD: Công ty TNHH ABC Việt Nam';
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

    function quickLoginRole(role) {
      openAuthModal('login', role === 'worker' ? 'candidate' : role);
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
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          alert('🎉 Đăng ký tài khoản thành công! Đang tự động đăng nhập...');
          // Tự động đăng nhập
          try {
            const loginRes = await fetch(`${API_BASE}/api/auth/login`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: email, password: password })
            });
            if (loginRes.ok) {
              const data = await loginRes.json();
              localStorage.removeItem('access_token');
              localStorage.removeItem('token');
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
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: u, password: p })
        });
        if (res.ok) {
          const data = await res.json();
          localStorage.removeItem('access_token');
          localStorage.removeItem('token');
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
      // Hiển thị ngay layout công khai (nếu không phải /admin hay /employer) để tránh màn hình trắng hoặc nháy Admin khi F5
      const initialRoute = (typeof getNormalizedRoute === 'function') ? getNormalizedRoute() : '/';
      const isProtectedInitial = initialRoute === '/admin' || initialRoute.startsWith('/admin/') || initialRoute === '/employer' || initialRoute.startsWith('/employer/');
      if (!isProtectedInitial && typeof handleRouting === 'function') {
        handleRouting(initialRoute, true);
      }
      fetchLiveDBData();
      await initAuth();
      handleRouting();
      if (typeof restoreRecommendationFromSession === 'function') restoreRecommendationFromSession();
      if (typeof syncCustomSelectMenus === 'function') syncCustomSelectMenus();
      if (typeof initU430RoleSelectors === 'function') initU430RoleSelectors();
      if (typeof updateAppliedCountBadge === 'function') updateAppliedCountBadge();
      if (typeof updateSavedJobsBadges === 'function') updateSavedJobsBadges();
      if (typeof updateNotificationBadges === 'function') updateNotificationBadges();
    });

    function _closeAuthModalsOnNavigation() {
      const hModal = document.getElementById('halloweenAuthModal');
      if (hModal && hModal.style.display !== 'none') closeHalloweenAuthModal();
      const stdModal = document.getElementById('authModal');
      if (stdModal && (stdModal.classList.contains('open') || stdModal.style.display === 'flex')) closeAuthModal();
    }

    window.addEventListener('popstate', () => {
      _closeAuthModalsOnNavigation();
      handleRouting();
    });
    window.addEventListener('hashchange', () => {
      _closeAuthModalsOnNavigation();
      handleRouting();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') _closeAuthModalsOnNavigation();
    });


    // ══════════════════════════════════════════════════════
    //  CV ANALYZER (GEMINI AI + ESCO ROADMAP)
    // ══════════════════════════════════════════════════════
    let currentCvFile = null;

