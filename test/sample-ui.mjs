import {Workspace} from '../core/server.mjs'
import {fixture,labModels} from './gateway.mjs'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,existsSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const lab=process.env.WB_DEV_HOME,data=mkdtempSync(join(lab,'网页联调 '))
const file=process.env.WB_SAMPLE_XLSX
assert.ok(file&&existsSync(file),'Set WB_SAMPLE_XLSX to the delivered examples/sample.xlsx')
const f=await fixture(async(b,keys,anthropic)=>{
 const text=JSON.stringify(b.messages),system=JSON.stringify(b.system||b.messages[0])
 if(system.includes('仅有阅读权限')){
  assert.ok(anthropic&&keys.length===0)
  return {text:JSON.stringify({decision:'accept',finding:'复核样例仅根据材料整理，代码情况尚未验证。'})}
 }
 if(system.includes('总协调人'))return {text:'支付问题集中在状态同步、重复操作和退款统计。重点补充 #5 和 #9 的交易回执。'}
 if(text.includes('BUG-003')&&!text.includes('按照自然日'))return {tool:'need_user',args:{question:'请明确日期统计口径。'}}
 if(text.includes('BUG-005'))return {text:'重复点击后出现两条待处理记录。需要核对两次提交的业务号和扣款流水，不能据此认定重复扣款。'}
 if(text.includes('BUG-009'))return {text:'月报和详情的实收口径不一致，需核对部分退款后的汇总规则。'}
 return {text:'已整理复现条件，尚未查看项目代码。'}
})
const models=labModels(f.url)
const logs=[]
const app=new Workspace(data,{probe:true,notify:p=>logs.push(p)})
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
 ctx=await chromium.launchPersistentContext(join(data,'web-profile'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:510,height:860},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=()=>[new URL(app.panelUrl).origin,new URL(app.host.web||'http://127.0.0.1').origin]
 await ctx.route('**/*',r=>allowed().includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await ctx.newPage()
 page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,110))})
 page.setDefaultTimeout(26000)
 await page.goto(app.panelUrl)
 await wait('#goal')
 const notifications=()=>logs.filter(p=>p.event==='reminder')
 const setup=async()=>{
  await click('settings')
  await wait('#reminders')
 }
 await setup()
 assert.equal(await page.locator('#reminders').isChecked(),false)
 await page.locator('#reminders').check()
 await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('已开启'))
 await click('leaveSettings')
 await fill('goal','逐条整理复现条件、已知证据和还需确认的内容。按问题类型汇总，先不修改代码。')
 await page.locator('#fileInput').setInputFiles(file)
 await wait('[data-go=removeFile]')
 await screenshot('samples-home')
 await click('prepare');await wait('#sheet')
 const count=n=>page.waitForFunction(n=>document.querySelectorAll('.rowCheck:checked').length===n,n)
 await count(24)
 assert.deepEqual(await page.locator('#sheet option').allTextContents(),['缺陷排查','需求复核'])
 assert.deepEqual(await page.evaluate(()=>['Ref','Title','Body','Priority'].map(c=>document.getElementById('map'+c).value)),['0','1','2','3'])
 await fill('batchName','12 月交付核对')
 await page.waitForFunction(()=>document.querySelector('#toast').hidden)
 await screenshot('samples-preview')
 const original='#sheet'
 let finish
 const hold=new Promise(r=>{finish=r})
 let mode='slow'
 const handler=async r=>{
  if(mode==='slow'){await hold;await r.abort().catch(()=>{});return}
  if(mode==='empty'){await r.fulfill({json:{ok:true,value:{rows:[],sheet:1,sheets:['缺陷排查','空表']}}});return}
  if(mode==='failure'){await r.fulfill({json:{ok:false,error:{message:'模拟工作表读取中断'}}});return}
  await r.continue()
 }
 await page.route('**/import?*',handler)
 await page.locator('#auditOn').check()
 await fill('auditNumbers','5,9')
 await page.selectOption(original,'1')
 await wait('dialog#importDialog[open]')
 const busy=await page.evaluate(async()=>{try{await on.submitBatch(null,null);return false}catch(e){return e.message.includes('读取')}})
 assert.equal(busy,true);assert.equal(app.store.list().length,0)
 await page.locator('#importDialog button').click()
 finish()
 await page.waitForFunction(()=>!document.querySelector('#importDialog'))
 assert.equal(await page.locator(original).inputValue(),'0')
 assert.equal(await page.locator('#auditNumbers').inputValue(),'5,9')
 await count(24)
 mode='failure'
 await page.selectOption(original,'1')
 await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('模拟工作表读取中断'))
 assert.equal(await page.locator(original).inputValue(),'0')
 assert.equal(await page.locator('#batchName').inputValue(),'12 月交付核对')
 await count(24)
 mode='empty'
 await page.selectOption(original,'1')
 await page.waitForFunction(()=>document.body.innerText.includes('此表没有可导入内容'))
 assert.ok(await page.locator('#sendBatch').isDisabled())
 assert.ok(!await page.locator('#auditOn').isChecked())
 await page.unroute('**/import?*',handler)
 await page.selectOption(original,'0');await count(24)
 await page.selectOption('#sheet','1');await count(4)
 assert.equal(await page.locator('#batchName').inputValue(),'12 月交付核对')
 assert.match(await page.locator('#previewList').innerText(),/付款期限/)
 await page.selectOption('#sheet','0');await count(24)
 assert.match(await page.locator('#previewList').innerText(),/支付/)
 await page.locator('#auditOn').check()
 await page.selectOption('#auditor',app.models.rows[1].id)
 await fill('auditNumbers','5,9')
 await fill('auditGoal','请核对结论是否把待验证事项说成已经确认。')
 await page.locator('#autoBrief').check()
 await page.locator('#delivery').scrollIntoViewIfNeeded()
 await screenshot('samples-audit')
 await click('submitBatch')
 await wait('#modalOK')
 assert.match(await page.locator('#modal').innerText(),/#5 支付/)
 await screenshot('samples-authorization')
 await page.locator('#modalOK').click()
 await wait('#taskRows')
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===23&&document.querySelectorAll('#taskRows .pill.blocked').length===1)
 const bid=app.store.list()[0].id
 assert.equal(app.store.batch(bid).title,'12 月交付核对')
 const rows=app.store.items(bid)
 assert.equal(rows.length,24)
 assert.deepEqual(rows.map(t=>t.ref),Array.from({length:24},(_,i)=>'BUG-'+String(i+1).padStart(3,'0')))
 assert.equal(rows[0].source,'缺陷排查 · 行 2')
 assert.deepEqual(rows.slice(0,4).map(t=>t.priority),[2,1,1,0])
 assert.deepEqual(rows.filter(t=>t.audit).map(t=>t.n),[5,9])
 await page.waitForTimeout(1900)
 assert.deepEqual(notifications(),[{event:'reminder',done:false,attention:true}])
 await page.locator('#body').evaluate(el=>el.scrollTop=0)
 await screenshot('samples-working')
 await page.selectOption('#taskFilter','blocked')
 await page.locator('#selectTasks').check()
 await click('replyToWaiting');await fill('replyGroup','按照自然日统计，含开始和结束当天。')
 await page.locator('#modalOK').click()
 await page.selectOption('#taskFilter','all')
 await page.waitForFunction(()=>document.querySelectorAll('#taskRows .pill.done').length===24)
 await click('report')
 await wait('#reportContent .message.answer')
 await page.waitForFunction(()=>document.querySelector('#toast').hidden)
 await screenshot('samples-finished')
 assert.equal(notifications().length,1)
 assert.ok(app.pendingNotices.has('done'))
 await setup()
 assert.equal(await page.locator('#reminders').isChecked(),true)
 await page.locator('#reminders').uncheck()
 await page.waitForFunction(()=>document.querySelector('#toast').innerText.includes('已关闭'))
 assert.equal(app.pendingNotices.size,0)
 assert.ok(!app.reminderTimer)
 const csv=app.store.render(bid,'csv')
 for(const r of rows)assert.ok(csv.includes(r.ref))
 assert.equal(f.calls.filter(c=>c.url.endsWith('messages')).length,2)
 assert.equal(f.calls.length,28)
 assert.deepEqual(errors,[])
 console.log('PASS blocking, cancel, empty, failure, title survives, actual two-sheet workbook, 24 tasks, one human intervention, two reviews, one automatic summary, ordered references, merged notifications and opt out',f.calls.length)
} catch(e){
 if(page){await screenshot('samples-error').catch(()=>{});console.log((await page.locator('body').innerText()).slice(-310))}
 throw e
}finally{if(ctx)await ctx.close();await app.close();f.stop()}
