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
var GLOBAL_ROLES=['super','owner','admin','acct'];
var WRITE_ALL=['super','admin'];
var READ_ONLY_GLOBAL=['owner','acct'];
var CRED=['pass','password','passH','salt'];
var VIA={birdMoves:{via:'cycleId',parent:'cycles'},faults:{via:'equipId',parent:'equipment'},cleaning:{via:'equipId',parent:'equipment'}};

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
function withFarm(coll,row,db){
  var o=sanitize(row);
  var f=farmOfRow(coll,row,db);
  if(f&&(o.farmId==null||o.farmId===''))o.farmId=f;
  return {row:o,farm:f};
}
function resolveEmail(user,suffix){
  if(!user)return null;
  if(user.authEmail)return String(user.authEmail).trim().toLowerCase();
  var u=String(user.username||'').trim().toLowerCase();
  if(!u)return null;
  return u+(suffix||'@br-mas.local');
}
function Sync2(cfg){
  this.db=cfg.db; this.auth=cfg.auth; this.root=cfg.root||'erp2';
  this.emailSuffix=cfg.emailSuffix||'@br-mas.local';
  this.status='idle'; this.role=null; this.farm=null; this.uid=null;
  this.lastPushed={}; this.lastDel={}; this.refs=[]; this.idColl={};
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
      return {ok:true,role:self.role,farm:self.farm,email:email};
    });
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
    var cb=function(snap){if(h.onCollection)h.onCollection(p.coll,snap&&snap.val?snap.val():null);};
    ref.on('value',cb,function(err){if(h.onError)h.onError(p.coll,err);});
    self.refs.push({ref:ref,cb:cb,coll:p.coll,path:p.path||(self.root+'/'+p.coll),query:p.query});
  });
  this.status='attached';
  if(h.onStatus)h.onStatus(this.status);
  return this.refs.length;
};
Sync2.prototype.detach=function(){
  this.refs.forEach(function(r){try{r.ref.off('value',r.cb);}catch(e){}});
  this.refs=[];this.status='detached';
};
/* build a per-row update from the local database; refuses rather than losing a row */
Sync2.prototype.buildUpdate=function(db){
  var self=this,paths={},counts={},skipped=[],unattributable=[],refused=false;
  if(!this.canWrite())return {ok:false,reason:'read-only-role',paths:{},counts:{}};
  FARM_SCOPED.concat(['farms','recon','yearlyRef','whItems','whMoves','whCfg']).forEach(function(coll){
    if(!self.canWriteColl(coll))return;
    var rows=Array.isArray(db[coll])?db[coll]:[];
    rows.forEach(function(row){
      if(!row||row.id==null)return;
      var id=String(row.id);
      self.idColl[id]=coll;
      var w=withFarm(coll,row,db);
      if(!w.farm){unattributable.push({coll:coll,id:id});return;}
      if(self.role==='farm'&&w.farm!==self.farm){skipped.push({coll:coll,id:id,farm:w.farm});return;}
      if(coll==='farms'&&self.role==='farm'&&id!==self.farm){skipped.push({coll:coll,id:id});return;}
      var sig=JSON.stringify(w.row);
      var prev=self.lastPushed[coll]&&self.lastPushed[coll][id];
      if(prev===sig)return;
      paths[coll+'/'+id]=w.row;
      counts[coll]=(counts[coll]||0)+1;
    });
  });
  var del=db._del||{};
  Object.keys(del).forEach(function(id){
    if(self.lastDel[id]===del[id])return;
    var coll=self.idColl[id];
    if(!coll)return;
    if(!self.canWriteColl(coll))return;
    paths[coll+'/'+id]={id:id,_del:del[id]};
    counts[coll]=(counts[coll]||0)+1;
  });
  if(unattributable.length)refused=true;
  return {ok:!refused,reason:refused?'unattributable-rows':null,paths:paths,counts:counts,skipped:skipped,unattributable:unattributable};
};
Sync2.prototype.commit=function(db){
  var self=this;
  var plan=this.buildUpdate(db);
  if(!plan.ok)return Promise.resolve({ok:false,reason:plan.reason,unattributable:plan.unattributable});
  var keys=Object.keys(plan.paths);
  if(!keys.length)return Promise.resolve({ok:true,sent:0,noop:true});
  return Promise.resolve(this.db.ref(this.root).update(plan.paths)).then(function(){
    keys.forEach(function(k){var parts=k.split('/');var coll=parts[0],id=parts.slice(1).join('/');
      if(!self.lastPushed[coll])self.lastPushed[coll]={};
      if(plan.paths[k]&&plan.paths[k]._del!=null){self.lastDel[id]=plan.paths[k]._del;}
      else self.lastPushed[coll][id]=JSON.stringify(plan.paths[k]);
    });
    return {ok:true,sent:keys.length,counts:plan.counts,skipped:plan.skipped};
  }).catch(function(e){return {ok:false,reason:'write-failed',detail:String(e&&e.message||e)};});
};
return {create:function(cfg){return new Sync2(cfg);},resolveEmail:resolveEmail,farmOfRow:farmOfRow,FARM_SCOPED:FARM_SCOPED};
});
