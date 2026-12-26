import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'网页联调 '))
const f=await fixture(async(b,keys)=>{
 const context=JSON.stringify(b.messages)
 const prompt=typeof b.system==='string'?b.system:JSON.stringify(b.system||b.messages[0])
 await new Promise(r=>setTimeout(r,135))
 if(prompt.includes('仅有阅读权限')){
  assert.equal(b.model,'deepseek-local')
  assert.ok(!keys.length)
  return {text:JSON.stringify({decision:'accept',finding:'所附条款和期限一致，建议保留原始版本。'})}
 }
 if(prompt.includes('总协调人')){
  assert.ok(!keys.length)
  return {text:'## 付款时间不一致\\n\\n合同用工作日，补充说明使用自然日。先确认节假日的处理规则。依据 #1 #2。'.replaceAll('\\n','\n')}
 }
 if(prompt.includes('只负责规划'))return {text:JSON.stringify([{title:'核对合同日历',body:'合同要求五个工作日内付款。',after:[]},{title:'对照新条款',body:'补充说明要求五个自然日。',after:[1]}])}
 return {text:'两份材料采用的日期口径不同。合同为工作日，补充说明为自然日，请确认生效版本。'}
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
 await wait('#goal');await screenshot('home-v3')
 await fill('goal','检查两份付款要求，核对合同期限并汇总存在的争议。')
 await click('plan');await wait('#previewList');assert.equal(await page.locator('.rowCheck').count(),2)
 await page.locator('#auditOn').check()
 const reviewer=app.models.rows.find(m=>m.protocol==='anthropic').id
 await page.selectOption('#auditor',reviewer)
 await fill('auditNumbers','2');await fill('auditGoal','确认时间单位和上下文')
 await page.locator('#autoBrief').check()
 await screenshot('auto-review')
 await click('submitBatch');await wait('#modalOK')
 assert.ok((await page.locator('#dialog').innerText()).includes('内网 DeepSeek'))
 await page.locator('#modalOK').click();await wait('#taskRows')
 await page.waitForFunction(()=>document.querySelector('#reportStrip')?.innerText.includes('查看汇总'))
 await screenshot('report-ready')
 await click('report')
 await wait('#reportContent .message.answer')
 assert.equal(await page.locator('.message.answer [data-go^="reportItem:"]').count(),2)
 await screenshot('report')
 await page.locator('.message.answer [data-go="reportItem:2"]').first().click()
 await wait('.message.audit')
 await screenshot('audit')
 await click('reportBack')
 await wait('#reportQuestion')
 await fill('reportQuestion','两份期限能否合并？')
 await click('submitReport')
 await page.waitForFunction(()=>document.querySelector('#reportContent')?.innerText.includes('两份期限能否合并？'))
 await page.setViewportSize({width:392,height:747})
 assert.ok(await page.evaluate(()=>document.querySelector('#body').scrollWidth<=innerWidth))
 await screenshot('report-narrow')
 await page.emulateMedia({colorScheme:'dark'})
 await page.setViewportSize({width:960,height:830})
 await screenshot('report-dark')
 await click('batchBack')
 await wait('#taskRows')
 await page.locator('.taskCheck').first().check()
 await click('reportChosen');await fill('reportQuestion','只看第一项')
 await click('submitReport')
 await page.waitForFunction(()=>document.querySelector('#reportContent')?.innerText.includes('范围外'))
 assert.ok((await page.locator('#reportContent').innerText()).includes('#2'))
 assert.equal(app.store.counts(app.store.list()[0].id).done,2)
 assert.deepEqual(errors,[])
 console.log('PASS plan, dependency, selected Anthropic review, automatic summary, citations and subset question',f.calls.map(v=>v.model))
} catch(e){
 if(page){await screenshot('report-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-710));console.log(f.calls.length)}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
