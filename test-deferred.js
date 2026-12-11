/* test-deferred.js — v140: المجموعة اللي قراءتها اتأخرت بتتأجل بدل ما الشارة تعلّق */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:String(x||'')});
const now=Date.now();
const db={farms:[{id:'f1',_ts:now}],cycles:[],daily:[{id:'d1',farmId:'f1',dead:1,_ts:now}],
 whItems:[],whMoves:[],whCfg:[],workers:[],wAbsence:[],medStock:[],equipment:[],faults:[],cleaning:[],
 issues:[],symptomLogs:[],attendanceLogs:[],cleaningJobs:[],feedMoves:[],medMoves:[],birdMoves:[],sales:[],recon:[],yearlyRef:[],_del:{}};
const S2=S.create({db:{ref:()=>({update:()=>Promise.resolve()})},auth:null,root:'erp2'});
S2.role='farm';S2.farm='f1';
// كل المجموعات متزامنة ما عدا daily
['farms','cycles','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock','equipment',
 'faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs'].forEach(c=>S2.markSynced(c));
let p=S2.buildUpdate(db);
rec('قبل المهلة: daily في المستنية ومش في الدفعة',p.waiting.indexOf('daily')>=0&&!p.paths['daily/d1'],JSON.stringify(p.waiting));
S2.blocked['daily']=now;   // اللي الـwatchdog بيعمله بعد 45 ثانية
p=S2.buildUpdate(db);
rec('بعد التأجيل: مش في المستنية',p.waiting.indexOf('daily')<0);
rec('بعد التأجيل: مفيش رفع أعمى لصفوفها',!p.paths['daily/d1']);
rec('مفيش مستني خلاص',p.waiting.length===0&&p.waitingRows===0);
S2.seedCollection('daily',db,{});
rec('لما القراءة توصل بتتفك',S2.synced['daily']===true&&!S2.blocked['daily']);
p=S2.buildUpdate(db);
rec('وبعدها الصف اللي مش على السحابة بيترفع',!!p.paths['daily/d1']);
const pass=T.filter(t=>t.result==='PASS').length;
T.forEach(t=>console.log(t.result,'|',t.case,'|',t.extra));
console.log(JSON.stringify({passed:pass,failed:T.length-pass,total:T.length}));
process.exit(pass===T.length?0:1);
