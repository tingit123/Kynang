/* Employer item-count filtering and confirmed persisted notifications. */
(function(){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const api=`${(typeof window.getApiBase==='function')?window.getApiBase():''}/api`;
 const status=()=>window.RecruitmentStatuses;
 async function request(path,options={}){
  const config={credentials:'include',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}};
  const r=await fetch(api+path,config);
  if(!r.ok){const d=await r.json().catch(()=>({}));const error=Error(typeof d.detail==='string'?d.detail:d.detail?.message||d.detail?.map?.(x=>x.msg).join('; ')||'Không tải được dữ liệu. Thử lại.');error.status=r.status;throw error;}return r.json();
 }
 function mount(root,job,openEvidence,previous,options={}){
  const s=previous?.job===String(job)?previous:{job:String(job),chosen:new Set(),viewed:new Set(),all:false,excluded:new Set(),filters:{xs:[],min_x:null,missing_must:false,unassessed:false},page:1,view:'list',data:null,profile:null,draft:null,dirty:false,form:{action_type:'acknowledge',channels:['in_app'],fields:{interview_time:'',interview_location:'',reply_contact:''}},modal:null,preview:null,batch:null,history:[],busy:false,loading:true,error:'',progress:null,generation:0,industry:'IT',catalog:[],custom:'',threshold:'',minPct:null,contact:null,skillUndo:[],skillError:'',templateError:'',templateNotice:'',templateName:'',templates:[],defaults:{},prioritySkills:[],priorityOpen:false,expandedSkills:new Set(),composeTab:'edit',previewExpanded:false,messageDrafts:{},sendNowKeys:new Map()};
  s.root=root;s.direct=options.direct||false;s.onClose=options.onClose;s.pendingIntent=options.pendingIntent;s.openEvidence=openEvidence;s.disposed=false;s.modal=null;clearTimeout(s.timer);clearTimeout(s.coverageTimer);
  const live=()=>!s.disposed&&s.root?.isConnected;
  const base=`/jobs/${s.job}`;
  const btn=(text,action,disabled=false,extra='')=>`<button type="button" class="ev-button" data-r-action="${action}" ${disabled?'disabled':''} ${extra}>${text}</button>`;
  function contactFilters(data, disabled) {
   const chips = Object.entries(status().contact).map(([key, label]) =>
    btn(label + ' (' + (data.contact_counts?.[key] ?? 0) + ')', 'contact-filter', disabled,
     `data-contact="${key}" aria-pressed="${s.contact === key}"`));
   return `<div class="rc-contact-filters" role="group" aria-label="Trạng thái liên hệ">
    <strong>Trạng thái liên hệ</strong>
    ${btn('Tất cả', 'contact-filter', disabled, `data-contact="" aria-pressed="${s.contact === null}"`)}
    ${chips.join('')}
   </div>`;
  }
  const filters=()=>({xs:s.filters.xs,min_x:s.filters.min_x,min_pct:s.minPct,contact:s.contact,missing_must:s.filters.missing_must,unassessed:s.filters.unassessed,priority_skills:s.prioritySkills});
  const selectedCount=()=>s.all?(s.data?.matching_ids||[]).filter(id=>!s.excluded.has(id)).length:s.chosen.size;
  const checked=id=>s.all?(s.data?.matching_ids||[]).includes(id)&&!s.excluded.has(id):s.chosen.has(id);
  function clearSelection(){s.chosen.clear();s.excluded.clear();s.all=false;s.preview=null;}
  function dirty(){s.dirty=true;s.preview=null;clearSelection();const n=s.root.querySelector('#rc-dirty');if(n)n.textContent='Đã thay đổi kỹ năng. Bấm Lọc ứng viên để áp dụng.';s.root.querySelectorAll('[data-r-action="acknowledge"],[data-r-action="invite"]').forEach(b=>b.disabled=true);}
  function rememberSkills(){s.skillUndo.push({items:structuredClone(s.draft.items),threshold:s.threshold});if(s.skillUndo.length>30)s.skillUndo.shift();}
  function toggleSkill(label){const i=s.draft.items.findIndex(v=>v.label.toLocaleLowerCase()===label.toLocaleLowerCase());if(i<0&&s.draft.items.length>=30){s.skillError='Chọn tối đa 30 kỹ năng.';return;}rememberSkills();if(i>=0)s.draft.items.splice(i,1);else s.draft.items.push({label,kind:'skill',level:'nice'});s.skillError='';if(s.threshold.startsWith('min:')&&Number(s.threshold.slice(4))>s.draft.items.length)s.threshold='';dirty();}
  function invalidatePreview(){s.preview=null;s.previewExpanded=false;s.composeTab='edit';s.root.querySelector('[data-preview-content]')?.remove();const b=s.root.querySelector('[data-r-action="send"]');if(b){b.disabled=true;b.textContent='Cần xem trước lại';}const v=s.root.querySelector('[data-r-action="preview"]');if(v)v.textContent='Xem trước';}
  function useMessage(action,template){s.form.action_type=action;const value=template||s.messageDrafts[action]||s.defaults[action];s.form.title_template=value?.title_template||'';s.form.body_template=value?.body_template||'';s.templateName=template?.name||'';s.templateId=template?.id||null;s.templateNotice='';s.templateError='';invalidatePreview();}
  function skillTags(a){const states=a.skill_states||[];const expanded=s.expandedSkills.has(a.application_id);const names={supported:'Có dẫn chứng',not_found:'Chưa thấy dẫn chứng',needs_review:'Cần kiểm tra',unreadable:'Chưa đọc được',unassessed:'Chưa đánh giá'};return `<div class="rc-row-skills" aria-label="Kỹ năng trong bộ lọc">${states.slice(0,expanded?states.length:4).map(v=>`<span class="rc-skill-tag ${v.result==='supported'?'rc-skill-found':''}" title="${esc(names[v.result]||'Chưa đánh giá')}">${s.prioritySkills.includes(v.label)?'★ ':''}${v.result==='supported'?'✓ ':''}${esc(v.label)}</span>`).join('')}${states.length>4?btn(expanded?'Thu gọn':`Xem thêm (${states.length-4})`,'expand-skills',false,`data-r-id="${a.application_id}"`):''}</div>`;}
  function toggleCandidate(id){if(!checked(id)&&selectedCount()>=100){alert('Mỗi lượt gửi tối đa 100 hồ sơ.');return;}if(s.all)checked(id)?s.excluded.add(id):s.excluded.delete(id);else s.chosen.has(id)?s.chosen.delete(id):s.chosen.add(id);render();}
  function render(){
   if(!live())return;const data=s.data,items=s.draft?.items||[],n=selectedCount(),blocked=s.busy||s.loading;
   const batch=s.batch,c=batch?.counts||{},sent=(c.sent||0)+(c.read||0),waiting=(c.queued||0)+(c.sending||0);
   s.root.innerHTML=`<style>
    .rc-shell{padding-bottom:130px;color:#0f172a}.rc-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0}.rc-item{display:flex;gap:8px;margin:10px 0}.rc-skills{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.rc-selected-box{border:1px solid #b7d9d2;border-radius:12px;background:#f2f9f7;padding:14px;min-height:92px}.rc-filter-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(240px,1fr);gap:20px;margin:14px 0}.rc-filter-actions{display:flex;justify-content:flex-end;align-items:center;gap:16px;border-top:1px solid #e2e8f0;padding-top:16px;margin-top:16px}.rc-filter-actions p{margin:0!important}.rc-field-error{color:#b91c1c;font-size:13px;margin:5px 0}.rc-template-row{display:grid;grid-template-columns:minmax(180px,1fr) minmax(160px,1fr) auto;gap:10px;align-items:center;margin-top:12px}.rc-template-row>*{width:100%}.rc-compose-tabs{display:flex;gap:8px;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin:14px 0}.rc-compose-tabs [aria-pressed=true]{background:#0d5f57;color:white}.rc-result-threshold{display:flex!important;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}.rc-template-box{border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;padding:14px;margin:14px 0}.rc-compose-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.rc-compose-fields input{width:100%}.rc-template-box input{max-width:100%}.rc-selected-box .rc-chip{background:white!important;color:#0d5f57!important;border-color:#b7d9d2!important}.rc-filter-card .rc-chip{padding:5px 9px;font-size:12px;border-radius:8px}.rc-filter-card .ev-button{padding:7px 12px;font-size:13px}.rc-filter-card label{font-size:13px}.rc-filter-card input,.rc-filter-card select{padding:8px!important;font-size:13px!important}.rc-filter-card h2{font-size:17px!important}.rc-filter-card{max-width:1080px}.rc-dialog textarea{resize:vertical}.rc-selected{background:#0d5f57!important;color:white!important;border-color:#0d5f57!important}.rc-filter-card{box-shadow:0 6px 22px #0f172a06}.rc-section-label{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#64748b}.rc-shell [data-primary=true]{background:#0d5f57!important;color:white!important;padding:12px 24px!important}.rc-view-tabs [aria-pressed=true]{background:#0d5f57;color:#fff;border-color:#0d5f57;box-shadow:0 3px 10px #0d5f5726}.rc-view-tabs [aria-pressed=true]:disabled{opacity:1;cursor:progress}.rc-shell .rc-list-heading{font-size:28px;font-weight:900;letter-spacing:-.02em;text-align:center;margin:30px 0 18px;color:#0f172a;line-height:1.3}.rc-result-controls-row{justify-content:flex-end!important}.rc-result-controls .rc-result-threshold,.rc-result-priority,.rc-coverage-filter{display:grid!important;grid-template-columns:minmax(0,1fr) 260px;align-items:center;gap:10px;margin:0!important;font-size:13px;width:100%}.rc-result-priority>label{margin:0!important;text-align:right}.rc-result-controls .rc-result-threshold{text-align:right}.rc-result-priority .rc-priority>button{background:#fff;border-color:#cbd5e1;color:#0f172a;font-weight:400;padding:10px;font-size:inherit}.rc-results-header{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
    .rc-shell input:not([type=checkbox]),.rc-shell select,.rc-shell textarea{padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:white;font:inherit;min-width:0;max-width:100%}.rc-shell input[type=checkbox]{width:19px;height:19px;cursor:pointer;vertical-align:middle}.rc-shell textarea{width:100%;min-height:100px}
    .rc-chip{border:1px solid #94a3b8;border-radius:999px;padding:8px 12px;background:#fff;color:#334155;font:inherit;cursor:pointer}.rc-chip[aria-pressed=true]{background:#0d5f57;border-color:#0d5f57;color:#fff}
    .rc-candidate-row{grid-template-columns:24px minmax(150px,1fr) minmax(160px,1.2fr) auto!important;cursor:pointer}.rc-candidate-row.is-selected{background:#effaf7}.rc-candidate-row:hover{background:#f5faf9}.rc-row-skills{display:flex;flex-wrap:wrap;gap:5px;align-items:center}.rc-skill-tag{font-size:11px;border:1px solid #cbd5e1;border-radius:6px;padding:3px 6px;color:#64748b;background:#f8fafc}.rc-skill-found{background:#e9f8ef;border-color:#b4dec6;color:#166534}.rc-row-skills .ev-button{font-size:11px;padding:3px 7px}.rc-result-controls{display:grid;gap:8px;width:min(100%,460px)}.rc-priority{position:relative;min-width:260px}.rc-priority>button{width:100%;text-align:left;border-radius:10px}.rc-priority-menu{position:absolute;right:0;top:100%;width:100%;background:white;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 24px #0f172a20;max-height:260px;overflow:auto;padding:10px;z-index:100}.rc-priority-menu label{padding:5px;cursor:pointer}.rc-row{display:grid;grid-template-columns:24px minmax(120px,1fr) auto;gap:12px;padding:14px 0;border-top:1px solid #e2e8f0;align-items:center}.rc-row small{display:block;color:#64748b}.rc-badges{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:7px 0}
    .rc-bar{position:fixed;bottom:12px;left:var(--rc-left,14px);right:var(--rc-right,14px);padding:14px 18px;border-radius:15px;background:#0a5146;color:white;z-index:110;display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;box-shadow:0 4px 16px #0002}
    .rc-dialog{position:fixed;inset:0;background:#0f172aaa;z-index:100001;display:flex;align-items:center;justify-content:center;padding:16px}.rc-dialog>section{width:min(900px,100%);max-height:90vh;overflow:auto;background:white;color:#0f172a;border-radius:18px;padding:24px}.rc-list{max-height:300px;overflow:auto}.rc-preview{white-space:pre-wrap;background:#f8fafc;padding:14px;border-radius:12px;margin:10px 0}.rc-message{white-space:pre-wrap}
    .rc-shell progress{width:100%;height:18px;accent-color:#0d5f57}.rc-shell label{display:block;margin:8px 0}.rc-shell h3{font-size:16px;font-weight:800}.rc-muted{font-size:13px;color:#64748b}.delivery-spin{display:inline-block;animation:delivery-spin 1s linear infinite}@keyframes delivery-spin{to{transform:rotate(360deg)}}
    .rc-contact-filters{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 0;border-bottom:1px solid #e2e8f0;font-size:13px}.rc-contact-filters .ev-button{padding:6px 10px}.rc-contact-filters [aria-pressed=true]{background:#0d5f57;color:white}
    .rc-coverage-filter>label{text-align:right}.rc-result-controls :is(#rc-threshold,#rc-priority-button,#rc-min-pct){box-sizing:border-box;width:100%;min-width:0;height:44px;padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0f172a;font:inherit}
    .rc-ind-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:6px 0 12px}.rc-ind-row .u031-f{min-width:220px;max-width:300px}.rc-ind-row .u031-btn{width:100%;height:44px;border-radius:14px;padding:0 14px;font-size:14px}.rc-ind-row .u031-menu{width:100%;min-width:240px;z-index:100020}
    @media(max-width:800px){.rc-result-controls .rc-result-threshold,.rc-result-priority,.rc-coverage-filter{grid-template-columns:minmax(0,1fr);text-align:left}.rc-result-priority>label,.rc-coverage-filter>label{text-align:left}.rc-shell .rc-list-heading{font-size:24px}.rc-candidate-row{grid-template-columns:24px minmax(0,1fr)!important}.rc-candidate-row .rc-row-skills{grid-column:2}.rc-result-controls{justify-items:stretch;width:100%}.rc-priority{min-width:0;width:100%}.rc-filter-grid,.rc-compose-fields,.rc-template-row{grid-template-columns:1fr}.rc-filter-actions{align-items:flex-start;flex-direction:column}.rc-filter-actions [data-primary]{align-self:flex-end}.rc-item{grid-template-columns:1fr 1fr}.rc-item input{grid-column:1/-1}.rc-row{grid-template-columns:24px minmax(0,1fr)}.rc-row>div:last-child{grid-column:2}.rc-dialog>section{padding:16px}.rc-bar{font-size:13px}}
   </style><div class="rc-shell">${s.direct&&!s.modal?`<div class="rc-dialog" role="dialog" aria-modal="true" aria-label="Tuyển dụng ứng viên"><section><h2>Tuyển dụng ứng viên</h2>${s.loading?'<p role="status">Đang tải…</p>':''}${s.error?`<p class="ev-error" role="alert">${esc(s.error)}</p>`:''}${btn('Đóng','close-modal')}</section></div>`:''}${!s.direct?`<p class="rc-muted">Chọn kỹ năng cần tìm, bấm Lọc ứng viên rồi xem lại CV trước khi liên hệ. Kết quả đối chiếu nội dung CV chưa xác minh năng lực thực tế.</p>
   ${s.cap?.simulated?'<p class="ev-warning">Chế độ giả lập (chỉ để thử giao diện)</p>':''}
   <div class="rc-toolbar rc-view-tabs" role="group" aria-label="Chế độ tuyển dụng nhanh">${btn('Tìm ứng viên','list',blocked,`aria-pressed="${s.view==='list'}"`)}${btn('Lịch sử gửi','history',blocked,`aria-pressed="${s.view==='history'}"`)}</div>
   ${s.loading?'<p role="status">Đang tải dữ liệu…</p>':''}${s.error&&!s.modal?`<p class="ev-error" role="alert">${esc(s.error)} ${btn('Thử lại','reload',s.busy)}</p>`:''}
   ${s.view==='list'&&s.draft?`<section class="ev-card rc-filter-card"><div class="rc-results-header"><h2>Tìm ứng viên theo kỹ năng</h2><span class="rc-muted">${items.length}/30 kỹ năng đã chọn</span></div>
   <div class="rc-filter-grid"><div><div class="rc-ind-row"><label for="rc-industry" style="margin:0;font-weight:700;color:#0d9488;white-space:nowrap">Ngành nghề:</label><select id="rc-industry" ${blocked?'disabled':''}><option value="" ${!s.industry?'selected':''}>Chọn ngành nghề</option><option value="IT" ${s.industry==='IT'?'selected':''}>IT &amp; Công nghệ</option><option value="Du lịch" ${s.industry==='Du lịch'?'selected':''}>Du lịch &amp; Khách sạn</option><option value="Logistics" ${s.industry==='Logistics'?'selected':''}>Logistics &amp; XNK</option><option value="Kinh tế" ${s.industry==='Kinh tế'?'selected':''}>Kinh tế &amp; Tài chính</option></select>${s.industry?btn('Chọn kỹ năng theo ngành','open-skill-picker',blocked):''}</div>
   ${s.industry?`<p class="rc-section-label">Chọn nhanh kỹ năng</p><div class="rc-skills">${[...new Set([...(window.SkillGapSkillOptions[s.industry]||[]),...(s.catalog||[]).filter(v=>v.industry===s.industry||v.industry==='Tất cả').map(v=>v.skill_name)])].slice(0,24).map(label=>`<button type="button" class="rc-chip" data-r-skill="${esc(label)}" aria-pressed="${items.some(v=>v.label.toLocaleLowerCase()===label.toLocaleLowerCase())}" ${blocked?'disabled':''}>${esc(label)}</button>`).join('')}</div>`:`<p class="rc-muted" style="margin:10px 0 14px">Vui lòng chọn <strong>Ngành nghề</strong> trước để hiển thị danh sách kỹ năng theo ngành.</p>`}
   <label for="rc-custom">Bổ sung kỹ năng</label><div class="rc-toolbar" style="margin:6px 0"><input id="rc-custom" maxlength="100" placeholder="Nhập kỹ năng khác…" value="${esc(s.custom||'')}" aria-describedby="rc-skill-error" aria-invalid="${!!s.skillError}" ${blocked?'disabled':''}>${btn('Thêm kỹ năng','custom-skill',blocked)}</div><p id="rc-skill-error" class="rc-field-error" role="alert">${esc(s.skillError)}</p></div>
   <div><div class="rc-results-header"><p class="rc-section-label">Kỹ năng đang chọn</p></div><div class="rc-selected-box"><div class="rc-skills">${items.length?items.map((item,i)=>`<button type="button" class="rc-chip rc-selected" data-r-action="remove-item" data-r-index="${i}" aria-label="Bỏ ${esc(item.label)}" ${blocked?'disabled':''}>${esc(item.label)} ×</button>`).join(''):'<span>Chưa chọn kỹ năng.</span>'}</div></div><div class="rc-toolbar">${btn('Bỏ chọn tất cả','clear-skills',blocked||!items.length)}${btn('Hoàn tác','undo-skills',blocked||!s.skillUndo.length)}</div>
   </div></div><div class="rc-filter-actions">${btn(s.busy?'Đang lọc…':'Lọc ứng viên','apply-filter',blocked||!items.length,'data-primary="true"')}</div></section>`:''}
   ${s.view==='list'&&data&&!s.loading?`<h2 id="rc-candidate-list-heading" class="rc-list-heading">Danh sách ứng viên</h2><section class="ev-card" aria-labelledby="rc-candidate-list-heading"><div class="rc-results-header rc-result-controls-row"><div class="rc-result-controls"><label class="rc-result-threshold">Số kỹ năng cần dẫn chứng <select id="rc-threshold" ${blocked||s.dirty?'disabled':''}><option value="">Tất cả hồ sơ đã đánh giá</option>${Array.from({length:data.y+1},(_,i)=>data.y-i).map(x=>`<option value="min:${x}" ${s.threshold==='min:'+x?'selected':''}>Ít nhất ${x} kỹ năng</option>`).join('')}<option value="unassessed" ${s.threshold==='unassessed'?'selected':''}>Chưa đánh giá / chưa đọc được</option></select></label><div class="rc-result-priority"><label id="rc-priority-label" for="rc-priority-button">Ưu tiên hiển thị kỹ năng</label><div class="rc-priority"><button id="rc-priority-button" aria-labelledby="rc-priority-label" type="button" class="ev-button" data-r-action="priority-toggle" aria-expanded="${s.priorityOpen}" ${blocked||s.dirty?'disabled':''}>${s.prioritySkills.length?esc(s.prioritySkills.join(', ')):'Chọn kỹ năng'} ▾</button>${s.priorityOpen?`<div class="rc-priority-menu">${data.items.map(v=>`<label><input type="checkbox" data-r-priority="${esc(v.label)}" ${s.prioritySkills.includes(v.label)?'checked':''}> ${esc(v.label)}</label>`).join('')}</div>`:''}</div></div><div class="rc-coverage-filter"><label for="rc-min-pct">% đáp ứng tối thiểu</label><input id="rc-min-pct" name="min_pct" type="number" min="0" max="100" step="1" placeholder="Tất cả" value="${s.minPct ?? ''}" ${blocked||s.dirty||s.filters.unassessed?'disabled':''}></div></div></div>${s.dirty?'<p class="ev-warning">Đang hiển thị kết quả lần lọc trước. Bấm Lọc ứng viên để cập nhật.</p>':''}
   ${contactFilters(data, blocked || s.dirty)}
   <div class="rc-toolbar">${btn(`Chọn tất cả (${data.total})`,'select-all',blocked||!data.total||data.total>100)}${btn('Bỏ chọn','clear',blocked)}${data.total>100?'<p class="ev-warning">Mỗi lượt gửi tối đa 100 hồ sơ. Hãy thu hẹp bộ lọc hoặc chọn thủ công một đợt tối đa 100 hồ sơ.</p>':''}</div>
   ${data.applications.length?data.applications.map(a=>`<div class="rc-row rc-candidate-row ${checked(a.application_id)?'is-selected':''}" data-r-candidate-row="${a.application_id}" tabindex="0" role="group" aria-label="Hồ sơ ${esc(a.candidate_name)}"><input type="checkbox" aria-label="Chọn ${esc(a.candidate_name)}" data-r-select="${a.application_id}" ${checked(a.application_id)?'checked':''} ${blocked?'disabled':''}><div><strong>${esc(a.candidate_name)}</strong>${a.is_demo?' <span class="ev-badge">CV tự tạo / dữ liệu thử</span>':''}<small>${esc(a.candidate_email)}</small><div class="rc-badges">${status().chip('delivery',a.last_delivery?.status||'none',a.last_delivery?.channel)}${a.missing_must.length?'<span class="ev-badge ev-needs_review">Thiếu mục bắt buộc</span>':''}</div></div>${skillTags(a)}<div>${status().skillCoverage(a.x, data.y, 'Theo bộ lọc Tuyển dụng nhanh')}<div>${btn('Xem hồ sơ','evidence',blocked,`data-r-id="${a.application_id}"`)}</div></div></div>`).join(''):'<p>Không có hồ sơ khớp bộ lọc.</p>'}
   ${(()=>{const totalP=Math.max(1,Math.ceil(data.total/10));const win=totalP<=7?Array.from({length:totalP},(_,i)=>i+1):(s.page<=4?[1,2,3,4,5,'',totalP]:(s.page>=totalP-3?[1,'',totalP-4,totalP-3,totalP-2,totalP-1,totalP]:[1,'',s.page-1,s.page,s.page+1,'',totalP]));const at=Math.max(0,win.indexOf(s.page));return `<div class="ux u449" data-u449-total="${totalP}" data-u449-cur="${s.page}"><nav class="u449-nav" aria-label="Phân trang ứng viên"><button type="button" class="u449-ar u449-pv" data-r-action="prev" aria-label="Trang trước" ${blocked||s.page===1?'disabled':''}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button><div class="u449-sl" style="--u449-cols:${win.length}"><span class="u449-pill" aria-hidden="true" style="--x:${at*34}px"></span>${win.map(v=>v===''?`<button type="button" class="u449-n is-dots" aria-hidden="true" tabindex="-1" data-v=""><span>…</span></button>`:`<button type="button" class="u449-n" data-r-action="page-jump" data-page="${v}" data-v="${v}" aria-label="Trang ${v}" ${v===s.page?'aria-current="page"':''} ${blocked?'disabled':''}><span>${v}</span></button>`).join('')}</div><button type="button" class="u449-ar u449-nx" data-r-action="next" aria-label="Trang sau" ${blocked||s.page>=totalP?'disabled':''}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></button></nav><p class="u449-live" role="status">Trang ${s.page}/${totalP}</p></div>`;})()}</section>`:''}
   ${s.view==='history'&&!s.loading?`<section class="ev-card"><h3>Lịch sử gửi</h3>${s.history.length?s.history.map(b=>`<div class="rc-row"><div>#${b.id}</div><div><strong>${esc(status().actions[b.action_type])}</strong><small>${esc(status().date(b.created_at))} · ${esc(status().batch[b.status])}</small>${b.simulated?'<small>Chế độ giả lập (chỉ để thử giao diện)</small>':''}</div>${btn('Xem kết quả','open-batch',blocked,`data-r-id="${b.id}"`)}</div>`).join(''):'<p>Chưa có lượt gửi.</p>'}</section>`:''}
   ${s.batch?`<p class="ev-warning">Đã gửi ${sent}/${batch.total}, còn ${batch.total-sent} cần xử lý. ${btn('Mở bảng kết quả','show-result')}</p>`:''}
   ${s.view==='list'&&data&&n>0?`<div class="rc-bar"><strong>Đã chọn ${n}/100 hồ sơ</strong><div class="rc-toolbar" style="margin:0">${btn('Xác nhận hồ sơ','acknowledge',blocked||s.dirty||!n)}${btn('Mời phỏng vấn','invite',blocked||s.dirty||!n)}</div></div>`:''}
`:''}
   ${s.modal?`<div class="rc-dialog" role="dialog" aria-modal="true" aria-label="${s.modal==='result'?'Kết quả gửi':'Xem trước thông báo'}"><section>
   ${s.modal==='result'&&batch?`<h2>Kết quả gửi #${batch.id}</h2><p>${batch.application_count} hồ sơ · ${batch.total} lượt gửi theo kênh</p>${batch.simulated?'<p class="ev-warning">Chế độ giả lập (chỉ để thử giao diện)</p>':''}<progress value="${batch.processed}" max="${Math.max(batch.total,1)}"></progress><p>${sent} đã gửi · ${c.failed||0} thất bại · ${c.unknown||0} chưa xác định · ${waiting} đang chờ · ${c.missing_contact||0} thiếu liên hệ</p><p class="rc-muted">Email “Đã gửi” nghĩa là máy chủ thư đã nhận yêu cầu; chưa chắc thư đã đến hộp thư.</p><div class="rc-list">${(batch.recipients||[]).map(r=>`<div class="rc-row"><div>#${r.application_id}</div><div><strong>${esc(r.candidate_name)}</strong><small>${r.channel==='email'?'Email':'Trong ứng dụng'} · Lần thử ${r.attempt_count}</small>${r.last_error?`<small>${esc(r.last_error)}</small>`:''}</div>${status().chip('delivery',r.status,r.channel)}</div>`).join('')}</div><div class="rc-toolbar">${btn('Cập nhật','refresh-batch',blocked)}${btn('Gửi lại các mục thất bại','retry',blocked||batch.status==='processing'||!batch.recipients.some(r=>r.status==='failed'&&r.retryable))}${btn('Thử lại mục chưa xác định','retry-unknown',blocked||batch.status==='processing'||!(c.unknown>0))}${btn('Đóng','close-modal',blocked)}</div>`:`<h2>${s.direct?'Tuyển dụng ứng viên':esc(status().actions[s.form.action_type])}</h2><div class="rc-compose-tabs" role="group" aria-label="Các bước thông báo">${btn('Soạn thông báo','edit-message',blocked,`aria-pressed="${s.composeTab!=='preview'}"`)}${btn('Xem trước','preview-tab',blocked||!s.form.channels.length,`aria-pressed="${s.composeTab==='preview'}"`)}</div>${s.error?`<p class="ev-error" role="alert">${esc(s.error)}</p>`:''}${s.composeTab!=='preview'?`<label>Loại thông báo<select id="rc-message-action" ${blocked?'disabled':''}><option value="acknowledge" ${s.form.action_type==='acknowledge'?'selected':''}>Xác nhận hồ sơ</option><option value="invite" ${s.form.action_type==='invite'?'selected':''}>Mời phỏng vấn</option></select></label>
   <div class="rc-toolbar"><label><input type="checkbox" data-r-channel="in_app" ${s.form.channels.includes('in_app')?'checked':''} ${blocked?'disabled':''}> Trong ứng dụng</label><label title="${esc(s.cap?.email_enabled?'Gửi riêng từng người qua nền tảng, phản hồi về email nhà tuyển dụng':s.cap?.email_error||'Chưa cấu hình SMTP')}"><input type="checkbox" data-r-channel="email" ${s.form.channels.includes('email')?'checked':''} ${blocked||!s.cap?.email_enabled?'disabled':''}> Email / Gmail ${s.cap?.email_enabled?'':'— Chưa sẵn sàng'}</label></div>${s.cap?.email_enabled&&s.cap?.sender_identity?`<p class="rc-muted" style="margin:-4px 0 8px">Người gửi: <strong>${esc(s.cap.sender_identity.from_display||'')}</strong>${s.cap.sender_identity.reply_to?` · Phản hồi (Reply-To): <strong>${esc(s.cap.sender_identity.reply_to)}</strong>`:''}${s.cap.email_quota&&s.cap.email_quota.limit>0?` · Hạn mức 24h: ${s.cap.email_quota.used}/${s.cap.email_quota.limit}`:''} · Kênh: ${esc((s.cap.email_provider||'smtp').toUpperCase())}</p>`:''}${!s.cap?.email_enabled&&s.cap?.email_error?`<p class="ev-error" role="status">Email: ${esc(s.cap.email_error)}</p>`:''}
   ${s.form.action_type==='invite'?`<div class="rc-compose-fields"><label>Thời gian phỏng vấn<input data-r-message="interview_time" value="${esc(s.form.fields.interview_time)}" ${blocked?'disabled':''}></label><label>Địa điểm hoặc đường dẫn<input data-r-message="interview_location" value="${esc(s.form.fields.interview_location)}" ${blocked?'disabled':''}></label><label>Liên hệ phản hồi<input data-r-message="reply_contact" value="${esc(s.form.fields.reply_contact)}" ${blocked?'disabled':''}></label></div>`:''}
   <label>Tiêu đề<input style="width:100%" data-r-template-field="title_template" maxlength="300" value="${esc(s.form.title_template||'')}" ${blocked?'disabled':''}></label><label>Nội dung<textarea data-r-template-field="body_template" maxlength="6000" rows="6" ${blocked?'disabled':''}>${esc(s.form.body_template||'')}</textarea></label><p class="rc-muted">Cá nhân hóa: {{candidate_name}} · {{job_title}} · {{company_name}}${s.form.action_type==='invite'?' · {{interview_time}} · {{interview_location}} · {{reply_contact}}':''}. Bạn có thể sửa toàn bộ lời nhắn; không đưa thông tin riêng của một ứng viên vào mẫu dùng chung.</p>
   <p><strong>Thông báo đã gửi không thể thu hồi</strong></p>${s.cap?.simulated?'<p class="ev-warning">Chế độ giả lập (chỉ để thử giao diện)</p>':''}
   <section class="rc-template-box"><h3>Mẫu đã lưu</h3><div class="rc-template-row"><select id="rc-template" aria-label="Chọn mẫu thông báo" ${blocked?'disabled':''}><option value="">Chọn mẫu thông báo…</option>${s.templates.filter(t=>t.action_type===s.form.action_type).map(t=>`<option value="${t.id}" ${s.templateId===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select><input id="rc-template-name" aria-label="Tên mẫu thông báo" maxlength="100" placeholder="Đặt tên mẫu để dùng lại" value="${esc(s.templateName)}" ${blocked?'disabled':''}>${btn('Lưu mẫu thông báo','save-template',blocked)}</div>${s.templateError?`<p class="rc-field-error" role="alert">${esc(s.templateError)}</p>`:''}${s.templateNotice?`<p role="status">${esc(s.templateNotice)}</p>`:''}</section>
   <div class="rc-toolbar">${btn('Hủy','close-modal',blocked)}${btn(s.busy?'Đang xử lý…':`Gửi ngay (${n} người)`,'send-now',blocked||!n||!s.form.channels.length,'data-primary="true"')}</div>
   `:`<section data-preview-content><h3>Bản xem trước thông báo</h3><p>${s.preview?.applications.length||0} người nhận${s.form.channels.includes('email')&&s.preview?.sender_identity?` · Gửi từ: <strong>${esc(s.preview.sender_identity.from_display||'')}</strong>${s.preview.sender_identity.reply_to?` · Reply-To: <strong>${esc(s.preview.sender_identity.reply_to)}</strong>`:''}`:''}</p>${s.preview?.warnings.missing_contact?'<p class="ev-warning">Có người nhận thiếu thông tin liên hệ.</p>':''}${s.preview?.warnings.already_notified?'<p class="ev-warning">Có người nhận đã có lượt thông báo cùng loại. Hãy kiểm tra để tránh gửi trùng.</p>':''}
   ${(s.preview?.applications||[]).map(a=>`<article class="rc-preview"><div class="rc-results-header"><strong>${esc(a.candidate_name)}</strong><label><input type="checkbox" checked data-r-remove-preview="${a.application_id}"> Giữ người nhận</label></div><h3>${esc(a.title)}</h3><div>${esc(a.body)}</div></article>`).join('')}
   <div class="rc-toolbar">${btn('Quay lại chỉnh sửa','edit-message',blocked)}${btn(`Gửi cho ${s.preview?.applications.length||0} người`,'send',blocked||!s.preview?.applications.length)}</div></section>`}`}
   ${s.error&&s.modal==='result'?`<p role="alert" class="ev-error">${esc(s.error)}</p>`:''}</section></div>`:''}</div>`;
   const box=s.root.getBoundingClientRect();s.root.style.setProperty('--rc-left',Math.max(14,box.left)+'px');s.root.style.setProperty('--rc-right',Math.max(14,innerWidth-box.right)+'px');
   const u449Root=s.root.querySelector('.u449');
   if(u449Root){
     const curP=Number(u449Root.dataset.u449Cur||1), totP=Number(u449Root.dataset.u449Total||1);
     const win=totP<=7?Array.from({length:totP},(_,i)=>i+1):(curP<=4?[1,2,3,4,5,'',totP]:(curP>=totP-3?[1,'',totP-4,totP-3,totP-2,totP-1,totP]:[1,'',curP-1,curP,curP+1,'',totP]));
     const prevP=s.u449PrevPage, prevWin=s.u449PrevWin;
     if(prevP && prevP!==curP && prevWin && prevWin.length===win.length){
       const back=curP<prevP, pill=u449Root.querySelector('.u449-pill'), slots=u449Root.querySelectorAll('.u449-n');
       const prevAt=Math.max(0,prevWin.indexOf(prevP)), curAt=Math.max(0,win.indexOf(curP));
       if(pill){
         pill.style.transition='none'; pill.style.setProperty('--x',(prevAt*34)+'px'); void pill.offsetWidth;
         pill.style.transition=''; pill.style.setProperty('--x',(curAt*34)+'px');
         pill.classList.remove('is-sq'); void pill.offsetWidth; pill.classList.add('is-sq');
       }
       win.forEach((v,k)=>{
         const b=slots[k], oldV=prevWin[k];
         if(!b || String(oldV)===String(v)) return;
         const oldTxt=oldV===''?'…':String(oldV), newTxt=v===''?'…':String(v);
         b.innerHTML=''; b.classList.toggle('is-back', back);
         const outS=document.createElement('span'); outS.textContent=oldTxt; outS.className='is-out';
         const inS=document.createElement('span'); inS.textContent=newTxt; inS.className='is-in';
         b.appendChild(outS); b.appendChild(inS);
         setTimeout(()=>{ if(outS.isConnected) outS.remove(); }, 320);
       });
     }
     s.u449PrevPage=curP; s.u449PrevWin=win;
   }
   if(typeof window.syncCustomSelectMenus==='function')window.syncCustomSelectMenus();
  }
  async function results(minPct = s.minPct, page = s.page, contact = s.contact){
   const q=new URLSearchParams({page:String(page)});
   if (contact) q.set('contact', contact);
   if (minPct !== null) q.set('min_pct', minPct);for(const x of s.filters.xs)q.append('xs',x);if(s.filters.min_x!==null)q.set('min_x',s.filters.min_x);if(s.filters.missing_must)q.set('missing_must','true');if(s.filters.unassessed)q.set('unassessed','true');for(const label of s.prioritySkills)q.append('priority_skills',label);
   s.data=await request(base+'/filter-results?'+q);s.profile=s.data.profile;
  }
  async function load(){
   const generation=++s.generation;s.loading=true;s.error='';render();
   try{const [cap,jobData,savedProf,catalog,messages]=await Promise.all([request('/notifications/capabilities'),request(base),request(base+'/filter-profile').catch(()=>null),request('/skills/?limit=500&sort_by_gap=false'),request('/notification-templates')]);if(generation!==s.generation||!live())return;s.cap=cap;s.catalog=catalog;s.templates=messages.templates;s.defaults=messages.defaults;s.industry='';
    if(!s.draft){
     if(savedProf?.saved&&savedProf.items?.length){s.draft={name:savedProf.name,items:structuredClone(savedProf.items)};s.profile=savedProf;s.dirty=false;}
     else{s.draft={name:'Tiêu chí tuyển dụng hiện tại',items:(jobData.skills||[]).slice(0,30).map(label=>({label,kind:'skill',level:'nice'}))};s.dirty=true;}
    }
    if(s.pendingIntent){s.chosen=new Set(s.pendingIntent.ids);s.profile={profile_hash:null};s.form.direct_application=true;useMessage(s.pendingIntent.action);if(s.pendingIntent.fields)s.form.fields={...s.form.fields,...s.pendingIntent.fields};s.pendingIntent=null;s.modal='compose';}
    if (!s.direct && !s.dirty && (s.data || s.profile?.saved)) {
     const selected = new Set((s.data?.matching_ids||[]).filter(checked));
     await results();
     const lastPage = Math.max(1, Math.ceil(s.data.total / s.data.page_size));
     if (s.page > lastPage) {
      s.page = lastPage;
      await results();
     }
     const next = s.data.matching_ids;
     const kept = next.filter(id => selected.has(id));
     if (!s.all || next.some(id => !selected.has(id) && !s.excluded.has(id))) {
      s.all = false;
      s.excluded.clear();
      s.chosen = new Set(kept);
     }
    }
    if(s.view==='history')s.history=(await request(base+'/notification-batches')).batches;
   }catch(e){s.error='Không tải được dữ liệu. Thử lại. '+e.message;}finally{if(generation===s.generation){s.loading=false;render();options.onReady?.();}}
  }
  async function poll(){
   clearTimeout(s.timer);if(!s.batch)return;
   try{s.batch=await request('/notification-batches/'+s.batch.id);if(live())render();if(s.batch.status==='processing'&&live())s.timer=setTimeout(poll,1500);else if(live()&&!s.direct&&s.profile?.saved){await results();render();}}catch(e){s.error=e.message;if(live())render();}
  }
  function scheduleCoverageFilter(input) {
   clearTimeout(s.coverageTimer);
   input.setAttribute('aria-invalid', String(!input.validity.valid));
   if (!input.validity.valid) return;
   const minPct = input.value === '' ? null : input.valueAsNumber;
   if (minPct === s.minPct) return;
   s.coverageTimer = setTimeout(async () => {
    if (!live() || !input.isConnected || s.busy || s.dirty || s.filters.unassessed) return;
    const hadFocus = document.activeElement === input;
    await run('coverage-filter', minPct);
    if (hadFocus && live() && document.activeElement === document.body) {
     s.root.querySelector('#rc-min-pct')?.focus({preventScroll:true});
    }
   }, 350);
  }
  root.oninput=e=>{const t=e.target;if(t.id==='rc-min-pct'){scheduleCoverageFilter(t);return;}if(t.id==='rc-custom'){s.custom=t.value;s.skillError='';s.root.querySelector('#rc-skill-error').textContent='';t.setAttribute('aria-invalid','false');}if(t.id==='rc-template-name')s.templateName=t.value;if(t.hasAttribute('data-r-template-field')){s.form[t.dataset.rTemplateField]=t.value;s.messageDrafts[s.form.action_type]={title_template:s.form.title_template,body_template:s.form.body_template};invalidatePreview();}if(t.hasAttribute('data-r-message')){s.form.fields[t.dataset.rMessage]=t.value;invalidatePreview();}};
  root.onkeydown=e=>{if(e.target.matches('[data-r-candidate-row]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!s.busy)toggleCandidate(Number(e.target.dataset.rCandidateRow));return;}if(e.key==='Escape'&&s.priorityOpen){s.priorityOpen=false;render();return;}if(e.target.id==='rc-custom'&&e.key==='Enter'){e.preventDefault();s.root.querySelector('[data-r-action="custom-skill"]').click();}};
  function openQuickHireSkillPicker(ind){
   if(typeof window.openJobModalSkillPicker!=='function')return;
   const resolved=ind||s.industry;
   if(!resolved)return;
   window.openJobModalSkillPicker('custom',{
    industry:resolved,
    selected:(s.draft?.items||[]).map(v=>v.label),
    maxCount:30,
    onConfirm:skills=>{
     if(!s.draft)return;
     rememberSkills();
     s.draft.items=skills.slice(0,30).map(label=>({label,kind:'skill',level:'nice'}));
     s.skillError='';
     dirty();
     render();
    }
   });
  }
  root.onchange=async e=>{if(s.busy)return;const t=e.target;
   if(t.hasAttribute('data-r-priority')){const label=t.dataset.rPriority;t.checked?s.prioritySkills.push(label):s.prioritySkills=s.prioritySkills.filter(v=>v!==label);s.page=1;clearSelection();await run('filter');return;}
   if(t.id==='rc-message-action'){useMessage(t.value);render();return;}if(t.id==='rc-template'&&t.value){const value=s.templates.find(v=>v.id===Number(t.value));useMessage(s.form.action_type,value);render();return;}
   if(t.id==='rc-industry'){s.industry=t.value;render();if(s.industry)openQuickHireSkillPicker(s.industry);return;}if(t.id==='rc-threshold'){s.threshold=t.value;if(t.value==='unassessed')s.minPct=null;s.filters={xs:[],min_x:t.value.startsWith('min:')?Number(t.value.slice(4)):null,missing_must:false,unassessed:t.value==='unassessed'};s.page=1;clearSelection();await run('filter');return;}
   if(t.hasAttribute('data-r-select')){if(t.checked&&selectedCount()>=100){t.checked=false;alert('Mỗi lượt gửi tối đa 100 hồ sơ.');return;}const id=Number(t.dataset.rSelect);if(s.all)t.checked?s.excluded.delete(id):s.excluded.add(id);else t.checked?s.chosen.add(id):s.chosen.delete(id);render();}
   if(t.hasAttribute('data-r-channel')){t.checked?s.form.channels.push(t.dataset.rChannel):s.form.channels=s.form.channels.filter(v=>v!==t.dataset.rChannel);invalidatePreview();render();}
   if(t.hasAttribute('data-r-remove-preview')){if(!s.preview){render();return;}const id=Number(t.dataset.rRemovePreview);s.preview.applications=s.preview.applications.filter(a=>a.application_id!==id);s.excluded.add(id);s.chosen.delete(id);render();}
  };
  async function run(action,element){
   if(s.busy)return;s.busy=true;s.error='';render();
   try{
    if(action==='filter'||action==='prev'||action==='next')await results();
    if(action==='contact-filter'){
     await results(s.minPct, 1, element);
     s.contact=element;
     s.page=1;
     clearSelection();
    }
    if(action==='coverage-filter'){
     await results(element, 1);
     s.minPct=element;
     s.page=1;
     clearSelection();
    }
    if(action==='apply-filter'){
     if(s.threshold.startsWith('min:')&&Number(s.threshold.slice(4))>s.draft.items.length)throw Error('Số kỹ năng tối thiểu lớn hơn số đang chọn. Hãy chọn lại.');
     s.profile=await request(base+'/filter-profile/apply',{method:'POST',body:JSON.stringify({name:'Tiêu chí tuyển dụng hiện tại',items:s.draft.items.map(v=>({label:v.label,kind:'skill',level:'nice'}))})});
     s.prioritySkills=s.prioritySkills.filter(label=>s.profile.items.some(v=>v.label===label));s.priorityOpen=false;s.filters={xs:[],min_x:s.threshold.startsWith('min:')?Number(s.threshold.slice(4)):null,missing_must:false,unassessed:s.threshold==='unassessed'};s.page=1;clearSelection();
     const initial=await request(base+'/filter-results');const ids=initial.pending_ids.slice(0,50);s.progress=ids.length?{done:0,total:ids.length,rows:[]}:null;
     for(let i=0;i<ids.length;i+=5){const d=await request(base+'/filter-profile/evaluate',{method:'POST',body:JSON.stringify({application_ids:ids.slice(i,i+5)})});s.progress.done+=d.processed;s.progress.rows.push(...d.results);render();}
     s.dirty=false;await results();
     if(s.data.pending_count)s.error='Còn '+s.data.pending_count+' hồ sơ chưa đối chiếu. Bấm Lọc ứng viên lần nữa để xử lý tiếp (tối đa 50/lượt).';
    }
    if(action==='history'){s.view='history';s.history=(await request(base+'/notification-batches')).batches;}
    if(action==='list'){s.view='list';if(s.profile)await results();}
    if(action==='preview'||action==='send-now'){
     const directSend=action==='send-now';
     const ids=s.all?(s.data?.matching_ids||[]).filter(id=>!s.excluded.has(id)):[...s.chosen];
     s.previewExpanded=false;
     s.preview=await request(base+'/notification-batches/preview',{method:'POST',body:JSON.stringify({...s.form,profile_hash:s.profile.profile_hash,application_ids:directSend?ids:[...s.chosen],all_matching:directSend?false:s.all,exclude_ids:directSend?[]:[...s.excluded],filters:filters()})});
     if(directSend){const key=JSON.stringify({form:s.form,profile_hash:s.preview.profile.profile_hash,ids:[...ids].sort((a,b)=>a-b)});if(!s.sendNowKeys.has(key))s.sendNowKeys.set(key,crypto.randomUUID());s.preview.idempotency_key=s.sendNowKeys.get(key);}
     else{s.preview.idempotency_key=crypto.randomUUID();s.previewExpanded=true;s.composeTab='preview';}
    }
    if(action==='save-template'){
     try{if(!s.templateName.trim())throw Error('Hãy đặt tên mẫu thông báo.');const row=await request('/notification-templates',{method:'POST',body:JSON.stringify({name:s.templateName.trim(),action_type:s.form.action_type,title_template:s.form.title_template,body_template:s.form.body_template})});s.templates=[row,...s.templates.filter(t=>t.id!==row.id)];s.templateId=row.id;s.templateNotice='Đã lưu mẫu “'+row.name+'” trong tài khoản của bạn. Lưu cùng tên sẽ cập nhật mẫu.';s.templateError='';}catch(e){s.templateError=e.message;}
    }
    if(action==='send'||action==='send-now'){
     const p=s.preview;const payload={...s.form,profile_hash:p.profile.profile_hash,application_ids:p.applications.map(a=>a.application_id),expected_x:Object.fromEntries(p.applications.map(a=>[a.application_id,a.x])),preview_token:p.preview_token,idempotency_key:p.idempotency_key};
     s.batch=await request(base+'/notification-batches',{method:'POST',body:JSON.stringify(payload)});s.modal='result';clearSelection();render();s.timer=setTimeout(poll,500);
    }
    if(action==='open-batch'){s.batch=await request('/notification-batches/'+element.dataset.rId);s.modal='result';if(s.batch.status==='processing')s.timer=setTimeout(poll,1500);}
    if(action==='refresh-batch')await poll();
    if(action==='retry'||action==='retry-unknown'){
     if(action==='retry'){const targets=s.batch.recipients.filter(r=>r.status==='failed'&&r.retryable);if(!confirm('Xác nhận gửi lại '+targets.length+' lượt thất bại: '+targets.map(r=>r.candidate_name).join(', ')+'. Nội dung và kênh giữ như bản đã xác nhận; không gửi lại mục đã gửi.'))return;}
     if(action==='retry-unknown'&&!confirm('Kết quả chưa xác định có thể đã được gửi. Thử lại có nguy cơ gửi trùng. Bạn xác nhận gửi lại?'))return;
     s.batch=await request('/notification-batches/'+s.batch.id+'/retry',{method:'POST',body:JSON.stringify({include_unknown:action==='retry-unknown'})});s.timer=setTimeout(poll,500);
    }
   }catch(e){s.error=e.message;if((action==='send'||action==='send-now')&&e.status===409)invalidatePreview();}finally{s.busy=false;render();}
  }
  root.onclick=async e=>{
   if(s.busy)return;
   const skill=e.target.closest('[data-r-skill]');if(skill){toggleSkill(skill.dataset.rSkill);render();return;}
   const el=e.target.closest('[data-r-action]');if(!el){const row=e.target.closest('[data-r-candidate-row]');if(row&&!e.target.closest('button,a,input,label,select,textarea,summary,details,[data-no-select]'))toggleCandidate(Number(row.dataset.rCandidateRow));return;}if(s.busy)return;const a=el.dataset.rAction;
   if(a==='open-skill-picker'){openQuickHireSkillPicker(s.industry);return;}if(a==='list'||a==='history'){s.view=a==='list'?'list':'history';await run(a,el);return;}if(a==='reload'){await load();return;}if(a==='undo-skills'){const previous=s.skillUndo.pop();if(previous){s.draft.items=previous.items;s.threshold=previous.threshold;s.skillError='';dirty();render();}return;}if(a==='clear-skills'){rememberSkills();s.draft.items=[];s.threshold='';dirty();render();return;}if(a==='custom-skill'){const label=(s.custom||'').trim();if(!label){s.skillError='Hãy nhập tên kỹ năng.';render();s.root.querySelector('#rc-custom').focus();return;}if(s.draft.items.some(v=>v.label.toLocaleLowerCase()===label.toLocaleLowerCase()))s.skillError='Kỹ năng này đã được chọn.';else{toggleSkill(label);if(!s.skillError)s.custom='';}render();return;}
   if(a==='remove-item'){rememberSkills();s.draft.items.splice(Number(el.dataset.rIndex),1);if(s.threshold.startsWith('min:')&&Number(s.threshold.slice(4))>s.draft.items.length)s.threshold='';dirty();render();return;}
      if(a==='prev')s.page--;if(a==='next')s.page++;if(a==='page-jump'){const p=Number(el.dataset.page);if(!p||p===s.page)return;s.page=p;}
   if(a==='select-all'){s.all=true;s.chosen.clear();s.excluded.clear();render();return;}if(a==='clear'){clearSelection();render();return;}
   if(a==='contact-filter'){
    const contact = el.dataset.contact || null;
    if (contact !== s.contact) {
     await run('contact-filter', contact);
     if (live() && document.activeElement === document.body) s.root.querySelector('[data-contact][aria-pressed=true]')?.focus({preventScroll:true});
    }
    return;
   }
   if(a==='evidence'){
    const id = Number(el.dataset.rId);
    s.viewed.add(id);
    s.openEvidence(id, s.profile.profile_hash, s.data.matching_ids);
    return;
   }
   if(a==='expand-skills'){const id=Number(el.dataset.rId);s.expandedSkills.has(id)?s.expandedSkills.delete(id):s.expandedSkills.add(id);render();return;}if(a==='priority-toggle'){s.priorityOpen=!s.priorityOpen;render();return;}if(a==='edit-message'){s.composeTab='edit';render();return;}if(a==='preview-tab'){if(s.preview){s.composeTab='preview';render();return;}await run('preview',el);return;}if(a==='acknowledge'||a==='invite'){s.sendNowKeys=new Map();useMessage(a);s.composeTab='edit';s.modal='compose';s.error='';render();return;}
   if(a==='close-modal'){if(s.direct){s.dispose();s.onClose?.();return;}s.modal=null;s.preview=null;render();return;}if(a==='show-result'){s.modal='result';await poll();return;}
   await run(a,el);
  };
  s.dispose=()=>{s.disposed=true;s.generation++;clearTimeout(s.timer);clearTimeout(s.coverageTimer);window.removeEventListener('resize',s.resize);root.onkeydown=null;};
  if(s.resize)window.removeEventListener('resize',s.resize);s.resize=()=>{if(live()){const b=s.root.getBoundingClientRect();s.root.style.setProperty('--rc-left',Math.max(14,b.left)+'px');s.root.style.setProperty('--rc-right',Math.max(14,innerWidth-b.right)+'px');}};window.addEventListener('resize',s.resize);
  load();return s;
 }
 window.SkillGapQuickHire={mount,compose(job,applicationId,fields=null){const host=document.createElement('div');document.body.appendChild(host);return mount(host,job,null,null,{direct:true,pendingIntent:{ids:[applicationId],action:'invite',fields},onClose:()=>host.remove()});}};
})();
