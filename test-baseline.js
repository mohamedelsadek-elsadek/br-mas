/* test-baseline.js — يثبت إن جهاز فيه داتا قديمة مش بيدفع صفوفه للسحابة بعد الدخول،
   وإن اللي بيتدفع هو التعديل الجديد بس. */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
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
  _del:{d2:50}
});
const keysOf=c=>Object.keys((c&&c.obj)||{});
(async()=>{
 /* 1) بعد الدخول وخط الأساس: مفيش أي دفع */
 let m=mockDb(),s=S.create({db:m,auth:mockAuth({role:'super'})});
 await s.signIn({username:'admin'},'pw');
 const seeded=s.seedBaseline(oldDevice());
 rec('baseline seeds rows',seeded>=7,'seeded='+seeded);
 let r=await s.commit(oldDevice());
 rec('old device pushes nothing after login',r.ok&&r.noop===true&&m.calls.length===0,'sent='+(r.sent||0)+' calls='+m.calls.length);

 /* 2) تعديل واحد جديد: هو الوحيد اللي بيتدفع */
 const edited=oldDevice();edited.daily[0].dead=11;edited.daily[0]._ts=200;
 r=await s.commit(edited);
 const k=keysOf(m.calls[0]);
 rec('only the edited row is pushed',r.ok&&r.sent===1&&k.length===1&&k[0]==='daily/d1','sent='+(r.sent||0)+' keys='+k.join(','));
 rec('pushed row carries the new value',m.calls[0].obj['daily/d1'].dead===11);

 /* 3) الصف اللي مش في السحابة (اتشال) مش بيرجع */
 rec('local-only row never re-pushed',!k.includes('daily/d9')&&!k.includes('daily/d2'));

 /* 4) صف جديد بعد الدخول بيتدفع */
 const added=oldDevice();added.daily[0].dead=11;added.daily[0]._ts=200;
 added.daily.push({id:'d10',farmId:'f1',dead:1,_ts:300});
 r=await s.commit(added);
 const k2=keysOf(m.calls[1]);
 rec('row created after login is pushed',r.ok&&k2.indexOf('daily/d10')>=0,'keys='+k2.join(','));

 /* 5) علامة حذف قديمة متتدفعش، والجديدة بتتدفع */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 s.seedBaseline(oldDevice());
 const delNew=oldDevice();delNew.daily=delNew.daily.filter(x=>x.id!=='d1');delNew._del={d2:50,d1:900};
 r=await s.commit(delNew);
 const k3=keysOf(m.calls[0]||{});
 rec('stale delete marker not pushed',r.ok&&k3.length===1&&k3[0]==='daily/d1','keys='+k3.join(','));
 rec('new delete marker is pushed',m.calls[0].obj['daily/d1']._del===900);

 /* 6) دور farm: خط الأساس لمزرعته بس، وتعديل مزرعة تانية ميتبعتش */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1'})});await s.signIn({username:'mgr1'},'pw');
 s.seedBaseline(oldDevice());
 const other=oldDevice();other.daily[1].dead=44;other.daily[1]._ts=200;
 r=await s.commit(other);
 rec('farm role: other farm change not sent',r.ok&&(r.sent===0||r.noop===true),'sent='+(r.sent||0));
 const mine=oldDevice();mine.daily[0].dead=12;mine.daily[0]._ts=200;
 r=await s.commit(mine);
 const k4=keysOf(m.calls[0]||{});
 rec('farm role: own farm change sent',r.ok&&k4.length===1&&k4[0]==='daily/d1','keys='+k4.join(','));

 /* 7) شاهد على العيب القديم: من غير خط أساس كل الصفوف بتتدفع */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 r=await s.commit(oldDevice());
 rec('without baseline the old behaviour pushed everything',r.ok&&r.sent>=6,'sent='+(r.sent||0));

 /* 8) خط الأساس ثابت: الدفع المتكرر من غير تغيير بيفضل لا شيء */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 s.seedBaseline(oldDevice());
 await s.commit(oldDevice());await s.commit(oldDevice());
 rec('repeated save with no change stays noop',m.calls.length===0,'calls='+m.calls.length);

 const pass=T.filter(t=>t.result==='PASS').length;
 console.log(JSON.stringify({total:T.length,passed:pass,failed:T.length-pass,cases:T},null,1));
 require('fs').writeFileSync('test-baseline-results.json',JSON.stringify({total:T.length,passed:pass,failed:T.length-pass,cases:T},null,1));
 process.exit(pass===T.length?0:1);
})();
