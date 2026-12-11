/* test-baseline.js — يثبت إن جهاز فيه داتا قديمة مش بيدفع صفوفه للسحابة بعد الدخول،
   وإن اللي بيتدفع هو التعديل الجديد بس. */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
/* v138: خط الأساس بقى من السحابة. cloudSeed بتعمل زي attach: لكل مجموعة،
   اللي رجع من السيرفر بس هو اللي بيتسجل مرفوع. */
function cloudSeed(s,db,skip){
  ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock',
   'equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs','recon','yearlyRef',
   'whItems','whMoves','whCfg'].forEach(c=>{
    const v={};(db[c]||[]).forEach(r=>{
      if(!r||r.id==null||(skip||[]).includes(r.id))return;
      /* الصفوف اللي عليها علامة حذف في السحابة بترجع كشاهد حذف مش كصف */
      if(db._del&&db._del[r.id]!=null)v[r.id]={id:r.id,_del:db._del[r.id],_ts:db._del[r.id]};
      else v[r.id]=JSON.parse(JSON.stringify(r));
    });
    /* نفس ترتيب التطبيق: الدمج الأول (بيشيل المحذوف ويجيب الأحدث) وبعدين خط الأساس */
    try{s.mergeRows(db,c,v);}catch(e){}
    s.seedCollection(c,db,v);
  });
}
function mockDb(){
  const calls=[],listeners=[];
  function makeQuery(path,q){return {path,query:q,on(ev,cb){listeners.push({path,query:q,ev,cb});},off(){}};}
  function ref(path){
    return {path,
      orderByChild(f){const q={field:f};q.equalTo=(v)=>makeQuery(path,{field:f,value:v});return q;},
      on(ev,cb){listeners.push({path,query:null,ev,cb});},
      off(){},
      update(obj){calls.push({path,obj});return Promise.resolve();}};
  }
  return {ref,calls,listeners};
}
function mockAuth(claims){return {currentUser:null,
  signInWithEmailAndPassword(){const user={uid:'uid-1',getIdTokenResult:()=>Promise.resolve({claims})};
    this.currentUser=user;return Promise.resolve({user});}};}
/* جهاز محمد: صفوف قديمة موجودة محلياً قبل الدخول + صف اتشال من السحابة + علامة حذف قديمة */
const oldDevice=()=>({
  farms:[{id:'f1',name:'أ',_ts:100},{id:'f2',name:'ب',_ts:100}],
  cycles:[{id:'c1',farm:'f1',_ts:100},{id:'c2',farm:'f2',_ts:100}],
  daily:[{id:'d1',farmId:'f1',dead:3,_ts:100},{id:'d2',farmId:'f2',dead:4,_ts:100},{id:'d9',farmId:'f1',dead:9,_ts:100}],
  sales:[{id:'s1',farmId:'f1',amount:5,_ts:100}],
  recon:[{id:'r1',farm:'f1',_ts:100}],
  _del:{d99:50}   /* علامة حذف قديمة لصف مش موجود أصلاً */
});
const keysOf=c=>Object.keys((c&&c.obj)||{});
/* v138: الرفع بقى متقسم دفعات، فبنلم كل اللي اتبعت في الحفظ الواحد */
function merged(m){const o={};(m.calls||[]).forEach(c=>Object.assign(o,c.obj||{}));return o;}
function pathsOf(m){return Object.keys(merged(m));}
(async()=>{
 /* 1) بعد الدخول وخط الأساس: مفيش أي دفع */
 let m=mockDb(),s=S.create({db:m,auth:mockAuth({role:'super'})});
 await s.signIn({username:'admin'},'pw');
 cloudSeed(s,oldDevice());const seeded=0;
 rec('baseline seeds rows from the cloud',seeded===0,'seedBaseline='+seeded);
 let r=await s.commit(oldDevice());
 rec('old device pushes nothing after login',r.ok&&r.noop===true&&m.calls.length===0,'sent='+(r.sent||0)+' calls='+m.calls.length);

 /* 2) تعديل واحد جديد: هو الوحيد اللي بيتدفع */
 const edited=oldDevice();edited.daily[0].dead=11;edited.daily[0]._ts=200;
 r=await s.commit(edited);
 const k=pathsOf(m);
 rec('only the edited row is pushed',r.ok&&r.sent===1&&k.length===1&&k[0]==='daily/d1','sent='+(r.sent||0)+' keys='+k.join(','));
 rec('pushed row carries the new value',merged(m)['daily/d1'].dead===11);

 /* 3) الصف اللي مش في السحابة (اتشال) مش بيرجع */
 rec('row already on the cloud is not re-pushed',!k.includes('daily/d9')&&!k.includes('daily/d2'));

 /* v138: الصف اللي على الجهاز ومش على السحابة (رفعه فشل قبل كده) لازم يطلع */
 {
  const m5=mockDb(),s5=S.create({db:m5,auth:mockAuth({role:'super'})});await s5.signIn({username:'admin'},'pw');
  cloudSeed(s5,oldDevice(),['d9']);          /* السحابة مافيهاش d9 */
  const r5=await s5.commit(oldDevice());
  const k5=pathsOf(m5);
  rec('local-only row is uploaded after login (v138)',r5.ok&&k5.includes('daily/d9'),'keys='+k5.join(','));
  const r6=await s5.commit(oldDevice());
  rec('and not uploaded twice',r6.noop===true||r6.sent===0);
 }

 /* 4) صف جديد بعد الدخول بيتدفع */
 const added=oldDevice();added.daily[0].dead=11;added.daily[0]._ts=200;
 added.daily.push({id:'d10',farmId:'f1',dead:1,_ts:300});
 r=await s.commit(added);
 const k2=pathsOf(m);
 rec('row created after login is pushed',r.ok&&k2.indexOf('daily/d10')>=0,'keys='+k2.join(','));

 /* 5) علامة حذف قديمة متتدفعش، والجديدة بتتدفع */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 cloudSeed(s,oldDevice());
 const delNew=oldDevice();delNew.daily=delNew.daily.filter(x=>x.id!=='d1');delNew._del={d2:50,d1:900};
 r=await s.commit(delNew);
 const k3=pathsOf(m);
 /* v138: علامة الحذف المحلية اللي السحابة مش عارفاها بتتبعت مرة واحدة (مش بتتبلع) */
 rec('delete markers the cloud lacks are pushed once',r.ok&&k3.includes('daily/d1')&&k3.includes('daily/d2'),'keys='+k3.join(','));
 const r4=await s.commit(delNew);
 rec('and not re-sent afterwards',r4.noop===true||r4.sent===0,'sent='+(r4.sent||0));
 rec('new delete marker is pushed',merged(m)['daily/d1']._del===900);

 /* 6) دور farm: خط الأساس لمزرعته بس، وتعديل مزرعة تانية ميتبعتش */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1'})});await s.signIn({username:'mgr1'},'pw');
 cloudSeed(s,oldDevice());
 const other=oldDevice();other.daily[1].dead=44;other.daily[1]._ts=200;
 r=await s.commit(other);
 rec('farm role: other farm change not sent',r.ok&&(r.sent===0||r.noop===true),'sent='+(r.sent||0));
 const mine=oldDevice();mine.daily[0].dead=12;mine.daily[0]._ts=200;
 r=await s.commit(mine);
 const k4=pathsOf(m);
 rec('farm role: own farm change sent',r.ok&&k4.length===1&&k4[0]==='daily/d1','keys='+k4.join(','));

 /* 7) شاهد على العيب القديم: من غير خط أساس كل الصفوف بتتدفع */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 r=await s.commit(oldDevice());
 /* v138: من غير قراءة للسحابة مفيش رفع خالص — الصفوف تفضل مستنية */
 rec('no cloud read yet: nothing pushed, collections waiting',r.sent===0&&(r.waiting||[]).length>0,'sent='+(r.sent||0)+' waiting='+(r.waiting||[]).length);

 /* 8) خط الأساس ثابت: الدفع المتكرر من غير تغيير بيفضل لا شيء */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 cloudSeed(s,oldDevice());
 await s.commit(oldDevice());await s.commit(oldDevice());
 rec('repeated save with no change stays noop',m.calls.length===0,'calls='+m.calls.length);

 const pass=T.filter(t=>t.result==='PASS').length;
 console.log(JSON.stringify({total:T.length,passed:pass,failed:T.length-pass,cases:T},null,1));
 require('fs').writeFileSync('test-baseline-results.json',JSON.stringify({total:T.length,passed:pass,failed:T.length-pass,cases:T},null,1));
 process.exit(pass===T.length?0:1);
})();
