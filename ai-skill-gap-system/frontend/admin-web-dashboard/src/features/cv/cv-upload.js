    function initCvUpload() {
      // ready
    }

    function onCvFileSelected(event) {
      const file = event.target.files[0];
      if (!file) return;
      attachCvFile(file);
    }

    function attachCvFile(file) {
      currentCvFile = file;
      document.getElementById('cvFileNameDisplay').innerHTML = `📄 Đã chọn: <strong>${file.name}</strong> (${(file.size / 1024).toFixed(1)} KB)`;
      if (typeof window.setCvWizardStep === 'function') window.setCvWizardStep(1, false);

      // Check if image
      if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name)) {
        const reader = new FileReader();
        reader.onload = e => {
          document.getElementById('cvImagePreviewTag').src = e.target.result;
          document.getElementById('cvImagePreviewArea').style.display = 'block';
        };
        reader.readAsDataURL(file);
        document.getElementById('cvTextContent').value = '';
        document.getElementById('cvTextContent').placeholder = `[Đang sử dụng file ảnh: ${file.name}]`;
      } else {
        document.getElementById('cvImagePreviewArea').style.display = 'none';
        if (file.name.endsWith('.txt')) {
          const reader = new FileReader();
          reader.onload = e => {
            document.getElementById('cvTextContent').value = e.target.result;
          };
          reader.readAsText(file, 'utf-8');
        }
      }
    }

    function removeSelectedCvImage() {
      currentCvFile = null;
      document.getElementById('cvImagePreviewArea').style.display = 'none';
      document.getElementById('cvImagePreviewTag').src = '';
      document.getElementById('cvFileInput').value = '';
      document.getElementById('cvFileNameDisplay').innerHTML = 'Up CV lên hoặc <em style="font-style:normal;color:#6A57F2;text-decoration:underline;text-underline-offset:3px">duyệt tệp</em>';
      const txtEl = document.getElementById('cvTextContent');
      if (typeof window.setCvWizardStep === 'function') window.setCvWizardStep(txtEl && txtEl.value.trim().length > 10 ? 1 : 0, false);
    }

    // Clipboard paste listener (Ctrl+V support for CV screenshot)
    window.addEventListener('paste', e => {
      const items = (e.clipboardData || e.originalEvent.clipboardData).items;
      for (let item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          const file = new File([blob], `screenshot_cv_${Date.now()}.png`, { type: item.type });
          attachCvFile(file);
          alert('Đã nhận diện ảnh chụp CV từ clipboard!');
          break;
        }
      }
    });

    function resetCvAnalysisView() {
      const resArea = document.getElementById('cvResultArea');
      const emptyState = document.getElementById('cvEmptyState');
      const pageCv = document.getElementById('page-cv-upload');
      if (resArea) resArea.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      if (pageCv) {
        window.scrollTo({ top: pageCv.offsetTop - 20, behavior: 'smooth' });
      }
    }

    function loadSampleCv(type) {
      if (type !== 'image') {
        removeSelectedCvImage();
      }

      if (type === 'ketoan') {
        if (document.getElementById('cvPrevRole')) document.getElementById('cvPrevRole').value = 'Thực tập sinh Kế toán';
        if (document.getElementById('cvTargetRole')) document.getElementById('cvTargetRole').value = 'Kế Toán Tổng Hợp';
        const txtEl = document.getElementById('cvTextContent');
        if (txtEl) {
          txtEl.value = `HỌ VÀ TÊN: NGUYỄN THỊ THU HÀ
Sinh viên Kế toán – Đại học Cần Thơ (Khóa 47)
Chức vụ hiện tại: Thực tập sinh Kế toán tại Công ty CP Thủy sản Cần Thơ
Mục tiêu nghề nghiệp: Trở thành Kế Toán Tổng Hợp trong 6 tháng tới.

HỌC VẤN:
- Cử nhân Kế toán – Tài chính, Đại học Cần Thơ (GPA 3.4/4.0)

KỸ NĂNG:
- Kế toán doanh nghiệp, định khoản kế toán
- Excel nâng cao (VLOOKUP, Pivot Table, hàm điều kiện)
- Phần mềm kế toán MISA SME (nhập liệu hóa đơn, lập phiếu chi)
- Giao tiếp, làm việc nhóm, tiếng Anh giao tiếp cơ bản

KINH NGHIỆM:
- 4 tháng thực tập hỗ trợ kiểm tra chứng từ hóa đơn, đối chiếu công nợ.`;
        }
      } else if (type === 'it') {
        if (document.getElementById('cvPrevRole')) document.getElementById('cvPrevRole').value = 'Thực tập sinh Lập trình';
        if (document.getElementById('cvTargetRole')) document.getElementById('cvTargetRole').value = 'Python Developer';
        const txtEl = document.getElementById('cvTextContent');
        if (txtEl) {
          txtEl.value = `HỌ VÀ TÊN: TRẦN VĂN AN
Chuyên ngành: Kỹ thuật phần mềm – ĐH Cần Thơ
Chức vụ trước: Thực tập sinh Web Developer
Mục tiêu: Trở thành Python Backend Developer

KỸ NĂNG:
- Ngôn ngữ: Python, JavaScript cơ bản
- Cơ sở dữ liệu: SQL, MySQL
- Công cụ: Git, GitHub, VS Code
- Tiếng Anh: Đọc hiểu tài liệu kỹ thuật tốt`;
        }
      } else if (type === 'image') {
        if (document.getElementById('cvPrevRole')) document.getElementById('cvPrevRole').value = 'Thực tập sinh Kế toán';
        if (document.getElementById('cvTargetRole')) document.getElementById('cvTargetRole').value = 'Kế Toán Tổng Hợp';
        const txtEl = document.getElementById('cvTextContent');
        if (txtEl) {
          txtEl.value = '[Đã đính kèm Ảnh chụp CV mẫu của ứng viên: Nguyễn Thị Thu Hà - Cử nhân Kế toán ĐH Cần Thơ]';
        }

        // Create an elegant SVG sample CV image converted to PNG/Blob
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 750;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 600, 750);

        ctx.fillStyle = '#4f46e5';
        ctx.fillRect(0, 0, 600, 90);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('CURRICULUM VITAE - NGUYỄN THỊ THU HÀ', 30, 52);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('CHUYÊN NGÀNH: KẾ TOÁN & TÀI CHÍNH', 30, 130);
        ctx.font = '14px sans-serif';
        ctx.fillStyle = '#475569';
        ctx.fillText('Trường: Đại học Cần Thơ (Khóa 47) | GPA: 3.4/4.0', 30, 155);
        ctx.fillText('Vị trí hiện tại: Thực tập sinh Kế toán tại TP. Cần Thơ', 30, 180);

        ctx.fillStyle = '#10b981';
        ctx.fillRect(30, 210, 540, 2);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('KỸ NĂNG NỔI BẬT:', 30, 245);
        ctx.font = '14px sans-serif';
        ctx.fillStyle = '#334155';
        ctx.fillText('• Kế toán doanh nghiệp, nghiệp vụ định khoản', 40, 275);
        ctx.fillText('• Sử dụng thành thạo phần mềm MISA SME', 40, 305);
        ctx.fillText('• Excel văn phòng nâng cao (VLOOKUP, Pivot, Sumifs)', 40, 335);
        ctx.fillText('• Giao tiếp, làm việc nhóm, tiếng Anh giao tiếp B1', 40, 365);

        ctx.fillStyle = '#4f46e5';
        ctx.fillRect(30, 400, 540, 2);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('MỤC TIÊU NGHỀ NGHIỆP:', 30, 435);
        ctx.font = '14px sans-serif';
        ctx.fillStyle = '#334155';
        ctx.fillText('Phát triển trở thành Kế Toán Tổng Hợp trong 6 tháng tới.', 40, 465);
        ctx.fillText('Sẵn sàng tham gia đào tạo bổ sung Báo cáo tài chính & Thuế.', 40, 495);

        canvas.toBlob(blob => {
          const file = new File([blob], 'CV_Anh_Chup_Mau_NguyenThiThuHa.png', { type: 'image/png' });
          attachCvFile(file);
        });
      } else if (type === 'logistics') {
        if (document.getElementById('cvPrevRole')) document.getElementById('cvPrevRole').value = 'Thực tập sinh Kho vận';
        if (document.getElementById('cvTargetRole')) document.getElementById('cvTargetRole').value = 'Chuyên Viên Xuất Nhập Khẩu';
        const txtEl = document.getElementById('cvTextContent');
        if (txtEl) {
          txtEl.value = `HỌ VÀ TÊN: LÊ HOÀNG NAM
Chuyên ngành: Logistics & Quản lý chuỗi cung ứng
Chức vụ trước: Thực tập sinh kho vận tại Cảng Cần Thơ
Mục tiêu: Chuyên Viên Xuất Nhập Khẩu

KỸ NĂNG:
- Logistics căn bản, quản lý xuất nhập hàng hóa
- Incoterms 2020 cơ bản
- Excel quản lý đơn hàng
- Tiếng Anh thương mại TOEIC 650`;
        }
      }

      if (typeof window.setCvWizardStep === 'function') window.setCvWizardStep(1, false);

      // Highlight nút bấm phân tích để người dùng nhận diện ngay
      const btn = document.getElementById('btnAnalyzeCv');
      if (btn) {
        btn.style.transform = 'scale(1.02)';
        btn.style.boxShadow = '-12px 12px 32px rgba(61,139,255,0.42), 12px 12px 32px rgba(217,58,85,0.36)';
        setTimeout(() => {
          btn.style.transform = '';
          btn.style.boxShadow = '';
        }, 1200);
      }
    }

    async function submitCvForAiAnalysis() {
      // 🔒 YÊU CẦU ĐĂNG NHẬP: Người dùng bắt buộc phải đăng nhập tài khoản mới được sử dụng tính năng AI Phân tích CV
      if (typeof isCandidateGuest === 'function' && isCandidateGuest()) {
        alert('🔒 Bạn cần đăng nhập tài khoản để sử dụng tính năng AI Phân Tích CV!');
        if (typeof openAuthModal === 'function') openAuthModal('login');
        return;
      }

      const cvText = document.getElementById('cvTextContent') ? document.getElementById('cvTextContent').value.trim() : '';
      const prevRole = (document.getElementById('cvPrevRole') && document.getElementById('cvPrevRole').value.trim()) || 'auto';
      const targetRole = (document.getElementById('cvTargetRole') && document.getElementById('cvTargetRole').value) || 'auto';
      const btn = document.getElementById('btnAnalyzeCv');

      if (!cvText && !currentCvFile) {
        alert('Vui lòng chọn file CV hoặc dán nội dung CV để AI phân tích!');
        return;
      }

      if (typeof window.setCvWizardStep === 'function') window.setCvWizardStep(2, false);
      btn.disabled = true;
      btn.classList.add('is-load');

      try {
        const token = localStorage.getItem('access_token') || localStorage.getItem('token');
        const authHeaders = token ? { 'Authorization': `Bearer ${token}` } : {};

        let res;
        if (currentCvFile) {
          const formData = new FormData();
          formData.append('file', currentCvFile);
          formData.append('target_role', targetRole);
          formData.append('previous_role', prevRole);
          formData.append('allow_external_llm', 'true');
          if (cvText) formData.append('cv_text', cvText);
          res = await fetch(`${API_BASE}/api/cv/upload`, {
            method: 'POST',
            headers: authHeaders,
            body: formData
          });
        } else {
          res = await fetch(`${API_BASE}/api/cv/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({
              cv_text: cvText,
              target_role: targetRole,
              previous_role: prevRole,
              allow_external_llm: true
            })
          });
        }

        if (!res.ok) {
          throw new Error(`API returned status ${res.status}`);
        }

        const data = await res.json();
        displayCvAnalysisResult(data);

      } catch (err) {
        console.error('Error analyzing CV:', err);
        alert('Không thể kết nối đến AI Server. Vui lòng kiểm tra lại dịch vụ core-api.');
      } finally {
        btn.disabled = false;
        btn.classList.remove('is-load');
      }
    }

    function displayCvAnalysisResult(data) {
      if (typeof window.setCvWizardStep === 'function') window.setCvWizardStep(3, false);
      document.getElementById('cvEmptyState').style.display = 'none';
      const resArea = document.getElementById('cvResultArea');
      resArea.style.display = 'block';

      // Candidate Header
      document.getElementById('resCvCandidateName').textContent = data.candidate_name || 'Ứng Viên';
      document.getElementById('resCvPrevRole').textContent = data.previous_role || 'Chưa rõ';
      document.getElementById('resCvTargetRole').textContent = data.target_role || 'Chức vụ mục tiêu';
      document.getElementById('resCvMatchPct').textContent = `${data.match_percentage}%`;
      document.getElementById('resCvProgressBar').style.width = `${data.match_percentage}%`;

      if (data.ai_engine) {
        const isGemini = data.ai_engine.includes('Google Gemini');
        const badge = document.getElementById('resCvEngineBadge');
        badge.textContent = isGemini ? `✨ ${data.ai_engine}` : `🤖 ${data.ai_engine}`;
        badge.style.background = isGemini ? 'rgba(99, 102, 241, 0.15)' : 'rgba(16, 185, 129, 0.1)';
        badge.style.color = isGemini ? '#4338ca' : 'var(--green)';
        badge.style.border = isGemini ? '1px solid #818cf8' : 'none';
      }

      // Assessment
      document.getElementById('resCvAssessment').textContent = data.ai_assessment || 'Hồ sơ đã được phân tích theo chuẩn kỹ năng thị trường.';

      // Matched Skills
      const matchedEl = document.getElementById('resCvMatchedSkills');
      const matchedList = data.matched_skills || [];
      matchedEl.innerHTML = matchedList.length > 0
        ? matchedList.map(s => `<span class="chip green" style="font-weight:600">✅ ${s}</span>`).join(' ')
        : '<span style="color:var(--text3);font-size:12px">Chưa tìm thấy kỹ năng khớp yêu cầu</span>';

      // Missing Skills
      const missingEl = document.getElementById('resCvMissingSkills');
      const missingList = data.missing_skills || [];
      missingEl.innerHTML = missingList.length > 0
        ? missingList.map(s => `<span class="chip red" style="font-weight:600">❌ ${s}</span>`).join(' ')
        : '<span style="color:var(--green);font-size:12px">🎉 Hồ sơ đã đáp ứng đầy đủ kỹ năng!</span>';

      // Roadmap
      const roadmapEl = document.getElementById('resCvRoadmapPhases');
      const roadmap = data.learning_roadmap || [];

      roadmapEl.innerHTML = roadmap.map((phase, idx) => {
        const course = phase.course;
        const courseCard = course ? `
      <div style="background:var(--bg2);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px 14px;margin-top:10px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div>
          <div style="font-size:11px;color:var(--primary);font-weight:700">📘 Khóa học chỉ định bù đắp:</div>
          <div style="font-size:13px;font-weight:700;color:var(--text);margin-top:2px">${course.title}</div>
          <div style="font-size:11px;color:var(--text3);margin-top:2px">
            <span>🏫 ${course.src}</span> · 
            <span>⏱ ${course.dur}</span> · 
            <span>💰 ${course.price}</span>
          </div>
        </div>
        <button class="action-btn" onclick="window.open('${course.url || '#'}','_blank')" style="background:var(--primary);color:#fff;border-color:var(--primary);padding:6px 14px;font-weight:600">Đăng Ký Học →</button>
      </div>
    ` : '';

        return `
      <div style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius-sm);padding:16px;position:relative">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <span style="background:var(--primary);color:#fff;font-size:11px;font-weight:800;border-radius:50%;width:22px;height:22px;display:flex;align-items:center;justify-content:center">${idx + 1}</span>
          <div style="font-size:14px;font-weight:800;color:var(--text)">${phase.phase}</div>
        </div>
        <div style="font-size:12px;color:var(--text2);margin-bottom:8px"><strong>Mục tiêu:</strong> ${phase.goal}</div>
        <ul style="padding-left:22px;font-size:12px;color:var(--text2);line-height:1.6">
          ${(phase.actions || []).map(a => `<li>${a}</li>`).join('')}
        </ul>
        ${courseCard}
      </div>
    `;
      }).join('');

      // Scroll to result on mobile/desktop
      resArea.scrollIntoView({ behavior: 'smooth', block: 'start' });

      // ── KHÔNG TỰ GHI CV UPLOAD VÀO BỘ DỮ LIỆU SUPPLY / ANALYTICS ──
      if (data.analytics_persisted === false) {
        return;
      }
      try {
        const detectedSkills = (data.matched_skills && data.matched_skills.length)
          ? data.matched_skills
          : (data.all_detected_skills && data.all_detected_skills.length)
            ? data.all_detected_skills
            : ['Kỹ năng chuyên môn'];

        const candidateCity = (document.getElementById('selectedLocationText')?.textContent?.trim()) || 'Cần Thơ';
        const candName = data.candidate_name || 'Ứng Viên Nộp CV';
        const candCode = data.student_code || `CV26-${Date.now().toString().slice(-4)}`;
        const candRole = data.target_role || data.previous_role || 'Chuyên viên';
        const candMajor = data.major || candRole || 'Công nghệ thông tin';

        const newWorkerRecord = {
          id: candCode,
          name: candName,
          major: candMajor,
          school: 'Ứng viên nộp CV trực tiếp',
          skills: detectedSkills,
          match: candRole,
          location: candidateCity,
          year: '2026',
          status: 'active'
        };

        // Đưa ngay vào danh sách WORKERS_DATA của năm 2026
        if (typeof WORKERS_DATA !== 'undefined' && Array.isArray(WORKERS_DATA)) {
          // Tránh trùng lặp nếu người dùng nhấn phân tích lại
          const exists = WORKERS_DATA.some(w => w.id === candCode);
          if (!exists) {
            WORKERS_DATA.unshift(newWorkerRecord);
          }
        }

        // Tăng bộ đếm CVs/người lao động năm 2026 cho Cả nước và thành phố
        if (typeof SIMULATED_DATA_BY_LOCATION !== 'undefined') {
          const targetLocs = ['Cả nước', candidateCity];
          targetLocs.forEach(locKey => {
            if (SIMULATED_DATA_BY_LOCATION[locKey] && SIMULATED_DATA_BY_LOCATION[locKey]['2026']) {
              SIMULATED_DATA_BY_LOCATION[locKey]['2026'].cvs = (SIMULATED_DATA_BY_LOCATION[locKey]['2026'].cvs || 0) + 1;
            }
          });
        }

        if (typeof applyGlobalLocationQuarterUpdate === 'function') {
          applyGlobalLocationQuarterUpdate();
        }
        if (typeof renderAdminTables === 'function') {
          renderAdminTables();
        }

        if (typeof showJobModalToast === 'function') {
          showJobModalToast(`🎉 Đã lưu hồ sơ CV của ${candName} (${candCode}) vào dữ liệu lao động năm 2026!`);
        }
      } catch (cvSaveErr) {
        console.warn('Lỗi khi lưu CV vào dữ liệu lao động:', cvSaveErr);
      }
    }



    const SKILL_TO_COURSE_MAP = {
      'báo cáo tài chính': 'data_bi_pro',
      'thuế': 'agentic_pro',
      'fast': 'data_bi_pro',
      'kế toán': 'data_bi_pro',
      'kiểm toán': 'data_bi_pro',
      'misa': 'data_bi_pro',
      'sql': 'data_bi_pro',
      'power bi': 'data_bi_pro',
      'dashboard': 'data_bi_pro',
      'dữ liệu lớn': 'data_bi_pro',
      'excel': 'data_bi_pro',
      'lakehouse': 'data_bi_pro',
      'dbt': 'data_bi_pro',
      'data': 'data_bi_pro',
      'agent': 'agentic_pro',
      'langgraph': 'agentic_pro',
      'mcp': 'agentic_pro',
      'workflow': 'agentic_pro',
      'hóa đơn': 'agentic_pro',
      'chứng từ': 'agentic_pro',
      'tự động hóa': 'agentic_pro',
      'n8n': 'agentic_pro',
      'incoterms': 'rag_practice',
      'hải quan': 'rag_practice',
      'xuất nhập khẩu': 'rag_practice',
      'rag': 'rag_practice',
      'vector database': 'rag_practice',
      'chromadb': 'rag_practice',
      'langchain': 'rag_practice',
      'quy trình': 'rag_practice',
      'biểu thuế': 'rag_practice',
      'fastapi': 'rag_practice',
      'mlops': 'mlops_pro',
      'docker': 'mlops_pro',
      'kubernetes': 'mlops_pro',
      'ci/cd': 'mlops_pro',
      'redis': 'mlops_pro',
      'linux': 'mlops_pro',
      'vllm': 'mlops_pro',
      'fine-tuning': 'mlops_pro',
      'pytorch': 'mlops_pro',
      'production': 'mlops_pro',
      'quản lý': 'leader_pro',
      'roi': 'leader_pro',
      'chiến lược': 'leader_pro',
      'chuyển đổi số': 'leader_pro',
      'prompt engineering': 'genai_free',
      'generative ai': 'genai_free',
      'chatgpt': 'genai_free',
      'văn phòng': 'genai_free',
      'llm': 'genai_free'
    };

    function resolveCourseKeyFromText(text) {
      const t = (text || '').toLowerCase();
      if (t.includes('agent') || t.includes('langgraph') || t.includes('workflow') || t.includes('n8n') || t.includes('mcp')) return 'agentic_pro';
      if (t.includes('data') || t.includes('sql') || t.includes('power bi') || t.includes('lakehouse') || t.includes('kế toán')) return 'data_bi_pro';
      if (t.includes('mlops') || t.includes('docker') || t.includes('vllm') || t.includes('kubernetes') || t.includes('pytorch')) return 'mlops_pro';
      if (t.includes('leader') || t.includes('lãnh đạo') || t.includes('roi') || t.includes('chiến lược')) return 'leader_pro';
      if (t.includes('rag') || t.includes('vector') || t.includes('chromadb') || t.includes('assistant')) return 'rag_practice';
      return 'genai_free';
    }

    function isUserPremiumPlan() {
      return localStorage.getItem('skillgap_user_plan') === 'premium';
    }

    function isCourseEnrolled(courseKey) {
      if (courseKey === 'genai_free') return !!localStorage.getItem('enrolled_free_' + courseKey);
      return isUserPremiumPlan() || !!localStorage.getItem('enrolled_premium_' + courseKey);
    }

    function renderCvCourseRecommendations(missingSkills) {
      let recContainer = document.getElementById('cvCourseRecommendations');
      if (!recContainer) {
        const resArea = document.getElementById('cvResultArea');
        if (!resArea) return;
        recContainer = document.createElement('div');
        recContainer.id = 'cvCourseRecommendations';
        resArea.appendChild(recContainer);
      }

      if (!missingSkills || missingSkills.length === 0) {
        recContainer.innerHTML = `
          <div style="margin-top:20px; padding:24px; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; text-align:center;">
            <div style="font-size:15px; font-weight:800; color:#0f172a; margin-bottom:4px;">Hồ sơ đã đáp ứng toàn bộ kỹ năng cốt lõi</div>
            <p style="font-size:13px; color:#64748b; margin:0 0 14px;">Bạn có thể nâng cấp lên các khóa PRO để tăng thu nhập lên 22–40 triệu/tháng.</p>
            <button type="button" onclick="navigate('/courses')" style="background:#0f172a; color:#fff; border:none; padding:9px 20px; border-radius:8px; font-size:12.5px; font-weight:700; cursor:pointer;">Khám phá các khóa PRO →</button>
          </div>`;
        return;
      }

      const recommendedCourses = new Map();
      missingSkills.forEach(skill => {
        const normalizedSkill = skill.trim();
        let matchedKey = null;
        const skillLower = normalizedSkill.toLowerCase();
        const sortedEntries = Object.entries(SKILL_TO_COURSE_MAP).sort((a, b) => b[0].length - a[0].length);
        for (const [keyword, courseKey] of sortedEntries) {
          if (skillLower === keyword || skillLower.includes(keyword)) {
            matchedKey = courseKey;
            break;
          }
        }
        if (!matchedKey) matchedKey = 'genai_free';
        if (!recommendedCourses.has(matchedKey)) recommendedCourses.set(matchedKey, []);
        recommendedCourses.get(matchedKey).push(normalizedSkill);
      });

      // Always ensure at least 2 complementary recommendations (Free foundation + Paid upgrade)
      if (!recommendedCourses.has('genai_free') && recommendedCourses.size < 2) {
        recommendedCourses.set('genai_free', ['Nền tảng AI & Prompting']);
      }

      let cardsHTML = '';
      for (const [courseKey, matchedSkills] of recommendedCourses) {
        const course = MVP_COURSES_DETAILED[courseKey];
        if (!course) continue;

        const enrolled = isCourseEnrolled(courseKey);
        const tierMeta = {
          free: { tag: 'MIỄN PHÍ', tagBg: '#ecfdf5', tagColor: '#047857', accent: '#10b981' },
          practice: { tag: 'THỰC CHIẾN', tagBg: '#fffbeb', tagColor: '#b45309', accent: '#f59e0b' },
          pro: { tag: 'CHUYÊN SÂU PRO', tagBg: '#f5f3ff', tagColor: '#6d28d9', accent: '#7c3aed' }
        }[course.tier] || { tag: 'KHÓA HỌC', tagBg: '#f1f5f9', tagColor: '#334155', accent: '#0f172a' };

        const shortPrice = (course.price || '').split('(')[0].trim();
        let ctaBtn = '';
        if (enrolled) {
          ctaBtn = `<button type="button" onclick="openCourseClassroom('${courseKey}')" style="flex:1; background:#059669; color:#ffffff; border:none; padding:10px 14px; border-radius:8px; font-size:12.5px; font-weight:700; cursor:pointer;">✓ Đã đăng ký · Vào học</button>`;
        } else if (course.tier === 'free') {
          ctaBtn = `<button type="button" onclick="provOpenQuickEnroll('${courseKey}')" style="flex:1; background:#0f172a; color:#ffffff; border:none; padding:10px 14px; border-radius:8px; font-size:12.5px; font-weight:700; cursor:pointer;">Đăng ký Free (0đ)</button>`;
        } else {
          ctaBtn = `<button type="button" onclick="openZaloPayModal('${courseKey}')" style="flex:1; background:#0068ff; color:#ffffff; border:none; padding:10px 14px; border-radius:8px; font-size:12.5px; font-weight:700; cursor:pointer;">Đăng ký qua ZaloPay</button>`;
        }

        cardsHTML += `
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-top:3px solid ${tierMeta.accent}; border-radius:14px; padding:20px; display:flex; flex-direction:column; justify-content:space-between; transition:box-shadow 0.2s, transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 10px 25px rgba(15,23,42,0.06)'" onmouseout="this.style.transform='none'; this.style.boxShadow='none'">
            <div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
                <span style="background:${tierMeta.tagBg}; color:${tierMeta.tagColor}; font-size:10.5px; font-weight:800; padding:3px 9px; border-radius:6px; letter-spacing:0.4px;">${tierMeta.tag}</span>
                <span style="font-size:11.5px; color:#64748b; font-weight:600;">${course.duration.split('(')[0].trim()}</span>
              </div>
              <h4 style="font-size:15px; font-weight:800; color:#0f172a; margin:0 0 10px; line-height:1.4;">${course.title}</h4>
              <div style="background:#f8fafc; border-radius:8px; padding:10px 12px; margin-bottom:14px;">
                <div style="font-size:10.5px; color:#64748b; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; margin-bottom:5px;">Bù đắp kỹ năng thiếu từ CV:</div>
                <div style="display:flex; flex-wrap:wrap; gap:5px;">
                  ${matchedSkills.map(s => `<span style="background:#ffffff; border:1px solid #e2e8f0; color:#0f172a; font-size:11px; font-weight:600; padding:2px 8px; border-radius:6px;">${s}</span>`).join('')}
                </div>
              </div>
            </div>
            <div>
              <div style="display:flex; align-items:baseline; justify-content:space-between; padding-top:10px; border-top:1px solid #f1f5f9; margin-bottom:12px;">
                <span style="font-size:16px; font-weight:900; color:#0f172a;">${shortPrice}</span>
                <span style="font-size:11px; color:#64748b;">${course.tier === 'free' ? 'Miễn phí trọn đời' : 'Hỗ trợ ZaloPay'}</span>
              </div>
              <div style="display:flex; gap:8px;">
                <button type="button" onclick="openCourseDetailModal('${courseKey}')" style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; padding:10px 12px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">Đề cương</button>
                ${ctaBtn}
              </div>
            </div>
          </div>`;
      }

      recContainer.innerHTML = `
        <div style="margin-top:20px; padding:24px; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px;">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:18px; padding-bottom:14px; border-bottom:1px solid #f1f5f9;">
            <div>
              <div style="font-size:11px; font-weight:800; color:#0f766e; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:4px;">Đơn Thuốc Khóa Học Cá Nhân Hóa</div>
              <h3 style="font-size:17px; font-weight:900; color:#0f172a; margin:0;">Gợi Ý Khóa Học Theo ${missingSkills.length} Kỹ Năng Còn Thiếu</h3>
            </div>
            <button type="button" onclick="openZaloPayModal('premium_all_access')" style="background:#f8fafc; color:#0068ff; border:1px solid #bfdbfe; padding:8px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">
              Nâng cấp Premium All-Access (ZaloPay) →
            </button>
          </div>
          <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:16px;">
            ${cardsHTML}
          </div>
        </div>`;
    }

    // ══════════════════════════════════════════════════════
    //  ZALOPAY SANDBOX ("THANH TOÁN THỬ") & FREE → PREMIUM
    // ══════════════════════════════════════════════════════
    let currentPaymentCourseKey = null;
    let currentPaymentBasePrice = 0;
    let currentPaymentDiscountPct = 0;
    let zaloPayTimerInterval = null;

