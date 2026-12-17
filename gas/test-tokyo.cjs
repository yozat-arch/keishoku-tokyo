'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const root=path.resolve(__dirname,'..');
const text=f=>fs.readFileSync(path.join(root,f),'utf8');
const stub=text('gas/test-order.js').split("const TOK =")[0];
const t={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date,Math,JSON};
vm.runInNewContext(stub+'\nthis.fixture={ctx,DB,PROPS,X,today,fixtureCodes}',t);
const {ctx:g,DB,PROPS,X,today,fixtureCodes}=t.fixture;
let count=0;
function eq(a,b){assert.deepEqual(a,b);count++}
function reject(fn,re){assert.throws(fn,re);count++}
const before=X.addDay_(today,-1),after=X.addDay_(today,1),k=fixtureCodes[1],admin=fixtureCodes[2];
PROPS.ADMIN_PIN=admin;
DB[X.SH.TOURN]=[['T1','東京の検証',k,'有効',new Date()]];
const add=(date,n,store,recv,exp)=>DB[X.SH.STOCK].push(['T1','東京の検証',date,1,n,12,store,recv,exp]);
add(before,'クリームパン','パン','10:00',after+' 10:00');
add(before,'チョココアラ','パン','10:00',after+' 10:00');
add(before,'ゼリー','ゼリー','','');
add(before,'期限済み','パン','10:00',before+' 20:00');
add(today,'クリームパン','パン','11:00',after+' 13:00');
add(today,'ゼリー2','ゼリー2','','');
add(today,'期限切れ','焼菓子','',today+' 01:00');
add(after,'予定','予定','10:00',after+' 22:00');
let ix=0;
const shift=(date=today)=>g.tokyoShift('T1',k,date);
const put=(op,date=today,id='item-test-'+(++ix))=>g.tokyoRecord('T1',k,date,'検証担当',id,op);
const rec=(store,recv,value=true)=>({kind:'receive',store,recv,value});
const pub=(date=today)=>g.getPopState('T1',date);
const item=(n,origin=today,date=today)=>shift(date).items.find(it=>it.original===n&&it.origin===origin);
const m=text('menu.html').split('<script>')[1];
const u=vm.runInNewContext(m.split('// 描画と更新')[0]+m.slice(m.indexOf('function screenPages'),m.indexOf('const translations'))+';({catalogOf,businessDay,rangeOf,receipt})');
const cats=()=>{const p=pub();return u.catalogOf(p,p.now)};
const cat=n=>cats().find(it=>it.base===n);
eq(pub(after).items[0].state,'upcoming');
eq(item('ゼリー2').state,'waiting');
eq(cat('ゼリー2').state,'waiting');
eq(pub().items.length,3);
reject(()=>put(rec('予定','10:00'),after),/未来/);
reject(()=>g.tokyoShift('T1',admin,today),/正しく/);
reject(()=>g.tokyoBoard(k,'T1',today),/正しく/);
put(rec('パン','10:00'),before);
put(rec('ゼリー',''),before);
eq(item('クリームパン',before).state,'carry');
eq(item('ゼリー',before).state,'active');
eq(item('期限済み',before),undefined);
const b=item('クリームパン',before).key;
reject(()=>put({kind:'sold',entries:[{key:b}]}),/残数/);
reject(()=>put({kind:'count',key:b,value:13,was:null}),/繰越/);
put({kind:'count',key:b,value:4,was:null});
eq(item('クリームパン',before).stock,4);
eq(cat('クリームパン').state,'active');
reject(()=>put({kind:'count',key:b,value:2,was:null}),/更新/);
put({kind:'low',key:b,value:true},today,'req-fixed-key');
put({kind:'low',key:b,value:true},today,'req-fixed-key');
eq(DB['東京販売履歴'].filter(r=>r[2]==='req-fixed-key').length,1);
eq(cat('クリームパン').state,'low');
put(rec('パン','11:00'));
eq(cat('クリームパン').state,'active');
eq(cats().filter(x=>x.base==='クリームパン').length,1);
put({kind:'sold',entries:[{key:b}]});
eq(item('クリームパン',before).state,'ended');eq(cat('クリームパン').state,'active');
eq(DB[X.SH.LOG][0][3],before);
put({kind:'undo',key:b});eq(item('クリームパン',before).state,'low');
put({kind:'low',key:b,value:false});
eq(item('クリームパン',before).state,'active');
put(rec('ゼリー2',''));eq(cat('ゼリー2').state,'active');
put(rec('ゼリー2','',false));eq(cat('ゼリー2').state,'waiting');
reject(()=>put({kind:'close',entries:[{key:item('ゼリー2').key,n:0}]}),/対象/);
reject(()=>put({kind:'close',entries:[{key:b,n:5}]}),/数量/);
reject(()=>put({kind:'close',entries:[{key:b,n:3}]}),/期限前/);
put({kind:'close',entries:[{key:item('期限切れ').key,n:1}]});
eq(item('期限切れ').remain,1);
eq(DB[X.SH.CLOSE].length,1);
eq(shift().history.some(h=>h.text.includes('残りわずか')),true);
eq(shift().history.some(h=>h.text.includes('売り切れ')),true);
const policy=(base,mode,was)=>g.tokyoPolicy(admin,'T1',today,[{base,mode,was}]);
policy('チョココアラ','day','expiry');
eq(item('チョココアラ',before),undefined);
reject(()=>policy('ゼリー','expiry','event'),/期限/);
eq(pub().items.some(i=>['by','name','stock','key','received','tel','addr','pay','amt','actor'].some(k=>k in i)),false);
eq(JSON.stringify(pub()).includes('検証担当'),false);
eq(u.businessDay(today+' 04:59'),before);
eq(u.businessDay(today+' 05:00'),today);
eq(u.receipt(today,'02:00'),after+' 02:00');
eq(cats().filter(i=>i.state==='ended').length,1);
eq(DB[X.SH.STOCK].length,8);
const front=text('index.html').split('<script>')[1].split('/* ===== 自動更新')[0];
let storage={};const messages=[];
const env={console,URLSearchParams,AbortController,localStorage:{getItem:k=>storage[k],setItem:(k,v)=>{storage[k]=v}},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return {}}},navigator:{onLine:true},setInterval(){},setTimeout(){},clearTimeout(){},confirm:()=>true,alert:()=>{},messages,eq,sample:shift(),today,after};
vm.runInNewContext(front+`
;(async()=>{
  render=()=>{};toast=m=>messages.push(m);checkExpiry=()=>{};saveSess=()=>{};
  S.view='main';S.date=today;S.day=sample;S.session={tid:'T1',staff:'検証担当'};
  eq(closeHtml().includes('ゼリー'),false);
  const matches=[...closeHtml().matchAll(/data-i="([0-9]+)"/g)].map(x=>S.day.items[+x[1]]);
  eq(matches.length,S.day.items.filter(it=>it.exp&&it.stock>0&&!it.soldOut).length);
  eq(matches.every(x=>!!x.exp),true);
  eq(recvHtml().includes('未設定・要確認'),true);
  const job={kind:'sold',tid:'T1',actor:S.session.staff,id:'id-testing',date:today,op:{kind:'sold'}};
  S.busy=true;
  for(const problem of ['Failed to fetch','サーバーエラー（503）','この日の品目にありません']){
    newQueue([job]);messages.length=0;call=async()=>{throw Error(problem)};await flush();
    eq(queue().length,1);eq(messages.includes('記録を送信しました'),false);
  }
  eq(queue()[0].blocked,true);newQueue([job]);call=async()=>sample;S.date=after;S.day=null;await flush();
  eq(queue().length,0);eq(S.day,null);
  S.busy=false;S.date=today;
  let resolve;call=async()=>new Promise(r=>{resolve=r});const p=loadDay(true);S.date=after;resolve(sample);await p;eq(S.day,null);
  const p1={name:'商品A',price:1,img:'data:image/jpeg;base64,AAAA'};
  const audit=checkPhotoList([p1,{...p1,name:'商品B'},{name:'商品C',price:'',img:''}]);
  eq(audit.missing.length,1);eq(audit.price.length,1);eq(audit.same.length,1);
})()`,env).then(()=>console.log(count+' 東京販売管理の検証が完了')).catch(e=>{console.error(e);process.exitCode=1});


// 会場に入荷時刻やスマホへの導線を出さない。業務画面の受取予定は維持する。
assert.doesNotMatch(text('menu.html'),/nextStock|codeBox|qrMenu|qrcode|normalView|Scan for menu|次の入荷予定/i);
assert.doesNotMatch(text('pop.html'),/t\\.from\\b|から販売/);
assert.doesNotMatch(text('index.html'),/スマホ・PC用/);
const later=u.catalogOf({date:today,items:[{base:'A',state:'upcoming',recv:'18:00'}]},today+' 10:00')[0];
assert.equal(later.label,'販売予定');
assert.equal(later.detail,'');
const scope={window:{}};
vm.runInNewContext(text('menu-art.js'),scope);
const art=scope.window.TokyoMenuArt;
assert.equal(g.tokyoPlaceholder_(art.placeholder),true);
assert.equal(art.label('梅',art.placeholder),'');
assert.equal(art.shared('明太子','シャケ',art.placeholder),false);
assert.equal(art.label('<img>',art.placeholder),'');

const layout=vm.runInNewContext(m.slice(m.indexOf('function allProducts('),m.indexOf('function monitorMode()'))+';allProducts',{innerWidth:1280,innerHeight:720});
for(const [n,cols,rows] of [[4,2,2],[8,4,2],[12,4,3],[18,6,3]]){
  const pages=layout(Array.from({length:n}));
  assert.equal(pages.length,1);
  assert.equal(pages[0].across,cols);
  assert.equal(pages[0].rows,rows);
}

// 業務用一覧と会場モニターの経路を分離する。
assert.doesNotMatch(m,/tokyo(?:Board|Shift|Record)|dailyPick|itemWarning|期間の確認|期限切れ|期限まで|localStorage|sessionStorage|[Aa]dmin[Pp]in|[Ss]taff[Pp]in/);
assert.match(m,/if\(!monitor\)return;/);
assert.match(m,/location\.replace\('\.\/\?'\+q/);
assert.doesNotMatch(text('pop.html'),/itemWarning|期限まであと|dailySave/);
const view=vm.runInNewContext(front+`
  render=()=>{};toast=()=>{};saveSess=()=>{};
  const trace=[];
  call=async(fn,...a)=>{trace.push(fn);return backend[fn](...a)};
  const modal=v=>({querySelector:s=>s.startsWith('#dmCount')?{value:v}:s==='#dmFeedback'?{scrollIntoView(){}}:null,
    querySelectorAll:()=>[],close(){},remove(){}});
  async function operate(k,kind,num){
    const d=S.daily;
    d.dialog=modal(num);d.focusLots=[d.st.items.find(x=>x.key===k)];
    await dailySave(0,kind);
  }
  ;({S,trace,dayInstant,alignDay,itemWarning,warnTag,dailyOpen,dailyRows,dailyActions,dailyOperation,dailyCheck,operate,dailyLoad,forgetDaily,dailyMenuLink,shiftStats})
`,{...env,backend:g,window:{addEventListener(){},scrollTo(){}},localStorage:{getItem:()=>null,setItem:()=>{}}});
const vday={date:today,today,now:today+' 10:00'};
const vi={base:'商品',exp:today+' 10:30',stock:5,ready:true,state:'active',key:'A'};
const time=view.dayInstant(vday.now);
const warning=(patch={},ms=0)=>view.itemWarning({...vi,...patch},vday,time+ms);
assert.equal(warning({},-1),null);
assert.equal(warning().min,30);
assert.equal(warning({},29*60000+59000).min,1);
assert.equal(warning({},30*60000).due,true);
assert.match(view.warnTag(warning()),/expNear.*あと30分/);
assert.match(view.warnTag(warning({},30*60000)),/expLate.*未入力/);
assert.equal(view.itemWarning({...vi,exp:after+' 00:10'},vday,view.dayInstant(today+' 23:40')).min,30);
for(const bad of [{stock:0},{soldOut:{}},{remain:0},{remain:1},{exp:''},{exp:'invalid'}])assert.equal(warning(bad),null);
const state=view.alignDay({...vday,items:[vi,{...vi,exp:today+' 10:50',key:'B'}]});
assert.equal(view.dailyRows(state).length,1);
assert.equal(view.dailyRows(state)[0].lots.length,2);
assert.ok(view.dailyRows(state)[0].warn);
const combined=view.dailyRows(view.alignDay({...vday,items:[vi,{...vi,exp:today+' 09:59',key:'C',state:'ended'}]}))[0];
assert.ok(combined.warn.due);assert.ok(combined.nextWarn&&!combined.nextWarn.due);
assert.equal(view.shiftStats(state).urgent.length,1);
assert.equal(view.dailyActions(vday,vi,time).join(),'sold');
assert.equal(view.dailyActions(vday,vi,time+1800000).join(),'close');
assert.equal(view.dailyActions(vday,{...vi,soldOut:{}},time).join(),'undo');
assert.equal(view.dailyActions({...vday,date:after},vi,time).length,0);
assert.equal(view.dailyActions(vday,{...vi,exp:'',remain:0},time).length,0);
assert.equal(view.dailyActions(vday,{...vi,ready:false},time).length,0);
for(const v of ['','-1','2.5','6','NaN'])assert.equal(view.dailyOperation(vi,'close',v),null);
assert.equal(view.dailyOperation(vi,'close','0').entries[0].n,0);
assert.equal(view.dailyCheck({...state,items:[{...vi,stock:1}]},vi,'sold'),false);
assert.doesNotMatch(view.dailyMenuLink('T1',[today],today),/href=|target=/);
assert.match(view.dailyMenuLink('T1',[today],today,true),/monitor=1/);
(async()=>{
  const {S,trace}=view;
  S.view='login';await view.dailyOpen('T1',today);assert.equal(trace.length,0);
  S.view='main';S.session={tid:'T1',days:[today,after],staff:'検証担当',pin:admin};
  await view.dailyOpen('T1',today);assert.equal(S.daily.st,null);assert.equal(trace.join(),'tokyoShift');
  S.session.pin=k;await view.dailyLoad();assert.equal(S.daily.st.opsVersion,2);
  const old=item('クリームパン',before).key;
  await view.operate(old,'sold');
  assert.equal(!!item('クリームパン',before).soldOut,true);
  assert.equal(cat('クリームパン').state,'active');
  assert.equal(DB[X.SH.LOG].at(-1)[5],'検証担当');
  await view.operate(old,'undo');
  assert.equal(item('クリームパン',before).soldOut,null);
  view.forgetDaily();S.session=null;S.view='adminList';S.admin={pin:admin,list:g.adminList(admin)};
  add(today,'入荷分A','パン','11:00',today+' 00:01');
  await view.dailyOpen('T1',today);assert.equal(trace.includes('tokyoBoard'),true);
  await view.operate(item('入荷分A').key,'close','2');
  assert.equal(item('入荷分A').remain,2);assert.equal(DB[X.SH.CLOSE].at(-1)[8],'管理者');
  await view.operate(old,'sold');assert.equal(DB[X.SH.LOG].at(-1)[5],'管理者');
  assert.equal(cat('クリームパン').state,'active');
  await view.operate(old,'undo');
  S.admin.pin=k;await view.dailyLoad();assert.equal(S.daily.st,null);
  console.log('日別メニューの認証・入荷分・担当者・期限・モニター分離を確認');
})().catch(err=>{console.error(err);process.exitCode=1});

// 公開画面と同じブラウザで購読済みのとき、通知本文にも期限や商品名を載せない。
(async()=>{
  const hooks={},notices=[],clients=[];
  const self={addEventListener:(k,cb)=>{hooks[k]=cb},clients:{matchAll:async()=>clients},registration:{
    scope:'https://example.org/app/',showNotification:(title,options)=>notices.push({title,options})}};
  vm.runInNewContext(text('sw.js')+"\nbuild=async()=>({title:'期限切れ',body:'商品A',tag:'exp'});",{self,URL});
  async function push(){let run;hooks.push({waitUntil:p=>{run=p}});await run;return notices.at(-1)}
  clients.push({url:self.registration.scope+'menu.html?t=T1&monitor=1'});
  assert.doesNotMatch(JSON.stringify(await push()),/期限|商品A/);
  clients[0].url=self.registration.scope+'pop.html';
  assert.equal((await push()).options.silent,true);
  clients[0].url=self.registration.scope+'index.html';
  assert.equal((await push()).options.tag,'exp');
  console.log('会場画面を開いた端末のプッシュ通知を確認');
})().catch(err=>{console.error(err);process.exitCode=1});
