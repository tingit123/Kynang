const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('frontend/admin-web-dashboard/index.html','utf8');
const helper=fs.readFileSync('frontend/admin-web-dashboard/src/dashboard-presentation.js','utf8');
const out='outputs/dashboard_presentation_20261130/';
const real=JSON.parse(fs.readFileSync('outputs/q3_2026_skills_20261128/api_after_q3.json','utf8'));
function fn(name){const a=html.indexOf('    function '+name+'(');assert(a>=0);const rest=html.slice(a),end=/^    }/m.exec(rest);assert(end);return rest.slice(0,end.index+end[0].length);}
let checks=[];
const base=vm.createContext({window:{},document:{addEventListener(){}}});vm.runInContext(helper,base);
for(const [period,want] of [['2026_Q2','Cập nhật: 06/2026'],['2026_Q3','Cập nhật: 09/2026'],['2025_ALL','Cập nhật: 2025'],['2025_Q4','Cập nhật: 2025'],['2026_Q4','Cập nhật: 12/2026']])assert.equal(base.dashboardUpdateLabel(period),want);
for(const period of ['2025_ALL','2025_Q1','2025_Q2','2025_Q3','2025_Q4'])assert.equal(base.dashboardRecruitmentCaption({is_reconstructed:true},period),'Từ TopCV');
assert.equal(base.dashboardRecruitmentCaption({},'2026_Q2'),'Từ TopCV');
for(const period of ['2026_Q2','2026_Q3','2026_ALL'])for(const industry of ['IT','tourism','logistics','economics'])for(const type of ['HARD','TOOL'])for(const axis of ['x','y'])for(const scope of ['industry','admin']){
 const api=real[[period,industry,type,'all'].join('|')],top=Array.from(base.dashboardSelectSkillGroup(api.all_skills,'top'));let config;
 const c=vm.createContext({window:{liveDashboardData:api,dashboardDataMode:'mysql'},document:{getElementById:()=>({}),addEventListener(){}},currentIndustry:industry,currentAdminIndustry:industry,INDUSTRY_DATA:{[industry]:{label:industry}},industryTop10ChartInst:null,adminIndustryTop10ChartInst:null,getTop10SkillsForIndustry:()=>top,setChartEmptyState(){},clearChartEmptyState(){},Chart:function(canvas,x){config=x;this.options=x.options;this.data=x.data;this.destroy=()=>{};this.update=()=>{};}});
 c.getFilteredIndustrySkills=()=>api.all_skills;
 vm.runInContext(helper,c);c.window.dashboardSkillChartAxis[scope]=axis;
 const name=scope==='industry'?'renderIndustryTop10Chart':'renderAdminIndustryChart';vm.runInContext(fn(name),c);c[name](industry);
 assert.deepEqual(Array.from(config.data.labels),top.map(s=>s.skill));
 for(const [i,f] of ['demand','supply','gap'].entries())assert.deepEqual(Array.from(config.data.datasets[i].data),top.map(s=>s[f]));
 assert.equal(config.options.indexAxis,axis);assert.equal(config.options.scales[axis==='y'?'x':'y'].type,'linear');assert.equal(config.options.scales[axis==='y'?'y':'x'].type,'category');
 checks.push({period,industry,type,axis,scope,passed:true});
}
assert(!html.includes('id="overviewDataProvenanceBadge"'));assert(!html.includes('id="methodNotePanel"'));assert(!html.includes('id="toggleMethodNoteBtn"'));
fs.writeFileSync(out+'chart_copy_checks.json',JSON.stringify({count:checks.length,all_passed:true,checks,period_labels:'PASS',removed_panels:'PASS',scope:'Renderer contracts using saved real API responses; not browser screenshot verification'},null,2));
console.log(JSON.stringify({chart_combinations:checks.length,passed:checks.length,period_labels:'PASS',removed_panels:'PASS'}));
