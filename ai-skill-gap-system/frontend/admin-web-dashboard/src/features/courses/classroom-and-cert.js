    function openCourseClassroom(courseId, modIdx = 0, lessonIdx = 0) {
      let key = 'genai_free';
      if (courseId === 2 || courseId === '2' || courseId === 'prompt_free') key = 'genai_free';
      else if (courseId === 3 || courseId === '3' || courseId === 'rag_practice' || courseId === 'ai_practice_data_lab') key = 'rag_practice';
      else if (courseId === 4 || courseId === '4') key = 'rag_practice';
      else if (courseId === 5 || courseId === '5' || courseId === 'mlops_pro' || courseId === 'ai_pro_data_science') key = 'mlops_pro';
      else if (courseId === 6 || courseId === '6' || courseId === 'leader_pro') key = (MVP_COURSES_DETAILED['leader_pro'] ? 'leader_pro' : 'mlops_pro');
      else if (typeof courseId === 'string' && MVP_COURSES_DETAILED[courseId]) key = courseId;

      currentClmCourseKey = key;
      currentClmModIdx = modIdx;
      currentClmLessonIdx = lessonIdx;

      const course = MVP_COURSES_DETAILED[key] || MVP_COURSES_DETAILED['genai_free'];
      const modal = document.getElementById('courseClassroomModal');
      if (!modal) return;

      // Cập nhật Header
      const titleEl = document.getElementById('clmCourseTitle');
      if (titleEl) titleEl.textContent = course.title;

      const badgeEl = document.getElementById('clmCourseBadge');
      if (badgeEl) {
        badgeEl.textContent = course.tierBadge;
        if (course.tier === 'free') badgeEl.style.background = '#10b981';
        else if (course.tier === 'practice') badgeEl.style.background = '#d97706';
        else badgeEl.style.background = '#7c3aed';
      }

      // Cập nhật Tên học viên
      const studentNameEl = document.getElementById('clmStudentName');
      const studentAvatar = studentNameEl ? studentNameEl.parentElement.previousElementSibling : null;
      let userName = 'Học viên';
      try {
        const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : JSON.parse(localStorage.getItem('current_user') || '{}');
        if (u.full_name && !u.is_guest) userName = u.full_name;
      } catch(e) {}
      if (studentNameEl) studentNameEl.textContent = userName;
      if (studentAvatar) {
        const initials = userName.split(' ').map(p => p[0]).slice(-2).join('').toUpperCase();
        studentAvatar.textContent = initials || 'TH';
      }

      // Đếm số bài học và render Sidebar
      renderClmSyllabus(course);

      // Chọn bài học mặc định
      clmSelectLesson(modIdx, lessonIdx);

      // Mở modal
      modal.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }

    function closeCourseClassroom() {
      const modal = document.getElementById('courseClassroomModal');
      if (modal) modal.style.display = 'none';
      document.body.style.overflow = '';
      if (clmVideoInterval) clearInterval(clmVideoInterval);
      clmVideoPlaying = false;
    }

    function renderClmSyllabus(course) {
      const listEl = document.getElementById('clmSyllabusList');
      const badgeEl = document.getElementById('clmModuleBadge');
      const totalLessonsEl = document.getElementById('clmTotalLessons');
      if (!listEl) return;

      const modules = course.syllabus || [];
      if (badgeEl) badgeEl.textContent = `${modules.length} Modules`;

      let totalLessons = modules.length;
      if (totalLessonsEl) totalLessonsEl.textContent = totalLessons;

      // Lấy tiến độ đã lưu
      const storageKey = `clm_progress_${currentClmCourseKey}`;
      let completedModules = [];
      try {
        completedModules = JSON.parse(localStorage.getItem(storageKey) || '[0]');
      } catch(e) { completedModules = [0]; }

      // Cập nhật thanh tiến độ
      updateClmProgress(completedModules.length, totalLessons);

      listEl.innerHTML = modules.map((mod, idx) => {
        const isCurrent = (idx === currentClmModIdx);
        const isDone = completedModules.includes(idx);
        return `
          <div onclick="clmSelectLesson(${idx}, 0)" style="background:${isCurrent ? '#042f2e' : '#1e293b'}; border:1.5px solid ${isCurrent ? '#10b981' : '#334155'}; border-radius:14px; padding:12px 14px; cursor:pointer; transition:all 0.15s;" onmouseover="if(!${isCurrent}) this.style.borderColor='#0d9488'" onmouseout="if(!${isCurrent}) this.style.borderColor='#334155'">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="font-size:11px; font-weight:800; color:${isCurrent ? '#5eead4' : '#94a3b8'}; text-transform:uppercase;">
                ${mod.module} · ${mod.week}
              </span>
              <span style="font-size:11px; font-weight:700; color:${isDone ? '#10b981' : (isCurrent ? '#5eead4' : '#64748b')};">
                ${isDone ? '✓ Đã xong' : (isCurrent ? '▶ Đang học' : '⏳ Chưa học')}
              </span>
            </div>
            <div style="font-size:12.5px; font-weight:800; color:${isCurrent ? '#ffffff' : '#e2e8f0'}; line-height:1.4; margin-bottom:6px;">
              ${mod.title}
            </div>
            <div style="display:flex; gap:8px; font-size:11px; color:#94a3b8;">
              <span>⏱️ ${mod.duration}</span>
              <span>•</span>
              <span>💻 1 Bài Lab</span>
              <span>•</span>
              <span>📝 Quiz</span>
            </div>
          </div>
        `;
      }).join('');
    }

    function updateClmProgress(doneCount, totalCount) {
      const pct = Math.min(100, Math.round((doneCount / Math.max(1, totalCount)) * 100));
      const pctEl = document.getElementById('clmProgressPct');
      const barEl = document.getElementById('clmProgressBar');
      const countEl = document.getElementById('clmCompletedCount');
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (barEl) barEl.style.width = `${pct}%`;
      if (countEl) countEl.textContent = doneCount;
    }

    function clmSelectLesson(modIdx, lessonIdx) {
      currentClmModIdx = modIdx;
      currentClmLessonIdx = lessonIdx;

      const course = MVP_COURSES_DETAILED[currentClmCourseKey] || MVP_COURSES_DETAILED['genai_free'];
      const mod = course.syllabus[modIdx] || course.syllabus[0];

      // Cập nhật Header bài học
      const modInfoEl = document.getElementById('clmCurrentModuleInfo');
      const lessonTitleEl = document.getElementById('clmCurrentLessonTitle');
      if (modInfoEl) modInfoEl.textContent = `${mod.module} · ${mod.week} (${mod.duration})`;
      if (lessonTitleEl) lessonTitleEl.textContent = mod.title;

      // Cập nhật nội dung Tab 1 (Lý thuyết & Video)
      const notesEl = document.getElementById('clmLectureNotes');
      if (notesEl) {
        notesEl.innerHTML = `
          <p style="margin:0 0 10px 0;">Trong bài học này, bạn sẽ nắm vững toàn bộ kiến thức chuyên sâu và phương pháp giải quyết bài toán:</p>
          <ul style="margin:0 0 14px 0; padding-left:20px; line-height:1.7;">
            ${(mod.lectures || []).map(lec => `<li style="margin-bottom:6px;"><strong>${lec}</strong></li>`).join('')}
          </ul>
          <div style="background:#090d16; border-left:4px solid #10b981; padding:12px 16px; border-radius:8px; margin-top:10px;">
            <div style="font-size:12px; font-weight:800; color:#5eead4; margin-bottom:3px;">💡 MỤC TIÊU SẢN PHẨM BÀN GIAO (DELIVERABLE):</div>
            <div style="color:#ffffff; font-weight:600;">${mod.deliverable}</div>
          </div>
        `;
      }

      // Cập nhật Tab 2 (Lab)
      const labTitleEl = document.getElementById('clmLabTitle');
      const labDescEl = document.getElementById('clmLabDesc');
      if (labTitleEl) labTitleEl.textContent = `Thực Hành: ${mod.lab}`;
      if (labDescEl) labDescEl.textContent = `Áp dụng toàn bộ kiến thức lý thuyết của ${mod.module} để hoàn thành sản phẩm: ${mod.deliverable}.`;

      // Nạp dữ liệu mẫu cho bài Lab
      clmLoadSampleLabData();

      // Cập nhật Tab 3 (Quiz)
      renderClmQuiz();

      // Khởi tạo tin nhắn chào mừng trong Tab 4 (Trợ Giảng AI)
      initClmAssistantChat(mod);

      // Re-render sidebar để highlight bài đang học
      renderClmSyllabus(course);

      // Mặc định về Tab 1
      clmSwitchTab('lecture');
    }

    function clmSwitchTab(tabName) {
      ['lecture', 'lab', 'quiz', 'assistant'].forEach(t => {
        const btn = document.getElementById('clmTabBtn_' + t);
        const content = document.getElementById('clmTabContent_' + t);
        if (btn) {
          if (t === tabName) {
            btn.style.background = '#0d9488';
            btn.style.color = '#ffffff';
            btn.style.fontWeight = '800';
          } else {
            btn.style.background = 'transparent';
            btn.style.color = '#94a3b8';
            btn.style.fontWeight = '700';
          }
        }
        if (content) {
          content.style.display = (t === tabName) ? 'block' : 'none';
        }
      });
    }

    function clmToggleVideoPlay() {
      const btn = document.getElementById('clmBtnPlayVideo');
      const statusText = document.getElementById('clmVideoStatusText');
      const curTimeEl = document.getElementById('clmVideoCurrentTime');
      const bar = document.getElementById('clmVideoTimelineBar');
      if (!btn) return;

      clmVideoPlaying = !clmVideoPlaying;
      if (clmVideoPlaying) {
        btn.textContent = '⏸';
        btn.style.boxShadow = '0 0 40px rgba(16,185,129,0.9)';
        if (statusText) statusText.textContent = 'Đang phát video bài giảng (1080p 60fps)...';
        
        let seconds = 255;
        clmVideoInterval = setInterval(() => {
          seconds += 2;
          const mins = Math.floor(seconds / 60);
          const secs = seconds % 60;
          if (curTimeEl) curTimeEl.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
          if (bar) bar.style.width = `${Math.min(100, Math.round((seconds / 1125) * 100))}%`;
        }, 1000);
      } else {
        btn.textContent = '▶';
        btn.style.boxShadow = '0 0 35px rgba(16,185,129,0.7)';
        if (statusText) statusText.textContent = 'Tạm dừng video bài giảng';
        if (clmVideoInterval) clearInterval(clmVideoInterval);
      }
    }

    function clmLoadSampleLabData() {
      const sysEl = document.getElementById('clmLabSystemPrompt');
      const userEl = document.getElementById('clmLabUserInput');
      const outConsole = document.getElementById('clmLabOutputConsole');

      if (currentClmCourseKey === 'mlops_pro') {
        if (sysEl) sysEl.value = 'Config vLLM Server: model="meta-llama/Llama-3-8B-Instruct", quantization="bitsandbytes-4bit", max_model_len=8192, gpu_memory_utilization=0.92, tensor_parallel_size=1';
        if (userEl) userEl.value = 'Benchmark Test: 100 concurrent requests, stream=True, temperature=0.7, prompt="Hãy lập trình hàm tính chỉ số ROC-AUC bằng Python và tối ưu hóa Numba..."';
      } else if (currentClmCourseKey === 'rag_practice') {
        if (sysEl) sysEl.value = 'Role: RAG Search Agent. Embedding Model: text-embedding-3-small. Vector Store: ChromaDB. Top-k: 3. Search Mode: Hybrid (BM25 + Dense). Prompt: Chỉ trả lời dựa trên context và trích dẫn số trang.';
        if (userEl) userEl.value = 'Tài liệu: Quy chế bảo hành và đổi trả hàng Mekong Cần Thơ (File scan PDF 500 trang)\nCâu hỏi: Khách hàng mua thiết bị nông nghiệp sau 15 ngày bị lỗi thì được đổi mới hay sửa chữa?';
      } else {
        if (sysEl) sysEl.value = 'Bạn là Chuyên gia Pháp chế Doanh nghiệp cấp cao. Nguyên tắc: Không tự giả định, chỉ trích dẫn trực tiếp Điều khoản và Số tiền có trong văn bản. Nếu phát hiện điều khoản phạt vượt trần luật định, hãy cảnh báo [HIGH_RISK].';
        if (userEl) userEl.value = 'Văn bản hợp đồng mua sắm thiết bị văn phòng (Trích đoạn Điều 8):\nĐiều 8.1: Bên Mua thanh toán đợt 1 trong 07 ngày làm việc.\nĐiều 8.2: Trường hợp Bên Bán chậm giao hàng, tiền phạt là 0.5% tổng giá trị hợp đồng cho mỗi ngày chậm trễ (tối đa không quá 30% giá trị hợp đồng).';
      }

      if (outConsole) outConsole.textContent = 'Bấm nút [▶️ Chạy Thực Thi AI] ở trên để quan sát mô hình xử lý trực tiếp...';
    }

    function clmRunLabSimulation() {
      const btn = document.getElementById('clmBtnRunLab');
      const outConsole = document.getElementById('clmLabOutputConsole');
      const timeEl = document.getElementById('clmLabExecutionTime');
      const statusBadge = document.getElementById('clmOutputStatusBadge');
      if (!btn || !outConsole) return;

      btn.disabled = true;
      btn.style.opacity = '0.7';
      if (statusBadge) {
        statusBadge.textContent = '⚡ Đang thực thi mô hình AI...';
        statusBadge.style.color = '#f59e0b';
      }
      outConsole.textContent = '⏳ Đang khởi tạo kết nối mô hình và xử lý dữ liệu đầu vào...\n';

      setTimeout(() => {
        let outputText = '';
        if (currentClmCourseKey === 'mlops_pro') {
          outputText = `[vLLM Inference Engine] Initializing GPU Worker 0 (NVIDIA A10G 24GB)...\n` +
            `[PagedAttention] Allocated 4,096 KV Cache blocks in non-contiguous memory.\n` +
            `[Benchmark Results - 100 Concurrent Requests]:\n` +
            `------------------------------------------------------------\n` +
            `✔ TTFT (Time To First Token): 48.2 ms\n` +
            `✔ P99 Latency: 64.5 ms\n` +
            `✔ Generation Throughput: 1,480.2 tokens/sec\n` +
            `✔ VRAM Usage: 16.2 GB / 24.0 GB (Tiết kiệm 67.5% so với Full Precision)\n` +
            `✔ Model Status: PRODUCTION READY (Passed load test under Kubernetes HPA)`;
        } else if (currentClmCourseKey === 'agentic_pro') {
          outputText = `[LangGraph Execution Trace] Thread ID: ag_2026_889 | Trace logged to LangFuse\n` +
            `[Node 1: InvoiceOCR] Extracted Total: 145,000,000 VND | Tax ID: 1800xxxxxx ✔\n` +
            `[Node 2: ERP_MCP_Check] Called mcp://erp/po/PO-412 -> Matched 100% (Diff: 0 VND) ✔\n` +
            `[Node 3: GuardrailPolicy] Checked PII Masking & Budget Limit (>100M VND requires Human Approval)\n` +
            `------------------------------------------------------------\n` +
            `⏸ INTERRUPT (Human-in-the-Loop): State saved to Postgres Checkpointer.\n` +
            `Đã gửi thẻ phê duyệt tự động tới Zalo/Slack Giám đốc Tài chính.\n` +
            `✔ Latency: 1.42s | Token Cost: $0.004 | Status: SAFE & VERIFIED`;
        } else if (currentClmCourseKey === 'data_bi_pro') {
          outputText = `[Text-to-SQL Copilot] Parsed intent -> Generating DuckDB SQL Query...\n` +
            `SELECT r.province, ROUND(SUM(f.net_profit)/1e9, 2) AS profit_ty_vnd, growth_pct\n` +
            `FROM fact_orders f JOIN dim_region r ON f.region_id = r.id\n` +
            `WHERE f.quarter = '2026-Q3' GROUP BY 1 ORDER BY 2 DESC;\n` +
            `------------------------------------------------------------\n` +
            `KẾT QUẢ TỪ 5,240,000 BẢN GHI (Query Time: 0.14s):\n` +
            `• Cần Thơ: 42.8 Tỷ VNĐ (+18.4% YoY) — Dẫn đầu vùng\n` +
            `• Long An: 36.1 Tỷ VNĐ (+14.2% YoY) | An Giang: 24.5 Tỷ VNĐ (+11.0%)\n` +
            `• Top 2 ngành tăng trưởng: Thủy sản chế biến (+24.6%) & Logistics lạnh (+19.8%).`;
        } else if (currentClmCourseKey === 'leader_pro') {
          outputText = `[Enterprise AI ROI Simulator] Analyzing 36-Month Cashflow & TCO...\n` +
            `------------------------------------------------------------\n` +
            `• Giờ công tiết kiệm (Automation 78%): 327 giờ/tháng (~490 triệu VNĐ/năm)\n` +
            `• Tổng chi phí sở hữu (TCO gồm API, Sandbox, Training): 180 triệu VNĐ/năm\n` +
            `• Net Benefit Năm 1: +310 triệu VNĐ | ROI: 172% | Payback Period: 4.4 tháng\n` +
            `• Rủi ro bảo mật: Đã kiểm soát bằng Enterprise Data Sandbox (Zero Data Retention).`;
        } else if (currentClmCourseKey === 'rag_practice') {
          outputText = `[Data Ingestion] RecursiveCharacterTextSplitter: 500 chars, 50 overlap -> Generated 18 chunks.\n` +
            `[Embeddings] Model 'text-embedding-3-small': Vector dimension = 1536.\n` +
            `[ChromaDB] Querying HNSW index with Cosine metric...\n` +
            `------------------------------------------------------------\n` +
            `Top 1 Match (Score 0.914): [Trang 42, Khoản 3.1] "Khách hàng mua máy nông nghiệp được ĐỔI MỚI 100% trong 30 ngày đầu nếu lỗi do nhà sản xuất."\n` +
            `Top 2 Match (Score 0.865): [Trang 43, Khoản 3.2] "Chi phí vận chuyển đổi mới do Công ty Mekong chi trả toàn bộ."\n` +
            `------------------------------------------------------------\n` +
            `[Final Answer Generated by AI]:\n` +
            `Căn cứ theo [Trang 42, Khoản 3.1] của Quy chế bảo hành Mekong Cần Thơ, khách hàng mua thiết bị sau 15 ngày gặp lỗi từ nhà sản xuất sẽ được ĐỔI MỚI 100% sản phẩm (không phải sửa chữa), và được miễn phí vận chuyển [Trang 43]. Độ trễ: 1.18s.`;
        } else {
          outputText = `[System Prompt Loaded]: Vai trò Chuyên viên Pháp chế. Ràng buộc: Trích dẫn chính xác, cảnh báo rủi ro.\n` +
            `[Chain-of-Thought Reasoning]:\n` +
            `1. Rà soát Điều 8.1: Thời hạn thanh toán 7 ngày làm việc -> Hợp lệ theo tập quán thương mại.\n` +
            `2. Rà soát Điều 8.2: Mức phạt 0.5%/ngày, trần 30% giá trị hợp đồng.\n` +
            `   - Đối chiếu Luật Thương mại 2005 (Điều 301): Tổng mức phạt vi phạm nghĩa vụ hợp đồng không được vượt quá 8% giá trị phần nghĩa vụ bị vi phạm.\n` +
            `   - Đánh giá: Mức trần 30% là TRÁI PHÁP LUẬT và vô hiệu một phần.\n` +
            `------------------------------------------------------------\n` +
            `[BẢNG CẢNH BÁO RỦI RO PHÁP LÝ XUẤT RA EXCEL/MARKDOWN]:\n` +
            `| Điều khoản | Nội dung trong HĐ | Đánh giá rủi ro | Kiến nghị sửa đổi |\n` +
            `| Điều 8.2 | Phạt tối đa 30% | 🔴 HIGH_RISK | Sửa thành: 'Tối đa không quá 8% giá trị phần nghĩa vụ vi phạm' |\n` +
            `| Điều 8.1 | Thanh toán 7 ngày | 🟢 AN TOÀN | Giữ nguyên |\n` +
            `\n✔ Thời gian thực thi: 1.45s • Tokens consumed: 342 tokens • Độ chính xác: 100%`;
        }

        outConsole.textContent = outputText;
        if (timeEl) timeEl.textContent = `Độ trễ: 1.25s • Tokens: 342 • Trạng thái: 200 OK`;
        if (statusBadge) {
          statusBadge.textContent = '● Hoàn thành xuất sắc';
          statusBadge.style.color = '#10b981';
        }
        btn.disabled = false;
        btn.style.opacity = '1';
      }, 700);
    }

    function clmSubmitLab() {
      const storageKey = `clm_progress_${currentClmCourseKey}`;
      let completedModules = [];
      try {
        completedModules = JSON.parse(localStorage.getItem(storageKey) || '[0]');
      } catch(e) { completedModules = [0]; }

      if (!completedModules.includes(currentClmModIdx)) {
        completedModules.push(currentClmModIdx);
        localStorage.setItem(storageKey, JSON.stringify(completedModules));
      }

      const course = MVP_COURSES_DETAILED[currentClmCourseKey] || MVP_COURSES_DETAILED['genai_free'];
      renderClmSyllabus(course);

      alert(`🎉 XUẤT SẮC! BÀI LAB CỦA BẠN ĐÃ ĐƯỢC CHẤM ĐIỂM: 100/100\n\n` +
        `Hệ thống Skill Lens Lab đã ghi nhận bạn hoàn thành: ${course.syllabus[currentClmModIdx]?.title}\n` +
        `Tiến độ khóa học đã được cập nhật thành công!`);
    }

    function renderClmQuiz() {
      const quizList = document.getElementById('clmQuizQuestionsList');
      const scoreBadge = document.getElementById('clmQuizScoreBadge');
      if (!quizList) return;

      const questions = CLM_QUIZ_DATA[currentClmCourseKey] || CLM_QUIZ_DATA['genai_free'];
      if (scoreBadge) scoreBadge.textContent = `Tổng cộng: ${questions.length} câu trắc nghiệm`;

      quizList.innerHTML = questions.map((q, qIdx) => `
        <div style="background:#090d16; border:1px solid #334155; border-radius:14px; padding:16px 20px;">
          <div style="font-size:13.5px; font-weight:800; color:#f8fafc; margin-bottom:12px;">
            Câu ${qIdx + 1}: ${q.q}
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">
            ${q.options.map((opt, optIdx) => `
              <label style="display:flex; align-items:center; gap:10px; background:#1e293b; padding:10px 14px; border-radius:10px; cursor:pointer; font-size:13px; color:#cbd5e1; border:1px solid transparent; transition:all 0.15s;" onmouseover="this.style.borderColor='#10b981'" onmouseout="this.style.borderColor='transparent'">
                <input type="radio" name="clm_q_${qIdx}" value="${optIdx}" style="accent-color:#10b981; width:16px; height:16px;" />
                <span>${opt}</span>
              </label>
            `).join('')}
          </div>
          <button type="button" onclick="clmCheckQuestion(${qIdx})" style="background:#0f172a; color:#5eead4; border:1px solid #0d9488; padding:6px 16px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">
            Kiểm tra đáp án
          </button>
          <div id="clmQuizFeedback_${qIdx}" style="display:none; margin-top:10px; padding:10px 14px; border-radius:8px; font-size:12.5px; line-height:1.5;"></div>
        </div>
      `).join('');
    }

    function clmCheckQuestion(qIdx) {
      const questions = CLM_QUIZ_DATA[currentClmCourseKey] || CLM_QUIZ_DATA['genai_free'];
      const q = questions[qIdx];
      const selected = document.querySelector(`input[name="clm_q_${qIdx}"]:checked`);
      const fb = document.getElementById(`clmQuizFeedback_${qIdx}`);
      if (!fb) return;

      if (!selected) {
        fb.style.display = 'block';
        fb.style.background = '#451a03';
        fb.style.color = '#fde68a';
        fb.textContent = 'Vui lòng chọn 1 phương án trước khi kiểm tra!';
        return;
      }

      fb.style.display = 'block';
      if (parseInt(selected.value) === q.correct) {
        fb.style.background = '#064e3b';
        fb.style.color = '#a7f3d0';
        fb.innerHTML = `<strong>✔ CHÍNH XÁC!</strong> ${q.explain}`;
      } else {
        fb.style.background = '#450a0a';
        fb.style.color = '#fecaca';
        fb.innerHTML = `<strong>✖ CHƯA CHÍNH XÁC!</strong> Đáp án đúng là phương án ${String.fromCharCode(65 + q.correct)}. ${q.explain}`;
      }
    }

    function initClmAssistantChat(mod) {
      const box = document.getElementById('clmAssistantChatBox');
      if (!box) return;

      box.innerHTML = `
        <div style="align-self:flex-start; max-width:85%; background:#090d16; border:1px solid #1e293b; border-radius:14px; padding:12px 16px; font-size:13px; color:#f1f5f9; line-height:1.55;">
          <strong>🤖 Trợ Giảng AI:</strong> Xin chào bạn! Tôi là Trợ Giảng phụ trách <strong>${mod.module}: ${mod.title}</strong>. Bạn đang gặp vướng mắc ở phần bài giảng video, bài tập Lab hay cần giải thích lại khái niệm nào? Tôi luôn sẵn sàng hỗ trợ bạn 24/7!
        </div>
      `;
    }

    function clmQuickAsk(text) {
      const input = document.getElementById('clmAssistantInput');
      if (input) input.value = text;
      clmSendAssistantMessage();
    }

    function clmSendAssistantMessage() {
      const input = document.getElementById('clmAssistantInput');
      const box = document.getElementById('clmAssistantChatBox');
      if (!input || !box) return;

      const q = input.value.trim();
      if (!q) return;

      // Append user msg
      box.innerHTML += `
        <div style="align-self:flex-end; max-width:80%; background:#0d9488; color:#ffffff; border-radius:14px; padding:10px 16px; font-size:13px; line-height:1.5;">
          ${q}
        </div>
      `;
      input.value = '';
      box.scrollTop = box.scrollHeight;

      // Simulate AI response
      setTimeout(() => {
        let answer = '';
        if (q.includes('ví dụ') || q.includes('thực tế')) {
          answer = '<strong>[Trợ Giảng AI]:</strong> Ví dụ trực quan: Giống như bạn giao việc cho một nhân viên mới. Nếu bạn chỉ nói "Hợp đồng này có sao không?" (Prompt sơ sài), họ sẽ trả lời qua loa. Nhưng nếu bạn giao nhiệm vụ: "Em là chuyên viên pháp chế, hãy đối chiếu Điều 8.2 với Điều 301 Luật Thương mại 2005 và xuất bảng cảnh báo" (System Prompt chuẩn 5 thành phần), kết quả nhận được sẽ hoàn hảo 100%.';
        } else if (q.includes('công việc') || q.includes('văn phòng')) {
          answer = '<strong>[Trợ Giảng AI]:</strong> Trong công việc văn phòng hàng ngày, bạn có thể lưu sẵn template prompt này vào Bookmark. Mỗi khi nhận hợp đồng mua sắm hay báo giá thầu từ đối tác, bạn chỉ cần dán nội dung vào là hệ thống tự động bóc tách 100% điều khoản phạt và số tiền trong 30 giây.';
        } else if (q.includes('lỗi')) {
          answer = '<strong>[Trợ Giảng AI]:</strong> 3 lỗi kinh điển học viên hay mắc phải: 1. Để System Prompt quá chung chung; 2. Không giới hạn ranh giới (dẫn tới AI tự suy diễn thông tin không có trong văn bản); 3. Quên yêu cầu định dạng đầu ra dạng bảng Markdown dẫn tới text bị rối mắt.';
        } else {
          answer = `<strong>[Trợ Giảng AI]:</strong> Câu hỏi rất thực tế! Trong bài học này, trọng tâm là biến tư duy lý thuyết thành phản xạ làm việc hàng ngày. Bạn hãy làm thử bài Lab ở Tab bên cạnh, nạp dữ liệu mẫu và bấm chạy để xem AI phản hồi trực quan nhé!`;
        }

        box.innerHTML += `
          <div style="align-self:flex-start; max-width:85%; background:#090d16; border:1px solid #1e293b; border-radius:14px; padding:12px 16px; font-size:13px; color:#f1f5f9; line-height:1.55;">
            ${answer}
          </div>
        `;
        box.scrollTop = box.scrollHeight;
      }, 400);
    }

    // ══════════════════════════════════════════════════════════════════════
    // KỲ THI ĐÁNH GIÁ ĐIỀU KIỆN TỐT NGHIỆP & LỊCH NHẮC HỌC THÔNG MINH
    // ══════════════════════════════════════════════════════════════════════
    const CLM_EXAM_QUESTIONS = [
      {
        id: 0,
        topic: "Bản Chất LLM & Hiện Tượng Ảo Giác",
        question: "Khi bạn yêu cầu AI phân tích dữ liệu bảng kế toán nội bộ và AI đưa ra một kết luận số liệu rất tự tin nhưng khi kiểm tra lại thì không khớp với dữ liệu gốc, nguyên nhân cốt lõi là gì và bạn nên xử lý ra sao?",
        options: [
          { key: "A", text: "LLM sinh từ theo xác suất thống kê (Next Token Prediction), không có bộ nhớ sự thật tuyệt đối. Cần bổ sung quy tắc kiểm chứng chéo (Human-in-the-loop) và yêu cầu AI trích dẫn nguồn số liệu.", correct: true },
          { key: "B", text: "Do mô hình AI bị lỗi phần cứng tại trung tâm dữ liệu, chỉ cần gửi lại đúng câu lệnh đó lần thứ hai là sẽ có kết quả chính xác 100%.", correct: false },
          { key: "C", text: "Do câu lệnh chưa dùng chữ IN HOA để cảnh báo AI không được tính sai.", correct: false },
          { key: "D", text: "Mô hình AI luôn luôn đúng, số liệu sai là do bảng kế toán ban đầu bị lỗi định dạng.", correct: false }
        ],
        explanation: "Đáp án đúng là A. Bản chất của các mô hình ngôn ngữ lớn là dự đoán token tiếp theo có khả năng xuất hiện cao nhất theo xác suất. Để triệt tiêu ảo giác, nguyên tắc cốt tử là kết hợp cơ chế kiểm chứng (Human-in-the-loop) và cung cấp Ground Truth data."
      },
      {
        id: 1,
        topic: "Kỹ Thuật Prompting Chuyên Sâu",
        question: "Kỹ thuật Prompting nào hiệu quả nhất khi bạn muốn LLM trích xuất thông tin khách hàng và BẮT BUỘC trả về đúng cấu trúc chuẩn JSON (không kèm văn bản mở đầu hay kết thúc)?",
        options: [
          { key: "A", text: "Chỉ gõ câu lệnh: 'Hãy chuyển văn bản này thành JSON nhanh lên'.", correct: false },
          { key: "B", text: "Dùng kỹ thuật Zero-shot và hy vọng AI tự suy luận đúng định dạng trường.", correct: false },
          { key: "C", text: "Kết hợp Role Prompting + Few-Shot (cung cấp 1-2 ví dụ mẫu Input/Output chuẩn JSON) + System Prompt quy định rõ 'Only return valid raw JSON without markdown formatting'.", correct: true },
          { key: "D", text: "Viết prompt thật dài trên 500 từ kể câu chuyện về công ty.", correct: false }
        ],
        explanation: "Đáp án đúng là C. Kỹ thuật Few-shot kết hợp ràng buộc cấu trúc rõ ràng trong System Prompt là phương pháp chuẩn mực quốc tế để cố định định dạng đầu ra cho máy đọc (machine-readable output)."
      },
      {
        id: 2,
        topic: "Bảo Mật & Tuân Thủ Dữ Liệu Doanh Nghiệp",
        question: "Hành động nào sau đây bị NGHIÊM CẤM tuyệt đối khi nhân viên sử dụng các công cụ AI công cộng (Public Free ChatGPT / Claude)?",
        options: [
          { key: "A", text: "Yêu cầu AI sửa lỗi chính tả và hành văn cho một đoạn thư chúc mừng sinh nhật đối tác.", correct: false },
          { key: "B", text: "Dán trực tiếp toàn bộ báo cáo tài chính nội bộ chưa công bố hoặc danh sách dữ liệu định danh khách hàng (PII) vào khung chat.", correct: true },
          { key: "C", text: "Hỏi AI về công thức tính hàm VLOOKUP / XLOOKUP trong Excel.", correct: false },
          { key: "D", text: "Yêu cầu AI dịch một tài liệu kỹ thuật nguồn mở từ tiếng Anh sang tiếng Việt.", correct: false }
        ],
        explanation: "Đáp án đúng là B. Khi sử dụng phiên bản AI công cộng miễn phí, dữ liệu nhập vào có thể được nhà cung cấp lưu trữ để tái huấn luyện mô hình. Việc chia sẻ dữ liệu mật hoặc PII vi phạm nghiêm trọng Luật An ninh mạng và Nghị định 13/2023/NĐ-CP."
      },
      {
        id: 3,
        topic: "Kỹ Thuật Chain-of-Thought (Suy Nghĩ Từng Bước)",
        question: "Kỹ thuật 'Chain-of-Thought' (Yêu cầu AI suy nghĩ và giải trình từng bước trước khi đưa ra kết luận) đem lại hiệu quả tối ưu nhất trong trường hợp nào?",
        options: [
          { key: "A", text: "Dịch một từ vựng đơn lẻ từ tiếng Anh sang tiếng Pháp.", correct: false },
          { key: "B", text: "Yêu cầu AI chào hỏi một câu thân thiện buổi sáng.", correct: false },
          { key: "C", text: "Tạo một danh sách 5 ý tưởng đặt tên cho sản phẩm nước giải khát.", correct: false },
          { key: "D", text: "Giải quyết bài toán phân tích logic đa tầng, dự báo tài chính theo nhiều kịch bản hoặc suy luận quyết định kinh doanh phức tạp.", correct: true }
        ],
        explanation: "Đáp án đúng là D. Chain-of-Thought buộc mô hình phân bổ thêm tính toán (Tokens) để lần lượt giải quyết từng nút thắt logic, giảm thiểu đến 80% sai lầm suy luận đối với các bài toán phức tạp."
      },
      {
        id: 4,
        topic: "Phòng Chống Prompt Injection & Đạo Đức AI",
        question: "Để ngăn chặn nguy cơ người dùng bên ngoài thao túng ghi đè câu lệnh hệ thống (Prompt Injection Attack) khi triển khai AI Assistant, giải pháp kiến trúc nào là tối ưu nhất?",
        options: [
          { key: "A", text: "Phân tách rõ ràng ngữ cảnh hệ thống và dữ liệu người dùng bằng các thẻ phân tách (delimiters như ###, xml tags), kết hợp lớp kiểm duyệt an toàn (Safety Guardrails / Moderation API).", correct: true },
          { key: "B", text: "Xóa bỏ hoàn toàn System Prompt và để người dùng tự do trò chuyện.", correct: false },
          { key: "C", text: "Chặn tất cả các câu hỏi của người dùng có chứa từ 'Hãy'.", correct: false },
          { key: "D", text: "Không cần xử lý vì các mô hình AI hiện đại không bao giờ bị lừa.", correct: false }
        ],
        explanation: "Đáp án đúng là A. Phân tách ngữ cảnh bằng delimiter kết hợp kiến trúc đa tầng (Input Guardrails & Output Validation) là chuẩn mực bảo mật hàng đầu chống lại Prompt Injection năm 2026."
      }
    ];

    let clmUserExamAnswers = {};

    function clmRequestCertificate() {
      const storageKey = 'clm_cert_exam_passed_' + currentClmCourseKey;
      const isPassed = (localStorage.getItem(storageKey) === 'true');

      if (isPassed) {
        // Đã qua bài thi điều kiện -> Mở thẳng giấy chứng nhận
        openCourseCertificateModal();
      } else {
        // Chưa thi hoặc chưa đạt -> Mở Modal Kỳ thi Đánh giá Điều kiện Tốt nghiệp
        clmOpenCertExam();
      }
    }

    function clmOpenCertExam() {
      const modal = document.getElementById('courseCertExamModal');
      const container = document.getElementById('examQuestionsContainer');
      const studentNameEl = document.getElementById('examStudentName');
      const resultBox = document.getElementById('examResultBox');
      const submitBtn = document.getElementById('btnSubmitExam');
      if (!modal || !container) return;

      clmUserExamAnswers = {};
      if (resultBox) resultBox.style.display = 'none';
      if (submitBtn) {
        submitBtn.style.display = 'inline-flex';
        submitBtn.textContent = '📤 Nộp Bài Thi & Chấm Điểm';
      }

      let userName = 'Học viên';
      try {
        const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : JSON.parse(localStorage.getItem('current_user') || '{}');
        if (u.full_name && !u.is_guest) userName = u.full_name;
      } catch(e) {}
      if (studentNameEl) studentNameEl.textContent = userName;

      // Render 5 câu hỏi
      container.innerHTML = CLM_EXAM_QUESTIONS.map((q, qIdx) => `
        <div style="background:#1e293b; border:1px solid #334155; border-radius:16px; padding:18px 20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="background:#042f2e; color:#5eead4; font-size:11px; font-weight:800; padding:2px 10px; border-radius:9999px;">
              CÂU ${qIdx + 1}/5 · ${q.topic}
            </span>
            <span style="font-size:11.5px; color:#94a3b8;">20 Điểm</span>
          </div>
          <div style="font-size:14px; font-weight:700; color:#ffffff; line-height:1.5; margin-bottom:14px;">
            ${q.question}
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${q.options.map(opt => `
              <label id="examOptLabel_${q.id}_${opt.key}" style="background:#0f172a; border:1.5px solid #334155; border-radius:12px; padding:10px 14px; display:flex; align-items:flex-start; gap:10px; cursor:pointer; transition:all 0.15s;" onmouseover="this.style.borderColor='#0d9488'" onmouseout="if(!document.getElementById('examRadio_${q.id}_${opt.key}').checked) this.style.borderColor='#334155'">
                <input type="radio" id="examRadio_${q.id}_${opt.key}" name="examQ_${q.id}" value="${opt.key}" onchange="clmSelectExamAnswer(${q.id}, '${opt.key}')" style="margin-top:3px; accent-color:#10b981;">
                <span style="font-size:13px; color:#e2e8f0; line-height:1.45;">
                  <strong style="color:#5eead4;">${opt.key}.</strong> ${opt.text}
                </span>
              </label>
            `).join('')}
          </div>
          <div id="examFeedback_${q.id}" style="display:none; margin-top:12px; padding:10px 14px; border-radius:10px; font-size:12.5px; line-height:1.45;"></div>
        </div>
      `).join('');

      modal.style.display = 'flex';
    }

    function clmCloseCertExam() {
      const modal = document.getElementById('courseCertExamModal');
      if (modal) modal.style.display = 'none';
    }

    function clmSelectExamAnswer(qId, key) {
      clmUserExamAnswers[qId] = key;
      // Highlight selected label
      const labels = document.querySelectorAll(`[id^="examOptLabel_${qId}_"]`);
      labels.forEach(l => {
        l.style.borderColor = '#334155';
        l.style.background = '#0f172a';
      });
      const selected = document.getElementById(`examOptLabel_${qId}_${key}`);
      if (selected) {
        selected.style.borderColor = '#10b981';
        selected.style.background = '#042f2e';
      }
    }

    function clmSubmitCertExam() {
      // Kiểm tra xem đã trả lời đủ 5 câu chưa
      const answeredCount = Object.keys(clmUserExamAnswers).length;
      if (answeredCount < CLM_EXAM_QUESTIONS.length) {
        alert(`Bạn mới trả lời ${answeredCount}/${CLM_EXAM_QUESTIONS.length} câu. Vui lòng hoàn thành đủ 5 câu trước khi nộp bài!`);
        return;
      }

      let correctCount = 0;
      CLM_EXAM_QUESTIONS.forEach(q => {
        const userKey = clmUserExamAnswers[q.id];
        const correctOpt = q.options.find(o => o.correct);
        const feedbackEl = document.getElementById(`examFeedback_${q.id}`);

        if (userKey === correctOpt.key) {
          correctCount++;
          if (feedbackEl) {
            feedbackEl.style.display = 'block';
            feedbackEl.style.background = 'rgba(16,185,129,0.15)';
            feedbackEl.style.border = '1px solid #10b981';
            feedbackEl.style.color = '#a7f3d0';
            feedbackEl.innerHTML = `✓ <strong>Chính xác!</strong> ${q.explanation}`;
          }
        } else {
          if (feedbackEl) {
            feedbackEl.style.display = 'block';
            feedbackEl.style.background = 'rgba(239,68,68,0.15)';
            feedbackEl.style.border = '1px solid #ef4444';
            feedbackEl.style.color = '#fca5a5';
            feedbackEl.innerHTML = `✗ <strong>Chưa chính xác!</strong> Đáp án đúng là <strong>${correctOpt.key}</strong>. ${q.explanation}`;
          }
        }
      });

      const scorePct = Math.round((correctCount / CLM_EXAM_QUESTIONS.length) * 100);
      const isPassed = (scorePct >= 80);
      const storageKey = 'clm_cert_exam_passed_' + currentClmCourseKey;

      const resultBox = document.getElementById('examResultBox');
      const submitBtn = document.getElementById('btnSubmitExam');

      if (isPassed) {
        localStorage.setItem(storageKey, 'true');
        // Cập nhật trạng thái topbar
        const topCertBtn = document.getElementById('clmTopCertBtn');
        if (topCertBtn) {
          topCertBtn.innerHTML = '<span>📜</span> Nhận Chứng Chỉ (Đã Đạt)';
          topCertBtn.style.background = 'linear-gradient(135deg, #10b981, #059669)';
        }
        const condStatus = document.getElementById('clmCertConditionStatus');
        if (condStatus) {
          condStatus.textContent = '🎉 Đã đạt chuẩn tốt nghiệp (100% Sẵn sàng cấp bằng)';
          condStatus.style.color = '#5eead4';
        }

        if (resultBox) {
          resultBox.style.display = 'block';
          resultBox.innerHTML = `
            <div style="background:linear-gradient(135deg, #042f2e 0%, #064e3b 100%); border:1.5px solid #10b981; border-radius:18px; padding:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
              <div>
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                  <span style="background:#10b981; color:#ffffff; font-size:11px; font-weight:900; padding:2px 10px; border-radius:9999px;">
                    🎉 ĐỦ ĐIỀU KIỆN TỐT NGHIỆP
                  </span>
                  <span style="color:#5eead4; font-size:12px; font-weight:700;">Xếp loại: Xuất sắc</span>
                </div>
                <div style="font-size:20px; font-weight:900; color:#ffffff;">
                  Kết quả: ${correctCount}/${CLM_EXAM_QUESTIONS.length} Câu Đúng (${scorePct} Điểm)
                </div>
                <div style="font-size:12.5px; color:#ccfbf1; margin-top:4px;">
                  Chúc mừng bạn đã chứng minh năng lực thực tế. Giấy Chứng Nhận Vàng Kim chính thức đã được mở khóa!
                </div>
              </div>
              <button type="button" onclick="clmCloseCertExam(); openCourseCertificateModal();" style="background:linear-gradient(135deg, #f59e0b, #d97706); color:#ffffff; border:none; padding:12px 24px; border-radius:9999px; font-size:13.5px; font-weight:900; cursor:pointer; display:inline-flex; align-items:center; gap:8px; box-shadow:0 6px 20px rgba(245,158,11,0.4); text-transform:uppercase;">
                <span>🎓</span> Mở Giấy Chứng Nhận Ngay
              </button>
            </div>
          `;
        }
        if (submitBtn) submitBtn.style.display = 'none';
      } else {
        if (resultBox) {
          resultBox.style.display = 'block';
          resultBox.innerHTML = `
            <div style="background:#450a0a; border:1.5px solid #ef4444; border-radius:18px; padding:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
              <div>
                <div style="font-size:18px; font-weight:900; color:#fca5a5; margin-bottom:4px;">
                  Kết quả: ${correctCount}/${CLM_EXAM_QUESTIONS.length} Câu Đúng (${scorePct} Điểm) — Chưa Đạt Chuẩn (&ge;80%)
                </div>
                <div style="font-size:12.5px; color:#fecaca;">
                  Để bảo vệ uy tín chất lượng chứng nhận của Học viện, bạn cần đạt tối thiểu 4/5 câu. Vui lòng xem giải thích các câu sai ở trên và thử lại!
                </div>
              </div>
              <button type="button" onclick="clmOpenCertExam()" style="background:#ef4444; color:#ffffff; border:none; padding:10px 20px; border-radius:12px; font-size:13px; font-weight:800; cursor:pointer;">
                🔄 Thi Lại Ngay
              </button>
            </div>
          `;
        }
      }
    }

    // ── LỊCH NHẮC HỌC THÔNG MINH CONTROLLERS ──
    function clmOpenReminderModal() {
      const modal = document.getElementById('clmReminderModal');
      if (modal) modal.style.display = 'flex';
    }

    function clmCloseReminderModal() {
      const modal = document.getElementById('clmReminderModal');
      if (modal) modal.style.display = 'none';
    }

    function clmSaveReminderSettings() {
      const selectedTimeEl = document.querySelector('input[name="clmReminderTime"]:checked');
      const timeVal = selectedTimeEl ? selectedTimeEl.value : '20:00';
      
      const nextSchedEl = document.getElementById('clmNextSchedule');
      if (nextSchedEl) nextSchedEl.textContent = `${timeVal} tối nay`;

      const badge = document.getElementById('clmReminderBadge');
      if (badge) {
        badge.textContent = `✓ Đã bật nhắc học (${timeVal})`;
        badge.style.color = '#10b981';
      }

      clmCloseReminderModal();
      alert(`🎉 Đã kích hoạt lịch nhắc học thành công!
Hệ thống sẽ tự động gửi tóm tắt bài giảng & link thực hành vào lúc ${timeVal} mỗi ngày để giúp bạn duy trì chuỗi Streak!`);
    }

    // ── CÁC CÔNG CỤ NÂNG CẤP KHÓA THỰC CHIẾN (COLAB, REPO STARTER KIT, REVIEW) ──
    function clmOpenColab() {
      const confirmed = confirm("🚀 Mở Google Colab Notebook thực hành GPU T4 miễn phí?\n\nNotebook đã được cấu hình sẵn môi trường Python 3.11, LangChain, ChromaDB và dữ liệu mẫu chuỗi cung ứng ĐBSCL.");
      if (confirmed) {
        window.open("https://colab.research.google.com/drive/1_SkillGapAI_Enterprise_RAG_ChromaDB_2026", "_blank");
      }
    }

    function clmDownloadStarterKit() {
      alert("📦 Đang tải trọn bộ Starter Kit RAG Doanh Nghiệp (FastAPI + ChromaDB + Docker Compose)!\n\nMã nguồn hoàn chỉnh trị giá 2.500.000đ được cấp bản quyền mã nguồn mở sử dụng trọn đời cho dự án của bạn.");
    }

    function clmRequestCodeReview() {
      alert("👨‍💻 Yêu Cầu 1-on-1 Code Review Đã Được Ghi Nhận!\n\nSenior AI Architect (ThS. Hoàng Anh Tuấn) sẽ liên hệ qua email/Zalo của bạn trong vòng 24h để hẹn phiên review trực tiếp đồ án RAG.");
    }

    function openCourseCertificateModal() {
      const modal = document.getElementById('courseCertificateModal');
      if (!modal) return;

      const course = MVP_COURSES_DETAILED[currentClmCourseKey] || MVP_COURSES_DETAILED['genai_free'];
      const studentEl = document.getElementById('certStudentName');
      const titleEl = document.getElementById('certCourseTitle');
      const certIdEl = document.getElementById('certIdNumber');
      const dateEl = document.getElementById('certIssueDate');

      let userName = 'Học viên';
      try {
        const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : JSON.parse(localStorage.getItem('current_user') || '{}');
        if (u.full_name && !u.is_guest) userName = u.full_name;
      } catch(e) {}

      if (studentEl) studentEl.textContent = userName;
      if (titleEl) titleEl.textContent = course.title;
      if (dateEl) {
        const now = new Date();
        dateEl.textContent = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth()+1).toString().padStart(2, '0')}/${now.getFullYear()}`;
      }
      if (certIdEl) {
        certIdEl.textContent = `SG-2026-CERT-${Math.floor(1000 + Math.random() * 9000)}`;
      }

      modal.style.display = 'flex';
    }

    function closeCourseCertificateModal() {
      const modal = document.getElementById('courseCertificateModal');
      if (modal) modal.style.display = 'none';
    }


