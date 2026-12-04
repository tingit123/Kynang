(() => {
  const scenarioLabel = 'KỊCH BẢN GIẢ LẬP KỸ NĂNG CV — Q2/2026';
  const targetLabel = 'KỊCH BẢN GIẢ LẬP KỸ NĂNG JP + CV — Q2/2026';
  const label = () => window.SKILLLED_TRIAL_MODE === 'jp_target' ? targetLabel : window.SKILLLED_TRIAL_MODE === 'scenario' ? scenarioLabel : 'BASELINE — DỮ LIỆU HIỆN TẠI (BẢN SAO CÔ LẬP)';
  const decorate = () => {
    const flag = document.getElementById('skillledTrialLabel');
    if (flag && flag.textContent !== label()) flag.textContent = label();
    if (['scenario','jp_target'].includes(window.SKILLLED_TRIAL_MODE)) {
      for (const [id, value] of [['kpiOverviewCvsSub','Supply gồm kỹ năng mô phỏng V5 — chưa được ứng viên xác nhận'],['overviewDataProvenanceText',label()]]) {
        const el = document.getElementById(id); if (el && el.textContent !== value) el.textContent = value;
      }
    }
    if (window.SKILLLED_TRIAL_MODE === 'jp_target') {
      const el=document.getElementById('kpiOverviewJobsSub');const value='Demand gồm SCENARIO_SIMULATED_JP — không phải nhu cầu tuyển dụng đã xác minh';if(el&&el.textContent!==value)el.textContent=value;
    }
    const simulated=['scenario','jp_target'].includes(window.SKILLLED_TRIAL_MODE);
    if (simulated) {
      const badge=document.getElementById('exploreSkillsCountBadge');
      if(badge&&badge.textContent.includes('Kỹ Năng Thực Tế'))badge.textContent=badge.textContent.replace('Kỹ Năng Thực Tế (MySQL 3NF)','Kỹ Năng Kịch Bản Mô Phỏng');
      const sub=document.getElementById('exploreKpiJobsSub');const value=window.SKILLLED_TRIAL_MODE==='jp_target'?'Tổng JP giữ nguyên · kỹ năng JP có phần mô phỏng':'JP V3 có bằng chứng · Supply CV mô phỏng V5';if(sub&&sub.textContent!==value)sub.textContent=value;
    }
    const chartBadge=document.getElementById('industryBarChartBadge');
    const chartSub=chartBadge?.parentElement?.nextElementSibling;
    if(chartSub){const value=simulated?'Đối sánh Demand / Supply / Gap trong kịch bản mô phỏng Q2/2026':'Đối sánh Demand / Supply / Gap của BASELINE Q2/2026';if(chartSub.textContent!==value)chartSub.textContent=value;}
    const kindSelect=document.getElementById('skillledTrialSkillType');
    if(kindSelect&&['HARD','TOOL'].includes(window.exploreSkillTypeFilter)&&kindSelect.value!==window.exploreSkillTypeFilter)kindSelect.value=window.exploreSkillTypeFilter;
    for (const id of ['publicQuarterSelect','adminQuarterSelect','industryQuarterSelect','empRankQuarterSelect']) {
      const el = document.getElementById(id); if (el) { el.value = '2026_Q2'; el.disabled = true; }
    }
  };
  const start = () => {
    const anchor = document.getElementById('publicLocationSelect') || document.getElementById('publicQuarterSelect');
    if (!anchor) return;
    const panel = document.createElement('div'); panel.id = 'skillledTrialControls';
    panel.style.cssText = 'padding:12px 18px;border:2px solid #0e9d99;border-radius:14px;background:#effcfb;color:#123e3c;margin:12px 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap';
    const strong = document.createElement('strong'); strong.id = 'skillledTrialLabel'; strong.textContent = label();
    const select = document.createElement('select'); select.id = 'skillledTrialMode'; select.setAttribute('aria-label','Chế độ BASELINE, V3/V5 hoặc JP TARGET');
    select.style.cssText = 'padding:9px;border-radius:9px;border:1px solid #0e9d99;background:white;font:inherit';
    for (const [value,text] of [['baseline','BASELINE — trước bổ sung'],['scenario','SCENARIO — JP V3 + CV V5 mô phỏng'],['jp_target','V3/V5 + JP TARGET — JP và CV mô phỏng']]) { const option = document.createElement('option'); option.value=value; option.textContent=text; select.append(option); }
    select.value=window.SKILLLED_TRIAL_MODE;
    const note=document.createElement('span'); note.textContent='Chỉ Q2 · MySQL cô lập · Production giữ nguyên · Các chức năng ghi không chạy tại đây.';
    const skillSelect=document.createElement('select');skillSelect.id='skillledTrialSkillType';skillSelect.setAttribute('aria-label','Nhóm kỹ năng thử nghiệm');skillSelect.style.cssText=select.style.cssText;
    for (const value of ['HARD','TOOL']) { const option=document.createElement('option');option.value=value;option.textContent=value;skillSelect.append(option); }
    skillSelect.onchange=()=>{if(typeof window.selectExploreSkillType==='function')window.selectExploreSkillType(skillSelect.value);};
    panel.append(strong,select,skillSelect,note);
    const parent = anchor.closest('.filter-bar') || anchor.closest('.global-filter-bar') || anchor.parentElement.parentElement;
    parent.parentElement.insertBefore(panel,parent);
    select.onchange=async () => {
      window.SKILLLED_TRIAL_MODE=select.value; const u=new URL(location.href);u.searchParams.set('trial_mode',select.value);history.replaceState(null,'',u);
      decorate(); if (typeof window.applyGlobalLocationQuarterUpdate==='function') await window.applyGlobalLocationQuarterUpdate(); decorate();
    };
    decorate();new MutationObserver(decorate).observe(document.body,{childList:true,subtree:true,characterData:true});
    if (typeof window.selectExploreSkillType==='function')window.selectExploreSkillType('HARD');
  };
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
})();
