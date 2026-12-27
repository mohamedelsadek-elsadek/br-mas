/* engineer-core.js — حسابات شاشة المهندس (من غير أي شاشة أو سيرفر، عشان تتجرب لوحدها).
   صفوف br-mas: عنبر = {houseId, shift:'s1', dead, culls, feed, weight}، تقفيل المزرعة = {houseId:'_farm_', closed:true, ...}.
   خانات جديدة: على العنبر gasL و floorTemp و bags، وعلى صف المزرعة feedRem و feedRemSrc و feedMode و bagKg و gasIn و tempOut و engFeedInId. */
(function(root,factory){
  if(typeof module==='object'&&module.exports){module.exports=factory();}
  else{root.EngCore=factory();}
})(typeof self!=='undefined'?self:this,function(){
'use strict';
var FARM='_farm_';
function n(v){
  if(v==null)return 0;
  var s=String(v).replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d);}).replace(/٫/g,'.').replace(/[,،\s]/g,'');
  var x=parseFloat(s);return isFinite(x)?x:0;
}
function blank(v){return v==null||String(v).trim()==='';}
function num(v){return blank(v)?null:n(v);}
function fmt(v){return Math.round(Number(v)||0).toLocaleString('en-US');}
function r1(v){return Math.round((Number(v)||0)*10)/10;}
function uid(p){return (p||'id')+Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-3);}
function todayCairo(){
  try{return new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});}catch(e){return new Date().toISOString().slice(0,10);}
}
function addDays(iso,k){var d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+k);return d.toISOString().slice(0,10);}
function dayName(iso){try{return new Date(iso+'T12:00:00Z').toLocaleDateString('ar-EG',{weekday:'long',timeZone:'UTC'});}catch(e){return '';}}
function dmy(iso){var p=String(iso).split('-');return p.length===3?(+p[2])+'/'+(+p[1])+'/'+p[0]:iso;}
function ageOn(cyc,iso){if(!cyc||!cyc.startDate)return 0;return Math.floor((new Date(iso)-new Date(cyc.startDate))/86400000);}
function placedTotal(cyc){
  if(!cyc)return 0;
  if(cyc.placedByHouse)return Object.keys(cyc.placedByHouse).reduce(function(s,k){return s+(Number(cyc.placedByHouse[k])||0);},0);
  return Number(cyc.placed)||0;
}
function sum(arr,f){return arr.reduce(function(s,x){return s+(Number(f(x))||0);},0);}

/* كل اللي الشاشة محتاجاه عن اليوم ده، من بيانات الدورة لحد امبارح */
function prepare(cyc,farm,data,date){
  data=data||{};
  var daily=(data.daily||[]).filter(function(r){return r&&r._del==null&&r.cycleId===cyc.id;});
  var moves=(data.feedMoves||[]).filter(function(r){return r&&r._del==null&&r.cycleId===cyc.id;});
  var sales=(data.sales||[]).filter(function(r){return r&&r._del==null&&r.cycleId===cyc.id;});
  var bmoves=(data.birdMoves||[]).filter(function(r){return r&&r._del==null&&r.cycleId===cyc.id;});
  var before=daily.filter(function(r){return r.date&&r.date<date;});
  var today=daily.filter(function(r){return r.date===date;});
  var pbh=cyc.placedByHouse||{};
  var hs=(farm.houses||[]).filter(function(h){return (Number(pbh[h.id])||0)>0;});
  var farmLossBefore=sum(before.filter(function(r){return r.houseId===FARM;}),function(r){return (Number(r.dead)||0)+(Number(r.culls)||0);});
  var houses=hs.map(function(h){
    var hb=before.filter(function(r){return r.houseId===h.id;});
    var loss=sum(hb,function(r){return (Number(r.dead)||0)+(Number(r.culls)||0);});
    if(hs.length===1)loss+=farmLossBefore; /* عنبر واحد: إعدام التقفيل بتاعه */
    var sold=sum(sales.filter(function(s){return s.houseId===h.id&&s.date<date;}),function(s){return s.count;});
    var mv=0;bmoves.filter(function(m){return m.houseId===h.id&&m.date<date;}).forEach(function(m){
      var q=Number(m.qty)||Number(m.count)||0;if(m.type==='transfer_in')mv+=q;else if(m.type==='transfer_out')mv-=q;});
    var placed=Number(pbh[h.id])||0;
    var ws=hb.filter(function(r){return Number(r.weight)>0;}).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:(a._ts||0)-(b._ts||0);});
    var row=today.filter(function(r){return r.houseId===h.id&&r.shift==='s1';}).sort(function(a,b){return (b._ts||0)-(a._ts||0);})[0]||null;
    return {id:h.id,name:h.name||h.id,placed:placed,aliveStart:placed-loss-sold+mv,lossBefore:loss,
      lastW:ws.length?Number(ws[ws.length-1].weight):0,row:row};
  });
  var farmRows=today.filter(function(r){return r.houseId===FARM;}).sort(function(a,b){
    var sa=(a.shift==='s1'?2:0)+(a.closed?1:0),sb=(b.shift==='s1'?2:0)+(b.closed?1:0);return sb-sa||(b._ts||0)-(a._ts||0);});
  var farmRow=farmRows[0]||null;
  /* صف المزرعة اللي اتعمل من حفظ فترة بس (مياه) مش يوم متقفل */
  var dayDone=!!(farmRow&&(farmRow.closed||farmRow.engFeedInId!=null||farmRow.feedMode));
  var otherShifts=today.some(function(r){return r.houseId!==FARM&&r.shift!=='s1';});
  var prevFarms=before.filter(function(r){return r.houseId===FARM;}).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:(a._ts||0)-(b._ts||0);});
  var prevFarm=prevFarms.length?prevFarms[prevFarms.length-1]:null;
  /* غسيل البلاستيك: إجمالي الرصات اللي اتغسلت في الدورة لحد امبارح (صف مزرعة واحد لكل يوم) */
  var washByDate={};prevFarms.forEach(function(r){if(r.plasticWash!=null&&r.plasticWash!=='')washByDate[r.date]=Number(r.plasticWash)||0;});
  var washBefore=Object.keys(washByDate).reduce(function(a,k){return a+washByDate[k];},0);
  /* العلف */
  var mBefore=moves.filter(function(m){return m.date&&m.date<date;});
  var gross=function(ms){return sum(ms.filter(function(m){return m.type==='in'||m.type==='transfer_in';}),function(m){return m.qty;});};
  var net=function(ms){return gross(ms)-sum(ms.filter(function(m){return m.type==='transfer_out'||m.type==='return';}),function(m){return m.qty;});};
  var usedBefore=sum(before,function(r){return r.feed;});
  var bookRem=net(mBefore)-usedBefore;
  var yest=addDays(date,-1);
  var yFarm=prevFarms.filter(function(r){return r.date===yest&&r.feedRem!=null&&r.feedRem!=='';}).pop()||null;
  var prevRem=yFarm?Number(yFarm.feedRem)||0:bookRem;
  var mToday=moves.filter(function(m){return m.date===date;});
  var ownId=farmRow&&farmRow.engFeedInId;
  var ownFeedIn=ownId?mToday.find(function(m){return m.id===ownId;})||null:null;
  /* وارد بعد تقفيل البيان: بيدخل على المتبقي بس، ومش بيدخل في استهلاك اليوم ده */
  var lateId=farmRow&&farmRow.engFeedLateId;
  var ownFeedLate=lateId?mToday.find(function(m){return m.id===lateId;})||null:null;
  var others=mToday.filter(function(m){return (!ownFeedIn||m.id!==ownFeedIn.id)&&(!ownFeedLate||m.id!==ownFeedLate.id);});
  var age=ageOn(cyc,date);
  /* الجاز */
  var gasRows=prevFarms.filter(function(r){return r.gasRem!=null&&r.gasRem!==''&&(Number(r.gasRem)>0||Number(r.gasCum)>0);});
  var prevGasRem=gasRows.length?Number(gasRows[gasRows.length-1].gasRem)||0:0;
  var cumRows=prevFarms.filter(function(r){return Number(r.gasCum)>0;});
  var prevGasCum=cumRows.length?Number(cumRows[cumRows.length-1].gasCum):0;
  var prevGasDate=gasRows.length?gasRows[gasRows.length-1].date:null;
  /* سجل استهلاك الجاز بين كل قرايتين: المتبقي اللي قبل + الوارد − المتبقي */
  var gasLog=[],maxCum=0,gr=gasRows.filter(function(r,i,a){ /* قراية غلط واضحة (زي 6 بدل 6000) بتتشال من السجل بس */
    var p=a[i-1],q=a[i+1];return !(p&&q&&Number(r.gasRem)*5<Number(p.gasRem)&&Number(r.gasRem)*5<Number(q.gasRem));});
  for(var gi=1;gi<gr.length;gi++){
    var ga=gr[gi-1],gb=gr[gi];
    var mid=prevFarms.filter(function(r){return r.date>ga.date&&r.date<=gb.date;});
    maxCum=Math.max(maxCum,Number(ga.gasCum)||0);
    var gIn=mid.some(function(r){return r.gasIn!=null&&r.gasIn!=='';})?sum(mid,function(r){return r.gasIn;}):
      (maxCum>0&&Number(gb.gasCum)>maxCum?Number(gb.gasCum)-maxCum:0);
    var gu=Number(ga.gasRem)+gIn-Number(gb.gasRem);
    if(gu>=0)gasLog.push({from:ga.date,to:gb.date,used:gu,days:Math.max(1,Math.round((new Date(gb.date)-new Date(ga.date))/864e5))});
  }
  return {cyc:cyc,farm:farm,data:data,date:date,age:age,houses:houses,placed:placedTotal(cyc),
    farmRow:dayDone?farmRow:null,anyFarmRow:farmRow,otherShifts:otherShifts,prevFarm:prevFarm,
    feedInBefore:gross(mBefore),usedBefore:usedBefore,bookRem:bookRem,prevRem:prevRem,prevRemSrc:yFarm?'count':'book',
    feedInOthers:net(others),feedInOthersGross:gross(others),ownFeedIn:ownFeedIn,ownFeedLate:ownFeedLate,
    defaultMode:(farmRow&&farmRow.feedMode)||(prevFarm&&prevFarm.feedMode)||(age<14?'bags':'stock'),
    defaultBagKg:(farmRow&&Number(farmRow.bagKg))||(prevFarm&&Number(prevFarm.bagKg))||50,
    prevGasRem:prevGasRem,prevGasCum:prevGasCum,prevGasDate:prevGasDate,gasLog:gasLog,washBefore:washBefore};
}
function s(v){return v==null?'':String(v);}
function initialValues(D){
  var v={},fr=D.farmRow,pf=D.prevFarm||{};
  v.mode=D.defaultMode;v.bagKg=String(D.defaultBagKg);
  D.houses.forEach(function(h){
    var r=h.row;
    v[h.id+'_dead']=r?s(Number(r.dead)||0):'0';
    v[h.id+'_culls']=r?s(Number(r.culls)||0):'0';
    v[h.id+'_w']=r&&Number(r.weight)>0?s(r.weight):'';
    v[h.id+'_gas']=r&&r.gasL!=null?s(r.gasL):'';
    v[h.id+'_floor']=r&&r.floorTemp!=null?s(r.floorTemp):'';
    v[h.id+'_bags']=r&&r.bags!=null?s(r.bags):(r&&Number(r.feed)>0&&v.mode==='bags'?s(r1(Number(r.feed)/D.defaultBagKg)):'');
  });
  v.fin=D.ownFeedIn?s(D.ownFeedIn.qty):'';
  v.flate=D.ownFeedLate?s(D.ownFeedLate.qty):'';
  v.wash=fr&&fr.plasticWash!=null?s(fr.plasticWash):'';
  v.frem='';
  if(fr&&fr.feedRemSrc==='count'&&fr.feedRem!=null)v.frem=s(fr.feedRemCount!=null&&fr.feedRemCount!==''?fr.feedRemCount:fr.feedRem);
  else if(fr&&v.mode!=='bags'){
    /* يوم متسجل من البرنامج الكبير من غير متبقي: نحسبه من الحسابات عشان التعديل ما يغيّرش الاستهلاك */
    var fedToday=D.houses.reduce(function(a,h){return a+(h.row?Number(h.row.feed)||0:0);},0);
    v.frem=s(Math.round(D.prevRem+D.feedInOthers+(D.ownFeedIn?Number(D.ownFeedIn.qty)||0:0)-fedToday));
  }
  if(fr){
    v.gin=fr.gasIn!=null?s(fr.gasIn):(Number(fr.gasCum)>0&&D.prevGasCum&&Number(fr.gasCum)>D.prevGasCum?s(Number(fr.gasCum)-D.prevGasCum):'');
    v.grem=fr.gasRem!=null&&fr.gasRem!==''&&(Number(fr.gasRem)>0||Number(fr.gasCum)>0)?s(fr.gasRem):'';
    v.gcm=fr.gasCm!=null?s(fr.gasCm):'';
    v.temp=Number(fr.temp)?s(fr.temp):'';v.thi=Number(fr.tempHi)?s(fr.tempHi):'';v.tlo=Number(fr.tempLo)?s(fr.tempLo):'';
    v.hum=Number(fr.humidity)?s(fr.humidity):'';v.tout=fr.tempOut!=null?s(fr.tempOut):'';
    v.w1=s(fr.water1);v.w2=s(fr.water2);v.wat=Number(fr.water)?s(fr.water):'';
    v.workers=s(fr.workers);v.vac=s(fr.vacation);v.drink=s(fr.drinkers);v.note=s(fr.notes);
  }else{
    var any=D.anyFarmRow;
    v.gin='';v.grem='';v.gcm='';v.temp='';v.thi='';v.tlo='';v.hum='';v.tout='';v.w1='';v.w2='';
    v.wat=any&&Number(any.water)?s(any.water):'';
    /* العمال والسقايات نادرًا ما بيتغيروا: نبدأ برقم امبارح */
    v.workers=pf.workers!=null&&pf.workers!==''?s(pf.workers):'';v.vac='0';v.drink=pf.drinkers!=null&&pf.drinkers!==''?s(pf.drinkers):'';v.note='';
  }
  return v;
}
function compute(D,v){
  var mode=v.mode==='bags'?'bags':'stock';
  var bagKg=n(v.bagKg)||50;
  var late=n(v.flate),feedInToday=D.feedInOthers+n(v.fin);
  var alive=D.houses.map(function(h){return Math.max(h.aliveStart,0);});
  var sumAlive=alive.reduce(function(a,b){return a+b;},0)||1;
  var used,rem,feeds;
  if(mode==='stock'){
    rem=num(v.frem);
    used=rem==null?0:D.prevRem+feedInToday-rem;
    feeds=alive.map(function(a){return used*a/sumAlive;});
    if(rem==null)rem=D.prevRem+feedInToday;
    rem+=late; /* المتبقي بعد ما الوارد المتأخر دخل */
  }else{
    feeds=D.houses.map(function(h){return n(v[h.id+'_bags'])*bagKg;});
    used=feeds.reduce(function(a,b){return a+b;},0);
    rem=D.prevRem+feedInToday+late-used;
  }
  var rows=D.houses.map(function(h,i){
    var dead=n(v[h.id+'_dead']),cul=n(v[h.id+'_culls']);
    var now=h.aliveStart-dead-cul,cum=h.lossBefore+dead+cul,w=n(v[h.id+'_w']);
    return {id:h.id,name:h.name,dead:dead,cul:cul,now:now,cum:cum,
      pct:h.aliveStart>0?dead/h.aliveStart*100:0,cumPct:h.placed>0?cum/h.placed*100:0,
      feed:feeds[i],gpb:feeds[i]/Math.max(now,1)*1000,w:w,lastW:h.lastW,
      gas:num(v[h.id+'_gas']),floor:num(v[h.id+'_floor'])};
  });
  var tot=rows.reduce(function(a,x){return {dead:a.dead+x.dead+x.cul,cum:a.cum+x.cum,now:a.now+x.now,feed:a.feed+x.feed,gas:a.gas+(x.gas||0)};},{dead:0,cum:0,now:0,feed:0,gas:0});
  var ws=rows.filter(function(x){return x.w>0;});
  var gin=n(v.gin),grem=num(v.grem);
  var gw=gasWeek(D,grem==null?null:D.prevGasRem+gin-grem),tank=fuelTank(D.farm);
  var wash=n(v.wash);
  return {mode:mode,bagKg:bagKg,feedInToday:feedInToday,late:late,wash:wash,washCum:(D.washBefore||0)+wash,remCount:mode==='stock'?num(v.frem):null,used:used,rem:rem,prevRem:D.prevRem,prevRemSrc:D.prevRemSrc,
    rows:rows,tot:tot,gpbAll:used/Math.max(tot.now,1)*1000,avgW:ws.length?Math.round(sum(ws,function(x){return x.w;})/ws.length):0,
    feedInCum:D.feedInBefore+D.feedInOthersGross+n(v.fin)+late,usedCum:D.usedBefore+used,days:used>0?rem/used:0,
    gin:gin,grem:grem,prevGasRem:D.prevGasRem,gasUsed:grem==null?0:D.prevGasRem+gin-grem,gasHouses:tot.gas,
    gasDays:gasDays(D),gasWeek:gw,
    gcm:num(v.gcm),tank:tank,gasLeft:tank&&grem!=null&&gw&&gw.perDay>0?grem/gw.perDay:null,gasRoom:tank&&grem!=null?Math.max(0,tank.max-grem):null};
}
/* تانك الجاز من «حسابات فنية» (farm.tech.tanks): سنتي العصاية ← لتر. بيشتغل لو للمزرعة تانك جاز واحد ارتفاعه وسعته معروفين */
/* shape:'cyl' = أسطوانة نايمة: الارتفاع هو القطر، ونسبة الممتلئ حسب قطاع الدايرة. x = ارتفاع الجاز ÷ القطر */
function cylFrac(x){x=Math.max(0,Math.min(1,x));return (Math.acos(1-2*x)-2*(1-2*x)*Math.sqrt(x-x*x))/Math.PI;}
function fuelTank(farm){
  var T=(farm&&farm.tech&&farm.tech.tanks)||{},L=Object.keys(T).map(function(k){return T[k];}).filter(function(t){return t&&t.kind==='fuel';});
  if(L.length!==1)return null;
  var t=L[0],h=Number(t.h)||0,cyl=t.shape==='cyl',vol=(cyl?Math.PI/4*h*h*(Number(t.l)||0):(Number(t.w)||0)*(Number(t.l)||0)*h)||Number(t.cap)||0;
  if(!(h>0&&vol>0))return null;
  var top=Number(t.fill)>0?Math.min(Number(t.fill),h):h;
  var at=function(cm){var x=cm/(h*100);return vol*1000*(cyl?cylFrac(x):x);};
  return {name:t.name||'التانك',cyl:cyl,cm:h*100,perCm:vol*1000/(h*100),max:at(top*100),at:at};
}
function gasFromCm(D,cm){var t=fuelTank(D.farm),c=num(cm);return t&&c!=null&&c>=0&&c<=t.cm?Math.round(t.at(c)):null;}
/* القياس بالسنتي متطابق مع اللترات المكتوبة؟ (سماح 1 سم) */
function cmOk(D,r){var l=gasFromCm(D,r.gcm);return l!=null&&r.grem!=null&&Math.abs(l-r.grem)<=fuelTank(D.farm).perCm*1.3;}
/* عدد الأيام من آخر قراية جاز لحد النهارده */
function gasDays(D){return D.prevGasDate?Math.max(1,Math.round((new Date(D.date)-new Date(D.prevGasDate))/864e5)):1;}
/* جاز آخر 7 أيام (بالنهارده) */
function gasWeek(D,todayUsed){
  var from=addDays(D.date,-6),tot=0,days=0;
  (D.gasLog||[]).forEach(function(g){if(g.to>=from){tot+=g.used;days+=g.days;}});
  if(todayUsed!=null&&todayUsed>=0&&D.prevGasDate){tot+=todayUsed;days+=gasDays(D);}
  return days?{used:tot,days:days,perDay:tot/days}:null;
}
/* أخطاء لازم تتصلح قبل الحفظ */
function validate(D,v){
  var out=[];
  Object.keys(v).forEach(function(k){if(k!=='note'&&k!=='mode'&&k!=='w1'&&k!=='w2'&&!blank(v[k])&&n(v[k])<0)out.push({id:k,m:'مفيش أرقام بالسالب'});});
  D.houses.forEach(function(h){
    if(n(v[h.id+'_dead'])+n(v[h.id+'_culls'])>h.aliveStart)out.push({id:h.id+'_dead',m:'النافق في '+h.name+' أكبر من الموجود'});
  });
  if(v.mode!=='bags'&&blank(v.frem))out.push({id:'frem',m:'اكتب العلف المتبقي في المزرعة'});
  if(blank(v.grem))out.push({id:'grem',m:'اكتب الجاز المتبقي في التانك (لتر)'});
  var tk=fuelTank(D.farm);if(tk&&n(v.gcm)>tk.cm)out.push({id:'gcm',m:'ارتفاع التانك '+fmt(tk.cm)+' سم بس، راجع القياس بالسنتي'});
  if(v.mode==='bags'&&D.houses.every(function(h){return blank(v[h.id+'_bags']);}))out.push({id:D.houses[0]?D.houses[0].id+'_bags':'bagKg',m:'اكتب العلف بالشكاير'});
  return out;
}
/* حاجات غريبة: الحفظ يحتاج تأكيد مرة تانية */
function blockers(D,r){
  if(r.mode==='stock'&&r.used<0)return 'استهلاك العلف طالع بالسالب ('+fmt(r.used)+' كجم). راجع المتبقي والوارد.';
  var hi=r.rows.find(function(x){return x.pct>1;});
  if(hi)return 'نافق '+hi.name+' '+fmt(hi.dead)+' ('+hi.pct.toFixed(1)+'%)، رقم عالي جدا. اتأكد منه.';
  if(r.tank&&r.grem!=null&&r.grem>r.tank.max+r.tank.perCm)return 'الجاز المتبقي '+fmt(r.grem)+' لتر أكبر من سعة التانك ('+fmt(r.tank.max)+' لتر). راجع الرقم.';
  if(r.grem!=null&&r.gasUsed<0)return 'الجاز المتبقي أكبر من امبارح من غير وارد.';
  return '';
}
function warnings(D,r){
  var w=[];
  r.rows.forEach(function(x){
    if(x.pct>0.2)w.push({c:'pr',t:x.name,m:'نافق النهارده '+x.pct.toFixed(2)+'%، عالي'});
    if(x.w&&x.lastW&&x.w<=x.lastW)w.push({c:'pa',t:x.name,m:'الوزن ما زادش عن آخر وزن ('+fmt(x.lastW)+')'});
  });
  if(r.used<=0)w.push({c:'pr',t:'العلف',m:'الاستهلاك صفر أو بالسالب، راجع المتبقي والوارد'});
  if(r.grem!=null&&r.gasUsed<0)w.push({c:'pr',t:'الجاز',m:'المتبقي أكبر من امبارح من غير وارد'});
  if(r.grem!=null&&r.gasDays>1)w.push({c:'pa',t:'الجاز',m:'آخر قراية كانت يوم '+dmy(D.prevGasDate)+'، فالاستهلاك ده عن '+r.gasDays+' أيام'});
  if(r.tank&&r.grem!=null){
    if(r.gasLeft!=null&&r.gasLeft<3)w.push({c:'pr',t:'الجاز',m:'يكفي '+r.gasLeft.toFixed(1)+' يوم بس، اطلب جاز (التانك ياخد '+fmt(r.gasRoom)+' لتر)'});
    var gp=gasWeek(D,null),gd=r.gasUsed/r.gasDays;
    if(gp&&gp.days>=3&&D.prevGasDate&&gd>gp.perDay*1.5&&gd-gp.perDay>100)w.push({c:'pa',t:'الجاز',m:'استهلاك النهارده '+fmt(gd)+' لتر، والمتوسط '+fmt(gp.perDay)+'. راجع القياس، ولو صح دوّر على تسريب أو سحب'});
    if(r.gcm!=null&&!cmOk(D,r))w.push({c:'pa',t:'الجاز',m:'القياس '+r.gcm+' سم = '+fmt(gasFromCm(D,r.gcm))+' لتر، والمكتوب '+fmt(r.grem)+' لتر'});
  }
  if(r.days&&r.days<3)w.push({c:'pa',t:'العلف',m:'المتبقي يكفي '+r.days.toFixed(1)+' يوم بس'});
  return w;
}
function setOpt(o,k,val){if(val==null)delete o[k];else o[k]=val;}
/* الصفوف اللي هتتكتب: نفس شكل br-mas، ولو الصف موجود بيتعدّل هو */
function buildWrites(D,v,opt){
  opt=opt||{};var now=opt.now||Date.now(),mk=opt.uid||uid,by=opt.by||'شاشة المهندس';
  var r=compute(D,v),cyc=D.cyc,fid=String(cyc.farmId||cyc.farm),paths={},rows={daily:[],feedMoves:[]};
  D.houses.forEach(function(h,i){
    var o=h.row?JSON.parse(JSON.stringify(h.row)):{id:mk('d'),cycleId:cyc.id,farmId:fid,houseId:h.id,date:D.date,shift:'s1',closed:false,water:0};
    var x=r.rows[i];
    o.farmId=fid;o.dead=x.dead;o.culls=x.cul;o.feed=r1(x.feed);o.weight=x.w>0?x.w:'';
    setOpt(o,'gasL',x.gas);setOpt(o,'floorTemp',x.floor);
    setOpt(o,'bags',r.mode==='bags'?n(v[h.id+'_bags']):null);
    o._ts=now;o._by=by;
    paths['daily/'+o.id]=o;rows.daily.push(o);
  });
  var base=D.farmRow||D.anyFarmRow;
  var f=base?JSON.parse(JSON.stringify(base)):{id:mk('d'),cycleId:cyc.id,farmId:fid,houseId:FARM,date:D.date,shift:'s1',dead:0,feed:0,water:0};
  f.farmId=fid;f.closed=true;
  f.temp=n(v.temp);f.tempHi=n(v.thi);f.tempLo=n(v.tlo);f.humidity=n(v.hum);
  f.weight=r.avgW||0;f.drinkers=n(v.drink);f.workers=n(v.workers);f.vacation=n(v.vac);
  if(r.grem!=null){f.gasRem=r.grem;f.gasIn=r.gin;f.gasCum=D.prevGasCum+r.gin;}
  else if(r.gin>0){f.gasIn=r.gin;f.gasCum=D.prevGasCum+r.gin;}
  setOpt(f,'gasCm',num(v.gcm));
  f.water=n(v.wat);f.water1=s(v.w1);f.water2=s(v.w2);f.notes=s(v.note);
  f.feedRem=Math.round(r.rem);f.feedRemSrc=r.mode==='stock'?'count':'calc';f.feedMode=r.mode;
  setOpt(f,'bagKg',r.mode==='bags'?r.bagKg:null);
  setOpt(f,'tempOut',num(v.tout));
  setOpt(f,'plasticWash',n(v.wash)>0?n(v.wash):null);
  var fin=n(v.fin),own=D.ownFeedIn;
  if(fin>0){
    var m=own?JSON.parse(JSON.stringify(own)):{id:mk('fm'),type:'in',cycleId:cyc.id,farmId:fid,date:D.date,other:null};
    m.qty=fin;m.farmId=fid;m.note=m.note||'وارد من شاشة المهندس';m._ts=now;m._by=by;
    paths['feedMoves/'+m.id]=m;rows.feedMoves.push(m);f.engFeedInId=m.id;
  }else{
    if(own){var d={id:own.id,_del:now,_ts:now,farmId:fid};paths['feedMoves/'+own.id]=d;rows.feedMoves.push(d);}
    delete f.engFeedInId;
  }
  /* تعديل على يوم متسجل: نسجل اللي اتغيّر في آخر تعديل بس (القديم والجديد) عشان يظهر بلون مختلف */
  if(D.farmRow){
    var ch=[];
    D.houses.forEach(function(h,i){var o=rows.daily[i],p=h.row||{};
      HOUSE_TRACK.forEach(function(t){if(diffVal(p[t[0]],o[t[0]]))ch.push({h:h.name,k:t[0],l:t[1],o:showVal(p[t[0]]),n:showVal(o[t[0]])});});});
    FARM_TRACK.forEach(function(t){if(diffVal(base[t[0]],f[t[0]]))ch.push({h:'',k:t[0],l:t[1],o:showVal(base[t[0]]),n:showVal(f[t[0]])});});
    var oldFin=own?n(own.qty):0;if(diffVal(oldFin,fin))ch.push({h:'',k:'feedIn',l:'وارد العلف',o:showVal(oldFin),n:showVal(fin)});
    var oldLate=D.ownFeedLate?n(D.ownFeedLate.qty):0;if(diffVal(oldLate,n(v.flate)))ch.push({h:'',k:'feedInLate',l:'وارد بعد التقفيل',o:showVal(oldLate),n:showVal(n(v.flate))});
    if(ch.length){f.engChanges=ch;f.engEditAt=now;f.engEditBy=by;}
  }else{delete f.engChanges;delete f.engEditAt;delete f.engEditBy;}
  var late=n(v.flate),ownL=D.ownFeedLate;
  if(late>0){
    var ml=ownL?JSON.parse(JSON.stringify(ownL)):{id:mk('fm'),type:'in',cycleId:cyc.id,farmId:fid,date:D.date,other:null};
    ml.qty=late;ml.farmId=fid;ml.late=true;ml.note='وارد بعد تقفيل البيان (داخل على المتبقي، ومش في استهلاك اليوم)';ml._ts=now;ml._by=by;
    paths['feedMoves/'+ml.id]=ml;rows.feedMoves.push(ml);f.engFeedLateId=ml.id;f.feedInLate=late;
  }else{
    if(ownL){var dl={id:ownL.id,_del:now,_ts:now,farmId:fid};paths['feedMoves/'+ownL.id]=dl;rows.feedMoves.push(dl);}
    delete f.engFeedLateId;delete f.feedInLate;
  }
  if(r.mode==='stock'&&r.remCount!=null)f.feedRemCount=Math.round(r.remCount);else delete f.feedRemCount;
  f._ts=now;f._by=by;
  paths['daily/'+f.id]=f;rows.daily.push(f);
  return {paths:paths,rows:rows,result:r,changes:(D.farmRow&&f.engEditAt===now)?f.engChanges:[]};
}
var HOUSE_TRACK=[['dead','النافق'],['culls','الإعدام'],['feed','العلف'],['weight','الوزن']];
var FARM_TRACK=[['tempHi','أعلى حرارة'],['tempLo','أقل حرارة'],['tempOut','حرارة برّه'],['humidity','الرطوبة'],['water','المية'],['gasRem','الجاز المتبقي'],['gasCm','قياس الجاز سم'],['gasIn','وارد الجاز'],['drinkers','السقايات'],['workers','العمال'],['vacation','الإجازات'],['notes','الملاحظات'],['plasticWash','غسيل بلاستيك (رصة)']];
function showVal(v){if(v==null||v==='')return '-';var x=Number(v);return (typeof v==='number'||(String(v).trim()!==''&&isFinite(x)))?String(Math.round(x*10)/10):String(v);}
function diffVal(a,b){return showVal(a)!==showVal(b)&&!(showVal(a)==='-'&&showVal(b)==='0')&&!(showVal(a)==='0'&&showVal(b)==='-');}
/* نص التعديل للتليجرام: 🔴 القديم ← 🟢 الجديد */
/* الرصة = 20 قطعة 50×50 = 5 م² */
function washTxt(r){var x=Number(r)||0;return fmt1(x)+' رصة ('+fmt(x*20)+' قطعة، '+fmt1(x*5)+' م²)';}
function fmt1(v){var x=Math.round((Number(v)||0)*10)/10;return x.toLocaleString('en-US');}
function changesText(ch,at){
  if(!ch||!ch.length)return '';
  var t=at?new Date(at).toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit',timeZone:'Africa/Cairo'}):'';
  return ['✏️ تعديل'+(t?' الساعة '+t:'')+' — اللي اتغيّر بس:'].concat(ch.map(function(c){return (c.h?c.h+' · ':'')+c.l+': 🔴 '+c.o+' ← 🟢 '+c.n;})).join('\n');
}
function applyWrites(data,plan){
  Object.keys(plan.paths).forEach(function(p){
    var parts=p.split('/'),coll=parts[0],id=parts[1],row=plan.paths[p];
    if(!data[coll])data[coll]=[];
    var i=data[coll].findIndex(function(x){return x.id===id;});
    if(row._del!=null){if(i>=0)data[coll].splice(i,1);return;}
    if(i>=0)data[coll][i]=row;else data[coll].push(row);
  });
  return data;
}
function sheetText(D,v,r,date){
  var L=['بيان '+D.farm.name+' '+dmy(date)+' عمر '+D.age];
  r.rows.forEach(function(x){
    L.push(x.name+': نافق '+fmt(x.dead)+(x.cul?' + إعدام '+fmt(x.cul):'')+'، تراكمي '+fmt(x.cum)+' ('+x.cumPct.toFixed(2)+'%)، الموجود '+fmt(x.now)+'، علف '+fmt(x.feed)+' كجم ('+fmt(x.gpb)+' جم/طائر)، وزن '+(x.w?fmt(x.w):'-')+(x.gas!=null?'، جاز '+fmt(x.gas)+' لتر':''));
  });
  L.push('العلف: وارد النهارده '+fmt(r.feedInToday)+'، استهلاك '+fmt(r.used)+'، المتبقي '+fmt(r.rem)+' كجم'+(r.late?' (منهم '+fmt(r.late)+' وارد بعد تقفيل البيان، داخلين في استهلاك بكرة)':'')+(r.days?' (يكفي '+r.days.toFixed(1)+' يوم)':''));
  if(r.wash>0||r.washCum>0)L.push('غسيل بلاستيك النهارده: '+washTxt(r.wash)+' · الإجمالي: '+washTxt(r.washCum));
  if(r.grem!=null){
    L.push('الجاز: وارد '+fmt(r.gin)+'، استهلاك '+fmt(r.gasUsed)+' لتر'+(r.gasDays>1?' (عن '+r.gasDays+' أيام من '+dmy(D.prevGasDate)+')':'')+'، المتبقي '+fmt(r.grem)+' لتر'+(cmOk(D,r)?' ('+r.gcm+' سم)':'')+(r.gasLeft!=null?'، يكفي '+r.gasLeft.toFixed(1)+' يوم':''));
    if(r.gasWeek)L.push('جاز آخر 7 أيام: '+fmt(r.gasWeek.used)+' لتر، متوسط '+fmt(r.gasWeek.perDay)+' لتر في اليوم');
  }
  var t=[];if(!blank(v.tlo)||!blank(v.thi))t.push('الحرارة '+s(v.tlo)+'-'+s(v.thi));if(!blank(v.tout))t.push('برّه '+s(v.tout));
  if(!blank(v.hum))t.push('رطوبة '+s(v.hum)+'%');if(!blank(v.wat))t.push('مية '+fmt(n(v.wat)));
  if(t.length)L.push(t.join('، '));
  if(!blank(v.note))L.push('ملاحظات: '+String(v.note).trim());
  return L.join('\n');
}

/* ===== التحصينات والأدوية (medMoves) — صفوف الشاشة عليها src:'eng' عشان تتعدّل هي بس ===== */
var UNITS=['لتر','سم','جم','كجم'];
function medToday(data,cyc,date){
  var all=(data.medMoves||[]).filter(function(m){return m&&m._del==null&&m.cycleId===cyc.id&&m.date===date&&m.kind!=='disinfectant';});
  var own=all.filter(function(m){return m.src==='eng';}).sort(function(a,b){return (a.ord||0)-(b.ord||0);});
  var kind=function(m){return m.kind||'vaccine';};
  return {
    vac:own.filter(function(m){return kind(m)==='vaccine';}).map(function(m){return {id:m.id,item:s(m.item),qty:s(m.qty)};}),
    drug:own.filter(function(m){return kind(m)==='drug';}).map(function(m){var r=m.rounds||[];
      return {id:m.id,item:s(m.item),unit:s(m.unit||'لتر'),
        d1:r[0]?s(r[0].dose):s(m.dose),s1:r[0]?s(r[0].w):s(m.doses),d2:r[1]?s(r[1].dose):'',s2:r[1]?s(r[1].w):'',d3:r[2]?s(r[2].dose):'',s3:r[2]?s(r[2].w):''};}),
    others:all.filter(function(m){return m.src!=='eng';})
  };
}
/* أدوية مستمرة: أدوية آخر يوم اتسجل من الشاشة (امبارح أو أول امبارح) بتطلع جاهزة لليوم الجديد،
   والمهندس يشيل اللي خلص. day = اليوم كام في الكورس (لو النهارده اتسجل). */
function medCarry(data,cyc,date){
  var eng=(data.medMoves||[]).filter(function(m){return m&&m._del==null&&m.cycleId===cyc.id&&m.src==='eng'&&m.kind==='drug'&&m.date<date&&m.date>=addDays(date,-2);});
  if(!eng.length)return {date:'',drug:[]};
  var last=eng.reduce(function(a,m){return m.date>a?m.date:a;},'');
  var all=(data.medMoves||[]).filter(function(m){return m&&m._del==null&&m.cycleId===cyc.id&&m.kind==='drug';});
  var days=function(item){var k=1,d=last;
    while(all.some(function(m){return m.date===d&&String(m.item).trim()===item;})){k++;d=addDays(d,-1);}return k;};
  var t=medToday({medMoves:eng.filter(function(m){return m.date===last;})},cyc,last);
  return {date:last,drug:t.drug.map(function(x){var o=Object.assign({},x);delete o.id;o.carry=last;o.day=days(String(x.item).trim());return o;})};
}
/* أسماء اتكتبت قبل كده (من كل المزارع) عشان القايمة المنسدلة */
function medNames(all,kind){
  var seen={},out=[];
  (all||[]).forEach(function(m){if(!m||m._del!=null)return;if((m.kind||'vaccine')!==kind)return;
    var t=String(m.item||'').trim();if(!t||seen[t])return;seen[t]=1;out.push(t);});
  return out.sort(function(a,b){return a.localeCompare(b,'ar');});
}
function lastUnit(all,item){
  var u='';(all||[]).forEach(function(m){if(m&&m.kind==='drug'&&m.item===item&&m.unit)u=m.unit;});return u;
}
function drugCalc(d){
  var rounds=[];[1,2,3].forEach(function(i){var q=n(d['d'+i]),w=n(d['s'+i]);if(q>0||w>0)rounds.push({dose:q,w:w});});
  var qty=sum(rounds,function(r){return r.dose*(r.w||0);}),wat=sum(rounds,function(r){return r.w;});
  return {rounds:rounds,qty:Math.round(qty*1000)/1000,waterings:wat};
}
function medValidate(M){
  var out=[];
  (M.vac||[]).forEach(function(x,i){
    if(blank(x.item)&&!blank(x.qty))out.push({id:'vac'+i+'_item',m:'اكتب اسم التحصين'});
    if(!blank(x.item)&&!(n(x.qty)>0))out.push({id:'vac'+i+'_qty',m:'اكتب عدد أمبولات «'+String(x.item).trim()+'»'});
  });
  (M.drug||[]).forEach(function(x,i){
    var c=drugCalc(x);
    if(blank(x.item)&&c.rounds.length)out.push({id:'drug'+i+'_item',m:'اكتب اسم الدوا'});
    if(!blank(x.item)&&!c.rounds.length)out.push({id:'drug'+i+'_d1',m:'اكتب جرعة «'+String(x.item).trim()+'» وعدد السقوات'});
    [1,2,3].forEach(function(k){if(!blank(x.item)&&n(x['d'+k])>0&&!(n(x['s'+k])>0))out.push({id:'drug'+i+'_s'+k,m:'اكتب عدد السقوات للجرعة '+['','الأولى','التانية','التالتة'][k]});});
  });
  return out;
}
function roundsText(c,unit){
  var nm=['','أولى','تانية','تالتة'];
  return c.rounds.map(function(r,i){return 'جرعة '+nm[i+1]+' '+r.dose+' '+(unit||'')+' × '+r.w+' سقوة';}).join('، ');
}
function medWrites(D,M,opt){
  opt=opt||{};var now=opt.now||Date.now(),mk=opt.uid||uid,by=opt.by||'شاشة المهندس';
  var cyc=D.cyc,fid=String(cyc.farmId||cyc.farm),age=D.age,paths={},rows=[];
  var prev=medToday(D.data,cyc,D.date),keep={};
  var base=function(kind,ord){return {kind:kind,date:D.date,cycleId:cyc.id,farmId:fid,age:age,price:0,total:0,mfg:'',batch:'',src:'eng',ord:ord,_ts:now,_by:by};};
  var ord=0;
  (M.vac||[]).forEach(function(x,i){
    if(blank(x.item))return;
    var o=Object.assign(base('vaccine',ord++),{id:(prev.vac[i]&&prev.vac[i].id)||mk('md'),item:String(x.item).trim(),qty:n(x.qty),note:'من شاشة المهندس'});
    keep[o.id]=1;paths['medMoves/'+o.id]=o;rows.push(o);
  });
  (M.drug||[]).forEach(function(x,i){
    if(blank(x.item))return;
    var c=drugCalc(x),unit=String(x.unit||'').trim();
    var o=Object.assign(base('drug',ord++),{id:(prev.drug[i]&&prev.drug[i].id)||mk('md'),item:String(x.item).trim(),unit:unit,medType:'',disease:'',
      rounds:c.rounds,dose:c.waterings?Math.round(c.qty/c.waterings*1000)/1000:0,doses:c.waterings,qty:c.qty,note:roundsText(c,unit)});
    keep[o.id]=1;paths['medMoves/'+o.id]=o;rows.push(o);
  });
  prev.vac.concat(prev.drug).forEach(function(p){if(!keep[p.id]){var d={id:p.id,_del:now,_ts:now,farmId:fid,cycleId:cyc.id};paths['medMoves/'+p.id]=d;rows.push(d);}});
  return {paths:paths,rows:{medMoves:rows}};
}
function medText(M){
  var L=[];
  var v=(M.vac||[]).filter(function(x){return !blank(x.item);}).map(function(x){return String(x.item).trim()+' '+fmt(n(x.qty))+' أمبول';});
  if(v.length)L.push('التحصينات: '+v.join('، '));
  (M.drug||[]).filter(function(x){return !blank(x.item);}).forEach(function(x){var c=drugCalc(x);
    L.push('دوا '+String(x.item).trim()+': '+roundsText(c,x.unit)+' (إجمالي '+c.qty+' '+(x.unit||'')+')');});
  return L;
}

/* ===== النظافة (cleaningJobs) لمزرعة مفيهاش فراخ — نفس شكل br-mas ===== */
var CLEAN_ACTS=['إخراج السبلة','كنس وتنظيف جاف','غسيل بالماء','غسيل بالصابون/الديترجنت','تطهير بالمطهر','تجفيف','تجير (جير)','تبخير (فورمالين)','رش مبيد حشري','مكافحة قوارض','تركيب فرشة جديدة','راحة العنبر (فاضي)'];
function cleanActs(all){
  var seen={},out=[];
  CLEAN_ACTS.concat.apply(CLEAN_ACTS,(all||[]).filter(function(j){return j&&j._del==null;}).map(function(j){return Array.isArray(j.acts)?j.acts:(j.task?String(j.task).split(' + '):[]);}))
   .forEach(function(a){a=String(a||'').trim();if(a&&!seen[a]){seen[a]=1;out.push(a);}});
  return out;
}
function cleanPrep(farm,jobs,date,since){
  var mine=(jobs||[]).filter(function(j){return j&&j._del==null&&j.farmId===farm.id&&j.date===date;});
  var own=mine.filter(function(j){return j.src==='eng';}).sort(function(a,b){return (b._ts||0)-(a._ts||0);})[0]||null;
  var v=own?{fw:s(own.farmWorkers),ew:s(own.extWorkers),acts:(own.acts||[]).slice(),note:s(own.note),wash:own.plasticWash!=null?s(own.plasticWash):''}:{fw:'',ew:'',acts:[],note:'',wash:''};
  /* غسيل البلاستيك من بعد آخر دورة لحد امبارح */
  var washBefore=(jobs||[]).filter(function(j){return j&&j._del==null&&j.farmId===farm.id&&j.date<date&&(!since||j.date>=since);})
    .reduce(function(a,j){return a+(Number(j.plasticWash)||0);},0);
  return {farm:farm,date:date,own:own,others:mine.filter(function(j){return j!==own;}),v:v,washBefore:washBefore,
    days:(jobs||[]).filter(function(j){return j&&j._del==null&&j.farmId===farm.id;}).map(function(j){return j.date;})};
}
function cleanValidate(v){
  var out=[];
  if(blank(v.fw))out.push({id:'cfw',m:'اكتب عدد عمال المزرعة (صفر لو مفيش)'});
  if(blank(v.ew))out.push({id:'cew',m:'اكتب عدد العمال الخارجية (صفر لو مفيش)'});
  if(!(v.acts||[]).length&&blank(v.note))out.push({id:'cnew',m:'اختار اللي اتعمل النهارده أو اكتبه'});
  return out;
}
function cleanWrite(P,v,opt){
  opt=opt||{};var now=opt.now||Date.now(),mk=opt.uid||uid,by=opt.by||'شاشة المهندس';
  var o=P.own?JSON.parse(JSON.stringify(P.own)):{id:mk('cj'),farmId:P.farm.id,date:P.date,src:'eng'};
  var fw=n(v.fw),ew=n(v.ew),acts=(v.acts||[]).slice();
  o.farmId=P.farm.id;o.date=P.date;o.acts=acts;o.task=acts.join(' + ')||'نظافة';
  o.farmWorkers=fw;o.extWorkers=ew;o.totalWorkers=fw+ew;
  o.team=ew>0?[{type:'عامل نظافة',count:ew,costPer:0}]:[];o.totalCost=0;o.note=s(v.note).trim();
  if(n(v.wash)>0)o.plasticWash=n(v.wash);else delete o.plasticWash;
  o.src='eng';o._ts=now;o._by=by;
  var paths={};paths['cleaningJobs/'+o.id]=o;return {paths:paths,row:o};
}
function cleanText(P,v){
  var L=['نظافة '+P.farm.name+' '+dmy(P.date)];
  L.push('عمال المزرعة '+fmt(n(v.fw))+'، عمال خارجية '+fmt(n(v.ew))+'، الإجمالي '+fmt(n(v.fw)+n(v.ew)));
  if((v.acts||[]).length)L.push('اللي اتعمل: '+v.acts.join('، '));
  if(n(v.wash)>0||P.washBefore>0)L.push('غسيل بلاستيك النهارده: '+washTxt(n(v.wash))+' · الإجمالي: '+washTxt((P.washBefore||0)+n(v.wash)));
  if(!blank(v.note))L.push('ملاحظات: '+String(v.note).trim());
  return L.join('\n');
}

/* ===== تقرير الصورة اليومي (بيتبعت على تليجرام مع البيان) ===== */
/* دليل Ross 308 نفس اللي في البرنامج الكبير: الوزن (جم) والعلف اليومي (جم/طائر) حسب العمر */
var REF_W=[42,62,81,102,125,151,181,213,249,288,330,376,425,477,533,592,655,720,789,860,935,1012,1092,1174,1258,1345,1434,1524,1616,1710,1805,1901,1999,2097,2196,2296,2396,2496,2597,2697,2798,2898,2998,3097,3197,3295,3393,3490,3586,3681,3776,3869,3961,4052,4142,4230,4318];
var REF_F=[0,12,16,20,24,27,31,35,39,44,48,52,57,62,67,72,77,83,88,94,100,105,111,117,122,128,134,139,145,150,156,161,166,171,176,180,185,189,193,197,201,204,207,211,213,216,219,221,223,225,227,229,230,231,233,233,234];
var REF_FC=[0,12,28,48,72,100,131,166,206,249,297,349,406,468,535,608,685,768,856,950,1050,1155,1266,1383,1505,1633,1767,1907,2051,2202,2357,2518,2684,2855,3031,3211,3396,3584,3777,3974,4175,4379,4586,4797,5010,5226,5445,5666,5890,6115,6342,6571,6801,7032,7265,7498,7733];
function refFC(a){return a>=1&&a<REF_FC.length?REF_FC[a]:0;}
function refW(a){return a>=0&&a<REF_W.length?REF_W[a]:0;}
function refF(a){return a>=1&&a<REF_F.length?REF_F[a]:0;}
function reportData(D,nDays){
  nDays=nDays||7;
  var cyc=D.cyc,data=D.data||{};
  var daily=(data.daily||[]).filter(function(r){return r&&r._del==null&&r.cycleId===cyc.id&&r.date&&r.date<=D.date;});
  var sales=(data.sales||[]).filter(function(r){return r&&r._del==null&&r.cycleId===cyc.id;});
  var placed=placedTotal(cyc);
  var dates={};daily.forEach(function(r){dates[r.date]=1;});
  var all=Object.keys(dates).sort();
  var cum=0,days=[];
  all.forEach(function(d){
    var rs=daily.filter(function(r){return r.date===d;});
    var hr=rs.filter(function(r){return r.houseId!==FARM;});
    var fr=rs.filter(function(r){return r.houseId===FARM;}).sort(function(a,b){
      var sa=(a.shift==='s1'?2:0)+(a.closed?1:0),sb=(b.shift==='s1'?2:0)+(b.closed?1:0);return sb-sa||(b._ts||0)-(a._ts||0);})[0]||{};
    /* النافق والفرز من صفوف العنابر؛ صف المزرعة يتحسب بس لو العنابر مفيهاش (زي البرنامج الكبير) */
    var frs=rs.filter(function(r){return r.houseId===FARM&&r.shift==='s1';});
    var dead=sum(hr,function(r){return r.dead;}),cul=sum(hr,function(r){return r.culls;});
    if(!dead)dead=sum(frs,function(r){return r.dead;});
    if(!cul)cul=sum(frs,function(r){return r.culls;});
    var soldBefore=sum(sales.filter(function(x){return x.date<d;}),function(x){return x.count;});
    var start=placed-cum-soldBefore;
    cum+=dead+cul;
    var now=start-dead-cul;
    var feed=sum(hr,function(r){return r.feed;});
    var ws=hr.filter(function(r){return Number(r.weight)>0;});
    var w=ws.length?Math.round(sum(ws,function(r){return r.weight;})/ws.length):(Number(fr.weight)||0);
    var age=ageOn(cyc,d);
    days.push({date:d,age:age,dead:dead,cul:cul,loss:dead+cul,start:start,now:now,
      pct:start>0?(dead+cul)/start*100:0,cumPct:placed>0?cum/placed*100:0,cum:cum,
      feed:feed,gpb:now>0?feed*1000/now:0,w:w,refW:refW(age),refF:refF(age),
      tHi:num(fr.tempHi),tLo:num(fr.tempLo),hum:num(fr.humidity),feedRem:num(fr.feedRem),gasRem:num(fr.gasRem),
      dr:n(fr.drinkers),workers:num(fr.workers),vac:num(fr.vacation),notes:fr.notes||''});
  });
  /* السقوة = 1000 لتر: مية الطائر (سم) = السقوات × 1000 × 1000 ÷ الموجود. والتراكمي من عمر يوم لحد اليوم */
  var cDr=0,cMl=0,cG=0;
  days.forEach(function(d){
    if(d.age>=1){cDr+=d.dr;}
    d.cumDr=cDr;d.waterL=d.dr*1000;d.ml=d.now>0?d.waterL*1000/d.now:0;
    if(d.age>=1)cMl+=d.ml;d.cumMl=cMl;
    cG+=d.gpb;d.feedCumG=cG;d.refFC=refFC(d.age);
    d.wf=d.feed>0?d.waterL/d.feed:0;
  });
  var allDays=days.slice();
  var t=days[days.length-1]||null;
  var A=[];
  if(t){
    var red=t.age<=7?0.2:0.12,amb=t.age<=7?0.12:0.07;
    if(t.pct>=red)A.push({lv:'bad',m:'النفوق النهارده '+fmt(t.loss)+' ('+t.pct.toFixed(2)+'%)، أعلى من الطبيعي للعمر ده.'});
    else if(t.pct>=amb)A.push({lv:'warn',m:'النفوق النهارده '+fmt(t.loss)+' ('+t.pct.toFixed(2)+'%)، على الحد. تابعه بكره.'});
    var L=days.slice(-4).map(function(x){return x.loss;});
    if(L.length===4&&L[1]>L[0]&&L[2]>L[1]&&L[3]>L[2])A.push({lv:'bad',m:'النفوق بيزيد 3 أيام ورا بعض: '+L.join(' ← ')+'. افحص عينة من النافق.'});
    if(t.w>0&&t.refW>0){var wp=t.w/t.refW*100;
      if(wp<90)A.push({lv:'bad',m:'الوزن '+fmt(t.w)+' جم = '+Math.round(wp)+'% من الدليل ('+fmt(t.refW)+' جم).'});
      else if(wp<95)A.push({lv:'warn',m:'الوزن '+fmt(t.w)+' جم = '+Math.round(wp)+'% من الدليل ('+fmt(t.refW)+' جم).'});}
    if(t.feed>0&&t.refF>0&&t.gpb<t.refF*0.75)A.push({lv:'warn',m:'العلف '+fmt(t.gpb)+' جم/طائر، أقل من الدليل ('+fmt(t.refF)+' جم).'});
    if(t.hum!=null&&t.hum>0&&t.hum<40)A.push({lv:'warn',m:'الرطوبة '+fmt(t.hum)+'% واطية (المطلوب 50–70%).'});
    if(t.hum!=null&&t.hum>75)A.push({lv:'warn',m:'الرطوبة '+fmt(t.hum)+'% عالية (المطلوب 50–70%).'});
    if(t.tHi!=null&&t.tLo!=null&&t.tHi>0&&t.tLo>0&&t.tHi-t.tLo>6)A.push({lv:'warn',m:'فرق الحرارة '+fmt(t.tLo)+'–'+fmt(t.tHi)+' كبير.'});
    if(t.feedRem!=null&&t.feed>0&&t.feedRem/t.feed<2)A.push({lv:'bad',m:'العلف المتبقي '+fmt(t.feedRem)+' كجم، يكفي أقل من يومين.'});
  }
  var st=A.some(function(a){return a.lv==='bad';})?'bad':A.length?'warn':'ok';
  var meds=(data.medMoves||[]).filter(function(m){return m&&m._del==null&&m.cycleId===cyc.id&&m.date<=D.date;})
    .sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:(a.ord||0)-(b.ord||0);});
  return {farm:D.farm.name||'',date:D.date,age:D.age,placed:placed,breed:cyc.breed||'',code:cyc.code||'',
    days:days.slice(-nDays),allDays:allDays,today:t,alerts:A,status:st,meds:meds};
}
/* رسم التقرير على canvas (في المتصفح بس) */
function drawReport(rep,cv,font){
  font=font||'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif';
  var W=1080,P=36,rowH=58,days=rep.days,t=rep.today||{};
  var nA=Math.max(rep.alerts.length,1);
  var H=150+150+60+rowH*(days.length+1)+40+56+nA*48+70;
  cv.width=W;cv.height=H;
  var x=cv.getContext('2d');x.direction='rtl';x.textBaseline='middle';
  var NAVY='#10294d',GOLD='#c9a24a',GREEN='#1f7a57',CREAM='#f7f2e8',INK='#1c2333',RED='#c0262d',AMB='#d98b0b',OK='#1e9a4f';
  function f(sz,b){x.font=(b?'700 ':'400 ')+sz+'px '+font;}
  function txt(s,px,py,al,col){x.fillStyle=col||INK;x.textAlign=al||'right';x.fillText(String(s),px,py);}
  function rr(px,py,w,h,r,fill){x.beginPath();x.moveTo(px+r,py);x.arcTo(px+w,py,px+w,py+h,r);x.arcTo(px+w,py+h,px,py+h,r);x.arcTo(px,py+h,px,py,r);x.arcTo(px,py,px+w,py,r);x.closePath();x.fillStyle=fill;x.fill();}
  x.fillStyle='#ffffff';x.fillRect(0,0,W,H);
  rr(P,P-12,W-2*P,118,16,NAVY);x.fillStyle=GOLD;x.fillRect(P+12,P+100,W-2*P-24,4);
  f(40,1);txt('تقرير '+rep.farm,W-P-24,P+28,'right','#fff');
  f(26,0);txt(dmy(rep.date)+' · عمر '+rep.age+' يوم · تسكين '+fmt(rep.placed),W-P-24,P+76,'right','#d8e1ef');
  var stc=rep.status==='bad'?RED:rep.status==='warn'?AMB:OK,stt=rep.status==='bad'?'محتاج تدخل':rep.status==='warn'?'محتاج متابعة':'تمام';
  rr(P+24,P+22,190,56,28,stc);f(26,1);txt(stt,P+119,P+50,'center','#fff');
  var y=P+130,kw=(W-2*P-3*16)/4;
  var K=[['الموجود',fmt(t.now),INK],['نافق + فرز',fmt(t.loss)+' ('+(t.pct||0).toFixed(2)+'%)',(t.pct>=(t.age<=7?0.2:0.12))?RED:(t.pct>=(t.age<=7?0.12:0.07))?AMB:OK],
    ['النفوق التراكمي',(t.cumPct||0).toFixed(2)+'%',INK],['الوزن / الدليل',(t.w?fmt(t.w):'-')+' / '+fmt(t.refW),t.w&&t.refW?(t.w/t.refW<0.9?RED:t.w/t.refW<0.95?AMB:OK):INK]];
  K.forEach(function(k,i){var px=W-P-(i+1)*kw-i*16;rr(px,y,kw,120,14,CREAM);f(24,1);txt(k[0],px+kw-18,y+34,'right',NAVY);f(34,1);txt(k[1],px+kw-18,y+84,'right',k[2]);});
  y+=150;
  f(28,1);rr(P,y,W-2*P,48,10,NAVY);txt('آخر '+days.length+' أيام',W-P-18,y+24,'right','#fff');y+=60;
  var cols=[['التاريخ',110],['عمر',62],['نافق',80],['فرز',66],['%',92],['تراكمي',100],['علف كجم',110],['جم/طائر',100],['الوزن',86],['الدليل',86],['رطوبة',85]];
  var tw=cols.reduce(function(a,c){return a+c[1];},0),sc=(W-2*P)/tw;
  rr(P,y,W-2*P,rowH,8,GREEN);var cx=W-P;f(23,1);
  cols.forEach(function(c){var w=c[1]*sc;txt(c[0],cx-w/2,y+rowH/2,'center','#fff');cx-=w;});y+=rowH;
  days.forEach(function(d,i){
    if(i%2)rr(P,y,W-2*P,rowH,0,'#fbf7ee');
    var isT=i===days.length-1;if(isT)rr(P,y,W-2*P,rowH,0,'#efe7d6');
    var pc=d.pct>=(d.age<=7?0.2:0.12)?RED:d.pct>=(d.age<=7?0.12:0.07)?AMB:OK;
    var wc=d.w&&d.refW?(d.w/d.refW<0.9?RED:d.w/d.refW<0.95?AMB:INK):INK;
    var hc=d.hum!=null&&(d.hum<40||d.hum>75)?AMB:INK;
    var v=[[dmy(d.date).replace(/\/\d{4}$/,''),INK],[d.age,INK],[fmt(d.dead),INK],[fmt(d.cul),INK],[d.pct.toFixed(2)+'%',pc],[d.cumPct.toFixed(2)+'%',INK],
      [fmt(d.feed),INK],[d.feed?fmt(d.gpb):'-',INK],[d.w?fmt(d.w):'-',wc],[fmt(d.refW),'#5b6680'],[d.hum!=null?fmt(d.hum)+'%':'-',hc]];
    cx=W-P;f(24,isT);
    cols.forEach(function(c,j){var w=c[1]*sc;txt(v[j][0],cx-w/2,y+rowH/2,'center',v[j][1]);cx-=w;});
    x.fillStyle='#d6dcea';x.fillRect(P,y+rowH-1,W-2*P,1);y+=rowH;
  });
  y+=40;f(28,1);rr(P,y,W-2*P,48,10,NAVY);txt('ملاحظات',W-P-18,y+24,'right','#fff');y+=56;
  var al=rep.alerts.length?rep.alerts:[{lv:'ok',m:'مفيش حاجة غريبة في أرقام النهارده.'}];
  al.forEach(function(a){var c=a.lv==='bad'?RED:a.lv==='warn'?AMB:OK;
    x.fillStyle=c;x.beginPath();x.arc(W-P-16,y+24,8,0,Math.PI*2);x.fill();
    f(25,0);var s=a.m;while(x.measureText(s).width>W-2*P-50&&s.length>10)s=s.slice(0,-2);if(s!==a.m)s+='…';
    txt(s,W-P-36,y+24,'right',INK);y+=48;});
  f(20,0);txt('br-mas · الدليل Ross 308 · العلف = المصروف في اليوم ÷ الموجود',W/2,H-30,'center','#8a93a8');
  return cv;
}

/* ===== تقرير PDF مفصّل: صفحات canvas بتتحط صور في PDF (العربي بيترسم صح من المتصفح) ===== */
function drawPdfPages(rep,mkCanvas,font){
  font=font||'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif';
  var W=1240,H=1754,M=56,pages=[],cv,x,y;
  var NAVY='#10294d',GOLD='#c9a24a',GREEN='#1f7a57',CREAM='#f7f2e8',INK='#1c2333',RED='#c0262d',AMB='#d98b0b',OK='#1e9a4f',MUTE='#5b6680';
  function f(sz,b){x.font=(b?'700 ':'400 ')+sz+'px '+font;}
  function txt(s,px,py,al,col){x.fillStyle=col||INK;x.textAlign=al||'right';x.fillText(String(s),px,py);}
  function rr(px,py,w,h,r,fill){x.beginPath();x.moveTo(px+r,py);x.arcTo(px+w,py,px+w,py+h,r);x.arcTo(px+w,py+h,px,py+h,r);x.arcTo(px,py+h,px,py,r);x.arcTo(px,py,px+w,py,r);x.closePath();x.fillStyle=fill;x.fill();}
  function fit(s,w){s=String(s);if(x.measureText(s).width<=w)return s;while(s.length>2&&x.measureText(s+'…').width>w)s=s.slice(0,-1);return s+'…';}
  function newPage(){
    cv=mkCanvas();cv.width=W;cv.height=H;x=cv.getContext('2d');x.direction='rtl';x.textBaseline='middle';
    x.fillStyle='#fff';x.fillRect(0,0,W,H);pages.push(cv);
    if(pages.length===1){
      rr(M,M,W-2*M,132,16,NAVY);x.fillStyle=GOLD;x.fillRect(M+14,M+120,W-2*M-28,4);
      f(42,1);txt('تقرير '+rep.farm,W-M-26,M+42,'right','#fff');
      f(25,0);txt(dmy(rep.date)+' · عمر '+rep.age+' يوم · '+(rep.breed||'')+' · تسكين '+fmt(rep.placed),W-M-26,M+90,'right','#d8e1ef');
      var stc=rep.status==='bad'?RED:rep.status==='warn'?AMB:OK,stt=rep.status==='bad'?'محتاج تدخل':rep.status==='warn'?'محتاج متابعة':'تمام';
      rr(M+26,M+36,200,58,29,stc);f(26,1);txt(stt,M+126,M+65,'center','#fff');
      y=M+156;
    }else{
      f(22,1);txt(rep.farm+' · '+dmy(rep.date),W-M,M+10,'right',NAVY);x.fillStyle=GOLD;x.fillRect(M,M+30,W-2*M,3);y=M+50;
    }
  }
  function need(h){if(y+h>H-M-40){newPage();return true;}return false;}
  function title(s){need(110);f(27,1);rr(M,y,W-2*M,50,10,NAVY);txt(s,W-M-18,y+25,'right','#fff');y+=62;}
  function table(cols,rows,opt){
    opt=opt||{};var rh=opt.rh||46,tw=cols.reduce(function(a,c){return a+c[1];},0),sc=(W-2*M)/tw;
    function head(){rr(M,y,W-2*M,rh+6,8,GREEN);var cx=W-M;f(opt.hs||21,1);
      cols.forEach(function(c){var w=c[1]*sc;txt(fit(c[0],w-8),cx-w/2,y+(rh+6)/2,'center','#fff');cx-=w;});y+=rh+6;}
    need(rh*3);head();
    rows.forEach(function(r,i){
      if(need(rh))head();
      if(r.hl)rr(M,y,W-2*M,rh,0,'#efe7d6');else if(i%2)rr(M,y,W-2*M,rh,0,'#fbf7ee');
      var cx=W-M;f(opt.fs||21,!!r.hl);
      cols.forEach(function(c,j){var w=c[1]*sc,v=r.c[j],col=INK;
        if(v&&typeof v==='object'){col=v.col||INK;v=v.v;}
        txt(fit(v==null?'':v,w-8),c[2]==='r'?cx-8:cx-w/2,y+rh/2,c[2]==='r'?'right':'center',col);cx-=w;});
      x.fillStyle='#d6dcea';x.fillRect(M,y+rh-1,W-2*M,1);y+=rh;
    });
    y+=26;
  }
  function kpis(K){
    need(140);var kw=(W-2*M-(K.length-1)*14)/K.length;
    K.forEach(function(k,i){var px=W-M-(i+1)*kw-i*14;rr(px,y,kw,116,14,i===0?NAVY:CREAM);
      f(21,1);txt(k[0],px+kw-16,y+32,'right',i===0?'#d8e1ef':NAVY);f(30,1);txt(fit(k[1],kw-24),px+kw-16,y+80,'right',i===0?'#fff':(k[2]||INK));});
    y+=140;
  }
  function lines(L){L.forEach(function(a){need(46);var c=a.lv==='bad'?RED:a.lv==='warn'?AMB:OK;
    x.fillStyle=c;x.beginPath();x.arc(W-M-14,y+22,8,0,Math.PI*2);x.fill();f(23,0);txt(fit(a.m,W-2*M-44),W-M-34,y+22,'right',INK);y+=46;});y+=16;}
  var t=rep.today||{},ds=rep.allDays;
  var pcol=function(d){return d.pct>=(d.age<=7?0.2:0.12)?RED:d.pct>=(d.age<=7?0.12:0.07)?AMB:OK;};
  var wcol=function(d){return d.w&&d.refW?(d.w/d.refW<0.9?RED:d.w/d.refW<0.95?AMB:OK):INK;};
  newPage();
  kpis([['الموجود',fmt(t.now)],['نافق + إعدام النهارده',fmt(t.loss)+' ('+(t.pct||0).toFixed(2)+'%)',pcol(t)],['النفوق التراكمي',fmt(t.cum)+' ('+(t.cumPct||0).toFixed(2)+'%)'],
    ['الوزن / الدليل',(t.w?fmt(t.w):'-')+' / '+fmt(t.refW),wcol(t)],['مية الطائر النهارده',(t.ml?fmt(t.ml):'-')+' سم']]);
  title('ملاحظات وتنبيهات');
  lines(rep.alerts.length?rep.alerts:[{lv:'ok',m:'مفيش حاجة غريبة في أرقام النهارده.'}]);
  title('النفوق والعلف والوزن من أول الدورة');
  table([['التاريخ',85],['عمر',50],['نافق',70],['إعدام',70],['الإجمالي',80],['% اليوم',85],['تراكمي',90],['علف كجم',95],['جم/طائر',85],['علف تراكمي',110],['الدليل',80],['الوزن',75],['الدليل',75],['% الدليل',90]],
    ds.map(function(d,i){return {hl:i===ds.length-1,c:[dmy(d.date).replace(/\/\d{4}$/,''),d.age,fmt(d.dead),fmt(d.cul),fmt(d.loss),{v:d.pct.toFixed(2)+'%',col:pcol(d)},d.cumPct.toFixed(2)+'%',
      fmt(d.feed),d.feed?fmt(d.gpb):'-',fmt(d.feedCumG),d.refFC?fmt(d.refFC):'-',{v:d.w?fmt(d.w):'-',col:wcol(d)},fmt(d.refW),d.w&&d.refW?{v:Math.round(d.w/d.refW*100)+'%',col:wcol(d)}:'-']};}),{fs:20,hs:18});
  title('المية والجو');
  table([['التاريخ',95],['عمر',55],['السقوات',85],['إجمالي السقوات',130],['مية الطائر سم',110],['إجمالي المية سم',120],['مية : علف',90],['أقل حرارة',95],['أعلى حرارة',95],['الرطوبة',85]],
    ds.map(function(d,i){var hc=d.hum!=null&&d.hum>0&&(d.hum<40||d.hum>75)?AMB:INK;
      return {hl:i===ds.length-1,c:[dmy(d.date).replace(/\/\d{4}$/,''),d.age,d.dr?fmt(d.dr):'-',fmt(d.cumDr),d.ml?fmt(d.ml):'-',fmt(d.cumMl),d.wf?d.wf.toFixed(1):'-',
        d.tLo!=null&&d.tLo>0?fmt(d.tLo):'-',d.tHi!=null&&d.tHi>0?fmt(d.tHi):'-',{v:d.hum!=null&&d.hum>0?fmt(d.hum)+'%':'-',col:hc}]};}),{fs:20,hs:18});
  need(60);f(19,0);txt('السقوة = 1000 لتر. مية الطائر = السقوات × 1000 لتر ÷ الموجود (بالسم). الإجمالي من عمر يوم لحد النهارده.',W-M,y,'right',MUTE);y+=44;
  title('باقي بيانات النهارده');
  table([['البند',300,'r'],['النهارده',300,'r'],['البند',300,'r'],['النهارده',300,'r']],[
    {c:['العلف المتبقي',t.feedRem!=null?fmt(t.feedRem)+' كجم':'-','الجاز المتبقي',t.gasRem!=null?fmt(t.gasRem)+' لتر':'-']},
    {c:['السقوات',fmt(t.dr)+' (إجمالي '+fmt(t.cumDr)+')','العمال / أجازات',(t.workers!=null?fmt(t.workers):'-')+' / '+(t.vac!=null?fmt(t.vac):'-')]},
    {c:['الموجود أول اليوم',fmt(t.start),'ملاحظات',t.notes||'-']}],{fs:21});
  if(rep.meds.length){
    title('التحصينات والأدوية في الدورة');
    table([['التاريخ',110],['عمر',60],['النوع',90],['الصنف',420,'r'],['الكمية / الجرعة',320,'r']],
      rep.meds.map(function(m){var a=m.date===rep.date;
        return {hl:a,c:[dmy(m.date).replace(/\/\d{4}$/,''),m.age!=null?m.age:'',m.kind==='vaccine'?'تحصين':'دوا',m.item||'',
          (function(){var nt=m.note&&m.note!=='من شاشة المهندس'?m.note:'';return (m.qty?fmt(m.qty)+(m.unit?' '+m.unit:''):'')+(nt?(m.qty?' · ':'')+nt:'');})()]};}),{fs:19});
  }
  pages.forEach(function(p,i){var c=p.getContext('2d');c.font='400 18px '+font;c.fillStyle='#8a93a8';c.textAlign='center';
    c.fillText('br-mas · الدليل Ross 308 · صفحة '+(i+1)+' من '+pages.length,W/2,H-30);});
  return pages;
}
/* PDF صغير من صور JPEG (صفحة A4 لكل صورة) */
function pdfFromJpegs(imgs){
  var enc=function(s){var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i)&255;return a;};
  var parts=[],len=0,offs=[];
  var push=function(b){if(typeof b==='string')b=enc(b);parts.push(b);len+=b.length;};
  var obj=function(id,body,stream){offs[id]=len;push(id+' 0 obj\n'+body);if(stream){push('\nstream\n');push(stream);push('\nendstream');}push('\nendobj\n');};
  var n=imgs.length,PW=595.28,PH=841.89;
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  var kids=[];for(var i=0;i<n;i++)kids.push((3+i*3)+' 0 R');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+n+' >>');
  imgs.forEach(function(im,i){
    var pid=3+i*3,cid=pid+1,iid=pid+2;
    var c='q '+PW+' 0 0 '+PH+' 0 0 cm /Im'+i+' Do Q';
    obj(pid,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PW+' '+PH+'] /Resources << /XObject << /Im'+i+' '+iid+' 0 R >> >> /Contents '+cid+' 0 R >>');
    obj(cid,'<< /Length '+c.length+' >>',enc(c));
    obj(iid,'<< /Type /XObject /Subtype /Image /Width '+im.w+' /Height '+im.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.data.length+' >>',im.data);
  });
  var total=3+n*3,xref=len,X='xref\n0 '+total+'\n0000000000 65535 f \n';
  for(var k=1;k<total;k++)X+=('0000000000'+offs[k]).slice(-10)+' 00000 n \n';
  push(X+'trailer\n<< /Size '+total+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF');
  var out=new Uint8Array(len),p=0;parts.forEach(function(b){out.set(b,p);p+=b.length;});
  return out;
}
function reportCaption(rep){
  var t=rep.today||{};
  var head=(rep.status==='bad'?'🔴':rep.status==='warn'?'🟡':'🟢')+' تقرير '+rep.farm+' '+dmy(rep.date)+' عمر '+rep.age;
  var top=rep.alerts.filter(function(a){return a.lv==='bad';}).concat(rep.alerts.filter(function(a){return a.lv!=='bad';})).slice(0,2).map(function(a){return '• '+a.m;});
  return [head].concat(top).join('\n').slice(0,1000);
}
return {drawPdfPages:drawPdfPages,pdfFromJpegs:pdfFromJpegs,refFC:refFC,reportData:reportData,drawReport:drawReport,reportCaption:reportCaption,refW:refW,refF:refF,n:n,num:num,fmt:fmt,uid:uid,todayCairo:todayCairo,addDays:addDays,dayName:dayName,dmy:dmy,ageOn:ageOn,placedTotal:placedTotal,
  fuelTank:fuelTank,gasFromCm:gasFromCm,cmOk:cmOk,prepare:prepare,initialValues:initialValues,compute:compute,validate:validate,blockers:blockers,warnings:warnings,
  buildWrites:buildWrites,applyWrites:applyWrites,sheetText:sheetText,
  UNITS:UNITS,medToday:medToday,medCarry:medCarry,washTxt:washTxt,changesText:changesText,medNames:medNames,lastUnit:lastUnit,drugCalc:drugCalc,medValidate:medValidate,medWrites:medWrites,medText:medText,
  cleanActs:cleanActs,cleanPrep:cleanPrep,cleanValidate:cleanValidate,cleanWrite:cleanWrite,cleanText:cleanText};
});
