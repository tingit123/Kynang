    function getNormalizedRoute() {
      // Prioritize hash if present (e.g. #/admin or #/jobs), otherwise pathname
      const hash = window.location.hash.replace(/^#/, '');
      if (hash) {
        return hash.startsWith('/') ? hash : '/' + hash;
      }
      return window.location.pathname || '/';
    }

    function navigate(routePath, pushState = true, triggerPageSwitch = true) {
      if (!routePath.startsWith('/')) routePath = '/' + routePath;

      if (pushState) {
        try {
          window.history.pushState({ route: routePath }, '', '#' + routePath);
        } catch(e) {
          window.location.hash = '#' + routePath;
        }
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
      handleRouting(routePath, triggerPageSwitch);
    }

    function positionPubNavUnderline(el) {
      const line = document.getElementById('pubNavUnderline');
      const nav = document.getElementById('publicNavCenter');
      if (!line || !el || !nav) return;
      const pad = 12;
      const left = el.offsetLeft + pad;
      const width = Math.max(24, el.offsetWidth - pad * 2);
      line.style.transform = `translateX(${left.toFixed(1)}px)`;
      line.style.width = `${width.toFixed(1)}px`;
    }

    function updateCandidateNavLinks(path) {
      document.querySelectorAll('.pub-nav-link').forEach(btn => {
        btn.classList.remove('active');
        btn.style.cssText = '';
      });
      let activeId = 'pubNavOverview';
      if (path === '/' || path === '' || path === '/overview' || path.includes('dashboard')) activeId = 'pubNavOverview';
      else if (path.includes('employer-ranking')) activeId = 'pubNavEmployerRanking';
      else if (path.includes('ai-diagnosis') || path.includes('recommend')) activeId = 'pubNavAi';
      else if (path.includes('cv-upload') || path.includes('cv')) activeId = 'pubNavCv';
      else if (path === '/jobs' || path.startsWith('/jobs')) activeId = 'pubNavJobs';
      else if (path.includes('explore-industries') || path.includes('industry')) activeId = 'pubNavOverview';
      else if (path.includes('courses') || path.includes('learning')) activeId = 'pubNavCourses';
      else if (path === '/notifications') activeId = 'pubNavNotifications';
      else if (path.includes('soft-skills') || path.includes('softskills')) activeId = 'pubNavSoft';

      const el = document.getElementById(activeId);
      if (el) {
        el.classList.add('active');
        requestAnimationFrame(() => positionPubNavUnderline(el));
      }
    }

    function triggerProgressExportReport() {
      const btn = document.getElementById('btnProgressExport');
      if (btn) {
        btn.classList.add('is-downloading');
        setTimeout(() => {
          btn.classList.remove('is-downloading');
          exportDashboardReport();
        }, 550);
      } else {
        exportDashboardReport();
      }
    }

    let u031CloseTimers = {};
    let u031SelectTimers = {};

    function setU031Open(box, open, focusTarget) {
      if (!box) return;
      if (box.id && u031CloseTimers[box.id]) {
        clearTimeout(u031CloseTimers[box.id]);
        delete u031CloseTimers[box.id];
      }
      const btn = box.querySelector('.u031-btn');
      const input = box.querySelector('.u031-q');
      if (open) {
        document.querySelectorAll('.u031-f.is-open').forEach(el => {
          if (el !== box) setU031Open(el, false, false);
        });
        document.querySelectorAll('.u430.is-open').forEach(el => el.classList.remove('is-open'));
        box.classList.remove('is-typing');
        if (input) {
          input.value = '';
          if (typeof box._u031Render === 'function') box._u031Render(false);
        }
        box.classList.add('is-open');
        if (btn) btn.setAttribute('aria-expanded', 'true');
        if (input) {
          input.setAttribute('aria-expanded', 'true');
          if (focusTarget) input.focus({ preventScroll: true });
        }
      } else {
        box.classList.remove('is-open', 'is-typing');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (input) input.setAttribute('aria-expanded', 'false');
        if (focusTarget && btn) btn.focus({ preventScroll: true });
      }
    }

    function initU031HoverListeners() {
      document.querySelectorAll('.u031-f').forEach(box => {
        if (box.dataset.u031HoverBound === 'true') return;
        box.dataset.u031HoverBound = 'true';
        const btn = box.querySelector('.u031-btn');
        if (btn) {
          btn.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (!box.classList.contains('is-open')) {
                setU031Open(box, true, true);
              } else if (typeof box._u031MoveAct === 'function') {
                box._u031MoveAct(e.key === 'ArrowDown' ? 1 : -1);
              }
            } else if (e.key === 'Enter' && box.classList.contains('is-open')) {
              if (typeof box._u031ChooseActive === 'function') {
                e.preventDefault();
                box._u031ChooseActive();
              }
            } else if (e.key === 'Escape' && box.classList.contains('is-open')) {
              e.preventDefault();
              e.stopPropagation();
              setU031Open(box, false, true);
            }
          });
        }
        box.addEventListener('mouseenter', () => {
          if (box.id && u031CloseTimers[box.id]) {
            clearTimeout(u031CloseTimers[box.id]);
            delete u031CloseTimers[box.id];
          }
          if (!box.classList.contains('is-open')) {
            setU031Open(box, true, false);
          }
        });
        box.addEventListener('mouseleave', () => {
          const input = box.querySelector('.u031-q');
          if (input && document.activeElement === input) return;
          u031CloseTimers[box.id] = setTimeout(() => {
            setU031Open(box, false, false);
            delete u031CloseTimers[box.id];
          }, 260);
        });
        box.addEventListener('focusout', (e) => {
          if (box.classList.contains('is-open') && e.relatedTarget && !box.contains(e.relatedTarget)) {
            setU031Open(box, false, false);
          }
        });
      });
    }

    if (!window._u031GlobalClickBound) {
      window._u031GlobalClickBound = true;
      document.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.u031-f')) {
          document.querySelectorAll('.u031-f.is-open').forEach(el => {
            setU031Open(el, false, false);
          });
        }
      });
    }

    function toggleCustomListbox(boxId) {
      const box = document.getElementById(boxId);
      if (!box) return;
      const isOpen = box.classList.contains('is-open');
      setU031Open(box, !isOpen, true);
    }

    function escHtmlU(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function ensureCustomListboxForSelect(selectId) {
      const sel = document.getElementById(selectId);
      if (!sel || sel.closest('.u031-f')) return;
      const boxId = 'u031_box_' + selectId;
      const menuId = 'u031_menu_' + selectId;
      const labelId = 'u031_lbl_' + selectId;
      const wrap = document.createElement('div');
      wrap.className = 'u031-f';
      wrap.id = boxId;
      sel.parentNode.insertBefore(wrap, sel);
      sel.style.display = 'none';
      wrap.appendChild(sel);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'u031-btn';
      btn.setAttribute('aria-haspopup', 'listbox');
      btn.setAttribute('aria-expanded', 'false');
      btn.onclick = () => toggleCustomListbox(boxId);
      btn.innerHTML = `<span id="${labelId}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span><svg class="u031-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>`;
      const menu = document.createElement('div');
      menu.className = 'u031-menu';
      menu.id = menuId;
      wrap.appendChild(btn);
      wrap.appendChild(menu);
    }

    function selectU031Option(selectId, val, boxId, animateSwap) {
      const sel = document.getElementById(selectId);
      const box = document.getElementById(boxId);
      if (sel) {
        sel.value = val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (box) {
        setU031Open(box, false, false);
        if (animateSwap) {
          const btn = box.querySelector('.u031-btn');
          if (btn) {
            btn.classList.remove('is-new');
            void btn.offsetWidth;
            btn.classList.add('is-new');
          }
        }
      }
      syncCustomSelectMenus();
    }

    function syncCustomSelectMenus() {
      ['candSearchIndustry', 'candSearchLocation', 'courseSkillSelect', 'recMajor', 'recTargetRole', 'recLevel', 'empLocationSelect', 'adminPageLocationSelect', 'jobModalCompanySize', 'jobModalIndustry', 'jobModalCity', 'rc-industry', 'provModalIndustry', 'provModalPriority'].forEach(ensureCustomListboxForSelect);

      const pairs = [
        { selectId: 'publicLocationSelect', menuId: 'customLocMenu', labelId: 'customLocLabel', boxId: 'customLocBox' },
        { selectId: 'publicQuarterSelect', menuId: 'customQuarterMenu', labelId: 'customQuarterLabel', boxId: 'customQuarterBox' },
        { selectId: 'publicIndustrySelect', menuId: 'customDashIndMenu', labelId: 'customDashIndLabel', boxId: 'customDashIndBox', searchable: false },
        { selectId: 'empJobLocationInput', menuId: 'customEmpJobLocMenu', labelId: 'customEmpJobLocLabel', boxId: 'customEmpJobLocBox' },
        { selectId: 'empJobIndustryInput', menuId: 'customEmpJobIndMenu', labelId: 'customEmpJobIndLabel', boxId: 'customEmpJobIndBox', searchable: false },
        { selectId: 'empRankLocationSelect', menuId: 'customEmpRankLocMenu', labelId: 'customEmpRankLocLabel', boxId: 'customEmpRankLocBox' },
        { selectId: 'empRankQuarterSelect', menuId: 'customEmpRankQuarterMenu', labelId: 'customEmpRankQuarterLabel', boxId: 'customEmpRankQuarterBox' },
        { selectId: 'softSkillsLocationSelect', menuId: 'customSoftLocMenu', labelId: 'customSoftLocLabel', boxId: 'customSoftLocBox' },
        { selectId: 'softSkillsIndustrySelect', menuId: 'customSoftIndMenu', labelId: 'customSoftIndLabel', boxId: 'customSoftIndBox', searchable: false },
        { selectId: 'softSkillsQuarterSelect', menuId: 'customSoftQuarterMenu', labelId: 'customSoftQuarterLabel', boxId: 'customSoftQuarterBox' },
        { selectId: 'candSearchIndustry', menuId: 'u031_menu_candSearchIndustry', labelId: 'u031_lbl_candSearchIndustry', boxId: 'u031_box_candSearchIndustry', searchable: false },
        { selectId: 'candSearchLocation', menuId: 'u031_menu_candSearchLocation', labelId: 'u031_lbl_candSearchLocation', boxId: 'u031_box_candSearchLocation' },
        { selectId: 'empLocationSelect', menuId: 'u031_menu_empLocationSelect', labelId: 'u031_lbl_empLocationSelect', boxId: 'u031_box_empLocationSelect' },
        { selectId: 'adminPageLocationSelect', menuId: 'u031_menu_adminPageLocationSelect', labelId: 'u031_lbl_adminPageLocationSelect', boxId: 'u031_box_adminPageLocationSelect' },
        { selectId: 'courseSkillSelect', menuId: 'u031_menu_courseSkillSelect', labelId: 'u031_lbl_courseSkillSelect', boxId: 'u031_box_courseSkillSelect' },
        { selectId: 'recMajor', menuId: 'u031_menu_recMajor', labelId: 'u031_lbl_recMajor', boxId: 'u031_box_recMajor', searchable: false },
        { selectId: 'recTargetRole', menuId: 'u031_menu_recTargetRole', labelId: 'u031_lbl_recTargetRole', boxId: 'u031_box_recTargetRole' },
        { selectId: 'recLevel', menuId: 'u031_menu_recLevel', labelId: 'u031_lbl_recLevel', boxId: 'u031_box_recLevel' },
        { selectId: 'jobModalCompanySize', menuId: 'u031_menu_jobModalCompanySize', labelId: 'u031_lbl_jobModalCompanySize', boxId: 'u031_box_jobModalCompanySize' },
        { selectId: 'jobModalIndustry', menuId: 'u031_menu_jobModalIndustry', labelId: 'u031_lbl_jobModalIndustry', boxId: 'u031_box_jobModalIndustry', searchable: false },
        { selectId: 'rc-industry', menuId: 'u031_menu_rc-industry', labelId: 'u031_lbl_rc-industry', boxId: 'u031_box_rc-industry', searchable: false },
        { selectId: 'jobModalCity', menuId: 'u031_menu_jobModalCity', labelId: 'u031_lbl_jobModalCity', boxId: 'u031_box_jobModalCity' },
        { selectId: 'provModalIndustry', menuId: 'u031_menu_provModalIndustry', labelId: 'u031_lbl_provModalIndustry', boxId: 'u031_box_provModalIndustry', searchable: false },
        { selectId: 'provModalPriority', menuId: 'u031_menu_provModalPriority', labelId: 'u031_lbl_provModalPriority', boxId: 'u031_box_provModalPriority', searchable: false }
      ];
      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      pairs.forEach(({ selectId, menuId, labelId, boxId, searchable = true }) => {
        const sel = document.getElementById(selectId);
        const menu = document.getElementById(menuId);
        const lbl = document.getElementById(labelId);
        const box = document.getElementById(boxId);
        if (!sel || !menu || !lbl || !box) return;
        const selectedOpt = sel.options[sel.selectedIndex] || sel.options[0];
        if (selectedOpt) {
          const sub = selectedOpt.getAttribute('data-sub');
          if (sub) {
            lbl.style.whiteSpace = 'normal';
            lbl.innerHTML = `<span style="display:block;font-weight:750;line-height:1.25">${escHtmlU(selectedOpt.textContent.trim())}</span><small style="display:block;font-size:11.5px;font-weight:500;color:var(--ux-ink-3,#8E8A97);margin-top:1px">${escHtmlU(sub)}</small>`;
          } else {
            lbl.style.whiteSpace = 'nowrap';
            lbl.textContent = selectedOpt.textContent.trim();
          }
        }

        const lbId = `${menuId}_lb`;
        menu.removeAttribute('role');
        menu.innerHTML = `
          ${searchable ? `
          <label class="u031-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
            <input class="u031-q" type="text" role="combobox" aria-expanded="${box.classList.contains('is-open')}" aria-autocomplete="list" aria-controls="${lbId}" aria-label="Tìm kiếm nhanh" placeholder="Tìm nhanh..." autocomplete="off" spellcheck="false" />
          </label>` : ''}
          <div class="u031-lb" id="${lbId}" role="listbox"></div>
          <p class="u430-live" role="status"></p>
        `;

        const input = menu.querySelector('.u031-q');
        const lb = menu.querySelector('.u031-lb');
        const live = menu.querySelector('.u430-live');
        let act = -1;

        const paint = () => {
          const opts = lb.querySelectorAll('.u031-o');
          opts.forEach((o, i) => o.classList.toggle('is-act', i === act));
          const activeEl = opts[act];
          if (input) {
            if (activeEl) input.setAttribute('aria-activedescendant', activeEl.id);
            else input.removeAttribute('aria-activedescendant');
          }
        };

        const renderOptions = (isTyping) => {
          const t = input ? input.value.trim().toLowerCase() : '';
          box.classList.toggle('is-typing', Boolean(isTyping));
          let idxCounter = 0;
          let selectedVisibleIdx = -1;
          let html = '';

          const buildOpt = (opt) => {
            const rawText = opt.textContent.trim();
            const sub = opt.getAttribute('data-sub') || '';
            const matchIdx = rawText.toLowerCase().indexOf(t);
            const subIdx = sub.toLowerCase().indexOf(t);
            if (t && matchIdx < 0 && subIdx < 0) return '';

            const curIdx = idxCounter++;
            const isSel = opt.value === sel.value;
            if (isSel) selectedVisibleIdx = curIdx;

            const safeVal = escHtmlU(opt.value);
            const highlighted = (t && matchIdx >= 0)
              ? escHtmlU(rawText.slice(0, matchIdx)) + '<mark>' + escHtmlU(rawText.slice(matchIdx, matchIdx + t.length)) + '</mark>' + escHtmlU(rawText.slice(matchIdx + t.length))
              : escHtmlU(rawText);

            const content = sub
              ? `<span class="u031-o-txt"><strong style="display:block;font-weight:700">${highlighted}</strong><small style="display:block;font-size:11px;opacity:.72;font-weight:500">${escHtmlU(sub)}</small></span>`
              : `<span class="u031-o-txt">${highlighted}</span>`;

            return `<button type="button" role="option" id="${lbId}_o_${curIdx}" data-val="${safeVal}" aria-selected="${isSel}" class="u031-o ${isSel ? 'is-sel' : ''}" style="--i:${curIdx}">${content}<svg class="u031-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>`;
          };

          Array.from(sel.children).forEach(child => {
            if (child.tagName === 'OPTGROUP') {
              const groupOpts = Array.from(child.children).map(buildOpt).join('');
              if (groupOpts) {
                html += `<div class="u031-grp">${escHtmlU(child.label)}</div>${groupOpts}`;
              }
            } else if (child.tagName === 'OPTION') {
              html += buildOpt(child);
            }
          });

          lb.innerHTML = html || '<div class="u031-no">Không tìm thấy mục phù hợp</div>';
          const visibleCount = lb.querySelectorAll('.u031-o').length;
          act = t ? (visibleCount ? 0 : -1) : selectedVisibleIdx;
          paint();
        };

        box._u031Render = renderOptions;
        renderOptions(false);

        const chooseOpt = (optEl, focusBack) => {
          if (!optEl) return;
          const val = optEl.getAttribute('data-val');
          lb.querySelectorAll('.u031-o').forEach(o => {
            const matched = o === optEl;
            o.setAttribute('aria-selected', matched ? 'true' : 'false');
            o.classList.toggle('is-sel', matched);
          });
          if (live) live.textContent = optEl.textContent.trim();
          clearTimeout(u031SelectTimers[boxId]);
          u031SelectTimers[boxId] = setTimeout(() => {
            if (!box.isConnected) return;
            selectU031Option(selectId, val, boxId, true);
            if (focusBack) {
              const btn = box.querySelector('.u031-btn');
              if (btn) btn.focus({ preventScroll: true });
            }
          }, rm ? 0 : 300);
        };

        box._u031MoveAct = (delta) => {
          const opts = lb.querySelectorAll('.u031-o');
          const n = opts.length;
          if (!n) return;
          act = (act + delta + n) % n;
          paint();
          if (opts[act]) opts[act].scrollIntoView({ block: 'nearest' });
        };

        box._u031ChooseActive = () => {
          const opts = lb.querySelectorAll('.u031-o');
          if (opts[act]) chooseOpt(opts[act], true);
        };

        if (menu.dataset.u031MenuBound !== '1') {
          menu.dataset.u031MenuBound = '1';
          menu.addEventListener('mousedown', (e) => {
            if (e.target && e.target.classList && e.target.classList.contains('u031-q')) return;
            e.preventDefault();
          });
        }
        if (input) {
          input.addEventListener('input', () => renderOptions(true));
          input.addEventListener('keydown', (e) => {
            const opts = lb.querySelectorAll('.u031-o');
            const n = opts.length;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (n) {
                act = (act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
                paint();
                if (opts[act]) opts[act].scrollIntoView({ block: 'nearest' });
              }
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (opts[act]) chooseOpt(opts[act], true);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setU031Open(box, false, true);
            }
          });
        }
        lb.addEventListener('pointermove', (e) => {
          const o = e.target.closest('.u031-o');
          if (!o) return;
          const opts = Array.prototype.slice.call(lb.querySelectorAll('.u031-o'));
          const i = opts.indexOf(o);
          if (i !== act) {
            act = i;
            paint();
          }
        });
        lb.addEventListener('click', (e) => {
          const o = e.target.closest('.u031-o');
          if (o) chooseOpt(o, false);
        });
      });
      initU031HoverListeners();
    }

    /* Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416 */
    function updateU416ThumbGeneric(tlId, thId, dir = 1, instant = false) {
      const tl = document.getElementById(tlId);
      const th = document.getElementById(thId);
      if (!tl || !th) return;
      const activeTab = tl.querySelector('.u416-tab[aria-selected="true"]') || tl.querySelector('.u416-tab.active') || tl.querySelector('.u416-tab');
      if (!activeTab) return;
      const W = tl.clientWidth;
      if (instant) {
        th.style.transition = 'none';
      } else {
        th.style.setProperty('--tl', dir > 0 ? '.62s' : '.38s');
        th.style.setProperty('--tr', dir > 0 ? '.38s' : '.62s');
      }
      th.style.setProperty('--l', activeTab.offsetLeft + 'px');
      th.style.setProperty('--r', Math.max(0, (W - activeTab.offsetLeft - activeTab.offsetWidth)) + 'px');
      if (instant) {
        void th.offsetWidth;
        th.style.transition = '';
      }
    }

    function attachU416KeyNav(tlId) {
      const tl = document.getElementById(tlId);
      if (!tl || tl.dataset.u416KeyBound) return;
      tl.dataset.u416KeyBound = 'true';
      tl.addEventListener('keydown', (e) => {
        const tabs = Array.from(tl.querySelectorAll('.u416-tab'));
        if (!tabs.length) return;
        const cur = Math.max(0, tabs.findIndex(t => t.getAttribute('aria-selected') === 'true' || t.classList.contains('active')));
        let to = null;
        if (e.key === 'ArrowRight') to = cur + 1;
        else if (e.key === 'ArrowLeft') to = cur - 1;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = tabs.length - 1;
        if (to !== null) {
          e.preventDefault();
          const nextIdx = (to + tabs.length) % tabs.length;
          tabs[nextIdx].focus({ preventScroll: true });
          tabs[nextIdx].click();
        }
      });
    }

    function positionEmpRankPill(activeBtn) {
      const pill = document.getElementById('u039EmpRankPill');
      if (!pill || !activeBtn) return;
      pill.style.setProperty('--x', activeBtn.offsetLeft + 'px');
      pill.style.setProperty('--w', activeBtn.offsetWidth + 'px');
    }

    function selectEmployerRankingU416(ind, i) {
      const tl = document.getElementById('empRankIndustryTabs');
      if (!tl) return;
      const tabs = Array.from(tl.querySelectorAll('.u039-tab, .u416-tab'));
      const prevIdx = tabs.findIndex(t => t.classList.contains('active') || t.getAttribute('aria-selected') === 'true');
      const d = (prevIdx >= 0 && i < prevIdx) ? -1 : 1;

      tabs.forEach((tab, k) => {
        const isSel = (k === i);
        tab.setAttribute('aria-selected', String(isSel));
        tab.tabIndex = isSel ? 0 : -1;
        tab.classList.toggle('active', isSel);
      });

      if (tabs[i]) positionEmpRankPill(tabs[i]);

      const pn = document.getElementById('employerRankingGlidePanel');
      if (pn && prevIdx !== i) {
        pn.style.setProperty('--d', -d);
        pn.classList.remove('is-on');
        pn.style.transition = 'none';
        pn.style.setProperty('--d', d);
        void pn.offsetWidth;
        pn.style.transition = '';
        pn.classList.add('is-on');
      }

      setEmployerRankingIndustry(ind);
    }

    /* Lucian UX/UI Prompt #430 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#430 */
    function initU430RoleSelectors() {
      const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const T = { none: 'Không tìm thấy vai trò phù hợp', picked: 'Vai trò: {n}' };
      const ROLES = [
        ['Khách trải nghiệm', 'Demo Role (Khách)', '#119C72', 'guest'],
        ['Nguyễn Thanh Hoàng', 'Ứng viên · CV, Khóa học AI, Việc làm', '#6A57F2', 'candidate'],
        ['Mekong Tech', 'Nhà Tuyển Dụng · Đăng tin, Lọc hồ sơ', '#E08A2F', 'employer'],
        ['Hệ Thống Admin', 'Quản Trị Viên · Toàn quyền (/admin)', '#2F8FE0', 'admin']
      ];

      document.querySelectorAll('.u430[data-u430-role-select]').forEach((root) => {
        if (root.dataset.u430Ready === '1') return;
        root.dataset.u430Ready = '1';

        const q = (s) => root.querySelector(s);
        const tr = q('.u430-tr'), who = q('.u430-who'), input = q('.u430-q'), lb = q('.u430-lb'), live = q('.u430-live');
        if (!tr || !who || !input || !lb || !live) return;

        const uid = 'u430_' + Math.random().toString(36).slice(2, 7);
        lb.id = uid + 'lb';
        input.setAttribute('aria-controls', lb.id);

        const getInitialRoleIdx = () => {
          try {
            let u = (typeof currentUser !== 'undefined' && currentUser && !currentUser.is_guest) ? currentUser : null;
            if (!u) {
              const raw = localStorage.getItem('current_user') || localStorage.getItem('skillgap_user');
              if (raw) u = JSON.parse(raw);
            }
            const r = String(u && u.role ? u.role : '').toLowerCase().replace('userrole.', '');
            if (r === 'admin') return 3;
            if (r === 'employer') return 2;
            if (r === 'candidate' || r === 'worker') return 1;
          } catch (_) {}
          return 0;
        };

        let sel = getInitialRoleIdx(), shown = [], act = -1, closeT = 0;

        const av = (p) => `<span class="u430-av" style="--c:${p[2]}" aria-hidden="true">${escHtmlU(p[0].charAt(0))}</span>`;

        const trigger = (anim) => {
          const p = ROLES[sel] || ROLES[0];
          who.innerHTML = av(p) + `<span class="u430-tx"><b>${escHtmlU(p[0])}</b><small>${escHtmlU(p[1])}</small></span>`;
          tr.setAttribute('aria-label', T.picked.replace('{n}', p[0]));
          if (anim) { tr.classList.remove('is-new'); void tr.offsetWidth; tr.classList.add('is-new'); }
        };

        const paint = () => {
          const opts = lb.querySelectorAll('.u430-o');
          opts.forEach((o, i) => o.classList.toggle('is-act', i === act));
          const o = opts[act];
          if (o) input.setAttribute('aria-activedescendant', o.id);
          else input.removeAttribute('aria-activedescendant');
        };

        const render = (stagger) => {
          const t = input.value.trim().toLowerCase();
          shown = [];
          lb.innerHTML = ROLES.map((p, k) => {
            const i = p[0].toLowerCase().indexOf(t), j = p[1].toLowerCase().indexOf(t);
            if (t && i < 0 && j < 0) return '';
            const n = shown.push(k) - 1;
            const name = (i >= 0 && t)
              ? escHtmlU(p[0].slice(0, i)) + '<mark>' + escHtmlU(p[0].slice(i, i + t.length)) + '</mark>' + escHtmlU(p[0].slice(i + t.length))
              : escHtmlU(p[0]);
            return `<div class="u430-o" role="option" id="${uid}_${k}" data-k="${k}" aria-selected="${k === sel}" style="--i:${n}${stagger ? '' : ';animation:none'}">${av(p)}<span class="u430-o-meta"><b>${name}</b><small>${escHtmlU(p[1])}</small></span><svg class="u430-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>`;
          }).join('') || `<div class="u430-no">${T.none}</div>`;
          act = t ? (shown.length ? 0 : -1) : shown.indexOf(sel);
          paint();
        };

        const setOpen = (v, focus) => {
          if (v) {
            document.querySelectorAll('.u430.is-open').forEach(other => {
              if (other !== root) other.classList.remove('is-open');
            });
            sel = getInitialRoleIdx();
          }
          root.classList.toggle('is-open', v);
          tr.setAttribute('aria-expanded', v ? 'true' : 'false');
          input.setAttribute('aria-expanded', v ? 'true' : 'false');
          if (v) {
            input.value = '';
            render(true);
            if (focus) input.focus({ preventScroll: true });
          } else if (focus) {
            tr.focus({ preventScroll: true });
          }
        };

        const choose = (k, focus) => {
          sel = k;
          lb.querySelectorAll('.u430-o').forEach(o => o.setAttribute('aria-selected', +o.dataset.k === k ? 'true' : 'false'));
          const picked = ROLES[k];
          live.textContent = T.picked.replace('{n}', picked[0]);
          clearTimeout(closeT);
          closeT = setTimeout(() => {
            if (!root.isConnected) return;
            setOpen(false, focus);
            trigger(true);
            const roleKey = picked[3];
            if (roleKey === 'guest') {
              if (typeof handleLogout === 'function' && (localStorage.getItem('current_user') || localStorage.getItem('skillgap_user'))) handleLogout();
            } else if (typeof quickLoginRole === 'function') {
              quickLoginRole(roleKey);
            }
          }, rm ? 0 : 340);
        };

        tr.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!root.classList.contains('is-open'), true); });
        tr.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true, true); } });
        input.addEventListener('input', () => render(false));
        input.addEventListener('keydown', (e) => {
          const opts = lb.querySelectorAll('.u430-o');
          const n = opts.length;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (n) { act = (act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; paint(); }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const o = opts[act];
            if (o) choose(+o.dataset.k, true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false, true);
          }
        });
        q('.u430-pop').addEventListener('mousedown', (e) => { if (e.target !== input) e.preventDefault(); });
        lb.addEventListener('pointermove', (e) => {
          const o = e.target.closest('.u430-o');
          if (!o) return;
          const i = Array.prototype.indexOf.call(lb.querySelectorAll('.u430-o'), o);
          if (i !== act) { act = i; paint(); }
        });
        lb.addEventListener('click', (e) => {
          const o = e.target.closest('.u430-o');
          if (o) choose(+o.dataset.k, false);
        });
        document.addEventListener('pointerdown', (e) => {
          if (root.classList.contains('is-open') && !root.contains(e.target)) setOpen(false, false);
        });
        root.addEventListener('focusout', (e) => {
          if (root.classList.contains('is-open') && e.relatedTarget && !root.contains(e.relatedTarget)) setOpen(false, false);
        });

        root._u430Sync = () => { sel = getInitialRoleIdx(); trigger(false); render(false); };
        trigger(false);
        render(false);
      });
    }

    document.addEventListener('DOMContentLoaded', () => {
      initU430RoleSelectors();
      syncCustomSelectMenus();
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.u031-f')) {
        document.querySelectorAll('.u031-f.is-open').forEach(el => el.classList.remove('is-open'));
      }
    });
    window.addEventListener('resize', () => {
      const act = document.querySelector('.pub-nav-link.active');
      if (act) positionPubNavUnderline(act);
    });

    function normalizeMergedDashboardRoute(path) {
      if (!/^\/(?:admin\/|employer\/)?(?:explore-industries|industry)(?:[/?]|$)/.test(path)) return path;
      return path.startsWith('/admin/') ? '/admin/dashboard' : path.startsWith('/employer/') ? '/employer/dashboard' : '/overview';
    }

    function handleRouting(customPath, triggerPageSwitch = true) {
      let currentPath = customPath || getNormalizedRoute();
      const mergedPath = normalizeMergedDashboardRoute(currentPath);
      if (mergedPath !== currentPath) {
        currentPath = mergedPath;
        window.history.replaceState({route: currentPath}, '', '#' + currentPath);
      }
      
      const userRole = String(currentUser?.role || 'guest').toLowerCase().trim().replace('userrole.', '');
      const isGuest = !currentUser || currentUser.is_guest || userRole === 'guest';

      const isAdminRoute = currentPath === '/admin' || currentPath.startsWith('/admin/');
      const isEmployerRoute = currentPath === '/employer' || currentPath.startsWith('/employer/');
      const isProviderRoute = currentPath === '/provider' || currentPath.startsWith('/provider/');

      // ── 1. GUEST / ROLE GUARD: BẢO VỆ ROUTE ỨNG VIÊN (/) ──
      // Nếu user là Employer, Admin, Provider mà truy cập vào route '/', tự động chuyển về đúng Dashboard của họ
      if (!isAdminRoute && !isEmployerRoute && !isProviderRoute && (currentPath === '/' || currentPath === '')) {
        if (userRole === 'admin') {
          navigate('/admin/dashboard', true, true);
          return;
        }
        if (userRole === 'employer') {
          navigate('/employer/dashboard', true, true);
          return;
        }
        if (userRole === 'provider' || userRole === 'course_provider') {
          navigate('/provider/market', true, true);
          return;
        }
      }

      // ── 2. AUTH GUARD: BẢO VỆ ROUTE QUẢN TRỊ ADMIN (/admin) ──
      if (isAdminRoute && userRole !== 'admin') {
        if (isGuest) {
          openAuthModal('login');
          navigate('/', true, true);
          return;
        } else if (userRole === 'employer') {
          navigate('/employer/dashboard', true, true);
          return;
        
        } else {
          navigate('/', true, true);
          return;
        }
      }

      // ── 3. AUTH GUARD: BẢO VỆ ROUTE DOANH NGHIỆP (/employer) ──
      if (isEmployerRoute && userRole !== 'employer' && userRole !== 'admin') {
        if (isGuest) {
          openAuthModal('login');
          navigate('/', true, true);
          return;
        } else {
          navigate('/', true, true);
          return;
        }
      }

      // ── 3b. AUTH GUARD: BẢO VỆ ROUTE ĐƠN VỊ ĐÀO TẠO (/provider) ──
      if (isProviderRoute && userRole !== 'provider' && userRole !== 'course_provider' && userRole !== 'admin') {
        if (isGuest) {
          openAuthModal('login');
          navigate('/', true, true);
          return;
        } else {
          navigate('/', true, true);
          return;
        }
      }



      const adminLayout = document.getElementById('adminLayout');
      const publicNavbar = document.getElementById('publicNavbar');
      const sidebar = document.getElementById('sidebar');
      const adminTopbar = document.querySelector('.topbar');
      const mainEl = document.getElementById('main');
      const publicLayout = document.getElementById('publicLayout');
      const employerLayout = document.getElementById('employerPortalLayout');
      const providerLayout = document.getElementById('providerPortalLayout');

      // Đảm bảo publicNavbar được hiển thị đúng ở top-level body
      if (publicNavbar && publicNavbar.parentElement && publicNavbar.parentElement.id === 'publicLayout') {
        document.body.prepend(publicNavbar);
      }

      if (isEmployerRoute) {
        // ── GIAO DIỆN RIÊNG DÀNH CHO CỔNG DOANH NGHIỆP (KHỚP ẢNH MẪU 100%) ──
        document.body.classList.remove('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'none';
        if (providerLayout) providerLayout.style.display = 'none';
        if (publicNavbar) publicNavbar.style.display = 'none';
        if (employerLayout) {
          employerLayout.style.display = 'flex';
          updateEmployerPortalInfo();
          const cleanEmp = currentPath.replace(/^\/employer\/?/, '');
          const empPart = cleanEmp.split('/').filter(Boolean)[0] || 'dashboard';
          switchEmpTab(empPart);
        }
        return;
      }

      if (isProviderRoute) {
        // ── GIAO DIỆN RIÊNG DÀNH CHO ĐƠN VỊ ĐÀO TẠO / NHÀ KHÓA HỌC ──
        document.body.classList.remove('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'none';
        if (employerLayout) employerLayout.style.display = 'none';
        if (publicNavbar) publicNavbar.style.display = 'none';
        if (providerLayout) {
          providerLayout.style.display = 'flex';
          if (typeof updateProviderPortalInfo === 'function') updateProviderPortalInfo();
          if (typeof loadProviderCoursesFromAPI === 'function') loadProviderCoursesFromAPI();
          const cleanProv = currentPath.replace(/^\/provider\/?/, '');
          const provPart = cleanProv.split('/').filter(Boolean)[0] || 'market';
          if (typeof switchProvTab === 'function') switchProvTab(provPart);
        }
        return;
      }



      // Ẩn employerLayout & providerLayout khi không ở route tương ứng
      if (typeof restoreSystemDashboardToMain === 'function') restoreSystemDashboardToMain();
      if (employerLayout) employerLayout.style.display = 'none';
      if (providerLayout) providerLayout.style.display = 'none';

      if (isAdminRoute) {
        // ── GIAO DIỆN QUẢN TRỊ ADMIN / ĐÀO TẠO (Sidebar + Topbar) ──
        document.body.classList.remove('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'block';
        if (publicNavbar) publicNavbar.style.display = 'none';
        if (sidebar) sidebar.style.display = 'flex';
        if (adminTopbar) adminTopbar.style.display = 'flex';
        const kpiGrid = document.getElementById('dashboardKpiGrid');
        if (kpiGrid) kpiGrid.style.display = '';
        if (mainEl) {
          mainEl.style.marginLeft = '';
          mainEl.style.paddingTop = '';
          mainEl.style.width = '';
        }

        if (triggerPageSwitch) {
          let subPage = 'dashboard';
          if (isProviderRoute) {
            subPage = 'courses';
          } else {
            const clean = currentPath.replace(/^\/admin\/?/, '');
            const parts = clean.split('/').filter(Boolean);
            subPage = parts[0] || 'dashboard';
            if (subPage === 'jobs') subPage = 'employers';
            if (subPage === 'system') subPage = 'admin';
            if (subPage === 'learning') subPage = 'courses';
            if (subPage === 'course-studio' || subPage === 'admin-courses') {
              switchPage('admin', document.getElementById('nav-admin-courses'), false);
              if (typeof switchAdminSubtab === 'function') switchAdminSubtab('courses');
              return;
            }
            if (!PAGE_LABELS[subPage]) subPage = 'dashboard';
          }

          switchPage(subPage, null, false);
        }
      } else {
        // ── GIAO DIỆN CANDIDATE / PUBLIC (THEME TEAL KHỚP ẢNH MẪU 100%) ──
        document.body.classList.add('candidate-purple-theme');
        if (publicLayout) publicLayout.style.display = 'none';
        if (adminLayout) adminLayout.style.display = 'block';
        if (publicNavbar) publicNavbar.style.display = 'flex';
        if (sidebar) sidebar.style.display = 'none'; // BỎ HOÀN TOÀN THANH SIDEBAR XANH LÁ CÂY
        if (adminTopbar) adminTopbar.style.display = 'none';
        const kpiGrid = document.getElementById('dashboardKpiGrid');
        if (kpiGrid) kpiGrid.style.display = 'none';
        if (mainEl) {
          mainEl.style.marginLeft = '0px';
          mainEl.style.paddingTop = '140px';
          mainEl.style.width = '100%';
          mainEl.style.maxWidth = '100%';
        }

        updateCandidateNavLinks(currentPath);

        // Kích hoạt đúng trang con cho Candidate / Người lao động (Tổng quan đầu tiên)
        if (currentPath === '/notifications') {
          if (window.SkillGapWorkerNotifications) window.SkillGapWorkerNotifications.mountPage(mainEl);
          return;
        }
        if (currentPath === '/' || currentPath === '' || currentPath === '/overview' || currentPath.includes('dashboard')) {
          switchPage('dashboard', null, false);
        } else if (currentPath.includes('employer-ranking')) {
          switchPage('employer-ranking', null, false);
        } else if (currentPath.includes('ai-diagnosis') || currentPath.includes('recommend')) {
          switchPage('recommend', null, false);
        } else if (currentPath.includes('cv-upload') || currentPath.includes('cv')) {
          switchPage('cv-upload', null, false);
        } else if (currentPath === '/jobs' || currentPath.startsWith('/jobs')) {
          switchPage('candidate-jobs', null, false);
        } else if (currentPath.includes('explore-industries') || currentPath.includes('industry')) {
          switchPage('industry', null, false);
        } else if (currentPath.includes('courses') || currentPath.includes('learning')) {
          switchPage('courses', null, false);
        } else if (currentPath.includes('soft-skills') || currentPath.includes('softskills')) {
          switchPage('softskills', null, false);
        } else {
          switchPage('dashboard', null, false);
        }
      }
    }

    function renderPublicRoute(path) {
      const container = document.getElementById('publicPageContainer');
      if (!container) return;

      if (path === '/' || path === '' || path.startsWith('/jobs')) {
        // Trang 1: Tìm Việc Làm (Candidate)
        const jobCards = (DB_JOBS && DB_JOBS.length > 0 ? DB_JOBS : [
          { title: 'Frontend Developer (ReactJS)', company: 'TMA Solutions', location: 'Cần Thơ', salary: '15 - 25 Triệu', skills: ['ReactJS', 'JavaScript', 'HTML/CSS'] },
          { title: 'Python Backend Engineer', company: 'VNG Corporation', location: 'Cần Thơ', salary: '20 - 35 Triệu', skills: ['Python', 'FastAPI', 'MySQL'] },
          { title: 'Data Analyst', company: 'Viettel Digital Cần Thơ', location: 'Cần Thơ', salary: '14 - 22 Triệu', skills: ['SQL', 'Power BI', 'Python'] },
          { title: 'Chuyên Viên Logistics', company: 'DHL Express Cần Thơ', location: 'Cần Thơ', salary: '10 - 18 Triệu', skills: ['Logistics', 'Tiếng Anh', 'Excel'] },
        ]).map(j => `
          <div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:20px;box-shadow:var(--shadow);display:flex;flex-direction:column;justify-content:space-between;gap:12px;transition:all 0.2s">
            <div>
              <div style="font-size:11px;font-weight:700;color:var(--primary);text-transform:uppercase;margin-bottom:4px">ĐANG TUYỂN DỤNG</div>
              <h3 style="font-size:16px;font-weight:800;color:var(--text);margin-bottom:6px">${j.title}</h3>
              <div style="font-size:13px;font-weight:600;color:var(--text2);margin-bottom:4px">🏢 ${j.company}</div>
              <div style="font-size:12px;color:var(--text3);display:flex;gap:12px;margin-bottom:10px">
                <span>📍 ${j.location || 'Cần Thơ'}</span>
                <span>💰 ${j.salary_min ? (j.salary_min / 1000000) + ' - ' + (j.salary_max / 1000000) + ' Triệu' : (j.salary || 'Thỏa thuận')}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px">
                ${(j.skills && Array.isArray(j.skills) ? j.skills : ['Python', 'Git', 'Kỹ năng số']).map(sk => `<span class="chip blue" style="font-size:10.5px">${sk}</span>`).join('')}
              </div>
            </div>
            <button class="btn btn-primary" onclick="alert('Đã gửi hồ sơ ứng tuyển vị trí: ${j.title}!');" style="width:100%;justify-content:center;padding:8px">Ứng Tuyển Nhanh</button>
          </div>
        `).join('');

        container.innerHTML = `
          <div style="max-width:1160px;margin:0 auto">
            <div style="background:linear-gradient(135deg,rgba(15,163,158,0.1),rgba(15,163,158,0.02));border:1px solid rgba(15,163,158,0.25);border-radius:18px;padding:36px 28px;text-align:center;margin-bottom:30px">
              <span class="chip green" style="font-size:12px;padding:4px 12px;margin-bottom:12px;display:inline-block">🎓 Cổng Thông Tin Việc Làm &amp; Kỹ Năng Cần Thơ</span>
              <h1 style="font-size:28px;font-weight:800;color:var(--text);margin-bottom:10px">Khám Phá Cơ Hội Nghề Nghiệp Dành Cho Bạn</h1>
              <p style="color:var(--text2);font-size:14px;max-width:620px;margin:0 auto 20px;line-height:1.6">
                Hệ thống AI phân tích yêu cầu từ hơn 1,000+ tin tuyển dụng thực tế và đối chiếu với hồ sơ của bạn để tìm ra công việc phù hợp nhất.
              </p>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
                <button class="btn btn-primary" onclick="navigate('/cv-upload')">🤖 Tải CV Lên Để AI Phân Tích</button>
                <button class="btn" style="border:1.5px solid var(--border2);background:var(--bg2);font-weight:700" onclick="navigate('/recommend')">🎯 Khảo Sát &amp; Lộ Trình Học</button>
              </div>
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px">
              <div>
                <h2 style="font-size:20px;font-weight:800;color:var(--text)">💼 Danh Sách Việc Làm Mới Nhất</h2>
                <p style="font-size:13px;color:var(--text3)">Cập nhật liên tục từ các doanh nghiệp tại TP. Cần Thơ</p>
              </div>
              <button class="btn" onclick="fetchLiveDBData(); renderPublicRoute('/jobs');" style="border:1px solid var(--border2);background:var(--bg2);font-size:12px">🔄 Làm Mới</button>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:20px">
              ${jobCards}
            </div>
          </div>
        `;
      } else if (path.startsWith('/cv-upload')) {
        // Trang 2: Phân Tích CV (AI Gemini)
        container.innerHTML = `
          <div style="max-width:960px;margin:0 auto;background:var(--bg2);padding:36px;border-radius:18px;border:1px solid var(--border);box-shadow:var(--shadow)">
            <div style="text-align:center;margin-bottom:24px">
              <span class="chip blue" style="font-size:12px;margin-bottom:8px;display:inline-block">🤖 Google Gemini Pro Vision</span>
              <h2 style="font-size:24px;font-weight:800;color:var(--text)">Phân Tích CV &amp; Chẩn Đoán Kỹ Năng Thiếu Hụt</h2>
              <p style="color:var(--text2);font-size:13.5px;max-width:580px;margin:6px auto 0">Tải ảnh chụp CV hoặc dán nội dung để AI bóc tách kỹ năng, đo tỷ lệ khớp và kê đơn khóa học bù đắp.</p>
            </div>
            
            <div style="display:flex;flex-direction:column;gap:16px">
              <div class="drop-zone" onclick="document.getElementById('cvFileInput').click()" style="border:2px dashed var(--primary);border-radius:12px;padding:36px;text-align:center;cursor:pointer;background:rgba(15,163,158,0.03)">
                <div style="font-size:32px;margin-bottom:8px">📄</div>
                <div style="font-weight:700;color:var(--text);font-size:14px" id="pubCvFileName">Kéo thả CV / Ảnh chụp vào đây hoặc click để chọn file</div>
                <div style="font-size:12px;color:var(--text3);margin-top:4px">Hỗ trợ file ảnh (PNG, JPG), PDF hoặc TXT</div>
              </div>
              
              <div>
                <label style="font-size:13px;font-weight:700;color:var(--text);display:block;margin-bottom:6px">Dán nội dung CV (Văn bản):</label>
                <textarea id="pubCvTextContent" class="form-input" rows="5" placeholder="Dán nội dung hồ sơ của bạn vào đây..." style="width:100%;font-size:12.5px"></textarea>
              </div>

              <div style="display:flex;gap:10px;justify-content:center">
                <button class="btn btn-primary" onclick="alert('Đang gửi CV tới AI Gemini phân tích...');" style="padding:10px 24px">✨ Bắt Đầu Phân Tích Bằng AI</button>
                <button class="btn" style="border:1px solid var(--border2);background:var(--bg3)" onclick="navigate('/jobs')">← Xem Danh Sách Việc Làm</button>
              </div>
            </div>
          </div>
        `;
      } else if (path.startsWith('/recommend')) {
        // Trang 3: Gợi Ý Nghề Nghiệp & Lộ Trình Học
        container.innerHTML = `
          <div style="max-width:960px;margin:0 auto;background:var(--bg2);padding:36px;border-radius:18px;border:1px solid var(--border);box-shadow:var(--shadow)">
            <h2 style="font-size:22px;font-weight:800;color:var(--text);margin-bottom:8px">🎯 Khảo Sát &amp; Kê Đơn Khóa Học Bù Đắp Kỹ Năng</h2>
            <p style="color:var(--text2);font-size:13.5px;margin-bottom:20px">Hệ thống chẩn đoán các kỹ năng bạn còn thiếu và đề xuất lộ trình học từ Coursera, edX, Udemy.</p>
            <div style="background:var(--bg3);padding:20px;border-radius:12px;border:1px solid var(--border2);margin-bottom:20px">
              <div style="font-weight:700;color:var(--text);margin-bottom:6px">📘 Lộ trình đào tạo đề xuất cho sinh viên Cần Thơ:</div>
              <ul style="padding-left:20px;font-size:13px;color:var(--text2);line-height:1.8">
                <li>Giai đoạn 1: Bổ sung <strong>Kỹ năng số &amp; Phân tích dữ liệu</strong> (Python, SQL cơ bản)</li>
                <li>Giai đoạn 2: Nâng chuẩn <strong>Tiếng Anh Giao Tiếp &amp; Đọc Hiểu Tài Liệu Kỹ Thuật</strong></li>
                <li>Giai đoạn 3: Thực hành dự án thực tế với doanh nghiệp tuyển dụng</li>
              </ul>
            </div>
            <button class="btn btn-primary" onclick="navigate('/jobs')">Tìm Việc Làm Phù Hợp →</button>
          </div>
        `;
      } else if (path.startsWith('/profile')) {
        // Trang 4: Hồ Sơ Của Tôi
        const rawUser = localStorage.getItem('current_user');
        const userObj = rawUser ? JSON.parse(rawUser) : { full_name: 'Ứng Viên Demo', email: 'candidate@example.com' };
        container.innerHTML = `
          <div style="max-width:800px;margin:0 auto;background:var(--bg2);padding:32px;border-radius:18px;border:1px solid var(--border);box-shadow:var(--shadow)">
            <h2 style="font-size:22px;font-weight:800;color:var(--text);margin-bottom:6px">👤 Hồ Sơ Ứng Viên</h2>
            <p style="color:var(--text2);font-size:13px;margin-bottom:20px">Thông tin snapshot hồ sơ của bạn trên hệ thống Skill Lens Lab</p>
            <div style="display:flex;flex-direction:column;gap:14px;background:var(--bg3);padding:20px;border-radius:12px">
              <div><strong>Họ và tên:</strong> ${userObj.full_name || 'Ứng viên'}</div>
              <div><strong>Email:</strong> ${userObj.email || 'Chưa cập nhật'}</div>
              <div><strong>Vai trò:</strong> 🎓 Ứng Viên / Người Lao Động</div>
              <div><strong>Trạng thái CV:</strong> <span class="chip green">Đã sẵn sàng ứng tuyển</span></div>
            </div>
            <div style="margin-top:20px;display:flex;gap:10px">
              <button class="btn btn-primary" onclick="openProfileModal()">✏️ Chỉnh Sửa Thông Tin</button>
              <button class="btn" style="border:1px solid var(--border2);background:var(--bg2)" onclick="navigate('/jobs')">← Khám Phá Việc Làm</button>
            </div>
          </div>
        `;
      } else {
        container.innerHTML = `
          <div style="max-width:700px;margin:0 auto;text-align:center;padding:40px 20px">
            <h2 style="font-size:22px;font-weight:800;margin-bottom:10px">Đường dẫn: ${path}</h2>
            <p style="color:var(--text2);margin-bottom:16px">Nội dung đang được hiển thị trên Cổng Thông Tin Ứng Viên.</p>
            <button class="btn btn-primary" onclick="navigate('/jobs')">← Về Danh Sách Việc Làm</button>
          </div>
        `;
      }
    }

    function switchPage(name, el, updateRoute = true) {
      if (name === 'industry') name = 'dashboard';
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      const pg = document.getElementById('page-' + name);
      if (pg) pg.classList.add('active');
      const nav = (el && el.classList && el.classList.contains('nav-item')) ? el : document.getElementById('nav-' + name);
      if (nav) nav.classList.add('active');
      const bc = document.getElementById('breadcrumbText');
      if (bc) bc.textContent = PAGE_LABELS[name] || name;
      if (name === 'dashboard') {
        const isCandidate = document.body.classList.contains('candidate-purple-theme') || (document.getElementById('sidebar') && document.getElementById('sidebar').style.display === 'none');
        const kpiGrid = document.getElementById('dashboardKpiGrid');
        if (kpiGrid) {
          kpiGrid.style.display = isCandidate ? 'none' : '';
        }
      }
      initPage(name);
      requestAnimationFrame(() => {
        if (name === 'dashboard' && typeof positionU039DashPill === 'function') {
          positionU039DashPill('exploreIndustryPills', 'u039DashIndPill');
          positionU039DashPill('industrySkillFilterPills', 'u039DashSkillPill');
        } else if (name === 'employer-ranking') {
          const activeEmpBtn = document.querySelector('#empRankIndustryTabs .tab-btn.active') || document.querySelector('#empRankIndustryTabs .tab-btn');
          if (activeEmpBtn) positionEmpRankPill(activeEmpBtn);
        }
      });

      if (updateRoute) {
        const isCandidate = (document.getElementById('sidebar') && document.getElementById('sidebar').style.display === 'none');
        if (isCandidate) {
          if (name === 'dashboard') navigate('/', true, false);
          else if (name === 'employer-ranking') navigate('/employer-ranking', true, false);
          else if (name === 'recommend') navigate('/ai-diagnosis', true, false);
          else if (name === 'cv-upload') navigate('/cv-upload', true, false);
          else if (name === 'candidate-jobs') navigate('/jobs', true, false);
          else if (name === 'industry') navigate('/explore-industries', true, false);
          else if (name === 'courses') navigate('/courses', true, false);
          else if (name === 'softskills') navigate('/soft-skills', true, false);
        } else {
          const isStudioNav = (el && el.id === 'nav-admin-courses');
          const routeName = isStudioNav ? 'course-studio' : (name === 'employers' ? 'jobs' : (name === 'admin' ? 'system' : name));
          navigate(`/admin/${routeName}`, true, false);
        }
      }
    }

    function initPage(name) {
      if (name === 'dashboard') {
        applyRegionalIndustryData(currentGlobalLocation);
        initIndustry(currentIndustry || 'IT');
        initDashboardCharts();
      }
      if (name === 'employer-ranking') {
        if (typeof syncEmployerRankingFiltersUI === 'function') syncEmployerRankingFiltersUI();
        if (typeof loadEmployerRankings === 'function') loadEmployerRankings(true);
      }
      if (name === 'softskills') initSoftSkills();
      if (name === 'industry') {
        applyRegionalIndustryData(currentGlobalLocation);
        initIndustry(currentIndustry);
      }
      if (name === 'recommend') initRecommend();
      if (name === 'candidate-jobs') initCandidateJobs();
      if (name === 'cv-upload') initCvUpload();
      if (name === 'workers') renderWorkers();
      if (name === 'employers') renderEmployers();
      if (name === 'courses') {
        if (typeof provSelectRoleDiagnostic === 'function') provSelectRoleDiagnostic('it');
        if (typeof provFilterPill === 'function') provFilterPill('all');
        if (typeof loadApprovedCoursesForUsers === 'function') loadApprovedCoursesForUsers();
        renderCourses();
      }
      if (name === 'admin') renderAdmin();
    }

    // ══════════════════════════════════════════════════════
    //  CANDIDATE JOB BOARD & AI SKILL GAP MATCHING (KHỚP 100% MOCKUP)
    // ══════════════════════════════════════════════════════
    const CANDIDATE_SEED_JOBS = [
      {
        id: 1,
        title: 'Python Backend Developer',
        company: 'Mekong Tech',
        companyFull: 'Công ty Cổ phần Công nghệ Mekong',
        avatar: 'M',
        avatarBg: '#0d9488',
        salary: '15–25 triệu',
        salaryDetail: '15–25 triệu / tháng',
        location: 'Quận Ninh Kiều, Cần Thơ',
        postedTime: '3 ngày trước',
        postedDate: '14/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['Python', 'FastAPI', 'Docker', 'SQL', 'Git', 'REST API'],
        description: 'Phát triển và bảo trì các dịch vụ backend bằng Python, làm việc cùng nhóm frontend và DevOps. Thiết kế REST API, tối ưu truy vấn cơ sở dữ liệu và triển khai bằng Docker.',
        requirements: [
          'Thành thạo lập trình Python (3+ năm kinh nghiệm hoặc sinh viên giỏi có đồ án thực tế)',
          'Nắm chắc kiến thức thiết kế RESTful API, tối ưu hóa truy vấn SQL (MySQL, PostgreSQL)',
          'Có kinh nghiệm hoặc hiểu biết cơ bản về FastAPI, Docker và Git flow',
          'Tư duy logic tốt, khả năng làm việc nhóm và giao tiếp hiệu quả'
        ],
        benefits: [
          'Mức lương cạnh tranh 15–25 triệu/tháng + thưởng hiệu suất quý/năm',
          'Được đào tạo bài bản và hỗ trợ kinh phí thi chứng chỉ quốc tế (AWS, Docker, CKA)',
          'Bảo hiểm sức khỏe cao cấp Bảo Việt Care, khám sức khỏe định kỳ hàng năm',
          'Du lịch công ty hàng năm, chế độ làm việc linh hoạt (hybrid work)'
        ],
        companyAbout: 'Mekong Tech là công ty công nghệ tiên phong tại Cần Thơ với hơn 80 kỹ sư phần mềm, tập trung xây dựng các giải pháp số và nền tảng thông minh cho vùng ĐBSCL.',
        companyAddress: 'Đường 3/2, Phường Xuân Khánh, Quận Ninh Kiều, TP. Cần Thơ',
        companyWebsite: 'https://mekongtech.example.vn'
      },
      {
        id: 2,
        title: 'Data Analyst / BI Specialist',
        company: 'Viettel Digital Cần Thơ',
        companyFull: 'Tổng Công ty Dịch vụ Số Viettel – Chi nhánh Cần Thơ',
        avatar: 'V',
        avatarBg: '#0f766e',
        salary: '12–20 triệu',
        salaryDetail: '12–20 triệu / tháng',
        location: 'Quận Cái Răng, Cần Thơ',
        postedTime: '5 ngày trước',
        postedDate: '12/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['SQL', 'Power BI', 'Python', 'Excel'],
        description: 'Xây dựng các dashboard trực quan hóa dữ liệu kinh doanh, phân tích xu hướng tiêu dùng và chuẩn bị báo cáo định kỳ cho ban giám đốc.',
        requirements: [
          'Thành thạo SQL và công cụ trực quan hóa Power BI hoặc Tableau',
          'Có khả năng sử dụng Python phân tích dữ liệu cơ bản (Pandas, Numpy)',
          'Tư duy phân tích số liệu sắc bén, khả năng thuyết trình báo cáo dữ liệu'
        ],
        benefits: [
          'Lương cứng 12–20 triệu + phụ cấp ăn trưa, điện thoại, máy tính',
          'Môi trường làm việc tập đoàn viễn thông hàng đầu Việt Nam',
          'Thưởng lễ tết, thưởng kinh doanh và chế độ đãi ngộ xuất sắc'
        ],
        companyAbout: 'Viettel Digital Cần Thơ dẫn đầu về các giải pháp số, thanh toán điện tử và phân tích dữ liệu cho các doanh nghiệp vùng Tây Nam Bộ.',
        companyAddress: 'Đại lộ Hòa Bình, Quận Ninh Kiều, TP. Cần Thơ',
        companyWebsite: 'https://vietteltelecom.vn'
      },
      {
        id: 3,
        title: 'DevOps & Cloud Engineer',
        company: 'FPT Software Cần Thơ',
        companyFull: 'Công ty TNHH Phần mềm FPT Cần Thơ',
        avatar: 'F',
        avatarBg: '#0d9488',
        salary: '20–35 triệu',
        salaryDetail: '20–35 triệu / tháng',
        location: 'KCN Trà Nóc, Cần Thơ',
        postedTime: '1 tuần trước',
        postedDate: '10/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['Docker', 'Linux', 'CI/CD', 'AWS', 'Kubernetes'],
        description: 'Vận hành hệ thống CI/CD trên nền tảng đám mây, tự động hóa quy trình triển khai phần mềm và đảm bảo độ sẵn sàng cao của hệ thống.',
        requirements: [
          'Hiểu sâu về Linux system administration và containerization với Docker',
          'Kinh nghiệm thiết lập pipeline CI/CD (GitHub Actions, GitLab CI hoặc Jenkins)',
          'Kiến thức về cloud AWS hoặc GCP, tinh thần chịu trách nhiệm cao'
        ],
        benefits: [
          'Thu nhập hấp dẫn 20–35 triệu/tháng, xét tăng lương 2 lần/năm',
          'Cơ hội đi on-site ngắn hạn tại Nhật Bản, Singapore, Châu Âu',
          'Gói chăm sóc y tế toàn diện FPT Care cho bản thân và gia đình'
        ],
        companyAbout: 'FPT Software Cần Thơ là trung tâm phần mềm chiến lược vùng Tây Nam Bộ với hơn 500 nhân sự kỹ thuật cao.',
        companyAddress: 'Khu Công nghiệp Trà Nóc, Quận Bình Thủy, TP. Cần Thơ',
        companyWebsite: 'https://fpt-software.com'
      },
      {
        id: 4,
        title: 'Frontend Developer (React)',
        company: 'TMA Solutions Cần Thơ',
        companyFull: 'Công ty Công nghệ TMA Solutions – Trung tâm ĐBSCL',
        avatar: 'T',
        avatarBg: '#0f766e',
        salary: '15–30 triệu',
        salaryDetail: '15–30 triệu / tháng',
        location: 'Khu Công Nghệ Cao, Cần Thơ',
        postedTime: '1 tuần trước',
        postedDate: '08/10/2026',
        industry: 'IT',
        industryLabel: 'IT & Công nghệ',
        jobType: 'Toàn thời gian',
        skills: ['ReactJS', 'TypeScript', 'Git', 'Tailwind', 'REST API'],
        description: 'Phát triển các ứng dụng Web SPA hiện đại sử dụng ReactJS và TailwindCSS, tối ưu trải nghiệm người dùng và hiệu năng trình duyệt.',
        requirements: [
          'Kinh nghiệm vững chắc về React, React Hooks, TypeScript',
          'Thành thạo HTML5, CSS3, TailwindCSS hoặc CSS modules',
          'Hiểu biết sâu về tối ưu web performance và responsive design'
        ],
        benefits: [
          'Lương 15–30 triệu, lương tháng 13 đảm bảo + thưởng dự án',
          'Trang bị máy Macbook Pro/Dell Precision cấu hình cao',
          'Các câu lạc bộ thể thao: bóng đá, cầu lông, bơi lội, yoga tài trợ 100%'
        ],
        companyAbout: 'TMA Solutions là một trong những công ty gia công xuất khẩu phần mềm lớn nhất Việt Nam với hơn 4,000 kỹ sư.',
        companyAddress: 'Đường Nguyễn Văn Cừ, Quận Ninh Kiều, TP. Cần Thơ',
        companyWebsite: 'https://tmasolutions.com'
      },
      {
        id: 5,
        title: 'Chuyên viên Xuất nhập khẩu & Logistics',
        company: 'Cảng Cái Cui Logistics',
        companyFull: 'Công ty Cổ phần Cảng Cần Thơ – Chi nhánh Cảng Cái Cui',
        avatar: 'C',
        avatarBg: '#0d9488',
        salary: '10–18 triệu',
        salaryDetail: '10–18 triệu / tháng',
        location: 'Quận Cái Răng, Cần Thơ',
        postedTime: '2 tuần trước',
        postedDate: '01/10/2026',
        industry: 'logistics',
        industryLabel: 'Logistics & XNK',
        jobType: 'Toàn thời gian',
        skills: ['Customs Compliance', 'English', 'Logistics Operations', 'Documentation'],
        description: 'Thực hiện thủ tục hải quan xuất nhập khẩu hàng hóa, theo dõi lịch tàu và phối hợp với các hãng vận tải quốc tế.',
        requirements: [
          'Tốt nghiệp Cao đẳng/Đại học chuyên ngành Logistics, Kinh tế đối ngoại',
          'Nắm vững quy trình khai báo hải quan điện tử VNACCS/VCIS',
          'Tiếng Anh giao tiếp và đọc hiểu chứng từ vận tải quốc tế tốt'
        ],
        benefits: [
          'Thu nhập 10–18 triệu/tháng + thưởng theo sản lượng hàng hóa qua cảng',
          'Môi trường làm việc năng động, cơ hội thăng tiến lên Trưởng bộ phận',
          'Đầy đủ chế độ BHXH, BHYT, BHTN theo Luật Lao động'
        ],
        companyAbout: 'Cảng Cái Cui là cảng biển nước sâu trọng điểm của ĐBSCL, cửa ngõ giao thương xuất nhập khẩu nông thủy sản ra quốc tế.',
        companyAddress: 'Phường Tân Phú, Quận Cái Răng, TP. Cần Thơ',
        companyWebsite: 'https://canthoport.com.vn'
      }
    ];

    const CANDIDATE_PROFILE = {
      name: 'Nguyễn Văn An',
      email: 'sinhvien@ctu.edu.vn',
      phone: '0912 345 678',
      university: 'Sinh viên CNTT năm 4 · Đại học Cần Thơ',
      skills: ['Python', 'SQL', 'Git', 'REST API', 'JavaScript', 'HTML/CSS']
    };

    const SKILL_COURSE_RECOMMENDATIONS = {
      'FastAPI': { title: 'Lập trình RESTful API chuyên sâu với FastAPI', provider: 'Đại học Cần Thơ', duration: '6 tuần' },
      'Docker': { title: 'Docker & Containerization Thực chiến cho Backend Developer', provider: 'FPT Software Academy', duration: '4 tuần' },
      'Kubernetes': { title: 'Kubernetes từ cơ bản đến quản trị cụm ứng dụng', provider: 'Viettel Academy', duration: '8 tuần' },
      'CI/CD': { title: 'Tự động hóa CI/CD với GitHub Actions & GitLab', provider: 'Mekong Tech Institute', duration: '4 tuần' },
      'AWS': { title: 'Điện toán đám mây AWS Cloud Practitioner & Solutions Architect', provider: 'AWS Authorized Center', duration: '10 tuần' },
      'Linux': { title: 'Quản trị hệ thống Linux căn bản & nâng cao', provider: 'Trung tâm Tin học ĐH Cần Thơ', duration: '5 tuần' },
      'ReactJS': { title: 'Xây dựng ứng dụng Web SPA với ReactJS & Hooks', provider: 'TechHub Cần Thơ', duration: '6 tuần' },
      'React': { title: 'Xây dựng ứng dụng Web SPA với ReactJS & Hooks', provider: 'TechHub Cần Thơ', duration: '6 tuần' },
      'TypeScript': { title: 'TypeScript nâng cao cho React/Vue Developer', provider: 'TechHub Cần Thơ', duration: '4 tuần' },
      'CSS': { title: 'Thiết kế giao diện Responsive & Modern CSS', provider: 'Skill Lens Lab Academy', duration: '3 tuần' },
      'Tailwind': { title: 'Thiết kế giao diện hiện đại với TailwindCSS', provider: 'Skill Lens Lab Academy', duration: '3 tuần' },
      'Power BI': { title: 'Phân tích & Trực quan hóa dữ liệu chuyên nghiệp với Power BI', provider: 'Viettel Digital', duration: '6 tuần' },
      'PostgreSQL': { title: 'Thiết kế & Tối ưu truy vấn PostgreSQL chuyên sâu', provider: 'Đại học Cần Thơ', duration: '5 tuần' },
      'TensorFlow': { title: 'Deep Learning thực chiến với TensorFlow & Keras', provider: 'VNG AI Lab', duration: '8 tuần' },
      'Machine Learning': { title: 'Machine Learning Ứng dụng cho Kỹ sư Dữ liệu', provider: 'VNU Data Lab', duration: '8 tuần' },
      'Data Analysis': { title: 'Phân tích dữ liệu doanh nghiệp với Python & Pandas', provider: 'Viettel Digital', duration: '6 tuần' },
      'AI Ethics': { title: 'Đạo đức AI & Quản trị mô hình Trí tuệ nhân tạo', provider: 'Skill Lens Lab Academy', duration: '3 tuần' },
      'Logistics': { title: 'Nghiệp vụ Vận tải Đa phương thức & Quản trị Chuỗi cung ứng', provider: 'Viện Logistics Cần Thơ', duration: '6 tuần' },
      'Supply Chain Management': { title: 'Quản trị Chuỗi cung ứng ĐBSCL (Supply Chain Operations)', provider: 'Cảng Cái Cui Academy', duration: '6 tuần' },
      'Incoterms 2020': { title: 'Incoterms 2020 & Hợp đồng Ngoại thương thực hành', provider: 'Hiệp hội Logistics ĐBSCL', duration: '4 tuần' },
      'Customs Compliance': { title: 'Nghiệp vụ Khai báo Hải quan Điện tử VNACCS', provider: 'Hiệp hội Logistics ĐBSCL', duration: '6 tuần' },
      'SAP': { title: 'Vận hành hệ thống SAP ERP trong Kho vận & Xuất nhập khẩu', provider: 'DHL Logistics Training', duration: '5 tuần' },
      'English': { title: 'Tiếng Anh Thương mại & Giao tiếp Doanh nghiệp', provider: 'Trung tâm Ngoại ngữ ĐH Cần Thơ', duration: '8 tuần' },
      'Tiếng Anh': { title: 'Tiếng Anh Thương mại & Giao tiếp Doanh nghiệp', provider: 'Trung tâm Ngoại ngữ ĐH Cần Thơ', duration: '8 tuần' },
      'Problem Solving': { title: 'Tư duy Giải quyết vấn đề & Ra quyết định trong Vận hành', provider: 'Skill Lens Lab Academy', duration: '3 tuần' },
      'Digital Marketing': { title: 'Chiến lược Digital Marketing Toàn diện cho Thương mại điện tử', provider: 'Lazada Seller Academy', duration: '6 tuần' },
      'SEO': { title: 'Tối ưu hóa Công cụ tìm kiếm (SEO Audit & Content)', provider: 'Mekong Digital Hub', duration: '4 tuần' },
      'Facebook Ads': { title: 'Quảng cáo Facebook Ads & Tối ưu chuyển đổi', provider: 'Mekong Digital Hub', duration: '4 tuần' },
      'Google Ads': { title: 'Google Search & Performance Max Thực chiến', provider: 'Skill Lens Lab Academy', duration: '4 tuần' },
      'Analytics': { title: 'Đo lường & Phân tích Hiệu quả Marketing với GA4', provider: 'Lazada Seller Academy', duration: '4 tuần' },
      'MISA': { title: 'Thực hành Kế toán Doanh nghiệp trên phần mềm MISA', provider: 'Trung tâm Kế toán Cần Thơ', duration: '5 tuần' },
      'Excel': { title: 'Excel Phân tích Tài chính & Lập Báo cáo Tự động', provider: 'Hội Kế toán ĐBSCL', duration: '4 tuần' },
      'Kế toán tổng hợp': { title: 'Kế toán Tổng hợp & Quyết toán Thuế thực hành', provider: 'Đại học Cần Thơ', duration: '8 tuần' },
      'Thuế & BCTC': { title: 'Lập Báo cáo Tài chính & Kê khai Thuế theo chuẩn hiện hành', provider: 'Hội Kế toán ĐBSCL', duration: '6 tuần' }
    };

    let currentSelectedJobId = 1;
    let currentCandidateCategory = 'all';
    candidateSavedJobIds = candidateSavedJobIds || [];
    let applyingJobId = null;

    function getCandidateProfileSummary() {
      try {
        const raw = localStorage.getItem('current_user');
        if (raw) {
          const u = JSON.parse(raw);
          if (u && Array.isArray(u.skills) && u.skills.length > 0) {
            return { name: u.full_name || u.display_name || CANDIDATE_PROFILE.name, skills: u.skills };
          }
          if (typeof selectedSkills !== 'undefined' && selectedSkills && selectedSkills.size > 0 && u && (u.full_name || u.display_name)) {
            return { name: u.full_name || u.display_name, skills: Array.from(selectedSkills) };
          }
        }
      } catch (e) {}
      if (typeof selectedSkills !== 'undefined' && selectedSkills && selectedSkills.size > 0) {
        const recNameEl = document.getElementById('recName');
        const customName = recNameEl && recNameEl.value ? recNameEl.value.trim() : '';
        const authName = (typeof currentUser !== 'undefined' && currentUser && !currentUser.is_guest)
          ? (currentUser.full_name || currentUser.display_name || currentUser.email || '').trim()
          : '';
        return { name: customName || authName || CANDIDATE_PROFILE.name, skills: Array.from(selectedSkills) };
      }
      if (typeof currentUser !== 'undefined' && currentUser && !currentUser.is_guest) {
        const authName = (currentUser.full_name || currentUser.display_name || currentUser.email || '').trim();
        if (authName) {
          return {
            name: authName,
            skills: Array.isArray(currentUser.skills) && currentUser.skills.length > 0
              ? currentUser.skills
              : [...CANDIDATE_PROFILE.skills]
          };
        }
      }
      return { name: CANDIDATE_PROFILE.name, skills: [...CANDIDATE_PROFILE.skills] };
    }

    function getCandidateSkills() {
      return getCandidateProfileSummary().skills;
    }

    function calculateJobMatch(jobSkills) {
      const candidateSkills = getCandidateSkills();
      const cSkillsLower = candidateSkills.map(s => (s || '').toLowerCase());
      const owned = [];
      const missing = [];
      (jobSkills || []).forEach(s => {
        if (cSkillsLower.includes((s || '').toLowerCase())) {
          owned.push(s);
        } else {
          missing.push(s);
        }
      });
      const total = (jobSkills || []).length || 1;
      const matchPct = Math.round((owned.length / total) * 100);
      return { owned, missing, matchPct, total };
    }

    function normalizeIndustryKey(ind) {
      if (!ind) return 'IT';
      const s = ind.toLowerCase().trim();
      if (s === 'it' || s.includes('công nghệ') || s.includes('cntt') || s.includes('thông tin') || s.includes('software')) return 'IT';
      if (s === 'tourism' || s.includes('du lịch') || s.includes('khách sạn') || s.includes('nhà hàng')) return 'tourism';
      if (s === 'logistics' || s.includes('logistics') || s.includes('xuất nhập') || s.includes('vận tải') || s.includes('kho vận')) return 'logistics';
      if (s === 'economics' || s.includes('kinh tế') || s.includes('tài chính') || s.includes('kế toán') || s.includes('ngân hàng')) return 'economics';
      if (s === 'agriculture' || s.includes('nông nghiệp') || s.includes('thủy sản') || s.includes('sinh học')) return 'agriculture';
      return ind;
    }

    function getAllCandidateJobs() {
      if (window.CandidateApplications?.jobs !== null && window.CandidateApplications?.jobs) return window.CandidateApplications.jobs;
      let list = [...CANDIDATE_SEED_JOBS];
      try {
        const raw = localStorage.getItem('global_job_postings');
        if (raw) {
          const extra = JSON.parse(raw);
          if (Array.isArray(extra)) {
            extra.forEach(ej => {
              const exists = list.find(x => x.id === ej.id);
              if (!exists) {
                const normInd = normalizeIndustryKey(ej.industry);
                list.unshift({
                  id: ej.id,
                  title: ej.title,
                  company: ej.company || 'Doanh nghiệp Cần Thơ',
                  companyFull: ej.companyFull || ej.company || 'Doanh nghiệp Cần Thơ',
                  avatar: (ej.company || 'D').charAt(0).toUpperCase(),
                  avatarBg: '#0d9488',
                  salary: ej.salary_text || (ej.salary_min && ej.salary_max ? `${(ej.salary_min/1000000).toFixed(0)}–${(ej.salary_max/1000000).toFixed(0)} triệu` : 'Thỏa thuận'),
                  salaryDetail: ej.salary_text ? `${ej.salary_text} / tháng` : 'Thỏa thuận theo năng lực',
                  location: ej.location || 'TP. Cần Thơ',
                  postedTime: 'Mới đăng',
                  postedDate: ej.posted_date || new Date().toLocaleDateString('vi-VN'),
                  industry: normInd,
                  industryLabel: ej.industry || 'IT & Công nghệ',
                  jobType: 'Toàn thời gian',
                  skills: Array.isArray(ej.skills) && ej.skills.length ? ej.skills : ['Kỹ năng số', 'Làm việc nhóm'],
                  description: ej.description || 'Chúng tôi đang tìm kiếm nhân tài gia nhập đội ngũ phát triển sản phẩm.',
                  requirements: [
                    'Có tinh thần trách nhiệm cao, chủ động trong công việc',
                    'Nắm vững các kỹ năng chuyên môn yêu cầu cho vị trí tuyển dụng',
                    'Khả năng làm việc độc lập và phối hợp tốt với đội ngũ'
                  ],
                  benefits: [
                    'Mức lương cạnh tranh theo thỏa thuận và năng lực thực tế',
                    'Đầy đủ chế độ bảo hiểm xã hội, thưởng lễ tết và du lịch công ty',
                    'Môi trường làm việc cởi mở, khuyến khích sáng tạo và phát triển'
                  ],
                  companyAbout: ej.companyAbout || `${ej.company || 'Doanh nghiệp'} là đơn vị uy tín hoạt động trong lĩnh vực ${ej.industry || 'công nghệ'} tại TP. Cần Thơ.`,
                  companyAddress: ej.companyAddress || ej.location || 'TP. Cần Thơ',
                  companyWebsite: ej.companyWebsite || 'https://example.com',
                  applications_count: ej.applications_count || 0
                });
              }
            });
          }
        }
      } catch (e) {}
      return list;
    }

    function isCandidateGuest() {
      const user = typeof currentUser === 'undefined' ? null : currentUser;
      const role = String(user?.role || '').trim().toLowerCase().replace(/^userrole\./, '');
      return !user || user.is_guest || !(user.id || user.user_id) ||
        !['candidate', 'worker', 'admin'].includes(role);
    }

    function getCandidateUserKey() {
      if (isCandidateGuest()) return null;
      const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
      if (!u) return null;
      return String(u.id || u.user_id || u.email || 'user');
    }

    function getCandidateAppliedJobIds() {
      if (window.CandidateApplications?.applications) return window.CandidateApplications.applications.map(a => a.jobId);
      if (isCandidateGuest()) return [];
      const userKey = getCandidateUserKey();
      const userEmail = (currentUser && currentUser.email ? currentUser.email : '').toLowerCase();
      const ids = [];

      try {
        const rawIds = localStorage.getItem('cand_applied_ids_' + userKey);
        if (rawIds) {
          const parsed = JSON.parse(rawIds);
          if (Array.isArray(parsed)) {
            parsed.forEach(id => {
              if (!ids.includes(id)) ids.push(id);
            });
          }
        }
      } catch (e) {}

      try {
        const raw = localStorage.getItem('global_job_applications');
        if (raw) {
          const apps = JSON.parse(raw);
          if (Array.isArray(apps)) {
            apps.forEach(a => {
              const matchUser = (a.userId && String(a.userId) === userKey) ||
                                (a.candidateEmail && userEmail && a.candidateEmail.toLowerCase() === userEmail);
              if (matchUser && a.jobId && !ids.includes(a.jobId)) {
                ids.push(a.jobId);
              }
            });
          }
        }
      } catch (e) {}

      return ids;
    }

