import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'网页联调 '))
const f=await fixture(async(b,keys)=>{
 const context=JSON.stringify(b.messages)
 if(context.includes('BATCH_LINK')&&keys.includes('super_agent')&&!b.messages.some(m=>m.role==='tool'))return {tool:'super_agent',args:{action:'preview',goal:'核对用户反馈的缺陷',lines:'问题 A\n问题 B'}}
 if(keys.includes('workbench_probe')){
  const result=context.match(/WB[A-Z0-9]{6}/)?.[0]
  return result?{text:result}:{tool:'workbench_probe',args:{tag:'local'}}
 }
 if(keys.includes('work_edit'))return {text:'没有需要修改的内容。'}
 await new Promise(r=>setTimeout(r,310))
 return {text:'## 核对结果\n\n这是本机模拟网关返回的合成材料。\n\n- 已测试中文流式回复。\n- 未连接内网。'}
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
 const watch=Date.now()
 await app.start()
 console.log('host ms',Date.now()-watch)
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:510,height:860},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(19000)
 await page.goto(app.panelUrl)
 await wait('#goal');await screenshot('first')
 const dimension=async()=>page.evaluate(()=>({content:document.getElementById('body').scrollWidth,width:innerWidth}))
 assert.ok((await dimension()).content<=510)
 console.log('first',await dimension())
 await click('demo')
 await page.locator('#modalOK').click()
 await wait('#taskRows')
 await screenshot('detail')
 await fill('command','暂停第 3 项');await click('command');await page.locator('#modalOK').click()
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.paused').length>0)
 await page.locator('.taskCheck').nth(2).check()
 await click('bulk:resume');await page.locator('#modalOK').click()
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===6)
 console.log('demo passed')
 await click('home')
 for(const [index,m]of models.entries()){
  if(index===1)await click('settings')
  await click('addModel')
  await fill('modelLabel',m.label);await page.selectOption('#protocol',m.protocol)
  await fill('modelId',m.model);await fill('endpoint',m.endpoint);await fill('secret','only-a-local-fixture-'+index)
  await click('checkModel');await wait('#checkResult .ok')
  await click('saveModel');await page.locator('#modalOK').click();await wait('#homeModel')
  console.log('configured',m.protocol)
 }
 for(const m of app.models.list()){
  const probe=await app.action({op:'toolCheck',id:m.id,confirmed:true})
  assert.ok(probe.ok)
 }
 console.log('tool arguments and result echo OK')
 assert.ok(!readFileSync(join(data,'settings','models.json'),'utf8').includes('only-a-local-fixture'))
 await screenshot('home')
 await fill('goal','核对需求和实现，整理复现证据；先不要修改代码。')
 const csv=Buffer.from('编号,标题,描述,优先级\r\n101,中文显示问题,在简体语言下出现异常,高\r\n102,新建订单失败,客户 A 的记录与截图不符,普通\r\n102,新建订单失败,客户 A 的记录与截图不符,普通\r\n102,新建订单失败,仓库 B 的日志提示超时,普通')
 await page.locator('#fileInput').setInputFiles({name:'清单.csv',mimeType:'text/csv',buffer:csv})
 await wait('[data-go=removeFile]')
 await click('prepare');await wait('#previewList')
 assert.equal(await page.locator('.rowCheck:checked').count(),3)
 await screenshot('preview')
 await click('submitBatch');await wait('#taskRows')
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===3)
 await page.locator('#taskRows .rowbtn').first().click();await wait('.message.answer')
 await screenshot('task')
 await click('discussItem');await page.locator('#modalOK').click()
 await page.selectOption('#rounds','2');await click('submitBatch');await wait('#taskRows')
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===1)
 await page.locator('#taskRows .rowbtn').first().click();await wait('.message.consensus')
 assert.equal(await page.locator('.message.opinion').count(),4)
 await screenshot('debate')
 await click('batchBack');await click('saveMarkdown');await wait('#modalOK');await click('dialogCancel')
 await click('saveCsv');await wait('#modalOK');await click('dialogCancel')
 await click('settings');await click('diagnosis');await click('diagPreview')
 const preview=JSON.parse(await page.locator('#diagView').inputValue())
 await page.locator('#modalOK').click()
 app.store.log('after_preview',{count:800})
 await click('diagExport');await wait('#modalOK')
 const logged=readdirSync(join(data,'exports')).find(x=>x.endsWith('.json'))
 assert.deepEqual(JSON.parse(readFileSync(join(data,'exports',logged),'utf8')),preview)
 assert.equal(readdirSync(join(data,'exports')).length,3)
 await click('dialogCancel');await click('settings');await click('leaveSettings');await click('home')
 const web=await ctx.newPage()
 await web.setViewportSize({width:1140,height:780})
 const webStart=Date.now()
 web.on('pageerror',err=>console.log('native page error',err.name))
 web.on('response',r=>{if(r.status()>=400)console.log('native status',r.status(),new URL(r.url()).pathname.split('/').at(-1)?.slice(0,52))})
 await web.goto(app.host.web,{waitUntil:'domcontentloaded',timeout:45000})
 await web.waitForSelector('[contenteditable=true]',{timeout:55000}).catch(async e=>{
  console.log((await web.locator('body').innerText()).slice(0,270))
  await web.screenshot({path:join(lab,'native-issue.png')})
  throw e
 })
 console.log('composer ms',Date.now()-webStart)
 await web.getByRole('button',{name:'继续',exact:true}).last().click({timeout:8000}).catch(()=>{})
 await web.waitForTimeout(700)
 await web.locator('[contenteditable=true]:visible').last().click()
 await web.keyboard.insertText('用 Super Agent 委派 BATCH_LINK')
 await web.keyboard.press('Enter')
 await wait('#incoming .guide')
 await page.locator('#incoming [data-go^=incoming]').first().click()
 await wait('#previewList')
 assert.equal(await page.locator('.rowCheck:checked').count(),2)
 assert.equal(await page.locator('#reviewGoal').inputValue(),'核对用户反馈的缺陷')
 console.log('PASS two protocols, protected secrets, native DSH delegation, import, preview, debate, reports and diagnostics',errors)
 assert.deepEqual(errors,[])
 assert.ok(logs.includes('openPanel'))
} catch(e){
 if(page){await screenshot('error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-340))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
