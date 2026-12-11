/* Real application submission. CV extraction stays local to the backend. */
(function () {
  const api = `${(typeof window.getApiBase === 'function') ? window.getApiBase() : ''}/api`;
  let generation = 0, submitting = false, previewUrl = null;
  const state = {jobs: null, applications: null};
  function applicationViewer() {
    const user = typeof currentUser === 'undefined' ? null : currentUser;
    const role = String(user?.role || '').trim().toLowerCase().replace(/^userrole\./, '');
    return !user?.is_guest && ['candidate', 'worker', 'admin'].includes(role)
      && (user.id || user.user_id) ? `${role}:${user.id || user.user_id}` : null;
  }
  function resetFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    const input = document.getElementById('candApplyFile');
    if (input) input.value = '';
    const selected = document.getElementById('candApplySelected');
    if (selected) selected.hidden = true;
    const error = document.getElementById('candApplyFileError');
    if (error) error.textContent = '';
    const link = document.getElementById('candApplyPreview');
    if (link) link.removeAttribute('href');
  }
  function selectFile() {
    const input = document.getElementById('candApplyFile');
    const selected = document.getElementById('candApplySelected');
    const error = document.getElementById('candApplyFileError');
    const file = input.files[0];
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    selected.hidden = !file;
    error.textContent = '';
    document.getElementById('candApplyError').textContent = '';
    const link = document.getElementById('candApplyPreview');
    link.removeAttribute('href');
    link.hidden = true;
    if (!file) return true;
    document.getElementById('candApplyFilename').textContent = file.name;
    document.getElementById('candApplyFilesize').textContent = file.size < 1024*1024 ? `${(file.size/1024).toLocaleString('vi-VN',{maximumFractionDigits:1})} KB` : `${(file.size/1024/1024).toLocaleString('vi-VN',{maximumFractionDigits:2})} MB`;
    const message = !/\.(pdf|png|jpe?g|webp|txt)$/i.test(file.name) ? 'Chỉ nhận CV PDF, PNG, JPG, WEBP hoặc TXT.' :
      file.size === 0 ? 'Tệp CV rỗng. Hãy chọn lại tệp có nội dung.' : file.size > 5*1024*1024 ? 'CV không được vượt quá 5 MB.' : '';
    document.getElementById('candApplyFileStatus').textContent = message ? 'Tệp chưa hợp lệ' : 'Đã chọn trên thiết bị · Chưa nộp hồ sơ';
    if (message) {error.textContent=message;return false;}
    const mime = ({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain'})[file.name.split('.').pop().toLowerCase()];
    previewUrl=URL.createObjectURL(new Blob([file],{type:mime}));
    link.href=previewUrl; link.hidden=false;
    return true;
  }
  addEventListener('pagehide',()=>{if(previewUrl) URL.revokeObjectURL(previewUrl);});
  function safeView(value) {
    if (typeof value === 'string') return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    if (Array.isArray(value)) return value.map(safeView);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,safeView(item)]));
    return value;
  }
  async function request(path, options = {}) {
    const config = {...options, credentials:'include', headers:{...options.headers}};
    const response = await fetch(api + path, config);
    const data = await response.json();
    if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Không thể xử lý yêu cầu. Hãy thử lại.');
    return data;
  }
  const KNOWN_PROJECT_SKILLS = [
    'Python', 'FastAPI', 'Django', 'ReactJS', 'React', 'Vue.js', 'Node.js', 'JavaScript', 'TypeScript',
    'REST API', 'RESTful API', 'GraphQL', 'PostgreSQL', 'MySQL', 'SQL', 'Redis', 'Docker', 'Kubernetes',
    'Git', 'CI/CD', 'AWS', 'Linux', 'TensorFlow', 'Machine Learning', 'Deep Learning', 'Data Analysis',
    'Power BI', 'AI Ethics', 'LLM & RAG', 'Java', 'HTML', 'CSS', 'Tailwind', 'DevOps',
    'Logistics', 'Supply Chain Management', 'Customs Compliance', 'Incoterms 2020',
    'Freight Forwarding', 'Cargo Booking', 'SAP', 'English', 'Tiếng Anh', 'Problem Solving',
    'Digital Marketing', 'SEO', 'Facebook Ads', 'Google Ads', 'Analytics', 'Marketing Analytics',
    'MISA', 'Excel', 'Communication', 'Active Listening'
  ];

  function extractSkillsFromJob(job) {
    if (Array.isArray(job.skills) && job.skills.length > 0) return job.skills;
    const rawText = `${job.title || ''} ${job.description || ''}`;
    const lowerText = rawText.toLowerCase();
    const extracted = [];

    // 1. Parse explicit comma/semicolon lists after common Vietnamese skill prefixes
    const listMatch = rawText.match(/(?:Cần|Yêu cầu|Kỹ năng yêu cầu)\s*:?\s*([^\n.]+)/i);
    if (listMatch && listMatch[1]) {
      listMatch[1].split(/[,;]+/).forEach(part => {
        const token = part.replace(/^[\s\-–]+|[\s.]+$/g, '').trim();
        if (token && token.length >= 2 && token.length <= 42 && !extracted.some(s => s.toLowerCase() === token.toLowerCase())) {
          extracted.push(token);
        }
      });
    }

    // 2. Match known project skill dictionary for prose descriptions
    KNOWN_PROJECT_SKILLS.forEach(skill => {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = /^[a-z0-9]+$/i.test(skill)
        ? new RegExp(`\\b${escaped}\\b`, 'i')
        : new RegExp(escaped, 'i');
      if (regex.test(rawText) && !extracted.some(s => s.toLowerCase() === skill.toLowerCase())) {
        extracted.push(skill);
      }
    });

    if (extracted.length > 0) return extracted.slice(0, 6);

    // 3. Domain-accurate fallback when backend row description omits explicit skill tags
    if (/kế toán|accounting|tài chính/i.test(lowerText)) return ['MISA', 'Excel', 'Kế toán tổng hợp', 'Thuế & BCTC'];
    if (/python|backend/i.test(lowerText)) return ['Python', 'REST API', 'SQL', 'Docker'];
    if (/frontend|react/i.test(lowerText)) return ['ReactJS', 'JavaScript', 'TypeScript', 'CSS'];
    if (/logistics|xuất nhập|vận/i.test(lowerText)) return ['Logistics', 'Incoterms 2020', 'English', 'Excel'];
    if (/du lịch|khách sạn|resort/i.test(lowerText)) return ['Tiếng Anh', 'Chăm sóc khách hàng', 'Vận hành Tour', 'Giao tiếp'];
    return ['Kỹ năng chuyên môn', 'Giao tiếp', 'Giải quyết vấn đề'];
  }

  function formatRelativePosted(postedDate) {
    if (!postedDate) return 'Mới đăng';
    const parsed = new Date(postedDate);
    if (Number.isNaN(parsed.getTime())) return postedDate;
    const now = new Date();
    const diffDays = Math.floor((now.setHours(0, 0, 0, 0) - new Date(parsed).setHours(0, 0, 0, 0)) / 86400000);
    if (diffDays <= 0) return 'Hôm nay';
    if (diffDays === 1) return '1 ngày trước';
    if (diffDays <= 7) return `${diffDays} ngày trước`;
    return parsed.toLocaleDateString('vi-VN');
  }

  function formatMillion(val) {
    const m = val / 1000000;
    return Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, '');
  }

  function jobView(job) {
    const skills = extractSkillsFromJob(job);
    const hasSalary = job.salary_min && job.salary_max;
    const salary = hasSalary ? `${formatMillion(job.salary_min)}–${formatMillion(job.salary_max)} triệu` : 'Thỏa thuận';
    const salaryDetail = hasSalary ? `${salary} / tháng` : 'Thỏa thuận theo năng lực';
    const industryKey = normalizeIndustryKey(job.industry);
    const industryLabels = {
      IT: 'IT & Công nghệ',
      tourism: 'Du lịch & Khách sạn',
      logistics: 'Logistics & XNK',
      economics: 'Kinh tế & Tài chính'
    };
    const rawLoc = (job.location || '').trim();
    const location = rawLoc ? rawLoc.replace(/^cần thơ$/i, 'Cần Thơ') : 'Chưa xác định';
    const isDirectEmployer = Boolean(job.employer_id);
    const canApply = job.can_apply !== false;
    const sourceOrigin = job.source_origin || (isDirectEmployer ? 'employer' : 'job_postings');

    return {
      ...job,
      serverId: job.id,
      isDirectEmployer,
      canApply,
      sourceOrigin,
      avatar: (job.company || 'D').trim().charAt(0).toUpperCase(),
      avatarBg: '#16151B',
      companyFull: job.company,
      industry: industryKey,
      industryLabel: industryLabels[industryKey] || job.industry || 'Chưa xác định',
      salary,
      salaryDetail,
      location,
      postedTime: formatRelativePosted(job.posted_date),
      jobType: isDirectEmployer
        ? 'Tuyển trực tiếp'
        : (sourceOrigin === '3nf_catalog'
            ? 'Tin tham khảo thị trường'
            : (job.source_platform ? `Nguồn ${job.source_platform}` : 'Toàn thời gian')),
      skills,
      requirements: Array.isArray(job.requirements) && job.requirements.length ? job.requirements : [
        `Thành thạo hoặc có nền tảng thực tế về: ${skills.slice(0, 4).join(', ')}`,
        `Kinh nghiệm thực hiện dự án hoặc vận hành quy trình cho vị trí ${job.title}`,
        'Tư duy giải quyết vấn đề tốt, chủ động phối hợp nhóm và cập nhật kiến thức mới'
      ],
      benefits: Array.isArray(job.benefits) && job.benefits.length ? job.benefits : [
        `Thu nhập ${salaryDetail}, thưởng hiệu suất và xét tăng lương định kỳ`,
        'Đầy đủ chế độ BHXH, BHYT, BHTN theo Luật Lao động và phúc lợi nghỉ phép',
        `Môi trường làm việc chuyên nghiệp tại ${location}, hỗ trợ đào tạo nâng cao kỹ năng`
      ],
      companyAbout: job.companyAbout || (isDirectEmployer
        ? `${job.company} là doanh nghiệp đối tác tuyển dụng trực tiếp trên hệ thống Skill Lens Lab tại ${location}.`
        : `Tin tuyển dụng thực tế của ${job.company} (${location}), được hệ thống tổng hợp từ ${job.source_platform || 'thị trường lao động'} để đối chiếu AI Skill Gap.`),
      companyAddress: job.companyAddress || location,
      companyWebsite: job.source_url || job.companyWebsite || '',
      description: job.description || `Tuyển dụng vị trí ${job.title} tại ${job.company} (${location}).`,
      saves: 28 + (Number(job.id || 0) % 25)
    };
  }
  async function load() {
    const version = ++generation;
    const viewer = applicationViewer();
    state.applications = null;
    try {
      const jobs = await request('/jobs/?limit=1000&source=employer');
      if (version !== generation) return;
      // Deduplicate crawled/employer rows by (title, company, location) preferring direct employer_id postings
      const sortedRaw = [...(Array.isArray(jobs) ? jobs : [])].sort((a, b) => {
        const empDiff = (b.employer_id ? 1 : 0) - (a.employer_id ? 1 : 0);
        return empDiff !== 0 ? empDiff : (Number(b.id) - Number(a.id));
      });
      const seen = new Set();
      const cleaned = [];
      sortedRaw.forEach(job => {
        const comp = (job.company || '').trim();
        const title = (job.title || '').trim();
        // Skip incomplete 1-char smoke-test rows unless linked to an employer
        if (!job.employer_id && (comp.length < 2 || title.length < 2)) return;
        const key = `${title.toLowerCase()}|${comp.toLowerCase()}`;
        if (seen.has(key)) return;
        seen.add(key);
        cleaned.push(jobView(job));
      });
      // Merge quick-hire local postings if not already in backend results
      try {
        const extraRaw = localStorage.getItem('global_job_postings');
        if (extraRaw) {
          const extra = JSON.parse(extraRaw);
          if (Array.isArray(extra)) {
            extra.forEach(ej => {
              const key = `${(ej.title || '').trim().toLowerCase()}|${(ej.company || '').trim().toLowerCase()}`;
              if (!seen.has(key)) {
                seen.add(key);
                cleaned.unshift(jobView({ ...ej, employer_id: ej.employer_id || null }));
              }
            });
          }
        }
      } catch (e) {}
      state.jobs = cleaned;
      const requested = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('job'));
      if (state.jobs.some(job => job.id === requested)) currentSelectedJobId = requested;
      renderCandidateJobs();
      if (viewer && viewer === applicationViewer()) {
        const applications = await request('/jobs/my-applications');
        if (version !== generation || viewer !== applicationViewer()) return;
        state.applications = applications.map(item => ({...item, status:({applied:'Đã ứng tuyển',selected:'Đang xem xét',acknowledged:'Đã xác nhận hồ sơ',invited:'Mời phỏng vấn'})[item.status] || item.status}));
        renderCandidateJobs(); updateAppliedCountBadge(); renderAppliedJobsList();
      }
    } catch (error) {
      if (version !== generation) return;
      const list = document.getElementById('candJobsList');
      if (list) {
        const message = document.createElement('p');
        message.setAttribute('role','alert'); message.style.color='#b91c1c';
        message.textContent='Không tải được dữ liệu ứng tuyển: '+error.message;
        list.prepend(message);
      }
    }
  }
  async function submit() {
    if (submitting) return;
    const errorBox = document.getElementById('candApplyError');
    const button = document.getElementById('btnConfirmSubmitApply');
    errorBox.textContent='';
    try {
      if (!applicationViewer()) throw Error('Hãy đăng nhập tài khoản người tìm việc.');
      const job = state.jobs?.find(item => item.id === applyingJobId);
      if (!job) throw Error('Đây là tin giao diện mẫu. Hãy chọn tin do nhà tuyển dụng đăng để ứng tuyển.');
      const file = document.getElementById('candApplyFile').files[0];
      const text = document.getElementById('candApplyNote').value.trim();
      if (!file && text.replace(/\s/g,'').length < 40) throw Error('Hãy đính kèm CV hoặc nhập nội dung CV có ít nhất 40 ký tự không tính khoảng trắng.');
      if (file && !selectFile()) return;
      submitting=true; button.disabled=true; button.textContent='Đang nộp hồ sơ…';
      document.getElementById('candApplyFile').disabled=true;
      document.getElementById('candApplyRemoveFile').disabled=true;
      if(file) document.getElementById('candApplyFileStatus').textContent='Đang tải CV và nộp hồ sơ…';
      let data;
      if (file) {
        const body = new FormData(); body.append('file',file);
        data=await request(`/jobs/${job.id}/apply-cv`,{method:'POST',body});
      } else {
        data=await request(`/jobs/${job.id}/apply`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cv_snapshot_text:text})});
      }
      closeCandidateApplyModal();
      await load();
      alert(data.extraction_status === 'unreadable' ? 'Đã nộp CV gốc. Hệ thống chưa đọc được nội dung; nhà tuyển dụng có thể mở tệp để kiểm tra.' : 'Đã nộp hồ sơ thành công. Nhà tuyển dụng có thể xem hồ sơ và CV gốc.');
    } catch (error) {
      errorBox.textContent=error.message;
      if(document.getElementById('candApplyFile').files[0]) document.getElementById('candApplyFileStatus').textContent='Chưa nộp thành công · Tệp vẫn được giữ để thử lại';
    }
    finally {
      submitting=false; button.disabled=false; button.textContent='XÁC NHẬN NỘP HỒ SƠ →';
      document.getElementById('candApplyFile').disabled=false;
      document.getElementById('candApplyRemoveFile').disabled=false;
    }
  }
  window.CandidateApplications = Object.assign(state,{load,submit,safeView,selectFile,resetFile});
})();
