(function(){
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const api=`http://${location.hostname||'localhost'}:8000/api`;
 async function request(path,options={}){
  const token=localStorage.getItem('access_token')||localStorage.getItem('token');
  const config={credentials:'include',...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} : {})}};
  let response=await fetch(api+path,config);if(response.status===401&&token)response=await fetch(api+path,{...config,credentials:'omit'});
  if(!response.ok)throw Error(response.status===401?'Hãy đăng nhập để xem thông báo.':'Không tải được thông báo. Thử lại.');return response.json();
 }
 function setBadge(count){document.querySelectorAll('[data-worker-unread]').forEach(e=>{e.textContent=String(count);e.hidden=count===0;});}
 function isWorkerSession(){try{const u=JSON.parse(localStorage.getItem('current_user')||'null');return u&&['worker','candidate'].includes(String(u.role||'').toLowerCase());}catch(_){return false;}}
 async function refreshBadge(){if(!isWorkerSession()){document.querySelectorAll('[data-worker-unread]').forEach(e=>e.hidden=true);return;}try{const d=await request('/me/notifications');setBadge(d.unread_count);}catch(_){document.querySelectorAll('[data-worker-unread]').forEach(e=>e.hidden=true);}}
 async function fetchBlobUrl(path){
  const token=localStorage.getItem('access_token')||localStorage.getItem('token');
  const config={credentials:'include',headers:{...(token?{Authorization:`Bearer ${token}`} : {})}};
  let response=await fetch(api+path,config);if(response.status===401&&token)response=await fetch(api+path,{...config,credentials:'omit'});
  if(!response.ok)throw Error('Không tải được tệp đính kèm.');
  return URL.createObjectURL(await response.blob());
 }
 function fmtSize(n){return n==null?'':(n<1024*1024?`${(n/1024).toFixed(1)} KB`:`${(n/1024/1024).toFixed(2)} MB`);}
 function splitBodyAndSig(text){
  const lines=String(text||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n');
  const closings=/^(trân trọng|thân mến|kính thư|best regards|regards|sincerely|kind regards|--)\b/i;
  let idx=-1;
  for(let i=Math.max(0,lines.length-10);i<lines.length;i++){if(closings.test(lines[i].trim())){idx=i;break;}}
  if(idx<0)return {main:lines.join('\n').trim(),sig:[]};
  const sig=[];
  for(const ln of lines.slice(idx).map(l=>l.trim()).filter(Boolean)){
   if(sig.length&&sig[sig.length-1].toLocaleLowerCase()===ln.toLocaleLowerCase())continue;
   if(sig.length&&closings.test(sig[0])&&sig[0].toLocaleLowerCase().includes(ln.toLocaleLowerCase())&&ln.length>2)continue;
   sig.push(ln);
  }
  return {main:lines.slice(0,idx).join('\n').trim(),sig};
 }
 function fileBadge(name){
  const ext=(String(name||'').includes('.')?name.split('.').pop():'file').toUpperCase();
  if(ext==='PDF')return {ext:'PDF',bg:'#FEE2E2',fg:'#DC2626'};
  if(ext==='DOC'||ext==='DOCX')return {ext,bg:'#DBEAFE',fg:'#1D4ED8'};
  if(['PNG','JPG','JPEG','WEBP','SVG'].includes(ext))return {ext,bg:'#DCFCE7',fg:'#15803D'};
  return {ext:ext.slice(0,4)||'FILE',bg:'#F1F5F9',fg:'#475569'};
 }
 function renderNotificationBody(n, logoUrl){
  const {main,sig}=splitBodyAndSig(n.body||'');
  const paras=String(main||n.body||'').split(/\n\s*\n/).map(b=>b.trim()).filter(Boolean)
   .map(b=>`<p style="margin:0 0 11px;line-height:1.68;color:#202124">${esc(b).replace(/\n/g,'<br>')}</p>`).join('');
  const sigHtml=sig.length?`<div style="margin-top:16px;padding-top:12px;border-top:1px solid #E5E7EB">${sig.map((l,i)=>`<div style="font-size:${i===1?'14px':'13px'};font-weight:${i===1?'700':'400'};color:${i===1?'#202124':'#6B7280'};line-height:1.5">${esc(l)}</div>`).join('')}</div>`:'';
  const att=n.attachment;
  const attHtml=att?(()=>{const b=fileBadge(att.filename);const sz=att.size_bytes!=null?` · ${fmtSize(att.size_bytes)}`:'';return `<div style="margin-top:16px;padding:12px 14px;border-radius:10px;background:#F8FAFC;border:1px solid #E5E7EB;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1"><span style="width:36px;height:36px;border-radius:8px;background:${b.bg};color:${b.fg};font-size:11px;font-weight:800;display:grid;place-items:center;flex-shrink:0">${esc(b.ext)}</span><div style="min-width:0"><div style="font-size:13px;font-weight:600;color:#202124;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px" title="${esc(att.filename)}">${esc(att.filename)}</div><div style="font-size:11.5px;color:#6B7280">${esc(b.ext)}${esc(sz)}</div></div></div><button type="button" data-worker-download-att="${esc(att.url)}" data-worker-filename="${esc(att.filename)}" style="padding:7px 14px;border:1px solid #4285F4;border-radius:999px;background:#4285F4;color:#fff;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer">Tải xuống</button></div>`;})():'';
  const bodyContentHtml=n.body_html?n.body_html:(paras+sigHtml);
  return `<div style="margin-top:14px;padding-top:14px;border-top:1px solid #E5E7EB">${logoUrl?`<div style="margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #F1F5F9"><img src="${esc(logoUrl)}" alt="Logo công ty" style="max-height:46px;max-width:180px;object-fit:contain;display:block"></div>`:''}<div style="font-size:14px">${bodyContentHtml}</div>${attHtml}</div>`;
 }
 function mount(root){
  let data=null,error='',loading=true,opened=null,disposed=false;const logoCache=new Map();
  async function loadLogo(n){
   if(!n.logo||!n.logo.url)return;
   if(/^https?:\/\//i.test(n.logo.url)){logoCache.set(n.id,n.logo.url);return;}
   if(logoCache.has(n.id))return;
   try{const u=await fetchBlobUrl(n.logo.url);if(!disposed){logoCache.set(n.id,u);render();}}catch(_){}
  }
  function render(){if(disposed||!root.isConnected)return;root.innerHTML=`<section style="max-width:900px;margin:auto;background:#fff;color:#202124;border:1px solid #E5E7EB;border-radius:14px;padding:24px;box-shadow:0 1px 3px rgba(0,0,0,.05)"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px"><div><h1 style="font-size:24px;font-weight:800;margin:0;color:#202124">Hộp thư thông báo</h1><p style="margin:4px 0 0;font-size:13px;color:#6B7280">${data?data.unread_count+' chưa đọc':''}</p></div><button type="button" style="padding:8px 16px;border:1px solid #E5E7EB;border-radius:999px;background:#F8FAFC;color:#202124;font:inherit;font-size:13px;font-weight:700;cursor:pointer" data-worker-reload>Tải lại</button></div>${loading?'<p role="status" style="color:#6B7280">Đang tải thông báo…</p>':''}${error?`<p role="alert" style="color:#DC2626">${esc(error)}</p>`:''}${data&&!data.notifications.length?'<p style="color:#6B7280">Chưa có thông báo.</p>':''}${data?data.notifications.map(n=>`<article style="border:1px solid ${n.read_at?'#E5E7EB':'#BFDBFE'};background:${n.read_at?'#FFFFFF':'#F8FAFC'};border-radius:12px;padding:16px 18px;margin:12px 0;box-shadow:0 1px 2px rgba(0,0,0,.04)"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap"><button type="button" data-worker-open="${n.id}" style="background:none;border:0;color:#202124;text-align:left;font:inherit;font-size:15.5px;font-weight:700;cursor:pointer;padding:0;flex:1;min-width:180px">${esc(n.title)}</button><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${window.RecruitmentStatuses.chip('delivery',n.read_at?'read':'sent','in_app')}<span style="font-size:12px;color:#6B7280">${esc(window.RecruitmentStatuses.date(n.created_at))}</span>${n.attachment?'<span style="font-size:11.5px;background:#E8F0FE;color:#1967D2;border-radius:999px;padding:2px 8px;font-weight:700">📎 Đính kèm</span>':''}</div></div>${n.simulated?'<p style="font-size:12px;color:#92400E;margin:6px 0 0">Chế độ giả lập (chỉ để thử giao diện)</p>':''}${opened===n.id?renderNotificationBody(n,logoCache.get(n.id)):'<p style="font-size:13px;color:#6B7280;margin:8px 0 0">Bấm tiêu đề để mở nội dung chi tiết.</p>'}</article>`).join(''):''}</section>`;}
  async function load(){loading=true;error='';render();try{data=await request('/me/notifications');setBadge(data.unread_count);if(opened){const cur=data.notifications.find(x=>x.id===opened);if(cur)loadLogo(cur);}}catch(e){data=null;error=e.message;}finally{loading=false;render();}}
  root.onclick=async e=>{if(e.target.closest('[data-worker-reload]')){await load();return;}const dl=e.target.closest('[data-worker-download-att]');if(dl){try{const u=await fetchBlobUrl(dl.dataset.workerDownloadAtt);const a=document.createElement('a');a.href=u;a.download=dl.dataset.workerFilename||'tep-dinh-kem';a.target='_blank';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);}catch(err){error=err.message;render();}return;}const b=e.target.closest('[data-worker-open]');if(b){const id=Number(b.dataset.workerOpen);try{await request('/me/notifications/'+id+'/read',{method:'POST'});opened=id;await load();}catch(e){error=e.message;render();}}};
  load();return()=>{disposed=true;root.onclick=null;logoCache.forEach(u=>{if(u.startsWith('blob:'))URL.revokeObjectURL(u);});};
 }
 function syncHeader(){const main=document.getElementById('main'),nav=document.getElementById('publicNavbar');if(main&&nav)main.style.setProperty('padding-top',(nav.getBoundingClientRect().height+24)+'px','important');}
 function mountPage(main){document.querySelectorAll('#main .page').forEach(e=>e.classList.remove('active'));let root=document.getElementById('page-notifications');if(!root){root=document.createElement('div');root.id='page-notifications';root.className='page';main.appendChild(root);}root.classList.add('active');syncHeader();return mount(root);}
 window.SkillGapWorkerNotifications={mount,mountPage,refreshBadge};
 window.addEventListener('DOMContentLoaded',()=>{setTimeout(refreshBadge,1200);});
 window.addEventListener('focus',refreshBadge);
 window.addEventListener('resize',()=>{if(location.hash==='#/notifications')syncHeader();});
})();
