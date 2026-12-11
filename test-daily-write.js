/* هل دفعة دور farm بقت توصل للسحابة بالشكل اللي القواعد بتقبله؟
   بتبني الـ update من نفس داتا الجهاز الحقيقية (نسخة 2026-12-10) وتتحقق من كل مسار. */
const fs=require('fs');
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
const MYFARM='fb47rtq39cf';
const backup=JSON.parse(fs.readFileSync('/downloads/erp-backup-2026-12-10-1806.json','utf8'));
const DB=JSON.parse(JSON.stringify(backup.db||backup));

const s2=S.create({db:{ref:()=>({update:()=>Promise.resolve()})},root:'erp2'});
s2.role='farm'; s2.farm=MYFARM;
s2.seedBaseline(DB);
/* صف تقرير يومي جديد بالحرف زي saveShiftAll: من غير _ts */
const cyc=DB.cycles.find(c=>c.farm===MYFARM);
const newRow={id:'dNEW',cycleId:cyc.id,farmId:cyc.farm,houseId:'h1',date:'2026-12-11',shift:'صباحي',closed:false,dead:2,feed:30,weight:'',water:0};
DB.daily.push(newRow);
/* صف مش منسوب لأي مزرعة فعلاً (من غير farmId ولا cycleId موجود) */
DB.medStock.push({id:'skORPHAN',cycleId:'nope',kind:'drug',item:'x',_ts:1});
/* حركة دواء جديدة زي ما البرنامج بيعملها: cycleId بس من غير farmId */
const mmCycle=DB.cycles.find(c=>c.farm===MYFARM);
DB.medMoves.push({id:'mdNEW',cycleId:mmCycle.id,item:'كالسيفورت',qty:4,_ts:Date.now()});

const plan=s2.buildUpdate(DB);
rec('الدفعة مش بترفض محلياً لما فيه صف مش منسوب', plan.ok===true, 'ok='+plan.ok+' reason='+plan.reason);
rec('الصف المش منسوب اتخطّى واتبلّغ عنه', plan.unattributable.length===1 && plan.unattributable[0].id==='skORPHAN', JSON.stringify(plan.unattributable));
const paths=plan.paths;
rec('صف التقرير اليومي الجديد داخل الدفعة', !!paths['daily/dNEW']);
rec('صف التقرير اليومي الجديد عليه _ts', !!(paths['daily/dNEW']&&paths['daily/dNEW']._ts));
rec('صف التقرير اليومي الجديد عليه farmId', paths['daily/dNEW']&&paths['daily/dNEW'].farmId===MYFARM);
const mmRow=paths['medMoves/mdNEW'];
rec('حركة دواء جديدة (cycleId بس) اتربطت بمزرعتي ودخلت الدفعة', !!mmRow && mmRow.farmId===MYFARM, JSON.stringify(mmRow));
rec('حركة الدواء الجديدة عليها _ts', !!(mmRow&&mmRow._ts));
rec('صفوف medMoves القديمة المتغيرة بس هي اللي بتترفع', Object.keys(paths).filter(k=>k.startsWith('medMoves/')).length===1);
/* كل مسار لازم يعدي validate: id + (farmId+_ts) أو _del */
const bad=Object.keys(paths).filter(k=>{const r=paths[k];return !(r&&r.id!=null&&((r.farmId&&r._ts)||r._del!=null));});
rec('كل مسار في الدفعة مطابق لشكل validate', bad.length===0, bad.slice(0,3).join(','));
/* مفيش صف لمزرعة تانية */
const other=Object.keys(paths).filter(k=>paths[k].farmId&&paths[k].farmId!==MYFARM);
rec('مفيش صف لمزرعة تانية في الدفعة', other.length===0, other.slice(0,3).join(','));
/* farms مش بتتكتب لدور farm */
rec('farms مش بتتكتب لدور farm', !Object.keys(paths).some(k=>k.startsWith('farms/')));

/* دور super بياخد كل حاجة وبيتحسب من غير ما يتخطى صفوف */
const sup=S.create({db:{ref:()=>({update:()=>Promise.resolve()})},root:'erp2'});
sup.role='super'; sup.seedBaseline(DB);
const supPlan=sup.buildUpdate(DB);
rec('super: الدفعة بتتبني', supPlan.ok===true);
rec('super: الصف المش منسوب لسه بيتبلّغ عنه', supPlan.unattributable.length===1, JSON.stringify(supPlan.unattributable).slice(0,120));
const wiKeys=Object.keys(supPlan.paths).filter(k=>k.startsWith('whItems/'));
rec('super: صفوف المخزن المشترك بتترفع من غير farmId', wiKeys.length>0 && wiKeys.every(k=>supPlan.paths[k].farmId==null && supPlan.paths[k]._ts!=null), 'whItems='+wiKeys.length);

/* الدور للقراءة فقط مابيكتبش */
const ro=S.create({db:{ref:()=>({update:()=>Promise.resolve()})},root:'erp2'});
ro.role='owner';
const roPlan=ro.buildUpdate(DB);
rec('owner: مفيش كتابة', roPlan.ok===false && roPlan.reason==='read-only-role');

/* ===== تقرير الصفوف غير المنسوبة ===== */
const rep=s2.unattributableReport(plan.unattributable);
rec('التقرير: الإجمالي صح', rep.total===1, JSON.stringify(rep));
rec('التقرير: عدد لكل مجموعة', rep.byColl.medStock===1, JSON.stringify(rep.byColl));
rec('التقرير: عيّنة فيها نوع الصف', rep.sample.length===1&&rep.sample[0].id==='skORPHAN', JSON.stringify(rep.sample));
rec('التقرير متاح على الـprototype (instance API)', typeof s2.unattributableReport==='function' && typeof sup.unattributableReport==='function');

/* ===== التصدير الاحتياطي لازم يشيل الصفوف اللي مش منسوبة ===== */
const exported=JSON.parse(JSON.stringify(DB));   // نفس اللي exportDB بيعمله بالحرف
const expRow=(exported.medStock||[]).find(r=>r.id==='skORPHAN');
rec('التصدير فيه الصف غير المنسوب زي ما هو', !!expRow && expRow.cycleId==='nope' && expRow.item==='x');
rec('التصدير فيه صف التقرير اليومي الجديد', (exported.daily||[]).some(r=>r.id==='dNEW'));
rec('التصدير مابيشيلش أي صف من الداتا', (exported.daily||[]).length===(DB.daily||[]).length && (exported.medStock||[]).length===(DB.medStock||[]).length);

/* ===== الدفعة نفسها مابتلمسش الصفوف اللي على الجهاز ===== */
rec('الصف غير المنسوب مش داخل أي مسار', !Object.keys(plan.paths).some(k=>k.endsWith('/skORPHAN')));

const passed=T.filter(x=>x.result==='PASS').length;
fs.writeFileSync('test-daily-write-results.json',JSON.stringify({passed,failed:T.length-passed,total:T.length,results:T},null,1));
T.forEach(x=>console.log((x.result==='PASS'?'PASS | ':'FAIL | ')+x.case+(x.extra?' | '+x.extra:'')));
console.log(JSON.stringify({passed,failed:T.length-passed,total:T.length}));
process.exit(passed===T.length?0:3);
