// Isolated renderer contract using saved real API responses; never supplies app data.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root='outputs/q3_2026_skills_20261128/',html=fs.readFileSync('frontend/admin-web-dashboard/index.html','utf8');
const all=JSON.parse(fs.readFileSync(root+'api_after_q3.json','utf8'));
const start=html.indexOf('    function renderIndustryTop10Chart('),end=html.indexOf('    function renderAdminIndustryPills(',start);assert(start>=0&&end>start);
const checks=[];
for(const period of ['2026_Q2','2026_Q3','2026_ALL'])for(const industry of ['IT','tourism','logistics','economics'])for(const type of ['HARD','TOOL']){
 const api=all[[period,industry,type,'all'].join('|')],top=api.all_skills.slice(0,10);let config;
 const context=vm.createContext({window:{liveDashboardData:api},currentIndustry:industry,INDUSTRY_DATA:{[industry]:{label:industry}},industryTop10ChartInst:null,document:{getElementById:()=>({})},getTop10SkillsForIndustry:()=>top,setChartEmptyState:()=>{},clearChartEmptyState:()=>{},Chart:function(canvas,value){config=value;this.destroy=()=>{};}});
 vm.runInContext(html.slice(start,end),context);context.renderIndustryTop10Chart(industry);
 assert.deepEqual(Array.from(config.data.labels),top.map(x=>x.skill));
 for(const [i,field] of ['demand','supply','gap'].entries())assert.deepEqual(Array.from(config.data.datasets[i].data),top.map(x=>x[field]));
 assert.equal(config.options.animation,false);checks.push({period,industry,type,rows:top.length,passed:true});
}
fs.writeFileSync(root+'chart_payload_contract.json',JSON.stringify({passed:24,failed:0,checks,scope:'Actual API rates bound to the existing chart renderer; does not replace browser verification'},null,2));
console.log(JSON.stringify({chart_combinations:24,passed:24}));
