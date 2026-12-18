/* eng-notify.js — بيان اليوم على تليجرام من البرنامج الكبير (نفس اللي بتبعته شاشة المهندس).
   بيقرا إعدادات التليجرام من erp2/notify/telegram، ويبني البيان بـ EngCore من نفس صفوف br-mas،
   ويبعت: البيان كتابة، وبعده صورة التقرير، وبعدها الـPDF المفصّل. */
(function(root){
'use strict';
function cleanTok(t){return String(t||'').replace(/\s+/g,'').replace(/^https?:\/\/api\.telegram\.org\//i,'').replace(/^bot/i,'').replace(/\/.*$/,'');}
function tgUrl(t,m){return 'https://api.telegram.org/bot'+cleanTok(t)+'/'+m;}
function ok(r){return r.json().then(function(j){if(!j.ok)throw new Error(j.description||'telegram');return j;});}
function tgSend(tg,text){var b=new URLSearchParams();b.set('chat_id',tg.chatId);b.set('text',text);
  return fetch(tgUrl(tg.token,'sendMessage'),{method:'POST',body:b}).then(ok);}
function tgFile(tg,method,field,blob,name,caption){var b=new FormData();b.append('chat_id',tg.chatId);b.append('caption',caption||'');b.append(field,blob,name);
  return fetch(tgUrl(tg.token,method),{method:'POST',body:b}).then(ok);}
function config(db,rootPath){
  return db.ref(rootPath+'/notify/telegram').once('value').then(function(s){var t=s.val();
    return (t&&t.token&&t.chatId&&!t._del)?{token:t.token,chatId:t.chatId}:null;});
}
/* o: {db, root, cyc, farm, data, date, by, edit, font} — بيرجّع Promise بنص يتعرض للمستخدم */
function sendDay(o){
  var C=root.EngCore;
  if(!C||!o||!o.db||!o.cyc||!o.farm)return Promise.resolve('');
  var font=o.font||'sans-serif';
  return config(o.db,o.root||'erp2').then(function(tg){
    if(!tg)return '';
    var D=C.prepare(o.cyc,o.farm,o.data,o.date);
    if(!D.farmRow&&!D.houses.some(function(h){return h.row;}))return '';
    var v=C.initialValues(D),r=C.compute(D,v);
    var t=C.sheetText(D,v,r,o.date);
    try{var mt=C.medToday(o.data,o.cyc,o.date),ml=C.medText({vac:mt.vac,drug:mt.drug});if(ml.length)t+='\n'+ml.join('\n');}catch(e){}
    t+=(o.edit?'\n(تعديل)':'')+'\n— '+(o.by||'')+' · من البرنامج';
    return tgSend(tg,t).then(function(){
      var rep;try{rep=C.reportData(D);}catch(e){return 'اتبعت البيان على تليجرام.';}
      return Promise.resolve().then(function(){var cv=C.drawReport(rep,document.createElement('canvas'),font);
        return new Promise(function(res){cv.toBlob(res,'image/png');});}).then(function(blob){
        if(!blob)throw new Error('png');
        return tgFile(tg,'sendPhoto','photo',blob,'تقرير-'+o.date+'.png',C.reportCaption(rep));
      }).then(function(){
        var ps=C.drawPdfPages(rep,function(){return document.createElement('canvas');},font);
        var imgs=ps.map(function(c){var u=c.toDataURL('image/jpeg',0.85),b=atob(u.split(',')[1]),a=new Uint8Array(b.length);
          for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return {w:c.width,h:c.height,data:a};});
        var pdf=new Blob([C.pdfFromJpegs(imgs)],{type:'application/pdf'});
        return tgFile(tg,'sendDocument','document',pdf,'تقرير '+(rep.farm||'')+' '+o.date+'.pdf','التقرير المفصّل · '+(rep.farm||'')+' '+C.dmy(o.date));
      }).then(function(){return 'اتبعت البيان والصورة والـPDF على تليجرام.';},
               function(){return 'اتبعت البيان على تليجرام، بس الصورة أو الـPDF ما اتبعتش.';});
    });
  }).catch(function(){return 'إشعار التليجرام ما اتبعتش، بس الحفظ تمام.';});
}
root.EngNotify={sendDay:sendDay};
})(typeof self!=='undefined'?self:this);
