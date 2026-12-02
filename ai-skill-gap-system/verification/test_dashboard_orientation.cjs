const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const out='outputs/dashboard_bar_orientation_fix/';
const html=fs.readFileSync('frontend/admin-web-dashboard/index.html','utf8');
const helper=fs.readFileSync('frontend/admin-web-dashboard/src/dashboard-presentation.js','utf8');
const apis=JSON.parse(fs.readFileSync(out+'api_readonly.json','utf8'));
const before=JSON.stringify(apis);
function fn(source,name){const start=source.indexOf('    function '+name+'(');assert(start>=0);const rest=source.slice(start),end=/^    }/m.exec(rest);assert(end);return rest.slice(0,end.index+end[0].length);}
function expectedSkills(pool,type,group){
 let skills=pool.filter(s=>!type || (s.skill_type||s.type)===type);
 const number=v=>v==null?-Infinity:Number(v);
 const txt=s=>String(s.skill||s.skill_name||s.name).trim().normalize('NFC').toLowerCase();
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 skills=[...skills].sort((a,b)=>cmp(number(b.gap),number(a.gap))||cmp(number(b.demand),number(a.demand))||cmp(txt(a),txt(b))||cmp(String(a.skill_id),String(b.skill_id)));
 const count=Math.min(10,skills.length),start=group==='top'?0:group==='middle'?Math.floor((skills.length-count)/2):skills.length-count;
 return skills.slice(start,start+count);
}
const checks=[];let empty=0,negative=0,tooltipChecks=0;
for(const [key,api] of Object.entries(apis))for(const industry of ['IT','tourism','logistics','economics'])for(const scope of ['industry','admin','employer'])for(const type of scope==='employer'?[null]:['HARD','TOOL','KNOWLEDGE','CERTIFICATION'])for(const group of ['top','middle','bottom'])for(const axis of ['x','y']){
 const detail=api.industries_detail[industry],pool=detail?.skills||[],expected=expectedSkills(pool,type,group);
 let config,created=0,updates=0;
 const canvas={parentElement:{style:{height:'380px'},dataset:{}},setAttribute(){}},title={textContent:''};
 const context=vm.createContext({window:{liveDashboardData:api,dashboardDataMode:'mysql',exploreSkillTypeFilter:type},document:{addEventListener(){},getElementById:id=>id.endsWith('BarChart')?canvas:id.endsWith('SkillChartTitle')?title:null},INDUSTRY_DATA:{[industry]:{label:industry,skills:pool}},currentIndustry:industry,currentAdminIndustry:industry,empCurrentSelectedIndustry:industry,currentGlobalLocation:key.split('|')[1],industryTop10ChartInst:null,adminIndustryTop10ChartInst:null,empIndustryTop10ChartInst:null,setChartEmptyState(){},clearChartEmptyState(){},Chart:function(cv,c){
   // Assert at construction time, before any post-construction helper runs.
   created++;config=c;assert.equal(c.options.indexAxis,axis);assert.equal(c.options.animation,false);
   assert.equal(c.options.interaction.axis,axis);assert.equal(c.options.interaction.mode,'index');
   for(const s of Object.values(c.options.scales))assert.equal(s.stacked,false);
   for(const s of c.data.datasets){assert.equal(s.indexAxis,axis);assert.equal(s.grouped,true);assert.equal(s.barThickness,'flex');assert(s.maxBarThickness<=(axis==='y'?14:36));}
   this.canvas=cv;this.options=c.options;this.data=c.data;this.destroy=()=>{};this.update=()=>{updates++;};
 }});
 vm.runInContext(helper,context);context.window.dashboardSkillChartAxis[scope]=axis;context.window.dashboardSkillChartGroup[scope]=group;
 vm.runInContext(fn(html,'getFilteredIndustrySkills'),context);
 const name={industry:'renderIndustryTop10Chart',admin:'renderAdminIndustryChart',employer:'renderEmployerMarketSkillsTab'}[scope];
 vm.runInContext(fn(html,name),context);context[name](industry);
 assert.equal(updates,0,'No axis mutation/update after the constructor');
 if(!expected.length){assert.equal(created,0);empty++;}
 else{
   assert.equal(created,1);assert.deepEqual(Array.from(config.data.labels),expected.map(s=>s.skill||s.name));
   assert.equal(config.data.datasets.length,3);
   for(const [i,field] of ['demand','supply','gap'].entries()){
     assert.deepEqual(Array.from(config.data.datasets[i].data),expected.map(s=>s[field]));
     for(const [index,s] of expected.entries()){
       const series=config.data.datasets[i],text=config.options.plugins.tooltip.callbacks.label({dataset:series,raw:s[field],label:s.skill,dataIndex:index});
       assert(text.includes(String(s[field])+'%'));assert(text.includes(series.label));tooltipChecks++;
     }
   }
   const scale=config.options.scales[axis==='y'?'x':'y'];
   const values=expected.flatMap(s=>[s.demand,s.supply,s.gap]).filter(v=>v!=null);
   assert(scale.min<=Math.min(0,...values));assert(scale.max>=Math.max(100,...values));
   if(expected.some(s=>s.gap<0))negative++;
   assert.equal(canvas.parentElement.style.height,axis==='y'?Math.max(380,expected.length*48+60)+'px':'380px');
 }
 checks.push({period:key.split('|')[0],location:key.split('|')[1],industry,scope,type,group,axis,count:expected.length,passed:true});
}
assert.equal(JSON.stringify(apis),before,'API source payloads must not be mutated');
// Demonstrate the previous lifecycle bug with the actual 2025 payload and baseline source.
const oldHtml=fs.readFileSync(out+'index.html.before','utf8'),oldHelper=fs.readFileSync(out+'dashboard-presentation.js.before','utf8');
let initial;
const old=vm.createContext({window:{liveDashboardData:apis['2025_ALL|all'],dashboardDataMode:'mysql'},document:{addEventListener(){},getElementById:()=>null},currentIndustry:'IT',INDUSTRY_DATA:{IT:{skills:apis['2025_ALL|all'].industries_detail.IT.skills,label:'IT'}},industryTop10ChartInst:null,getFilteredIndustrySkills:()=>expectedSkills(apis['2025_ALL|all'].industries_detail.IT.skills,'HARD','top'),setChartEmptyState(){},clearChartEmptyState(){},Chart:function(cv,c){initial={axis:c.options.indexAxis||'x (default)',animation:c.options.animation??'enabled (default)'};this.options=c.options;this.data=c.data;this.update=()=>{};this.destroy=()=>{};}});
vm.runInContext(oldHelper,old);old.window.dashboardSkillChartAxis.industry='y';old.document.getElementById=()=>({});vm.runInContext(fn(oldHtml,'renderIndustryTop10Chart'),old);old.renderIndustryTop10Chart('IT');
assert.equal(initial.axis,'x (default)');assert.equal(initial.animation,'enabled (default)');
const report={all_passed:true,cases:checks.length,empty_cases:empty,cases_with_negative_gap:negative,tooltip_value_checks:tooltipChecks,api_payload_sha256:crypto.createHash('sha256').update(before).digest('hex'),baseline_constructor:initial,after_constructor:{axis:'selected axis before parsing',animation:false},checks};
fs.writeFileSync(out+'test_results.json',JSON.stringify(report,null,2));console.log(JSON.stringify({...report,checks:undefined}));
