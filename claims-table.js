#!/usr/bin/env node
/* claims-table.js — build a review-only claims table from a br-mas backup.
   Outputs username -> auth email, role claim, farm claim, plus every validation failure.
   Creates nothing and contacts no service. */
'use strict';
const fs=require('fs');
const ROLES=['super','owner','admin','acct','farm','attend'];
function parseBackup(text){
  let doc;try{doc=JSON.parse(text);}catch(e){throw new Error('not JSON');}
  if(doc&&doc.format==='brmas-backup-v1'&&typeof doc.raw==='string')return JSON.parse(doc.raw);
  return doc;
}
function build(db,opts){
  opts=opts||{};
  const suffix=opts.suffix||'@br-mas.local';
  const farmIds=new Set((db.farms||[]).map(f=>String(f.id)));
  const rows=[],errors=[],seen=new Set(),emails=new Set();
  (db.users||[]).forEach(u=>{
    const id=u&&u.id!=null?String(u.id):null;
    const username=String((u&&u.username)||'').trim().toLowerCase();
    const role=String((u&&u.role)||'').trim();
    const farm=u&&u.farm!=null&&u.farm!==''?String(u.farm):null;
    const email=(u&&u.authEmail?String(u.authEmail):(username?username+suffix:'')).toLowerCase();
    if(!id)errors.push({user:username||'(no username)',code:'NO_ID'});
    if(!username)errors.push({user:id||'?',code:'NO_USERNAME'});
    if(seen.has(username))errors.push({user:username,code:'DUPLICATE_USERNAME'});
    seen.add(username);
    if(email&&emails.has(email))errors.push({user:username,code:'DUPLICATE_EMAIL',email});
    emails.add(email);
    if(ROLES.indexOf(role)<0)errors.push({user:username,code:'ROLE_NOT_IN_ALLOWLIST',role});
    if((role==='farm'||role==='attend')&&!farm)errors.push({user:username,code:'FARM_ROLE_WITHOUT_FARM'});
    if(farm&&!farmIds.has(farm))errors.push({user:username,code:'FARM_NOT_FOUND',farm});
    if(role!=='farm'&&role!=='attend'&&farm)errors.push({user:username,code:'GLOBAL_ROLE_WITH_FARM',farm,warn:true});
    if(/@/.test(username))errors.push({user:username,code:'USERNAME_LOOKS_LIKE_EMAIL',warn:true});
    if(email&&!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))errors.push({user:username,code:'INVALID_EMAIL',email});
    rows.push({id,username,email,role,farm,displayName:(u&&u.name)||''});
  });
  const blocking=errors.filter(e=>!e.warn);
  return {rows,errors,blocking:blocking.length,ok:blocking.length===0};
}
if(require.main===module){
  const [file,out]=process.argv.slice(2);
  if(!file){console.error('usage: node claims-table.js <backup.json> [out.json]');process.exit(64);}
  const res=build(parseBackup(fs.readFileSync(file,'utf8')));
  if(out)fs.writeFileSync(out,JSON.stringify(res,null,1));
  console.log(JSON.stringify({users:res.rows.length,blocking:res.blocking,ok:res.ok,errors:res.errors.slice(0,20)},null,1));
  process.exit(res.ok?0:3);
}
module.exports={build,parseBackup,ROLES};
