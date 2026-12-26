import {Harness} from '../core/dsh.mjs'
import {Models} from '../core/models.mjs'
import {fixture,labModels} from './gateway.mjs'
import {userMessage} from '../core/lib.mjs'
import {mkdtemp} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const data=await mkdtemp(join(process.env.WB_DEV_HOME,'网页 连接 '))
const trials=[],time=()=>Number(process.hrtime.bigint()/1000000n)
let row=null,i=0
const d=new Harness({data,probe:true,onTool:async()=>'done',log:()=>{}})
d.on('activity',n=>{if(row)row[n>0?'turn':'idle']=time()-row.start})
const f=await fixture((b,keys)=>{
 if(!keys.includes('super_agent'))return {text:'线程标题'}
 if(row)row.gateway=time()-row.start
 return {text:'LOCAL-ECHO-'+(++i)+'-DONE'}
})
const ms=new Models(data,(code)=>{if(row&&['model_headers','gateway_ok'].includes(code))row[code]=time()-row.start})
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
let ctx
try{
 for(const m of labModels(f.url))ms.save(m)
 await ms.start()
 const url=await d.start(ms.rows,ms.url,ms.key)
 ctx=await chromium.launchPersistentContext(join(data,'chrome'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:1330,height:824},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
 const page=await ctx.newPage()
 page.setDefaultTimeout(20000)
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await page.waitForSelector('[contenteditable=true],textarea',{timeout:70000})
 await page.waitForTimeout(1300)
 for(const label of ['继续','我知道了','继续使用','知道了','开始使用','确认','确定','好的','关闭']){
  const b=page.getByRole('button',{name:label,exact:true}).last()
  if(await b.isVisible()){await b.click({timeout:1500}).catch(()=>{});break}
 }

 await page.keyboard.press('Escape')
 await page.waitForTimeout(270)
 const n=Number(process.argv[2]||5)
 for(let k=1;k<=n;k++){
  const input=page.locator('[contenteditable=true]:visible,textarea:visible').last()
  await input.click();await page.keyboard.insertText('本机耗时测量 第 '+k+' 轮')
  row={n:k,start:time()}
  await page.keyboard.press('Enter')
  row.key=time()-row.start
  const msg='LOCAL-ECHO-'+k+'-DONE'
  await page.waitForFunction(text=>document.body.innerText.includes(text),msg,{polling:24,timeout:70000})
  row.visible=time()-row.start
  while(!row.idle&&time()-row.start<60000)await page.waitForTimeout(10)
  assert.ok(row.idle&&row.gateway)
  const {start,...data}=row
  trials.push(data)
  console.log(JSON.stringify(data))
  row=null;await page.waitForTimeout(180)
 }
 console.log('PASS',trials.length,'timed original chat turns, fixed local response, no tool use')
}finally{if(ctx)await ctx.close();await d.stop();ms.stop();f.stop()}
