const S=require('./sync2.js');const fs=require('fs');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});

/* v138: الرفع مابيبدأش قبل أول قراءة للمجموعة. في الاختبار مفيش attach،
   فبنعلّم كل المجموعات «متزامنة» بخط أساس فاضي = كل الصفوف المحلية مستنية رفع. */
function allSynced(s){
  ['farms','cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock',
   'equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs','recon','yearlyRef',
   'whItems','whMoves','whCfg'].forEach(c=>{try{s.markSynced(c);}catch(e){}});
}
function merged(m){const o={};(m.calls||[]).forEach(c=>Object.assign(o,c.obj||{}));return o;}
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
function mockAuth(claims,opts){opts=opts||{};return {currentUser:null,
  signInWithEmailAndPassword(email,pass){
    if(opts.fail)return Promise.reject(new Error('auth/wrong-password'));
    const user={uid:'uid-1',getIdTokenResult:()=>Promise.resolve({claims})};
    this.currentUser=user;return Promise.resolve({user});
  }};}
const db0=()=>({farms:[{id:'f1',name:'أ'},{id:'f2',name:'ب'}],
  cycles:[{id:'c1',farm:'f1'},{id:'c2',farm:'f2'}],
  daily:[{id:'d1',farmId:'f1',dead:3},{id:'d2',farmId:'f2',dead:4}],
  birdMoves:[{id:'bm1',cycleId:'c1'}],
  equipment:[{id:'e1',farm:'f1'}],
  faults:[{id:'ft1',equipId:'e1'}],
  sales:[{id:'s1',farmId:'f1'}],
  recon:[{id:'r1',farm:'f1'}],
  workers:[{id:'w1',farm:'f1'}],
  users:[{id:'u1',username:'admin',role:'super',passH:'SYN',salt:'SYN'}],
  _meta:{rev:9,at:1,by:'x'}});
(async()=>{
 /* email + sign-in */
 rec('email derived from username',S.resolveEmail({username:'Admin'})==='admin@br-mas.local');
 rec('explicit authEmail wins',S.resolveEmail({username:'x',authEmail:'Real@Br.com'})==='real@br.com');
 let m=mockDb(),s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1'})});
 let r=await s.signIn({username:'mgr1'},'pw');
 rec('sign-in with claims',r.ok&&s.role==='farm'&&s.farm==='f1','reason='+(r.reason||''));
 m=mockDb();s=S.create({db:m,auth:mockAuth({})});
 r=await s.signIn({username:'x'},'pw');
 rec('missing role claim refuses cloud',!r.ok&&r.reason==='no-claims');
 m=mockDb();s=S.create({db:m,auth:mockAuth({},{fail:true})});
 r=await s.signIn({username:'x'},'pw');
 rec('bad password refuses cloud',!r.ok&&r.reason==='auth-failed');

 /* read plans */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1'})});await s.signIn({username:'m1'},'pw');
 const n=s.attach({});
 const farmQ=m.listeners.filter(l=>l.query&&l.query.value==='f1').map(l=>l.path.split('/').pop());
 rec('farm user: query listeners created',n>0&&farmQ.includes('daily')&&farmQ.includes('faults'),'n='+n);
 rec('farm user: own farm node listener',m.listeners.some(l=>l.path==='erp2/farms/f1'));
 rec('farm user: no recon listener',!m.listeners.some(l=>l.path==='erp2/recon'));
 rec('farm user: no users listener',!m.listeners.some(l=>l.path==='erp2/users'));
 rec('farm user: query field is farmId',m.listeners.filter(l=>l.query).every(l=>l.query.field==='farmId'));
 s.detach();
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 s.attach({});
 rec('super: plain listeners incl. recon',m.listeners.some(l=>l.path==='erp2/recon'&&!l.query));
 rec('super: no users listener in sync2',!m.listeners.some(l=>l.path==='erp2/users'));

 /* write plans */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1'})});await s.signIn({username:'m1'},'pw');
 const dbA=db0();
 allSynced(s);
 const plan=s.buildUpdate(dbA);
 rec('farm build: own rows only',plan.ok&&Object.keys(plan.paths).every(k=>/^daily\/d1$|^farms\/f1$|^cycles\/c1$|^sales\/s1$|^workers\/w1$|^equipment\/e1$|^faults\/ft1$|^birdMoves\/bm1$/.test(k)),Object.keys(plan.paths).join(','));
 rec('farm build: foreign rows skipped',plan.skipped.some(x=>x.id==='d2')&&!plan.paths['daily/d2']);
 rec('farm build: birdMove gets farmId backfilled',plan.paths['birdMoves/bm1']&&plan.paths['birdMoves/bm1'].farmId==='f1');
 rec('farm build: fault gets farmId via equipment',plan.paths['faults/ft1']&&plan.paths['faults/ft1'].farmId==='f1');
 rec('farm build: no credentials in any row',Object.keys(plan.paths).every(k=>!('passH' in plan.paths[k])&&!('pass' in plan.paths[k])));
 rec('farm build: no _meta sent',Object.keys(plan.paths).every(k=>k!=='_meta'));
 rec('farm build: never writes legacy root',Object.keys(plan.paths).every(k=>!k.startsWith('erp/')));
 const bad=db0();bad.daily.push({id:'d9',dead:1});
 allSynced(s);
 const pb=s.buildUpdate(bad);
 /* الصف المش منسوب بيتخطّى وبيتبلّغ عنه، والدفعة بتكمل (زمان كان بيلغي الرفع كله) */
 rec('farm build: unattributable row skipped and reported',pb.ok===true&&pb.unattributable.length===1&&!pb.paths['daily/d9'],JSON.stringify(pb.unattributable));
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'acct'})});await s.signIn({username:'acc'},'pw');
 allSynced(s);
 const pa=s.buildUpdate(db0());
 rec('acct: read-only refuses push',!pa.ok&&pa.reason==='read-only-role');
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});await s.signIn({username:'admin'},'pw');
 allSynced(s);
 const ps=s.buildUpdate(db0());
 rec('super build: includes recon and other farms',!!ps.paths['recon/r1']&&!!ps.paths['daily/d2']);
 rec('super build: strips credentials from user rows',!('passH' in (ps.paths['users/u1']||{})));

 /* commit */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1'})});await s.signIn({username:'m1'},'pw');
 allSynced(s);
 let c=await s.commit(db0());
 rec('commit writes under erp2',c.ok&&m.calls.length>=1&&m.calls.every(x=>x.path==='erp2')&&Object.keys(merged(m)).length>=1,'calls='+m.calls.length+' paths='+Object.keys(merged(m)).length);
 allSynced(s);
 const _n1=m.calls.length;let c2=await s.commit(db0());
 rec('second commit is a no-op',c2.ok&&c2.noop===true&&m.calls.length===_n1);
 const withDel=db0();withDel._del={d1:Date.now()};
 allSynced(s);
 const _n2=m.calls.length;let c3=await s.commit(withDel);
 rec('tombstone written as a row',c3.ok&&m.calls.length>_n2&&merged(m)['daily/d1']&&merged(m)['daily/d1']._del!=null);
 allSynced(s);
 const p2=s.buildUpdate(withDel);
 rec('tombstone not re-sent twice',!p2.paths['daily/d1']);
 const passed=T.filter(t=>t.result==='PASS').length;
 console.log(JSON.stringify({passed,failed:T.length-passed,total:T.length}));
 T.forEach(t=>console.log([t.result,t.case,t.extra].join(' | ')));
 fs.writeFileSync('/downloads/work/brmas/test-sync2-results.json',JSON.stringify(T,null,1));
 process.exit(T.some(t=>t.result==='FAIL')?1:0);
})().catch(e=>{console.error('ERR',e);process.exit(2)});
