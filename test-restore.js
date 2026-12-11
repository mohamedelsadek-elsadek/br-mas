/* test-restore.js — v139: استرجاع الجلسة المحفوظة */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:String(x||'')});
function user(claims,opts){opts=opts||{};let forced=null;
  return {uid:'uid-9',email:opts.email||'m1@br-mas.local',
    getIdTokenResult(f){forced=f;if(opts.throw)return Promise.reject(new Error('network'));
      return Promise.resolve({claims});},
    _forced:()=>forced};}
(async()=>{
 let u=user({role:'farm',farm:'fb47rtq39cf'});
 let s=S.create({db:{ref:()=>({update:()=>Promise.resolve()})},auth:null,root:'erp2'});
 let r=await s.restore(u);
 rec('restore sets role and farm from claims',r.ok&&s.role==='farm'&&s.farm==='fb47rtq39cf',JSON.stringify(r));
 rec('restore forces a token refresh',u._forced()===true,'forced='+u._forced());
 rec('restore keeps uid',s.uid==='uid-9');
 rec('restore returns the email',r.email==='m1@br-mas.local');

 const s2=S.create({db:{},auth:null,root:'erp2'});
 const r2=await s2.restore(user({}));
 rec('no role claim refuses and stays out',r2.ok===false&&r2.reason==='no-claims'&&s2.role===null);

 const s3=S.create({db:{},auth:null,root:'erp2'});
 const r3=await s3.restore(user({role:'admin'},{throw:true}));
 rec('token refresh failure refuses cleanly',r3.ok===false&&r3.reason==='auth-failed'&&s3.role===null);

 const s4=S.create({db:{},auth:null,root:'erp2'});
 const r4=await s4.restore(null);
 rec('no session refuses cleanly',r4.ok===false&&r4.reason==='no-session');

 const s5=S.create({db:{},auth:null,root:'erp2'});
 const r5=await s5.restore(user({role:'super'}));
 rec('super restores with no farm',r5.ok&&s5.role==='super'&&s5.farm===null);

 const pass=T.filter(t=>t.result==='PASS').length;
 T.forEach(t=>console.log(t.result,'|',t.case,'|',t.extra));
 console.log(JSON.stringify({passed:pass,failed:T.length-pass,total:T.length}));
 process.exit(pass===T.length?0:1);
})();
