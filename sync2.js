/* sync2.js — per-farm cloud sync for br-mas (offline branch).
   Reads: one query per farm-scoped collection filtered by farmId.
   Writes: per-row multi-path updates under a new root. Never writes the legacy `erp` blob.
   Every row is attributed to a farm; unattributable rows refuse the whole push. */
(function(root,factory){
  if(typeof module==='object'&&module.exports){module.exports=factory();}
  else{root.Sync2=factory();}
})(typeof self!=='undefined'?self:this,function(){
'use strict';
var FARM_SCOPED=['cycles','daily','feedMoves','medMoves','birdMoves','sales','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs'];
var SHARED=['whItems','whMoves','whCfg'];
var GLOBAL_ROLES=['super','owner','admin','acct'];
var WRITE_ALL=['super','admin'];
var READ_ONLY_GLOBAL=['owner','acct'];
var CRED=['pass','password','passH','salt'];
var VIA={birdMoves:{via:'cycleId',parent:'cycles'},faults:{via:'equipId',parent:'equipment'},cleaning:{via:'equipId',parent:'equipment'},
         /* medMoves/medStock بيحملوا cycleId بس — من غير السطرين دول كل صفوفهم بتتحسب
            «مش منسوبة لمزرعة»، والدفعة كلها كانت تترفض محلياً ومفيش حاجة توصل للسحابة. */
         medMoves:{via:'cycleId',parent:'cycles'},medStock:{via:'cycleId',parent:'cycles'}};

function idx(rows,field){var m={};(rows||[]).forEach(function(r){if(r&&r[field]!=null)m[String(r[field])]=r;});return m;}
function sanitize(row){
  if(!row||typeof row!=='object')return row;
  var o=JSON.parse(JSON.stringify(row));
  CRED.forEach(function(k){delete o[k];});
  return o;
}
/* returns the farm id for a row, backfilling from its parent when the row carries none */
function farmOfRow(coll,row,db){
  if(!row)return null;
  if(coll==='farms')return row.id!=null?String(row.id):null;
  if(row.farmId!=null&&row.farmId!=='')return String(row.farmId);
  if(row.farm!=null&&row.farm!=='')return String(row.farm);
  var v=VIA[coll];
  if(v){
    var parent=idx(db[v.parent],'id')[String(row[v.via])];
    if(parent){if(parent.farmId!=null)return String(parent.farmId);if(parent.farm!=null)return String(parent.farm);if(parent.id!=null&&v.parent==='farms')return String(parent.id);}
  }
  return null;
}
function withFarm(coll,row,db,noStamp){
  var o=sanitize(row);
  var f=farmOfRow(coll,row,db);
  if(f&&(o.farmId==null||o.farmId===''))o.farmId=f;
  /* قاعدة erp2 بترفض أي صف جديد من غير _ts (validate)، والعميل بيعمل صفوف كتير
     من غير _ts وهو متصل بالسحابة — فبنبصمها هنا عند البناء، مش عند الحفظ المحلي.
     noStamp: للمقارنة بس — لازم تكون بصمة ثابتة، فما ينفعش نخترع _ts كل مرة. */
  if(!noStamp&&o&&typeof o==='object'&&o._del==null&&o._ts==null)o._ts=Date.now();
  return {row:o,farm:f};
}
/* بصمة الصف للمقارنة — نفس الشكل اللي بيتبعت، بس من غير اختراع _ts */
function rowSig(coll,row,db){
  if(!row)return null;
  if(SHARED.indexOf(coll)>=0)return JSON.stringify(sanitize(row));
  return JSON.stringify(withFarm(coll,row,db,true).row);
}
function utf8Bytes(str){
  if(typeof TextEncoder!=='undefined'){return Array.prototype.slice.call(new TextEncoder().encode(str));}
  var out=[],s=encodeURIComponent(str);
  for(var i=0;i<s.length;i++){
    var c=s.charCodeAt(i);
    if(c===37){out.push(parseInt(s.substr(i+1,2),16));i+=2;}else{out.push(c);}
  }
  return out;
}
function rr(v,c){return (v>>>c)|(v<<(32-c));}
/* sha256 hex — عشان نطلع بريد إنجليزي ثابت من اسم دخول عربي، من غير أي مكتبة */
function sha256hex(str){
  var K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  var H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  var bytes=utf8Bytes(String(str));
  var l=bytes.length*8;
  bytes.push(0x80);
  while(bytes.length%64!==56)bytes.push(0);
  var hi=Math.floor(l/4294967296),lo=l>>>0;
  bytes.push((hi>>>24)&255,(hi>>>16)&255,(hi>>>8)&255,hi&255,(lo>>>24)&255,(lo>>>16)&255,(lo>>>8)&255,lo&255);
  var w=new Array(64),i,t;
  for(i=0;i<bytes.length;i+=64){
    for(t=0;t<16;t++)w[t]=((bytes[i+t*4]<<24)|(bytes[i+t*4+1]<<16)|(bytes[i+t*4+2]<<8)|bytes[i+t*4+3])|0;
    for(t=16;t<64;t++){
      var s0=rr(w[t-15],7)^rr(w[t-15],18)^(w[t-15]>>>3);
      var s1=rr(w[t-2],17)^rr(w[t-2],19)^(w[t-2]>>>10);
      w[t]=(w[t-16]+s0+w[t-7]+s1)|0;
    }
    var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for(t=0;t<64;t++){
      var S1=rr(e,6)^rr(e,11)^rr(e,25);
      var ch=(e&f)^(~e&g);
      var t1=(h+S1+ch+K[t]+w[t])|0;
      var S0=rr(a,2)^rr(a,13)^rr(a,22);
      var maj=(a&b)^(a&c)^(b&c);
      var t2=(S0+maj)|0;
      h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
    }
    H[0]=(H[0]+a)|0;H[1]=(H[1]+b)|0;H[2]=(H[2]+c)|0;H[3]=(H[3]+d)|0;
    H[4]=(H[4]+e)|0;H[5]=(H[5]+f)|0;H[6]=(H[6]+g)|0;H[7]=(H[7]+h)|0;
  }
  return H.map(function(x){return ('00000000'+(x>>>0).toString(16)).slice(-8);}).join('');
}
/* توحيد شكل الاسم قبل أي اشتقاق: مسافات، تشكيل، تطويل، وأشكال الحروف العربية */
function normalizeUserKey(u){
  var s=String(u==null?'':u);
  if(s.normalize){try{s=s.normalize('NFKC');}catch(e){}}
  s=s.replace(/[\u0640]/g,'');
  s=s.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g,'');
  s=s.replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627');
  s=s.replace(/[\u0649\u064A]/g,'\u064A');
  s=s.replace(/\u0629/g,'\u0647');
  s=s.replace(/\u0624/g,'\u0648');
  s=s.replace(/\u0626/g,'\u064A');
  s=s.replace(/[\u200B-\u200F\uFEFF]/g,'');
  s=s.replace(/\s+/g,' ').trim().toLowerCase();
  return s;
}
/* بريد الدخول: إنجليزي زي ما هو، وعربي يطلع منه بصمة ثابتة من الاسم الموحَّد */
function resolveEmail(user,suffix){
  if(!user)return null;
  var sfx=suffix||'@br-mas.local';
  if(user.authEmail)return String(user.authEmail).trim().toLowerCase();
  var u=normalizeUserKey(user.username);
  if(!u)return null;
  if(/^[A-Za-z0-9._%+-]+$/.test(u))return u+sfx;
  return 'u'+sha256hex(u).slice(0,16)+sfx;
}
function Sync2(cfg){
  this.db=cfg.db; this.auth=cfg.auth; this.root=cfg.root||'erp2';
  this.emailSuffix=cfg.emailSuffix||'@br-mas.local';
  this.status='idle'; this.role=null; this.farm=null; this.uid=null;
  this.lastPushed={}; this.lastDel={}; this.refs=[]; this.idColl={}; this.idFarm={};
  /* synced[coll]=true يعني وصلت أول قراءة من السحابة للمجموعة دي، وخط أساسها اتسجل منها */
  this.synced={}; this.blocked={}; this.refusedDel={}; this.lastReport=null; this.onSynced=cfg.onSynced||null;
  this.log=cfg.log||function(){};
}
Sync2.prototype.canWrite=function(){return WRITE_ALL.indexOf(this.role)>=0||this.role==='farm';};
Sync2.prototype.canWriteColl=function(coll){
  if(WRITE_ALL.indexOf(this.role)>=0)return true;
  if(this.role==='farm')return FARM_SCOPED.indexOf(coll)>=0;
  return false;
};
Sync2.prototype.signIn=function(user,password){
  var self=this;
  if(!this.auth||!this.auth.signInWithEmailAndPassword)return Promise.resolve({ok:false,reason:'no-auth-sdk'});
  var email=resolveEmail(user,this.emailSuffix);
  if(!email||!password)return Promise.resolve({ok:false,reason:'no-credentials'});
  return this.auth.signInWithEmailAndPassword(email,password).then(function(cred){
    var u=(cred&&cred.user)||self.auth.currentUser;
    return u.getIdTokenResult().then(function(tok){
      var c=(tok&&tok.claims)||{};
      if(!c.role)return {ok:false,reason:'no-claims',email:email};
      self.role=String(c.role); self.farm=c.farm!=null?String(c.farm):null; self.uid=u.uid;
      self.status='signed-in';
      return {ok:true,role:self.role,farm:self.farm,email:email,uid:self.uid};
    });
  }).catch(function(e){return {ok:false,reason:'auth-failed',detail:String(e&&e.message||e)};});
};
/* استرجاع جلسة محفوظة: الدور والمزرعة من الـclaims الحالية، مع تجديد التوكن
   (getIdTokenResult(true)) عشان التوكن المنتهي يتجدد بصمت من غير شاشة دخول. */
Sync2.prototype.restore=function(user){
  var self=this;
  if(!user||typeof user.getIdTokenResult!=='function')return Promise.resolve({ok:false,reason:'no-session'});
  return user.getIdTokenResult(true).then(function(tok){
    var c=(tok&&tok.claims)||{};
    if(!c.role)return {ok:false,reason:'no-claims'};
    self.role=String(c.role); self.farm=c.farm!=null?String(c.farm):null; self.uid=user.uid;
    self.status='signed-in';
    return {ok:true,role:self.role,farm:self.farm,email:String(user.email||'').toLowerCase(),uid:self.uid};
  }).catch(function(e){return {ok:false,reason:'auth-failed',detail:String(e&&e.message||e)};});
};
Sync2.prototype.readPlan=function(){
  var plan=[];
  if(GLOBAL_ROLES.indexOf(this.role)>=0){
    var skip=['users','settings'];
    FARM_SCOPED.concat(['farms','recon','yearlyRef','whItems','whMoves','whCfg','auditLog']).forEach(function(c){if(skip.indexOf(c)<0)plan.push({coll:c,query:null});});
    return plan;
  }
  if(this.role==='farm'||this.role==='attend'){
    if(this.farm)plan.push({coll:'farms',query:null,path:this.root+'/farms/'+this.farm});
    FARM_SCOPED.forEach(function(c){plan.push({coll:c,query:{field:'farmId',value:this.farm}});},this);
    ['whItems','whMoves','whCfg'].forEach(function(c){plan.push({coll:c,query:null});});
    return plan;
  }
  return plan;
};
Sync2.prototype.attach=function(h){
  var self=this;h=h||{};
  var plan=this.readPlan();
  if(!plan.length){this.status='no-read-plan';if(h.onStatus)h.onStatus(this.status);return 0;}
  plan.forEach(function(p){
    var ref;
    if(p.path)ref=self.db.ref(p.path);
    else if(p.query)ref=self.db.ref(self.root+'/'+p.coll).orderByChild(p.query.field).equalTo(p.query.value);
    else ref=self.db.ref(self.root+'/'+p.coll);
    /* مسار صف واحد (مزرعة المستخدم) بيرجع كائن مش خريطة — بنلفّه بمفتاح الـid
       عشان الدمج يتعامل معاه كصف، وبنسقط أي قيمة مش صف (زي houses). */
    var cb=function(snap){
      var v=snap&&snap.val?snap.val():null;
      if(p.path){
        if(!v||typeof v!=='object'){if(h.onCollection)h.onCollection(p.coll,null);return;}
        var id=v.id!=null?String(v.id):String(p.path).split('/').pop();
        var row=Object.assign({},v,{id:id});
        var wrapped={};wrapped[id]=row;v=wrapped;
      }
      if(h.onCollection)h.onCollection(p.coll,v);
    };
    ref.on('value',cb,function(err){if(h.onError)h.onError(p.coll,err);});
    self.refs.push({ref:ref,cb:cb,coll:p.coll,path:p.path||(self.root+'/'+p.coll),query:p.query});
  });
  this.status='attached';this.attachedAt=Date.now();
  /* مهلة: أي مجموعة مالهاش قراءة بعد WATCHDOG_MS تتعلّم «مؤجلة» */
  var self2=this;
  clearTimeout(this._watch);
  this._watch=setTimeout(function(){
    var all=FARM_SCOPED.concat(['farms','recon','yearlyRef']).concat(SHARED);
    var n=0;
    all.forEach(function(c){if(self2.canWriteColl(c)&&!self2.synced[c]){self2.blocked[c]=Date.now();n++;}});
    if(n&&self2.onSynced)try{self2.onSynced(null,0);}catch(e){}
  },WATCHDOG_MS);
  if(h.onStatus)h.onStatus(this.status);
  return this.refs.length;
};
Sync2.prototype.detach=function(){
  this.refs.forEach(function(r){try{r.ref.off('value',r.cb);}catch(e){}});
  this.refs=[];this.status='detached';
};
/* خط الأساس بيتسجل من اللي رجّعته السحابة، مش من الداتا المحلية.
   قبل كده كان بيسجل كل صف على الجهاز «مرفوع»، فأي صف مش موجود على السيرفر
   (أو نسخته المحلية أحدث) كان بيتطمّن غلط وعمره ما بيتحاول تاني. */
Sync2.prototype.seedCollection=function(coll,db,serverVal){
  var self=this,n=0;
  if(!this.lastPushed[coll])this.lastPushed[coll]={};
  this.synced[coll]=true;if(this.blocked)delete this.blocked[coll];
  var val=(serverVal&&typeof serverVal==='object')?serverVal:{};
  Object.keys(val).forEach(function(k){
    var row=val[k];
    if(!row||typeof row!=='object')return;
    var id=row.id!=null?String(row.id):String(k);
    self.idColl[id]=coll;
    if(row._del!=null){self.lastDel[id]=row._del;return;}
    var f=farmOfRow(coll,row,db);
    if(f)self.idFarm[id]=f;
    self.lastPushed[coll][id]=rowSig(coll,row,db);
    n++;
  });
  if(this.onSynced)try{this.onSynced(coll,n);}catch(e){}
  return n;
};
/* قراءة مجموعة فشلت: ما نعلقهاش للأبد — نفتحها والفرع هو اللي يقرر */
Sync2.prototype.markSynced=function(coll){
  if(!coll)return;this.synced[coll]=true;if(this.blocked)delete this.blocked[coll];
  if(this.onSynced)try{this.onSynced(coll,0);}catch(e){}
};
/* قديم: بيسجل الداتا المحلية كأنها مرفوعة — بقى لا يفعل شيء ومش بيتنادى */
Sync2.prototype.seedBaseline=function(){return 0;};
/* build a per-row update from the local database; refuses rather than losing a row */
Sync2.prototype.buildUpdate=function(db){
  var self=this,paths={},counts={},skipped=[],unattributable=[],waiting=[],waitingRows=0;
  if(!this.canWrite())return {ok:false,reason:'read-only-role',paths:{},counts:{}};
  /* مجموعات مشتركة بين كل المزارع (مخزن الشركة): مفيهاش farmId ومش المفروض يبقى فيها */
  var shared=function(coll){return SHARED.indexOf(coll)>=0;};
  FARM_SCOPED.concat(['farms','recon','yearlyRef']).concat(SHARED).forEach(function(coll){
    if(!self.canWriteColl(coll))return;
    /* لحد ما توصل أول قراءة للمجموعة دي، ما نرفعش فيها حاجة: مش عارفين إيه الموجود
       على السيرفر، ورفع أعمى معناه نكتب فوق شغل أجهزة تانية. الصفوف تفضل مستنية. */
    if(!self.synced[coll]){
      /* مجموعة قراءتها اتأخرت أكتر من المهلة: بنأجلها بدل ما الشارة تفضل
         «بتقرأ» للأبد — ومن غير ما نرفع صفوفها بشكل أعمى */
      if(self.blocked[coll])return;
      waiting.push(coll);
      waitingRows+=(Array.isArray(db[coll])?db[coll].length:0);
      return;
    }
    var rows=Array.isArray(db[coll])?db[coll]:[];
    rows.forEach(function(row){
      if(!row||row.id==null)return;
      var id=String(row.id);
      self.idColl[id]=coll;
      if(shared(coll)){
        /* صف مشترك: بيتكتب زي ما هو + _ts، من غير أي شرط مزرعة */
        var so=sanitize(row);
        if(so._del==null&&so._ts==null)so._ts=Date.now();
        var ssig=rowSig(coll,row,db);
        var sprev=self.lastPushed[coll]&&self.lastPushed[coll][id];
        if(sprev===ssig)return;
        paths[coll+'/'+id]=so;
        counts[coll]=(counts[coll]||0)+1;
        return;
      }
      var w=withFarm(coll,row,db);
      if(!w.farm){unattributable.push({coll:coll,id:id,why:'no-farm'});return;}
      /* ضمان مركزي: مفيش صف مقيد بمزرعة يطلع من غير farmId و_ts — القواعد بترفضه
         والرفض بيضيّع الحفظ كله. لو مش قادرين نحطه، الصف يفضل على الجهاز ويتعرض. */
      if(w.row.farmId==null||w.row.farmId===''){unattributable.push({coll:coll,id:id,why:'no-farmId'});return;}
      if(w.row._ts==null)w.row._ts=Date.now();
      if(self.role==='farm'&&w.farm!==self.farm){skipped.push({coll:coll,id:id,farm:w.farm});return;}
      if(coll==='farms'&&self.role==='farm'&&id!==self.farm){skipped.push({coll:coll,id:id});return;}
      self.idFarm[id]=w.farm;
      var sig=rowSig(coll,row,db);
      var prev=self.lastPushed[coll]&&self.lastPushed[coll][id];
      if(prev===sig)return;
      paths[coll+'/'+id]=w.row;
      counts[coll]=(counts[coll]||0)+1;
    });
  });
  var del=db._del||{};
  Object.keys(del).forEach(function(id){
    if(self.lastDel[id]===del[id])return;
    /* صف الحذف اللي السحابة رفضته مرة (مش بتاع مزرعته أو مالهوش مزرعة) ميتعادش
       كل حفظ — بيتسجّل ويتعرض في التشخيص بدل ما يفضل يعيد للأبد */
    if(self.refusedDel[id])return;
    var coll=self.idColl[id]||((db._delColl&&db._delColl[id])||null);
    if(!coll)return;
    if(!self.canWriteColl(coll))return;
    var dfarm=self.idFarm[id]||((db._delFarm&&db._delFarm[id])||null);
    if(self.role==='farm'&&dfarm&&String(dfarm)!==self.farm){
      skipped.push({coll:coll,id:id,reason:'other-farm-delete'});return;
    }
    /* _ts مع الشاهد: قاعدة whItems بتشترط id+_ts حتى في الحذف، وبنحط farmId كمان
       لو عرفناه — عشان مايبقاش الصف الوحيد اللي شكله مختلف في الدفعة */
    var t={id:id,_del:del[id],_ts:del[id]};
    if(dfarm)t.farmId=String(dfarm);
    paths[coll+'/'+id]=t;
    counts[coll]=(counts[coll]||0)+1;
  });
  /* صف واحد مش منسوب لمزرعة مايقفلش الدفعة كلها: بيتخطّى وبيتبلّغ عنه،
     والصف نفسه بيفضل على الجهاز. زمان كان بيترفض الرفع كله ومحدش بيعرف ليه. */
  return {ok:true,reason:null,paths:paths,counts:counts,skipped:skipped,unattributable:unattributable,waiting:waiting,waitingRows:waitingRows};
};
/* تجميع الصفوف اللي مش منسوبة لمزرعة: الإجمالي + عدد لكل مجموعة + عيّنة.
   الصفوف نفسها بتفضل على الجهاز — بنعرضها بس، ومش بنخمّن مزرعة لحد. */
Sync2.prototype.unattributableReport=function(list){
  var byColl={},sample=[];
  (list||[]).forEach(function(x){
    if(!x||!x.coll)return;
    byColl[x.coll]=(byColl[x.coll]||0)+1;
    if(sample.length<20)sample.push({coll:x.coll,id:x.id});
  });
  return {total:(list||[]).length,byColl:byColl,sample:sample};
};
function findRow(db,coll,id){
  var a=(db&&Array.isArray(db[coll]))?db[coll]:[];
  for(var i=0;i<a.length;i++){if(a[i]&&String(a[i].id)===String(id))return a[i];}
  return null;
}
var CHUNK=100;   /* أقصى عدد مسارات في الدفعة الواحدة */
var WATCHDOG_MS=45000;   /* بعدها المجموعة اللي ماجاش لها قراءة تتأجل */   /* أقصى عدد مسارات في الدفعة الواحدة */
Sync2.prototype.commit=function(db){
  var self=this;
  var plan=this.buildUpdate(db);
  var report=this.unattributableReport(plan.unattributable||[]);
  var base={unattributable:plan.unattributable,report:report,waiting:plan.waiting||[],waitingRows:plan.waitingRows||0,
            counts:plan.counts,skipped:plan.skipped};
  if(!plan.ok)return Promise.resolve({ok:false,reason:plan.reason,report:report,failed:[],sent:0,waiting:plan.waiting||[],waitingRows:plan.waitingRows||0,pending:plan.waitingRows||0});
  var keys=Object.keys(plan.paths);
  if(!keys.length){
    var r0=Object.assign({ok:true,sent:0,noop:true,failed:[],pending:base.waitingRows},base);
    this.lastReport=r0;return Promise.resolve(r0);
  }
  /* تقسيم الدفعة: مجموعة-مجموعة، وبحد أقصى CHUNK مسار في الدفعة.
     صف واحد مرفوض مايقفلش الباقي، وبنقسّم لنعزل الصف المسؤول. */
  var groups={};
  keys.forEach(function(k){var c=k.split('/')[0];(groups[c]=groups[c]||[]).push(k);});
  var queue=[];
  Object.keys(groups).forEach(function(c){
    var arr=groups[c];
    for(var i=0;i<arr.length;i+=CHUNK)queue.push(arr.slice(i,i+CHUNK));
  });
  var sent=0,failed=[],refused=[];
  function markDone(chunk){
    chunk.forEach(function(k){
      var parts=k.split('/'),coll=parts[0],id=parts.slice(1).join('/');
      if(!self.lastPushed[coll])self.lastPushed[coll]={};
      var v=plan.paths[k];
      if(v&&v._del!=null){self.lastDel[id]=v._del;return;}
      var local=findRow(db,coll,id);
      self.lastPushed[coll][id]=local?rowSig(coll,local,db):JSON.stringify(v);
    });
    sent+=chunk.length;
  }
  function sendChunk(chunk){
    var paths={};chunk.forEach(function(k){paths[k]=plan.paths[k];});
    return Promise.resolve().then(function(){return self.db.ref(self.root).update(paths);}).then(function(){
      markDone(chunk);
    }).catch(function(e){
      if(chunk.length>1){
        var mid=Math.ceil(chunk.length/2);
        return sendChunk(chunk.slice(0,mid)).then(function(){return sendChunk(chunk.slice(mid));});
      }
      var pth=chunk[0],pay=plan.paths[pth],rid=pth.split('/').slice(1).join('/');
      var why=String((e&&e.message)||e||'رفض').slice(0,120);
      if(pay&&pay._del!=null){          /* حذف مرفوض: مايتعادش، ويتعرض */
        self.refusedDel[rid]=Date.now();
        refused.push({path:pth,reason:why});
      }else failed.push({path:pth,reason:why});
    });
  }
  return queue.reduce(function(p,chunk){
    return p.then(function(){return sendChunk(chunk);});
  },Promise.resolve()).then(function(){
    var res=Object.assign({ok:failed.length===0,sent:sent,failed:failed,
      refusedDeletes:refused,pending:failed.length+base.waitingRows},base);
    self.lastReport=res;
    return res;
  });
};
function mergeRows(db,coll,val){
  var out={changed:false,added:0,updated:0,removed:0};
  if(!coll||!db)return out;
  var incoming=[];
  if(val&&typeof val==='object'){
    Object.keys(val).forEach(function(k){
      var r=val[k];
      if(!r||typeof r!=='object'||Array.isArray(r))return;
      if(r._del!=null){if(!db._del)db._del={};db._del[k]=r._del;return;}
      if(r.id==null)r.id=k;
      incoming.push(r);
    });
  }
  if(!Array.isArray(db[coll]))db[coll]=[];
  var byId={};db[coll].forEach(function(r){if(r&&r.id!=null)byId[r.id]=r;});
  incoming.forEach(function(r){
    var cur=byId[r.id];
    if(!cur){db[coll].push(r);byId[r.id]=r;out.added++;out.changed=true;return;}
    if((r._ts||0)>(cur._ts||0)){var i=db[coll].indexOf(cur);if(i>=0)db[coll][i]=r;byId[r.id]=r;out.updated++;out.changed=true;}
  });
  if(db._del){var before=db[coll].length;db[coll]=db[coll].filter(function(r){return !(r&&db._del[r.id]);});if(db[coll].length!==before){out.removed=before-db[coll].length;out.changed=true;}}
  return out;
}
/* ===== استيراد ودمج (merge import) =====
   دمج بالـ id: الأحدث _ts هو اللي يكسب. مفيش حذف، ومفيش استبدال للـ DB كله،
   وأي صف موجود في الملف بس بيتعرض في قايمة وميتكتبش لوحده. */
var MERGE_COLLECTIONS=['farms','cycles','daily','feedMoves','medMoves','birdMoves','recon','sales','yearlyRef','workers','wAbsence','medStock','equipment','faults','cleaning','issues','symptomLogs','attendanceLogs','cleaningJobs','whItems','whMoves','whCfg'];
function tsOf(r){var t=r&&r._ts;return (typeof t==='number'&&isFinite(t))?t:0;}
function rowMapOf(arr){var m={};(Array.isArray(arr)?arr:[]).forEach(function(r){if(r&&r.id!=null)m[String(r.id)]=r;});return m;}
function rowFarmOf(coll,row){
  if(!row)return null;
  if(coll==='farms')return row.id!=null?String(row.id):null;
  if(row.farmId!=null&&row.farmId!=='')return String(row.farmId);
  if(row.farm!=null&&row.farm!=='')return String(row.farm);
  return null;
}
function planMerge(db,file,opts){
  opts=opts||{};
  var farm=opts.farm?String(opts.farm):null;
  var plan={updates:[],localNewer:[],fileOnly:[],otherFarm:[],byColl:{},skipped:{users:0,_del:0,settings:0,_meta:0,other:0}};
  db=db||{};file=file||{};
  Object.keys(file).forEach(function(k){
    if(MERGE_COLLECTIONS.indexOf(k)>=0)return;
    if(k==='users'){plan.skipped.users+=(Array.isArray(file[k])?file[k].length:1);return;}
    if(k==='_del'){plan.skipped._del+=Object.keys(file[k]||{}).length;return;}
    if(k==='settings'){plan.skipped.settings++;return;}
    if(k==='_meta'){plan.skipped._meta++;return;}
    plan.skipped.other++;
  });
  MERGE_COLLECTIONS.forEach(function(coll){
    var local=rowMapOf(db[coll]);
    var rows=Array.isArray(file[coll])?file[coll]:[];
    var c={updates:0,localNewer:0,fileOnly:0,otherFarm:0};
    rows.forEach(function(fr){
      if(!fr||fr.id==null)return;
      var id=String(fr.id);
      var cur=local[id];
      if(!cur){c.fileOnly++;plan.fileOnly.push({coll:coll,id:id});return;}
      if(tsOf(fr)<=tsOf(cur)){c.localNewer++;plan.localNewer.push({coll:coll,id:id});return;}
      if(farm&&FARM_SCOPED.indexOf(coll)>=0&&rowFarmOf(coll,fr)!==farm){c.otherFarm++;plan.otherFarm.push({coll:coll,id:id});return;}
      if(farm&&coll==='farms'&&id!==farm){c.otherFarm++;plan.otherFarm.push({coll:coll,id:id});return;}
      c.updates++;plan.updates.push({coll:coll,id:id});
    });
    plan.byColl[coll]=c;
  });
  plan.totals={updates:plan.updates.length,localNewer:plan.localNewer.length,fileOnly:plan.fileOnly.length,otherFarm:plan.otherFarm.length};
  return plan;
}
function applyMerge(db,file,plan){
  var n=0;
  if(!db||!file||!plan)return 0;
  (plan.updates||[]).forEach(function(u){
    var src=rowMapOf(file[u.coll])[u.id];
    if(!src)return;
    if(!Array.isArray(db[u.coll]))db[u.coll]=[];
    var i=-1;
    for(var k=0;k<db[u.coll].length;k++){if(db[u.coll][k]&&String(db[u.coll][k].id)===u.id){i=k;break;}}
    if(i>=0)db[u.coll][i]=src;else db[u.coll].push(src);
    n++;
  });
  return n;
}
/* ===== قايمة حسابات شاشة الدخول (login-users.json) =====
   بتتحول لقايمة أسماء، وأي اسم فيها بيروح Firebase دايمًا. اسم مش صالح
   (عربي أو فيه @) بيتشال، والملف لو ناقص أو بايظ بترجع قايمة فاضية. */
function parseRoster(json){
  var arr=(json&&Array.isArray(json.users))?json.users:[];
  var out=[],seen={};
  arr.forEach(function(u){
    if(!u)return;
    var username=String(u.username==null?'':u.username).trim();
    if(!/^[A-Za-z0-9._%+-]+$/.test(username))return;
    var key=username.toLowerCase();
    if(seen[key])return;
    seen[key]=true;
    out.push({username:key,name:String(u.name==null||u.name===''?username:u.name)});
  });
  return out;
}
/* الدوال دي بتتنادي من التطبيق على instance المزامنة (S2)، مش على الـnamespace،
   فلازم تتحط على الـprototype وإلا بتبقى undefined وكل دمج بيتخطى. */
Sync2.prototype.mergeRows=mergeRows;
Sync2.prototype.planMerge=planMerge;
Sync2.prototype.applyMerge=applyMerge;
Sync2.prototype.parseRoster=parseRoster;
return {BUILD:'141',create:function(cfg){return new Sync2(cfg);},resolveEmail:resolveEmail,farmOfRow:farmOfRow,FARM_SCOPED:FARM_SCOPED,_sha256hex:sha256hex,_utf8Bytes:utf8Bytes,normalizeUserKey:normalizeUserKey,mergeRows:mergeRows,planMerge:planMerge,applyMerge:applyMerge,MERGE_COLLECTIONS:MERGE_COLLECTIONS,parseRoster:parseRoster};
});

