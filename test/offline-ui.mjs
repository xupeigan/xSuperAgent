import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'网页联调 '))
const f=await fixture(async()=>({text:'核对样例仅包含材料。'}))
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
 await app.start()
 if(!app.host.ready)throw Error('Original host offline')
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:438,height:810},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(26000)
 await page.goto(app.panelUrl)
 await wait('#goal')
 const clickOk=()=>page.locator('#modalOK').click()
 const sample=process.env.WB_SAMPLE_XLSX
 const file=sample||{name:'试用清单.csv',mimeType:'text/csv',buffer:Buffer.from('编号,标题,描述,优先级\nBUG-001,支付回跳,返回状态异常,高\nBUG-002,跨页,列表丢失勾选,中\nBUG-003,支付记录,超时回执,高')}
 await page.locator('#fileInput').setInputFiles(file)
 await wait('[data-go=removeFile]')
 await click('prepare')
 await wait('#previewList')
 const count=sample?24:3
 assert.equal(await page.locator('.rowCheck').count(),count)
 assert.equal(await page.locator('#sendBatch').count(),0)
 assert.equal(await page.locator('#projectRoot').count(),0)
 await fill('batchName','支付问题复核')
 await fill('reviewGoal','归纳复现步骤，说明定位根因还需要的文件。')
 await page.waitForFunction(()=>document.querySelector('#toast').hidden)
 await screenshot('offline-preview')
 if(sample){
  await page.selectOption('#sheet','1')
  await page.waitForFunction(()=>document.querySelectorAll('.rowCheck').length===4)
  assert.ok((await page.locator('#previewList').innerText()).includes('付款期限'))
  await page.selectOption('#sheet','0')
  await page.waitForFunction(()=>document.querySelectorAll('.rowCheck').length===24)
 }
 await fill('rowSearch','支付')
 await click('rowSelect:matches')
 const chosen=await page.locator('.rowCheck:checked').count()
 assert.ok(chosen<count&&chosen>=2)
 await click('savePlan');await clickOk()
 await wait('[data-go=draftList]')
 await page.reload()
 await click('draftList');await clickOk();await wait('#previewList')
 assert.equal(await page.locator('#batchName').inputValue(),'支付问题复核')
 assert.equal(await page.locator('.rowCheck:checked').count(),chosen)
 assert.equal(app.store.drafts().length,1)
 assert.equal(app.store.list().length,0);assert.equal(f.calls.length,0)
 await click('configurePreview')
 await wait('#modelId')
 const m=models[0]
 await fill('modelLabel',m.label);await page.selectOption('#protocol',m.protocol)
 await fill('modelId',m.model);await fill('endpoint',m.endpoint)
 await click('saveModel');await clickOk()
 await wait('#projectRoot')
 assert.equal(await page.locator('.rowCheck:checked').count(),chosen)
 assert.equal(await page.locator('#projectRoot').inputValue(),'')
 assert.equal(app.store.list().length,0);assert.equal(f.calls.length,0)
 await click('submitBatch')
 await wait('#taskRows')
 await page.waitForFunction(n=>document.querySelectorAll('#taskRows .pill.done').length===n,chosen)
 assert.equal(app.store.drafts().length,0)
 assert.equal(app.store.list().length,1)
 assert.equal(f.calls.length,chosen)
 assert.deepEqual(errors,[])
 console.log('PASS offline preview, filter '+chosen+' of '+count+', draft restore with zero calls, add first model, return to preview, start only after confirmation')
} catch(e){
 if(page){await screenshot('offline-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-310))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
