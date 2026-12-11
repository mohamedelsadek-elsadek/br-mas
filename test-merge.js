/* test-merge.js — استيراد ودمج: دمج بالـ id، الأحدث _ts يكسب، مفيش حذف،
   وصفوف الملف اللي مش في السحابة بتتعرض ومبتتكتبش. */
const S=require('./sync2.js');
/* v138: خط الأساس من السحابة — هنا السحابة فيها نفس صفوف الجهاز */
function cloudSeed(s,db){
  ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock',
   'equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs','recon','yearlyRef',
   'whItems','whMoves','whCfg'].forEach(c=>{
    const v={};(db[c]||[]).forEach(r=>{if(r&&r.id!=null)v[r.id]=JSON.parse(JSON.stringify(r));});
    s.seedCollection(c,db,v);
  });
}
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
function mockDb(){const calls=[];
  function ref(path){return {path,on(){},off(){},update(obj){calls.push({path,obj});return Promise.resolve();}};}
  return {ref,calls};}
function mockAuth(claims){return {currentUser:null,
  signInWithEmailAndPassword(){const user={uid:'uid-1',getIdTokenResult:()=>Promise.resolve({claims})};
    this.currentUser=user;return Promise.resolve({user});}};}
const db=()=>({
  farms:[{id:'f1',name:'أ',_ts:100},{id:'f2',name:'ب',_ts:100}],
  daily:[{id:'d1',farmId:'f1',dead:3,_ts:100},{id:'d2',farmId:'f1',dead:4,_ts:300}],
  sales:[{id:'s1',farmId:'f1',amount:5,_ts:100}],
  users:[{id:'u1',username:'admin',passH:'X'}],
  _del:{d9:1},settings:{company:'x'},_meta:{rev:3}
});
const file=()=>({
  farms:[{id:'f1',name:'أ',_ts:100}],
  daily:[{id:'d1',farmId:'f1',dead:9,_ts:200},      /* أحدث → يتحدّث */
         {id:'d2',farmId:'f1',dead:4,_ts:100},      /* أقدم → الجهاز يكسب */
         {id:'d7',farmId:'f1',dead:1,_ts:50}],      /* في الملف بس */
  sales:[{id:'s1',farmId:'f1',amount:5}],           /* من غير _ts → أقدم */
  users:[{id:'u1'}],_del:{d9:1,d8:2},settings:{company:'y'},_meta:{rev:9}
});
(async()=>{
 const plan=S.planMerge(db(),file(),{});
 rec('newer file row queued for update',plan.byColl.daily.updates===1,'u='+plan.byColl.daily.updates);
 rec('older file row keeps local',plan.byColl.daily.localNewer===1);
 rec('missing _ts treated as oldest',plan.byColl.sales.localNewer===1&&plan.byColl.sales.updates===0);
 rec('file-only row listed, not queued',plan.byColl.daily.fileOnly===1&&plan.fileOnly[0].id==='d7');
 rec('users/_del/settings/_meta skipped',plan.skipped.users===1&&plan.skipped._del===2&&plan.skipped.settings===1&&plan.skipped._meta===1,
   JSON.stringify(plan.skipped));
 rec('totals match buckets',plan.totals.updates===1&&plan.totals.localNewer===3&&plan.totals.fileOnly===1,JSON.stringify(plan.totals));

 const DB=db();
 const n=S.applyMerge(DB,file(),plan);
 rec('only the newer row is applied',n===1&&DB.daily.find(x=>x.id==='d1').dead===9);
 rec('applied row keeps the file value and _ts',DB.daily.find(x=>x.id==='d1')._ts===200);
 rec('older local row untouched',DB.daily.find(x=>x.id==='d2').dead===4&&DB.daily.find(x=>x.id==='d2')._ts===300);
 rec('file-only row not written',!DB.daily.some(x=>x.id==='d7'));
 rec('local-only rows are never deleted',DB.farms.length===2&&DB.sales.length===1);

 /* دور farm: صفوف مزرعة تانية متتدمجش */
 const p2=S.planMerge(db(),{daily:[{id:'d1',farmId:'f2',dead:99,_ts:900},{id:'d2',farmId:'f1',dead:77,_ts:900}]},{farm:'f1'});
 rec('farm role: other farm row excluded',p2.byColl.daily.otherFarm===1&&p2.byColl.daily.updates===1,
   JSON.stringify(p2.byColl.daily));
 const DB2=db();
 S.applyMerge(DB2,{daily:[{id:'d1',farmId:'f2',dead:99,_ts:900},{id:'d2',farmId:'f1',dead:77,_ts:900}]},p2);
 rec('farm role: other farm row not applied',DB2.daily.find(x=>x.id==='d1').dead===3&&DB2.daily.find(x=>x.id==='d2').dead===77);

 /* التكامل: بعد خط الأساس، الدمج بيدفع الصفوف الأحدث بس */
 const m=mockDb(),s=S.create({db:m,auth:mockAuth({role:'super'})});
 await s.signIn({username:'admin'},'pw');
 cloudSeed(s,db());
 const before=await s.commit(db());
 rec('baseline: nothing pushed before the merge',before.noop===true&&m.calls.length===0);
 const DB3=db();S.applyMerge(DB3,file(),plan);
 const after=await s.commit(DB3);
 const keys=Object.keys((m.calls[0]||{}).obj||{});
 rec('after merge only the merged row is pushed',after.ok&&after.sent===1&&keys.length===1&&keys[0]==='daily/d1','keys='+keys.join(','));

 const pass=T.filter(t=>t.result==='PASS').length;
 const out={total:T.length,passed:pass,failed:T.length-pass,cases:T};
 console.log(JSON.stringify(out,null,1));
 require('fs').writeFileSync('test-merge-results.json',JSON.stringify(out,null,1));
 process.exit(pass===T.length?0:1);
})();
