/* إثبات كامل: نفس الدفعة اللي الكود المعدّل بيبنيها فعلاً بتتقبل من القواعد
   بدور farm (farm=fb47rtq39cf) وبدور super. */
const fs=require('fs');
const S=require('./sync2.js');
const {initializeTestEnvironment}=require('/downloads/feedguard/emu/node_modules/@firebase/rules-unit-testing');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:String(x||'').slice(0,180)});
const MYFARM='fb47rtq39cf', OTHER='f1iu3i139cf';
const CYC='clgweym39cf';
function smallDB(){
  return {
    farms:[{id:MYFARM,name:'المزرعة الجديدة',houses:2,_ts:1}],
    cycles:[{id:CYC,farm:MYFARM,code:'المزرعة الجديدة - الأولى',_ts:1}],
    /* صف تقرير يومي جديد بالحرف زي saveShiftAll: من غير _ts */
    daily:[{id:'dNEW',cycleId:CYC,farmId:MYFARM,houseId:'h1',date:'2026-12-11',shift:'صباحي',closed:false,dead:2,feed:30,weight:'',water:0}],
    /* حركة دواء: cycleId بس من غير farmId */
    medMoves:[{id:'mdNEW',cycleId:CYC,item:'كالسيفورت',qty:4,_ts:Date.now()}],
    medStock:[{id:'skNEW',cycleId:CYC,kind:'drug',item:'كالسيفورت',_ts:Date.now()}],
    feedMoves:[{id:'fmNEW',cycleId:CYC,farmId:MYFARM,feedId:'x',qty:100,_ts:Date.now()}],
    whItems:[{id:'wi1',name:'علف',g:'add',unit:'كجم',_ts:1}],
    whMoves:[{id:'wm1',item:'wi1',date:'2026-12-11',type:'in',qty:5,_ts:1}],
    _del:{}
  };
}
function fakeDb(){return {ref:function(){return {update:function(){return Promise.resolve();}};}};}
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-brmas',database:{rules:fs.readFileSync('/downloads/brmas-rules/rules-erp2.json','utf8'),host:'127.0.0.1',port:9000}});
 await env.withSecurityRulesDisabled(async c=>{
   const d=c.database();
   await d.ref('erp2/farms/'+MYFARM).set({id:MYFARM,farmId:MYFARM,name:'المزرعة الجديدة',_ts:1});
   await d.ref('erp2/farms/'+OTHER).set({id:OTHER,farmId:OTHER,name:'مزرعة 5&6',_ts:1});
   await d.ref('erp2/cycles/'+CYC).set({id:CYC,farm:MYFARM,farmId:MYFARM,code:'المزرعة الجديدة - الأولى',_ts:1});
 });
 const farm=env.authenticatedContext('uid-farm',{role:'farm',farm:MYFARM}).database();
 const sup=env.authenticatedContext('uid-sup',{role:'super'}).database();

 /* ===== دور farm: نفس الدفعة اللي الكود بيبنيها ===== */
 const f2=S.create({db:fakeDb(),root:'erp2'}); f2.role='farm'; f2.farm=MYFARM;
 const fplan=f2.buildUpdate(smallDB());
 rec('farm: الدفعة اتبنت', fplan.ok===true, 'ok='+fplan.ok);
 rec('farm: مفيش صفوف مش منسوبة', fplan.unattributable.length===0, JSON.stringify(fplan.unattributable));
 rec('farm: المخزن المشترك مش داخل الدفعة', !Object.keys(fplan.paths).some(k=>k.startsWith('whItems/')||k.startsWith('whMoves/')));
 rec('farm: صف التقرير اليومي جاهز بـ_ts', !!fplan.paths['daily/dNEW']._ts);
 let farmVerdict='allowed';
 try{await farm.ref('erp2').update(fplan.paths);}catch(e){farmVerdict='DENIED: '+String(e.message||e);}
 rec('farm: دفعة الكود بالحرف اتقبلت من القواعد', farmVerdict==='allowed', farmVerdict);
 /* الصفوف فعلاً وصلت */
 const gotDaily=(await farm.ref('erp2/daily/dNEW').get()).val();
 rec('farm: صف التقرير اليومي اتكتب فعلاً في السحابة', !!gotDaily && gotDaily.farmId===MYFARM && !!gotDaily._ts);
 const gotMove=(await farm.ref('erp2/medMoves/mdNEW').get()).val();
 rec('farm: حركة الدواء اتكتبت ومربوطة بمزرعتي', !!gotMove && gotMove.farmId===MYFARM);

 /* ===== دور farm: مايقدرش يكتب لمزرعة تانية حتى لو الدفعة اتبنت غلط ===== */
 const bad=S.create({db:fakeDb(),root:'erp2'}); bad.role='farm'; bad.farm=MYFARM;
 const badDB=smallDB();
 badDB.daily.push({id:'dOTHER',cycleId:CYC,farmId:OTHER,houseId:'h1',date:'2026-12-11',_ts:1});
 const bplan=bad.buildUpdate(badDB);
 rec('farm: صف مزرعة تانية اتخطّى عند البناء', !bplan.paths['daily/dOTHER'] && bplan.skipped.some(x=>x.id==='dOTHER'));
 let badVerdict='allowed';
 try{await farm.ref('erp2').update({'daily/dOTHER':{id:'dOTHER',cycleId:CYC,farmId:OTHER,houseId:'h1',date:'2026-12-11',_ts:1}});}catch(e){badVerdict='DENIED';}
 rec('farm: القواعد نفسها بترفض صف مزرعة تانية', badVerdict==='DENIED');

 /* ===== دور super: الدفعة فيها المخزن المشترك ===== */
 const s2=S.create({db:fakeDb(),root:'erp2'}); s2.role='super';
 const splan=s2.buildUpdate(smallDB());
 rec('super: الدفعة فيها المخزن المشترك', Object.keys(splan.paths).some(k=>k.startsWith('whItems/')));
 let supVerdict='allowed';
 try{await sup.ref('erp2').update(splan.paths);}catch(e){supVerdict='DENIED: '+String(e.message||e);}
 rec('super: دفعة الكود بالحرف اتقبلت من القواعد', supVerdict==='allowed', supVerdict);
 const gotWi=(await sup.ref('erp2/whItems/wi1').get()).val();
 rec('super: صف المخزن المشترك اتكتب', !!gotWi);

 /* ===== حذف (شاهد) من دور farm على صف بتاعه ===== */
 const delDB=smallDB();
 const d2=S.create({db:fakeDb(),root:'erp2'}); d2.role='farm'; d2.farm=MYFARM;
 d2.seedBaseline(delDB);              /* زي أول ما الجهاز يتصل */
 delDB._del={dNEW:Date.now()};         /* وبعدين المستخدم يمسح الصف */
 delDB.daily=delDB.daily.filter(r=>r.id!=='dNEW');
 const dplan=d2.buildUpdate(delDB);
 rec('farm: الشاهد اتبنى', !!dplan.paths['daily/dNEW'] && dplan.paths['daily/dNEW']._del!=null);
 let delVerdict='allowed';
 try{await farm.ref('erp2').update(dplan.paths);}catch(e){delVerdict='DENIED: '+String(e.message||e);}
 rec('farm: الشاهد اتقبل من القواعد', delVerdict==='allowed', delVerdict);

 const passed=T.filter(x=>x.result==='PASS').length;
 fs.writeFileSync('test-client-batch-emu-results.json',JSON.stringify({passed,failed:T.length-passed,total:T.length,results:T},null,1));
 T.forEach(x=>console.log((x.result==='PASS'?'PASS | ':'FAIL | ')+x.case+(x.extra?' | '+x.extra:'')));
 console.log(JSON.stringify({passed,failed:T.length-passed,total:T.length}));
 await env.cleanup();process.exit(0);
})().catch(e=>{console.error('HARNESS',e);process.exit(4)});
