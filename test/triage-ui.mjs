import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'缺陷历史 '))
const project=mkdtempSync(join(lab,'示例 只读项目 '))
writeFileSync(join(project,'schedule.js'),'const interval = 8\nexport {interval}\n')
let reads=0,brief=0
const f=await fixture(async (b,keys)=>{
 const question=JSON.stringify(b.messages)
 if(question.includes('总协调人')){
  assert.equal(keys.length,0);brief++
  return {text:'核对 #1 的等待间隔，当前是 8 秒。'}
 }
 if(keys.includes('work_read')&&!b.messages.some(t=>t.role==='tool')){
  reads++;return {tool:'work_read',args:{path:'schedule.js',start:1,lines:2}}
 }
 return {text:'根据 schedule.js 第 1 行，当前间隔为 8 秒。请核对重复请求。'}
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
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:510,height:860},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(40000)
 await page.goto(app.panelUrl)
 const importRows=async()=>{
  await wait('#goal')
  await fill('goal','逐项对照项目文件，给出原因和证据，不做修改。')
  await click('paste');await fill('pasted','编号,标题,描述\nPAY-305,支付结果刷新慢,需要等八秒\nPAY-306,回调不一致,间隔不稳定')
  await page.selectOption('#pasteMode','csv')
  await page.locator('#modalOK').click()
  await wait('[data-go=removeFile]')
  await click('prepare');await wait('#previewList')
 }
 await importRows()
 await fill('projectRoot',project);await page.locator('#requireRead').check()
 await click('submitBatch');await wait('#taskRows')
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===2)
 assert.equal(reads,2)
 const id=app.store.list()[0].id
 await page.locator('#taskRows [data-n="1"]').check()
 await fill('command','为什么第 1 项有等待？')
 await page.locator('#command').press('Enter')
 await wait('#reportQuestion');assert.equal(brief,0)
 assert.equal(await page.locator('#reportQuestion').inputValue(),'为什么第 1 项有等待？')
 await click('submitReport');await wait('#reportContent .message.answer')
 await click('batchBack');await wait('#taskRows')
 assert.equal(brief,1)
 assert.equal(app.store.task(id+'-1').revision,1)
 await click('archive');await wait('#goal')
 await click('openFind');await fill('findText','pay-305');await page.locator('#findText').press('Enter')
 await wait('[data-go^="findTask:"]')
 await screenshot('history')
 await page.locator('[data-go^="findTask:"]').first().click()
 await page.locator('summary').filter({hasText:'实际读取记录'}).click()
 await click('sourceStatus');await wait('#modalOK')
 assert.match(await page.locator('#dialog').innerText(),/版本一致/)
 await click('dialogCancel')
 writeFileSync(join(project,'schedule.js'),'const interval = 15\nexport {interval}\n')
 await click('sourceStatus');await wait('#modalOK')
 assert.match(await page.locator('#dialog').innerText(),/版本有变/)
 await screenshot('source-proof')
 await click('dialogCancel');await click('findBack')
 assert.equal(await page.locator('#findText').inputValue(),'pay-305')
 await click('home')
 await importRows();await click('matchRefs')
 await wait('.skipPrevious')
 assert.equal(await page.locator('.skipPrevious').count(),2)
 await page.locator('.skipPrevious').first().check()
 await screenshot('compare-history')
 await page.locator('#modalOK').click()
 await page.waitForFunction(()=>document.querySelectorAll('.rowCheck:checked').length===1)
 assert.equal(reads,2);assert.equal(brief,1);assert.deepEqual(errors,[])
 console.log('PASS cross-archive search, local receipt comparison, selected read-only question, choose omissions, no extra model access')
} catch(e){
 if(page){await screenshot('triage-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-590))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
