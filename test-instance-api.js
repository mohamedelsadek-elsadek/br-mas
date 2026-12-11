/* test-instance-api.js — التطبيق بينادي الدوال على instance المزامنة (S2)،
   فلازم تكون موجودة على الـinstance وبالـnamespace. الغياب بيرجّع undefined
   وبيسكت الدمج كله من غير أي خطأ ظاهر. */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
function mockDb(){const calls=[];
  function ref(path){return {path,orderByChild(f){const q={field:f};q.equalTo=()=>({path,query:{field:f},on(){},off(){}});return q;},on(){},off(){},update(obj){calls.push({path,obj});return Promise.resolve();}};}
  return {ref,calls};}
const mockAuth=()=>({currentUser:null,signInWithEmailAndPassword(){const u={uid:'uid-1',getIdTokenResult:()=>Promise.resolve({claims:{role:'super'}})};this.currentUser=u;return Promise.resolve({user:u});}});
const inst=()=>S.create({db:mockDb(),auth:mockAuth()});

(async()=>{
const s=inst();
await s.signIn({username:'admin'},'pw');
['mergeRows','planMerge','applyMerge','seedBaseline','seedCollection','signIn','attach','commit'].forEach(fn=>{
  rec('instance has '+fn,typeof s[fn]==='function','typeof='+typeof s[fn]);
});
rec('namespace still exports mergeRows',typeof S.mergeRows==='function');
rec('namespace still exports planMerge',typeof S.planMerge==='function');
rec('namespace still exports applyMerge',typeof S.applyMerge==='function');

/* الاستخدام الفعلي زي التطبيق بالحرف */
const DB={farms:[]};
const r=s.mergeRows(DB,'farms',{f1:{id:'f1',name:'مزرعة',houses:[{id:'h1'}],_ts:10}});
rec('instance mergeRows merges a farm row',r.changed===true&&DB.farms.length===1&&DB.farms[0].id==='f1');
rec('instance mergeRows returns counters',r.added===1&&r.updated===0);

const plan=s.planMerge({daily:[{id:'d1',dead:1,_ts:10}]},{daily:[{id:'d1',dead:2,_ts:20},{id:'d9',_ts:1}]});
rec('instance planMerge returns a plan',plan&&plan.totals&&plan.totals.updates===1&&plan.totals.fileOnly===1,JSON.stringify(plan&&plan.totals));

const DB2={daily:[{id:'d1',dead:1,_ts:10}]};
const n=s.applyMerge(DB2,{daily:[{id:'d1',dead:2,_ts:20}]},plan);
rec('instance applyMerge writes the newer row',n===1&&DB2.daily[0].dead===2);

/* الوصلة اللي التطبيق بيعتمد عليها في s2Attach */
const DB3={daily:[{id:'d1',farmId:'f1',dead:1,_ts:10}]};
const seeded=s.seedCollection('daily',DB3,{d1:{id:'d1',dead:3,_ts:1}});
rec('instance seedCollection works',seeded===1&&!!s.lastPushed.daily&&!!s.lastPushed.daily.d1);
/* v138: seedBaseline بقت لا تفعل شيء — خط الأساس بقى من السحابة عن طريق seedCollection */
rec('instance seedBaseline is a no-op (v138)',s.seedBaseline(DB3)===0);

const pass=T.filter(t=>t.result==='PASS').length;
const out={total:T.length,passed:pass,failed:T.length-pass,cases:T};
console.log(JSON.stringify(out,null,1));
require('fs').writeFileSync('test-instance-api-results.json',JSON.stringify(out,null,1));
process.exit(pass===T.length?0:1);
})();
