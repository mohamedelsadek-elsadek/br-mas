/* test-v141.js — ضمان farmId/_ts مركزي + حذف بيعيش بعد التحديث */
const S=require('./sync2.js');
const Sync2=S;
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:String(x||'')});
const now=Date.now();
function db(){return {farms:[{id:'f1',_ts:now}],cycles:[],daily:[],whItems:[],whMoves:[],whCfg:[],workers:[],
 wAbsence:[],medStock:[],equipment:[],faults:[],cleaning:[],issues:[],symptomLogs:[],attendanceLogs:[],
 cleaningJobs:[],feedMoves:[],medMoves:[],birdMoves:[],sales:[],recon:[],yearlyRef:[],_del:{}};}
function mk(role,farm,reject){const sent=[];const dbk={sent,ref:()=>({update:(o)=>{const k=Object.keys(o);if(reject&&reject(k[0]))return Promise.reject(new Error('PERMISSION_DENIED'));k.forEach(x=>sent.push(x));return Promise.resolve();}})};const s=S.create({db:dbk,auth:null,root:'erp2'});s.role=role;s.farm=farm;return s;}
function syncAll(s){Sync2.FARM_SCOPED.concat(['farms','recon','yearlyRef','whItems','whMoves','whCfg']).forEach(c=>{if(s.canWriteColl(c))s.markSynced(c);});}

(async()=>{
 // 1) صف fault من غير مزرعة أصلاً (equipment مالوش farm) → مايطلعش أبداً
 let d=db(); d.equipment.push({id:'e1',_ts:now});  // no farm, no farmId
 d.faults.push({id:'ft1',equipId:'e1',farm:'',faultType:'x',desc:'d',date:'2026-12-11',status:'open',_ts:now});
 const A=mk('farm','f1'); syncAll(A);
 let p=A.buildUpdate(d);
 rec('fault من غير مزرعة مايتكتبش',!p.paths['faults/ft1']&&p.unattributable.some(x=>x.id==='ft1'),JSON.stringify(p.unattributable));

 // 2) fault بياخد farmId من المعدة + _ts
 d=db(); d.equipment.push({id:'e1',farm:'f1',_ts:now});
 d.faults.push({id:'ft2',equipId:'e1',farm:'',faultType:'x',desc:'d',date:'2026-12-11',status:'open'});
 const B=mk('farm','f1'); syncAll(B);
 p=B.buildUpdate(d);
 rec('fault بياخد farmId من المعدة',!!p.paths['faults/ft2']&&p.paths['faults/ft2'].farmId==='f1',JSON.stringify(p.paths['faults/ft2']));
 rec('fault بياخد _ts',!!p.paths['faults/ft2']&&!!p.paths['faults/ft2']._ts);

 // 3) كل صف مزرعي خارج لازم يبقى فيه farmId+_ts (فحص شامل)
 d=db(); d.equipment.push({id:'e1',farm:'f1',_ts:now});
 d.faults.push({id:'ft3',equipId:'e1',farm:'f1',faultType:'x',status:'open'});
 d.cleaning.push({id:'cl1',equipId:'e1',farm:'f1',activity:'x'});
 d.issues.push({id:'is1',farmId:'f1',title:'t'});
 d.symptomLogs.push({id:'sy1',farmId:'f1',cycleId:'c1'});
 d.workers.push({id:'w1',farm:'f1',name:'ع'});
 const C=mk('farm','f1'); syncAll(C);
 p=C.buildUpdate(d);
 const bad=Object.keys(p.paths).filter(k=>{const v=p.paths[k];return !v.farmId||!v._ts;});
 rec('كل الصفوف المزرعية فيها farmId+_ts',bad.length===0,JSON.stringify(bad));

 // 4) حذف بعد إعادة تحميل: idColl فاضي بس _delColl موجود
 d=db(); d._del={x9:now}; d._delColl={x9:'wAbsence'}; d._delFarm={x9:'f1'};
 const D=mk('farm','f1'); syncAll(D);
 p=D.buildUpdate(d);
 rec('حذف بيطلع بعد التحديث (_delColl)',!!p.paths['wAbsence/x9']&&p.paths['wAbsence/x9'].farmId==='f1',JSON.stringify(p.paths['wAbsence/x9']));
 rec('مفيش تكرار للـ_ts غير المطلوب',p.paths['wAbsence/x9']._ts===now);

 // 5) من غير _delColl ومن غير idColl → ميتخمّنش
 d=db(); d._del={y9:now};
 const E=mk('farm','f1'); syncAll(E);
 p=E.buildUpdate(d);
 rec('حذف مجهول المجموعة مايتكتبش',!Object.keys(p.paths).some(k=>k.indexOf('y9')>=0));

 const pass=T.filter(t=>t.result==='PASS').length;
 T.forEach(t=>console.log(t.result,'|',t.case,'|',t.extra));
 console.log(JSON.stringify({passed:pass,failed:T.length-pass,total:T.length}));
 process.exit(pass===T.length?0:1);
})();
