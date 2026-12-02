/* Display copy and chart orientation only. Never changes API data or provenance. */
const DASHBOARD_PRODUCT_INTRO = 'Skill Lens Lab giúp khám phá nhu cầu tuyển dụng, nguồn cung kỹ năng và xu hướng việc làm theo ngành nghề, địa bàn và thời gian.';
function dashboardUpdateLabel(period) {
  const match=String(period || '').match(/^(\d{4})_(ALL|Q([1-4]))$/);
  if(!match)return 'Cập nhật: Chưa có thông tin';
  if(match[1]==='2025' || match[2]==='ALL')return 'Cập nhật: '+match[1];
  return 'Cập nhật: '+String(Number(match[3])*3).padStart(2,'0')+'/'+match[1];
}
function dashboardMarketSubtitle(period) {
  return 'Nhu cầu, nguồn cung và chênh lệch của thị trường • '+dashboardUpdateLabel(period);
}
function dashboardLocationLabel(value) {
  return String(value || 'Toàn quốc').replace(/toàn bộ địa bàn trong dataset/gi,'Toàn quốc');
}
function dashboardRecruitmentCaption(data,period,isLive=true) {
  if(String(period).startsWith('2025'))return 'Từ TopCV';
  if(!isLive || data?.is_reconstructed)return 'Số liệu tham khảo';
  if(data?.data_availability?.has_job_data===false)return 'Chưa có dữ liệu';
  return 'Từ TopCV';
}
function dashboardDataNote(data,period) {
  if(data?.is_reconstructed || String(period).startsWith('2025'))return 'Số liệu tham khảo phục vụ nghiên cứu.';
  return data?.skill_enrichment?.has_simulated_links ? 'Tin tuyển dụng từ TopCV; thống kê kỹ năng mang tính tham khảo.' : 'Số liệu theo ngành, địa bàn và kỳ đang chọn.';
}
function dashboardAvailabilityText(availability) {
  if(availability?.has_data===false)return 'Chưa có dữ liệu cho bộ lọc này.';
  return availability?.partial_notice ? 'Các chỉ số mang tính tham khảo.' : '';
}
window.dashboardSkillChartAxis={industry:'x',admin:'x',employer:'x'};
window.dashboardSkillChartGroup={industry:'top',admin:'top',employer:'top'};
const DASHBOARD_SKILL_GROUP_LABELS={top:'Top 10',middle:'Middle 10',bottom:'Bottom 10'};
function dashboardRankSkills(skills) {
  const text=value=>String(value ?? '').trim().normalize('NFC').toLowerCase();
  const key=s=>s.canonical_skill_id ?? s.skill_id ?? s.id ?? text(s.skill || s.skill_name || s.name);
  const number=value=>value===null || value===undefined || value==='' || !Number.isFinite(Number(value)) ? -Infinity : Number(value);
  const compareText=(a,b)=>a<b?-1:a>b?1:0;
  const ranked=[...(skills || [])].sort((a,b)=>{
    for(const field of ['gap','demand']) {
      const av=number(a[field]),bv=number(b[field]);
      if(av!==bv)return av>bv?-1:1;
    }
    return compareText(text(a.skill || a.skill_name || a.name),text(b.skill || b.skill_name || b.name)) || compareText(String(key(a)),String(key(b)));
  });
  const seen=new Set();
  return ranked.filter(s=>{
    const id=String(key(s));
    if(!id || seen.has(id))return false;
    seen.add(id);return true;
  });
}
function dashboardSelectSkillGroup(skills,group='top') {
  const ranked=dashboardRankSkills(skills),size=Math.min(10,ranked.length);
  const start=group==='bottom'?ranked.length-size:group==='middle'?Math.floor((ranked.length-size)/2):0;
  return ranked.slice(start,start+size);
}
function dashboardUpdateSkillGroupTitle(scope) {
  const label=DASHBOARD_SKILL_GROUP_LABELS[window.dashboardSkillChartGroup[scope]] || DASHBOARD_SKILL_GROUP_LABELS.top;
  const title=document.getElementById(scope+'SkillChartTitle');
  if(title)title.textContent=scope==='admin'?'Đối Sánh '+label+' Kỹ Năng Theo Ngành Toàn Hệ Thống':label+' Kỹ Năng Trọng Điểm Theo Ngành';
  const summary=scope==='admin'?document.getElementById('adminIndustrySummaryText'):null;
  if(summary?.firstChild?.nodeType===3)summary.firstChild.nodeValue='Đang xem '+label+' kỹ năng của ngành: ';
}
function dashboardIndustryChartSkills(indKey,scope) {
  dashboardUpdateSkillGroupTitle(scope);
  const skills=typeof getFilteredIndustrySkills==='function'?getFilteredIndustrySkills(indKey):(INDUSTRY_DATA[indKey]?.skills || []);
  return dashboardSelectSkillGroup(skills,window.dashboardSkillChartGroup[scope]);
}
function dashboardRerenderSkillChart(scope) {
  if(scope==='industry')renderIndustryTop10Chart(currentIndustry);
  else if(scope==='admin')renderAdminIndustryChart(currentAdminIndustry);
  else renderEmployerMarketSkillsTab();
}
function setDashboardSkillChartGroup(scope,group,button) {
  if(!Object.hasOwn(window.dashboardSkillChartGroup,scope) || !Object.hasOwn(DASHBOARD_SKILL_GROUP_LABELS,group))return;
  window.dashboardSkillChartGroup[scope]=group;
  button?.parentElement?.querySelectorAll('button').forEach(b=>{
    const active=b.dataset.group===group;b.setAttribute('aria-pressed',String(active));b.style.background=active?'#0fa39e':'#f1f5f9';b.style.color=active?'#fff':'#64748b';
  });
  dashboardRerenderSkillChart(scope);
}
function dashboardSkillChartScales(axis) {
  const font={family:"'Be Vietnam Pro', system-ui, sans-serif",weight:'600',size:11};
  const category={type:'category',stacked:false,grid:{display:true,color:'rgba(0,0,0,0.05)'},ticks:{font,color:'#334155',maxRotation:axis==='y'?0:30,minRotation:0}};
  const percent={type:'linear',stacked:false,min:0,max:100,grid:{display:true,color:'rgba(0,0,0,0.06)',lineWidth:context=>context.tick?.value===0?2:1},ticks:{font,color:'#64748b',stepSize:10,callback:value=>value+'%'}};
  return axis==='y'?{x:percent,y:category}:{x:category,y:percent};
}
function dashboardCreateSkillChart(canvas,config,scope) {
  const axis=window.dashboardSkillChartAxis[scope] || 'x';
  const scales=dashboardSkillChartScales(axis);
  const values=(config.data?.datasets || []).flatMap(series=>series.data || []).filter(v=>v!==null && v!==undefined && Number.isFinite(Number(v))).map(Number);
  const percent=scales[axis==='y'?'x':'y'];
  percent.min=Math.floor(Math.min(0,...values)/10)*10;
  percent.max=Math.ceil(Math.max(100,...values)/10)*10;
  // Configure orientation before Chart.js parses data or starts any animation.
  const previous=config.options || {};
  config.options={...previous,indexAxis:axis,animation:false,scales,
    interaction:{...previous.interaction,mode:'index',axis,intersect:false},
    plugins:{...previous.plugins,tooltip:{...previous.plugins?.tooltip,mode:'index',intersect:false}}};
  config.data.datasets=config.data.datasets.map(series=>({...series,indexAxis:axis,grouped:true,barThickness:'flex',maxBarThickness:axis==='y'?14:36}));
  const wrap=canvas.parentElement;
  if(wrap?.style && wrap?.dataset){
    if(!wrap.dataset.skillChartColumnHeight)wrap.dataset.skillChartColumnHeight=wrap.style.height || '380px';
    wrap.style.height=axis==='y'?Math.max(380,(config.data.labels?.length || 0)*48+60)+'px':wrap.dataset.skillChartColumnHeight;
  }
  return new Chart(canvas,config);
}
function dashboardOrientSkillChart(chart,scope) {
  if(!chart)return;
  const axis=window.dashboardSkillChartAxis[scope] || 'x';
  chart.canvas?.setAttribute('aria-label',axis==='y'?'Biểu đồ kỹ năng dạng ngang':'Biểu đồ kỹ năng dạng cột');
}
function setDashboardSkillChartAxis(scope,axis,button) {
  if(!['industry','admin','employer'].includes(scope) || !['x','y'].includes(axis))return;
  window.dashboardSkillChartAxis[scope]=axis;
  button?.parentElement?.querySelectorAll('button').forEach(b=>{
    const active=b.dataset.axis===axis;b.setAttribute('aria-pressed',String(active));b.style.background=active?'#0fa39e':'#f1f5f9';b.style.color=active?'#fff':'#64748b';
  });
  dashboardRerenderSkillChart(scope);
}
document.addEventListener('DOMContentLoaded',()=>{
  for(const [id,scope] of [['industryTop10BarChart','industry'],['adminIndustryTop10BarChart','admin'],['empIndustryTop10BarChart','employer']]){
    const canvas=document.getElementById(id);if(!canvas)continue;
    const group=document.createElement('div');group.setAttribute('role','group');group.setAttribute('aria-label','Hướng hiển thị biểu đồ kỹ năng');group.style.cssText='display:flex;justify-content:flex-end;gap:4px;margin:0 0 10px;';
    for(const [axis,label] of [['x','Cột'],['y','Ngang']]){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.axis=axis;b.setAttribute('aria-pressed',String(axis==='x'));b.style.cssText='padding:5px 12px;border:0;border-radius:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:'+(axis==='x'?'#0fa39e;color:#fff':'#f1f5f9;color:#64748b');b.addEventListener('click',()=>setDashboardSkillChartAxis(scope,axis,b));group.append(b);
    }
    canvas.parentElement.before(group);
    const ranks=document.createElement('div');ranks.setAttribute('role','group');ranks.setAttribute('aria-label','Nhóm xếp hạng kỹ năng');ranks.dataset.skillRankScope=scope;ranks.style.cssText='display:flex;justify-content:flex-end;flex-wrap:wrap;gap:4px;margin:0 0 10px;';
    for(const [rank,label] of Object.entries(DASHBOARD_SKILL_GROUP_LABELS)){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.group=rank;b.setAttribute('aria-pressed',String(rank==='top'));b.style.cssText='padding:5px 12px;border:0;border-radius:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:'+(rank==='top'?'#0fa39e;color:#fff':'#f1f5f9;color:#64748b');b.addEventListener('click',()=>setDashboardSkillChartGroup(scope,rank,b));ranks.append(b);
    }
    canvas.parentElement.before(ranks);
  }
});
