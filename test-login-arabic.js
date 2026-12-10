#!/usr/bin/env node
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const a=html.indexOf('function findLocalUser(ident){');
const b=html.indexOf('function logout(){');
const code=html.slice(a,b);
const Sync2=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x===undefined?'':String(x)});
const NAME_A='مهندس تجريبي', NAME_B='مهندس اختبار';
const EMAIL_A=Sync2.resolveEmail({username:NAME_A}), EMAIL_B=Sync2.resolveEmail({username:NAME_B});
function tick(){return new Promise(r=>setTimeout(r,0));}
function ctxFor(){
  const els={};
  const el=id=>{if(!els[id])els[id]={value:'',style:{},textContent:''};return els[id];};
  const ctx={console,setTimeout,Promise,DB:{users:[]},ME:null,SYNC2_ENABLED:true,window:{},CUR:'dash',
    $:sel=>el(String(sel).replace('#','')),
    hashPass:(p,s)=>'h:'+s+'|'+p,uid:()=>'uNEW',
    save:()=>{},ensureDeviceName:()=>{},renderApp:()=>{},autoCloseSweep:()=>false,go:()=>{},s2SignIn:()=>{}};
  ctx.window.Sync2=Sync2;
  const seen=[];
  const auth={signInWithEmailAndPassword:function(email,pass){
    seen.push({email,pass});
    const known=[EMAIL_A,EMAIL_B,'engineer1@br-mas.local'];
    if(pass!=='rightpass'||known.indexOf(email)<0)return Promise.reject(new Error('auth/user-not-found'));
    return Promise.resolve({user:{uid:'uidX',getIdTokenResult:function(){return Promise.resolve({claims:{role:'farm',farm:'fe88yhb39d0'}});}}});
  }};
  const db={ref:function(){return {on:function(){},off:function(){},update:function(){return Promise.resolve();}};}};
  ctx.S2=Sync2.create({db,auth,root:'erp2'});
  vm.createContext(ctx);
  vm.runInContext(code+'\nthis.__api={findLocalUser:findLocalUser,doLogin:doLogin};',ctx);
  ctx.__seen=seen;
  return ctx;
}
async function login(name,pass){
  const c=ctxFor();
  c.$('#lgUser').value=name;
  c.$('#lgPass').value=pass;
  c.__api.doLogin();
  for(let i=0;i<6;i++)await tick();
  return {c,email:(c.__seen[0]||{}).email||null};
}
(async()=>{
  let r=await login(NAME_A,'rightpass');
  rec('arabic name: auth receives the derived ascii email',r.email===EMAIL_A,r.email);
  rec('arabic name: engineer enters',!!r.c.ME);
  rec('arabic name: role and farm from claims',r.c.ME&&r.c.ME.role==='farm'&&r.c.ME.farm==='fe88yhb39d0',r.c.ME&&[r.c.ME.role,r.c.ME.farm]);
  rec('arabic name: stored username is what he typed',r.c.DB.users[0]&&r.c.DB.users[0].username===NAME_A,r.c.DB.users[0]&&r.c.DB.users[0].username);

  r=await login('  '+NAME_A.slice(0,5)+'   '+NAME_A.slice(6)+'  ','rightpass');
  rec('extra spaces still reach the same account',r.email===EMAIL_A,r.email);
  rec('extra spaces still enter',!!r.c.ME);

  r=await login(NAME_B,'rightpass');
  rec('second arabic account maps to its own email',r.email===EMAIL_B,r.email);
  rec('two arabic accounts never share an email',r.email!==EMAIL_A);

  r=await login('engineer1','rightpass');
  rec('english name keeps the plain email',r.email==='engineer1@br-mas.local',r.email);

  r=await login(NAME_A,'wrongpass');
  rec('wrong password: no entry',r.c.ME===null);
  rec('wrong password: clear message',/غير صحيحة/.test(r.c.$('#lgErr').textContent),r.c.$('#lgErr').textContent);

  r=await login('م. تجريبي','rightpass');
  rec('a different spelling maps to a different email (documented limit)',r.email!==EMAIL_A,r.email);
  rec('a different spelling does not enter',r.c.ME===null);

  const passed=T.filter(x=>x.result==='PASS').length;
  fs.writeFileSync(path.join(__dirname,'test-login-arabic-results.json'),JSON.stringify({passed,failed:T.length-passed,total:T.length,results:T},null,1));
  console.log(JSON.stringify({passed,failed:T.length-passed,total:T.length}));
  T.forEach(x=>console.log((x.result==='PASS'?'PASS | ':'FAIL | ')+x.case+(x.result==='PASS'?'':' | '+x.extra)));
  process.exit(passed===T.length?0:3);
})();
