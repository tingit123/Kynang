// Isolated renderer tests; fixtures are never served to the application.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('frontend/admin-web-dashboard/index.html','utf8');
const helper=fs.readFileSync('frontend/admin-web-dashboard/src/dashboard-presentation.js','utf8');
const real=JSON.parse(fs.readFileSync('outputs/q3_2026_skills_20261128/api_after_q3.json','utf8'));
function fn(name){const a=html.indexOf('    function '+name+'(');assert(a>=0);const rest=html.slice(a),end=/^    }/m.exec(rest);assert(end);return rest.slice(0,end.index+end[0].length);}
const base=vm.createContext({window:{},document:{addEventListener(){},getElementById(){return null;}}});vm.runInContext(helper,base);
const fixture=Array.from({length:100},(_,i)=>({skill_id:i+1,skill:'Skill '+String(i+1).padStart(3,'0'),gap:100-i,demand:100-i,supply:0}));
for(const [group,start] of [['top',1],['middle',46],['bottom',91]])assert.deepEqual(Array.from(base.dashboardSelectSkillGroup([...fixture].reverse(),group),s=>s.skill_id),Array.from({length:10},(_,i)=>start+i));
for(const n of [0,1,7,10,11,19,20,24,29,30,31])for(const group of ['top','middle','bottom']){
 const size=Math.min(n,10),start=group==='top'?0:group==='middle'?Math.floor((n-size)/2):n-size;
 const got=Array.from(base.dashboardSelectSkillGroup(fixture.slice(0,n),group),s=>s.skill_id);
 assert.deepEqual(got,Array.from({length:size},(_,i)=>start+i+1));assert.equal(new Set(got).size,got.length);
}
const tie=[{skill_id:3,skill:'Z',gap:5,demand:30},{skill_id:2,skill:'A',gap:5,demand:30},{skill_id:1,skill:'X',gap:5,demand:40},{skill_id:4,skill:'N',gap:null,demand:100}];
assert.deepEqual(Array.from(base.dashboardRankSkills(tie),s=>s.skill_id),[1,2,3,4]);
assert.deepEqual(Array.from(base.dashboardRankSkills([...tie].reverse()),s=>s.skill_id),[1,2,3,4]);
assert.equal(base.dashboardRankSkills([...fixture,fixture[0],{...fixture[0],skill:'Alias'}]).length,100);
let checks=[];
for(const period of ['2026_Q2','2026_Q3','2026_ALL'])for(const industry of ['IT','tourism','logistics','economics'])for(const type of ['HARD','TOOL'])for(const axis of ['x','y'])for(const group of ['top','middle','bottom'])for(const scope of ['industry','admin','employer']){
 const api=real[[period,industry,type,'all'].join('|')],pool=api.industries_detail[industry].skills;let config,renderCalls=0;
 const canvas={setAttribute(){}},title={textContent:''};
 const c=vm.createContext({window:{liveDashboardData:api,dashboardDataMode:'mysql'},document:{getElementById:id=>id.endsWith('BarChart')?canvas:id.endsWith('SkillChartTitle')?title:null,addEventListener(){}},currentIndustry:industry,currentAdminIndustry:industry,empCurrentSelectedIndustry:industry,currentGlobalLocation:'all',INDUSTRY_DATA:{[industry]:{label:industry,skills:pool}},industryTop10ChartInst:null,adminIndustryTop10ChartInst:null,empIndustryTop10ChartInst:null,getFilteredIndustrySkills:()=>pool,setChartEmptyState(){},clearChartEmptyState(){},Chart:function(cv,x){config=x;this.canvas=cv;this.options=x.options;this.data=x.data;this.destroy=()=>{};this.update=()=>{};}});
 vm.runInContext(helper,c);c.window.dashboardSkillChartAxis[scope]=axis;c.window.dashboardSkillChartGroup[scope]=group;
 const name={industry:'renderIndustryTop10Chart',admin:'renderAdminIndustryChart',employer:'renderEmployerMarketSkillsTab'}[scope];
 vm.runInContext(fn(name),c);c[name](industry);
 // Independent oracle: all API skills, Gap descending, Demand descending, name, ID.
 const ranked=[...pool].sort((a,b)=>(b.gap??-Infinity)-(a.gap??-Infinity)||(b.demand??-Infinity)-(a.demand??-Infinity)||(a.skill.toLowerCase()<b.skill.toLowerCase()?-1:a.skill.toLowerCase()>b.skill.toLowerCase()?1:0)||String(a.skill_id).localeCompare(String(b.skill_id)));
 const count=Math.min(10,ranked.length),start=group==='top'?0:group==='middle'?Math.floor((ranked.length-count)/2):ranked.length-count;
 const expected=ranked.slice(start,start+count);
 assert.deepEqual(Array.from(config.data.labels),expected.map(s=>s.skill));
 for(const [i,f] of ['demand','supply','gap'].entries())assert.deepEqual(Array.from(config.data.datasets[i].data),expected.map(s=>s[f]));
 assert.equal(config.options.indexAxis,axis);assert(title.textContent.includes({top:'Top 10',middle:'Middle 10',bottom:'Bottom 10'}[group]));
 const minValue=Math.min(0,...expected.flatMap(s=>[s.demand,s.supply,s.gap]).filter(v=>v!==null && v!==undefined));
 assert(config.options.scales[axis==='y'?'x':'y'].min<=minValue,'Negative Gap must remain visible');
 // The actual handlers preserve the independent selection, including when re-rendering.
 c[name]=()=>{renderCalls++;};
 c.setDashboardSkillChartAxis(scope,axis==='x'?'y':'x');assert.equal(c.window.dashboardSkillChartGroup[scope],group);
 c.setDashboardSkillChartGroup(scope,group);assert.equal(c.window.dashboardSkillChartAxis[scope],axis==='x'?'y':'x');assert.equal(renderCalls,2);
 checks.push({period,industry,type,axis,group,scope,count,passed:true});
}
const report={renderer_checks:checks.length,all_passed:true,edge_sizes:[0,1,7,10,11,19,20,24,29,30,31],hundred_skill_ranges:'1-10 / 46-55 / 91-100',tie_break:'Gap DESC, Demand DESC, normalized name ASC, canonical ID ASC',checks};
fs.writeFileSync('outputs/dashboard_skill_groups_20261130/test_results.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,checks:undefined}));
