const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('frontend/admin-web-dashboard/index.html', 'utf8');
let parsed = 0;
for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
  if (m[1].trim()) { new vm.Script(m[1]); parsed++; }
}
function source(name) {
  const start = html.indexOf(`    function ${name}(`);
  assert(start >= 0, name);
  const tail = html.slice(start);
  const end = /^    }/m.exec(tail);
  assert(end, name);
  return tail.slice(0, end.index + end[0].length);
}
const calls = [], classes = new Set();
const context = vm.createContext({
  window: {print(){calls.push('print');},addEventListener(name, fn, options){calls.push([name,options]);this.cleanup=fn;}},
  document: {body:{classList:{add(x){classes.add(x);},remove(x){classes.delete(x);}}}},
  currentGlobalQuarter:'2025_Q1',currentGlobalLocation:'HCM',currentIndustry:'IT',currentJobRole:'all',
  initIndustry(key){calls.push(key);}
});
vm.runInContext([source('normalizeMergedDashboardRoute'), source('exportDashboardReport'), source('selectIndustry')].join('\n'),context);
for(const [from,to] of [['/explore-industries','/overview'],['/industry','/overview'],['/admin/industry','/admin/dashboard'],['/employer/industry','/employer/dashboard'],['/courses','/courses'],['/soft-skills','/soft-skills']]) {
  assert.equal(context.normalizeMergedDashboardRoute(from),to);
}
context.selectIndustry('logistics');
assert.equal(context.currentGlobalQuarter,'2025_Q1');
assert.equal(context.currentGlobalLocation,'HCM');
assert.equal(context.currentIndustry,'logistics');
context.exportDashboardReport();
assert(calls.includes('print'));
assert(classes.has('printing-dashboard'));
context.window.cleanup();
assert.equal(classes.size,0);
console.log(JSON.stringify({inline_scripts:parsed,legacy_routes:'PASS',industry_preserves_scope:'PASS',print_handler_and_cleanup:'PASS'}));
