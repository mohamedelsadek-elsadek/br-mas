/* test-refused-del.js — v140: حذف السحابة بترفضه مايعيدش للأبد */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:String(x||'')});
const now=Date.now();
function db(){return {farms:[{id:'f1',_ts:now}],cycles:[],daily:[],whItems:[],whMoves:[],whCfg:[],workers:[],wAbsence:[],medStock:[],equipment:[],faults:[],cleaning:[],issues:[],symptomLogs:[],attendanceLogs:[],cleaningJobs:[],feedMoves:[],medMoves:[],birdMoves:[],sales:[],recon:[],yearlyRef:[],_del:{x1:now}};}
function fake(reject){const sent=[];return {sent,ref:()=>({update:(o)=>{const k=Object.keys(o);if(reject&&reject(k[0]))return Promise.reject(new Error('PERMISSION_DENIED: Permission denied'));k.forEach(x=>sent.push(x));return Promise.resolve();}})};}
(async()=>{
 // 1) حذف مالوش مزرعة معروفة: بيتبعت مرة، لو اترفض بيتسجل ومش بيعيد
 let d=db(); let f=fake(p=>p==='wAbsence/x1');
 const A=S.create({db:f,auth:null,root:'erp2'});A.role='farm';A.farm='f1';
 ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs'].forEach(c=>A.markSynced(c));
 A.idColl['x1']='wAbsence';
 let p=A.buildUpdate(d);
 rec('الحذف داخل الدفعة',!!p.paths['wAbsence/x1']);
 let r=await A.commit(d);
 rec('الرفض اتسجل كـ«حذف مرفوض» مش فشل',(r.refusedDeletes||[]).length===1&&r.failed.length===0&&r.ok===true,JSON.stringify({ref:r.refusedDeletes,failed:r.failed}));
 p=A.buildUpdate(d);
 rec('مش بيعيد تاني',!p.paths['wAbsence/x1']);

 // 2) حذف مزرعته: بيطلع بالـfarmId
 d=db(); f=fake();
 const B=S.create({db:f,auth:null,root:'erp2'});B.role='farm';B.farm='f1';
 ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs'].forEach(c=>B.markSynced(c));
 B.idColl['x1']='wAbsence';B.idFarm['x1']='f1';
 p=B.buildUpdate(d);
 rec('حذف مزرعته بيطلع بالـfarmId',!!p.paths['wAbsence/x1']&&p.paths['wAbsence/x1'].farmId==='f1',JSON.stringify(p.paths['wAbsence/x1']));

 // 3) حذف مزرعة تانية: بيتخطى من غير أي كتابة
 d=db(); f=fake();
 const C=S.create({db:f,auth:null,root:'erp2'});C.role='farm';C.farm='f1';
 ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs'].forEach(c=>C.markSynced(c));
 C.idColl['x1']='wAbsence';C.idFarm['x1']='f2';
 p=C.buildUpdate(d);
 rec('حذف مزرعة تانية مايتكتبش',!p.paths['wAbsence/x1']&&p.skipped.some(x=>x.reason==='other-farm-delete'),JSON.stringify(p.skipped));

 // 4) _delFarm بيستخدم لو idFarm فاضي
 d=db();d._delFarm={x1:'f1'}; f=fake();
 const D=S.create({db:f,auth:null,root:'erp2'});D.role='farm';D.farm='f1';
 ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs'].forEach(c=>D.markSynced(c));
 D.idColl['x1']='wAbsence';
 p=D.buildUpdate(d);
 rec('_delFarm بيكمّل المزرعة',!!p.paths['wAbsence/x1']&&p.paths['wAbsence/x1'].farmId==='f1');
 const pass=T.filter(t=>t.result==='PASS').length;
 T.forEach(t=>console.log(t.result,'|',t.case,'|',t.extra));
 console.log(JSON.stringify({passed:pass,failed:T.length-pass,total:T.length}));
 process.exit(pass===T.length?0:1);
})();
