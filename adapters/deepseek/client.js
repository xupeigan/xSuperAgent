// Browser-side adapter. All vendor-specific slot names, DOM anchors and draft operations stay here.
// The host loads this via the dsh.client manifest. No third-party bundle is changed.
window.__ModuleLoader__.load({
 id:'personal-harness-chat',
 factory:require=>{
  const React=require('react')
  const styles=`
  [data-chat-flow] [data-ph-window]{content-visibility:auto;contain-intrinsic-block-size:auto var(--ph-height)}
  @media print{[data-chat-flow] [data-ph-window]{content-visibility:visible;contain-intrinsic-block-size:none}}
  .ph-annotate{background:transparent;color:inherit;cursor:pointer;border:0;border-inline-start:1px solid var(--dsw-alias-border-l3,#8885);padding:5px 11px;font-size:13px;white-space:nowrap}
  .ph-annotate:hover,.ph-annotate:focus-visible{background:var(--dsw-alias-button-floating-hover,#8882)}
  .ph-comment{font:14px/1.6 "Microsoft YaHei UI",sans-serif;color:var(--dsw-alias-label-primary,CanvasText);background:var(--dsw-alias-button-floating-fill,Canvas);width:min(495px,calc(100vw - 54px));margin:auto;padding:20px;border:1px solid #8884;border-radius:16px;box-shadow:0 15px 55px #0003}
  .ph-comment::backdrop{background:#13253b40}
  .ph-comment h2{font-size:17px;font-weight:600;margin:0 0 12px}
  .ph-comment blockquote,.ph-comment pre{white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;max-height:23vh;margin:8px 0 14px;font:inherit;background:#77889913;border-radius:5px;padding:10px}
  .ph-comment blockquote{border-inline-start:3px solid #6295df}
  .ph-comment label,.ph-comment textarea{display:block;width:100%}
  .ph-comment textarea{box-sizing:border-box;background:transparent;border:1px solid #8886;border-radius:9px;color:inherit;padding:10px;font:inherit;margin:5px 0;resize:vertical;min-height:86px;max-height:30vh;outline-offset:2px}
  .ph-comment footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:16px}
  .ph-comment button{font:inherit;cursor:pointer;border:1px solid #8884;border-radius:9px;padding:5px 14px;color:inherit;background:transparent}
  .ph-comment .send{background:#245ed3;color:white;border:1px solid #245ed3}
  .ph-comment button:disabled{opacity:.5;cursor:default}
  .ph-comment small{font-size:12px;opacity:.84}.ph-comment [role=alert]{color:#d35431;white-space:pre-wrap}
  `
  function annotate(text,actions){
   const stamp=actions?.captureInsertion?.()
   const box=document.createElement('dialog')
   box.className='ph-comment'
   box.setAttribute('aria-label','引用并批注')
   box.innerHTML='<h2>引用并批注</h2><blockquote></blockquote><label>批注<textarea rows="4" maxlength="8000" placeholder="你希望模型核实或修改什么？"></textarea></label><small>只放入当前会话的草稿，发送前仍可编辑。</small><details><summary>预览发给模型的内容</summary><pre></pre></details><div role="alert"></div><footer><button data-cancel>取消</button><button class="send" disabled>加入草稿</button></footer>'
   const el=s=>box.querySelector(s),note=el('textarea'),send=el('.send')
   el('blockquote').textContent=text
   const quote=text.replace(/\r\n?/g,'\n').split('\n').map(line=>'> '+line).join('\n')
   const payload=()=>quote+'\n\n批注　'+note.value.trim()
   function preview(){el('pre').textContent=payload();send.disabled=!note.value.trim()}
   preview();note.addEventListener('input',preview)
   el('[data-cancel]').onclick=()=>box.close()
   send.onclick=()=>{
    try{
     if(!stamp||!actions?.insertText||!actions.insertText('\n'+payload()+'\n',{...stamp,start:stamp.end}))throw Error()
     box.close()
     try{actions.persistDraft?.()}catch{tell(12386)}
    }catch{
     el('details').open=true
     el('[role=alert]').textContent='输入框已变化。为保留原草稿，请手动复制上方预览。'
    }
   }
   box.addEventListener('close',()=>box.remove(),{once:true})
   document.body.append(box)
   box.showModal();note.focus()
  }
  function CommentButton({readText,clearSelection,dismiss,inputActions}){
   return React.createElement('button',{type:'button',className:'ph-annotate','aria-label':'引用并批注',
    onPointerDown:e=>e.preventDefault(),onClick:()=>{
     const text=readText?.()
     if(!text?.trim())return
     clearSelection?.();dismiss?.();annotate(text,inputActions)
    }},'批注')
  }
  // Let the browser skip layout and paint for distant turns. Preserve DOM ownership,
  // keyboard search, text selection and the upstream loader's paging anchors.
  const preferences={pressure:'normal',windowed:true,trim:true}
  const changes=new EventTarget()
  let resting=false
  function wake(){
   if(resting){resting=false;tell(12388)}
  }
  const tell=code=>{try{window.chrome?.webview?.postMessage(code)}catch{}}
  function listen(e){
   const p=e.data
   if(!p||p.op!=='resource')return
   if(['normal','watch','low'].includes(p.pressure))preferences.pressure=p.pressure
   for(const k of ['windowed','trim'])if(typeof p[k]==='boolean')preferences[k]=p[k]
   changes.dispatchEvent(new Event('policy'))
  }
  function manage(element,session){
   if(!element||!session)return
   wake()
   const controller=new AbortController(),signal=controller.signal
   let flow,scroller,observer,resize,turnCount=0,lastAction=performance.now(),next=0,measuredWidth=0
   let timer=0,queued=false,alive=true,limited=false,announced=false
   const decorated=new Set()
   const windowSupport=CSS.supports('content-visibility','auto')&&CSS.supports('contain-intrinsic-block-size','auto 12px')
   function clear(node){node.removeAttribute('data-ph-window');node.style.removeProperty('--ph-height');decorated.delete(node)}
   function reset(){
    observer?.disconnect();resize?.disconnect()
    scroller?.removeEventListener('scroll',touch)
    if(flow?.isConnected)for(const node of decorated)clear(node)
    else decorated.clear()
    if(flow)delete flow.dataset.phHistory
    flow=null;scroller=null;turnCount=0;measuredWidth=0
   }
   function touch(){lastAction=performance.now()}
   function update(){
    queued=false
    if(!alive||!flow?.isConnected)return
    const rows=flow.querySelectorAll('[data-chat-flow-kind="assistant-step"][data-chat-turn]')
    turnCount=rows.length
    const width=flow.clientWidth
    if(!width)return
    const reform=Math.abs(measuredWidth-width)>2
    measuredWidth=width
    const use=preferences.windowed&&windowSupport&&rows.length>=40
    flow.dataset.phHistory=use?'auto':'plain'
    if(!use||reform)for(const row of decorated)clear(row)
    if(!use)return
    const eligible=new Set(Array.from(rows).slice(0,-2))
    for(const row of decorated)if(!eligible.has(row))clear(row)
    const pending=[]
    for(const node of eligible){
     if(decorated.has(node)||node.matches('[data-turn-process-hidden]')||node.querySelector('textarea, input, video, [contenteditable=true], details[open]'))continue
     const h=node.getBoundingClientRect().height
     if(h>1)pending.push([node,h])
    }
    for(const [node,h] of pending){
     node.style.setProperty('--ph-height',Math.ceil(h)+'px')
     node.setAttribute('data-ph-window','')
     decorated.add(node)
    }
    if(decorated.size&&!announced){announced=true;tell(12384)}
   }
   function queue(){
    if(queued||!alive)return
    queued=true
    next=requestAnimationFrame(update)
   }
   function find(){
    if(!alive||!element.isConnected)return
    if(flow?.isConnected)return
    reset()
    // Do not guess across two open chat panes.
    let cursor=element.parentElement
    while(cursor){
     const found=cursor.querySelectorAll('[data-chat-flow]:not([data-step-process-content])')
     if(found.length===1){flow=found[0];break}
     if(found.length>1)break
     cursor=cursor.parentElement
    }
    if(!flow)return
    scroller=flow.parentElement
    while(scroller&&scroller!==document.body&&!['auto','scroll'].includes(getComputedStyle(scroller).overflowY))scroller=scroller.parentElement
    if(!scroller||scroller===document.body){reset();return}
    touch()
    scroller.addEventListener('scroll',touch,{passive:true,signal})
    observer=new MutationObserver(list=>{
     if(list.some(m=>!m.target.closest?.('[data-chat-flow-kind]')))queue()
    })
    observer.observe(flow,{childList:true,subtree:true})
    resize=new ResizeObserver(()=>{if(flow&&Math.abs(flow.clientWidth-measuredWidth)>2)queue()})
    resize.observe(flow)
    queue()
   }
   function maintenance(){
    if(!alive)return
    try{
     if(!flow?.isConnected)find()
     if(!flow||!scroller||turnCount<60||!preferences.trim)return
     const wait=preferences.pressure==='low'?8000:preferences.pressure==='watch'?20000:60000
     if(performance.now()-lastAction<wait||scroller.clientHeight<=0)return
     // A reader in the middle of the history, even one who is idle, retains the exact range.
     if(scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop>12)return
     if(!window.getSelection()?.isCollapsed||document.querySelector('dialog[open],[role=dialog],[data-selection-action-bar],[data-chat-running]'))return
     const inputs=Array.from(document.querySelectorAll('[data-lexical-editor=true]'))
     if(inputs.some(el=>el.textContent.trim()||el.querySelector('[contenteditable=false]')))return
     const s=session.getSnapshot?.()
     if(!s||s.openState!=='open'||s.running!==false||s.loadingOlder||s.removed||s.pendingInputs?.length||s.pendingSubmissions?.length)return
     if(typeof session.bufferOlder!=='function'){if(!limited)tell(12386);limited=true;return}
     // Upstream validates durability before replacing the visible range. No transport is closed.
     const before=turnCount
     session.bufferOlder()
     touch()
     requestAnimationFrame(()=>{if(alive&&flow?.isConnected){
      update()
      if(turnCount<before){flow.dataset.phTrim='1';resting=true;tell(12385)}
     }})
    }catch{if(!limited)tell(12386);limited=true}
   }
   for(const event of ['pointerdown','wheel','keydown','input','touchstart'])document.addEventListener(event,touch,{capture:true,passive:true,signal})
   changes.addEventListener('policy',queue,{signal})
   find()
   timer=setInterval(maintenance,2000)
   return ()=>{alive=false;controller.abort();clearInterval(timer);cancelAnimationFrame(next);reset()}
  }
  function HistorySeat({getBound}){
   const ref=React.useRef(null)
   React.useEffect(()=>{
    try{return manage(ref.current,getBound?.())}catch{tell(12386)}
   },[getBound])
   return React.createElement('span',{hidden:true,ref,'data-ph-anchor':''})
  }
  // The native shell only requests an empty chat. It does not know the upstream DOM.
  // A changed or ambiguous page always falls back to the user's preview.
  const dialog=()=>document.querySelector('dialog[open],[role=dialog]')
  function composer(){
   const list=Array.from(document.querySelectorAll('[contenteditable=true][data-lexical-editor=true]')).filter(e=>e.getBoundingClientRect().width>30)
   return list.length===1?list[0]:null
  }
  const handoff=Object.freeze({
   openDraft(){
    if(dialog())return false
    const buttons=Array.from(document.querySelectorAll('button[aria-label]')).filter(b=>
     ['新建会话','New session','新規セッション'].includes(b.getAttribute('aria-label'))&&!b.disabled&&b.getBoundingClientRect().width>8)
    // The brand and the dedicated sidebar action can both mean "New session".
    const direct=buttons.filter(b=>b.closest('[data-slot="sidebar.session.action"]'))
    const action=direct.length===1?direct[0]:buttons.length===1?buttons[0]:null
    if(!action)return false
    action.click()
    return true
   },
   focusBlank(){
    const el=composer()
    if(!el||el.innerText.trim()||el.querySelector('[contenteditable=false]')||dialog()||document.querySelector('[data-chat-flow-kind="user"]'))return false
    const body=document.body.innerText
    if(!['探索未至之境','Into the Unknown','未知への挑戦'].some(t=>body.includes(t)))return false
    el.focus()
    return document.activeElement===el
   },
   hasDraft(){return !!composer()?.innerText.trim()}
  })
  function apply(ctx){
   const signal=new AbortController()
   for(const key of ['pointerdown','wheel','keydown','input','touchstart','click','focusin'])
    document.addEventListener(key,wake,{capture:true,passive:true,signal:signal.signal})
   const css=document.createElement('style')
   css.textContent=styles;document.head.append(css)
   document.documentElement.dataset.phChat='1'
   window.personalWorkbench=handoff
   ctx.slots.inject('conversation.chat.selection-actions',()=>ctx.slots.register({
    name:'conversation.chat.selection-actions',id:'personal-comment'
   },CommentButton))
   ctx.slots.inject('conversation.input.overlay',()=>ctx.slots.register({
    name:'conversation.input.overlay',id:'personal-history',order:99,
    inject:sessionId=>({getBound:()=>ctx.sessions.binding(sessionId)?.session})
   },HistorySeat))
   window.chrome?.webview?.addEventListener?.('message',listen)
   tell(12387)
   ctx.on('dispose',()=>{
    window.chrome?.webview?.removeEventListener?.('message',listen)
    signal.abort();wake()
    if(window.personalWorkbench===handoff)delete window.personalWorkbench
    css.remove();delete document.documentElement.dataset.phChat
   })
  }
  return {name:'personal-harness-chat',inject:['slots','sessions'],apply}
 }
})
