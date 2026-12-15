'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm'),path=require('node:path')
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const base=path.resolve(process.argv[3]||root);
const orig=fs.readFileSync(path.join(base,'gas/test-order.js'),'utf8').split('const TOK =')[0];
const test={process:{argv:['','',path.join(root,'gas/Code.gs')]},require,console,Date,Math,JSON}
vm.runInNewContext(orig+'\nthis.fixture={ctx,DB,PROPS,X,today};',test)
const {ctx:g,DB,PROPS,X,today}=test.fixture;
const makeValue=()=>String(crypto.randomInt(10**6,10**7))
const secret=makeValue();PROPS.ADMIN_PIN=secret;
const url='https://docs.google.com/spreadsheets/d/'+crypto.randomUUID()+'/edit?gid=1#gid=1';
function sample(){
  const rows=Array.from({length:28},()=>Array(26).fill(''))
  function put(r,c,...v){v.forEach((x,i)=>rows[r-1][c-1+i]=x)}
  put(1,2,'架空ゼリー','1枚','発注済','','2箱','','6個/1箱');
  put(2,1,'HR用お菓子');put(2,2,'除外対象','FREE','発注済','','2箱','','8個/1箱');
  put(3,2,'合計20個');put(4,1,'甘味','22日と27日　17時受け取り');put(5,6,'12/22','12/27')
  put(6,2,'見本バウム プレーン、ショコラ','1枚','','','各種2 計4','各種3 計6')
  put(7,2,'消費期限10日間','','','','合計4個','合計6個')
  put(8,1,'パン');put(8,6,'日付','12/24','12/25')
  put(9,2,'検証用パン','1枚','','','個数','2','4')
  put(10,2,'消費期限3日間','','','','合計','2','4')
  put(12,11,'ピーコック')
  put(13,1,'おにぎり','架空売店');put(13,6,'日付','12/24','12/25昼','12/25夜','12/31昼','1/1昼','1/2昼')
  put(14,2,'検証用おにぎり','1枚','','','個数','10','20','30','20','10','4')
  put(15,2,'消費期限24時間','','','','受け取り時間');put(16,6,'合計','10','20','40','20','10','4')
  put(17,6,'受け取り時間','16時','10時','','11時','','10時');put(18,6,'夜の部は統一17時受け取り')
  put(19,3,'各日程');put(21,1,'1/1おにぎり','梅')
  return {title:'検証 軽食',rows,dates:{'5,6':'2026-12-22','5,7':'2026-12-27','8,7':'2026-12-24','8,8':'2026-12-25','13,7':'2026-12-24'},notes:{'1,4':'コピー元','9,7':'前回値','14,7':'前回値'},links:{}}
}
const data=sample();
function planFrom(data){return g.snackPlan_(data)}
const plan=planFrom(data);
const qty=(p,k)=>p.lines.filter(l=>l.group===k).reduce((s,l)=>s+l.qty,0)
function values(p){
  const o={title:'架空の東京イベント',groups:['sweet','pan','rice','jelly'],answers:{},edits:{}}
  for(const q of p.issues){
    o.answers[q.id]=q.type==='choice'?q.choices[0]:q.type==='time'?'10:15':q.type==='date'?p.start:q.type==='expiry'?(q.choices[0]||'当日中'):q.type==='number'?'5':q.id.startsWith('name-')?'見本'+q.id:'架空店'
  }
  return o
}
let cases=0;function check(label,fn){fn();cases++;console.log('OK',label)}
check('年越しと昼夜枠',()=>{
  assert.equal(plan.end,'2027-01-02');assert.equal(plan.lines.find(l=>l.cell==='I14').recv,'17:00');
  assert.equal(plan.lines.find(l=>l.cell==='G14').recv,'16:00')
})
check('味を重複加算しない、箱数換算、HR除外',()=>{
  assert.equal(qty(plan,'sweet'),10);assert.equal(qty(plan,'jelly'),12);assert.equal(qty(plan,'pan'),6);assert.equal(qty(plan,'rice'),94)
  assert.ok(!JSON.stringify(plan).includes('除外対象'))
})
check('合計不一致・コピー元の注記・別店舗・前回値を検出',()=>{
  for(const id of ['old-pan','old-rice','sum-rice9','memo','boxes','name-K14','store-special'])assert.ok(plan.issues.some(q=>q.id===id),id)
})
check('不正な日付・別形式は登録しない',()=>{
  const v=sample();v.rows[12][8]='12/35';assert.throws(()=>planFrom(v));assert.throws(()=>planFrom({...v,rows:[]}))
})
check('不明な数量は質問する',()=>{
  const v=sample();v.rows[8][6]='未定';assert.ok(planFrom(v).issues.find(q=>q.id==='n-G9'))
})
const opts=values(plan)
check('回答なし・遡及日・式・時刻不正を拒否',()=>{
  for(const patch of [{'old-rice':''},{'sale-6':'2026-02-30'},{'store-pan':'=bad'},{'recv-pan':'28:10'},{'expiry-pan':'昨日'},{'sum-rice9':'個別に修正'}])assert.throws(()=>g.snackResolve_(plan,{...opts,answers:{...opts.answers,...patch}}))
})
check('同一品、別受取の名前を既存アプリと同じ規則で区別',()=>{
  const d=g.snackResolve_(plan,opts);const f=g.snackFlatten_(d);
  assert.equal(f.days.flatMap(d=>d.items).reduce((n,i)=>n+i.stock,0),122);
  const items=f.days.find(d=>d.date==='2026-12-25').items.filter(i=>i.store==='架空売店');
  assert.equal(items.length,2);assert.notEqual(items[0].name,items[1].name);
  const split=g.snackResolve_(plan,{...opts,answers:{...opts.answers,flavor:'味ごとに等分'}})
  assert.equal(split.days[0].groups.find(x=>x.store==='架空店'&&x.recv==='').items.length,2)
})
check('URLとタブを認証前後で限定',()=>{
  assert.throws(()=>g.adminSnackRead('',url));assert.throws(()=>g.adminSnackRead(secret,url),/登録されていません/);
  PROPS.IMPORT_SOURCES=url;
  assert.throws(()=>g.adminSnackRead(secret,url.replaceAll('gid=1','gid=2')),/登録されていません/);
  assert.throws(()=>g.snackLocation_(url+'#gid=3'));assert.throws(()=>g.snackLocation_(url.replace('docs.google.com','docs.google.com.invalid')));
  assert.throws(()=>g.adminSnackImage(secret,'https://example.invalid/menu.jpg'))
})
check('公式メニューの写真と品名の正規化、登録済みの保持',()=>{
 const page='https://www.onimaru-net.com/',html='<img src="/build/images/index/teaser/menu_demo.0.png" alt=""><div><h5>架空の<br />おにぎり</h5></div>';
 const list=g.snackCandidates_(page,html);assert.equal(list.length,1);
 const p={name:'架空のおにぎり',href:page,id:'a'};assert.equal(g.snackPick_([p],list).a.reason,'品名一致');
 assert.equal(g.snackPick_([{...p,hasPhoto:true}],list).a,undefined);assert.equal(g.snackCandidates_('https://example.invalid',html).length,0)
})
const oldOpen=g.SpreadsheetApp.openById;
g.Utilities.Charset={UTF_8:''};g.Utilities.DigestAlgorithm={SHA_256:''}
g.Utilities.computeDigest=(_,v)=>crypto.createHash('sha256').update(v).digest();g.Utilities.base64EncodeWebSafe=b=>b.toString('base64url')
const tab={getName:()=>data.title,isSheetHidden:()=>false,getSheetId:()=>1,getMaxColumns:()=>30,getLastRow:()=>data.rows.length,getRange:()=>({
 getDisplayValues:()=>data.rows,getValues:()=>data.rows.map((row,i)=>row.map((x,j)=>data.dates[[i+1,j+1]]?new Date(data.dates[[i+1,j+1]]+'T00:00:00+09:00'):x)),
 getNotes:()=>data.rows.map((row,i)=>row.map((_,j)=>data.notes[[i+1,j+1]]||'')),getRichTextValues:()=>data.rows.map(()=>[null])})}
g.SpreadsheetApp.openById=(id)=>{
 if(id===g.snackLocation_(url).id)return {getSheets:()=>[tab],getSpreadsheetTimeZone:()=> 'Asia/Tokyo'}
 const dest=oldOpen(id),orig=dest.getSheetByName
 dest.getSheetByName=k=>{const s=orig(k),rg=s.getRange;s.getRange=(i,...rest)=>i===1?{getDisplayValues:()=>[X.HEAD[k]]}:rg(i,...rest);return s}
 return dest
}
const input=g.adminSnackRead(secret,url)
check('元シートの変更検知・不正画像の拒否',()=>{
 data.rows[8][6]='9';assert.throws(()=>g.adminSnackSave(secret,url,input.version,opts,{}),/読み直し/);data.rows[8][6]='2'
 assert.throws(()=>g.adminSnackSave(secret,url,input.version,opts,{'pan-9':'html'}));assert.equal(DB[X.SH.TOURN].length,0)
})
check('AI未設定時に通信なし、候補外の値を無視',()=>{
 assert.equal(g.snackAssist_([],[],{},[]).enabled,false);
 assert.throws(()=>g.adminSnackAnswer(secret,url,input.version,'テスト'));
 PROPS.IMPORT_AI_MODEL='mock';PROPS.OPENAI_API_KEY=crypto.randomUUID()
 g.UrlFetchApp.fetch=(u,config)=>{assert.equal(u,'https://api.openai.com/v1/responses');assert.ok(!config.payload.includes(url)&&!config.payload.includes(secret));return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({output:[{content:[{type:'output_text',text:JSON.stringify({answers:[{id:'recv-pan',value:'09:00'},{id:'old-pan',value:'未許可'},{id:'admin',value:'x'}]})}]}]})}}
 const a=g.adminSnackAnswer(secret,url,input.version,'パンは朝9時');assert.equal(a['recv-pan'],'09:00');assert.equal(Object.keys(a).length,1)
})
check('新規非表示登録・写真追加・価格と既存写真の保護・重複拒否',()=>{
 DB[X.SH.POP].push(['検証用パン',4,'existing',new Date()])
 const demo='data:image/jpeg;base64,/9j/AA=='
 const saved=g.adminSnackSave(secret,url,input.version,opts,{'pan-9':demo,'rice-14':demo})
 assert.equal(saved.photoCount,1);assert.equal(DB[X.SH.POP][0][2],'existing');assert.equal(DB[X.SH.POP][0][1],4);
 assert.equal(DB[X.SH.TOURN].length,1);assert.equal(DB[X.SH.TOURN][0][3],'無効')
 assert.equal(g.getTournaments().list.length,0);assert.equal(DB[X.SH.STOCK].length,saved.rows)
 assert.throws(()=>g.adminSnackSave(secret,url,input.version,opts,{}),/同名/);
 assert.equal(DB[X.SH.TOURN].length,1)
})
check('一括回答から該当欄のみ入力・否定と曖昧な時刻は除外',()=>{
 const a=g.snackLocalAnswers_(plan,'パンは全日朝9時に受取。おにぎりは内訳を採用。甘味は味ごとに等分。ゼリーは不要を除く。')
 assert.equal(a['recv-pan'],'09:00');assert.equal(a['sum-rice9'],'内訳を採用')
 assert.equal(a.flavor,'味ごとに等分');assert.equal(a.boxes,'不要の行を除く')
 assert.equal(Object.keys(g.snackLocalAnswers_(plan,'パンの受取は9時か11時。おにぎりは内訳を採用しない')).length,0)
})
check('数量修正の再集計と内訳の照合',()=>{
 const o={...opts,answers:{...opts.answers,'sum-rice9':'個別に修正'},edits:{I14:35}}
 assert.throws(()=>g.snackResolve_(plan,o),/不一致/)
 o.edits.I14=40;assert.ok(g.snackResolve_(plan,o).days.length>0)
})
check('管理者の認証後に登録済みの軽食タブを取得',()=>{
 assert.throws(()=>g.adminSnackTarget(''))
 assert.equal(g.adminSnackTarget(secret).url,url.split('#')[0])
})
const html=fs.readFileSync(path.join(root,'index.html'),'utf8')
const ui=html.slice(html.indexOf('async function snackOpen('),html.indexOf('function snackBack('))+
 html.slice(html.indexOf('async function snackSave('),html.indexOf('function renderSnack()'))
function sandbox(handler){
 const t={S:{admin:{pin:secret},view:'adminList'},render(){},window:{scrollTo(){}},netMsg:e=>e.message,call:handler}
 vm.createContext(t);vm.runInContext(ui,t)
 return t
}
async function exercise(){
 const calls=[]
 const t=sandbox(async(fn,...args)=>{calls.push(fn);return g[fn](...args)})
 await t.snackOpen()
 const d=t.S.snack
 check('通常の管理画面からURLを自動入力し、確認するまで書き込まない',()=>{
   assert.equal(d.url,url.split('#')[0]);assert.deepEqual(calls,['adminSnackTarget'])
   assert.ok(html.includes('onclick="snackSave(true)"')&&html.includes('onclick="snackSave(false)"'))
   assert.ok(!html.includes('SNACK_TRIAL')&&!html.includes('sheetTrial'))
 })
 DB[X.SH.TOURN].length=0;DB[X.SH.STOCK].length=0
 Object.assign(d,{stage:'preview',version:input.version,options:opts,resolved:g.snackResolve_(plan,opts)})
 await Promise.all([t.snackSave(true),t.snackSave(true)])
 check('二重送信を防ぎ、登録したイベントをスタッフ画面に表示',()=>{
   assert.deepEqual(calls,['adminSnackTarget','adminSnackSave','adminSetActive'])
   assert.equal(d.stage,'done');assert.equal(d.active,true);assert.equal(g.getTournaments().list.length,1)
   assert.equal(DB[X.SH.TOURN].length,1)
 })
 check('登録した日程でスタッフがログインし在庫切れを記録',()=>{
   const x=t.S.admin.list[0],r=g.staffLogin(x.id,x.staffPin),day=x.days[0]
   assert.ok(r.days.includes(day.date))
   const before=DB[X.SH.LOG].length
   g.markSoldOut(x.id,x.staffPin,day.date,[day.items[0].name],'係員',crypto.randomUUID(),Date.now(),'','')
   assert.equal(DB[X.SH.LOG].length,before+1);assert.equal(DB[X.SH.LOG].at(-1)[1],x.id)
 })
 for(const mode of ['hidden','activationError','warning']){
   const flow=[]
   const v=sandbox(async fn=>{
     flow.push(fn)
     if(fn==='adminSnackSave')return {id:'newEvent',rows:10,photoCount:0,warning:mode==='warning'?'集計を確認':''}
     if(fn==='adminSetActive')throw Error('通信失敗')
     if(fn==='adminList')return [{id:'newEvent',active:false}]
     throw Error('予期しない処理')
   })
   v.S.snack={stage:'preview',resolved:{catalog:[]}}
   await v.snackSave(mode!=='hidden');await v.snackSave(true)
   check(({hidden:'非表示で登録',activationError:'表示変更失敗時に登録済みデータを再取得',warning:'登録後に警告がある場合は非表示を維持'})[mode],()=>{
     assert.equal(v.S.snack.stage,'done');assert.equal(v.S.snack.active,false)
     assert.deepEqual(flow,mode==='activationError'?['adminSnackSave','adminSetActive','adminList']:['adminSnackSave','adminList'])
   })
 }
}
if(require.main===module)exercise().then(()=>console.log('新規確認',cases,'件合格')).catch(e=>{console.error(e);process.exitCode=1})
module.exports={sample,values}
