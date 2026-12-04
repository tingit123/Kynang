/* Chatbox-only state and UI. The restored CV Analyzer is not used or modified. */
let aiChatboxState = {
  isOpen: false, isTyping: false, isListening: false,
  conversationId: 'conv_' + Date.now(), conversationContext: null,
  cvSessionToken: null, cvConsent: false, pendingFile: null, previewUrl: null,
  lastFailedMessage: null, lastTarget: null,
  messages: [{id:'welcome_msg',sender:'ai',text:'Xin chào! Tôi là AI Chatbox của Skill Lens Lab. Tôi có thể giúp bạn giải thích biểu đồ, phân tích xu hướng kỹ năng, so sánh dữ liệu và đưa ra những gợi ý dựa trên thông tin hiện có. Bạn muốn tìm hiểu điều gì?',time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),evidence:null}]
};

function getAIChatContext() {
  const active = document.querySelector('.page.active');
  const select = document.getElementById(active?.id === 'page-admin' ? 'adminLocationSelect' : 'publicLocationSelect');
  return {page:active?.id || 'dashboard',industry:typeof currentIndustry !== 'undefined' ? currentIndustry : 'IT',location:select?.value || 'all',period:document.getElementById('publicQuarterSelect')?.value || '2026_ALL',skill_type:window.exploreSkillTypeFilter || window.currentGlobalSkillType || 'ALL',data_source:window.dashboardDataMode === 'mysql' ? 'crawler' : 'demo'};
}
function updateAIChatContextBadge() { /* Filters remain internal; the technical badge was removed. */ }
function chatcvApi() { return DASHBOARD_AUTH.API_BASE; }
function chatcvEscape(s) { return String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function formatMarkdownSafe(value) {
  return chatcvEscape(value).replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>');
}
function chatcvLink(url,label) {
  try { const u=new URL(url); if (!['https:','http:'].includes(u.protocol) || u.username || u.password) return ''; }
  catch { return ''; }
  return `<a href="${chatcvEscape(url)}" target="_blank" rel="noopener noreferrer">${chatcvEscape(label)}</a>`;
}
function toggleAIChatbox(forceState) {
  const box=document.getElementById('aiChatboxWindow'),button=document.getElementById('aiChatboxFloatingBtn'),u450Wrap=document.getElementById('u450RootWrap');
  aiChatboxState.isOpen=typeof forceState==='boolean' ? forceState : !aiChatboxState.isOpen;
  if(box) box.style.display=aiChatboxState.isOpen?'flex':'none';
  if(button)button.style.display=aiChatboxState.isOpen?'none':'flex';
  if(u450Wrap){
    u450Wrap.style.display=aiChatboxState.isOpen?'none':'';
    if(aiChatboxState.isOpen) u450Wrap.querySelector('.u450')?.classList.remove('is-open');
  }
  if(aiChatboxState.isOpen){renderAIChatMessages();document.getElementById('aiChatInputText')?.focus();}
}
function resetAIChatbox() {
  if(aiChatboxState.isTyping)return;
  if(aiChatboxState.cvSessionToken) fetch(chatcvApi()+'/api/insights/cv/forget',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cv_session_token:aiChatboxState.cvSessionToken})}).catch(()=>{});
  removeChatCV();
  aiChatboxState.cvSessionToken=null;aiChatboxState.cvConsent=false;aiChatboxState.lastTarget=null;
  aiChatboxState.conversationContext=null;aiChatboxState.conversationId='conv_'+Date.now();aiChatboxState.lastFailedMessage=null;
  aiChatboxState.messages=[{id:'welcome_msg_'+Date.now(),sender:'ai',text:'Xin chào! Tôi là AI Chatbox của Skill Lens Lab. Tôi có thể giúp bạn giải thích biểu đồ, phân tích xu hướng kỹ năng, so sánh dữ liệu và đưa ra những gợi ý dựa trên thông tin hiện có. Bạn muốn tìm hiểu điều gì?',time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),evidence:null}];
  renderAIChatMessages();
}
function scrollAIChatToBottom(){const el=document.getElementById('aiChatMessagesContainer');if(el)el.scrollTop=el.scrollHeight;}
function renderChatCompanyCards(companies) {
  return companies.map(c=>`<section class="chatcv-company"><strong>${c.number ? c.number+'. ' : ''}${chatcvEscape(c.company_name)}</strong><div>${chatcvEscape(c.position)}</div><p class="chatcv-source">${chatcvEscape(c.recruitment_status)}</p><p>${chatcvEscape(c.location)}</p><p><b>Vì sao phù hợp:</b> ${chatcvEscape(c.reason)}</p><p><b>${c.source_kind === 'MYSQL_CURRENT_VERIFIED' ? 'Chưa tìm thấy bằng chứng trong CV:' : 'Kỹ năng trong khảo sát cần đối chiếu thêm:'}</b> ${chatcvEscape(c.missing_skills.join(', ') || 'Chưa xác định thêm từ nguồn này.')}</p><p><b>Phúc lợi được xác minh:</b> ${chatcvEscape(c.verified_benefits.join('; ') || 'Chưa có thông tin đủ căn cứ.')}</p><p>${chatcvEscape(c.career_benefit)}</p>${chatcvLink(c.job_url,c.source_kind==='MYSQL_CURRENT_VERIFIED'?'Xem tin tuyển dụng':'Link tham khảo — chưa xác minh còn tuyển')}</section>`).join('');
}
function renderChatCVProfile(data) {
  const p=data.cv_profile;
  if(!p)return '';
  return `<section class="chatcv-analysis"><h4>Vị trí phù hợp</h4><p>${chatcvEscape(p.current_role?.text || 'Chưa xác định')} → <b>${chatcvEscape(p.target_role)}</b></p>${p.specialization?`<p>${chatcvEscape(p.specialization.text)}</p>`:''}<h4>Nhận Xét Chuyên Sâu Của AI Về Hồ Sơ</h4>${p.assessment.map(a=>`<p>${chatcvEscape(a.text)}</p><details><summary>Căn cứ trong CV</summary><q>${chatcvEscape(a.quote)}</q></details>`).join('')}<h4>Kỹ Năng Đã Có (Có bằng chứng trong CV)</h4><div>${p.skills.map(s=>`<span class="chatcv-skill" title="${chatcvEscape(s.quote)}">${chatcvEscape(s.name)} · ${chatcvEscape(s.type)}</span>`).join('') || 'Chưa ánh xạ được kỹ năng hợp lệ.'}</div>${p.mapping_review?.length ? '<p>Kỹ năng có trích dẫn nhưng chưa ánh xạ được vào danh mục chuẩn: ' + p.mapping_review.map(s=>chatcvEscape(s.name)).join(', ') + '.</p>' : ''}<h4>Kỹ Năng Còn Thiếu (Skill Gap)</h4><p>${chatcvEscape(data.missing_skills?.length ? 'Chưa tìm thấy bằng chứng trong CV về: '+data.missing_skills.join(', ')+'. Xem nguồn đối chiếu ở từng doanh nghiệp.' : 'Chưa có JD đã kiểm định đủ căn cứ để kết luận Skill Gap. Không suy ra ứng viên chưa biết kỹ năng.')}</p>${data.reference_skill_suggestions?.length ? '<p>Đối chiếu thêm từ khảo sát (chưa xác minh yêu cầu JD gốc): ' + data.reference_skill_suggestions.map(s=>chatcvEscape(s)).join(', ') + '.</p>' : ''}</section>`;
}
function renderOriginalChatGreeting(message) {
  return `<div style="display:flex;gap:8px;margin-bottom:12px;align-items:flex-start">
    <div style="width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#0fa39e,#0d8f8a);color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;flex-shrink:0;box-shadow:0 2px 6px rgba(15,163,158,0.3)">AI</div>
    <div style="max-width:82%;padding:10px 14px;border-radius:16px;font-size:12.5px;line-height:1.55;box-shadow:0 2px 8px rgba(0,0,0,0.05);background:var(--bg2);color:var(--text);border:1px solid var(--border);border-top-left-radius:3px">
      <div>${formatMarkdownSafe(message.text)}</div>
      <div style="font-size:9.5px;margin-top:6px;display:flex;align-items:center;justify-content:space-between;opacity:0.85"><span style="opacity:0.75;font-family:monospace">${chatcvEscape(message.time)}</span></div>
    </div>
  </div>`;
}
function renderAIChatMessages() {
  const container=document.getElementById('aiChatMessagesContainer');if(!container)return;
  container.innerHTML=aiChatboxState.messages.map((m,i)=>m.id?.startsWith('welcome_msg') ? renderOriginalChatGreeting(m) : `<div class="chatcv-message ${m.sender==='ai'?'chatcv-ai':'chatcv-user'}"><div>${formatMarkdownSafe(m.text)}</div>${m.showProfile?renderChatCVProfile(m.data):''}${m.data?.companies?renderChatCompanyCards(m.data.companies):''}${m.data?.has_more_companies?'<button type="button" class="chatcv-more">Xem thêm công ty phù hợp</button>':''}${m.consent?'<p>Cho phép gửi nội dung CV tới Gemini/Groq để phân tích trong phiên này?</p><button type="button" class="chatcv-consent-yes">Đồng ý và gửi</button> <button type="button" class="chatcv-consent-no">Hủy</button>':''}${m.retry?'<button type="button" class="chatcv-retry">Thử lại</button>':''}</div>`).join('');
  container.querySelectorAll('.chatcv-more').forEach(b=>b.addEventListener('click',()=>handleSendAIChat('Cho tôi xem thêm 4 công ty.')));
  container.querySelectorAll('.chatcv-consent-yes').forEach(b=>b.addEventListener('click',()=>{aiChatboxState.cvConsent=true;aiChatboxState.messages=aiChatboxState.messages.filter(m=>!m.consent);handleSendAIChat();}));
  container.querySelectorAll('.chatcv-consent-no').forEach(b=>b.addEventListener('click',()=>{aiChatboxState.messages=aiChatboxState.messages.filter(m=>!m.consent);renderAIChatMessages();}));
  container.querySelectorAll('.chatcv-retry').forEach(b=>b.addEventListener('click',retryLastFailedAIChat));
  const prompts=document.getElementById('aiChatQuickPrompts');if(prompts)prompts.style.display=aiChatboxState.messages.length===1?'grid':'none';
  scrollAIChatToBottom();
}
function selectChatCV(input) {
  const file=input.files?.[0];if(!file)return;
  if(file.size>5*1024*1024){chatcvStatus('Tệp vượt quá 5 MB.');input.value='';return;}
  if(!/\.(pdf|docx|png|jpe?g|webp|txt)$/i.test(file.name)){chatcvStatus('Hãy chọn PDF, DOCX, ảnh hoặc TXT.');input.value='';return;}
  removeChatCV();aiChatboxState.pendingFile=file;
  const chip=document.getElementById('chatcv-file-preview');chip.hidden=false;
  document.getElementById('chatcv-file-name').textContent=file.name;
  const img=document.getElementById('chatcv-file-image');
  if(/^image\/(png|jpeg|webp)$/.test(file.type)){aiChatboxState.previewUrl=URL.createObjectURL(file);img.src=aiChatboxState.previewUrl;img.hidden=false;}
  chatcvStatus('Tệp đã chọn. Bạn có thể nhập thêm yêu cầu rồi gửi.');
}
function removeChatCV() {
  if(aiChatboxState.previewUrl)URL.revokeObjectURL(aiChatboxState.previewUrl);
  aiChatboxState.previewUrl=null;aiChatboxState.pendingFile=null;
  const chip=document.getElementById('chatcv-file-preview');if(chip)chip.hidden=true;
  const img=document.getElementById('chatcv-file-image');if(img){img.removeAttribute('src');img.hidden=true;}
  const input=document.getElementById('chatcv-file-input');if(input)input.value='';
  chatcvStatus('');
}
function chatcvStatus(text){const el=document.getElementById('chatcv-status');if(el)el.textContent=text;}
async function waitForChatMinimumResponseTime(started) {
  const remaining=6000-(performance.now()-started);
  if(remaining>0)await new Promise(resolve=>setTimeout(resolve,Math.ceil(remaining)));
}
async function handleSendAIChat(textToSend) {
  if(aiChatboxState.isTyping)return;
  const input=document.getElementById('aiChatInputText');
  const query=(textToSend || input?.value || '').trim();const file=aiChatboxState.pendingFile;
  if(!query && !file)return;
  if(file && !aiChatboxState.cvConsent){if(!aiChatboxState.messages.some(m=>m.consent))aiChatboxState.messages.push({sender:'ai',text:'Phân tích CV bằng AI',consent:true});renderAIChatMessages();return;}
  aiChatboxState.messages.push({sender:'user',text:(query || 'Phân tích CV và tìm doanh nghiệp phù hợp.')+(file?'\n📎 '+file.name:'')});
  if(input)input.value='';aiChatboxState.isTyping=true;
  const typing=document.getElementById('aiChatboxTyping');if(typing)typing.style.display='flex';
  renderAIChatMessages();chatcvStatus(file?'Đang tải CV…':'Đang xử lý…');
  const started=performance.now();
  try {
    let data;
    if(file){
      const ctx=getAIChatContext(),form=new FormData();form.append('file',file);form.append('message',query || 'Phân tích CV và tìm doanh nghiệp phù hợp.');form.append('period',ctx.period);form.append('location',ctx.location);form.append('allow_external_llm','true');
      data=await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open('POST',chatcvApi()+'/api/insights/cv');xhr.timeout=90000;xhr.withCredentials=true;xhr.upload.onprogress=e=>{if(e.lengthComputable)chatcvStatus(`Đang tải CV: ${Math.round(100*e.loaded/e.total)}%`);};xhr.upload.onload=()=>chatcvStatus('Đã tải xong; đang đọc CV, phân tích và đối chiếu doanh nghiệp…');xhr.onload=()=>{try{const d=JSON.parse(xhr.responseText);if(xhr.status>=200&&xhr.status<300)resolve(d);else reject(new Error(typeof d.detail==='string'?d.detail:'Chưa phân tích được CV.'));}catch(e){reject(e);}};xhr.onerror=()=>reject(new Error('Không kết nối được máy chủ.'));xhr.ontimeout=()=>reject(new Error('Phân tích vượt thời gian chờ. Bạn có thể thử lại.'));xhr.send(form);});
    } else {
      const resp=await fetch(chatcvApi()+'/api/insights/chat',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:query,conversation_id:aiChatboxState.conversationId,context:getAIChatContext(),history:[],conversation_context:aiChatboxState.conversationContext,cv_session_token:aiChatboxState.cvSessionToken})});
      data=await resp.json();if(!resp.ok)throw new Error(typeof data.detail==='string'?data.detail:'Chưa xử lý được câu hỏi.');
    }
    await waitForChatMinimumResponseTime(started);
    if(data.cv_session_token)aiChatboxState.cvSessionToken=data.cv_session_token;
    if(data.resolved_context)aiChatboxState.conversationContext=data.resolved_context;
    const showProfile=!!data.cv_profile && (!!file || data.target_role!==aiChatboxState.lastTarget);
    aiChatboxState.messages.push({sender:'ai',text:data.answer || '',data,showProfile});
    if(data.target_role)aiChatboxState.lastTarget=data.target_role;
    aiChatboxState.lastFailedMessage=null;if(file)removeChatCV();
    // Real UI timing only; no CV content is logged or sent as telemetry.
    const renderStart=performance.now();renderAIChatMessages();
    aiChatboxState.lastTiming={server:data.timings,render_ms:performance.now()-renderStart,client_total_ms:performance.now()-started};
    const box=document.getElementById('aiChatboxWindow');
    if(box){box.dataset.renderMs=String(aiChatboxState.lastTiming.render_ms);box.dataset.clientTotalMs=String(aiChatboxState.lastTiming.client_total_ms);}
    chatcvStatus('');
  } catch(error) {
    await waitForChatMinimumResponseTime(started);
    aiChatboxState.lastFailedMessage=query || 'Phân tích CV và tìm doanh nghiệp phù hợp.';
    aiChatboxState.messages.push({sender:'ai',text:error.message,retry:true});chatcvStatus('Chưa hoàn tất. Bạn có thể thử lại.');
  } finally {aiChatboxState.isTyping=false;if(typing)typing.style.display='none';renderAIChatMessages();}
}
function retryLastFailedAIChat(){handleSendAIChat(aiChatboxState.lastFailedMessage || undefined);}
function uploadChatCV(){handleSendAIChat();} // Compatibility with older chat integrations only.

document.addEventListener('DOMContentLoaded',()=>{
  const link=document.createElement('link');link.rel='stylesheet';link.href='/src/chatbox-cv.css?v=20261130-v1';document.head.append(link);
});
