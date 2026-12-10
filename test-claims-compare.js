const {build}=require('./claims-table.js');const {compare}=require('./compare-roots.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
const db={farms:[{id:'f1'},{id:'f2'}],users:[
 {id:'u1',username:'admin',role:'super',farm:null,name:'المدير'},
 {id:'u2',username:'owner',role:'owner',farm:null},
 {id:'u3',username:'mgr1',role:'farm',farm:'f1'},
 {id:'u4',username:'acc',role:'acct',farm:null}]};
let r=build(db);
rec('claims table built',r.ok&&r.rows.length===4,'blocking='+r.blocking);
rec('email derived',r.rows.find(x=>x.username==='mgr1').email==='mgr1@br-mas.local');
rec('farm claim carried',r.rows.find(x=>x.username==='mgr1').farm==='f1');
let bad=build({farms:[{id:'f1'}],users:[{id:'u1',username:'x',role:'root',farm:null}]});
rec('unknown role blocks',!bad.ok&&bad.errors.some(e=>e.code==='ROLE_NOT_IN_ALLOWLIST'));
bad=build({farms:[{id:'f1'}],users:[{id:'u1',username:'y',role:'farm',farm:null}]});
rec('farm role without farm blocks',!bad.ok&&bad.errors.some(e=>e.code==='FARM_ROLE_WITHOUT_FARM'));
bad=build({farms:[{id:'f1'}],users:[{id:'u1',username:'z',role:'farm',farm:'f9'}]});
rec('unknown farm blocks',!bad.ok&&bad.errors.some(e=>e.code==='FARM_NOT_FOUND'));
bad=build({farms:[{id:'f1'}],users:[{id:'u1',username:'a',role:'acct'},{id:'u2',username:'a',role:'acct'}]});
rec('duplicate username blocks',!bad.ok&&bad.errors.some(e=>e.code==='DUPLICATE_USERNAME'));
bad=build({farms:[{id:'f1'}],users:[{id:'u1',username:'q',role:'super',farm:'f1'}]});
rec('global role with farm warns only',bad.ok&&bad.errors.some(e=>e.code==='GLOBAL_ROLE_WITH_FARM'&&e.warn));
/* compare roots */
const oldDb={farms:[{id:'f1'}],daily:[{id:'d1',farmId:'f1',_ts:1},{id:'d2',farmId:'f2',_ts:2}]};
const newDb={farms:{f1:{id:'f1'}},daily:{d1:{id:'d1',farmId:'f1',_ts:1},d2:{id:'d2',farmId:'f2',_ts:2}}};
let c=compare(oldDb,newDb);
rec('identical shapes compare ok',c.ok&&c.missing.length===0&&c.newTotal===c.oldTotal,'old='+c.oldTotal+' new='+c.newTotal);
const dropped={farms:{f1:{id:'f1'}},daily:{d1:{id:'d1',farmId:'f1',_ts:1}}};
c=compare(oldDb,dropped);
rec('missing row detected',!c.ok&&c.missing.includes('daily/d2'),JSON.stringify(c.missing));
const wrongFarm={farms:{f1:{id:'f1'}},daily:{d1:{id:'d1',farmId:'f2',_ts:1},d2:{id:'d2',farmId:'f2',_ts:2}}};
c=compare(oldDb,wrongFarm);
rec('farm mismatch detected',c.changed.some(x=>x.farmMismatch),JSON.stringify(c.changed));
const extra={farms:{f1:{id:'f1'}},daily:{d1:{id:'d1',farmId:'f1',_ts:1},d2:{id:'d2',farmId:'f2',_ts:2},d3:{id:'d3',farmId:'f1',_ts:3}}};
c=compare(oldDb,extra);
rec('extra row reported',c.extra.includes('daily/d3')&&!c.ok);
const passed=T.filter(t=>t.result==='PASS').length;
console.log(JSON.stringify({passed,failed:T.length-passed,total:T.length}));
T.forEach(t=>console.log([t.result,t.case,t.extra].join(' | ')));
require('fs').writeFileSync('/downloads/work/brmas/test-claims-compare-results.json',JSON.stringify(T,null,1));
process.exit(T.some(t=>t.result==='FAIL')?1:0);
