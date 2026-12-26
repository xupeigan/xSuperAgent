import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {Workspace} from '../core/server.mjs'
import {userMessage,textBlock} from '../core/lib.mjs'
import {fixture} from './gateway.mjs'
import {ProtocolSwitch} from '../core/quota.mjs'

const data=mkdtempSync(join(process.env.WB_DEV_HOME,'跨接口测试 ')),seen=[]
const app=new Workspace(data,{probe:true}),ms=app.models
const f=await fixture(async(b,tools,anthropic,req)=>{
 const raw=JSON.stringify(b)
 const ask=raw.includes('WANT_TOOL')&&!raw.includes('TOOL_RESULT_RECEIPT')
 seen.push({name:b.model,tools,raw,anthropic,keys:Object.keys(req.headers).filter(k=>k.startsWith('x-wb-')),auth:req.headers.authorization||req.headers['x-api-key']})
 if(b.model.startsWith('dry')){
  if(raw.includes('NO_BILLING'))return {error:429,reason:{code:'1302',message:'限流'}}
  return {error:429,reason:{code:'1113',message:'余额不足'}}
 }
 if(ask)return {tool:'token_check',args:{tag:'ok'}}
 return {text:'备用模型确认 '+b.model+'，已收到消息。'}
})
const make=(model,protocol)=>ms.save({label:model,model,endpoint:f.url,protocol})
const a=make('dry-open','openai'),b=make('live-anth','anthropic'),c=make('dry-anth','anthropic'),d=make('live-open','openai')
const ask=(id,value,extra={})=>app.host.generate(ms.get(id),{system:'仅测试本地接口',messages:[userMessage(value)],...extra})
const connect=(source,target)=>ms.link(source,target,true)
let browser,page
try{
 console.log('lab',data)
 connect(a,b);connect(c,d)
 const sw=new ProtocolSwitch(id=>ms.get(id))
 const key='a'.repeat(24)
 assert.ok(sw.offer(key,ms.get(a),ms.get(b),null))
 assert.equal(sw.claim(key,d),null);assert.equal(sw.claim(key,a).id,b)
 assert.equal(sw.use(key,d,null),null);assert.equal(sw.use(key,b,null).id,a);assert.equal(sw.use(key,b,null),null)
 assert.ok(sw.offer(key,ms.get(a),ms.get(b),null));assert.equal(sw.claim(key,a).id,b)
 connect(a,'');assert.equal(sw.use(key,b,null),null);sw.clear();connect(a,b)
 await app.start()
 assert.ok(app.host.ready)
 for(const id of [a,b,c,d]){ms.get(id).sealed='fixture';ms.plain.set(id,'test-'+id)}
 const one=await ask(a,'A_TO_B')
 assert.equal(one.actualModel,b)
 assert.equal(seen[0].auth,'Bearer test-'+a)
 assert.equal(seen[1].auth,'test-'+b)
 assert.equal(seen[1].anthropic,true)
 const two=await ask(c,'C_TO_D')
 assert.equal(two.actualModel,d)
 assert.equal(seen[2].auth,'test-'+c);assert.equal(seen[3].auth,'Bearer test-'+d)
 assert.equal(seen[3].anthropic,false)
 const count=seen.length
 await assert.rejects(ask(a,'PROBE',{probe:true}),e=>e.code==='MODEL_QUOTA')
 assert.equal(seen.length,count+1);assert.equal(seen.at(-1).name,'dry-open')
 connect(a,b)
 await assert.rejects(ask(a,'NO_BILLING'),e=>e.code==='MODEL_BUSY')
 assert.equal(seen.length,count+2)
 connect(a,b);connect(c,d)
 const tools=[{name:'token_check',description:'本机回执',parameters:{type:'object',properties:{tag:{type:'string'}}}}]
 const results=await Promise.all([ask(a,'WANT_TOOL ALPHA',{tools}),ask(c,'WANT_TOOL BETA',{tools})])
 for(const [i,r] of results.entries()){
  const block=r.message.content.find(k=>k.type==='tool-call')
  assert.ok(block?.name==='token_check')
  const prompt=i===0?'WANT_TOOL ALPHA':'WANT_TOOL BETA'
  const answered=await ask(i===0?a:c,'',{
   tools,messages:[userMessage(prompt),r.message,{role:'tool',toolCallId:block.id,isError:false,content:[textBlock('TOOL_RESULT_RECEIPT')]}]})
  assert.equal(answered.actualModel,i===0?b:d)
  assert.ok(seen.at(-1).raw.includes('TOOL_RESULT_RECEIPT'))
  assert.ok(!seen.at(-1).raw.includes(i===0?'BETA':'ALPHA'))
 }
 assert.ok(seen.every(v=>!v.keys.length))
 connect(a,c);connect(c,b)
 const start=seen.length
 await assert.rejects(ask(a,'BOTH_DRY'),e=>e.code==='MODEL_QUOTA')
 assert.deepEqual(seen.slice(start).map(x=>x.name),['dry-open','dry-anth'])
 assert.equal(ms.switches.offers.size,0)
 console.log('Both protocols, tool pairs, concurrency and one hop OK')
 connect(a,b)
 const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
 browser=await chromium.launchPersistentContext(join(data,'web'),{executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),headless:true,locale:'zh-CN',viewport:{width:1250,height:790},serviceWorkers:'block',args:['--disable-background-networking','--no-first-run']})
 const allowed=[app.panelUrl,app.host.web].map(v=>new URL(v).origin)
 await browser.route('**/*',r=>allowed.includes(new URL(r.request().url()).origin)?r.continue():r.abort())
 page=await browser.newPage();page.setDefaultTimeout(25000)
 await page.goto(app.host.web,{waitUntil:'domcontentloaded'})
 const input=page.locator('[contenteditable=true][data-lexical-editor=true]:visible').last()
 await input.waitFor({timeout:70000})
 const accept=page.getByRole('button',{name:'继续',exact:true}).last()
 if(await accept.isVisible())await accept.click()
 for(let i=0;i<2;i++){
  await input.click();await page.keyboard.insertText('ORIGINAL_CHAT_'+i);await page.keyboard.press('Enter')
  await page.waitForFunction(n=>(document.body.innerText.match(/备用模型确认 live-anth/g)||[]).length>n,i)
  for(let j=0;j<50&&app.host.front>0;j++)await wait(80)
 }
 assert.equal(seen.at(-1).name,'live-anth')
 assert.ok(seen.at(-1).raw.includes('ORIGINAL_CHAT_0')&&seen.at(-1).raw.includes('ORIGINAL_CHAT_1'))
 assert.equal(ms.switches.offers.size,0)
 console.log('PASS real DSH chat history + cross-protocol fallback')
}catch(e){
 console.log('requests',seen.map(x=>x.name),'offers',ms.switches.offers.size)
 if(page)console.log('UI',(await page.locator('body').innerText()).slice(-380))
 throw e
}finally{await browser?.close();await app.close();f.stop()}
