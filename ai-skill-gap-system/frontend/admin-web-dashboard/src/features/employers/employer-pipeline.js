/* Trial applicant workflow, backed by DB. No automatic hiring decisions. */
(function(){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const api=`${(typeof window.getApiBase==='function')?window.getApiBase():''}/api`;
 const date=v=>window.RecruitmentStatuses.date(v);
 async function request(path,options={}){
  const config={credentials:'include',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}};
  const r=await fetch(api+path,config);
  if(!r.ok){const d=await r.json().catch(()=>({}));const e=Error(typeof d.detail==='string'?d.detail:d.detail?.map?.(v=>v.msg).join('; ')||'Không tải được tiến trình.');e.status=r.status;throw e;}return r.json();
 }
 const colors={new:['#f1f5f9','#475569'],screening:['#eff6ff','#1d4ed8'],interviewing:['#f5f3ff','#6d28d9'],offer:['#fff7ed','#c2410c'],hired:['#ecfdf5','#047857'],rejected:['#fff1f2','#be123c']};
 const historicalStageLabels={interview_1:'Phỏng vấn vòng 1',interview_2:'Phỏng vấn vòng 2'};
 const stageLabel=(data,id)=>data.stages.find(s=>s.id===id)?.label||historicalStageLabels[id]||id;
 function badge(data,id){const c=colors[id]||colors.new;return `<span class="pp-badge" style="background:${c[0]};color:${c[1]}">${esc(stageLabel(data,id))}</span>`;}
 function style(){return `<style>
 .pp-root{color:#16151B;min-width:0;font-family:'Be Vietnam Pro',system-ui,-apple-system,sans-serif}
 .pp-root button,.pp-root input,.pp-root select,.pp-root textarea{font:inherit;max-width:100%}
 .pp-root input,.pp-root select,.pp-root textarea{padding:9px 13px;border:1px solid rgba(22,21,27,.13);border-radius:12px;background:#fff;color:#16151B;min-width:0;transition:border-color .15s ease,box-shadow .15s ease}
 .pp-root input:focus,.pp-root select:focus,.pp-root textarea:focus{outline:none;border-color:#6A57F2;box-shadow:0 0 0 3px rgba(106,87,242,.12)}
 .pp-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0}
 .pp-toolbar label{display:flex;align-items:center;gap:8px;font-size:13px;color:#3F3C46}
 .pp-root h2{font-size:18px;font-weight:800;letter-spacing:-.02em;color:#16151B;margin:0}
 .pp-root h3{font-size:15px;font-weight:800;letter-spacing:-.01em;color:#16151B;margin:0}
 .pp-root p{margin:7px 0}
 .pp-muted{font-size:12.5px;color:#57535F}
 .pp-badge{display:inline-flex;align-items:center;font-size:11.5px;line-height:1.4;font-weight:700;border-radius:9999px;padding:3px 10px;white-space:normal}
 .pp-panel{background:rgba(255,255,255,.96);border:1px solid rgba(22,21,27,.08);border-radius:20px;padding:20px 22px;margin-bottom:14px;min-width:0;box-shadow:0 10px 30px -12px rgba(40,30,80,.06)}
 .pp-stages{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}
 .pp-stage{border:1px solid rgba(22,21,27,.09);border-radius:14px;background:#fff;padding:10px 14px;text-align:left;cursor:pointer;font-size:12px;min-width:110px;flex:1;color:#57535F;transition:all .15s ease}
 .pp-stage strong{display:block;font-size:22px;margin-top:4px;color:#16151B}
 .pp-stage[aria-pressed=true]{border-color:#6A57F2;background:rgba(106,87,242,.08);color:#6A57F2;box-shadow:inset 0 0 0 1px rgba(106,87,242,.35)}
 .pp-toggle{display:flex;gap:6px;flex-wrap:wrap}
 .pp-toggle button[aria-pressed=true]{background:#16151B;border-color:#16151B;color:#fff}
 .pp-list{display:grid;gap:10px}
 .pp-person{display:flex;align-items:center;gap:16px;justify-content:space-between;width:100%;border:1px solid rgba(22,21,27,.08);background:rgba(255,255,255,.96);border-radius:16px;padding:16px 20px;cursor:pointer;text-align:left;color:#16151B;box-shadow:0 4px 16px -8px rgba(40,30,80,.06);transition:border-color .16s ease,background-color .16s ease,box-shadow .16s ease,transform .15s ease}
 .pp-person:hover,.pp-person.pp-current{border-color:rgba(106,87,242,.42);background:#FAF9F7;box-shadow:0 10px 24px -12px rgba(106,87,242,.18);transform:translateY(-1px)}
 .pp-person>div{min-width:0;overflow-wrap:anywhere}
 .pp-person-main{background:none;border:0;padding:0;text-align:left;color:inherit;min-width:0;cursor:pointer;flex:1}
 .pp-person-main>span{display:block;overflow-wrap:anywhere}
 .pp-person-main .pp-person-info{display:flex}
 .pp-skill-list{display:flex;flex-wrap:wrap;gap:6px;align-items:center;flex:1;min-width:0}
 .pp-skill{display:inline-flex;align-items:center;height:26px;font-size:12px;font-weight:600;border:1px solid rgba(22,21,27,.10);border-radius:9999px;padding:0 10px;background:#F8F7F5;color:#57535F;line-height:1;overflow-wrap:anywhere}
 .pp-skill-supported{background:rgba(17,156,114,.10);border-color:rgba(17,156,114,.26);color:#0F7A59}
 .pp-root .pp-skill-more{display:inline-flex;align-items:center;height:26px;font-size:11.5px;font-weight:700;border:1px dashed rgba(106,87,242,.38);border-radius:9999px;padding:0 10px;color:#6A57F2;background:#fff;cursor:pointer;transition:all .15s ease}
 .pp-root .pp-skill-more:hover{border-style:solid;background:rgba(106,87,242,.08);color:#5845E0}
 .pp-column .pp-skill-list,.pp-compact .pp-skill-list{margin-top:10px}
 .pp-person-name{font-size:15px;font-weight:800;color:#16151B;letter-spacing:-.01em}
 .pp-person-info{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:7px}
 .pp-owner{display:inline-flex;align-items:center;padding:4px 11px;border-radius:9999px;background:#F5F3EF;border:1px solid rgba(22,21,27,.09);font-size:12px;font-weight:700;color:#16151B;transition:all .15s ease}
 .pp-person:hover .pp-owner{background:#16151B;border-color:#16151B;color:#fff}
 .pp-board{display:flex;gap:12px;overflow:auto;max-width:100%;padding:4px 0 16px;align-items:stretch}
 .pp-board::-webkit-scrollbar{height:10px}.pp-board::-webkit-scrollbar-thumb{background:#cbd5e1;border:2px solid #F8F7F5;border-radius:8px}.pp-board::-webkit-scrollbar-track{background:#EFECE6;border-radius:8px}
 .pp-column{flex:0 0 230px;background:#F8F7F5;border:1px solid rgba(22,21,27,.08);border-radius:16px;padding:12px;cursor:pointer}
 .pp-column:hover,.pp-column:focus-within{border-color:#6A57F2}
 .pp-column h3{margin-bottom:12px;font-size:13px}
 .pp-column .pp-person,.pp-compact .pp-person{padding:12px;margin:8px 0;display:block}
 .pp-compact .pp-list{max-height:75vh;overflow:auto;padding:2px}
 .pp-form{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
 .pp-form label{font-size:13px;font-weight:700;color:#3F3C46;display:grid;gap:6px}
 .pp-form .pp-wide{grid-column:1/-1}
 .pp-form textarea{width:100%;min-height:72px;resize:vertical;font-weight:400}
 .pp-note{width:100%;min-height:86px;resize:vertical;margin-top:10px}
 .pp-error{color:#dc2626;font-size:13px}.pp-success{color:#0F7A59;font-size:13px;font-weight:600}
 .pp-timeline{list-style:none;padding:0;margin:16px 0 0;border-left:2px solid rgba(106,87,242,.22)}
 .pp-timeline li{padding:0 0 18px 18px;position:relative;overflow-wrap:anywhere}
 .pp-timeline li:before{content:'';width:9px;height:9px;background:#6A57F2;border-radius:50%;position:absolute;left:-5.5px;top:6px;box-shadow:0 0 0 3px rgba(106,87,242,.14)}
 .pp-timeline .pp-reason{white-space:pre-wrap;background:#F8F7F5;border:1px solid rgba(22,21,27,.06);border-radius:12px;padding:10px 13px;font-size:13px;margin-top:8px;color:#16151B}
 .pp-people-form{border:1px solid rgba(22,21,27,.10);border-radius:14px;padding:14px;margin:14px 0;background:#F8F7F5}
 .pp-people-form label{display:grid;gap:5px;font-size:13px}
 .pp-people-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 .pp-detail-state{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
 .pp-root .ev-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 15px;font-size:13px;font-weight:700;border-radius:9999px;border:1px solid rgba(22,21,27,.12);background:#fff;color:#16151B;transition:all .15s ease}
 .pp-root .ev-button:hover:not(:disabled){background:#F5F3EF;border-color:rgba(106,87,242,.38);color:#6A57F2}
 .pp-root .ev-button:disabled{opacity:.45;cursor:not-allowed}
 .pp-empty{padding:32px 20px;text-align:center;color:#57535F;background:rgba(255,255,255,.9);border:1px solid rgba(22,21,27,.08);border-radius:16px}
 .pp-root :focus-visible{outline:2px solid #6A57F2;outline-offset:2px}
 .pp-root .pp-column-title{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;padding:8px 10px;border:1px solid transparent;border-radius:10px;background:rgba(106,87,242,.10);color:#6A57F2;font-weight:700;text-align:left;cursor:pointer}
 .pp-column-title:hover{border-color:rgba(106,87,242,.35);background:rgba(106,87,242,.14)}
 .pp-board-person>span{display:block;overflow-wrap:anywhere}.pp-board-person .pp-muted{margin-top:4px}
 .pp-card-summary{display:grid;justify-items:end;gap:7px;flex-shrink:0}
 .pp-filters{padding:20px 22px;margin-bottom:16px;background:rgba(255,255,255,.96);border:1px solid rgba(22,21,27,.08);border-radius:20px;box-shadow:0 10px 30px -12px rgba(40,30,80,.07)}
 .pp-filter-fields{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:end}
 .pp-filter-fields label{display:grid;gap:6px;min-width:0;font-size:12.5px;font-weight:700;color:#3F3C46}
 .pp-filter-fields input,.pp-filter-fields select{width:100%;height:40px}
 .pp-filter-fields [data-pp-action=reset]{height:40px;padding:0 18px;background:#F5F3EF;border-color:rgba(22,21,27,.10);color:#57535F}
 .pp-filter-fields [data-pp-action=reset]:hover:not(:disabled){background:#16151B;border-color:#16151B;color:#fff}
 .pp-view-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid rgba(22,21,27,.07);padding-top:12px;margin-top:14px}
 .pp-view-row [data-pp-visible]{display:inline-flex;align-items:center;padding:4px 11px;border-radius:9999px;background:rgba(106,87,242,.10);border:1px solid rgba(106,87,242,.22);color:#6A57F2;font-size:12px;font-weight:800}
 .pp-priority-row{margin-top:12px;padding:16px 18px;background:#F8F7F5;border:1px solid rgba(22,21,27,.07);border-radius:16px;font-size:13px}
 .pp-priority-heading,.pp-priority-footer{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap}
 .pp-priority-heading label,.pp-custom-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;font-weight:700;color:#3F3C46}
 .pp-priority-heading select,.pp-custom-row input{height:38px;padding:0 12px}
 .pp-priority-heading [data-pp-action=open-priority-picker],.pp-custom-row [data-pp-action=add-priority]{height:38px;border-color:rgba(106,87,242,.35);color:#6A57F2;background:rgba(106,87,242,.08)}
 .pp-priority-heading [data-pp-action=open-priority-picker]:hover:not(:disabled),.pp-custom-row [data-pp-action=add-priority]:hover:not(:disabled){background:#6A57F2;border-color:#6A57F2;color:#fff}
 .pp-priority-choices,.pp-priority-selected{display:flex;gap:6px;align-items:center;flex-wrap:wrap;min-width:0}
 .pp-priority-choices{margin:12px 0}
 .pp-root .pp-priority-chip{border:1px solid rgba(22,21,27,.12);border-radius:9999px;padding:5px 11px;background:#fff;color:#3F3C46;cursor:pointer;font-size:12px;font-weight:600;overflow-wrap:anywhere;transition:all .15s ease}
 .pp-root .pp-priority-chip:hover{border-color:rgba(106,87,242,.42);color:#6A57F2;background:rgba(106,87,242,.06)}
 .pp-priority-chip[aria-pressed=true],.pp-priority-selected .pp-priority-chip{border-color:rgba(106,87,242,.42);background:rgba(106,87,242,.10);color:#6A57F2;font-weight:700}
 .pp-priority-footer{border-top:1px solid rgba(22,21,27,.07);padding-top:12px;margin-top:12px}
 .pp-priority-footer [data-pp-action=apply-priorities]:enabled{background:#16151B;border-color:#16151B;color:#fff;box-shadow:0 4px 14px -5px rgba(22,21,27,.35)}
 .pp-priority-footer [data-pp-action=apply-priorities]:enabled:hover{background:#2A2833;border-color:#2A2833;color:#fff}
 .pp-coverage-filter{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:12px 0 0;padding-top:12px;border-top:1px solid rgba(22,21,27,.07);font-size:12.5px;font-weight:700;color:#3F3C46}
 .pp-coverage-filter input{width:110px;height:38px}
 .pp-contact-filters{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding-top:14px;margin-top:14px;border-top:1px solid rgba(22,21,27,.07);font-size:13px}
 .pp-contact-filters strong{font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:#57535F;margin-right:4px}
 .pp-root .pp-contact-filters .ev-button{height:31px;padding:0 13px;font-size:12.5px;border-color:rgba(22,21,27,.11);background:#fff;color:#57535F}
 .pp-root .pp-contact-filters .ev-button:hover:not(:disabled){border-color:rgba(106,87,242,.38);color:#6A57F2;background:rgba(106,87,242,.06)}
 .pp-contact-filters [aria-pressed=true]{background:#16151B!important;border-color:#16151B!important;color:#fff!important}
 #pp-priority-error:empty{display:none}
 @media(max-width:700px){.pp-form,.pp-people-grid{grid-template-columns:minmax(0,1fr)}.pp-stage{min-width:95px}.pp-person{align-items:flex-start;flex-direction:column}.pp-card-summary{justify-items:start}.pp-toolbar{align-items:stretch}.pp-toolbar>input{width:100%}.pp-toolbar label{flex-wrap:wrap}.pp-panel,.pp-filters{padding:16px}}
 @media(max-width:600px){.pp-filter-fields{grid-template-columns:minmax(0,1fr) auto}.pp-filter-fields label:first-child{grid-column:1/-1}.pp-custom-row label{flex-basis:100%}.pp-custom-row input{flex:1;min-width:0}}
 </style>`;}
 const button=(label,action,disabled=false)=>`<button type="button" class="ev-button" data-pp-action="${action}" ${disabled?'disabled':''}>${label}</button>`;
 function mountList(root,job,onSelect,previous,options={}){
  const s=previous?.job===String(job)?previous:{job:String(job),data:null,stage:'',search:'',view:'list',minPct:null,contact:null,priorities:new Set(),priorityDraft:new Set(),priorityIndustry:'',customSkill:'',skillError:'',expandedSkills:new Set(),generation:0};
  s.root=root;s.onSelect=onSelect;s.compact=!!options.compact;s.selected=options.selected;s.loading=true;s.error='';s.disposed=false;
  const live=()=>!s.disposed&&s.root.isConnected;
  function matchingRows() {
   const query = s.search.trim().toLocaleLowerCase();
   return (s.data?.applications || []).filter(candidate => {
    if (s.compact) return true;
    const matchesStage = !s.stage || candidate.stage === s.stage;
    const matchesQuery = !query || (candidate.candidate_name + ' ' + candidate.candidate_email).toLocaleLowerCase().includes(query);
    if (!matchesStage || !matchesQuery) return false;
    if (s.minPct === null) return true;
    const status = window.RecruitmentStatuses;
    const {x, y} = status.candidateSkillCounts(candidate.skill_states || [], s.priorities);
    const percent = status.skillPercent(x, y);
    return percent !== null && percent >= s.minPct;
   });
  }
  function matchesContact(candidate, contact) {
   return !contact || (candidate.contact_states || []).includes(contact);
  }
  function rows(matching = matchingRows()) {
   const filtered = matching.filter(candidate => matchesContact(candidate, s.contact));
   if (!s.priorities.size) return filtered;
   return filtered.map(candidate => {
    const supported = (candidate.skill_states || []).filter(skill => skill.result === 'supported');
    const priorityCount = supported.filter(skill => s.priorities.has(skill.label)).length;
    return { candidate, priorityCount, total: supported.length };
   }).sort((a, b) => b.priorityCount - a.priorityCount || b.total - a.total).map(row => row.candidate);
  }
  function skillTags(candidate) {
   const values = [...(candidate.skill_states || [])].sort((a, b) =>
    Number(s.priorities.has(b.label)) - Number(s.priorities.has(a.label)));
   const expanded = s.expandedSkills.has(candidate.id);
   const limit = s.compact ? 3 : 4;
   const titles = {supported:'Có dẫn chứng trong CV',not_found:'Chưa thấy dẫn chứng',needs_review:'Cần HR kiểm tra',unreadable:'CV chưa đọc được',unassessed:'Chưa đối chiếu'};
   const tags = values.slice(0, expanded ? values.length : limit).map(skill => {
    const supported = skill.result === 'supported';
    const priority = s.priorities.has(skill.label);
    const evidence = skill.source === 'keyword' && supported ? 'Có từ khóa trong CV' : titles[skill.result] || titles.unassessed;
    const title = (priority ? 'Kỹ năng ưu tiên · ' : '') + evidence;
    return `<span class="pp-skill ${supported ? 'pp-skill-supported' : ''}" title="${esc(title)}">${priority ? '★ ' : ''}${supported ? '✓ ' : ''}${esc(skill.label)}</span>`;
   }).join('');
   const more = values.length > limit ? `<button type="button" class="pp-skill-more" data-pp-skills-expand="${candidate.id}" aria-expanded="${expanded}">${expanded ? 'Thu gọn' : `Xem thêm (${values.length - limit})`}</button>` : '';
   return `<div class="pp-skill-list" aria-label="Kỹ năng của ${esc(candidate.candidate_name)}">${tags || '<span class="pp-muted">Chưa có kỹ năng để đối chiếu</span>'}${more}</div>`;
  }
  function card(a){return `<article class="pp-person ${a.id===s.selected?'pp-current':''}" data-pp-card="${a.id}"><button type="button" class="pp-person-main" data-pp-person="${a.id}" aria-pressed="${a.id===s.selected}"><span class="pp-person-name">${esc(a.candidate_name)}</span><span class="pp-muted">${esc(a.candidate_email)}</span>${a.is_demo?'<span class="pp-muted">Dữ liệu thử</span>':''}</button>${skillTags(a)}<div class="pp-card-summary">${window.RecruitmentStatuses.candidateSkillCoverage(a.skill_states || [], s.priorities)}${!s.compact?`<button type="button" class="pp-owner" data-pp-person="${a.id}">Mở hồ sơ →</button>`:''}</div></article>`;}
  function renderRows() {
   const box = s.root.querySelector('[data-pp-list-content]');
   if (!box || !s.data) return;
   const matching = matchingRows();
   const visible = rows(matching);
   for (const button of s.root.querySelectorAll('[data-pp-contact-filter]')) {
    const contact = button.dataset.ppContactFilter || null;
    const count = button.querySelector('[data-pp-contact-count]');
    if (count) count.textContent = '(' + matching.filter(candidate => matchesContact(candidate, contact)).length + ')';
    button.setAttribute('aria-pressed', String(s.contact === contact));
   }
   box.innerHTML = `<div class="pp-list">${visible.map(card).join('') || '<div class="pp-empty">Không có ứng viên theo điều kiện đang chọn.</div>'}</div>`;
   const count = s.root.querySelector('[data-pp-visible]');
   if (count) count.textContent = `${visible.length}/${s.data.applications.length} hồ sơ`;
  }
  function priorityFilter() {
   const groups = window.SkillGapSkillOptions || {};
   const industry = s.priorityIndustry || (Object.hasOwn(groups, s.data.industry) ? s.data.industry : 'IT');
   const choices = groups[industry] || [];
   const draft = [...s.priorityDraft];
   const hasChanges = draft.length !== s.priorities.size || draft.some(skill => !s.priorities.has(skill));
   return `<section class="pp-priority-row" aria-labelledby="pp-priority-label">
    <div class="pp-priority-heading"><h3 id="pp-priority-label">Ưu tiên hiển thị kỹ năng</h3>
     <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <label>Kỹ năng theo ngành <select data-pp-priority-industry>${Object.keys(groups).map(group => `<option value="${esc(group)}" ${group === industry ? 'selected' : ''}>${esc(group)}</option>`).join('')}</select></label>
      ${button('Chọn kỹ năng', 'open-priority-picker')}
     </div>
    </div>
    <div class="pp-priority-choices" aria-label="Chọn nhanh kỹ năng">
     ${choices.map(skill => `<button type="button" class="pp-priority-chip" data-pp-priority-choice="${esc(skill)}" aria-pressed="${draft.some(label => sameSkill(label, skill))}">${esc(skill)}</button>`).join('')}
    </div>
    <div class="pp-custom-row"><label for="pp-custom-skill">Bổ sung kỹ năng</label>
     <input id="pp-custom-skill" data-pp-custom-skill maxlength="100" placeholder="Nhập kỹ năng khác…" value="${esc(s.customSkill)}" aria-describedby="pp-priority-error">
     ${button('Thêm kỹ năng', 'add-priority')}
    </div>
    <p id="pp-priority-error" class="pp-error" role="alert">${esc(s.skillError)}</p>
    <div class="pp-priority-footer">
     <div class="pp-priority-selected">
      <strong>Kỹ năng đã chọn</strong>
      ${draft.map(skill => `<button type="button" class="pp-priority-chip" data-pp-remove-priority="${esc(skill)}" aria-label="Bỏ ${esc(skill)}">${esc(skill)} <span aria-hidden="true">×</span></button>`).join('') || '<span class="pp-muted">Chưa chọn kỹ năng</span>'}
     </div>
     ${button(s.loading ? 'Đang tải…' : 'Áp dụng ưu tiên', 'apply-priorities', !hasChanges || s.loading)}
    </div>
    <p class="pp-muted">Ưu tiên hồ sơ có dẫn chứng hoặc từ khóa khớp trong CV. Tối đa 12 kỹ năng.${hasChanges ? ' Có thay đổi chưa áp dụng.' : ''}</p>
    <div class="pp-coverage-filter">
     <label for="pp-min-pct">% đáp ứng tối thiểu</label>
     <input id="pp-min-pct" name="min_pct" type="number" min="0" max="100" step="1" placeholder="Tất cả" value="${s.minPct ?? ''}">
    </div>
   </section>`;
  }
  function sameSkill(first, second) {
   return first.toLocaleLowerCase() === second.toLocaleLowerCase();
  }
  function editPriority(value, toggle) {
   const label = value.trim().replace(/\s+/g, ' ');
   const existing = [...s.priorityDraft].find(skill => sameSkill(skill, label));
   s.skillError = '';
   if (!label) s.skillError = 'Hãy nhập tên kỹ năng.';
   else if (existing && toggle) s.priorityDraft.delete(existing);
   else if (existing) s.skillError = 'Kỹ năng này đã được chọn.';
   else if (s.priorityDraft.size >= 12) s.skillError = 'Chỉ chọn tối đa 12 kỹ năng ưu tiên.';
   else {
    s.priorityDraft.add(label);
    if (!toggle) s.customSkill = '';
   }
   render();
  }
  function contactFilters() {
   const labels = {'':'Tất cả', ...window.RecruitmentStatuses.contact};
   return `<div class="pp-contact-filters" role="group" aria-label="Trạng thái liên hệ">
    <strong>Trạng thái liên hệ</strong>
    ${Object.entries(labels).map(([key, label]) => `<button type="button" class="ev-button"
     data-pp-contact-filter="${key}" aria-pressed="${s.contact === (key || null)}">
     ${esc(label)}${key ? ' <span data-pp-contact-count></span>' : ''}
    </button>`).join('')}
   </div>`;
  }
  function filters() {
   return `<div class="pp-filters">
    <div class="pp-filter-fields">
     <label>Tìm ứng viên<input data-pp-search type="search" placeholder="Tên hoặc email…" value="${esc(s.search)}"></label>
     ${button('Bỏ lọc', 'reset')}
    </div>
    <div class="pp-view-row">
     <span class="pp-muted" data-pp-visible aria-live="polite"></span>
    </div>
    ${priorityFilter()}
    ${contactFilters()}
   </div>`;
  }
  function render() {
   if (!live()) return;
   s.root.innerHTML = style() + `<div class="pp-root ${s.compact ? 'pp-compact' : ''}">
    <div class="pp-detail-state"><h2>Danh sách ứng viên</h2></div>
    ${s.loading && !s.data ? '<p role="status">Đang tải thông tin…</p>' : ''}
    ${s.error ? `<p class="pp-error" role="alert">${esc(s.error)} ${button('Tải lại','reload')}</p>` : ''}
    ${s.data && !s.compact ? filters() : ''}
    ${s.data ? '<div data-pp-list-content></div>' : ''}
   </div>`;
   renderRows();
  }
  async function refresh(priorities = s.priorities) {
   const requested = new Set(priorities);
   const generation = ++s.generation;
   s.loading = true;
   s.error = '';
   render();
   try {
    const query = new URLSearchParams();
    for (const skill of requested) query.append('priority_skills', skill);
    const data = await request(`/jobs/${s.job}/pipeline${query.size ? '?' + query : ''}`);
    if (generation !== s.generation || !live()) return;
    s.data = data;
    s.priorities = requested;
   } catch (error) {
    if (generation === s.generation) s.error = error.message;
   } finally {
    if (generation === s.generation) {
     s.loading = false;
     render();
     options.onReady?.();
    }
   }
  }
  root.onclick=e=>{
   const contact = e.target.closest('[data-pp-contact-filter]');
   if (contact) {
    s.contact = contact.dataset.ppContactFilter || null;
    renderRows();
    return;
   }
   const column = e.target.closest('[data-pp-open-stage]');
   if (column) {
    s.stage = column.dataset.ppOpenStage;
    render();
    s.root.querySelector('[data-pp-stage][aria-pressed="true"]')?.focus();
    return;
   }
   const choice = e.target.closest('[data-pp-priority-choice]');
   if (choice) {
    editPriority(choice.dataset.ppPriorityChoice, true);
    [...s.root.querySelectorAll('[data-pp-priority-choice]')].find(el => el.dataset.ppPriorityChoice === choice.dataset.ppPriorityChoice)?.focus();
    return;
   }
   const remove = e.target.closest('[data-pp-remove-priority]');
   if (remove) {
    s.priorityDraft.delete(remove.dataset.ppRemovePriority);
    s.skillError = '';
    render();
    s.root.querySelector('[data-pp-custom-skill]')?.focus();
    return;
   }
   const priorityAction = e.target.closest('[data-pp-action]')?.dataset.ppAction;
   if (priorityAction === 'open-priority-picker') {
    openPrioritySkillPicker();
    return;
   }
   if (priorityAction === 'add-priority') {
    if (!s.customSkill.trim() && typeof window.openJobModalSkillPicker === 'function') {
     openPrioritySkillPicker();
     return;
    }
    editPriority(s.customSkill, false);
    s.root.querySelector('[data-pp-custom-skill]')?.focus();
    return;
   }
   if (priorityAction === 'apply-priorities') {
    refresh(s.priorityDraft);
    return;
   }
   const more=e.target.closest('[data-pp-skills-expand]');if(more){const id=Number(more.dataset.ppSkillsExpand);s.expandedSkills.has(id)?s.expandedSkills.delete(id):s.expandedSkills.add(id);renderRows();return;}const person=e.target.closest('[data-pp-person]'),card=e.target.closest('[data-pp-card]');if(person||card){s.onSelect(Number(person?.dataset.ppPerson||card.dataset.ppCard), rows().map(candidate => candidate.id));return;}const stage=e.target.closest('[data-pp-stage]');if(stage){s.stage=s.stage===stage.dataset.ppStage?'':stage.dataset.ppStage;render();return;}const view=e.target.closest('[data-pp-view]');if(view){s.view=view.dataset.ppView;s.stage='';render();s.root.querySelector('[data-pp-view][aria-pressed="true"]')?.focus();return;}const action=e.target.closest('[data-pp-action]')?.dataset.ppAction;if(action==='reset'){s.stage='';s.search='';s.minPct=null;s.contact=null;s.priorityDraft.clear();s.customSkill='';s.skillError='';refresh(s.priorityDraft);s.root.querySelector('[data-pp-search]')?.focus();}if(action==='reload')refresh();};
  root.oninput = event => {
   const target = event.target;
   if (target.id === 'pp-min-pct') {
    target.setAttribute('aria-invalid', String(!target.validity.valid));
    if (!target.validity.valid) return;
    s.minPct = target.value === '' ? null : target.valueAsNumber;
    renderRows();
    return;
   }
   if (target.matches('[data-pp-search]')) {
    s.search = target.value;
    renderRows();
   }
   if (target.matches('[data-pp-custom-skill]')) {
    s.customSkill = target.value;
    s.skillError = '';
    s.root.querySelector('#pp-priority-error').textContent = '';
   }
  };
  function openPrioritySkillPicker(ind) {
   if (typeof window.openJobModalSkillPicker !== 'function') return;
   const groups = window.SkillGapSkillOptions || {};
   const resolved = ind || s.priorityIndustry || (Object.hasOwn(groups, s.data.industry) ? s.data.industry : 'IT');
   window.openJobModalSkillPicker('custom', {
    industry: resolved,
    selected: [...s.priorityDraft],
    maxCount: 12,
    onConfirm: skills => {
     s.priorityDraft = new Set(skills.slice(0, 12));
     s.skillError = '';
     render();
    }
   });
  }
  root.onchange = event => {
   const target = event.target;
   if (target.matches('[data-pp-priority-industry]')) {
    s.priorityIndustry = target.value;
    render();
    openPrioritySkillPicker(target.value);
   }
  };
  root.onkeydown = event => {
   if (event.key === 'Enter' && event.target.matches('[data-pp-custom-skill]')) {
    event.preventDefault();
    s.root.querySelector('[data-pp-action="add-priority"]').click();
   }
  };
  s.refresh=refresh;s.dispose=()=>{s.disposed=true;s.generation++;};refresh();return s;
 }
 function mountDetail(root,id,onChanged){
  const s={data:null,loading:true,busy:false,error:'',notice:'',stage:'',reason:'',note:'',disposed:false};
  const live=()=>!s.disposed&&root.isConnected;
  function eventText(e){if(e.details.interview){const item=e.details.interview;const states={scheduled:'Đã lên lịch',completed:'Đã diễn ra',no_show:'Ứng viên vắng',cancelled:'Đã hủy'};const previous=item.before;return (e.event_type==='interview_created'?'Tạo lịch phỏng vấn: ':'Cập nhật lịch phỏng vấn: ')+(previous?date(previous.starts_at)+' → ':'')+date(item.starts_at)+' · '+(states[item.status]||item.status);}if(e.event_type==='note')return 'Đã thêm ghi chú nội bộ';const changes=[];if(e.details.stage)changes.push(`${stageLabel(s.data,e.details.stage.from)} → ${stageLabel(s.data,e.details.stage.to)}`);if(e.details.assignee)changes.push(`Phụ trách: ${e.details.assignee.from} → ${e.details.assignee.to}`);return (e.event_type==='demo_setup'?'Khởi tạo dữ liệu thử: ':'')+changes.join(' · ');}
  function accept(data){s.data=data;s.stage=data.stage;}
  function render(){if(!live())return;const d=s.data;root.innerHTML=style()+`<div class="pp-root">${s.loading?'<p role="status">Đang tải thông tin…</p>':''}${s.error?`<p class="pp-error" role="alert">${esc(s.error)} ${button('Tải lại thông tin','reload',s.busy)}</p>`:''}${s.notice?`<p class="pp-success" role="status">${esc(s.notice)}</p>`:''}${d?`<section class="pp-panel"><h3>Ghi chú nội bộ</h3><form data-pp-note-form><textarea class="pp-note" data-pp-field="note" maxlength="2000" placeholder="Ghi nhận việc cần làm hoặc nội dung trao đổi nội bộ…" ${s.busy?'disabled':''}>${esc(s.note)}</textarea><div class="pp-toolbar"><button type="submit" class="ev-button" ${s.busy?'disabled':''}>Thêm ghi chú</button></div></form></section><section class="pp-panel"><div class="pp-detail-state"><h3>Lịch sử thao tác</h3><span class="pp-muted">${d.event_count} thao tác</span></div>${d.event_count>200?'<p class="pp-muted">Đang hiển thị 200 thao tác gần nhất.</p>':''}<ol class="pp-timeline"><li><strong>Đã nhận hồ sơ</strong><p class="pp-muted">${esc(date(d.applied_at))}</p></li>${d.events.map(e=>`<li><strong>${esc(eventText(e))}</strong><p class="pp-muted">${esc(e.actor_name)} · ${esc(date(e.created_at))}</p><div class="pp-reason">${esc(e.reason)}</div></li>`).join('')}</ol></section>`:''}</div>`;}
  async function load(){s.loading=true;s.error='';render();try{const d=await request(`/applications/${id}/process`);if(live())accept(d);}catch(e){s.error=e.message;}finally{s.loading=false;render();}}
  root.oninput=root.onchange=e=>{if(e.target.dataset.ppField)s[e.target.dataset.ppField]=e.target.value;};
  root.onclick=e=>{const action=e.target.closest('[data-pp-action]')?.dataset.ppAction;if(s.busy)return;if(action==='reload')load();};
  root.onsubmit=async e=>{e.preventDefault();if(s.busy||!s.data)return;const form=e.target;s.busy=true;s.error='';s.notice='';render();try{
   if(form.matches('[data-pp-process-form]')){if(s.reason.trim().length<5)throw Error('Hãy ghi lý do có ít nhất 5 ký tự.');const d=await request(`/applications/${id}/process`,{method:'PATCH',body:JSON.stringify({expected_version:s.data.version,stage:s.stage,reason:s.reason.trim()})});accept(d);s.reason='';s.notice='Đã lưu thông tin và lịch sử thao tác.';onChanged?.();}
   if(form.matches('[data-pp-note-form]')){if(!s.note.trim())throw Error('Hãy nhập ghi chú.');const d=await request(`/applications/${id}/process/notes`,{method:'POST',body:JSON.stringify({note:s.note.trim()})});const edited=s.stage!==s.data.stage||!!s.reason.trim();if(edited){s.data.events=d.events;s.data.event_count=d.event_count;}else accept(d);s.note='';s.notice='Đã thêm ghi chú vào lịch sử.';}
  }catch(e){s.error=e.message;}finally{s.busy=false;render();}};
  render();load();return {dispose(){s.disposed=true;}};
 }
 window.SkillGapPipeline={mountList,mountDetail};
})();
