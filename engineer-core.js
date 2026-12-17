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
  var others=mToday.filter(function(m){return !ownFeedIn||m.id!==ownFeedIn.id;});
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
    feedInOthers:net(others),feedInOthersGross:gross(others),ownFeedIn:ownFeedIn,
    defaultMode:(farmRow&&farmRow.feedMode)||(prevFarm&&prevFarm.feedMode)||(age<14?'bags':'stock'),
    defaultBagKg:(farmRow&&Number(farmRow.bagKg))||(prevFarm&&Number(prevFarm.bagKg))||50,
    prevGasRem:prevGasRem,prevGasCum:prevGasCum,prevGasDate:prevGasDate,gasLog:gasLog};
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
  v.frem='';
  if(fr&&fr.feedRemSrc==='count'&&fr.feedRem!=null)v.frem=s(fr.feedRem);
  else if(fr&&v.mode!=='bags'){
    /* يوم متسجل من البرنامج الكبير من غير متبقي: نحسبه من الحسابات عشان التعديل ما يغيّرش الاستهلاك */
    var fedToday=D.houses.reduce(function(a,h){return a+(h.row?Number(h.row.feed)||0:0);},0);
    v.frem=s(Math.round(D.prevRem+D.feedInOthers+(D.ownFeedIn?Number(D.ownFeedIn.qty)||0:0)-fedToday));
  }
  if(fr){
    v.gin=fr.gasIn!=null?s(fr.gasIn):(Number(fr.gasCum)>0&&D.prevGasCum&&Number(fr.gasCum)>D.prevGasCum?s(Number(fr.gasCum)-D.prevGasCum):'');
    v.grem=fr.gasRem!=null&&fr.gasRem!==''&&(Number(fr.gasRem)>0||Number(fr.gasCum)>0)?s(fr.gasRem):'';
    v.temp=Number(fr.temp)?s(fr.temp):'';v.thi=Number(fr.tempHi)?s(fr.tempHi):'';v.tlo=Number(fr.tempLo)?s(fr.tempLo):'';
    v.hum=Number(fr.humidity)?s(fr.humidity):'';v.tout=fr.tempOut!=null?s(fr.tempOut):'';
    v.w1=s(fr.water1);v.w2=s(fr.water2);v.wat=Number(fr.water)?s(fr.water):'';
    v.workers=s(fr.workers);v.vac=s(fr.vacation);v.drink=s(fr.drinkers);v.note=s(fr.notes);
  }else{
    var any=D.anyFarmRow;
    v.gin='';v.grem='';v.temp='';v.thi='';v.tlo='';v.hum='';v.tout='';v.w1='';v.w2='';
    v.wat=any&&Number(any.water)?s(any.water):'';
    /* العمال والسقايات نادرًا ما بيتغيروا: نبدأ برقم امبارح */
    v.workers=pf.workers!=null&&pf.workers!==''?s(pf.workers):'';v.vac='0';v.drink=pf.drinkers!=null&&pf.drinkers!==''?s(pf.drinkers):'';v.note='';
  }
  return v;
}
function compute(D,v){
  var mode=v.mode==='bags'?'bags':'stock';
  var bagKg=n(v.bagKg)||50;
  var feedInToday=D.feedInOthers+n(v.fin);
  var alive=D.houses.map(function(h){return Math.max(h.aliveStart,0);});
  var sumAlive=alive.reduce(function(a,b){return a+b;},0)||1;
  var used,rem,feeds;
  if(mode==='stock'){
    rem=num(v.frem);
    used=rem==null?0:D.prevRem+feedInToday-rem;
    feeds=alive.map(function(a){return used*a/sumAlive;});
    if(rem==null)rem=D.prevRem+feedInToday;
  }else{
    feeds=D.houses.map(function(h){return n(v[h.id+'_bags'])*bagKg;});
    used=feeds.reduce(function(a,b){return a+b;},0);
    rem=D.prevRem+feedInToday-used;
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
  return {mode:mode,bagKg:bagKg,feedInToday:feedInToday,used:used,rem:rem,prevRem:D.prevRem,prevRemSrc:D.prevRemSrc,
    rows:rows,tot:tot,gpbAll:used/Math.max(tot.now,1)*1000,avgW:ws.length?Math.round(sum(ws,function(x){return x.w;})/ws.length):0,
    feedInCum:D.feedInBefore+D.feedInOthersGross+n(v.fin),usedCum:D.usedBefore+used,days:used>0?rem/used:0,
    gin:gin,grem:grem,prevGasRem:D.prevGasRem,gasUsed:grem==null?0:D.prevGasRem+gin-grem,gasHouses:tot.gas,
    gasDays:gasDays(D),gasWeek:gasWeek(D,grem==null?null:D.prevGasRem+gin-grem)};
}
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
  if(v.mode==='bags'&&D.houses.every(function(h){return blank(v[h.id+'_bags']);}))out.push({id:D.houses[0]?D.houses[0].id+'_bags':'bagKg',m:'اكتب العلف بالشكاير'});
  return out;
}
/* حاجات غريبة: الحفظ يحتاج تأكيد مرة تانية */
function blockers(D,r){
  if(r.mode==='stock'&&r.used<0)return 'استهلاك العلف طالع بالسالب ('+fmt(r.used)+' كجم). راجع المتبقي والوارد.';
  var hi=r.rows.find(function(x){return x.pct>1;});
  if(hi)return 'نافق '+hi.name+' '+fmt(hi.dead)+' ('+hi.pct.toFixed(1)+'%)، رقم عالي جدا. اتأكد منه.';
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
  f.water=n(v.wat);f.water1=s(v.w1);f.water2=s(v.w2);f.notes=s(v.note);
  f.feedRem=Math.round(r.rem);f.feedRemSrc=r.mode==='stock'?'count':'calc';f.feedMode=r.mode;
  setOpt(f,'bagKg',r.mode==='bags'?r.bagKg:null);
  setOpt(f,'tempOut',num(v.tout));
  var fin=n(v.fin),own=D.ownFeedIn;
  if(fin>0){
    var m=own?JSON.parse(JSON.stringify(own)):{id:mk('fm'),type:'in',cycleId:cyc.id,farmId:fid,date:D.date,other:null};
    m.qty=fin;m.farmId=fid;m.note=m.note||'وارد من شاشة المهندس';m._ts=now;m._by=by;
    paths['feedMoves/'+m.id]=m;rows.feedMoves.push(m);f.engFeedInId=m.id;
  }else{
    if(own){var d={id:own.id,_del:now,_ts:now,farmId:fid};paths['feedMoves/'+own.id]=d;rows.feedMoves.push(d);}
    delete f.engFeedInId;
  }
  f._ts=now;f._by=by;
  paths['daily/'+f.id]=f;rows.daily.push(f);
  return {paths:paths,rows:rows,result:r};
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
  L.push('العلف: وارد النهارده '+fmt(r.feedInToday)+'، استهلاك '+fmt(r.used)+'، المتبقي '+fmt(r.rem)+' كجم'+(r.days?' (يكفي '+r.days.toFixed(1)+' يوم)':''));
  if(r.grem!=null){
    L.push('الجاز: وارد '+fmt(r.gin)+'، استهلاك '+fmt(r.gasUsed)+' لتر'+(r.gasDays>1?' (عن '+r.gasDays+' أيام من '+dmy(D.prevGasDate)+')':'')+'، المتبقي '+fmt(r.grem)+' لتر');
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
function cleanPrep(farm,jobs,date){
  var mine=(jobs||[]).filter(function(j){return j&&j._del==null&&j.farmId===farm.id&&j.date===date;});
  var own=mine.filter(function(j){return j.src==='eng';}).sort(function(a,b){return (b._ts||0)-(a._ts||0);})[0]||null;
  var v=own?{fw:s(own.farmWorkers),ew:s(own.extWorkers),acts:(own.acts||[]).slice(),note:s(own.note)}:{fw:'',ew:'',acts:[],note:''};
  return {farm:farm,date:date,own:own,others:mine.filter(function(j){return j!==own;}),v:v,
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
  o.src='eng';o._ts=now;o._by=by;
  var paths={};paths['cleaningJobs/'+o.id]=o;return {paths:paths,row:o};
}
function cleanText(P,v){
  var L=['نظافة '+P.farm.name+' '+dmy(P.date)];
  L.push('عمال المزرعة '+fmt(n(v.fw))+'، عمال خارجية '+fmt(n(v.ew))+'، الإجمالي '+fmt(n(v.fw)+n(v.ew)));
  if((v.acts||[]).length)L.push('اللي اتعمل: '+v.acts.join('، '));
  if(!blank(v.note))L.push('ملاحظات: '+String(v.note).trim());
  return L.join('\n');
}
return {n:n,num:num,fmt:fmt,uid:uid,todayCairo:todayCairo,addDays:addDays,dayName:dayName,dmy:dmy,ageOn:ageOn,placedTotal:placedTotal,
  prepare:prepare,initialValues:initialValues,compute:compute,validate:validate,blockers:blockers,warnings:warnings,
  buildWrites:buildWrites,applyWrites:applyWrites,sheetText:sheetText,
  UNITS:UNITS,medToday:medToday,medNames:medNames,lastUnit:lastUnit,drugCalc:drugCalc,medValidate:medValidate,medWrites:medWrites,medText:medText,
  cleanActs:cleanActs,cleanPrep:cleanPrep,cleanValidate:cleanValidate,cleanWrite:cleanWrite,cleanText:cleanText};
});
