// Isolated UI race/XSS checks; fixtures are never used by the running application.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('frontend/admin-web-dashboard/index.html','utf8');
function source(name){const start=html.indexOf(`    ${name==='loadEmployerRankings'?'async ':''}function ${name}(`);assert(start>=0,name);const tail=html.slice(start);const end=/^    }/m.exec(tail);return tail.slice(0,end.index+end[0].length);}
const nodes={},requests=[];
function node(id){return nodes[id]??={textContent:'',innerHTML:'',classList:{remove(){},toggle(){}},setAttribute(){},selectedOptions:[{textContent:'Quarter'}]};}
const context=vm.createContext({URLSearchParams,AbortController,currentGlobalQuarter:'2026_Q2',currentGlobalLocation:'all',INDUSTRY_DATA:{IT:{label:'IT'}},
 document:{getElementById:node},fetch(url){return new Promise(resolve=>requests.push({url,resolve}));}});
vm.runInContext(html.match(/^    const employerRankingState =.*$/m)[0]+ '\n'+['employerText','employerLocationLabel','employerRankingQuery','closeEmployerRankingDetail','loadEmployerRankings','setEmployerRankingIndustry'].map(source).join('\n'),context);
(async()=>{
 const first=context.loadEmployerRankings();context.currentGlobalQuarter='2026_Q3';const last=context.loadEmployerRankings();
 requests[1].resolve({ok:true,json:async()=>({total_scope_jobs:0,total_companies:0,notice:'CURRENT_Q3',items:[]})});await last;
 requests[0].resolve({ok:true,json:async()=>({total_scope_jobs:5,total_companies:1,notice:'STALE_Q2',items:[]})});await first;
 assert.equal(nodes.employerRankingNotice.textContent,'CURRENT_Q3');
 await context.loadEmployerRankings();assert.equal(requests.length,2,'same scope must not make duplicate request');
 assert.equal(context.employerText('<script>"&\''),'&lt;script&gt;&quot;&amp;&#39;');
 const industry=context.setEmployerRankingIndustry('IT');
 assert.equal(requests.length,3);assert(requests[2].url.includes('industry=IT'));
 assert.equal(context.currentGlobalQuarter,'2026_Q3');assert.equal(context.currentGlobalLocation,'all');
 requests[2].resolve({ok:true,json:async()=>({total_scope_jobs:0,total_companies:0,notice:'IT',items:[]})});
 console.log(JSON.stringify({latest_response_wins:'PASS',same_scope_deduplicated:'PASS',html_escaped:'PASS',industry_preserves_global_filters:'PASS'}));
})().catch(error=>{console.error(error);process.exitCode=1;});
