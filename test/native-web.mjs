import {Harness} from '../core/dsh.mjs'
import {Models} from '../core/models.mjs'
import {fixture,labModels} from './gateway.mjs'
import {userMessage} from '../core/lib.mjs'
import {mkdtemp} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const data=await mkdtemp(join(process.env.WB_DEV_HOME,'网页 连接 '))
const calls=[],active=[]
const d=new Harness({data,probe:true,onTool:async(p,s)=>{calls.push([p,s]);return '任务已放进面板预览'},log:(...a)=>console.log(a)})
d.on('activity',n=>active.push(n))
const f=await fixture((b,keys)=>{
 const msg=b.messages.at(-1)
 if(keys.includes('super_agent'))assert.ok(!keys.includes('web_fetch')&&!keys.includes('web_search')&&!keys.includes('cua_run_code'),'Unexpected default web or desktop automation tool')
 if(keys.length>1)console.log('tools offered',keys,b.messages.map(m=>m.role+JSON.stringify(m.content).includes('BATCH_DEMO')))
 if(keys.includes('super_agent')&&b.messages.some(m=>m.role==='user'&&JSON.stringify(m).includes('BATCH_DEMO'))&&!b.messages.some(m=>m.role==='tool'))return {tool:'super_agent',args:{action:'preview',lines:'一号\n二号',goal:'核对两项'}}
 if(keys.includes('work_read')&&b.messages.length===1)return {tool:'work_read',args:{path:'test.log'}}
 return {text:'测试回复已送达'}
})
const ms=new Models(data,(code)=>console.log(code))
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
let ctx
try{
 for(const m of labModels(f.url))ms.save(m)
 await ms.start()
 const url=await d.start(ms.rows,ms.url,ms.key)
 for(const m of ms.rows){
  const first=userMessage('查看样例')
  const opts={messages:[first],tools:[{name:'work_read',description:'read',parameters:{type:'object',properties:{path:{type:'string'}},required:['path']}}]}
  const p=await d.generate(m,opts)
  const tool=p.message.content.find(t=>t.type==='tool-call')
  assert.equal(tool?.name,'work_read')
  const resp=await d.generate(m,{...opts,messages:[first,p.message,{role:'tool',toolCallId:tool.id,isError:false,content:[{type:'text',text:'123'}]}]})
  assert.equal(resp.message.content[0].text,'测试回复已送达')
  console.log('checked',m.protocol)
 }
 ctx=await chromium.launchPersistentContext(join(data,'chrome'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:1330,height:824},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
 const page=await ctx.newPage()
 page.setDefaultTimeout(20000)
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await page.waitForSelector('[contenteditable=true],textarea',{timeout:70000})
 await page.waitForTimeout(1300)
 const snap=async name=>page.screenshot({path:join(process.env.WB_DEV_HOME,'native-'+name+'.png')})
 await snap('first')
 for(const label of ['继续','我知道了','继续使用','知道了','开始使用','确认','确定','好的','关闭']){
  const b=page.getByRole('button',{name:label,exact:true}).last()
  if(await b.isVisible()){await b.click({timeout:1500}).catch(()=>{});break}
 }
 await page.waitForTimeout(900)
 await snap('after')
 await page.keyboard.press('Escape')
 const input=page.locator('[contenteditable=true]:visible,textarea:visible').last()
 await input.click({timeout:3800})
 await page.keyboard.insertText('BATCH_DEMO 请委派一批工作')
 await page.keyboard.press('Enter')
 const began=Date.now()
 while(Date.now()-began<90000&&(!calls.length||active.at(-1)!==0||!await page.getByText('测试回复已送达',{exact:false}).last().isVisible())){
  await page.waitForTimeout(180)
 }
 console.log('delegation roundtrip',Date.now()-began,'ms')
 await snap('chat')
 console.log('tool',calls,'calls',f.calls.map(x=>[x.model,x.tools.includes('super_agent')]))
 console.log((await page.locator('body').innerText()).slice(-295))
 assert.equal(calls.length,1);assert.equal(calls[0][0].action,'preview');assert.ok(calls[0][1]);assert.ok(await page.getByText('测试回复已送达',{exact:false}).last().isVisible())
 console.log('live turns',active)
 assert.ok(active.includes(1)&&active.at(-1)===0)
}finally{if(ctx)await ctx.close();await d.stop();ms.stop();f.stop()}
