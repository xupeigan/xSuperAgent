// Local help and privacy checks. Optional second argument is an exported synthetic QA fixture.
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MJS))
const profile=mkdtempSync(join(process.env.WB_DEV_HOME,'图文核对 '))
const folder=resolve(process.argv[2])
const errors=[],remote=[]
console.log(profile)
const ctx=await chromium.launchPersistentContext(join(profile,'browser'),{headless:true,locale:'zh-CN',viewport:{width:1360,height:940},serviceWorkers:'block',executablePath:join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe'),args:['--disable-background-networking','--no-first-run']})
const p=await ctx.newPage()
p.setDefaultTimeout(7000)
p.on('pageerror',e=>errors.push(e.message))
await ctx.route(/^https?:/i,r=>{remote.push(r.request().url());return r.abort()})
const open=file=>p.goto(pathToFileURL(join(folder,file)).href)
const snap=file=>p.screenshot({path:join(profile,file+'.png'),fullPage:true})
async function fit(){
 const [w,c]=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth])
 assert.ok(w<=c+1,'overflow '+w+' '+c)
}
const point=async obj=>{
 await p.setInputFiles('#file',{name:'synthetic-redaction.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))})
 await p.waitForFunction(()=>document.querySelector('#msg')?.textContent)
 return p.inputValue('#plain')
}
try{
 await open('index.html')
 await p.waitForFunction(()=>Array.from(document.images).filter(i=>i.closest('article')).every(i=>i.complete&&i.naturalWidth>0))
 assert.equal(await p.locator('img').count(),15)
 assert.equal(await p.locator('nav a').count(),8)
 const ids=['start','models','tasks','room','chat','desktop','health','upgrade']
 for(const w of [1360,768,380]){
  await p.setViewportSize({width:w,height:900})
  for(const id of ids){
   await p.locator('nav a[href="#'+id+'"]').click()
   await p.locator('#'+id).waitFor({state:'visible'})
   const frame=p.locator('article:visible')
   assert.equal(await frame.count(),1)
   await fit()
   if(w===1360&&['start','upgrade','room','desktop'].includes(id))await snap('guide-'+id)
   if(w===380&&id==='start')await snap('compact')
   const switches=frame.locator('.switch button')
   if(await switches.count()){
    await switches.last().click()
    const key=await switches.last().getAttribute('data-show')
    assert.equal(await frame.locator('.shot:visible').getAttribute('data-key'),key)
    await switches.first().click()
   }
   if(id!=='upgrade'){
    await frame.locator('.shot:visible').click()
    await p.waitForFunction(()=>document.querySelector('dialog')?.open&&document.querySelector('dialog img').naturalWidth>0)
    await p.keyboard.press('Escape')
   }
  }
 }
 await p.setViewportSize({width:1240,height:970})
 await open('diagnostics.html')
 await p.click('#sample')
 assert.match(await p.inputValue('#plain'),/完整样本 30 条/)
 await snap('diag-demo')
 await p.click('#reset');assert.equal(await p.inputValue('#plain'),'')
 if(process.argv[3]){
  const clip=JSON.parse(readFileSync(resolve(process.argv[3]),'utf8'))
  const answer=await point(clip)
  assert.match(answer,/问题片段/);assert.match(answer,/最高的一次采到/)
  assert.ok(!answer.includes(clip.clip.at)&&!answer.includes('127.0.0.1'))
  await snap('clip')
 }
 const body={version:'0.5.2',platform:'win32',arch:'x64',entries:[{event:'gateway_error',status:429},{event:'task_done',ms:1440}]}
 assert.match(await point(body),/网关限流/)
 const time='2026-12-26T07:00:00.000Z'
 const doc={...body,version:'0.6.0',entries:[{event:'gateway_error',status:0,code:'ECONNREFUSED',time},{event:'quota_switch',label:'DO_NOT_LEAK'},{event:'<img src=x onerror=alert(1)>'}],markers:[{time,code:'MANUAL'}],samples:[{time,ws:734,commit:1180,web:423,engine:194,service:44,window:31,desktop:31,other:11,complete:true,available:1250,total:16000,processes:12,measured:12},{time,ws:4500,complete:false}],private:'DO_NOT_LEAK'}
 const safe=await point(doc)
 assert.match(safe,/完整样本 1 条，未计入 1 条/)
 assert.match(safe,/连接被拒绝/)
 assert.match(safe,/桌面助手[^\n]{0,18}31/)
 assert.doesNotMatch(safe,/DO_NOT_LEAK|<img|4500|2026-12-26/)
 await p.locator('#preview summary').click()
 const downloaded=p.waitForEvent('download')
 await p.click('#save')
 const file=await downloaded
 const out=join(profile,'synthetic.md')
 await file.saveAs(out)
 assert.equal(readFileSync(out,'utf8').replace(/^\uFEFF/,''),safe)
 await p.setViewportSize({width:380,height:800});await fit()
 assert.equal(await point({...doc,samples:Array(1441).fill(null)}),'')
 assert.equal(await p.locator('#display').isVisible(),false)
 assert.equal(await point({version:'0.6.0'}),'')
 await open('../examples/practice.html');await fit()
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[])
 const r={chapters:ids.length,pictures:14,widths:[1360,768,380],offline:true,noRemoteRequests:true,oldLog:true,currentLog:true,markedClip:!!process.argv[3],redaction:true,rejectInvalid:true,downloadMatches:true}
 writeFileSync(join(profile,'guide-check.json'),JSON.stringify(r,null,2))
 console.log('PASS',JSON.stringify(r))
}catch(e){console.log('Errors',errors);await snap('check');throw e}
finally{await ctx.close()}
