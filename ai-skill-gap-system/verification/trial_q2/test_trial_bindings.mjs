// Isolated unit test of our request/label binding; no browser control or data mocks in the running app.
import fs from 'node:fs/promises';import vm from 'node:vm';import assert from 'node:assert/strict';
const here=new URL('.',import.meta.url),calls=[],elements=new Map(),checks=[];
function element(tag='div'){
 const e={tagName:tag,style:{},children:[],textContent:'',value:'',disabled:false,attrs:{},append(...nodes){this.children.push(...nodes);for(const n of nodes)n.parentElement=this;},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},closest(){return null;}};
 Object.defineProperty(e,'id',{set(v){this._id=v;elements.set(v,this);},get(){return this._id;}});return e;
}
const toolbar=element(),row=element(),group=element(),anchor=element('select');anchor.id='publicLocationSelect';group.parentElement=row;row.parentElement=toolbar;anchor.parentElement=group;toolbar.insertBefore=(node)=>{toolbar.children.unshift(node);node.parentElement=toolbar;};
for(const id of ['publicQuarterSelect','kpiOverviewCvsSub','kpiOverviewJobsSub','overviewDataProvenanceText']){const e=element();e.id=id;}
const doc={readyState:'complete',body:element(),getElementById:id=>elements.get(id)||null,querySelectorAll:()=>[],createElement:tag=>element(tag)};
const location={href:'http://127.0.0.1:8180/?trial_mode=baseline'},storage=new Map();let selectedType=null,refreshes=0;
const window={fetch:async(input)=>{calls.push(String(input));return {ok:true};},setGlobalSkillType:type=>{selectedType=type;},selectExploreSkillType:type=>{selectedType=type;window.exploreSkillTypeFilter=type;}};
window.applyGlobalLocationQuarterUpdate=async()=>{refreshes++;await window.fetch('http://127.0.0.1:8180/api/dashboard/analytics?period=2026_Q2&skill_type=HARD');};
const context=vm.createContext({window,document:doc,location,URL,Request,localStorage:{setItem:(k,v)=>storage.set(k,v)},history:{replaceState:(_,__,url)=>{location.href=String(url);}},MutationObserver:class{observe(){}},console});
for(const name of ['trial-config.js','trial.js'])new vm.Script(await fs.readFile(new URL(name,here),'utf8'),{filename:name}).runInContext(context);
const check=(name,value)=>{assert.ok(value,name);checks.push({test:name,passed:true});};
check('Controls inserted into existing toolbar',toolbar.children[0]?.id==='skillledTrialControls');check('Only Q2 selected and locked',elements.get('publicQuarterSelect').value==='2026_Q2'&&elements.get('publicQuarterSelect').disabled);
check('Initial skill type HARD',selectedType==='HARD');const mode=elements.get('skillledTrialMode');mode.value='scenario';await mode.onchange();
check('Scenario selection refreshes actual Analytics path',refreshes===1&&new URL(calls.at(-1)).searchParams.get('trial_mode')==='scenario');
check('Explicit scenario warning',elements.get('skillledTrialLabel').textContent==='KỊCH BẢN GIẢ LẬP KỸ NĂNG CV — Q2/2026');check('CV caption does not claim simulation is verified',elements.get('kpiOverviewCvsSub').textContent.includes('chưa được ứng viên xác nhận'));
mode.value='baseline';await mode.onchange();check('Baseline switch sends baseline mode',new URL(calls.at(-1)).searchParams.get('trial_mode')==='baseline');
const skill=elements.get('skillledTrialSkillType');skill.value='TOOL';skill.onchange();check('TOOL selector calls existing filter function',selectedType==='TOOL');
await window.fetch('http://127.0.0.1:8180/api/dashboard/analytics?period=2026_Q3');check('Trial remains Q2',new URL(calls.at(-1)).searchParams.get('period')==='2026_Q2');
mode.value='jp_target';await mode.onchange();
check('JP TARGET switches actual API source',new URL(calls.at(-1)).searchParams.get('trial_mode')==='jp_target');
check('JP TARGET honestly labels JP simulation',elements.get('skillledTrialLabel').textContent.includes('JP + CV')&&elements.get('kpiOverviewJobsSub').textContent.includes('SCENARIO_SIMULATED_JP'));
check('Three independent choices exist',mode.children.length===3);
mode.value='scenario';await mode.onchange();check('Returns from JP TARGET to original V3/V5',new URL(calls.at(-1)).searchParams.get('trial_mode')==='scenario');
const out=new URL('../../outputs/jp_target_q2_20261128/ui_binding_tests.json',here);await fs.writeFile(out,JSON.stringify({passed:checks.length,failed:0,scope:'Unit test of injected bindings only; not a visual browser test',checks},null,2));console.log(JSON.stringify({passed:checks.length,failed:0}));
