    function openZaloPayModal(courseKey) {
      currentPaymentCourseKey = courseKey || 'premium_all_access';
      currentPaymentDiscountPct = 0;
      const course = MVP_COURSES_DETAILED[currentPaymentCourseKey] || MVP_COURSES_DETAILED['premium_all_access'];
      if (!course) { alert('Không tìm thấy gói khóa học.'); return; }

      if (currentPaymentCourseKey !== 'premium_all_access' && isCourseEnrolled(currentPaymentCourseKey)) {
        openCourseClassroom(currentPaymentCourseKey);
        return;
      }

      let modal = document.getElementById('zaloPayModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'zaloPayModal';
        document.body.appendChild(modal);
      }

      const orderId = 'TEST-ZP-' + Date.now().toString().slice(-6);
      const firstPriceMatch = (course.price || '1990000').match(/([0-9.,]+)\s*(VNĐ|đ)/i);
      const priceNum = firstPriceMatch ? parseInt(firstPriceMatch[1].replace(/[.,]/g, ''), 10) : 1990000;
      currentPaymentBasePrice = priceNum || 1990000;
      const priceFormatted = currentPaymentBasePrice.toLocaleString('vi-VN');

      modal.style.cssText = 'position:fixed; inset:0; z-index:100050; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.52); backdrop-filter:blur(4px); padding:16px;';

      modal.innerHTML = `
        <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; max-width:440px; width:100%; max-height:92vh; overflow-y:auto; box-shadow:0 20px 50px rgba(15,23,42,0.16); position:relative;" id="zaloPayContent">
          <!-- Minimalist Sandbox Header -->
          <div style="padding:18px 22px; border-bottom:1px solid #e2e8f0; display:flex; align-items:center; justify-content:space-between;">
            <div style="display:flex; align-items:center; gap:10px;">
              <div style="width:32px; height:32px; border-radius:8px; background:#0068ff; color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:13px;">ZP</div>
              <div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <span style="font-size:14.5px; font-weight:800; color:#0f172a;">Thanh toán thử ZaloPay</span>
                  <span style="font-size:10px; font-weight:800; background:#eff6ff; color:#0068ff; border:1px solid #bfdbfe; padding:2px 6px; border-radius:4px;">SANDBOX</span>
                </div>
                <div style="font-size:11.5px; color:#64748b; margin-top:2px;">Mô phỏng kiểm thử · Không trừ tiền thật</div>
              </div>
            </div>
            <button type="button" onclick="closeZaloPayModal()" style="background:#ffffff; border:1px solid #e2e8f0; color:#475569; width:30px; height:30px; border-radius:8px; cursor:pointer; font-size:13px; font-weight:700;">×</button>
          </div>

          <!-- Order Summary -->
          <div style="padding:18px 22px 0;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px 16px;">
              <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-bottom:6px;">
                <span style="font-weight:700; text-transform:uppercase;">Đơn kiểm thử</span>
                <span style="font-weight:700; color:#0068ff;">${orderId}</span>
              </div>
              <div style="font-size:13.5px; font-weight:800; color:#0f172a; line-height:1.4; margin-bottom:10px;">${course.title}</div>

              <div style="display:flex; gap:6px; padding-top:10px; border-top:1px solid #e2e8f0;">
                <input type="text" id="zaloPayPromoInput" placeholder="Mã thử nghiệm: MEKONG50 hoặc SINHVIEN" style="flex:1; padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:12px; outline:none; background:#ffffff; color:#0f172a;" />
                <button type="button" onclick="applyZaloPayPromo()" style="background:#0f172a; color:#ffffff; border:none; padding:7px 12px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">Áp dụng</button>
              </div>
              <div id="zaloPayPromoStatus" style="font-size:11px; margin-top:5px; display:none;"></div>

              <div style="display:flex; justify-content:space-between; align-items:baseline; margin-top:12px; padding-top:10px; border-top:1px solid #e2e8f0;">
                <span style="font-size:12.5px; font-weight:700; color:#475569;">Số tiền mô phỏng</span>
                <span id="zaloPayFinalAmount" style="font-size:20px; font-weight:900; color:#0068ff;">${priceFormatted}đ</span>
              </div>
            </div>
          </div>

          <!-- Minimalist Sandbox QR + Test Actions -->
          <div style="padding:18px 22px 22px;">
            <div style="display:flex; align-items:center; gap:14px; background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px; margin-bottom:16px;">
              <div style="flex-shrink:0; padding:6px; border:1px solid #e2e8f0; border-radius:8px;">
                <svg width="76" height="76" viewBox="0 0 160 160" fill="none">
                  <rect x="10" y="10" width="40" height="40" rx="4" fill="#0068ff"/>
                  <rect x="110" y="10" width="40" height="40" rx="4" fill="#0068ff"/>
                  <rect x="10" y="110" width="40" height="40" rx="4" fill="#0068ff"/>
                  <rect x="18" y="18" width="24" height="24" rx="2" fill="#fff"/>
                  <rect x="118" y="18" width="24" height="24" rx="2" fill="#fff"/>
                  <rect x="18" y="118" width="24" height="24" rx="2" fill="#fff"/>
                  <rect x="24" y="24" width="12" height="12" fill="#0068ff"/>
                  <rect x="124" y="24" width="12" height="12" fill="#0068ff"/>
                  <rect x="24" y="124" width="12" height="12" fill="#0068ff"/>
                  <rect x="60" y="10" width="10" height="10" fill="#0f172a"/>
                  <rect x="82" y="10" width="10" height="10" fill="#0068ff"/>
                  <rect x="60" y="60" width="40" height="40" rx="8" fill="#0068ff"/>
                  <text x="80" y="86" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="800">ZP</text>
                  <rect x="112" y="62" width="12" height="12" fill="#0f172a"/>
                  <rect x="132" y="80" width="12" height="12" fill="#0068ff"/>
                  <rect x="64" y="114" width="12" height="12" fill="#0f172a"/>
                  <rect x="110" y="110" width="40" height="40" rx="4" stroke="#0068ff" stroke-width="4" fill="#fff"/>
                  <rect x="122" y="122" width="16" height="16" rx="2" fill="#0068ff"/>
                </svg>
              </div>
              <div style="font-size:12px; color:#475569; line-height:1.5;">
                <div style="font-weight:800; color:#0f172a; margin-bottom:2px;">QR Mẫu (Chế độ thử nghiệm)</div>
                Bấm nút bên dưới để mô phỏng kết quả thanh toán qua Ví ZaloPay Test (<span id="zaloPayCountdown" style="font-weight:700; color:#0f172a;">05:00</span>). Không thu phí thật.
              </div>
            </div>

            <div style="display:flex; flex-direction:column; gap:8px;">
              <button type="button" id="btnConfirmZaloPayDemo" onclick="simulateZaloPaySuccess()" style="width:100%; background:#0068ff; color:#ffffff; border:none; padding:11px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">
                Thanh toán thử thành công (${priceFormatted}đ mô phỏng)
              </button>
              <button type="button" onclick="simulateZaloPayCancel()" style="width:100%; background:#ffffff; color:#475569; border:1px solid #cbd5e1; padding:9px; border-radius:8px; font-size:12.5px; font-weight:600; cursor:pointer;">
                Giả lập hủy giao dịch thử
              </button>
            </div>
          </div>
        </div>`;

      document.body.style.overflow = 'hidden';

      let seconds = 300;
      clearInterval(zaloPayTimerInterval);
      zaloPayTimerInterval = setInterval(() => {
        seconds--;
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        const el = document.getElementById('zaloPayCountdown');
        if (el) el.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
        if (seconds <= 0) {
          clearInterval(zaloPayTimerInterval);
          closeZaloPayModal();
        }
      }, 1000);
    }

    function applyZaloPayPromo() {
      const code = (document.getElementById('zaloPayPromoInput')?.value || '').trim().toUpperCase();
      const statusEl = document.getElementById('zaloPayPromoStatus');
      const amountEl = document.getElementById('zaloPayFinalAmount');
      const btn = document.getElementById('btnConfirmZaloPayDemo');
      if (!statusEl || !amountEl) return;

      if (code === 'MEKONG50') {
        currentPaymentDiscountPct = 50;
        statusEl.style.display = 'block';
        statusEl.style.color = '#047857';
        statusEl.textContent = 'Đã áp dụng mã thử nghiệm MEKONG50 (-50%).';
      } else if (code === 'SINHVIEN') {
        currentPaymentDiscountPct = 20;
        statusEl.style.display = 'block';
        statusEl.style.color = '#047857';
        statusEl.textContent = 'Đã áp dụng mã thử nghiệm SINHVIEN (-20%).';
      } else {
        currentPaymentDiscountPct = 0;
        statusEl.style.display = 'block';
        statusEl.style.color = '#dc2626';
        statusEl.textContent = 'Mã thử không hợp lệ. Dùng MEKONG50 hoặc SINHVIEN.';
      }

      const finalVal = Math.round(currentPaymentBasePrice * (1 - currentPaymentDiscountPct / 100));
      const formatted = finalVal.toLocaleString('vi-VN') + 'đ';
      amountEl.textContent = formatted;
      if (btn) btn.textContent = `Thanh toán thử thành công (${formatted} mô phỏng)`;
    }

    function closeZaloPayModal() {
      clearInterval(zaloPayTimerInterval);
      const modal = document.getElementById('zaloPayModal');
      if (modal) modal.remove();
      document.body.style.overflow = '';
    }

    function simulateZaloPayCancel() {
      clearInterval(zaloPayTimerInterval);
      const courseKey = currentPaymentCourseKey || 'premium_all_access';
      const content = document.getElementById('zaloPayContent');
      if (content) {
        content.innerHTML = `
          <div style="padding:32px 24px; text-align:center;">
            <span style="display:inline-block; font-size:10.5px; font-weight:800; background:#f1f5f9; color:#475569; padding:3px 10px; border-radius:6px; margin-bottom:12px;">KẾT QUẢ TEST: ĐÃ HỦY</span>
            <h3 style="font-size:18px; font-weight:800; color:#0f172a; margin:0 0 8px;">Giao dịch thử chưa được thực hiện</h3>
            <p style="font-size:13px; color:#64748b; margin:0 0 20px; line-height:1.5;">Quyền truy cập khóa học chưa thay đổi. Không có giao dịch nào được ghi nhận.</p>
            <div style="display:flex; gap:8px;">
              <button type="button" onclick="closeZaloPayModal()" style="flex:1; background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:10px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">Đóng</button>
              <button type="button" onclick="openZaloPayModal('${courseKey}')" style="flex:1; background:#0068ff; color:#ffffff; border:none; padding:10px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">Thử lại</button>
            </div>
          </div>`;
      }
    }

    function updatePremiumPlanUI() {
      const isPrem = isUserPremiumPlan();
      const badge = document.getElementById('freeVsPremiumPlanBadge');
      const upgradeBtn = document.getElementById('btnFreeToPremiumUpgrade');
      if (badge) {
        if (isPrem) {
          badge.textContent = 'ĐANG DÙNG: GÓI PREMIUM (SANDBOX ACTIVATED)';
          badge.style.background = '#ecfdf5';
          badge.style.color = '#047857';
          badge.style.borderColor = '#a7f3d0';
        } else {
          badge.textContent = 'GÓI HIỆN TẠI: FREE (0Đ)';
          badge.style.background = '#f1f5f9';
          badge.style.color = '#475569';
          badge.style.borderColor = '#cbd5e1';
        }
      }
      if (upgradeBtn) {
        if (isPrem) {
          upgradeBtn.textContent = 'Đã nâng cấp Premium · Mở phòng học';
          upgradeBtn.style.background = '#059669';
          upgradeBtn.onclick = () => openCourseClassroom('mlops_pro');
        }
      }
      document.querySelectorAll('[data-course-pay-btn]').forEach(btn => {
        const key = btn.getAttribute('data-course-pay-btn');
        if (isCourseEnrolled(key)) {
          btn.textContent = 'Đã mở khóa · Vào học';
          btn.style.background = '#059669';
          btn.style.color = '#ffffff';
          btn.onclick = () => openCourseClassroom(key);
        }
      });
    }

    function simulateZaloPaySuccess() {
      clearInterval(zaloPayTimerInterval);
      const courseKey = currentPaymentCourseKey || 'premium_all_access';
      const course = MVP_COURSES_DETAILED[courseKey] || MVP_COURSES_DETAILED['premium_all_access'];
      if (!course) return;

      const txId = 'TEST-ZP-' + Date.now().toString().slice(-6);
      const finalVal = Math.round(currentPaymentBasePrice * (1 - currentPaymentDiscountPct / 100));

      if (courseKey === 'premium_all_access') {
        localStorage.setItem('skillgap_user_plan', 'premium');
        ['rag_practice', 'data_practice', 'mlops_pro', 'leader_pro', 'agentic_pro', 'data_bi_pro'].forEach(k => {
          localStorage.setItem('enrolled_premium_' + k, JSON.stringify({ date: new Date().toISOString(), orderId: txId, method: 'ZaloPay Sandbox' }));
        });
      } else {
        localStorage.setItem('enrolled_premium_' + courseKey, JSON.stringify({
          date: new Date().toISOString(),
          orderId: txId,
          amount: finalVal,
          method: 'ZaloPay Sandbox'
        }));
      }

      updatePremiumPlanUI();
      if (document.getElementById('cvCourseRecommendations')) {
        const missingChips = Array.from(document.querySelectorAll('#resCvMissingSkills .chip')).map(c => c.textContent.trim());
        if (missingChips.length) renderCvCourseRecommendations(missingChips);
      }

      const nextCourseKey = courseKey === 'premium_all_access' ? 'agentic_pro' : courseKey;
      const content = document.getElementById('zaloPayContent');
      if (content) {
        content.innerHTML = `
          <div style="padding:32px 26px; text-align:center;">
            <span style="display:inline-block; font-size:10.5px; font-weight:800; background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; padding:3px 10px; border-radius:6px; margin-bottom:12px;">THANH TOÁN THỬ THÀNH CÔNG</span>
            <h3 style="font-size:19px; font-weight:800; color:#0f172a; margin:0 0 6px;">Đã mở khóa lộ trình học (Sandbox)</h3>
            <p style="font-size:12.5px; color:#64748b; margin:0 0 16px;">Mã thử nghiệm <strong style="color:#0f172a;">${txId}</strong> · Số tiền mô phỏng <strong>${finalVal.toLocaleString('vi-VN')}đ</strong></p>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px; margin-bottom:18px; text-align:left;">
              <div style="font-size:13px; font-weight:800; color:#0f172a; margin-bottom:6px;">${course.title}</div>
              <div style="font-size:12px; color:#475569; line-height:1.65;">
                - Mở khóa toàn bộ bài giảng &amp; phòng Lab thực hành<br>
                - Kích hoạt bài thi đánh giá cấp chứng chỉ<br>
                ${courseKey === 'premium_all_access' ? '- Đã chuyển trạng thái tài khoản từ Free sang Premium (Sandbox)' : '- Quyền truy cập khóa học đã được lưu trên trình duyệt'}
              </div>
            </div>
            <button type="button" onclick="closeZaloPayModal(); openCourseClassroom('${nextCourseKey}')" style="width:100%; background:#0f172a; color:#ffffff; border:none; padding:11px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer; margin-bottom:6px;">
              Vào lớp học ngay →
            </button>
            <button type="button" onclick="closeZaloPayModal()" style="background:transparent; border:none; color:#64748b; font-size:12.5px; cursor:pointer; padding:6px 12px;">Đóng</button>
          </div>`;
      }
    }

    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(updatePremiumPlanUI, 200);
    });

    // ══════════════════════════════════════════════════════════════════
    //  SYNCHRONIZED ADMIN ↔ USER COURSE ENGINE & FULL-PERMISSION EDITOR
    // ══════════════════════════════════════════════════════════════════
    const DEFAULT_MVP_COURSES_BACKUP = JSON.parse(JSON.stringify(MVP_COURSES_DETAILED));
    const DEFAULT_QUIZ_DATA_BACKUP = JSON.parse(JSON.stringify(CLM_QUIZ_DATA));
    const DEFAULT_SKILL_MAP_BACKUP = JSON.parse(JSON.stringify(SKILL_TO_COURSE_MAP));

    function loadAdminCourseStore() {
      try {
        const savedCourses = localStorage.getItem('skillgap_admin_courses_v1');
        if (savedCourses) {
          const parsed = JSON.parse(savedCourses);
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            Object.keys(MVP_COURSES_DETAILED).forEach(k => delete MVP_COURSES_DETAILED[k]);
            Object.assign(MVP_COURSES_DETAILED, parsed);
          }
        }
        const savedQuizzes = localStorage.getItem('skillgap_admin_quizzes_v1');
        if (savedQuizzes) {
          const parsedQ = JSON.parse(savedQuizzes);
          if (parsedQ && typeof parsedQ === 'object') {
            Object.keys(CLM_QUIZ_DATA).forEach(k => delete CLM_QUIZ_DATA[k]);
            Object.assign(CLM_QUIZ_DATA, parsedQ);
          }
        }
        const savedMap = localStorage.getItem('skillgap_admin_skillmap_v1');
        if (savedMap) {
          const parsedM = JSON.parse(savedMap);
          if (parsedM && typeof parsedM === 'object') {
            Object.keys(SKILL_TO_COURSE_MAP).forEach(k => delete SKILL_TO_COURSE_MAP[k]);
            Object.assign(SKILL_TO_COURSE_MAP, parsedM);
          }
        }
      } catch (e) {
        console.warn('loadAdminCourseStore error:', e);
      }
    }

    function saveAdminCourseStore() {
      try {
        localStorage.setItem('skillgap_admin_courses_v1', JSON.stringify(MVP_COURSES_DETAILED));
        localStorage.setItem('skillgap_admin_quizzes_v1', JSON.stringify(CLM_QUIZ_DATA));
        localStorage.setItem('skillgap_admin_skillmap_v1', JSON.stringify(SKILL_TO_COURSE_MAP));
      } catch (e) {
        console.warn('saveAdminCourseStore error:', e);
      }
      renderUserMvpCourseCards();
      updatePremiumPlanUI();
      if (document.getElementById('adminCoursesTableBody')) {
        renderAdminCourseStudio();
      }
    }

    function resetAdminCourseStore() {
      if (!confirm('Khôi phục toàn bộ danh sách khóa học, đề cương, quiz và luật ánh xạ về mặc định ban đầu?')) return;
      localStorage.removeItem('skillgap_admin_courses_v1');
      localStorage.removeItem('skillgap_admin_quizzes_v1');
      localStorage.removeItem('skillgap_admin_skillmap_v1');
      Object.keys(MVP_COURSES_DETAILED).forEach(k => delete MVP_COURSES_DETAILED[k]);
      Object.assign(MVP_COURSES_DETAILED, JSON.parse(JSON.stringify(DEFAULT_MVP_COURSES_BACKUP)));
      Object.keys(CLM_QUIZ_DATA).forEach(k => delete CLM_QUIZ_DATA[k]);
      Object.assign(CLM_QUIZ_DATA, JSON.parse(JSON.stringify(DEFAULT_QUIZ_DATA_BACKUP)));
      Object.keys(SKILL_TO_COURSE_MAP).forEach(k => delete SKILL_TO_COURSE_MAP[k]);
      Object.assign(SKILL_TO_COURSE_MAP, JSON.parse(JSON.stringify(DEFAULT_SKILL_MAP_BACKUP)));
      renderUserMvpCourseCards();
      renderAdminCourseStudio();
      updatePremiumPlanUI();
    }

    function parseCourseNumericPrice(priceStr) {
      const m = String(priceStr || '0').match(/([0-9.,]+)/);
      if (!m) return 0;
      const val = parseInt(m[1].replace(/[.,]/g, ''), 10);
      return isNaN(val) ? 0 : val;
    }

    function getCourseProgressPct(courseKey, modCount) {
      try {
        const done = JSON.parse(localStorage.getItem('clm_progress_' + courseKey) || '[]');
        if (!Array.isArray(done) || done.length === 0 || !modCount) return 0;
        return Math.min(100, Math.round((done.length / modCount) * 100));
      } catch (e) { return 0; }
    }

    let currentMvpTierFilter = 'all';

    function renderUserMvpCourseCards() {
      const grids = document.querySelectorAll('[id="provCoursesGridMvp"]');
      if (!grids.length) return;

      const searchQ = (document.getElementById('mvpCourseSearchInput')?.value || '').trim().toLowerCase();
      const sortMode = document.getElementById('mvpCourseSortSelect')?.value || 'recommended';

      const tierOrder = { free: 1, practice: 2, pro: 3 };
      let list = Object.values(MVP_COURSES_DETAILED).filter(c => {
        if (!c || c.id === 'premium_all_access') return false;
        if (c.published === false) return false;
        if (currentMvpTierFilter !== 'all' && c.tier !== currentMvpTierFilter) return false;
        if (searchQ) {
          const hay = [c.title, c.skill, c.provider, c.gap_bridge, ...(c.skills || []), ...(c.tools || [])].join(' ').toLowerCase();
          if (!hay.includes(searchQ)) return false;
        }
        return true;
      });

      if (sortMode === 'price_asc') {
        list.sort((a, b) => parseCourseNumericPrice(a.price) - parseCourseNumericPrice(b.price));
      } else if (sortMode === 'price_desc') {
        list.sort((a, b) => parseCourseNumericPrice(b.price) - parseCourseNumericPrice(a.price));
      } else {
        list.sort((a, b) => (a.order || tierOrder[a.tier] * 10 || 99) - (b.order || tierOrder[b.tier] * 10 || 99));
      }

      const allPublishedCount = Object.values(MVP_COURSES_DETAILED).filter(c => c && c.id !== 'premium_all_access' && c.published !== false).length;
      document.querySelectorAll('[id="pillAll"]').forEach(pillAll => {
        pillAll.textContent = `Tất cả (${allPublishedCount})`;
      });

      if (list.length === 0) {
        const emptyHtml = `
          <div style="grid-column:1/-1; background:#f8fafc; border:1px dashed #cbd5e1; border-radius:14px; padding:40px; text-align:center; color:#64748b;">
            <div style="font-size:15px; font-weight:800; color:#0f172a; margin-bottom:4px;">Không tìm thấy khóa học phù hợp</div>
            <div style="font-size:12.5px;">Thử đổi từ khóa tìm kiếm hoặc chọn bộ lọc cấp độ khác.</div>
          </div>`;
        grids.forEach(g => { g.innerHTML = emptyHtml; });
        return;
      }

      const cardsHtml = list.map(c => {
        const tierStyle = {
          free: { label: 'NỀN TẢNG · MIỄN PHÍ', tagBg: '#ecfdf5', tagColor: '#047857', accent: '#10b981', defaultLvl: 'Cơ bản · Không cần code' },
          practice: { label: 'THỰC CHIẾN DOANH NGHIỆP', tagBg: '#fffbeb', tagColor: '#b45309', accent: '#f59e0b', defaultLvl: 'Trung cấp · Lab Code' },
          pro: { label: 'CHUYÊN SÂU PRO', tagBg: '#f5f3ff', tagColor: '#6d28d9', accent: '#7c3aed', defaultLvl: 'Nâng cao · Mentor 1-1' }
        }[c.tier] || { label: 'KHÓA HỌC', tagBg: '#f1f5f9', tagColor: '#334155', accent: '#0f172a', defaultLvl: 'Chuẩn hóa' };

        const enrolled = isCourseEnrolled(c.id);
        const modCount = (c.syllabus || []).length;
        const pct = getCourseProgressPct(c.id, modCount);
        const shortPrice = (c.price || '').split('(')[0].trim();
        const origPrice = c.originalPrice || '';
        const topSkills = (c.skills || []).slice(0, 3);
        const mentorCount = (c.mentors || []).length;

        let primaryBtn = '';
        if (c.tier === 'free') {
          primaryBtn = `<button type="button" onclick="openCourseClassroom('${c.id}')" style="flex:1; background:#0f172a; color:#ffffff; border:none; padding:9px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">${pct > 0 ? 'Tiếp tục học →' : 'Vào học miễn phí →'}</button>`;
        } else if (enrolled) {
          primaryBtn = `<button type="button" onclick="openCourseClassroom('${c.id}')" style="flex:1; background:#059669; color:#ffffff; border:none; padding:9px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">✓ Đã mở khóa · Vào học</button>`;
        } else {
          primaryBtn = `<button type="button" data-course-pay-btn="${c.id}" onclick="openZaloPayModal('${c.id}')" style="flex:1; background:#0068ff; color:#ffffff; border:none; padding:9px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">Đăng ký ZaloPay</button>`;
        }

        return `
          <div class="prov-course-card" data-category="${c.tier}" style="background:#ffffff; border-radius:16px; border:1px solid #e2e8f0; border-top:3px solid ${tierStyle.accent}; padding:22px; display:flex; flex-direction:column; justify-content:space-between; transition:box-shadow 0.2s, transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 10px 25px rgba(15,23,42,0.06)'" onmouseout="this.style.transform='none'; this.style.boxShadow='none'">
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                <span style="font-size:10.5px; font-weight:800; color:${tierStyle.tagColor}; background:${tierStyle.tagBg}; padding:3px 9px; border-radius:6px; letter-spacing:0.3px;">${tierStyle.label}</span>
                <span style="font-size:11.5px; color:#64748b; font-weight:600;">${(c.duration || '').split('(')[0].trim()} · ${modCount} Modules</span>
              </div>

              <div style="font-size:11px; color:#64748b; font-weight:600; margin-bottom:4px;">${c.level || tierStyle.defaultLvl}${mentorCount > 0 ? ` · ${mentorCount} Mentor` : ''}</div>

              <h3 style="font-size:16.5px; font-weight:800; color:#0f172a; margin:0 0 10px 0; line-height:1.4;">${c.title}</h3>

              <div style="background:#f8fafc; border-left:2px solid ${tierStyle.accent}; padding:10px 12px; border-radius:0 8px 8px 0; margin-bottom:12px; font-size:12.5px; color:#475569; line-height:1.5;">
                <strong style="color:#0f172a;">Giải quyết lỗ hổng:</strong> ${(c.gap_bridge || '').slice(0, 145)}${(c.gap_bridge || '').length > 145 ? '...' : ''}
              </div>

              ${topSkills.length > 0 ? `
                <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:12px;">
                  ${topSkills.map(sk => `<span style="background:#f1f5f9; color:#334155; font-size:11px; font-weight:600; padding:2px 8px; border-radius:6px;">${sk}</span>`).join('')}
                </div>
              ` : ''}

              ${pct > 0 ? `
                <div style="margin-bottom:12px;">
                  <div style="display:flex; justify-content:space-between; font-size:11px; font-weight:700; color:#059669; margin-bottom:3px;"><span>Tiến độ học</span><span>${pct}%</span></div>
                  <div style="height:5px; background:#e2e8f0; border-radius:99px; overflow:hidden;"><div style="height:100%; width:${pct}%; background:#10b981;"></div></div>
                </div>
              ` : ''}
            </div>

            <div style="padding-top:12px; border-top:1px solid #f1f5f9;">
              <div style="display:flex; align-items:baseline; justify-content:space-between; margin-bottom:12px;">
                <div>
                  <span style="font-size:19px; font-weight:900; color:#0f172a;">${shortPrice}</span>
                  ${origPrice ? `<span style="font-size:11.5px; color:#94a3b8; text-decoration:line-through; margin-left:4px;">${origPrice}</span>` : ''}
                </div>
                <span style="font-size:11px; font-weight:700; color:${tierStyle.tagColor};">★ ${c.rating || '4.9'} · ${c.learners || 'Học thực chiến'}</span>
              </div>

              <div style="display:flex; gap:8px;">
                <button type="button" onclick="openCourseDetailModal('${c.id}')" style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:9px 12px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">Đề cương</button>
                <button type="button" onclick="provOpenPracticalDemo('${c.id}')" style="background:#f8fafc; color:#0f172a; border:1px solid #cbd5e1; padding:9px 11px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">Demo</button>
                ${primaryBtn}
              </div>
            </div>
          </div>`;
      }).join('');
      grids.forEach(g => { g.innerHTML = cardsHtml; });
    }

    // Override provFilterPill cleanly so it works with dynamic grid
    window.provFilterPill = function(cat) {
      currentMvpTierFilter = cat || 'all';
      ['All', 'Free', 'Practice', 'Pro'].forEach(k => {
        document.querySelectorAll('[id="pill' + k + '"]').forEach(el => {
          if (k.toLowerCase() === currentMvpTierFilter.toLowerCase()) {
            el.style.background = '#0f172a';
            el.style.borderColor = '#0f172a';
            el.style.color = '#ffffff';
          } else {
            el.style.background = '#ffffff';
            el.style.borderColor = '#cbd5e1';
            el.style.color = k === 'Free' ? '#047857' : (k === 'Practice' ? '#b45309' : (k === 'Pro' ? '#6d28d9' : '#334155'));
          }
        });
      });
      renderUserMvpCourseCards();
    };

    // ══════════════════════════════════════════════════════════════════
    //  ADMIN COURSE STUDIO ENGINE (FULL CRUD + ORDERS + SKILL MAP)
    // ══════════════════════════════════════════════════════════════════
    let currentAdminCsTab = 'courses';

    function adminSwitchCsTab(tab) {
      currentAdminCsTab = tab;
      ['courses', 'orders', 'skillmap'].forEach(t => {
        const btn = document.getElementById('adminCsTabBtn_' + t);
        const pnl = document.getElementById('adminCsPanel_' + t);
        if (btn) {
          btn.style.background = (t === tab) ? '#0f172a' : '#f8fafc';
          btn.style.color = (t === tab) ? '#ffffff' : '#475569';
          btn.style.border = (t === tab) ? 'none' : '1px solid #e2e8f0';
        }
        if (pnl) pnl.style.display = (t === tab) ? 'block' : 'none';
      });
      renderAdminCourseStudio();
    }

    function adminTogglePremiumGlobal() {
      if (isUserPremiumPlan()) {
        localStorage.removeItem('skillgap_user_plan');
      } else {
        localStorage.setItem('skillgap_user_plan', 'premium');
      }
      renderAdminCourseStudio();
      renderUserMvpCourseCards();
      updatePremiumPlanUI();
    }

    function adminToggleCoursePublish(courseKey) {
      const c = MVP_COURSES_DETAILED[courseKey];
      if (!c) return;
      c.published = (c.published === false) ? true : false;
      saveAdminCourseStore();
    }

    function adminDuplicateCourse(courseKey) {
      const src = MVP_COURSES_DETAILED[courseKey];
      if (!src) return;
      const newKey = courseKey + '_copy_' + Date.now().toString().slice(-4);
      const clone = JSON.parse(JSON.stringify(src));
      clone.id = newKey;
      clone.numericId = Date.now();
      clone.title = src.title + ' (Bản sao)';
      clone.published = true;
      MVP_COURSES_DETAILED[newKey] = clone;
      if (CLM_QUIZ_DATA[courseKey]) {
        CLM_QUIZ_DATA[newKey] = JSON.parse(JSON.stringify(CLM_QUIZ_DATA[courseKey]));
      }
      saveAdminCourseStore();
    }

    function adminDeleteCourse(courseKey) {
      const c = MVP_COURSES_DETAILED[courseKey];
      if (!c) return;
      if (!confirm(`Xóa khóa học "${c.title}" (${courseKey}) khỏi hệ thống?`)) return;
      delete MVP_COURSES_DETAILED[courseKey];
      delete CLM_QUIZ_DATA[courseKey];
      saveAdminCourseStore();
    }

    function adminToggleCourseAccess(courseKey) {
      const k = 'enrolled_premium_' + courseKey;
      if (localStorage.getItem(k)) {
        localStorage.removeItem(k);
      } else {
        localStorage.setItem(k, JSON.stringify({ date: new Date().toISOString(), orderId: 'ADMIN-GRANT', method: 'Admin Granted' }));
      }
      renderAdminCourseStudio();
      renderUserMvpCourseCards();
    }

    function adminClearAllEnrollments() {
      localStorage.removeItem('skillgap_user_plan');
      Object.keys(MVP_COURSES_DETAILED).forEach(k => {
        localStorage.removeItem('enrolled_premium_' + k);
        localStorage.removeItem('enrolled_free_' + k);
      });
      localStorage.removeItem('skillgap_zalopay_orders_v1');
      renderAdminCourseStudio();
      renderUserMvpCourseCards();
      updatePremiumPlanUI();
    }

    function adminAddSkillMappingRule() {
      const kw = (document.getElementById('adminMapKeywordInput')?.value || '').trim().toLowerCase();
      const target = document.getElementById('adminMapCourseSelect')?.value;
      if (!kw || !target) return;
      SKILL_TO_COURSE_MAP[kw] = target;
      document.getElementById('adminMapKeywordInput').value = '';
      saveAdminCourseStore();
      renderAdminCourseStudio();
    }

    function adminDeleteSkillMappingRule(kw) {
      delete SKILL_TO_COURSE_MAP[kw];
      saveAdminCourseStore();
      renderAdminCourseStudio();
    }

    function renderAdminCourseStudio() {
      const allCourses = Object.values(MVP_COURSES_DETAILED).filter(c => c && c.id !== 'premium_all_access');
      const freeC = allCourses.filter(c => c.tier === 'free').length;
      const pracC = allCourses.filter(c => c.tier === 'practice').length;
      const proC = allCourses.filter(c => c.tier === 'pro').length;
      const pubC = allCourses.filter(c => c.published !== false).length;

      let orders = [];
      try { orders = JSON.parse(localStorage.getItem('skillgap_zalopay_orders_v1') || '[]'); } catch (e) {}
      const totalRev = orders.reduce((s, o) => s + (o.amount || 0), 0);

      const elTotal = document.getElementById('adminCsKpiTotal');
      const elBreak = document.getElementById('adminCsKpiBreakdown');
      const elPub = document.getElementById('adminCsKpiPublished');
      const elOrd = document.getElementById('adminCsKpiOrders');
      const elRev = document.getElementById('adminCsKpiRevenue');
      const elPlan = document.getElementById('adminCsKpiPlan');
      if (elTotal) elTotal.textContent = allCourses.length;
      if (elBreak) elBreak.textContent = `${freeC} Free · ${pracC} Thực chiến · ${proC} PRO`;
      if (elPub) elPub.textContent = pubC;
      if (elOrd) elOrd.textContent = orders.length;
      if (elRev) elRev.textContent = totalRev.toLocaleString('vi-VN') + ' VNĐ';
      if (elPlan) {
        const isP = isUserPremiumPlan();
        elPlan.textContent = isP ? '✓ PREMIUM ACTIVE' : 'FREE (0đ)';
        elPlan.style.color = isP ? '#059669' : '#6d28d9';
      }

      // Render Panel 1: Courses Table
      const tbody = document.getElementById('adminCoursesTableBody');
      if (tbody) {
        const tierFilter = document.getElementById('adminCsTierFilter')?.value || 'all';
        const q = (document.getElementById('adminCsSearchInput')?.value || '').trim().toLowerCase();
        const filtered = allCourses.filter(c => {
          if (tierFilter !== 'all' && c.tier !== tierFilter) return false;
          if (q && !(c.title + ' ' + c.id + ' ' + (c.skill || '')).toLowerCase().includes(q)) return false;
          return true;
        });

        const countLbl = document.getElementById('adminCsCountLabel');
        if (countLbl) countLbl.textContent = `Đang quản lý ${filtered.length} / ${allCourses.length} khóa học`;

        const tierColors = {
          free: 'background:#ecfdf5; color:#047857;',
          practice: 'background:#fffbeb; color:#b45309;',
          pro: 'background:#f5f3ff; color:#6d28d9;'
        };

        tbody.innerHTML = filtered.map(c => {
          const isPub = c.published !== false;
          const modCnt = (c.syllabus || []).length;
          const menCnt = (c.mentors || []).length;
          const quizCnt = (CLM_QUIZ_DATA[c.id] || []).length;
          return `
            <tr>
              <td>
                <div style="font-weight:800; color:#0f172a; font-size:13px; max-width:300px;">${c.title}</div>
                <div style="font-size:11px; color:#64748b; margin-top:2px;"><span style="font-family:monospace; color:#0f766e;">${c.id}</span> · ${c.provider}</div>
              </td>
              <td><span style="${tierColors[c.tier] || ''} padding:3px 9px; border-radius:6px; font-size:11px; font-weight:800; text-transform:uppercase;">${c.tier}</span></td>
              <td>
                <div style="font-weight:800; color:#0f172a; font-size:13px;">${(c.price || '').split('(')[0].trim()}</div>
                <div style="font-size:11px; color:#64748b;">${(c.duration || '').split('(')[0].trim()}</div>
              </td>
              <td style="font-size:12px; color:#334155;">
                <strong>${modCnt}</strong> Modules · <strong>${menCnt}</strong> Mentor · <strong>${quizCnt}</strong> Quiz
              </td>
              <td>
                <button type="button" onclick="adminToggleCoursePublish('${c.id}')" style="background:${isPub ? '#ecfdf5' : '#f1f5f9'}; color:${isPub ? '#047857' : '#64748b'}; border:1px solid ${isPub ? '#a7f3d0' : '#cbd5e1'}; padding:4px 10px; border-radius:99px; font-size:11px; font-weight:800; cursor:pointer;">
                  ${isPub ? '● Đang hiển thị' : '○ Đang ẩn'}
                </button>
              </td>
              <td>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                  <button type="button" onclick="adminOpenCourseEditor('${c.id}')" style="background:#0f172a; color:#ffffff; border:none; padding:5px 10px; border-radius:6px; font-size:11.5px; font-weight:700; cursor:pointer;">Sửa</button>
                  <button type="button" onclick="openCourseDetailModal('${c.id}')" style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:5px 9px; border-radius:6px; font-size:11.5px; font-weight:700; cursor:pointer;">Xem</button>
                  <button type="button" onclick="adminDuplicateCourse('${c.id}')" style="background:#ffffff; color:#0f766e; border:1px solid #99f6e4; padding:5px 9px; border-radius:6px; font-size:11.5px; font-weight:700; cursor:pointer;">Nhân bản</button>
                  <button type="button" onclick="adminDeleteCourse('${c.id}')" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:5px 9px; border-radius:6px; font-size:11.5px; font-weight:700; cursor:pointer;">Xóa</button>
                </div>
              </td>
            </tr>`;
        }).join('');
      }

      // Render Panel 2: Orders & Access
      const ordArea = document.getElementById('adminOrdersAndAccessArea');
      if (ordArea) {
        const paidCourses = allCourses.filter(c => c.tier !== 'free');
        ordArea.innerHTML = `
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px;">
              <div style="font-size:13px; font-weight:800; color:#0f172a; margin-bottom:10px;">Cấp / Thu Hồi Quyền Truy Cập Từng Khóa</div>
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${paidCourses.map(c => {
                  const unlocked = isCourseEnrolled(c.id);
                  return `
                    <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                      <div>
                        <div style="font-size:12.5px; font-weight:700; color:#0f172a;">${c.title}</div>
                        <div style="font-size:11px; color:#64748b;">${(c.price || '').split('(')[0].trim()}</div>
                      </div>
                      <button type="button" onclick="adminToggleCourseAccess('${c.id}')" style="background:${unlocked ? '#ecfdf5' : '#0068ff'}; color:${unlocked ? '#047857' : '#ffffff'}; border:${unlocked ? '1px solid #a7f3d0' : 'none'}; padding:6px 12px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">
                        ${unlocked ? '✓ Đã mở · Thu hồi' : 'Mở khóa ngay'}
                      </button>
                    </div>`;
                }).join('')}
              </div>
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px;">
              <div style="font-size:13px; font-weight:800; color:#0f172a; margin-bottom:10px;">Nhật Ký Giao Dịch ZaloPay (${orders.length})</div>
              ${orders.length === 0
                ? '<div style="font-size:12.5px; color:#64748b; padding:20px; text-align:center; background:#ffffff; border-radius:8px; border:1px dashed #cbd5e1;">Chưa có giao dịch ZaloPay nào được ghi nhận trong phiên này.</div>'
                : orders.slice().reverse().map(o => `
                  <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; margin-bottom:8px;">
                    <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:800; color:#0f172a;">
                      <span style="font-family:monospace; color:#0068ff;">${o.orderId}</span>
                      <span>${(o.amount || 0).toLocaleString('vi-VN')}đ</span>
                    </div>
                    <div style="font-size:12px; color:#334155; margin-top:2px;">${o.courseTitle || o.courseKey}</div>
                    <div style="font-size:11px; color:#64748b; margin-top:2px;">${o.date ? new Date(o.date).toLocaleString('vi-VN') : ''} · ZaloPay Verified</div>
                  </div>`).join('')}
            </div>
          </div>`;
      }

      // Render Panel 3: Skill Mapping Rules
      const mapSelect = document.getElementById('adminMapCourseSelect');
      if (mapSelect) {
        mapSelect.innerHTML = allCourses.map(c => `<option value="${c.id}">[${c.tier.toUpperCase()}] ${c.title}</option>`).join('');
      }
      const mapList = document.getElementById('adminSkillMapList');
      if (mapList) {
        mapList.innerHTML = Object.entries(SKILL_TO_COURSE_MAP).map(([kw, ck]) => {
          const targetCourse = MVP_COURSES_DETAILED[ck];
          return `
            <div style="display:inline-flex; align-items:center; gap:6px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:5px 10px; font-size:12px;">
              <strong style="color:#0f172a;">"${kw}"</strong>
              <span style="color:#94a3b8;">→</span>
              <span style="color:#0f766e; font-weight:700;">${targetCourse ? targetCourse.id : ck}</span>
              <button type="button" onclick="adminDeleteSkillMappingRule('${kw.replace(/'/g, "\\'")}')" style="background:none; border:none; color:#dc2626; cursor:pointer; font-weight:800; font-size:12px; padding:0 2px;">✕</button>
            </div>`;
        }).join('');
      }
    }

    // ── FULL-PERMISSION COURSE EDITOR MODAL ──
    let adminEditingCourseKey = null;
    let adminDraftCourse = null;
    let adminDraftQuizzes = [];

    function adminOpenCourseEditor(courseKey) {
      adminEditingCourseKey = courseKey;
      if (courseKey && MVP_COURSES_DETAILED[courseKey]) {
        adminDraftCourse = JSON.parse(JSON.stringify(MVP_COURSES_DETAILED[courseKey]));
        adminDraftQuizzes = JSON.parse(JSON.stringify(CLM_QUIZ_DATA[courseKey] || []));
      } else {
        const newKey = 'custom_course_' + Date.now().toString().slice(-4);
        adminDraftCourse = {
          id: newKey,
          numericId: Date.now(),
          tier: 'pro',
          published: true,
          order: Object.keys(MVP_COURSES_DETAILED).length + 1,
          level: 'Chuyên sâu · Tùy chỉnh',
          rating: '5.0',
          learners: 'Mới mở',
          tierBadge: 'KHÓA HỌC MỚI (PRO)',
          title: 'Khóa Học AI Thực Chiến Mới',
          provider: 'SkillGap AI Academy',
          duration: '8 tuần (32 giờ học + Lab)',
          price: '1.850.000 VNĐ (Trả góp 0%)',
          originalPrice: '3.500.000đ',
          skill: 'Kỹ năng AI Mới',
          category: 'pro',
          gap_bridge: 'Mô tả lỗ hổng kỹ năng khóa học này giải quyết trực tiếp cho người học.',
          outcomes: ['Làm chủ quy trình thực hành chuẩn doanh nghiệp', 'Hoàn thiện sản phẩm mẫu ứng tuyển việc làm'],
          skills: ['AI Workflow', 'Automation', 'Data Analytics'],
          tools: ['Python', 'Gemini API', 'Docker'],
          exclusive_benefits: [{ badge: 'ĐẶC QUYỀN', title: 'Bộ Starter Kit Thực Hành', desc: 'Tặng kèm tài liệu & source code mẫu.' }],
          mentors: [{ name: 'Chuyên Gia SkillGap AI', role: 'Giảng viên Chính', title: 'Senior AI Architect', initials: 'SG', org: 'SkillGap AI', exp: '8+ năm kinh nghiệm', highlights: ['Cố vấn triển khai thực tế'], verified: true }],
          syllabus: [{ module: 'Module 1', week: 'Tuần 1 – 2', duration: '8 giờ', title: 'Nền Tảng & Kiến Trúc Cốt Lõi', lectures: ['Bài 1: Tổng quan & Thiết lập công cụ', 'Bài 2: Quy trình thực hành chuẩn'], lab: 'Lab 1: Xây dựng nguyên mẫu đầu tiên.', deliverable: 'Sản phẩm thực hành Module 1.' }]
        };
        adminDraftQuizzes = [
          { q: 'Câu hỏi kiểm tra kiến thức trọng tâm của khóa học?', options: ['A. Đáp án đúng chuẩn xác', 'B. Đáp án nhiễu 1', 'C. Đáp án nhiễu 2', 'D. Đáp án nhiễu 3'], correct: 0, explain: 'Giải thích chi tiết cho học viên.' }
        ];
      }

      let modal = document.getElementById('adminCourseEditorModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'adminCourseEditorModal';
        document.body.appendChild(modal);
      }

      modal.style.cssText = 'position:fixed; inset:0; z-index:100060; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.65); backdrop-filter:blur(6px); padding:16px;';
      adminRenderCourseEditorModal('basic');
      document.body.style.overflow = 'hidden';
    }

    function adminCloseCourseEditor() {
      const m = document.getElementById('adminCourseEditorModal');
      if (m) m.remove();
      document.body.style.overflow = '';
    }

    function adminSyncEditorBasicFields() {
      const d = adminDraftCourse;
      if (!d) return;
      const g = id => document.getElementById(id)?.value;
      if (document.getElementById('ed_title')) {
        d.title = g('ed_title').trim() || d.title;
        d.id = (g('ed_id') || d.id).trim().replace(/\s+/g, '_');
        d.provider = g('ed_provider').trim() || d.provider;
        d.tier = g('ed_tier');
        d.category = d.tier;
        d.tierBadge = g('ed_tierBadge').trim();
        d.price = g('ed_price').trim();
        d.originalPrice = g('ed_originalPrice').trim();
        d.duration = g('ed_duration').trim();
        d.level = g('ed_level').trim();
        d.skill = g('ed_skill').trim();
        d.rating = g('ed_rating').trim();
        d.learners = g('ed_learners').trim();
        d.published = document.getElementById('ed_published')?.checked !== false;
        d.gap_bridge = g('ed_gap_bridge').trim();
        d.outcomes = g('ed_outcomes').split('\n').map(s => s.trim()).filter(Boolean);
        d.skills = g('ed_skills').split(',').map(s => s.trim()).filter(Boolean);
        d.tools = g('ed_tools').split(',').map(s => s.trim()).filter(Boolean);
      }
    }

    function adminSwitchEditorTab(tab) {
      adminSyncEditorBasicFields();
      adminRenderCourseEditorModal(tab);
    }

    function adminRenderCourseEditorModal(activeTab) {
      const modal = document.getElementById('adminCourseEditorModal');
      if (!modal || !adminDraftCourse) return;
      const d = adminDraftCourse;
      const isNew = !adminEditingCourseKey;

      const tabs = [
        ['basic', '1. Thông tin & Giá'],
        ['syllabus', `2. Đề cương (${(d.syllabus || []).length})`],
        ['mentors', `3. Mentor (${(d.mentors || []).length})`],
        ['benefits', `4. Đặc quyền (${(d.exclusive_benefits || []).length})`],
        ['quizzes', `5. Quiz (${adminDraftQuizzes.length})`]
      ];

      let bodyHtml = '';
      if (activeTab === 'basic') {
        bodyHtml = `
          <div style="display:grid; grid-template-columns:2fr 1fr; gap:12px; margin-bottom:12px;">
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Tên khóa học *</label><input id="ed_title" value="${(d.title || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Mã ID khóa học</label><input id="ed_id" value="${d.id || ''}" ${isNew ? '' : 'readonly'} style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; font-family:monospace; background:${isNew ? '#fff' : '#f1f5f9'}; box-sizing:border-box;" /></div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; margin-bottom:12px;">
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Gói đào tạo (Tier)</label>
              <select id="ed_tier" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; background:#fff;">
                <option value="free" ${d.tier === 'free' ? 'selected' : ''}>Free (Miễn phí)</option>
                <option value="practice" ${d.tier === 'practice' ? 'selected' : ''}>Practice (Thực chiến)</option>
                <option value="pro" ${d.tier === 'pro' ? 'selected' : ''}>PRO (Chuyên sâu)</option>
              </select>
            </div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Học phí hiển thị</label><input id="ed_price" value="${(d.price || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Giá gốc (gạch ngang)</label><input id="ed_originalPrice" value="${(d.originalPrice || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; margin-bottom:12px;">
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Nhà đào tạo / Đối tác</label><input id="ed_provider" value="${(d.provider || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Thời lượng</label><input id="ed_duration" value="${(d.duration || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Cấp độ / Đối tượng</label><input id="ed_level" value="${(d.level || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
          </div>
          <div style="display:grid; grid-template-columns:1.5fr 1fr 1fr 1fr; gap:12px; margin-bottom:12px;">
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Nhãn Badge (Detail Modal)</label><input id="ed_tierBadge" value="${(d.tierBadge || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Kỹ năng chính</label><input id="ed_skill" value="${(d.skill || '').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Đánh giá (★)</label><input id="ed_rating" value="${(d.rating || '4.9')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
            <div><label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Số học viên</label><input id="ed_learners" value="${(d.learners || 'Mới mở')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px; box-sizing:border-box;" /></div>
          </div>
          <div style="margin-bottom:12px;">
            <label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Mô tả giải quyết lỗ hổng kỹ năng (Skill Gap Bridge)</label>
            <textarea id="ed_gap_bridge" rows="3" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-family:inherit; box-sizing:border-box;">${d.gap_bridge || ''}</textarea>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px;">
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Chuẩn đầu ra (mỗi dòng 1 mục)</label>
              <textarea id="ed_outcomes" rows="4" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:12px; font-family:inherit; box-sizing:border-box;">${(d.outcomes || []).join('\n')}</textarea>
            </div>
            <div>
              <label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Kỹ năng đạt được (cách nhau dấu phẩy)</label>
              <textarea id="ed_skills" rows="2" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:12px; font-family:inherit; box-sizing:border-box; margin-bottom:6px;">${(d.skills || []).join(', ')}</textarea>
              <label style="font-size:11.5px; font-weight:700; color:#334155; display:block; margin-bottom:4px;">Công cụ thực hành (cách nhau dấu phẩy)</label>
              <input id="ed_tools" value="${(d.tools || []).join(', ').replace(/"/g, '&quot;')}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:12px; box-sizing:border-box;" />
            </div>
          </div>
          <label style="display:inline-flex; align-items:center; gap:8px; font-size:12.5px; font-weight:700; color:#0f172a; cursor:pointer;">
            <input type="checkbox" id="ed_published" ${d.published !== false ? 'checked' : ''} /> Xuất bản hiển thị công khai trên trang Học viên
          </label>`;
      } else if (activeTab === 'syllabus') {
        const mods = d.syllabus || [];
        bodyHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:13px; font-weight:700; color:#475569;">Chỉnh sửa chi tiết từng Module, bài giảng lý thuyết &amp; Lab thực hành</div>
            <button type="button" onclick="adminAddSyllabusModule()" style="background:#0f172a; color:#fff; border:none; padding:7px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">＋ Thêm Module</button>
          </div>
          <div style="display:flex; flex-direction:column; gap:12px;">
            ${mods.map((m, idx) => `
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <strong style="font-size:13px; color:#0f172a;">Module #${idx + 1}</strong>
                  <button type="button" onclick="adminRemoveSyllabusModule(${idx})" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:3px 9px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">Xóa Module</button>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr 1fr 2fr; gap:8px; margin-bottom:8px;">
                  <input value="${(m.module || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.syllabus[${idx}].module=this.value" placeholder="Tên Module" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                  <input value="${(m.week || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.syllabus[${idx}].week=this.value" placeholder="Tuần" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                  <input value="${(m.duration || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.syllabus[${idx}].duration=this.value" placeholder="Thời lượng" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                  <input value="${(m.title || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.syllabus[${idx}].title=this.value" placeholder="Tiêu đề Module" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-weight:700;" />
                </div>
                <textarea rows="3" onchange="adminDraftCourse.syllabus[${idx}].lectures=this.value.split('\\n').map(s=>s.trim()).filter(Boolean)" placeholder="Các bài học lý thuyết (mỗi dòng 1 bài)" style="width:100%; padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-family:inherit; box-sizing:border-box; margin-bottom:8px;">${(m.lectures || []).join('\n')}</textarea>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                  <input value="${(m.lab || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.syllabus[${idx}].lab=this.value" placeholder="Bài thực hành Lab" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                  <input value="${(m.deliverable || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.syllabus[${idx}].deliverable=this.value" placeholder="Sản phẩm bàn giao" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                </div>
              </div>`).join('')}
          </div>`;
      } else if (activeTab === 'mentors') {
        const ms = d.mentors || [];
        bodyHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:13px; font-weight:700; color:#475569;">Hồ sơ Giảng viên &amp; Cố vấn hiển thị trong Modal Chi Tiết</div>
            <button type="button" onclick="adminAddMentorItem()" style="background:#0f172a; color:#fff; border:none; padding:7px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">＋ Thêm Mentor</button>
          </div>
          ${ms.length === 0 ? '<div style="padding:20px; text-align:center; background:#f8fafc; border-radius:10px; color:#64748b; font-size:12.5px;">Khóa học này chưa có Mentor. Bấm "+ Thêm Mentor" để bổ sung.</div>' : ms.map((m, idx) => `
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; margin-bottom:10px;">
              <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
                <strong style="font-size:13px;">Mentor #${idx + 1}</strong>
                <button type="button" onclick="adminRemoveMentorItem(${idx})" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:3px 9px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">Xóa</button>
              </div>
              <div style="display:grid; grid-template-columns:1.5fr 1fr 1fr 0.6fr; gap:8px; margin-bottom:8px;">
                <input value="${(m.name || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.mentors[${idx}].name=this.value" placeholder="Họ tên" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-weight:700;" />
                <input value="${(m.org || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.mentors[${idx}].org=this.value" placeholder="Đơn vị" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                <input value="${(m.exp || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.mentors[${idx}].exp=this.value" placeholder="Kinh nghiệm" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                <input value="${(m.initials || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.mentors[${idx}].initials=this.value" placeholder="Viết tắt" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
                <input value="${(m.title || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.mentors[${idx}].title=this.value" placeholder="Chức danh chuyên môn" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                <input value="${(m.role || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.mentors[${idx}].role=this.value" placeholder="Vai trò trong khóa" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
              </div>
              <textarea rows="2" onchange="adminDraftCourse.mentors[${idx}].highlights=this.value.split('\\n').map(s=>s.trim()).filter(Boolean)" placeholder="Thành tựu nổi bật (mỗi dòng 1 ý)" style="width:100%; padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-family:inherit; box-sizing:border-box;">${(m.highlights || []).join('\n')}</textarea>
            </div>`).join('')}`;
      } else if (activeTab === 'benefits') {
        const bs = d.exclusive_benefits || [];
        bodyHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:13px; font-weight:700; color:#475569;">Đặc quyền giá trị gia tăng (API Credit, Starter Kit, Mentor 1-1...)</div>
            <button type="button" onclick="adminAddBenefitItem()" style="background:#0f172a; color:#fff; border:none; padding:7px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">＋ Thêm Đặc quyền</button>
          </div>
          ${bs.length === 0 ? '<div style="padding:20px; text-align:center; background:#f8fafc; border-radius:10px; color:#64748b; font-size:12.5px;">Chưa có đặc quyền. Bấm "+ Thêm Đặc quyền" để tạo.</div>' : bs.map((b, idx) => `
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px; margin-bottom:10px;">
              <div style="display:grid; grid-template-columns:1fr 1.5fr auto; gap:8px; margin-bottom:8px;">
                <input value="${(b.badge || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.exclusive_benefits[${idx}].badge=this.value" placeholder="Nhãn (VD: TẶNG $100 API)" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
                <input value="${(b.title || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.exclusive_benefits[${idx}].title=this.value" placeholder="Tiêu đề đặc quyền" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-weight:700;" />
                <button type="button" onclick="adminRemoveBenefitItem(${idx})" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:5px 10px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">Xóa</button>
              </div>
              <input value="${(b.desc || '').replace(/"/g, '&quot;')}" onchange="adminDraftCourse.exclusive_benefits[${idx}].desc=this.value" placeholder="Mô tả chi tiết giá trị" style="width:100%; padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; box-sizing:border-box;" />
            </div>`).join('')}`;
      } else if (activeTab === 'quizzes') {
        bodyHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div style="font-size:13px; font-weight:700; color:#475569;">Câu hỏi Quiz kiểm tra kiến thức trong Phòng học LMS</div>
            <button type="button" onclick="adminAddQuizQuestion()" style="background:#0f172a; color:#fff; border:none; padding:7px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">＋ Thêm Câu Hỏi</button>
          </div>
          ${adminDraftQuizzes.length === 0 ? '<div style="padding:20px; text-align:center; background:#f8fafc; border-radius:10px; color:#64748b; font-size:12.5px;">Chưa có câu hỏi Quiz riêng (đang dùng bộ mặc định). Bấm "+ Thêm Câu Hỏi".</div>' : adminDraftQuizzes.map((qz, idx) => `
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px; margin-bottom:10px;">
              <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
                <strong style="font-size:12.5px;">Câu #${idx + 1}</strong>
                <button type="button" onclick="adminRemoveQuizQuestion(${idx})" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:3px 9px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;">Xóa</button>
              </div>
              <input value="${(qz.q || '').replace(/"/g, '&quot;')}" onchange="adminDraftQuizzes[${idx}].q=this.value" placeholder="Nội dung câu hỏi" style="width:100%; padding:7px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-weight:700; box-sizing:border-box; margin-bottom:8px;" />
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:8px;">
                ${[0,1,2,3].map(oi => `<input value="${((qz.options || [])[oi] || '').replace(/"/g, '&quot;')}" onchange="adminDraftQuizzes[${idx}].options[${oi}]=this.value" placeholder="Đáp án ${String.fromCharCode(65+oi)}" style="padding:6px; border:1px solid #cbd5e1; border-radius:6px; font-size:11.5px;" />`).join('')}
              </div>
              <div style="display:grid; grid-template-columns:160px 1fr; gap:8px;">
                <select onchange="adminDraftQuizzes[${idx}].correct=parseInt(this.value)" style="padding:6px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; font-weight:700;">
                  ${[0,1,2,3].map(oi => `<option value="${oi}" ${qz.correct === oi ? 'selected' : ''}>Đúng: Đáp án ${String.fromCharCode(65+oi)}</option>`).join('')}
                </select>
                <input value="${(qz.explain || '').replace(/"/g, '&quot;')}" onchange="adminDraftQuizzes[${idx}].explain=this.value" placeholder="Giải thích đáp án" style="padding:6px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px;" />
              </div>
            </div>`).join('')}`;
      }

      modal.innerHTML = `
        <div style="background:#ffffff; border-radius:18px; max-width:860px; width:100%; max-height:90vh; display:flex; flex-direction:column; border:1px solid #e2e8f0; box-shadow:0 24px 60px rgba(15,23,42,0.28); overflow:hidden;">
          <div style="padding:18px 24px; background:#0f172a; color:#ffffff; display:flex; justify-content:space-between; align-items:center;">
            <div>
              <div style="font-size:11px; color:#94a3b8; font-weight:700; text-transform:uppercase;">Admin Course Studio · Toàn Quyền Chỉnh Sửa</div>
              <div style="font-size:16px; font-weight:900;">${isNew ? 'Tạo Khóa Học Mới' : 'Chỉnh sửa: ' + (d.title || d.id)}</div>
            </div>
            <button type="button" onclick="adminCloseCourseEditor()" style="background:rgba(255,255,255,0.14); border:none; color:#fff; width:32px; height:32px; border-radius:8px; cursor:pointer; font-weight:800;">✕</button>
          </div>
          <div style="display:flex; gap:6px; padding:12px 24px; background:#f8fafc; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
            ${tabs.map(([tid, tlbl]) => `<button type="button" onclick="adminSwitchEditorTab('${tid}')" style="background:${activeTab === tid ? '#0f172a' : '#ffffff'}; color:${activeTab === tid ? '#ffffff' : '#334155'}; border:1px solid ${activeTab === tid ? '#0f172a' : '#cbd5e1'}; padding:7px 13px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">${tlbl}</button>`).join('')}
          </div>
          <div style="padding:20px 24px; overflow-y:auto; flex:1;">
            ${bodyHtml}
          </div>
          <div style="padding:14px 24px; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:flex-end; gap:10px;">
            <button type="button" onclick="adminCloseCourseEditor()" style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:9px 18px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">Hủy</button>
            <button type="button" onclick="adminSaveCourseEditor()" style="background:#0068ff; color:#ffffff; border:none; padding:9px 22px; border-radius:8px; font-size:13px; font-weight:800; cursor:pointer;">Lưu &amp; Đồng bộ sang User</button>
          </div>
        </div>`;
    }

    function adminAddSyllabusModule() {
      adminDraftCourse.syllabus = adminDraftCourse.syllabus || [];
      const n = adminDraftCourse.syllabus.length + 1;
      adminDraftCourse.syllabus.push({ module: `Module ${n}`, week: `Tuần ${n}`, duration: '4 giờ', title: `Nội dung chuyên sâu ${n}`, lectures: ['Bài giảng 1'], lab: 'Thực hành Lab', deliverable: 'Sản phẩm hoàn chỉnh' });
      adminRenderCourseEditorModal('syllabus');
    }
    function adminRemoveSyllabusModule(idx) {
      adminDraftCourse.syllabus.splice(idx, 1);
      adminRenderCourseEditorModal('syllabus');
    }
    function adminAddMentorItem() {
      adminDraftCourse.mentors = adminDraftCourse.mentors || [];
      adminDraftCourse.mentors.push({ name: 'Chuyên gia mới', role: 'Mentor hướng dẫn', title: 'Senior AI Specialist', initials: 'AI', org: 'SkillGap AI', exp: '7+ năm', highlights: ['Hỗ trợ review 1-1'], verified: true });
      adminRenderCourseEditorModal('mentors');
    }
    function adminRemoveMentorItem(idx) {
      adminDraftCourse.mentors.splice(idx, 1);
      adminRenderCourseEditorModal('mentors');
    }
    function adminAddBenefitItem() {
      adminDraftCourse.exclusive_benefits = adminDraftCourse.exclusive_benefits || [];
      adminDraftCourse.exclusive_benefits.push({ badge: 'ĐẶC QUYỀN MỚI', title: 'Quyền lợi học viên', desc: 'Mô tả quyền lợi chi tiết' });
      adminRenderCourseEditorModal('benefits');
    }
    function adminRemoveBenefitItem(idx) {
      adminDraftCourse.exclusive_benefits.splice(idx, 1);
      adminRenderCourseEditorModal('benefits');
    }
    function adminAddQuizQuestion() {
      adminDraftQuizzes.push({ q: 'Câu hỏi mới?', options: ['A. Lựa chọn 1', 'B. Lựa chọn 2', 'C. Lựa chọn 3', 'D. Lựa chọn 4'], correct: 0, explain: 'Giải thích đáp án đúng.' });
      adminRenderCourseEditorModal('quizzes');
    }
    function adminRemoveQuizQuestion(idx) {
      adminDraftQuizzes.splice(idx, 1);
      adminRenderCourseEditorModal('quizzes');
    }

    function adminSaveCourseEditor() {
      adminSyncEditorBasicFields();
      const targetKey = adminEditingCourseKey || adminDraftCourse.id;
      adminDraftCourse.id = targetKey;
      MVP_COURSES_DETAILED[targetKey] = JSON.parse(JSON.stringify(adminDraftCourse));
      if (adminDraftQuizzes && adminDraftQuizzes.length > 0) {
        CLM_QUIZ_DATA[targetKey] = JSON.parse(JSON.stringify(adminDraftQuizzes));
      }
      saveAdminCourseStore();
      adminCloseCourseEditor();
    }

    // Also log ZaloPay orders to skillgap_zalopay_orders_v1
    const _origSimulateZaloPay = window.simulateZaloPaySuccess;
    window.simulateZaloPaySuccess = function() {
      const ck = currentPaymentCourseKey || 'premium_all_access';
      const c = MVP_COURSES_DETAILED[ck] || MVP_COURSES_DETAILED['premium_all_access'];
      const finalVal = Math.round((currentPaymentBasePrice || 0) * (1 - (currentPaymentDiscountPct || 0) / 100));
      try {
        const orders = JSON.parse(localStorage.getItem('skillgap_zalopay_orders_v1') || '[]');
        orders.push({
          orderId: 'ZP' + Date.now().toString().slice(-8),
          courseKey: ck,
          courseTitle: c ? c.title : ck,
          amount: finalVal,
          date: new Date().toISOString()
        });
        localStorage.setItem('skillgap_zalopay_orders_v1', JSON.stringify(orders));
      } catch (e) {}
      const res = _origSimulateZaloPay();
      renderUserMvpCourseCards();
      if (document.getElementById('adminCoursesTableBody')) renderAdminCourseStudio();
      return res;
    };

    loadAdminCourseStore();
    document.addEventListener('DOMContentLoaded', () => {
      renderUserMvpCourseCards();
      updatePremiumPlanUI();
      if (document.getElementById('adminCoursesTableBody')) renderAdminCourseStudio();
      if (document.getElementById('adminProviderCoursesTbody')) loadAdminProviderCoursesFromAPI();
    });

    // ══════════════════════════════════════════════════════════════════
    //  ADMIN APPROVAL PANEL FOR PROVIDER COURSES (MYSQL BACKEND)
    // ══════════════════════════════════════════════════════════════════
    let adminProviderCoursesList = [];
    let adminProviderCourseFilter = 'all';

    async function loadAdminProviderCoursesFromAPI() {
      const msgEl = document.getElementById('adminProvCourseStatusMsg');
      if (msgEl) msgEl.textContent = 'Đang tải danh sách từ MySQL...';
      try {
        const apiBase = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : ((typeof window.getApiBase === 'function') ? window.getApiBase() : '');
        const res = await fetch(`${apiBase}/api/courses/?status=all`, {
          method: 'GET',
          credentials: 'include'
        });
        if (!res.ok) {
          if (msgEl) msgEl.textContent = `Không thể tải khóa học (HTTP ${res.status})`;
          return;
        }
        const data = await res.json();
        adminProviderCoursesList = Array.isArray(data) ? data : [];
        renderAdminProviderCoursesTable();
        if (msgEl) msgEl.textContent = `Đã đồng bộ ${adminProviderCoursesList.length} khóa học từ MySQL`;
      } catch (err) {
        console.warn('loadAdminProviderCoursesFromAPI error:', err);
        if (msgEl) msgEl.textContent = 'Lỗi kết nối API khóa học.';
      }
    }

    function setAdminProviderCourseFilter(status) {
      adminProviderCourseFilter = status || 'all';
      ['all', 'pending', 'active'].forEach(k => {
        const btn = document.getElementById('adminProvFilter_' + k);
        if (!btn) return;
        const isActive = (k === adminProviderCourseFilter);
        btn.style.background = isActive ? '#0f172a' : '#ffffff';
        btn.style.color = isActive ? '#ffffff' : (k === 'pending' ? '#b45309' : (k === 'active' ? '#047857' : '#334155'));
        btn.style.border = isActive ? 'none' : '1px solid #cbd5e1';
      });
      renderAdminProviderCoursesTable();
    }

    function renderAdminProviderCoursesTable() {
      const allCount = adminProviderCoursesList.length;
      const pendingCount = adminProviderCoursesList.filter(c => (c.status || 'pending') !== 'active').length;
      const activeCount = adminProviderCoursesList.filter(c => c.status === 'active').length;

      const cAll = document.getElementById('adminProvCount_all');
      const cPend = document.getElementById('adminProvCount_pending');
      const cAct = document.getElementById('adminProvCount_active');
      if (cAll) cAll.textContent = allCount;
      if (cPend) cPend.textContent = pendingCount;
      if (cAct) cAct.textContent = activeCount;

      const tbody = document.getElementById('adminProviderCoursesTbody');
      if (!tbody) return;

      const filtered = adminProviderCoursesList.filter(c => {
        if (adminProviderCourseFilter === 'all') return true;
        if (adminProviderCourseFilter === 'active') return c.status === 'active';
        return (c.status || 'pending') !== 'active';
      });

      if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:26px; color:#64748b;">Không có khóa học nào trong mục này.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map(c => {
        const isApproved = (c.status === 'active');
        return `
          <tr>
            <td>
              <div style="font-weight:800; color:#0f172a; font-size:13.5px;">${c.course_name || ''}</div>
              <div style="font-size:11.5px; color:#64748b; margin-top:2px;">ID #${c.id} · ${c.platform || 'Đơn vị đào tạo'}</div>
              ${c.url ? `<a href="${c.url}" target="_blank" rel="noopener noreferrer" style="font-size:11px; color:#0284c7; text-decoration:none; word-break:break-all;">${c.url}</a>` : ''}
            </td>
            <td>
              <div style="font-size:12px; font-weight:700; color:#0f766e;">${c.skill_name || 'Chung'}</div>
              <div style="font-size:11px; color:#64748b;">Ngành: ${c.industry || 'IT'} · Ưu tiên: ${c.priority || 1}</div>
            </td>
            <td style="font-size:12px; color:#334155;">
              <div>${c.created_at || '—'}</div>
              <div style="font-size:11px; color:#64748b;">${c.click_count || 0} lượt click</div>
            </td>
            <td>
              ${isApproved
                ? '<span style="display:inline-flex; align-items:center; gap:4px; background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; padding:4px 10px; border-radius:9999px; font-size:11.5px; font-weight:800;">✓ Đã duyệt</span>'
                : '<span style="display:inline-flex; align-items:center; gap:4px; background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding:4px 10px; border-radius:9999px; font-size:11.5px; font-weight:800;">⏳ Chờ duyệt</span>'
              }
            </td>
            <td>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" onclick="adminViewProviderCourseDetail(${c.id})" style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:5px 11px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">Xem</button>
                ${isApproved
                  ? `<button type="button" onclick="adminSetProviderCourseStatus(${c.id}, 'pending')" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding:5px 11px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">Thu hồi</button>`
                  : `<button type="button" onclick="adminSetProviderCourseStatus(${c.id}, 'active')" style="background:#0a5146; color:#ffffff; border:none; padding:6px 13px; border-radius:8px; font-size:11.5px; font-weight:800; cursor:pointer;">✓ Duyệt khóa học</button>`
                }
                <button type="button" onclick="adminDeleteProviderCourse(${c.id})" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:5px 10px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer;">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    function adminViewProviderCourseDetail(courseId) {
      const c = adminProviderCoursesList.find(item => String(item.id) === String(courseId));
      if (!c) return;
      const modal = document.getElementById('courseDetailModal');
      if (modal) {
        const badge = document.getElementById('cdmSkillBadge');
        if (badge) badge.textContent = c.skill_name || 'Khóa học';
        const prov = document.getElementById('cdmProvider');
        if (prov) prov.textContent = c.platform || 'Đơn vị đào tạo';
        const title = document.getElementById('cdmTitle');
        if (title) title.textContent = c.course_name || '';
        const dur = document.getElementById('cdmDuration');
        if (dur) dur.textContent = c.industry ? `Ngành: ${c.industry}` : 'Đào tạo thực hành';
        const price = document.getElementById('cdmPrice');
        if (price) price.textContent = c.status === 'active' ? 'Đã duyệt công khai' : 'Đang chờ duyệt';

        const splitLines = (txt) => String(txt || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
        const outcomesArr = splitLines(c.outcomes);
        const skillsArr = splitLines(c.skills_acquired);
        const toolsArr = splitLines(c.tools_acquired);

        const outcomesGrid = document.getElementById('cdmOutcomesGrid');
        if (outcomesGrid) {
          outcomesGrid.innerHTML = (outcomesArr.length ? outcomesArr : ['Chưa nhập mục tiêu học tập.']).map(item => `
            <div style="display:flex;align-items:flex-start;gap:9px;font-size:13px;color:#1e293b;font-weight:500;line-height:1.45;">
              <span style="width:19px;height:19px;border-radius:50%;background:#ccfbf1;color:#0d9488;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;flex-shrink:0;margin-top:1px;">✓</span>
              <span>${item}</span>
            </div>
          `).join('');
        }
        const skillsList = document.getElementById('cdmSkillsList');
        if (skillsList) {
          skillsList.innerHTML = (skillsArr.length ? skillsArr : [c.skill_name || 'Chưa nhập']).map(s => `<span style="background:#ccfbf1;color:#0f766e;border-radius:9999px;padding:6px 14px;font-size:12.5px;font-weight:700;">${s}</span>`).join('');
        }
        const toolsList = document.getElementById('cdmToolsList');
        if (toolsList) {
          toolsList.innerHTML = (toolsArr.length ? toolsArr : ['Chưa nhập công cụ']).map(t => `<span style="background:#f1f5f9;color:#334155;border-radius:9999px;padding:6px 14px;font-size:12.5px;font-weight:700;">${t}</span>`).join('');
        }
        const enrollLink = document.getElementById('cdmEnrollLink');
        if (enrollLink && c.url) {
          enrollLink.textContent = 'MỞ TRANG KHÓA HỌC';
          enrollLink.href = c.url;
          enrollLink.onclick = null;
        }
        modal.style.display = 'flex';
      } else {
        alert(`${c.course_name}\nKỹ năng: ${c.skill_name}\nNội dung:\n${c.outcomes || '(Trống)'}`);
      }
    }

    async function adminSetProviderCourseStatus(courseId, newStatus) {
      try {
        const apiBase = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : ((typeof window.getApiBase === 'function') ? window.getApiBase() : '');
        const res = await fetch(`${apiBase}/api/courses/${courseId}`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          alert(err.detail || `Không thể cập nhật trạng thái (HTTP ${res.status})`);
          return;
        }
        const updated = await res.json();
        adminProviderCoursesList = adminProviderCoursesList.map(c => String(c.id) === String(courseId) ? updated : c);
        renderAdminProviderCoursesTable();
        if (typeof loadApprovedCoursesForUsers === 'function') loadApprovedCoursesForUsers();
        alert(newStatus === 'active'
          ? `Đã duyệt khóa học "${updated.course_name}"! Người dùng hiện đã có thể thấy khóa học này.`
          : `Đã chuyển khóa học "${updated.course_name}" về trạng thái Chờ duyệt.`);
      } catch (err) {
        console.warn('adminSetProviderCourseStatus error:', err);
        alert('Lỗi kết nối khi cập nhật trạng thái khóa học.');
      }
    }

    async function adminDeleteProviderCourse(courseId) {
      if (!confirm('Bạn có chắc chắn muốn xóa khóa học này?')) return;
      try {
        const apiBase = (typeof API_BASE !== 'undefined' && API_BASE) ? API_BASE : ((typeof window.getApiBase === 'function') ? window.getApiBase() : '');
        const res = await fetch(`${apiBase}/api/courses/${courseId}`, {
          method: 'DELETE',
          credentials: 'include'
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          alert(err.detail || `Không thể xóa khóa học (HTTP ${res.status})`);
          return;
        }
        adminProviderCoursesList = adminProviderCoursesList.filter(c => String(c.id) !== String(courseId));
        renderAdminProviderCoursesTable();
        if (typeof loadApprovedCoursesForUsers === 'function') loadApprovedCoursesForUsers();
      } catch (err) {
        console.warn('adminDeleteProviderCourse error:', err);
      }
    }

    window.loadAdminProviderCoursesFromAPI = loadAdminProviderCoursesFromAPI;
    window.setAdminProviderCourseFilter = setAdminProviderCourseFilter;
    window.adminViewProviderCourseDetail = adminViewProviderCourseDetail;
    window.adminSetProviderCourseStatus = adminSetProviderCourseStatus;
    window.adminDeleteProviderCourse = adminDeleteProviderCourse;


    // ══════════════════════════════════════════════════════
    //  TOP 10 SKILLS GROUPED BAR CHARTS (KHÁM PHÁ NGÀNH & ADMIN)
    // ══════════════════════════════════════════════════════
    let industryTop10ChartInst = null;
    let adminIndustryTop10ChartInst = null;
    let currentAdminIndustry = 'IT';

