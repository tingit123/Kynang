/* Chatbox-only state and UI. The restored CV Analyzer is not used or modified. */
let aiChatboxState = {
  isOpen: false, isTyping: false, isStreaming: false, isListening: false,
  ctlMode: 'idle', lastQuery: null,
  conversationId: 'conv_' + Date.now(), conversationContext: null,
  cvSessionToken: null, cvConsent: false, pendingFile: null, previewUrl: null,
  lastFailedMessage: null, lastTarget: null,
  streamTimers: [], abortController: null, activeXhr: null, stopStreamingFn: null,
  messages: [{id:'welcome_msg',sender:'ai',text:'Xin chào! Tôi là AI Chatbot của Skill Lens Lab. Tôi có thể giúp bạn giải thích biểu đồ, phân tích xu hướng kỹ năng, so sánh dữ liệu và đưa ra những gợi ý dựa trên thông tin hiện có. Bạn muốn tìm hiểu điều gì?',time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),evidence:null}]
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
function clearAIChatStreamTimers() {
  aiChatboxState.streamTimers.forEach(clearTimeout);
  aiChatboxState.streamTimers = [];
}

function updateAIChatControlState() {
  const ctl = document.getElementById('aiChatCtlBtn');
  const box = document.getElementById('aiChatboxWindow');
  const sugs = document.querySelectorAll('#aiChatQuickPrompts button');
  const input = document.getElementById('aiChatInputText');
  const busy = !!(aiChatboxState.isTyping || aiChatboxState.isStreaming);
  if (box) box.classList.toggle('is-gen', busy);
  sugs.forEach(b => { b.disabled = busy; });
  if (!ctl) return;
  if (busy) {
    aiChatboxState.ctlMode = 'gen';
    ctl.innerHTML = '<i aria-hidden="true"></i>Dừng';
    ctl.setAttribute('aria-disabled', 'false');
    return;
  }
  const hasInput = !!(input?.value?.trim() || aiChatboxState.pendingFile);
  if (hasInput) {
    aiChatboxState.ctlMode = 'send';
    ctl.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 11.5V2.5M3 6.5l4-4 4 4"/></svg>Gửi';
    ctl.setAttribute('aria-disabled', 'false');
  } else if (aiChatboxState.lastQuery) {
    aiChatboxState.ctlMode = 'done';
    ctl.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M11.5 7a4.5 4.5 0 1 1-1.3-3.2M11.5 2v2.5H9"/></svg>Tạo lại';
    ctl.setAttribute('aria-disabled', 'false');
  } else {
    aiChatboxState.ctlMode = 'idle';
    ctl.innerHTML = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M7 11.5V2.5M3 6.5l4-4 4 4"/></svg>Gửi';
    ctl.setAttribute('aria-disabled', 'true');
  }
}

function handleAIChatControlClick() {
  if (aiChatboxState.ctlMode === 'gen' && typeof aiChatboxState.stopStreamingFn === 'function') {
    aiChatboxState.stopStreamingFn();
  } else if (aiChatboxState.ctlMode === 'send') {
    handleSendAIChat();
  } else if (aiChatboxState.ctlMode === 'done' && aiChatboxState.lastQuery) {
    handleSendAIChat(aiChatboxState.lastQuery);
  }
}

function resetAIChatbox() {
  if (typeof aiChatboxState.stopStreamingFn === 'function' && (aiChatboxState.isTyping || aiChatboxState.isStreaming)) {
    aiChatboxState.stopStreamingFn();
  }
  if(aiChatboxState.cvSessionToken) fetch(chatcvApi()+'/api/insights/cv/forget',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cv_session_token:aiChatboxState.cvSessionToken})}).catch(()=>{});
  removeChatCV();
  aiChatboxState.cvSessionToken=null;aiChatboxState.cvConsent=false;aiChatboxState.lastTarget=null;
  aiChatboxState.conversationContext=null;aiChatboxState.conversationId='conv_'+Date.now();aiChatboxState.lastFailedMessage=null;
  aiChatboxState.lastQuery=null;
  aiChatboxState.messages=[{id:'welcome_msg_'+Date.now(),sender:'ai',text:'Xin chào! Tôi là AI Chatbot của Skill Lens Lab. Tôi có thể giúp bạn giải thích biểu đồ, phân tích xu hướng kỹ năng, so sánh dữ liệu và đưa ra những gợi ý dựa trên thông tin hiện có. Bạn muốn tìm hiểu điều gì?',time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),evidence:null}];
  renderAIChatMessages();
  updateAIChatControlState();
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
  return `<div class="u086-a" data-msg-id="${chatcvEscape(message.id || '')}">
    <span class="u086-av" aria-hidden="true"></span>
    <div class="u086-body">
      <p>${formatMarkdownSafe(message.text)}</p>
    </div>
  </div>`;
}
function renderAIChatMessages() {
  const container=document.getElementById('aiChatMessagesContainer');if(!container)return;
  container.innerHTML=aiChatboxState.messages.map(m=>{
    if(m.id?.startsWith('welcome_msg')) return renderOriginalChatGreeting(m);
    if(m.sender!=='ai') return `<div class="u086-q">${formatMarkdownSafe(m.text)}</div>`;
    const bodyHtml = m.thinking
      ? '<span class="u086-dots" aria-label="Đang suy nghĩ"><i></i><i></i><i></i></span>'
      : (m.streamHtml || `<div>${formatMarkdownSafe(m.text)}</div>`);
    return `<div class="u086-a" data-msg-id="${chatcvEscape(m.id || '')}">
      <span class="u086-av" aria-hidden="true"></span>
      <div class="u086-body">${bodyHtml}${m.stopped?'<span class="u086-stop">— Đã dừng tại đây</span>':''}${!m.streaming&&m.showProfile?renderChatCVProfile(m.data):''}${!m.streaming&&m.data?.companies?renderChatCompanyCards(m.data.companies):''}${!m.streaming&&m.data?.has_more_companies?'<button type="button" class="chatcv-more">Xem thêm công ty phù hợp</button>':''}${m.consent?'<p>Cho phép gửi nội dung CV tới Gemini/Groq để phân tích trong phiên này?</p><button type="button" class="chatcv-consent-yes">Đồng ý và gửi</button> <button type="button" class="chatcv-consent-no">Hủy</button>':''}${m.retry?'<button type="button" class="chatcv-retry">Thử lại</button>':''}</div>
    </div>`;
  }).join('');
  container.querySelectorAll('.chatcv-more').forEach(b=>b.addEventListener('click',()=>handleSendAIChat('Cho tôi xem thêm 4 công ty.')));
  container.querySelectorAll('.chatcv-consent-yes').forEach(b=>b.addEventListener('click',()=>{aiChatboxState.cvConsent=true;aiChatboxState.messages=aiChatboxState.messages.filter(m=>!m.consent);handleSendAIChat();}));
  container.querySelectorAll('.chatcv-consent-no').forEach(b=>b.addEventListener('click',()=>{aiChatboxState.messages=aiChatboxState.messages.filter(m=>!m.consent);renderAIChatMessages();}));
  container.querySelectorAll('.chatcv-retry').forEach(b=>b.addEventListener('click',retryLastFailedAIChat));
  const prompts=document.getElementById('aiChatQuickPrompts');if(prompts)prompts.style.display=aiChatboxState.messages.length===1?'flex':'none';
  scrollAIChatToBottom();
  updateAIChatControlState();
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
  updateAIChatControlState();
}
function removeChatCV() {
  if(aiChatboxState.previewUrl)URL.revokeObjectURL(aiChatboxState.previewUrl);
  aiChatboxState.previewUrl=null;aiChatboxState.pendingFile=null;
  const chip=document.getElementById('chatcv-file-preview');if(chip)chip.hidden=true;
  const img=document.getElementById('chatcv-file-image');if(img){img.removeAttribute('src');img.hidden=true;}
  const input=document.getElementById('chatcv-file-input');if(input)input.value='';
  chatcvStatus('');
  updateAIChatControlState();
}
function chatcvStatus(text){const el=document.getElementById('chatcv-status');if(el)el.textContent=text;}
async function waitForChatMinimumResponseTime(started) {
  const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const remaining=(rm ? 150 : 600)-(performance.now()-started);
  if(remaining>0)await new Promise(resolve=>setTimeout(resolve,Math.ceil(remaining)));
}

function buildStreamingTokens(text) {
  const tokens = [];
  const blocks = String(text || '').split(/\n+/).filter(Boolean);
  if (!blocks.length) return tokens;
  blocks.forEach(line => {
    const isList = /^(\d+[\.)]|[-•*])\s+/.test(line.trim());
    const clean = isList ? line.trim().replace(/^(\d+[\.)]|[-•*])\s+/, '') : line;
    tokens.push({ open: isList ? 'li' : 'p' });
    clean.split(/(\*\*.*?\*\*|\s+)/).filter(Boolean).forEach(part => {
      if (/^\*\*.*\*\*$/.test(part)) {
        tokens.push({ html: '<b>' + chatcvEscape(part.slice(2, -2)) + '</b>' });
      } else if (/^\s+$/.test(part)) {
        tokens.push({ space: true });
      } else {
        tokens.push({ html: chatcvEscape(part) });
      }
    });
  });
  return tokens;
}

function streamAIAnswerIntoMessage(msg, fullText) {
  return new Promise(resolve => {
    clearAIChatStreamTimers();
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tokens = buildStreamingTokens(fullText);
    const body = document.querySelector(`.u086-a[data-msg-id="${msg.id}"] .u086-body`);
    if (!body || !tokens.length) {
      msg.thinking = false;
      msg.streaming = false;
      msg.text = fullText;
      renderAIChatMessages();
      resolve();
      return;
    }

    msg.thinking = false;
    msg.streaming = true;
    aiChatboxState.isStreaming = true;
    updateAIChatControlState();
    body.innerHTML = '';

    let i = 0, el = null, ol = null;
    const caret = document.createElement('span');
    caret.className = 'u086-caret';
    caret.setAttribute('aria-hidden', 'true');

    aiChatboxState.stopStreamingFn = () => {
      clearAIChatStreamTimers();
      caret.remove();
      msg.streamHtml = body.innerHTML;
      msg.stopped = true;
      msg.streaming = false;
      msg.thinking = false;
      aiChatboxState.isStreaming = false;
      aiChatboxState.isTyping = false;
      renderAIChatMessages();
      resolve();
    };

    function tick() {
      if (!msg.streaming) return;
      let n = rm ? tokens.length : (1 + Math.round(Math.random()));
      while (n-- > 0 && i < tokens.length) {
        const tk = tokens[i++];
        if (tk.open === 'p') {
          el = document.createElement('p');
          body.appendChild(el);
          ol = null;
        } else if (tk.open === 'li') {
          if (!ol) {
            ol = document.createElement('ol');
            body.appendChild(ol);
          }
          el = document.createElement('li');
          ol.appendChild(el);
        } else if (tk.space) {
          if (el) el.appendChild(document.createTextNode(' '));
        } else if (el) {
          const w = document.createElement('span');
          w.className = 'u086-w';
          w.innerHTML = tk.html;
          el.appendChild(w);
        }
      }
      if (el) el.appendChild(caret);
      scrollAIChatToBottom();
      if (i < tokens.length) {
        aiChatboxState.streamTimers.push(setTimeout(tick, 45 + Math.random() * 60));
      } else {
        aiChatboxState.streamTimers.push(setTimeout(() => {
          caret.remove();
          msg.streamHtml = body.innerHTML;
          msg.streaming = false;
          aiChatboxState.isStreaming = false;
          renderAIChatMessages();
          resolve();
        }, rm ? 50 : 600));
      }
    }
    tick();
  });
}

async function handleSendAIChat(textToSend) {
  if(aiChatboxState.isTyping || aiChatboxState.isStreaming)return;
  const input=document.getElementById('aiChatInputText');
  const query=(textToSend || input?.value || '').trim();const file=aiChatboxState.pendingFile;
  if(!query && !file)return;
  if(file && !aiChatboxState.cvConsent){if(!aiChatboxState.messages.some(m=>m.consent))aiChatboxState.messages.push({id:'consent_'+Date.now(),sender:'ai',text:'Phân tích CV bằng AI',consent:true});renderAIChatMessages();return;}
  if(query) aiChatboxState.lastQuery = query;
  aiChatboxState.messages.push({id:'user_'+Date.now(),sender:'user',text:(query || 'Phân tích CV và tìm doanh nghiệp phù hợp.')+(file?'\n📎 '+file.name:'')});
  const aiMsg = {id:'ai_'+Date.now(),sender:'ai',text:'',thinking:true,streaming:true,data:null,showProfile:false};
  aiChatboxState.messages.push(aiMsg);
  if(input)input.value='';
  aiChatboxState.isTyping=true;
  let abortedByUser = false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  aiChatboxState.abortController = controller;
  aiChatboxState.stopStreamingFn = () => {
    abortedByUser = true;
    clearAIChatStreamTimers();
    if (controller) controller.abort();
    if (aiChatboxState.activeXhr) { try { aiChatboxState.activeXhr.abort(); } catch(_) {} }
    aiMsg.thinking = false;
    aiMsg.streaming = false;
    aiMsg.stopped = true;
    aiMsg.text = '';
    aiChatboxState.isTyping = false;
    aiChatboxState.isStreaming = false;
    chatcvStatus('');
    renderAIChatMessages();
  };
  renderAIChatMessages();chatcvStatus(file?'Đang tải CV…':'Đang xử lý…');
  const started=performance.now();
  try {
    let data;
    if(file){
      const ctx=getAIChatContext(),form=new FormData();form.append('file',file);form.append('message',query || 'Phân tích CV và tìm doanh nghiệp phù hợp.');form.append('period',ctx.period);form.append('location',ctx.location);form.append('allow_external_llm','true');
      data=await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();aiChatboxState.activeXhr=xhr;xhr.open('POST',chatcvApi()+'/api/insights/cv');xhr.timeout=90000;xhr.withCredentials=true;xhr.upload.onprogress=e=>{if(e.lengthComputable)chatcvStatus(`Đang tải CV: ${Math.round(100*e.loaded/e.total)}%`);};xhr.upload.onload=()=>chatcvStatus('Đã tải xong; đang đọc CV, phân tích và đối chiếu doanh nghiệp…');xhr.onload=()=>{aiChatboxState.activeXhr=null;try{const d=JSON.parse(xhr.responseText);if(xhr.status>=200&&xhr.status<300)resolve(d);else reject(new Error(typeof d.detail==='string'?d.detail:'Chưa phân tích được CV.'));}catch(e){reject(e);}};xhr.onerror=()=>{aiChatboxState.activeXhr=null;reject(new Error('Không kết nối được máy chủ.'));};xhr.onabort=()=>{aiChatboxState.activeXhr=null;reject(new Error('ABORTED'));};xhr.ontimeout=()=>{aiChatboxState.activeXhr=null;reject(new Error('Phân tích vượt thời gian chờ. Bạn có thể thử lại.'));};xhr.send(form);});
    } else {
      const resp=await fetch(chatcvApi()+'/api/insights/chat',{method:'POST',credentials:'include',signal:controller?.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({message:query,conversation_id:aiChatboxState.conversationId,context:getAIChatContext(),history:[],conversation_context:aiChatboxState.conversationContext,cv_session_token:aiChatboxState.cvSessionToken})});
      data=await resp.json();if(!resp.ok)throw new Error(typeof data.detail==='string'?data.detail:'Chưa xử lý được câu hỏi.');
    }
    await waitForChatMinimumResponseTime(started);
    if(abortedByUser) return;
    if(data.cv_session_token)aiChatboxState.cvSessionToken=data.cv_session_token;
    if(data.resolved_context)aiChatboxState.conversationContext=data.resolved_context;
    const showProfile=!!data.cv_profile && (!!file || data.target_role!==aiChatboxState.lastTarget);
    aiMsg.data = data;
    aiMsg.showProfile = showProfile;
    aiMsg.text = data.answer || '';
    if(data.target_role)aiChatboxState.lastTarget=data.target_role;
    aiChatboxState.lastFailedMessage=null;if(file)removeChatCV();
    const renderStart=performance.now();
    aiChatboxState.isTyping=false;
    await streamAIAnswerIntoMessage(aiMsg, aiMsg.text);
    aiChatboxState.lastTiming={server:data.timings,render_ms:performance.now()-renderStart,client_total_ms:performance.now()-started};
    const box=document.getElementById('aiChatboxWindow');
    if(box){box.dataset.renderMs=String(aiChatboxState.lastTiming.render_ms);box.dataset.clientTotalMs=String(aiChatboxState.lastTiming.client_total_ms);}
    chatcvStatus('');
  } catch(error) {
    if (abortedByUser || error?.name === 'AbortError' || error?.message === 'ABORTED') return;
    await waitForChatMinimumResponseTime(started);
    if (abortedByUser) return;
    aiChatboxState.lastFailedMessage=query || 'Phân tích CV và tìm doanh nghiệp phù hợp.';
    aiMsg.thinking = false;
    aiMsg.streaming = false;
    aiMsg.text = error.message;
    aiMsg.retry = true;
    chatcvStatus('Chưa hoàn tất. Bạn có thể thử lại.');
  } finally {
    aiChatboxState.abortController = null;
    aiChatboxState.activeXhr = null;
    aiChatboxState.isTyping=false;
    aiChatboxState.isStreaming=false;
    renderAIChatMessages();
  }
}
function retryLastFailedAIChat(){handleSendAIChat(aiChatboxState.lastFailedMessage || undefined);}
function uploadChatCV(){handleSendAIChat();} // Compatibility with older chat integrations only.

document.addEventListener('DOMContentLoaded',()=>{
  const link=document.createElement('link');link.rel='stylesheet';link.href='/src/styles/chatbox-cv.css?v=20261130-v1';document.head.append(link);
});
