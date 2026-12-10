#!/usr/bin/env node
/* compare-roots.js — compare the legacy `erp` blob against the per-row `erp2` root.
   Read-only over two JSON files. Lists missing/extra/changed rows per collection. Never merges. */
'use strict';
const fs=require('fs');
const COLL=['farms','cycles','daily','feedMoves','medMoves','birdMoves','recon','sales','yearlyRef','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs','whItems','whMoves','whCfg','auditLog'];
function rowsOf(node){
  const out={};
  COLL.forEach(c=>{
    const v=node&&node[c];
    const m={};
    if(Array.isArray(v))v.forEach(r=>{if(r&&r.id!=null)m[String(r.id)]=r;});
    else if(v&&typeof v==='object')Object.keys(v).forEach(k=>{const r=v[k];if(r&&typeof r==='object')m[String(r.id!=null?r.id:k)]=r;});
    out[c]=m;
  });
  return out;
}
function compare(oldDb,newDb){
  const a=rowsOf(oldDb),b=rowsOf(newDb);
  const report={collections:{},missing:[],extra:[],changed:[],counts:{}};
  COLL.forEach(c=>{
    const ka=Object.keys(a[c]),kb=Object.keys(b[c]);
    report.counts[c]={old:ka.length,new:kb.length};
    ka.forEach(id=>{if(!(id in b[c]))report.missing.push(c+'/'+id);});
    kb.forEach(id=>{if(!(id in a[c]))report.extra.push(c+'/'+id);});
    ka.forEach(id=>{
      if(!(id in b[c]))return;
      const x=a[c][id],y=b[c][id];
      const sameTs=(x._ts||0)===(y._ts||0);
      const sameBody=JSON.stringify(x)===JSON.stringify(y);
      const farmMismatch=('farmId' in y)&&('farmId' in x)&&String(x.farmId)!==String(y.farmId);
      if(!sameBody||farmMismatch)report.changed.push({row:c+'/'+id,sameTs,farmMismatch});
    });
  });
  report.oldTotal=COLL.reduce((s,c)=>s+report.counts[c].old,0);
  report.newTotal=COLL.reduce((s,c)=>s+report.counts[c].new,0);
  report.ok=report.missing.length===0&&report.newTotal===report.oldTotal;
  return report;
}
if(require.main===module){
  const [a,b]=process.argv.slice(2);
  if(!a||!b){console.error('usage: node compare-roots.js <erp.json> <erp2.json>');process.exit(64);}
  const r=compare(JSON.parse(fs.readFileSync(a,'utf8')),JSON.parse(fs.readFileSync(b,'utf8')));
  console.log(JSON.stringify({ok:r.ok,oldTotal:r.oldTotal,newTotal:r.newTotal,missing:r.missing.length,extra:r.extra.length,changed:r.changed.length,counts:r.counts},null,1));
  if(r.missing.length)console.log('MISSING:\n'+r.missing.slice(0,50).join('\n'));
  process.exit(r.ok?0:3);
}
module.exports={compare,rowsOf};
