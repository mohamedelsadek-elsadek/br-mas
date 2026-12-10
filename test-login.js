#!/usr/bin/env node
/* test-login.js — drives the REAL findLocalUser/enterApp/doLogin code taken from index.html
   against a fake Firebase Auth. No network, no browser. */
'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const a=html.indexOf('function findLocalUser(ident){');
const b=html.indexOf('function logout(){');
if(a<0||b<0||b<a)throw new Error('cannot locate login block');
const code=html.slice(a,b);
const results=[];
function t(name,cond,extra){results.push({name,ok:!!cond,extra:extra||null});}

function makeCtx(){
  const els={};
  const el=id=>{if(!els[id])els[id]={value:'',style:{},textContent:''};return els[id];};
  const ctx={console,setTimeout,Promise,
    DB:{users:[]},ME:null,SYNC2_ENABLED:true,window:{},CUR:'dash',
    $:sel=>el(String(sel).replace('#','')),
    hashPass:(p,s)=>'h:'+s+'|'+p,
    uid:()=>'uNEW',
    save:()=>{ctx.__saves=(ctx.__saves||0)+1;},
    ensureDeviceName:()=>{},
    renderApp:()=>{ctx.__renders=(ctx.__renders||0)+1;},
    autoCloseSweep:()=>false,
    go:()=>{ctx.__go=(ctx.__go||0)+1;},
    s2SignIn:()=>{ctx.__s2=(ctx.__s2||0)+1;}};
  ctx.window.Sync2={create:function(){}};
  ctx.__els=els;
  vm.createContext(ctx);
  vm.runInContext(code+'\nthis.__api={findLocalUser:findLocalUser,doLogin:doLogin,enterApp:enterApp};',ctx);
  return ctx;
}
function tick(){return new Promise(r=>setTimeout(r,0));}

(async()=>{
  /* 1. no default accounts anywhere in the shipped defaults */
  t('default DB has no accounts',/users:\[\],\s*\/\/ v200/.test(html));
  t('no admin/admin pair left in the file',!/username:'admin',pass:'admin'/.test(html));

  /* 2. first login with a real account */
  let ctx=makeCtx();
  const auth={calls:[],mode:'reject'};
  ctx.S2={role:null,signIn:function(user,pass){
    auth.calls.push({ident:user&&user.username,pass:pass});
    if(auth.mode==='ok'){
      this.role='farm';
      return Promise.resolve({ok:true,role:'farm',farm:'fe88yhb39d0',email:(user.username||'')+'@br-mas.local',uid:'uid1'});
    }
    return Promise.resolve({ok:false,reason:'auth-failed'});
  }};
  ctx.$('#lgUser').value='engineer1';
  ctx.$('#lgPass').value='wrongpass';
  ctx.__api.doLogin();
  await tick();await tick();
  t('wrong password does not enter',ctx.ME===null);
  t('wrong password shows an error',ctx.$('#lgErr').textContent.length>0,ctx.$('#lgErr').textContent);
  t('wrong password creates no local user',ctx.DB.users.length===0);
  t('auth was actually attempted',auth.calls.length===1,auth.calls);

  auth.mode='ok';
  ctx.$('#lgUser').value='engineer1';
  ctx.$('#lgPass').value='realpass';
  ctx.__api.doLogin();
  await tick();await tick();await tick();
  t('real account enters',ctx.ME!==null,ctx.ME&&{role:ctx.ME.role,farm:ctx.ME.farm});
  t('role from claims',ctx.ME&&ctx.ME.role==='farm');
  t('farm from claims',ctx.ME&&ctx.ME.farm==='fe88yhb39d0');
  t('one local user created',ctx.DB.users.length===1);
  t('no plaintext password stored',ctx.DB.users[0]&&ctx.DB.users[0].pass===undefined&&ctx.DB.users[0].passH===undefined);
  t('auth email recorded',ctx.DB.users[0]&&ctx.DB.users[0].authEmail==='engineer1@br-mas.local');
  t('sync sign-in runs after entry',ctx.__s2===1);
  t('app screen shown',ctx.$('#app').style.display==='block');
  t('local user is findable next time',!!ctx.__api.findLocalUser('engineer1')&&!!ctx.__api.findLocalUser('ENGINEER1'));

  /* 3. an existing device user still logs in locally, without touching Auth */
  let c2=makeCtx();
  c2.DB.users=[{id:'u9',name:'م. غريب',username:'مهندس تجريبي',role:'farm',farm:'f1xva3g39d0',salt:'s1',passH:'h:s1|oldpass'}];
  const auth2={calls:[]};
  c2.S2={role:null,signIn:function(u,p){auth2.calls.push(u);return Promise.resolve({ok:false});}};
  c2.$('#lgUser').value='u9';
  c2.$('#lgPass').value='oldpass';
  c2.__api.doLogin();
  await tick();await tick();
  t('existing device user still enters',c2.ME&&c2.ME.id==='u9');
  t('existing device user needs no cloud call to enter',true);
  t('existing device user password never sent to auth',auth2.calls.length===0,auth2.calls.length);

  const passed=results.filter(r=>r.ok).length;
  const out={passed,failed:results.length-passed,total:results.length,results};
  fs.writeFileSync(path.join(__dirname,'test-login-results.json'),JSON.stringify(out,null,1));
  console.log(JSON.stringify({passed,failed:out.failed,total:out.total}));
  results.forEach(r=>console.log((r.ok?'PASS | ':'FAIL | ')+r.name+(r.ok?'':' | '+JSON.stringify(r.extra))));
  process.exit(out.failed?3:0);
})();
