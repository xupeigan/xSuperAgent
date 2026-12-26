import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'网页联调 '))
const project=mkdtempSync(join(lab,'报价文档 '))
const put=(name,value)=>writeFileSync(join(project,name+'.txt'),value)
put('费用范围','基础费用含物流');put('付款条件','收到发票后 30 天');put('发票要求','开具电子发票')
const f=await fixture(async(b,keys)=>{
 const text=JSON.stringify(b.messages)
 if(keys.includes('need_user')&&text.includes('请补版本')&&!text.includes('第六版'))return {tool:'need_user',args:{question:'审批依据采用哪个版本？'}}
 if(!b.messages.some(m=>m.role==='tool')&&keys.includes('work_read')){
  const name=['费用范围','付款条件','发票要求'].find(v=>text.includes(v))
  if(name)return {tool:'work_read',args:{path:name+'.txt',start:1,lines:8}}
 }
 return {text:'核对完成，保留约定内容。'}
})
const models=labModels(f.url)
const logs=[]
const app=new Workspace(data,{probe:true,notify:p=>logs.push(p.event)})
let ctx,page
const screenshot=name=>page.screenshot({path:join(lab,'panel-'+name+'.png')})
const click=async id=>{await page.locator('[data-go="'+id+'"]').first().click()}
const fill=async(id,value)=>page.locator('#'+id).fill(value)
const wait=sel=>page.waitForSelector(sel)
const errors=[]
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
try{
 for(const m of models)app.models.save(m)
 await app.start()
 const id=app.models.rows[0].id
 if(!app.host.ready)throw Error('Original host offline')
 const goal='逐条复核商务条款，列出确认依据和未解决的问题。'
 const rows=['付款条件','费用范围','发票要求','付款条件补充记录','无须读取'].map((title,i)=>({title,body:title+(i<2?'，请补版本':''),ref:'HT-0'+(i+1)}))
 const batch=app.runner.create({mode:'work',rows,model:id,title:'交付前的合同复核',goal,confirmed:true,policy:{root:project,reads:['.']}})
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:510,height:860},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(26000)
 await page.goto(app.panelUrl)
 await click('batch:'+batch)
 const status=(css,n)=>page.waitForFunction(([css,n])=>document.querySelectorAll('#taskRows .pill.'+css).length===n,[css,n])
 await status('blocked',2)
 await status('done',3)
 assert.equal(app.store.counts(batch).done,3)
 await page.locator('#selectTasks').check()
 await click('replyToWaiting')
 await wait('#replyGroup')
 assert.ok((await page.locator('#modal').innerText()).includes('跳过另外 3 项'))
 await fill('replyGroup','统一以第六版核对。')
 await screenshot('reply-group')
 app.runner.update(batch,[1],'grant',{policy:{root:project,reads:['付款条件.txt']},confirmed:true})
 await page.locator('#modalOK').click()
 await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('已有变化'))
 assert.equal(app.store.task(batch+'-2').attempt,1)
 await click('replyToWaiting')
 await wait('#replyGroup')
 await fill('replyGroup','统一以第六版核对。')
 await page.locator('#modalOK').click()
 await status('done',5)
 for(let i=1;i<=5;i++)assert.equal(app.store.task(batch+'-'+i).attempt,i<=2?2:1)
 const calls=f.calls.length
 put('付款条件','收到发票后 20 天')
 const compare=async()=>{
  await click('compareBatch');await page.locator('#modalOK').click()
  await page.waitForFunction(()=>document.querySelector('dialog[open] h2')?.innerText.includes('核对结果'))
 }
 await compare()
 const dialog=await page.locator('#modal').innerText()
 assert.match(dialog,/本机读取 3 份文件/)
 assert.match(dialog,/版本一致 2/);assert.match(dialog,/文件有变 2/);assert.match(dialog,/无文件依据 1/)
 assert.ok(!dialog.includes('收到发票')&&!dialog.includes(project))
 await screenshot('compare-batch')
 await page.locator('#modalOK').click()
 await page.waitForFunction(()=>document.querySelectorAll('.taskCheck:checked').length===3)
 assert.deepEqual(await page.locator('.taskCheck:checked').evaluateAll(nodes=>nodes.map(el=>el.dataset.n)),['1','4','5'])
 await compare()
 assert.match(await page.locator('#modal').innerText(),/核对结果 · 3 项/)
 await page.locator('#modalOK').click()
 assert.equal(calls,f.calls.length)
 await click('again');await wait('#goal')
 assert.equal(await page.locator('#goal').inputValue(),goal)
 await click('prepare');await wait('#projectRoot')
 assert.equal(await page.locator('#projectRoot').inputValue(),'')
 assert.equal(await page.locator('.rowCheck').count(),1)
 assert.equal(app.store.counts(batch).done,5)
 assert.equal(calls,f.calls.length)
 assert.deepEqual(errors,[])
 console.log('PASS selective reply, stale change, authorized deduplicated local file check, next batch without grants or materials')
} catch(e){
 if(page){await screenshot('followups-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-310))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
