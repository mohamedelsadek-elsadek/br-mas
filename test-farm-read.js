/* test-farm-read.js — دور farm بيقرا مزرعته: الكائن اللي راجع من /erp2/farms/<id>
   لازم يتحول لصف واحد بالـ id، ومفيش صف وهمي اسمه houses، وrenderDaily بيلاقي المزرعة. */
const S=require('./sync2.js');
const T=[];const rec=(n,ok,x)=>T.push({case:n,result:ok?'PASS':'FAIL',extra:x||''});
function mockDb(){
  const calls=[],listeners=[];
  function makeQuery(path,q){return {path,query:q,on(ev,cb){listeners.push({path,query:q,ev,cb});},off(){}};}
  function ref(path){
    return {path,
      orderByChild(f){const q={field:f};q.equalTo=(v)=>makeQuery(path,{field:f,value:v});return q;},
      on(ev,cb){listeners.push({path,query:null,ev,cb});},
      off(){},
      update(obj){calls.push({path,obj});return Promise.resolve();}};
  }
  return {ref,calls,listeners};
}
function mockAuth(claims){return {currentUser:null,
  signInWithEmailAndPassword(){const user={uid:'uid-1',getIdTokenResult:()=>Promise.resolve({claims})};
    this.currentUser=user;return Promise.resolve({user});}};}
const FARM={id:'f1xva3g39d0',name:'مزرعة الكوثر',houses:[{id:'h1',name:'عنبر 1'},{id:'h2',name:'عنبر 2'}],_ts:500};
(async()=>{
 /* farm role */
 let m=mockDb(),s=S.create({db:m,auth:mockAuth({role:'farm',farm:'f1xva3g39d0'})});
 await s.signIn({username:'farm3'},'pw');
 let got={};
 const n=s.attach({onCollection:function(coll,val){got[coll]=val;}});
 const farmL=m.listeners.find(l=>l.path==='erp2/farms/f1xva3g39d0');
 rec('farm listener is on its own farm node',!!farmL);
 farmL.cb({val:()=>FARM});
 const val=got.farms;
 rec('single farm arrives as an id-keyed map',!!val&&Object.keys(val).length===1&&val['f1xva3g39d0']&&val['f1xva3g39d0'].name==='مزرعة الكوثر',
   'keys='+Object.keys(val||{}).join(','));
 const DB={farms:[],daily:[],cycles:[]};
 const r=S.mergeRows(DB,'farms',val);
 rec('DB.farms holds exactly one farm row',DB.farms.length===1&&DB.farms[0].id==='f1xva3g39d0'&&DB.farms[0].name==='مزرعة الكوثر','len='+DB.farms.length);
 rec('houses kept as a field on the farm row',Array.isArray(DB.farms[0].houses)&&DB.farms[0].houses.length===2);
 rec('no phantom row named houses',!DB.farms.some(x=>x&&String(x.id)==='houses'));
 rec('renderDaily filter finds the farm',DB.farms.filter(f=>f.id==='f1xva3g39d0').length===1);
 rec('merge reports the add',r.changed===true&&r.added===1);

 /* farm removed in cloud → null value must not break anything */
 const DB2={farms:[{id:'f1xva3g39d0',name:'مزرعة الكوثر',_ts:500}]};
 const farmL2=m.listeners.find(l=>l.path==='erp2/farms/f1xva3g39d0');
 got={};farmL2.cb({val:()=>null});
 const r2=S.mergeRows(DB2,'farms',got.farms);
 rec('null farm value changes nothing',got.farms===null&&r2.changed===false&&DB2.farms.length===1);

 /* daily query result is a map of rows */
 got={};
 const dq=m.listeners.find(l=>l.query&&l.path.endsWith('/daily'));
 dq.cb({val:()=>({'d1':{id:'d1',farmId:'f1xva3g39d0',dead:5,_ts:600}})});
 const r3=S.mergeRows(DB,'daily',got.daily);
 rec('daily rows merge by id',r3.added===1&&DB.daily.length===1&&DB.daily[0].dead===5);

 /* a houses array inside a map value is never a row */
 const DB3={farms:[]};
 S.mergeRows(DB3,'farms',{f1xva3g39d0:{id:'f1xva3g39d0',name:'x',houses:[{id:'h1'}],_ts:1}});
 rec('nested array is not turned into a row',DB3.farms.length===1&&DB3.farms[0].id==='f1xva3g39d0');
 const DB4={farms:[]};
 S.mergeRows(DB4,'farms',{houses:[{id:'h1'}]});
 rec('bare array value is ignored',DB4.farms.length===0,'len='+DB4.farms.length);

 /* super reads all farms as a map — unchanged */
 m=mockDb();s=S.create({db:m,auth:mockAuth({role:'super'})});
 await s.signIn({username:'admin'},'pw');
 got={};
 s.attach({onCollection:function(coll,val){got[coll]=val;}});
 const allL=m.listeners.find(l=>l.path==='erp2/farms'&&!l.query);
 rec('super listens on the whole farms node',!!allL);
 allL.cb({val:()=>({'f1xva3g39d0':FARM,'fb47rtq39cf':{id:'fb47rtq39cf',name:'المزرعة الجديدة',houses:[],_ts:400}})});
 const DBS={farms:[]};
 S.mergeRows(DBS,'farms',got.farms);
 rec('super gets every farm as a row',DBS.farms.length===2&&DBS.farms.map(f=>f.id).sort().join(',')==='f1xva3g39d0,fb47rtq39cf','ids='+DBS.farms.map(f=>f.id).join(','));

 const pass=T.filter(t=>t.result==='PASS').length;
 const out={total:T.length,passed:pass,failed:T.length-pass,cases:T};
 console.log(JSON.stringify(out,null,1));
 require('fs').writeFileSync('test-farm-read-results.json',JSON.stringify(out,null,1));
 process.exit(pass===T.length?0:1);
})();
