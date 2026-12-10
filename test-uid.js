#!/usr/bin/env node
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const a=html.indexOf('function findLocalUser(ident){');
const b=html.indexOf('function logout(){');
const code=html.slice(a,b);
const Sync2=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x===undefined?'':String(x)});
function tick(){return new Promise(r=>setTimeout(r,0));}
function ctxFor(uidFor){
  const els={};
  const el=id=>{if(!els[id])els[id]={value:'',style:{},textContent:''};return els[id];};
  const ctx={console,setTimeout,Promise,DB:{users:[]},ME:null,SYNC2_ENABLED:true,window:{},CUR:'dash',
    $:sel=>el(String(sel).replace('#','')),
    hashPass:(p,s)=>'h:'+s+'|'+p,uid:()=>'uNEW',
    save:()=>{},ensureDeviceName:()=>{},renderApp:()=>{},autoCloseSweep:()=>false,go:()=>{},s2SignIn:()=>{}};
  ctx.window.Sync2=Sync2;
  const auth={signInWithEmailAndPassword:function(email,pass){
    if(pass!=='pw')return Promise.reject(new Error('auth/wrong-password'));
    const uid=uidFor(email);
    const user={email:email,getIdTokenResult:function(){return Promise.resolve({claims:{role:'farm',farm:'f1'}});}};
    if(uid!==null)user.uid=uid;
    return Promise.resolve({user});
  }};
  const db={ref:function(){return {on:function(){},off:function(){},update:function(){return Promise.resolve();}};}};
  ctx.S2=Sync2.create({db,auth,root:'erp2'});
  vm.createContext(ctx);
  vm.runInContext(code+'\nthis.__api={findLocalUser:findLocalUser,doLogin:doLogin};',ctx);
  return ctx;
}
function doLogout(ctx){ctx.ME=null;ctx.$('#lgPass').value='';}
async function login(ctx,ident){
  ctx.$('#lgUser').value=ident;ctx.$('#lgPass').value='pw';
  ctx.__api.doLogin();
  for(let i=0;i<6;i++)await tick();
}
(async()=>{
  const uids={'a@br-mas.local':'uidAAA','b@br-mas.local':'uidBBB'};
  const c=ctxFor(email=>uids[email]||null);
  await login(c,'a');
  const first=c.DB.users[0]&&c.DB.users[0].id;
  rec('first account gets an id from the real uid',first==='u_uidAAA',first);
  rec('first id is not built from undefined',!/undefined/.test(String(first)),first);
  doLogout(c);
  await login(c,'b');
  const ids=c.DB.users.map(u=>u.id);
  rec('second account creates a second local user',c.DB.users.length===2,c.DB.users.length);
  rec('the two accounts have different ids',ids[0]!==ids[1],ids.join(' | '));
  rec('second id is the second real uid',ids[1]==='u_uidBBB',ids[1]);
  rec('no id contains undefined',!ids.some(i=>/undefined/.test(i)),ids.join(' | '));
  rec('both accounts stay separate users',c.DB.users[0].username==='a'&&c.DB.users[1].username==='b',c.DB.users.map(u=>u.username).join(','));
  doLogout(c);
  await login(c,'a');
  rec('logging in again does not duplicate the account',c.DB.users.length===2,c.DB.users.length);
  rec('logging in again reuses the same id',c.DB.users[0].id==='u_uidAAA',c.DB.users[0].id);
  const c2=ctxFor(()=>null);
  await login(c2,'c');
  const id2=c2.DB.users[0]&&c2.DB.users[0].id;
  rec('missing uid falls back to the account email',id2==='u_c@br-mas.local',id2);
  rec('fallback id has no undefined',!/undefined/.test(String(id2)),id2);
  doLogout(c2);
  await login(c2,'c');
  rec('fallback id is stable across logins',c2.DB.users[0].id===id2,c2.DB.users[0].id);
  const passed=T.filter(x=>x.result==='PASS').length;
  fs.writeFileSync(path.join(__dirname,'test-uid-results.json'),JSON.stringify({passed,failed:T.length-passed,total:T.length,results:T},null,1));
  console.log(JSON.stringify({passed,failed:T.length-passed,total:T.length}));
  T.forEach(x=>console.log((x.result==='PASS'?'PASS | ':'FAIL | ')+x.case+(x.result==='PASS'?'':' | '+x.extra)));
  process.exit(passed===T.length?0:3);
})();
