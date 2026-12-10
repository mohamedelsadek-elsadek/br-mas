/* test-login-roster.js — قايمة حسابات شاشة الدخول:
   الملف بيتقرأ صح، الأسماء العربية بتفضل للعرض، وكل اسم بيروح Firebase. */
const S=require('./sync2.js');const fs=require('fs');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});

const roster=JSON.parse(fs.readFileSync('login-users.json','utf8'));
const list=S.parseRoster(roster);
rec('roster parses all twelve accounts',list.length===12,'n='+list.length);
rec('admin is first',list[0].username==='admin'&&list[0].name==='المدير العام');
const byUser={};list.forEach(u=>byUser[u.username]=u.name);
rec('farm accounts present',['farm1','farm2','farm3','farm4','farm5','farm6'].every(u=>byUser[u]));
rec('engineer accounts present',['mostafa','elbehrawy','reda','sabry','gharib'].every(u=>byUser[u]));
rec('arabic display names kept',byUser.farm2==='مزرعة 5&6'&&byUser.farm4==='الحاج عبد الباسط');

/* كل اسم في القايمة بيطلع بريد صالح على br-mas.local */
const bad=list.filter(u=>S.resolveEmail({username:u.username})!==u.username+'@br-mas.local');
rec('every roster name resolves to its own email',bad.length===0,bad.map(u=>u.username).join(','));
rec('admin resolves to admin@br-mas.local',S.resolveEmail({username:'admin'})==='admin@br-mas.local');

/* ملف ناقص أو بايظ ميكسرش حاجة */
rec('missing file yields empty roster',S.parseRoster(null).length===0&&S.parseRoster({}).length===0);
rec('broken json object yields empty roster',S.parseRoster({users:'nope'}).length===0);
rec('invalid usernames are dropped',S.parseRoster({users:[{username:'مهندس غريب',name:'x'},{username:'a@b',name:'y'},{username:'farm1',name:'z'}]}).length===1);
rec('duplicates collapse',S.parseRoster({users:[{username:'farm1',name:'أ'},{username:'FARM1',name:'ب'}]}).length===1);
rec('empty name falls back to username',S.parseRoster({users:[{username:'farm1'}]})[0].name==='farm1');

/* نفس الدالة متاحة على الـnamespace وعلى الinstance */
const inst=S.create({db:{ref:()=>({on(){},off(){},update(){return Promise.resolve();}})},auth:{}});
rec('parseRoster on namespace',typeof S.parseRoster==='function');
rec('parseRoster on instance',typeof inst.parseRoster==='function');

const pass=T.filter(t=>t.result==='PASS').length;
const out={total:T.length,passed:pass,failed:T.length-pass,cases:T};
console.log(JSON.stringify(out,null,1));
fs.writeFileSync('test-login-roster-results.json',JSON.stringify(out,null,1));
process.exit(pass===T.length?0:1);
