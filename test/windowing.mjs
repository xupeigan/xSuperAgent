import assert from 'node:assert/strict'

// Inject only in synthetic Chrome. The normal WebView2 uses its host's resource message.
export async function channel(page){
 await page.addInitScript(()=>{
  const listener=new EventTarget(),codes=[]
  window.eventsFromDesk=codes
  window.pressureForTest=data=>listener.dispatchEvent(new MessageEvent('message',{data:{op:'resource',...data}}))
  Object.defineProperty(window.chrome,'webview',{value:{addEventListener:(...p)=>listener.addEventListener(...p),removeEventListener:(...p)=>listener.removeEventListener(...p),postMessage:n=>codes.push(n)}})
  window.rootFlow=()=>document.querySelector('[data-chat-flow]:not([data-step-process-content])')
  window.scroller=()=>{
   let p=rootFlow()?.parentElement
   while(p&&!['auto','scroll'].includes(getComputedStyle(p).overflowY))p=p.parentElement
   return p
  }
  window.countRows=()=>rootFlow()?.querySelectorAll('[data-chat-flow-kind="assistant-step"]').length||0
  window.skipEvents=0
  document.addEventListener('contentvisibilityautostatechange',e=>{if(e.skipped&&e.target.hasAttribute('data-ph-window'))window.skipEvents++},true)
 })
}

export async function verifyHistory(page,total,first,last){
 await page.waitForFunction(()=>window.eventsFromDesk.includes(12387)&&rootFlow()?.dataset.phHistory)
 const recent=await page.evaluate(()=>countRows())
 assert.ok(recent>0&&recent<=total)
 const oldest=async()=>{
  for(let pass=0;pass<Math.ceil(total/15)+4;pass++){
   const ok=await page.evaluate(first=>{
    const p=scroller();p.scrollTo({top:0,behavior:'instant'})
    p.dispatchEvent(new Event('scroll'))
    return rootFlow().textContent.includes(first)
   },first)
   await page.waitForTimeout(570)
   if(ok)break
  }
  await page.waitForFunction(n=>countRows()===n,total,{timeout:8000})
  await page.waitForFunction(()=>rootFlow().dataset.phHistory==='auto'&&window.skipEvents>0,undefined,{timeout:6000})
 }
 await oldest()
 const rollup=await page.evaluate(([first,last])=>{
  const rows=[...document.querySelectorAll('[data-ph-window]')]
  return {earliest:rootFlow().textContent.includes(first),latest:rootFlow().textContent.includes(last),all:countRows(),eligible:rows.length,skipped:window.skipEvents,visible:rows.filter(e=>e.querySelector('p')?.checkVisibility({contentVisibilityAuto:true})).length}
 },[first,last])
 assert.ok(rollup.earliest&&rollup.latest)
 assert.ok(rollup.eligible>=total-3&&rollup.eligible<total)
 await page.evaluate(()=>window.pressureForTest({windowed:false,pressure:'low'}))
 await page.waitForFunction(()=>!document.querySelector('[data-ph-window]'))
 await page.evaluate(()=>window.pressureForTest({windowed:true}))
 await page.waitForFunction(()=>document.querySelector('[data-ph-window]'))
 await page.waitForTimeout(11100)
 assert.equal(await page.evaluate(()=>countRows()),total,'idle reading older content preserves the entire loaded range')
 const input=page.locator('[data-lexical-editor=true]:visible').last()
 await input.click();await page.keyboard.insertText('DRAFT_FOR_RETENTION')
 const bottom=()=>page.evaluate(()=>{const p=scroller();p.scrollTo({top:p.scrollHeight,behavior:'instant'})})
 await bottom()
 await page.waitForTimeout(11100)
 assert.equal(await page.evaluate(()=>countRows()),total,'never trim a draft')
 assert.match(await input.textContent(),/DRAFT_FOR_RETENTION/)
 await input.click();await page.keyboard.press('Control+a');await page.keyboard.press('Backspace')
 await bottom()
 await page.waitForFunction(()=>window.eventsFromDesk.includes(12385)&&countRows()<60,undefined,{timeout:18000})
 const reduced=await page.evaluate(()=>countRows())
 assert.ok(reduced>0&&await page.evaluate(last=>rootFlow().textContent.includes(last),last))
 assert.ok(!await page.evaluate(()=>window.eventsFromDesk.includes(12386)))
 await input.click()
 await page.waitForFunction(()=>window.eventsFromDesk.includes(12388),undefined,{timeout:3500})
 await oldest()
 assert.ok(await page.evaluate(first=>rootFlow().textContent.includes(first),first))
 await page.evaluate(()=>window.pressureForTest({pressure:'normal'}));await bottom()
 return {recent,...rollup,olderKept:true,draftKept:true,reduced,reloaded:await page.evaluate(()=>countRows())}
}
