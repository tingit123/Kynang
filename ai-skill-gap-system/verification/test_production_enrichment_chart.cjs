// Renderer contract with the actual saved Production API payload; never supplies data to the app.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root='outputs/production_q2_deployment_20261128/',html=fs.readFileSync('frontend/admin-web-dashboard/index.html','utf8');
const a=html.indexOf('    function renderIndustryTop10Chart('),b=html.indexOf('    function renderAdminIndustryPills(',a);assert(a>=0&&b>a);
const checks=[];
for(const industry of ['IT','tourism','logistics','economics'])for(const type of ['HARD','TOOL']){
 const api=JSON.parse(fs.readFileSync(root+'api_after_'+industry+'_'+type+'.json','utf8')),top=api.all_skills.slice(0,10);let config;
 const scope={window:{liveDashboardData:api},currentIndustry:industry,INDUSTRY_DATA:{[industry]:{label:industry}},industryTop10ChartInst:null,document:{getElementById:()=>({})},getTop10SkillsForIndustry:()=>top,setChartEmptyState:()=>{},clearChartEmptyState:()=>{},Chart:function(canvas,value){config=value;this.destroy=()=>{};}};
 const c=vm.createContext(scope);vm.runInContext(html.slice(a,b),c);c.renderIndustryTop10Chart(industry);
 assert.deepEqual(Array.from(config.data.labels),top.map(x=>x.skill));
 for(const [i,field] of ['demand','supply','gap'].entries())assert.deepEqual(Array.from(config.data.datasets[i].data),top.map(x=>x[field]));
 assert.equal(config.options.animation,false);
 checks.push({industry,type,chart_rows:top.length,data_and_tooltip_sources:'Actual Production API rates',passed:true});
}
fs.writeFileSync(root+'chart_renderer_verification.json',JSON.stringify({passed:8,checks,scope:'Renderer contract and immediate chart rendering; not a replacement for browser screenshots'},null,2));console.log(JSON.stringify({chart_combinations:8,passed:8}));
