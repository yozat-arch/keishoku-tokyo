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
add(before,'YATSUDOKI バターバウム','パン','10:00',after+' 10:00');
add(before,'チョココアラ','パン','10:00',after+' 10:00');
add(before,'ゼリー','ゼリー','','');
add(before,'期限済み','パン','10:00',before+' 20:00');
add(today,'YATSUDOKI バターバウム','パン','11:00',after+' 13:00');
add(today,'ゼリー2','ゼリー2','','');
add(today,'期限切れ','焼菓子','',today+' 01:00');
add(after,'予定','予定','10:00',after+' 22:00');
let ix=0;
const shift=(date=today)=>g.tokyoShift('T1',k,date);
const put=(op,date=today,id='item-test-'+(++ix))=>g.tokyoRecord('T1',k,date,'検証担当',id,op);
const rec=(store,recv,value=true)=>({kind:'receive',store,recv,value});
const pub=(date=today)=>g.getPopState('T1',date);
const item=(n,origin=today,date=today)=>shift(date).items.find(it=>it.original===n&&it.origin===origin);
{
  let reads=0;
  const books=Object.fromEntries(['quick','staff','admin'].map(key=>[key,{pdf:['JVBERi0',key],sections:[[key]]}]));
  g.HtmlService={createHtmlOutputFromFile(name){
    assert.equal(name,'TokyoGuides');reads++;return {getContent:()=>JSON.stringify(books)};
  }};
  const open=(key,id,code)=>JSON.parse(g.doPost({postData:{contents:JSON.stringify({fn:'tokyoManual',args:[key,id,code]})}}));
  for(const [key,id,code] of [['admin','T1',k],['admin',null,k],['staff',null,k],['quick','T1',admin],['quick','missing',k],['staff','',''],['admin',null,''],['toString','T1',k],[['admin'],'T1',k]]){
    assert.equal(open(key,id,code).ok,false);
  }
  assert.equal(reads,0);
  for(const [id,code,keys] of [['T1',k,['quick','staff']],[null,admin,['quick','staff','admin']]]){
    for(const key of keys)assert.deepEqual(open(key,id,code).result,{pdf:'JVBERi0'+key,sections:[[key]]});
  }
  assert.doesNotMatch(text('menu.html')+text('pop.html'),/tokyoManual|guideLaunch/);
  assert.match(text('menu.html'),/#bentoNote\{color:#bd1832/);
  assert.match(text('index.html'),/\.mealNote\{[^}]*color:#bd1832/);
}
const m=text('menu.html').split('<script>')[1];
const u=vm.runInNewContext(m.split('// 描画と更新')[0]+m.slice(m.indexOf('function screenPages'),m.indexOf('const translations'))+';({catalogOf,businessDay,rangeOf,receipt,screenPages})');
const cats=()=>{const p=pub();return u.catalogOf(p,p.now)};
const cat=n=>cats().find(it=>it.base===n);
eq(pub(after).items[0].state,'upcoming');
eq(item('ゼリー2').state,'waiting');
eq(cat('ゼリー2').state,'waiting');
eq(pub().items.length,4);
eq(shift().items.length,3);
eq(cat('ゼリー').state,'waiting');
reject(()=>put(rec('予定','10:00'),after),/未来/);
reject(()=>g.tokyoShift('T1',admin,today),/正しく/);
reject(()=>g.tokyoBoard(k,'T1',today),/正しく/);
put(rec('パン','10:00'),before);
put(rec('ゼリー',''),before);
eq(item('チョココアラ',before),undefined);
eq(item('ゼリー',before).state,'active');
eq(item('期限済み',before),undefined);
eq(item('YATSUDOKI バターバウム',before).state,'active');
eq(g.tokyoMode_({name:'バターどら焼き',store:'YATSUDOKI'}),'event');
eq(g.tokyoMode_({name:'バターどら焼き',store:'別店舗'}),'day');
eq(g.tokyoMode_({name:'フィナンシェ',store:'YATSUDOKI'}),'event');
eq(g.tokyoMode_({name:'チーズワッフル',store:'パン'}),'day');
const b=item('YATSUDOKI バターバウム',before).key;
reject(()=>put({kind:'low',key:b,value:true}),/確認/);
reject(()=>put({kind:'count',key:b,value:4,was:null}),/確認/);
put(rec('パン','11:00'),today,'req-fixed-key');
put(rec('パン','11:00'),today,'req-fixed-key');
eq(DB['東京販売履歴'].filter(r=>r[2]==='req-fixed-key').length,1);
put(rec('パン','11:00'));
eq(cat('YATSUDOKI バターバウム').state,'active');
eq(cats().filter(x=>x.base==='YATSUDOKI バターバウム').length,1);
put({kind:'sold',entries:[{key:b}]});
eq(item('YATSUDOKI バターバウム',before).state,'ended');eq(cat('YATSUDOKI バターバウム').state,'active');
eq(DB[X.SH.LOG][0][3],before);
put({kind:'undo',key:b});eq(item('YATSUDOKI バターバウム',before).state,'active');
put(rec('ゼリー2',''));eq(cat('ゼリー2').state,'active');
put(rec('ゼリー2','',false));eq(cat('ゼリー2').state,'waiting');
reject(()=>put({kind:'close',entries:[{key:item('ゼリー2').key,n:0}]}),/対象/);
reject(()=>put({kind:'close',entries:[{key:b,n:15}]}),/数量/);
reject(()=>put({kind:'close',entries:[{key:b,n:3}]}),/期限前/);
put({kind:'close',entries:[{key:item('期限切れ').key,n:1}]});
eq(item('期限切れ').remain,1);
eq(DB[X.SH.CLOSE].length,1);
eq(shift().history.some(h=>h.text.includes('売り切れ')),true);
const expired=item('期限切れ').key;
reject(()=>put({kind:'close',entries:[{key:expired,n:4,was:null}]}),/更新/);
eq(item('期限切れ').remain,1);
put({kind:'close',entries:[{key:expired,n:3,was:1}]});
eq(item('期限切れ').remain,3);
eq(shift().history.some(h=>h.text.includes('1個 → 3個')),true);
eq(pub().items.some(i=>['by','name','stock','key','received','tel','addr','pay','amt','actor'].some(k=>k in i)),false);
eq(JSON.stringify(pub()).includes('検証担当'),false);
eq(u.businessDay(today+' 04:59'),before);
eq(u.businessDay(today+' 05:00'),before);
eq(u.businessDay(today+' 07:59'),before);
eq(u.businessDay(today+' 08:00'),today);
eq(u.receipt(today,'07:59'),after+' 07:59');
eq(u.receipt(today,'08:00'),today+' 08:00');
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

// 古い期限を表示したまま詳細を開くと、後から返った新しいデータが無視されていた。
{
  const cache=new Map();
  const localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)};
  const document={...env.document,body:{append(){}},createElement:()=>({
    setAttribute(){},addEventListener(){},showModal(){},close(){},remove(){}
  })};
  vm.runInNewContext(front+`
  ;(async()=>{
    render=renderMain;hideBar=shiftPhotos=salesPrices=toast=saveSess=checkExpiry=()=>{};
    const days=[today,after],session={tid:'T1',name:'東京',staff:'担当',days,today};
    const meals=(date,end)=>({...sample,date,today,days,now:today+' 12:00',
      items:['肉弁当','魚弁当'].map(base=>({key:base,base,origin:date,meal:'player',store:'プレイヤー弁当',
        state:'active',stock:5,ready:true,recv:'11:00',exp:date+' '+end}))});
    setQueue([{tid:'other',id:'pending'}]);
    for(const date of days)LS.set('kDay:T1:'+date,meals(date,'19:00'));
    LS.set('kSessInfo',{...session,date:today});
    enterOffline(session);assert.equal(S.day,null);assert.doesNotMatch(app.innerHTML,/肉弁当/);
    let answer;
    call=async fn=>fn==='staffLogin'?session:new Promise(resolve=>{answer=resolve});
    const waiting=()=>{
      assert.match(app.innerHTML,/販売状況を確認しています/);
      assert.doesNotMatch(app.innerHTML,/dailyPick|19:00/);
      dailyPick(0);assert.equal(S.daily.dialog,null);
    };
    const fresh=()=>{
      assert.match(app.innerHTML,/18:00/);
      for(const name of ['肉弁当','魚弁当']){
        dailyPick(S.daily.rows.findIndex(r=>r.base===name));
        assert.match(S.daily.dialog.innerHTML,/18:00/);
        assert.doesNotMatch(S.daily.dialog.innerHTML,/19:00/);
        dailyDismiss();
      }
    };
    const start=login(session.tid,undefined,session.staff);await Promise.resolve();
    waiting();answer(meals(today,'18:00'));await start;fresh();
    LS.set(dayKey('T1',after),meals(after,'19:00'));
    const next=pickDate(after);waiting();answer(meals(after,'18:00'));await next;fresh();
    const manual=reloadSales();waiting();answer(meals(after,'18:00'));await manual;fresh();
    const first=pickDate(today),late=answer,second=pickDate(after);
    answer(meals(after,'18:00'));await second;late(meals(today,'19:00'));await first;
    assert.equal(S.day.date,after);fresh();
    call=async()=>{throw Error('Failed to fetch')};
    await pickDate(today);assert.equal(S.offline,true);fresh();
    assert.equal(queue()[0].id,'pending');
    console.log('ログイン・営業日切替・再読込・応答順逆転・通信断の一覧と弁当詳細を確認');
  })()`,{...env,document,localStorage,location:{search:''},assert}).catch(e=>{console.error(e);process.exitCode=1});
}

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
  render=()=>salesContext();toast=()=>{};saveSess=()=>{};checkExpiry=()=>{};
  const trace=[];
  call=async(fn,...a)=>{trace.push(fn);return backend[fn](...a)};
  const modal=v=>({querySelector:s=>s.startsWith('#dmCount')?{value:v}:s==='#dmFeedback'?{scrollIntoView(){}}:null,
    querySelectorAll:()=>[],close(){},remove(){}});
  async function operate(k,kind,num){
    const d=S.daily;
    d.dialog=modal(num);d.focusLots=[d.st.items.find(x=>x.key===k)];
    await dailySave(0,kind);
  }
  ;({S,trace,dayInstant,alignDay,itemWarning,warnTag,guideChoices,guideButton,boardOpen,salesContext,salesMatch,salesStats,salesCatalog,salesPhoto,salesHistory,salesSettings,salesPanel,staffMealsHtml,staffMealLot,dishValue,recvHtml,salesFilter,salesNav,dailyRows,dailyActions,dailyOperation,dailyCheck,operate,dailyRead,refreshBoard,loadDay,recordAsAdmin,forgetDaily,dailyMenuLink,shiftStats})
`,{...env,backend:g,window:{...scope.window,addEventListener(){},scrollTo(){}},localStorage:{getItem:()=>null,setItem:()=>{}}});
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
{
  const meal={meal:'player',recv:'11:00'};
  assert.match(view.warnTag(warning(meal)),/あと30分.*11時便/);
  assert.match(view.warnTag(warning(meal,30*60000)),/期限切れ・未入力.*11時便/);
  const morning={...vi,...meal,store:'プレイヤー弁当',base:'肉弁当',exp:today+' 18:00'};
  const evening={...morning,key:'B',recv:'17:00',exp:after+' 00:00'};
  const atExpiry=items=>view.dailyRows(view.alignDay({...vday,now:today+' 18:00',items}))[0];
  assert.equal(atExpiry([morning,evening]).label,'17時便を販売中');
  assert.equal(atExpiry([morning,evening]).warn.batch,'11:00');
  assert.equal(atExpiry([morning,{...evening,soldOut:{}}]).state,'ended');
  const row=(base,group,state)=>({base,group,state,label:'状態',lots:[{base,stock:8,key:base,origin:today}]});
  for(const state of ['upcoming','active','ended']){
    const rows=[row('おにぎり','rice','active'),row('肉弁当','bento',state),row('魚弁当','bento',state)];
    const html=view.salesCatalog({rows,info:{},filter:'',group:'all'});
    assert.match(html,/>お弁当<\/button>.*>おにぎり<\/button>/);
    assert.match(html,/<h2 class="hasMealNote">お弁当.*日替わり.*dailyPick\(1\).*assets\/bento-meat\.jpg.*assets\/bento-fish\.jpg.*<h2>おにぎり/s);
    assert.doesNotMatch(view.salesCatalog({rows,info:{},filter:'',group:'rice'}),/bento-meat/);
  }
  assert.match(view.salesPhoto('肉弁当','','bento'),/bento-meat/);
  assert.doesNotMatch(view.salesPhoto('肉弁当','','other'),/bento-meat/);
  assert.match(view.salesPhoto('魚弁当','original','bento'),/src="original"/);
}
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
const enabled={...vi,discardMin:30};
assert.equal(view.dailyActions(vday,enabled,time-1).join(),'sold');
assert.equal(view.dailyActions(vday,enabled,time).join(),'sold,close');
assert.equal(view.dailyActions(vday,enabled,time+1800000).join(),'close');
for(const x of [{exp:''},{stock:0},{ready:false},{state:'waiting'},{soldOut:{}},{discardMin:0}])
  assert.ok(!view.dailyActions(vday,{...enabled,...x},time).includes('close'));
assert.equal(view.dailyActions(vday,vi,time+1800000).join(),'close');
assert.equal(view.dailyActions(vday,{...vi,soldOut:{}},time).join(),'undo');
assert.equal(view.dailyActions({...vday,date:after},vi,time).length,0);
assert.equal(view.dailyActions(vday,{...vi,exp:'',remain:0},time).length,0);
assert.equal(view.dailyActions(vday,{...vi,ready:false},time).length,0);
for(const v of ['','-1','2.5','6','NaN'])assert.equal(view.dailyOperation(vi,'close',v),null);
assert.equal(view.dailyOperation(vi,'close','0').entries[0].n,0);
assert.equal(view.dailyCheck({...state,items:[{...vi,stock:1}]},vi,'sold'),false);
assert.equal(view.dailyMenuLink('T1',[today],today),'');
assert.doesNotMatch(front,/日別メニュー|現場ダッシュボード|renderDaily\(|function renderBoard/);
assert.equal(view.salesMatch(combined,'due'),true);
assert.equal(view.salesMatch(combined,'soon'),true);
assert.equal(view.salesMatch(combined,'active'),true);
assert.equal(view.salesMatch(combined,'ended'),false);
for(const state of ['waiting','upcoming'])assert.ok(view.salesMatch({state},'waiting'));
for(const state of ['active','low','ended'])assert.equal(view.salesMatch({state},'waiting'),false);
assert.equal(view.salesMatch({state:'active'},'selling'),true);
assert.equal(view.salesMatch({state:'low'},'active'),false);
assert.doesNotMatch(front,/残りわずか|繰越|販売中のみ/);
assert.doesNotMatch(text('pop.html')+text('menu.html'),/残りわずか/);
const clock=vm.runInNewContext(front+';({shopAlert,shopTime,clearBatch,S})',{...env,Date});
assert.equal(clock.shopTime(today,'01:10'),view.dayInstant(after+' 01:10'));
assert.equal(clock.shopTime(today,'07:59'),view.dayInstant(after+' 07:59'));
assert.equal(clock.shopTime(today,'08:00'),view.dayInstant(today+' 08:00'));
const slot=clock.shopTime(today,'12:00');
const reminder=(minutes,more={})=>vm.runInNewContext(front+';shiftNow=()=>at;shopAlert(sample)',{...env,at:slot-minutes*60000,sample:{today,date:today,items:[{store:'店舗A',recv:'12:00',...more}]}});
assert.equal(reminder(31),'');
assert.match(reminder(30),/店舗A.*あと30分/);
assert.equal(reminder(20,{ready:true}),'');
assert.equal(reminder(20,{carry:true}),'');
clock.S.sel.add('test');clock.S.outAt='10:00';clock.S.outNote='別商品';clock.clearBatch();
assert.equal(clock.S.sel.size,0);assert.equal(clock.S.outAt+clock.S.outNote,'');
assert.match(view.dailyMenuLink('T1',[today],today,true),/monitor=1/);
(async()=>{
  const {S,trace}=view;
  S.view='login';assert.equal(view.guideButton(),'');assert.equal(view.salesContext(),null);assert.equal(trace.length,0);
  S.date=today;S.view='main';S.session={tid:'T1',days:[today,after],staff:'検証担当',pin:admin};
  const d=view.salesContext();assert.equal(d.st,null);
  await assert.rejects(view.dailyRead(d),/正しく/);assert.equal(trace.join(),'tokyoShift');
  S.session.pin=k;await view.loadDay();assert.equal(S.daily.st.opsVersion,2);
  d.rows=view.dailyRows(d.st);
  assert.equal(d.rows.filter(r=>r.base==='YATSUDOKI バターバウム').length,1);
  assert.equal(view.salesSettings(d),'');
  assert.equal(view.guideChoices().map(x=>x[0]).join(),'quick,staff');
  assert.match(view.guideButton(),/マニュアル/);
  assert.doesNotMatch(view.salesPanel(d),/管理者設定|販売期間を保存|商品・入荷分の編集/);
  assert.match(view.salesNav(d,view.shiftStats(d.st)),/販売管理.*買い出し・受取.*履歴/s);
  view.salesFilter('ended');assert.equal(d.filter,'ended');
  assert.doesNotMatch(view.salesCatalog(d),/dmCard active/);
  view.salesFilter('ended');assert.equal(d.filter,'');
  assert.match(view.salesCatalog(d),/YATSUDOKI バターバウム/);
  assert.match(view.salesHistory(d.st),/売り切れ取消/);
  assert.equal(await view.recordAsAdmin({kind:'receive'},''),false);
  const old=item('YATSUDOKI バターバウム',before).key;
  assert.doesNotMatch(view.salesNav(d,view.shiftStats(d.st)),/繰越/);
  await view.operate(old,'sold');
  assert.equal(!!item('YATSUDOKI バターバウム',before).soldOut,true);
  assert.equal(cat('YATSUDOKI バターバウム').state,'active');
  assert.equal(DB[X.SH.LOG].at(-1)[5],'検証担当');
  await view.operate(old,'undo');
  assert.equal(item('YATSUDOKI バターバウム',before).soldOut,null);
  view.forgetDaily();S.session=null;S.view='adminList';S.admin={pin:admin,list:g.adminList(admin)};
  add(today,'入荷分A','パン','11:00',today+' 00:01');
  await view.boardOpen(0,today);assert.equal(trace.includes('tokyoBoard'),true);
  assert.equal(S.tab,'record');
  assert.equal(S.daily.admin,true);
  assert.equal(view.guideChoices().map(x=>x[0]).join(),'quick,staff,admin');
  assert.match(view.salesSettings(S.daily),/商品・入荷分の編集/);
  assert.match(view.salesSettings(S.daily),/商品を簡単登録/);
  assert.equal(await view.recordAsAdmin(rec('ゼリー2',''),'受取'),true);
  assert.equal(item('ゼリー2').ready,true);
  assert.equal(S.board.st.history.some(h=>h.by==='管理者'),true);
  assert.equal(S.session,null);
  await view.operate(item('入荷分A').key,'close','2');
  assert.equal(item('入荷分A').remain,2);assert.equal(DB[X.SH.CLOSE].at(-1)[8],'管理者');
  await view.operate(old,'sold');assert.equal(DB[X.SH.LOG].at(-1)[5],'管理者');
  assert.equal(cat('YATSUDOKI バターバウム').state,'active');
  await view.operate(old,'undo');
  const quick={name:'当日パン',price:2,stock:9,exempt:true,start:true};
  const addOne=(body,actor=admin,request='quick-first')=>g.tokyoQuickAdd(actor,'T1',today,request,body);
  assert.throws(()=>addOne(quick,k),/正しく/);
  assert.throws(()=>addOne({...quick,name:'=BAD'}),/商品名/);
  assert.throws(()=>addOne({...quick,price:0}),/整数/);
  assert.throws(()=>addOne({...quick,exempt:false}),/期限/);
  addOne(quick);addOne(quick);
  assert.equal(shift().items.filter(x=>x.base===quick.name).length,1);
  assert.equal(cat(quick.name).state,'active');
  assert.equal(pub().info[quick.name].price,2);
  assert.throws(()=>addOne(quick,admin,'quick-next'),/同じ商品/);
  assert.equal(pub(after).items.some(x=>x.base===quick.name),false);
  S.admin.pin=k;await view.refreshBoard();assert.equal(S.daily.st,null);
  console.log('販売管理の認証・表示・入荷・担当者・期限・管理者設定・モニター分離を確認');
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

// 全日掲示は実在庫と独立。前日完売・追加受取・再完売・期限切れを通して確認する。
{
  const fixture={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date,Math,JSON};
  vm.runInNewContext(stub+'\nthis.data={ctx,DB,X,PROPS}',fixture);
  const {ctx:app,DB:db,X:s,PROPS:props}=fixture.data;
  props.ADMIN_PIN=admin;
  const names=['YATSUDOKI バターバウム プレーン','YATSUDOKI バターバウム ショコラ','フィナンシェ','YATSUDOKI バターどら焼き'];
  const labels=vm.runInNewContext(m.slice(m.indexOf('const translations='),m.indexOf('const categoryEn='))+';translations');
  const jellies=['inゼリー エネルギー','inゼリー ブドウ糖','inゼリー プロテインタンパク質15g','inゼリー ヨーグルトプロテイン','inゼリー マルチビタミンパイナップル','キレートレモンゼリー'];
  for(const name of jellies.filter(x=>x.startsWith('inゼリー '))){
    assert.ok(labels[name]);
    assert.equal(labels[name],labels[name.replace(/^inゼリー /,'ウィダーイン ')]);
  }
  const days=Array.from({length:11},(_,i)=>s.addDay_(today,i-3));
  db[s.SH.TOURN]=[['T2','軽食',k,'有効',new Date()]];
  db[s.SH.STOCK]=days.map(d=>['T2','軽食',d,1,'朝食',8,'パン','10:00',d+' 16:00']);
  for(const [index,n] of names.entries()){
    for(const d of [days[0],today])db[s.SH.STOCK].push(['T2','軽食',d,index+2,n,50,'YATSUDOKI',d===today?'17:00':'',days[10]+' 12:00']);
    db[s.SH.POP].push([n,1,'',new Date()]);
  }
  db[s.SH.STOCK].push(['T2','軽食',days[0],6,'クッキー',70,'YATSUDOKI','',days[1]+' 20:00']);
  for(const [index,n] of jellies.entries()){
    db[s.SH.STOCK].push(['T2','軽食',days[0],index+7,n,30,'ゼリー','','']);
    db[s.SH.POP].push([n,1,'',new Date()]);
  }
  const stock=JSON.stringify(db[s.SH.STOCK]);
  const state=d=>app.tokyoShift('T2',k,d);
  const entry=(d,op)=>app.tokyoRecord('T2',k,d,'検証担当','full-list-'+(++ix),op);
  const staff=(d,n)=>view.dailyRows(state(d)).find(r=>r.base===n);
  const menu=d=>{const published=app.getPopState('T2',d);return u.catalogOf(published,published.now)};
  const sold=(d,n)=>entry(d,{kind:'sold',entries:[{key:state(d).items.find(i=>i.base===n&&i.origin===d).key}]});
  for(const d of days){
    const rows=view.dailyRows(app.tokyoBoard(admin,'T2',d)),list=menu(d);
    for(const n of names.concat(jellies)){
      assert.equal(list.filter(i=>i.base===n).length,1);
      assert.equal(list.find(i=>i.base===n).info.price,1);
      assert.equal(rows.filter(i=>i.base===n).length,1);
      assert.equal(staff(d,n).state,list.find(i=>i.base===n).state);
      if(d>today)assert.equal(staff(d,n).state,'upcoming');
    }
    if(d!==today&&d!==days[0]){
      assert.equal(state(d).items.length,1);
      assert.equal(view.shiftStats(state(d)).batches,d>today?1:0);
      assert.equal(rows.some(x=>x.base==='クッキー'),false);
    }
  }
  assert.equal(app.getPopState('T2',s.addDay_(today,9)).items.length,0);
  const n=names[0];
  entry(days[0],rec('YATSUDOKI',''));
  sold(days[0],n);
  assert.equal(staff(before,n).lots.length,0);
  assert.equal(staff(before,n).label,'売り切れ');
  assert.equal(menu(before).find(v=>v.base===n).detail,'売り切れ');
  assert.equal(staff(today,n).label,'売り切れ');
  assert.equal(staff(today,n).lots.length,1);
  assert.equal(staff(today,names[1]).state,'active');
  assert.equal(menu(today).find(v=>v.base===n).detail,'売り切れ');
  assert.equal(state(today).items.some(i=>i.soldOut),false);
  assert.equal(state(today).history.length,0);
  assert.equal(db[s.SH.LOG].length,1);
  entry(today,rec('YATSUDOKI','17:00'));
  assert.equal(menu(today).find(v=>v.base===n).state,'active');
  assert.equal(staff(today,n).state,'active');
  sold(today,n);
  assert.equal(staff(today,n).label,'売り切れ');
  assert.equal(staff(after,n).label,'売り切れ');
  assert.equal(menu(days[10]).find(v=>v.base===n).detail,'売り切れ');
  assert.equal(state(after).items.length,1);
  assert.equal(state(after).alerts.some(a=>a.store==='YATSUDOKI'),false);
  entry(today,{kind:'undo',key:staff(today,n).lots[0].key});
  assert.equal(staff(today,n).state,'active');
  assert.equal(staff(after,n).state,'upcoming');
  assert.equal(JSON.stringify(db[s.SH.STOCK]),stock);
  db[s.SH.STOCK].filter(r=>r[4]===n).forEach(r=>r[8]=before+' 22:00');
  const ended=app.tokyoView_({id:'T2'},today,app.tokyoData_({id:'T2'}));
  assert.equal(view.dailyRows(ended).find(r=>r.base===n).label,'販売終了');
  const pubData=app.getPopState('T2',after);
  assert.equal(pubData.items.some(i=>'key' in i||'stock' in i||'by' in i),false);
  const jelly=jellies[0];
  entry(days[0],rec('ゼリー',''));
  assert.equal(staff(today,jelly).state,'active');
  sold(days[0],jelly);
  for(const d of days.slice(1)){
    const row=staff(d,jelly),card=menu(d).find(i=>i.base===jelly);
    assert.equal(row.label,'売り切れ');
    assert.equal(row.lots.length,0);
    assert.equal(row.warn,undefined);
    assert.equal(card.state,'ended');
    assert.equal(card.detail,'売り切れ');
    assert.equal(card.info.price,1);
    assert.equal(state(d).alerts.some(a=>a.store==='ゼリー'),false);
    assert.equal(state(d).items.some(i=>i.base===jelly),false);
  }
  assert.equal(staff(today,jellies[1]).state,'active');
  assert.equal(db[s.SH.LOG].filter(r=>r[4]===jelly).length,1);
  db[s.SH.STOCK].push(['T2','軽食',today,12,jelly,10,'ゼリー','17:00','']);
  assert.equal(staff(today,jelly).label,'売り切れ');
  entry(today,rec('ゼリー','17:00'));
  assert.equal(staff(today,jelly).state,'active');
  assert.equal(menu(today).find(i=>i.base===jelly).state,'active');
  console.log('ゼリー6品・焼き菓子4品の全11日表示・完売継続・追加受取・取消・期限・集計を確認');
}

// モニターの送り・戻しでだけ動かし、通信による更新・連打・動きの軽減時は即座に入れ替える。
{
  const calls=[];
  let reduced=false,busy=false;
  const element=()=>({
    classList:{contains:()=>true},setAttribute(){},
    remove(){this.removed=true},getAnimations:()=>busy?[{}]:[],
    animate(frames,options){const anim={frames,options};calls.push(anim);return anim},
    querySelector:element,querySelectorAll:()=>[element(),element(),element(),element()]
  });
  const stage={lastElementChild:element(),replaceChildren(...els){this.lastElementChild=els.at(-1)}};
  const show=vm.runInNewContext(m.slice(m.indexOf('function showPage('),m.indexOf('function screenRender('))+';showPage',
    {innerWidth:1280,byId:()=>stage,document:{createElement:element},window:{matchMedia:()=>({matches:reduced})},overview:false});
  for(const direction of [1,-1]){
    const old=stage.lastElementChild;
    show('ページ',direction,2);
    const [out,heading,a,b]=calls;
    assert.equal(calls.length,6);
    assert.equal(out.frames.at(-1).opacity,0);
    assert.ok(out.options.duration<=heading.options.delay);
    assert.equal(a.frames[0].transform.includes('(-'),direction<0);
    assert.equal(out.frames.at(-1).transform.includes('(-'),direction>0);
    assert.equal(a.options.delay<b.options.delay,direction>0);
    assert.ok(calls.slice(1).every(c=>c.options.delay+c.options.duration<1000));
    out.onfinish();assert.equal(old.removed,true);calls.length=0;
  }
  show('販売状況の更新',0,2);
  reduced=true;show('動きを軽減',1,2);
  reduced=false;busy=true;show('連続タップ',-1,2);
  assert.equal(calls.length,0);
  assert.equal(stage.lastElementChild.innerHTML,'連続タップ');
  console.log('モニターの往復、順次表示、連続操作、動きの軽減、静かな在庫更新を確認');
}

// ポップコーンは最初の事前搬入だけを持ち、追加の入荷や期限通知を作らない。
{
  const fixture={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date,Math,JSON};
  vm.runInNewContext(stub+'\nthis.data={ctx,DB,X,PROPS}',fixture);
  const {ctx:app,DB:db,X:s,PROPS:props}=fixture.data;
  props.ADMIN_PIN=admin;
  const days=Array.from({length:11},(_,i)=>s.addDay_(today,i-4)),store='myEureka';
  const options=['サワークリーム','キャラメル','チーズ','BBQ','トマト','ココアモルト'];
  const names=['小 30g','大 70g'].flatMap(size=>options.map(f=>'ポップコーン '+size+' '+f));
  db[s.SH.TOURN]=[['T3','軽食',k,'有効',new Date()]];
  db[s.SH.STOCK]=days.map(d=>['T3','軽食',d,1,'パン',8,'パン','10:00',d+' 16:00']);
  for(const [j,n] of names.entries()){
    db[s.SH.STOCK].push(['T3','軽食',days[0],j+2,n,'',store,'','','事前搬入']);
    db[s.SH.POP].push([n,j<6?1:2,'',new Date()]);
  }
  db[s.SH.RECV]=[['T3','軽食',days[0],store,'','受取済み',new Date(),'事前搬入',new Date()]];
  const state=d=>app.tokyoShift('T3',k,d);
  const menu=d=>{const p=app.getPopState('T3',d);return u.catalogOf(p,p.now).filter(i=>i.group==='popcorn')};
  const staff=d=>view.dailyRows(state(d)).filter(i=>i.group==='popcorn');
  const record=op=>app.tokyoRecord('T3',k,today,'検証担当','pop-test-'+(++ix),op);
  assert.equal(app.tokyoMode_({name:names[0],store:'別店舗'}),'day');
  assert.equal(app.tokyoMode_({name:'パン',store}),'day');
  for(const d of days){
    const st=state(d),items=st.items.filter(i=>i.store===store);
    assert.equal(items.length,d>today?0:names.length);
    assert.ok(items.every(i=>i.ready&&!i.recv&&!i.exp&&i.origin===days[0]&&i.mode==='event'));
    assert.equal(st.alerts.some(a=>a.store===store),false);
    assert.equal(staff(d).length,2);
    assert.ok(staff(d).every(r=>r.flavors.length===6));
    assert.ok(items.every(i=>i.untracked&&i.stock===''));
    assert.equal(menu(d).length,6);
    assert.ok(menu(d).every(r=>r.sizes.length===2));
    assert.equal(menu(d).map(p=>p.flavor).join(),options.join());
    assert.ok(menu(d).every(r=>r.sizes[0].info.price===1&&r.sizes[1].info.price===2));
    assert.ok(menu(d).every(r=>r.state===(d===today?'active':d<today?'ended':'upcoming')));
  }
  const card=vm.runInNewContext(m.slice(m.indexOf('function popcornCard('),m.indexOf('function card('))+';popcornCard',{esc:String,icon:()=>''});
  for(const [w,h] of [[1280,720],[1920,1080],[720,1280],[390,844]]){
    const pages=u.screenPages(menu(today),w,h);
    assert.equal(pages.length,1);
    assert.equal(pages[0].entries.length,6);
    assert.equal(pages[0].across,w>h?3:2);
  }
  const first=state(today).items.find(i=>i.base===names[0]);
  assert.equal(view.dailyActions(state(today),first).join(),'sold');
  record({kind:'sold',entries:[{key:first.key}]});
  for(const d of days.filter(d=>d>=today)){
    assert.equal(staff(d).flatMap(r=>r.flavors).find(r=>r.base===names[0]).label,'売り切れ');
    assert.equal(menu(d).flatMap(r=>r.sizes).find(r=>r.base===names[0]).detail,'売り切れ');
    assert.equal(menu(d).flatMap(r=>r.sizes).filter(r=>r.detail==='売り切れ').length,1);
    assert.equal(menu(d).filter(r=>r.detail==='売り切れ').length,0);
  }
  assert.equal(menu(today).flatMap(r=>r.sizes).find(r=>r.base===names[6]).state,'active');
  const one=menu(today)[0];
  assert.equal(one.state,'active');
  assert.equal((card(one).match(/data-pop-photo/g)||[]).length,1);
  assert.equal((card(one).match(/ gone/g)||[]).length,1);
  assert.match(card(one),/小 30g 1枚 売り切れ/);assert.match(card(one),/大 70g 2枚 販売中/);
  const other=state(today).items.find(i=>i.base===names[6]);
  record({kind:'sold',entries:[{key:other.key}]});
  assert.equal(menu(today)[0].state,'ended');
  assert.equal(menu(after)[0].detail,'売り切れ');
  assert.equal((card(menu(today)[0]).match(/ gone/g)||[]).length,2);
  record({kind:'undo',key:first.key});
  assert.match(card(menu(today)[0]),/大 70g 2枚 売り切れ/);
  record({kind:'undo',key:other.key});
  assert.equal(menu(today).flatMap(r=>r.sizes).find(r=>r.base===names[0]).state,'active');
  assert.equal(db[s.SH.STOCK].filter(r=>r[6]===store).length,names.length);
  const group=menu(today);
  const pages=layout([...Array.from({length:17},()=>({})),{},...group]);
  assert.ok(pages.some(page=>group.every(row=>page.entries.includes(row))));
  assert.ok(art.shared(names[0],names[6],'共通'));
  assert.ok(!art.shared(names[0],names[7],'別の味'));
  record({kind:'sold',entries:state(today).items.filter(i=>names.slice(0,6).includes(i.base)).map(i=>({key:i.key}))});
  for(const d of days.filter(d=>d>=today)){
    const all=menu(d);
    assert.ok(all.every(r=>r.sizes[0].detail==='売り切れ'&&!r.sizes[1].detail));
    assert.equal(staff(d).filter(r=>r.label==='売り切れ').length,1);
    assert.ok(all.every(r=>r.state===(d===today?'active':'upcoming')));
  }
  db[s.SH.STOCK].find(r=>r[4]===names[6])[5]=0;
  assert.equal(state(today).items.some(i=>i.base===names[6]),false);
  assert.equal(menu(today).flatMap(r=>r.sizes).find(r=>r.base===names[6]).state,'ended');
  const single=u.catalogOf({date:today,items:[{base:names[6],state:'active',store}],info:{[names[6]]:{price:2,img:true}}},today+' 10:00')[0];
  assert.equal(single.photo,names[6]);
  assert.equal(single.sizes.length,1);
  assert.doesNotMatch(card(single),/小 30g/);
  console.log('モニターの6味・サイズ別表示・片方と両方の完売・取消を確認');
  console.log('ポップコーンの初回搬入・全11日掲示・売り切れ・取消・他サイズの独立性を確認');
}

// 納品弁当。実データを含めず、日付の切替、認証境界、便単位の記録を検証する。
{
  const day='2026-12-25',next='2026-12-26';
  let now;
  const at=(hm,date=day)=>{now=Date.parse(date+'T'+hm+':00+09:00')};
  at('10:30');
  class Clock extends Date{constructor(...a){super(...(a.length?a:[now]))} static now(){return now}}
  const fixture={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date:Clock,Math,JSON};
  vm.runInNewContext(stub+'\nthis.data={ctx,DB,X,PROPS}',fixture);
  const {ctx:app,DB:db,X:s,PROPS:props}=fixture.data;
  props.ADMIN_PIN=admin;
  db[s.SH.TOURN]=[['T4','軽食',k,'有効',new Clock()]];
  db[s.SH.STOCK]=[day,next].map(d=>['T4','軽食',d,1,'パン',8,'パン','','']);
  const meals=db[s.SH.MEAL]=[];
  for(const h of ['11:00','17:00','22:00']){
    for(const type of ['スタッフ','肉','魚']){
      const staff=type==='スタッフ';
      meals.push(['T4','軽食',day,type,type+'弁当（'+h+'）',staff?10:5,staff?'スタッフ弁当':'プレイヤー弁当',h,'',
        ...(staff?['主菜A',1,'副菜A','主菜B',2,'副菜B','丼C',3,'丼D',4]:[])]);
    }
  }
  const staff=(d=day)=>app.tokyoShift('T4',k,d),pub=(d=day)=>app.getPopState('T4',d);
  const act=(op,d=day)=>app.tokyoRecord('T4',k,d,'担当','meal-test-'+(++ix),op);
  const sold=key=>({kind:'sold',entries:[{key}]});
  const close=(key,n,was=null)=>({kind:'close',entries:[{key,n,was}]});
  const menu=(d=day)=>{const p=pub(d);return u.catalogOf(p,p.now).filter(x=>x.group==='bento')};
  // 便を個別に復元しながら、サーバー時刻で実際の記録・再読込まで検証する。
  for(const [j,expires] of [day+'T19:00',next+'T01:00',next+'T06:00'].entries()){
    const due=Date.parse(expires+':00+09:00');
    for(const minutes of [31,30,1,0,-1]){
      const snapshot=Object.entries(db).map(([key,rows])=>[key,rows.slice()]);
      now=due-minutes*60000;
      const before=staff(),meal=before.staffMeals[j],action=view.dailyOperation(meal,'close',[1,null,2,1]);
      assert.equal(view.dailyActions(before,meal,now).includes('close'),minutes<=30);
      if(minutes>30)assert.throws(()=>act(action),/期限前/);
      else{
        act(action);
        const saved=staff().staffMeals[j];
        assert.equal(saved.earlyDiscard,minutes>0);
        assert.equal(saved.remain,4);assert.equal(saved.state,'ended');
        assert.equal(saved.dishWaste.join(),'1,0,2,1');
        assert.equal(saved.soldOut,null);
        const row=db[s.SH.CLOSE].at(-1);
        assert.equal(row.length,14);assert.equal(row[2],day);
        assert.equal(row[5],4);assert.equal(row[7],'');assert.equal(row.slice(10).join(),'1,0,2,1');
      }
      for(const [name,rows] of snapshot)db[name]=rows;
    }
  }
  at('10:30');
  console.log('3便 × 期限31分前・30分前・1分前・期限時刻・1分後の15通りで保存と再読込を検証');
  const early=staff(),[a,b,c]=early.staffMeals;
  assert.equal(early.items.filter(i=>i.meal).length,6);
  assert.equal(early.staffMeals.length,3);
  assert.equal(a.exp,day+' 19:00');assert.equal(b.exp,next+' 01:00');assert.equal(c.exp,next+' 06:00');
  const expected={'11:00':day+' 18:00','17:00':next+' 00:00','22:00':next+' 05:00'};
  for(const p of early.items.filter(i=>i.meal))assert.equal(p.exp,expected[p.recv]);
  for(const p of pub().items.filter(i=>i.store==='プレイヤー弁当'))assert.equal(p.exp,expected[p.recv]);
  const checkAlert=(state,store,at)=>{
    assert.equal(state.alerts.length,1);
    const alert=state.alerts[0];
    assert.equal(alert.store,store);assert.equal(alert.kind,'exp');
    assert.equal(alert.at,at);assert.equal(alert.min,30);
  };
  assert.equal(a.dishes.length,4);assert.equal(a.dishes.reduce((n,it)=>n+it.n,0),a.stock);
  assert.equal(app.tokyoBoard(admin,'T4',day).staffMeals[0].dishes[1].side,'副菜B');
  assert.equal(early.alerts.length,0);
  assert.ok(menu().every(i=>i.state==='upcoming'));
  assert.throws(()=>act({kind:'receive',store:a.store,recv:a.recv,value:true}),/受取/);
  assert.throws(()=>act(sold(a.key)),/規定時刻/);
  assert.throws(()=>act(close(a.key,1)),/期限前/);
  const initial=pub();
  assert.doesNotMatch(JSON.stringify(initial),/スタッフ|主菜|副菜|丼C|dishes|stock|alerts/);
  assert.equal(u.catalogOf({date:day,items:[a]},day+' 11:00').length,0);
  assert.equal(u.catalogOf(initial,day+' 11:00').filter(i=>i.group==='bento'&&i.state==='active').length,2);
  at('11:00');
  const live=staff(),meat=live.items.find(i=>i.base==='肉弁当');
  assert.equal(live.staffMeals[0].state,'active');
  assert.equal(menu().length,2);assert.ok(menu().every(i=>i.info.price===2&&i.state==='active'));
  assert.match(view.staffMealsHtml({st:live}),/主菜A[\s\S]+副菜B[\s\S]+丼D/);
  assert.match(view.salesNav({st:live,rows:[]},view.shiftStats(live)),/スタッフ弁当/);
  assert.doesNotMatch(view.recvHtml(live),/弁当/);
  assert.equal(view.shiftStats(live).batches,1);
  assert.equal(act(sold(a.key)).staffMeals[0].soldOut.time,'11:00');
  assert.equal(menu().length,2);assert.ok(menu().every(i=>i.state==='active'));
  assert.equal(db[s.SH.LOG].length,1);assert.match(staff().history[0].text,/配布終了/);
  assert.equal(act({kind:'undo',key:a.key}).staffMeals[0].soldOut,null);
  act(sold(meat.key));assert.equal(menu().filter(i=>i.state==='active').length,1);
  at('16:30');assert.equal(staff().alerts.length,0);
  at('17:00');assert.ok(menu().every(i=>i.state==='active'));
  at('17:29');assert.equal(staff().alerts.length,0);
  const fish=staff().items.find(i=>i.base==='魚弁当'&&i.recv==='11:00');
  assert.throws(()=>act({...close(fish.key,1),at:now+600000}),/期限前/);
  at('17:30');checkAlert(staff(),'プレイヤー弁当','18:00');
  assert.equal(view.itemWarning(fish,staff(),now).min,30);
  assert.equal(view.dailyActions(staff(),fish,now).join(),'sold,close');
  const logs=db[s.SH.LOG].length,closedBefore=db[s.SH.CLOSE].length;
  const record=()=>app.tokyoRecord('T4',k,day,'担当','discard-once',close(fish.key,3));
  const earlyFish=record().items.find(i=>i.key===fish.key);
  assert.equal(earlyFish.state,'ended');assert.equal(earlyFish.earlyDiscard,true);
  assert.equal(earlyFish.exp,day+' 18:00');assert.equal(earlyFish.remain,3);
  assert.equal(view.itemWarning(earlyFish,staff(),now),null);
  assert.equal(view.dailyActions(staff(),earlyFish,now).join(),'close');
  assert.equal(staff().alerts.length,0);
  record();assert.equal(db[s.SH.CLOSE].length,closedBefore+1);
  assert.equal(db[s.SH.CLOSE].at(-1)[7],'');assert.equal(db[s.SH.LOG].length,logs);
  assert.equal(pub().items.find(i=>i.base==='魚弁当'&&i.recv==='11:00').state,'ended');
  assert.equal(pub().items.find(i=>i.base==='魚弁当'&&i.recv==='17:00').state,'active');
  assert.doesNotMatch(JSON.stringify(pub()),/earlyDiscard|discardMin|廃棄|スタッフ/);
  assert.throws(()=>act(sold(fish.key)),/残数/);
  assert.throws(()=>act(close(fish.key,2)),/別の担当/);
  const fixed=act(close(fish.key,2,3));
  assert.equal(fixed.items.find(i=>i.key===fish.key).remain,2);
  assert.ok(fixed.history.some(h=>h.text.includes('期限前廃棄 2個')));
  assert.equal(db[s.SH.CLOSE].length,closedBefore+1);
  at('18:00');assert.equal(view.itemWarning(fish,staff(),now).due,true);
  assert.throws(()=>act(sold(fish.key)),/消費期限/);
  assert.ok(menu().every(i=>i.state==='active')); // 17時便は販売中
  const dishOp=(idx,counts)=>view.dailyOperation(staff().staffMeals[idx],'close',counts);
  assert.equal(view.dishValue('３'),3);assert.equal(view.dishValue('  '),null);
  assert.ok(Number.isNaN(view.dishValue('1.5')));
  for(const invalid of [[null,null,null,null],[1,2],[2,0,0,0],[0,-1,0,0],[0,0,0.5,0],[0,0,0,5]])
    assert.equal(dishOp(0,invalid),null);
  at('18:29');assert.equal(staff().alerts.length,0);
  assert.throws(()=>act(dishOp(0,[1,0,1,1])),/期限前/);
  const staffActions=i=>view.dailyActions(staff(),staff().staffMeals[i],now);
  const staffLot=i=>view.staffMealLot({st:staff()},staff().staffMeals[i],0,staffActions(i),view.itemWarning(staff().staffMeals[i],staff(),now));
  assert.equal(staffActions(0).join(),'sold');
  assert.match(staffLot(0),/disabled>廃棄数を入力[\s\S]*18:30/);
  assert.throws(()=>act({...close(a.key,2),at:now+600000}),/期限前/);
  at('18:30');checkAlert(staff(),'スタッフ弁当','19:00');
  assert.equal(staffActions(0).join(),'sold,close');
  assert.match(staffLot(0),/売り切れ（配布終了）を記録[\s\S]*廃棄数を入力[\s\S]*dmCount0[\s\S]*廃棄数を登録して配布終了/);
  assert.match(view.staffMealsHtml({st:staff()}),/mealOpen[\s\S]*dailyPick\(0,true\)/);
  assert.equal((staffLot(0).match(/class="dishLine"/g)||[]).length,4);
  assert.match(staffLot(0),/主菜A[\s\S]*主菜B[\s\S]*丼C[\s\S]*丼D/);
  const malformed=patch=>{const op=dishOp(0,[1,1,null,1]);Object.assign(op.entries[0],patch);return op};
  assert.throws(()=>act(malformed({dishWaste:[2,0,0,1]})),/廃棄数/);
  assert.throws(()=>act(malformed({dishWaste:[0,-1,0,4]})),/廃棄数/);
  assert.throws(()=>act(malformed({dishWaste:[1,1,0.5,0.5]})),/廃棄数/);
  assert.throws(()=>act(malformed({n:2})),/合計/);
  assert.throws(()=>act(malformed({dishMenu:[]})),/献立/);
  assert.throws(()=>act(malformed({dishWaste:[1,2]})),/献立/);
  assert.throws(()=>act(close(a.key,11)),/数量/);
  assert.throws(()=>act(close(a.key,-1)),/数量/);
  assert.throws(()=>act(close(a.key,0.5)),/数量/);
  assert.throws(()=>act(close(b.key,1)),/期限前/);
  assert.doesNotMatch(JSON.stringify(pub()),/スタッフ|主菜|alerts|期限/);
  at('19:00');assert.equal(staff().staffMeals[0].state,'ended');
  assert.throws(()=>act(sold(a.key)),/消費期限/);
  assert.throws(()=>act(close(a.key,11)),/数量/);
  assert.equal(staffActions(0).join(),'close');assert.doesNotMatch(staffLot(0),/dmSell/);
  const done=act(close(a.key,4));
  assert.equal(done.staffMeals[0].remain,4);assert.equal(db[s.SH.CLOSE].length,2);
  assert.throws(()=>act(close(a.key,2)),/別の担当/);
  assert.equal(done.staffMeals[0].dishWaste,null);
  assert.match(staffLot(0),/以前の記録は合計4食のみ/);
  assert.equal(act(dishOp(0,[1,null,null,1])).staffMeals[0].remain,2);
  assert.equal(staff().staffMeals[0].dishWaste.join(), '1,0,0,1');
  assert.equal(db[s.SH.CLOSE].find(r=>r[3]===a.original)[5],2);
  at('23:30');checkAlert(staff(),'プレイヤー弁当','00:00');
  at('00:00',next);
  assert.ok(staff().items.filter(i=>i.recv==='17:00').every(i=>i.state==='ended'));
  assert.ok(menu().every(i=>i.state==='active')); // 22時便
  at('00:29',next);assert.throws(()=>act(dishOp(1,[1,0,0,0])),/期限前/);
  at('00:30',next);assert.equal(staffActions(1).join(),'sold,close');
  const earlyParts=dishOp(1,[1,null,2,null]);
  const staffEarly=()=>app.tokyoRecord('T4',k,day,'担当','early-staff',earlyParts);
  const staffCount=db[s.SH.CLOSE].length,staffSold=db[s.SH.LOG].length;
  const resultStaff=staffEarly();staffEarly();
  assert.equal(db[s.SH.CLOSE].length,staffCount+1);
  assert.equal(db[s.SH.LOG].length,staffSold);
  assert.equal(resultStaff.staffMeals[1].earlyDiscard,true);
  assert.equal(resultStaff.staffMeals[1].remain,3);
  assert.equal(resultStaff.staffMeals[1].state,'ended');
  assert.equal(resultStaff.staffMeals[1].soldOut,null);
  assert.equal(resultStaff.staffMeals[2].state,'active');
  assert.equal(resultStaff.staffMeals[0].remain,2);
  assert.equal(resultStaff.alerts.length,0);
  assert.equal(staffActions(1).join(),'close');
  assert.ok(resultStaff.history.some(h=>h.text.includes('期限前廃棄 3食')));
  assert.doesNotMatch(JSON.stringify(pub()),/スタッフ|earlyDiscard|discardMin|廃棄/);
  assert.throws(()=>act(sold(b.key)),/残数/);
  assert.throws(()=>act(close(b.key,1)),/別の担当/);
  assert.equal(resultStaff.staffMeals[1].dishWaste.join(),'1,0,2,0');
  assert.equal(db[s.SH.CLOSE].at(-1).slice(10,14).join(),'1,0,2,0');
  assert.match(staffLot(1),/value="2"/);
  assert.match(view.staffMealsHtml({st:staff()}),/廃棄 2食/);
  const stale=dishOp(1,[0,0,0,0]);
  const updated=act(dishOp(1,[null,2,1,null]));
  assert.equal(updated.staffMeals[1].remain,3);
  assert.equal(updated.staffMeals[1].dishWaste.join(),'0,2,1,0');
  assert.equal(view.dailyCheck(updated,resultStaff.staffMeals[1],'close'),false);
  assert.throws(()=>act(stale),/別の担当/);
  assert.throws(()=>act(close(b.key,0,3)),/別の担当/);
  assert.equal(act(dishOp(1,[0,null,null,null])).staffMeals[1].remain,0);
  assert.equal(staff().staffMeals[1].dishWaste.join(),'0,0,0,0');
  assert.equal(db[s.SH.CLOSE].length,staffCount+1);
  assert.equal(db[s.SH.CLOSE].find(r=>r[3]===a.original).slice(10,14).join(),'1,0,0,1');
  assert.doesNotMatch(JSON.stringify(pub()),/dishWaste|dishMenu|dishes|スタッフ/);
  assert.equal(staff().staffMeals[1].state,'ended');
  at('01:00',next);assert.equal(staff().staffMeals[1].state,'ended');
  at('04:30',next);checkAlert(staff(),'プレイヤー弁当','05:00');
  at('04:59',next);assert.equal(menu().filter(i=>i.state==='active').length,2);
  at('05:00',next);
  const sameDay=staff(),pending=sameDay.items.filter(i=>i.meal&&i.recv==='22:00');
  assert.equal(sameDay.today,day);assert.equal(pending.length,2);assert.equal(menu(next).length,0);
  assert.equal(sameDay.staffMeals[2].state,'active');
  for(const it of pending){
    assert.equal(it.state,'ended');assert.equal(it.origin,day);
    assert.equal(view.dailyActions(sameDay,it,now).join(','),'close');
    assert.throws(()=>act(sold(it.key)),/消費期限/);
    act(close(it.key,1));assert.equal(db[s.SH.CLOSE].at(-1)[2],day);
  }
  at('05:29',next);assert.throws(()=>act(dishOp(2,[0,1,2,0])),/期限前/);
  at('05:30',next);assert.equal(staff().staffMeals[2].key,c.key);
  checkAlert(staff(),'スタッフ弁当','06:00');assert.equal(staffActions(2).join(),'sold,close');
  assert.equal(menu(next).length,0);
  act({...sold(c.key),time:'05:29'});assert.equal(db[s.SH.LOG].at(-1)[3],day);
  assert.equal(app.tokyoWhen_(db[s.SH.LOG].at(-1)[10]),next+' 05:29');
  act({kind:'undo',key:c.key});
  at('06:00',next);assert.equal(staff().staffMeals[2].state,'ended');
  act(dishOp(2,[null,null,3,null]));assert.equal(db[s.SH.CLOSE].at(-1)[2],day);
  assert.equal(db[s.SH.CLOSE].at(-1).slice(10,14).join(),'0,0,3,0');
  assert.equal(app.tokyoBoard(admin,'T4',day).staffMeals[2].dishWaste.join(),'0,0,3,0');
  assert.equal(staff().staffMeals[2].earlyDiscard,false);
  console.log('スタッフ弁当の献立別廃棄、各便の期限31分前・30分前・期限後、旧記録、同数の訂正と再送を確認');
  assert.equal(staff().staffMeals[2].remain,3);
  at('07:59',next);assert.equal(staff().today,day);
  assert.equal(app.getPopState('T4').date,day);
  assert.ok(staff().history.some(h=>h.text.includes('期限切れ')));
  at('08:00',next);assert.equal(staff().today,next);
  assert.equal(app.getPopState('T4').date,next);
  assert.equal(staff(next).items.filter(i=>i.meal).length,0);
  assert.equal(staff(next).staffMeals.length,0);assert.equal(staff().staffMeals[2].remain,3);
  at('11:30',next);
  db[s.SH.STOCK].push(['T4','軽食',next,2,'当日パン',4,'売店','10:00',next+' 12:00']);
  const bread=staff(next).items.find(i=>i.base==='当日パン');
  assert.throws(()=>act(close(bread.key,0),next),/販売中/);
  act({kind:'receive',store:'売店',recv:'10:00',value:true},next);
  assert.throws(()=>act(close(bread.key,5),next),/数量/);
  const zero=act(close(bread.key,0),next).items.find(i=>i.key===bread.key);
  assert.equal(zero.state,'ended');assert.equal(zero.remain,0);
  assert.equal(zero.soldOut,null);assert.equal(zero.earlyDiscard,true);
  assert.equal(u.catalogOf(pub(next),next+' 11:30').find(i=>i.base==='当日パン').state,'ended');
  console.log('期限前廃棄の時間・受取・併売・再送・訂正・完売との分離を確認');
  console.log('肉・魚7時間、スタッフ8時間、各便の30分前警告、翌5時の販売終了・廃棄記録を確認');
}

// 会場は弁当・おにぎりを先頭にする。残りの順と既存の画像を保つ。
{
  const items=[
    {base:'フィナンシェ',state:'active'},
    {base:'魚弁当',store:'プレイヤー弁当',state:'ended',sold:true},
    {base:'ゼリー',state:'upcoming',recv:'18:00'},
    {base:'梅',store:'おにぎり',state:'ended',sold:true},
    {base:'肉弁当',store:'プレイヤー弁当',state:'active'},
    {base:'パン',state:'active'}
  ];
  const list=u.catalogOf({date:today,items},today+' 12:00');
  assert.equal(list.map(p=>p.base).join(','),'肉弁当,魚弁当,梅,フィナンシェ,パン,ゼリー');
  assert.equal(u.screenPages(list,1920,1080).map(p=>p.group).join(','),'bento,rice,bread,sweet,jelly');
  const card=vm.runInNewContext(m.slice(m.indexOf('function card('),m.indexOf('async function photoSource('))+';card',
    {esc:String,translations:{},icon:()=>'',window:{},stateEn:{}});
  for(const [idx,kind] of ['meat','fish'].entries()){
    const p=list[idx],image='assets/bento-'+kind+'.jpg';
    assert.ok(fs.existsSync(path.join(root,image)));
    assert.ok(card(p).includes(image));
    assert.ok(!card({...p,info:{img:true}}).includes(image));
  }
  assert.ok(!card(list[2]).includes('assets/bento-'));
  assert.match(text('menu.html'),/お弁当の写真はイメージです。内容は日替わりです/);
  console.log('会場の表示順、弁当の参考画像と日替わり注記を確認');
}

// 事前仕入れ済みの年越しそばは営業日ごとに販売。翌日には売り切れを引き継がない。
{
  const dates=['2026-12-30','2026-12-31','2027-01-01','2027-01-02'];
  let now=Date.parse(dates[1]+'T15:00:00+09:00');
  class Clock extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
  const box={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date:Clock,Math,JSON};
  vm.runInNewContext(stub+'\nthis.data={ctx,DB,X,PROPS}',box);
  const {ctx:app,DB:db,X:s,PROPS:props}=box.data;
  props.ADMIN_PIN=admin;
  const name='【くじ付】年越しそば',store='年末年始限定';
  db[s.SH.TOURN]=[['T4','軽食',k,'有効',new Clock()]];
  db[s.SH.STOCK]=dates.map(d=>['T4','軽食',d,1,'肉弁当',10,'プレイヤー弁当','','']);
  for(const d of dates.slice(1,3))db[s.SH.STOCK].push(['T4','軽食',d,2,name,'',store,'','']);
  db[s.SH.POP]=[[name,2,'',new Clock()]];
  const shift=d=>app.tokyoShift('T4',k,d);
  const menu=d=>{const p=app.getPopState('T4',d);return u.catalogOf(p,p.now)};
  const record=(d,op)=>app.tokyoRecord('T4',k,d,'検証担当','soba-test-'+(++ix),op);
  for(const d of [dates[0],dates[3]]){
    assert.ok(!menu(d).some(p=>p.base===name));
    assert.equal(menu(d)[0].group,'bento');
    assert.ok(!shift(d).items.some(it=>it.base===name));
  }
  for(const d of dates.slice(1,3)){
    const st=shift(d),lot=st.items.find(it=>it.base===name);
    assert.ok(lot.ready&&lot.untracked&&lot.stock===''&&!lot.recv&&!lot.exp&&!lot.carry&&lot.mode==='day');
    assert.ok(!st.alerts.some(a=>a.store===store));
    assert.doesNotMatch(view.recvHtml(st),/年越しそば/);
    const list=menu(d);
    assert.equal(list[0].base,name);
    assert.equal(list[0].info.price,2);
    assert.equal(u.screenPages(list,1920,1080)[0].group,'soba');
    for(const data of [st,app.tokyoBoard(admin,'T4',d)]){
      const html=view.salesCatalog({rows:view.dailyRows(data),info:{},filter:'',group:'all'});
      assert.match(html,/<h2>年末年始限定.*年越しそば.*<h2 class="hasMealNote">お弁当/s);
    }
  }
  assert.equal(menu(dates[1])[0].state,'active');
  assert.equal(menu(dates[2])[0].state,'upcoming');
  assert.throws(()=>record(dates[1],rec(store,'',false)),/受取/);
  for(const d of dates.slice(1,3)){
    if(d===dates[2]){
      now=Date.parse(d+'T07:59:00+09:00');
      assert.equal(menu(dates[1])[0].detail,'売り切れ');
      now+=60000;
    }
    assert.equal(menu(d)[0].state,'active');
    const key=shift(d).items.find(it=>it.base===name).key;
    record(d,{kind:'sold',entries:[{key}]});
    assert.equal(menu(d)[0].detail,'売り切れ');
    assert.equal(menu(d)[0].base,name);
    if(d===dates[2])record(d,{kind:'undo',key});
  }
  assert.equal(menu(dates[2])[0].state,'active');
  assert.equal(menu(dates[1])[0].detail,'売り切れ');
  assert.equal(app.tokyoUntracked_(name,store,0,'',''),false);
  assert.equal(app.tokyoUntracked_('別商品',store,'','',''),false);
  assert.equal(app.tokyoUntracked_(name,store,'','10:00',''),false);
  console.log('年越しそばの2日限定・事前仕入れ・先頭表示・日別完売・翌営業日の再開を確認');
}

// コラボクッキーは開始日から最終日まで同じ納品分。完売してもカテゴリを残す。
{
  const dates=Array.from({length:11},(_,i)=>X.addDay_('2026-12-24',i));
  let now=Date.parse(dates[1]+'T22:00:00+09:00');
  class Clock extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
  const box={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date:Clock,Math,JSON};
  vm.runInNewContext(stub+'\nthis.data={ctx,DB,X,PROPS}',box);
  const {ctx:app,DB:db,X:s,PROPS:props}=box.data;
  props.ADMIN_PIN=admin;
  const name='BLVCK PARIS × JOPT オリジナルクッキー',store='BLVCK PARIS';
  db[s.SH.TOURN]=[['T4','軽食',k,'有効',new Clock()]];
  db[s.SH.STOCK]=dates.flatMap(d=>[
    ['T4','軽食',d,1,'肉弁当',12,'プレイヤー弁当','',''],
    ['T4','軽食',d,2,'おにぎり',5,'おにまる','',''],
    ['T4','軽食',d,3,'クッキー',3,'別店舗','','']]);
  db[s.SH.STOCK].push(['T4','軽食',dates[1],4,name,500,store,'','']);
  db[s.SH.POP]=[[name,3,'',new Clock()]];
  const shift=d=>app.tokyoShift('T4',k,d);
  const menu=d=>{const p=app.getPopState('T4',d);return u.catalogOf(p,p.now)};
  const save=(d,op)=>app.tokyoRecord('T4',k,d,'検証担当','cookie-test-'+(++ix),op);
  assert.ok(!view.dailyRows(shift(dates[0])).some(i=>i.base===name));
  assert.ok(!menu(dates[0]).some(i=>i.base===name));
  const key=shift(dates[1]).items.find(i=>i.base===name).key;
  assert.equal(menu(dates[10]).find(i=>i.base===name).state,'upcoming');
  for(const d of dates.slice(1)){
    now=Date.parse(d+'T22:00:00+09:00');
    const st=shift(d),list=menu(d),row=st.items.find(i=>i.base===name);
    assert.equal(row.stock,500);assert.equal(row.key,key);
    assert.ok(row.preStocked&&row.ready&&!row.recv&&!row.exp&&!row.untracked&&row.mode==='event');
    assert.ok(!st.alerts.some(a=>a.store===store));
    assert.doesNotMatch(view.recvHtml(st),/BLVCK/);
    assert.equal(list.filter(i=>i.group==='collab').length,1);
    assert.equal(list[2].base,name);assert.equal(list[2].info.price,3);
    assert.equal(list[2].state,'active');
    for(const [w,h] of [[390,844],[1920,1080]]){
      assert.equal(u.screenPages(list,w,h).map(p=>p.group).join(','),'bento,rice,collab,sweet');
    }
    for(const data of [st,app.tokyoBoard(admin,'T4',d)]){
      const html=view.salesCatalog({rows:view.dailyRows(data),info:{},filter:'',group:'all'});
      assert.match(html,/<h2 class="hasMealNote">お弁当.*<h2>おにぎり.*<h2>コラボ商品.*BLVCK.*<h2>甘味/s);
    }
  }
  now=Date.parse(dates[1]+'T22:00:00+09:00');
  assert.throws(()=>save(dates[1],rec(store,'',false)),/受取/);
  now=Date.parse(dates[2]+'T08:00:00+09:00');
  assert.equal(menu(dates[2])[2].state,'active');
  save(dates[2],{kind:'sold',entries:[{key}]});
  for(const d of dates.slice(2)){
    const list=menu(d),card=view.dailyRows(shift(d)).find(i=>i.base===name);
    assert.equal(card.label,'売り切れ');
    assert.equal(list[2].detail,'売り切れ');assert.equal(list[2].state,'ended');
    assert.equal(list[2].info.price,3);assert.equal(list[2].group,'collab');
  }
  assert.ok(!menu(dates[0]).some(i=>i.base===name));
  save(dates[2],{kind:'undo',key});assert.equal(menu(dates[2])[2].state,'active');
  assert.equal(db[s.SH.STOCK].filter(r=>r[4]===name).length,1);
  console.log('コラボ商品は12/25開始・10日間共通500個・3枚・弁当とおにぎりの次・単独表示・完売継続・取消を確認');
}

// REBOOを深夜に追加し、午前8時の営業日切替、最終日の完売表示と取消を確認する。
{
  const dates=Array.from({length:11},(_,i)=>X.addDay_('2026-12-24',i)),start=dates[3],last=dates[10];
  let now=Date.parse('2026-12-28T02:20:00+09:00');
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
  const box={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date:Clock,Math,JSON};
  vm.runInNewContext(stub+'\nthis.data={ctx,DB,X,PROPS}',box);
  const {ctx:app,DB:db,X:s,PROPS:props}=box.data;
  props.ADMIN_PIN=admin;
  const name='REBOO フレーバー各種',store='REBOO';
  db[s.SH.TOURN]=[['T5','軽食',k,'有効',new Clock()]];
  db[s.SH.STOCK]=dates.map(d=>['T5','軽食',d,1,'パン',5,'パン屋','','']);
  db[s.SH.STOCK].push(['T5','軽食',start,2,name,'',store,'','']);
  db[s.SH.POP]=[[name,2,'',new Clock()]];
  const shift=d=>app.tokyoShift('T5',k,d);
  const menu=d=>{const p=app.getPopState('T5',d);return u.catalogOf(p,p.now).filter(item=>item.base===name)};
  const save=(d,op)=>app.tokyoRecord('T5',k,d,'検証担当','reboo-test-'+(++ix),op);
  assert.equal(menu(dates[2]).length,0);
  assert.equal(menu('2027-01-04').length,0);
  assert.equal(app.getPopState('T5').date,start);
  const key=shift(start).items.find(it=>it.base===name).key;
  for(const d of dates.slice(3)){
    if(d!==start)now=Date.parse(d+'T08:00:00+09:00');
    const st=shift(d),r=st.items.find(it=>it.base===name),list=menu(d);
    assert.equal(r.key,key);
    assert.ok(r.untracked&&r.stock===''&&r.preStocked&&r.ready&&!r.recv&&!r.exp&&r.mode==='event');
    assert.equal(list.length,1);assert.equal(list[0].state,'active');
    assert.equal(list[0].group,'other');assert.equal(list[0].info.price,2);
    assert.equal(view.dailyRows(st).find(i=>i.base===name).group,'other');
    assert.doesNotMatch(view.recvHtml(st),/REBOO/);
    assert.ok(!st.alerts.some(a=>a.store===store));
    assert.ok(!st.staffMeals.some(it=>it.base===name));
  }
  now=Date.parse('2026-12-28T07:59:00+09:00');
  save(start,{kind:'sold',entries:[{key}]});
  now=Date.parse('2026-12-28T08:00:00+09:00');
  assert.equal(menu(dates[4])[0].detail,'売り切れ');
  now=Date.parse('2027-01-04T07:59:00+09:00');
  assert.equal(app.getPopState('T5').date,last);
  assert.equal(menu(last)[0].state,'ended');assert.equal(menu(last)[0].detail,'売り切れ');
  assert.equal(view.dailyRows(shift(last)).find(it=>it.base===name).label,'売り切れ');
  now=Date.parse('2026-12-28T07:59:00+09:00');
  save(start,{kind:'undo',key});assert.equal(menu(start)[0].state,'active');
  assert.equal(app.tokyoUntracked_('別商品',store,'','',''),false);
  assert.equal(app.tokyoUntracked_(name,'別店舗','','',''),false);
  assert.equal(app.tokyoUntracked_(name,store,0,'',''),false);
  assert.equal(app.tokyoUntracked_(name,store,'','12:00',''),false);
  assert.equal(app.tokyoUntracked_(name,store,'','','2026-12-28 11:00'),false);
  console.log('REBOOのその他・2枚・数量未設定・即時販売・全8営業日・完売継続・取消を確認');
}
