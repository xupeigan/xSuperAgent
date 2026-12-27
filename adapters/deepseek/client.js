// Browser-side adapter. All vendor-specific slot names, DOM anchors and draft operations stay here.
// The host loads this via the dsh.client manifest. No third-party bundle is changed.
window.__ModuleLoader__.load({
 id:'personal-harness-chat',
 factory:require=>{
  const React=require('react')
  const styles=`
/* Custom elements inherit the current Harness theme and font. */
html[data-xsa-theme=dark] :is(.xsa-rail,.xsa-strip,.xsa-log,.xsa-extra,.xsa-context,.xsa-rename,.xsa-note){color-scheme:dark}
html[data-xsa-theme=light] :is(.xsa-rail,.xsa-strip,.xsa-log,.xsa-extra,.xsa-context,.xsa-rename,.xsa-note){color-scheme:light}
.xsa-rail,.xsa-strip,.xsa-log,.xsa-extra,.xsa-link,.xsa-context,.xsa-note{--xs-soft:color-mix(in srgb,currentColor 6%,transparent);--xs-line:color-mix(in srgb,currentColor 12%,transparent);--xs-blue:light-dark(#235ccb,#97b9ff);--xs-warn:light-dark(#a14b09,#ffc079);--xs-green:light-dark(#08775f,#71d9b6);--xs-quiet:color-mix(in srgb,currentColor 68%,transparent);box-sizing:border-box}
.xsa-rail{display:flex;flex-direction:column;align-self:stretch;min-width:0;width:100%;font-size:14px;gap:1px}
.xsa-rail button,.xsa-strip button,.xsa-log button,.xsa-extra button,.xsa-link,.xsa-context button{display:inline-flex;align-items:center;gap:7px;color:inherit;font:inherit;min-width:0;user-select:none;background:transparent;border:0;border-radius:8px;cursor:pointer;box-sizing:border-box;padding:5px 9px;line-height:1.4;text-align:left}
.xsa-rail button:hover,.xsa-strip button:hover,.xsa-log button:hover,.xsa-extra button:hover,.xsa-link:hover,.xsa-context button:hover{background:var(--xs-soft)}
.xsa-rail button:focus-visible,.xsa-strip button:focus-visible,.xsa-log button:focus-visible,.xsa-extra button:focus-visible,.xsa-link:focus-visible{outline:2px solid var(--xs-blue);outline-offset:-2px}
.xsa-rail svg,.xsa-strip svg,.xsa-log svg,.xsa-link svg,.xsa-extra svg{flex:none;display:block}
.xsa-rail .xsa-entry{min-height:34px;padding:6px 9px;flex:1;gap:7px}
.xsa-rail .xsa-row{display:flex;align-items:center;min-width:0;gap:1px}
.xsa-rail .xsa-arrow,.xsa-rail .xsa-add{padding:0;min-height:28px;width:23px;justify-content:center;color:var(--xs-quiet);flex-shrink:0}
.xsa-rail .xsa-add{width:28px;color:inherit}
.xsa-rail .xsa-name{position:relative;flex:1;min-height:33px;padding:5px 8px}
.xsa-rail .xsa-name[aria-current=true]{background:color-mix(in srgb,currentColor 9%,transparent);font-weight:550}
.xsa-fill{min-width:0;flex:1;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.xsa-rail .xsa-child{margin-left:28px;min-height:31px;padding:5px 7px;font-size:13px;gap:6px}
.xsa-rail .xsa-child[aria-current=true]{background:var(--xs-soft);color:var(--xs-blue)}
.xsa-rail small,.xsa-strip small,.xsa-log small{font-size:12px;font-weight:400;color:var(--xs-quiet);font-variant-numeric:tabular-nums;white-space:nowrap}
.xsa-rail .xsa-blue,.xsa-strip .xsa-blue,.xsa-log .xsa-blue,.xsa-link{color:var(--xs-blue)}
.xsa-rail .xsa-warn,.xsa-strip .xsa-warn,.xsa-log .xsa-warn{color:var(--xs-warn)}
.xsa-rail .xsa-green{color:var(--xs-green)}
.xsa-rail .xsa-dot{width:6px;height:6px;border-radius:50%;background:var(--xs-blue)}
.xsa-rail .xsa-items{display:flex;flex-direction:column;min-width:0;max-height:45vh;overflow:auto;scrollbar-width:thin;scrollbar-gutter:auto}
.xsa-rail .xsa-less{font-size:12px;color:var(--xs-quiet);margin-left:24px}
.xsa-rail.slim .xsa-entry{flex:none;justify-content:center;padding:8px 0;width:100%}
.xsa-strip{display:flex;flex-direction:column;align-items:stretch;gap:3px;min-width:0;width:min(714px,calc(100% - 30px));margin:0 auto 7px;font-size:13px}
.xsa-strip .xsa-buttons{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.xsa-strip button,.xsa-log button,.xsa-link{font-size:13px;border:1px solid var(--xs-line);padding:4px 10px}
.xsa-strip .xsa-summary{line-height:1.6;overflow-wrap:anywhere;padding:5px 6px}
.xsa-strip .xsa-summary button{border:0;color:var(--xs-blue);padding:2px 6px}
.xsa-strip select{max-width:190px;border:1px solid var(--xs-line);border-radius:7px;padding:4px 7px;font:inherit;color:inherit;background:Canvas}
.xsa-log{width:100%;min-height:0;height:100%;display:flex;flex-direction:column;color:inherit}
.xsa-log>header,.xsa-log>footer{display:flex;gap:10px;align-items:center;padding:12px clamp(10px,3vw,32px);font-size:14px}
.xsa-log>header{border-bottom:1px solid var(--xs-line)}
.xsa-log>footer{border-top:1px solid var(--xs-line);justify-content:center;flex-wrap:wrap}
.xsa-log>main{display:block;flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.xsa-log article{max-width:760px;margin:auto;padding:25px 26px 80px;font-size:15px;line-height:1.76;overflow-wrap:anywhere}
.xsa-log h2{font-size:20px;line-height:1.4;margin:0 0 10px}
.xsa-log p{margin:8px 0 20px;white-space:pre-wrap}
.xsa-log summary{cursor:pointer}
.xsa-log details{padding:10px 0;border-top:1px solid var(--xs-line)}
.xsa-log .xsa-bubble{background:var(--xs-soft);width:fit-content;max-width:92%;margin:12px 0 24px auto;padding:12px 16px;white-space:pre-wrap;border-radius:15px 15px 3px 15px}
.xsa-log .xsa-step{margin:20px 0}
.xsa-log .xsa-step>strong{font-size:14px}
.xsa-log .xsa-step small{display:inline-block;margin-left:10px}
.xsa-log .xsa-action{background:var(--xs-blue);color:light-dark(#fff,#132344);padding:7px 15px}
.xsa-extra{display:grid;gap:2px;padding:3px;font-size:14px}
.xsa-extra button{min-height:32px;width:100%;gap:10px;padding:6px 10px}
.xsa-extra small{margin-left:auto;opacity:.68;font-size:12px}
.xsa-extra button:focus-visible{background:var(--xs-soft)}
.xsa-note{position:fixed;inset:auto auto 28px 50%;transform:translateX(-50%);border-radius:12px;box-shadow:0 5px 28px #0f1c3630;border:1px solid #8995ac42;padding:10px 16px;z-index:2147483600;background:light-dark(#fff,#292e39);color:light-dark(#151b27,#f2f4fa);max-width:74vw;font-size:14px;pointer-events:none}
.xsa-layer{position:fixed;inset:0;z-index:2147483540;background:#10152556}
.xsa-indicate{outline:3px solid #4c8dff!important;outline-offset:1px;box-shadow:0 0 0 6px #3973ff20!important;border-radius:6px}
.xsa-guide{position:fixed;pointer-events:none;z-index:2147483601;background:#2f65d7;color:white;border-radius:9px;padding:6px 12px;box-shadow:0 5px 20px #0002;font-size:13px}
.xsa-hold{width:100%;height:100%;min-height:200px;overflow:hidden}
[data-xsa-host]{overflow:hidden!important}
[data-xsa-host] [data-slot='settings.models.footer']{display:block;min-height:0}
[data-xsa-models]>:not([data-slot='settings.models.footer']):not(.xsa-hold){display:none!important}
[data-xsa-hide]{display:none!important}
.xsa-rail .xsa-row:hover .xsa-menu,.xsa-rail .xsa-menu:focus{display:flex}
.xsa-rail .xsa-menu{display:none;padding:5px;font-size:14px;height:26px}
.xsa-context{z-index:2147483560;position:fixed;min-width:156px;background:light-dark(white,#282b34);color:light-dark(#222831,#f1f4fa);border:1px solid var(--xs-line);border-radius:12px;box-shadow:0 7px 30px #0f162d26;display:flex;flex-direction:column;padding:5px;font-size:14px}
.xsa-rename{padding:18px 20px;min-width:265px;max-width:90vw;border-radius:15px;border:1px solid #8885;box-shadow:0 8px 46px #0002;margin:auto;background:Canvas;color:CanvasText;font-size:14px}
.xsa-rename form{display:grid;gap:12px}
.xsa-rename input{border:1px solid #9997;background:none;color:inherit;padding:10px;border-radius:9px;min-width:290px}
.xsa-rename footer{display:flex;gap:12px;justify-content:flex-end}
.xsa-rename button{cursor:pointer;background:none;color:inherit;border:1px solid #919bad66;border-radius:8px;padding:6px 12px}
.xsa-rename button[type=submit]{background:#2d62e7;color:white}
.xsa-rename::backdrop{background:#13182555}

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
  function installWorkspace(ctx){
   // Bind to the public slot ledger. Only this adapter knows about the web shell.
   const h=React.createElement,controller=new AbortController(),signal=controller.signal
   const sessions=ctx.sessions,spaces=ctx.workspaces,layout=ctx.layout,nav=ctx.uiWorkspace
   const slot=(name,id,component,options={})=>ctx.slots.inject(name,()=>ctx.slots.register({name,...(id?{id}:{}),...options},component))
   const transitions=new Set(),requests=new Map(),expanded=new Set(),kids=new Map(),hiddenParents=new Set()
   let rows=[],incoming=[],more=false,limit=50,rail,railHost,wide=true,folded=false,notice,guide,mark,menu,layer
   let desk={open:false},loading=false,closeSettings,seq=0,fresh=0,selection=null,active='',watch,guideTimer,noteTimer,focusToken=0
   let unmounted=false
   const numState={blocked:'待补充',verify:'待核实',running:'进行中',failed:'失败',queued:'排队中',done:'已完成',cancelled:'已取消',paused:'已暂停'}
   const tone=k=>['failed','blocked','verify'].includes(k)?'xsa-warn':k==='done'?'xsa-green':k==='running'?'xsa-blue':''
   const ids=r=>r.sid||r.current
   const find=sid=>rows.find(r=>r.sid&&r.sid===sid)
   const batch=r=>r?.batches.find(b=>b.id===r.current)
   const snapshot=()=>sessions.list.getSnapshot()
   const mainId=()=>Object.values(snapshot().byId).find(v=>v.retainedBy?.mainView)?.id||''
   const selected=()=>layout.panelInfo.getSnapshot().activePanelId
   const current=()=>selected()==='xsa-child'?selection?.sid:mainId()
   // This DSH revision can reuse *any* named blank when no preset is requested.
   // Decline only collisions with the supervisor's blank. Do not move, edit or
   // consume the user's ordinary drafts. Restore the service on plugin unload.
   const create=sessions.create
   const guardedCreate=function(request){
    const named=request?.sessionId
    if(named&&request.agentPreset!=='xsa'&&(find(named)||snapshot().byId[named]?.projectionValues?.agentPreset==='xsa')){
     const {sessionId,...args}=request
     const index=spaces.list.getSnapshot()
     const project=index.items.find(w=>w.workspaceId===request.workspaceId)
     const available=project?.sessionIds.find(id=>{
      const item=snapshot().byId[id]
      return id!==sessionId&&item?.blank&&!find(id)&&item.projectionValues?.agentPreset!=='xsa'&&
       item.cwd===project.path&&!index.archivedSessionIds?.includes(id)&&
       (!args.agentPreset||item.projectionValues?.agentPreset===args.agentPreset)
     })
     if(available)args.sessionId=available
     return create.call(this,args)
    }
    return create.call(this,request)
   }
   sessions.create=guardedCreate
   const icons={plus:'M12 5v14M5 12h14',desk:'M4 4h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2M12 18v3m-4 0h8',
    stack:'M12 2 2 7l10 5 10-5-10-5Zm-10 10 10 5 10-5M2 17l10 5 10-5',arrow:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',
    discuss:'M6 17 2 20V5a2 2 0 012-2h11a2 2 0 012 2v9a2 2 0 01-2 2H6Zm4 2h8l4 3V9h-2',
    mark:'M5 22V4c6-5 9 4 15 0v11c-6 5-9-4-15 0',folder:'M3 19V5a2 2 0 012-2h5l3 3h6a2 2 0 012 2v2H6L3 19h16l3-9h-1',
    settings:'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l3 3m6 6 3 3M6 18l3-3m6-6 3-3 M19 12a7 7 0 11-14 0 7 7 0 1114 0M14 12a2 2 0 11-4 0 2 2 0 114 0',
    back:'M20 12H5m7-7-7 7 7 7',meter:'M3 19h18M6 16V9m6 7V4m6 12v-5',file:'M5 3h9l5 5v13H5V3m9 0v6h5M8 13h8m-8 4h5'}
   const icon=(key,size=16)=>h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:icons[key]}))
   const make=(tag,cls='',text='',el)=>{
    const e=document.createElement(tag)
    if(cls)e.className=cls
    if(text)e.textContent=text
    el?.append(e);return e
   }
   const act=(el,label,fn,cls='',key)=>{
    const b=make('button',cls,'',el)
    b.type='button';b.title=label;b.setAttribute('aria-label',label)
    if(key)b.dataset.xsa=key
    b.onclick=e=>{e.preventDefault();e.stopPropagation();Promise.resolve().then(()=>fn(e)).catch(trouble)}
    return b
   }
   function svg(el,name,size=16){
    const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
    for(const [key,v]of Object.entries({width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))s.setAttribute(key,v)
    p.setAttribute('d',icons[name]);s.append(p);el.append(s)
   }
   function notify(msg){
    notice?.remove();clearTimeout(noteTimer)
    notice=make('div','xsa-note',msg,document.body);notice.setAttribute('role','status')
    noteTimer=setTimeout(()=>notice?.remove(),4500)
   }
   function trouble(e){notify(e?.userMessage||'会话操作未完成，请重试。');tell(12386)}
   function emit(){draw();for(const f of transitions)f()}
   function useRefresh(){
    const [,set]=React.useState(0)
    React.useEffect(()=>{const f=()=>set(v=>v+1);transitions.add(f);return ()=>transitions.delete(f)},[])
   }
   function query(kind,body={}){
    return new Promise((resolve,reject)=>{
     const token=++seq
     const timer=setTimeout(()=>{requests.delete(token);reject(new Error('expired'))},12000)
     requests.set(token,m=>{
      clearTimeout(timer);requests.delete(token)
      if(m.error)reject(Object.assign(new Error(),{userMessage:m.error}))
      else resolve(m.data)
     })
     tell({op:'sessionQuery',kind,...body,token})
    })
   }
   function panel(action,params={}){tell({op:'surface',action,...params})}
   function settings(section){
    // Ask the original settings shell to open. Leave its launcher, notices and
    // keyboard ownership intact. Select by the registered section ID, not text.
    const dialog=()=>document.querySelector('[data-shortcut-modal=settings]')
    const invoke=()=>{
     if(dialog())return
     const command=ctx.shortcuts.catalog.getSnapshot().find(c=>c.id==='settings.open')
     if(command?.aria&&command.binding?.code==='Comma'){
      const mods=command.binding.modifiers||[]
      document.body.dispatchEvent(new KeyboardEvent('keydown',{key:',',code:'Comma',ctrlKey:mods.includes('primary')||mods.includes('control')||mods.includes('ctrl'),altKey:mods.includes('alt'),shiftKey:mods.includes('shift'),bubbles:true,cancelable:true}))
     }
    }
    let tries=0
    const select=()=>{
     const modal=dialog()
     if(!modal){
      if(++tries<28){setTimeout(select,25);return}
      notify('请从左下角的「更多」打开设置。');return
     }
     if(!section)return
     const list=ctx.slots.entries('settings.section').slice().sort((a,b)=>(a.options.order??0)-(b.options.order??0))
     const index=list.findIndex(e=>e.options.id===section)
     modal.querySelectorAll('nav button')[index]?.click()
    }
    // Let the current popover release its keyboard scope first.
    setTimeout(()=>{invoke();setTimeout(select,20)},30)
   }
   function status(r){
    const b=batch(r),n=r.counts||{}
    if(!b)return snapshot().byId[r.sid]?.running?'思考中':''
    return (n.done||0)+'/'+b.total
   }
   function refreshIndex(){
    tell({op:'sessionQuery',kind:'index',sid:mainId(),limit,token:0})
   }
   async function children(r,append=false){
    const id=r.current,old=kids.get(id)
    if(!id||old?.loading)return
    const row={loading:true,rows:old?.rows||[],more:old?.more}
    kids.set(id,row)
    try{
     // Refresh the loaded prefix together so reordering a running item
     // cannot make another child disappear across a page boundary.
     const count=Math.max(40,row.rows.length+(append?40:0))
     const next=await query('children',{batch:id,sid:r.sid,limit:count})
     if(kids.get(id)!==row||!expanded.has(ids(r)))return
     kids.set(id,next)
    }catch(e){if(kids.get(id)===row)kids.delete(id);trouble(e)}
    finally{draw()}
   }
   function index(data){
    const before=rows
    rows=data.rows;incoming=data.incoming;more=data.more
    for(const r of rows){
     const old=before.find(a=>ids(a)===ids(r))
     if(old&&old.current!==r.current)kids.delete(old.current)
     if(expanded.has(ids(r))&&r.current&&(!kids.has(r.current)||old?.updated!==r.updated))children(r)
    }
    const visible=new Set(rows.map(x=>x.current))
    for(const id of kids.keys())if(!visible.has(id))kids.delete(id)
    hideDuplicates()
    emit()
   }
   function hideDuplicates(){
    const next=new Set(rows.filter(r=>r.sid).map(r=>'session:'+r.sid))
    for(const node of hiddenParents)if(!node.isConnected||!next.has(node.dataset.rowKey)){node.removeAttribute('data-xsa-hide');hiddenParents.delete(node)}
    for(const node of document.querySelectorAll('[data-row-key^="session:"]')){
     if(next.has(node.dataset.rowKey)&&!node.hasAttribute('data-xsa-hide')){
      node.dataset.xsaHide='';hiddenParents.add(node)
     }
    }
   }
   function activeChanged(){
    const now=String(current())+'|'+selected()
    if(active!==now){active=now;emit()}
    hideDuplicates()
   }
   async function renameSession(sid,title){
    const result=await sessions.using(sid,{source:'workspaceOperation'},ref=>ref.binding.session.rename(title))
    if(!result.ok)throw new Error('rename')
   }
   function newTitle(){
    const n=rows.filter(r=>!r.current).length
    return n?'新 Super Agent '+(n+1):'新 Super Agent'
   }
   async function register(b,title=''){
    const work=spaces.list.getSnapshot()
    const ws=work.items.find(x=>x.sessionIds.includes(mainId()))||work.items[0]
    if(!ws)throw Object.assign(new Error(),{userMessage:'请先选择一个工作区。'})
    const sid=await sessions.create({workspaceId:ws.workspaceId,agentPreset:'xsa'})
    const p=await query('register',{sid,batch:b||'',title})
    try{await renameSession(sid,title||newTitle())}catch{}
    refreshIndex()
    return p.sid
   }
   async function open(r,after){
    if(loading)return
    loading=true
    try{
     const sid=r?.sid||await register(r?.current,r?.title||'')
     if(r?.current&&expanded.delete(ids(r)))expanded.add(sid)
     if(!r)folded=false
     selection=null
     nav.openSession(sid)
     if(after)await after(sid)
     activeChanged();draw()
    }finally{loading=false}
   }
   async function append(sid,text){
    if(!sid||!text||selected()||dialog())return false
    for(let i=0;i<30;i++){
     const binding=sessions.binding(sid)
     if(binding&&mainId()===sid){
      const result=ctx.conversation.input.requestDraftInitialization(binding,{prompt:text,whenDraftExists:'append'})
      if(result!=='applied')return false
      try{ctx.conversation.input.shell(sid).actions.persistDraft()}catch{}
      return true
     }
     await new Promise(ok=>setTimeout(ok,40))
    }
    return false
   }
   async function backTo(r,n,text){
    await open(r,async sid=>{
     if(!await append(sid,text||'#'+n+' '))notify('暂时无法写入草稿，原文已保留。')
    })
   }
   function rename(r){
    const box=make('dialog','xsa-rename','',document.body)
    const form=make('form','','',box)
    make('strong','','重命名主会话',form)
    const input=make('input','','',form);input.value=r.title||'';input.maxLength=80;input.required=true;input.setAttribute('aria-label','主会话名称')
    const foot=make('footer','','',form)
    act(foot,'取消',()=>box.close()).textContent='取消'
    const save=make('button','','保存',foot);save.type='submit'
    form.onsubmit=async e=>{
     e.preventDefault()
     if(!input.value.trim())return
     save.disabled=true
     try{
      const title=input.value.trim()
      await query('name',{sid:r.sid,title});await renameSession(r.sid,title)
      box.close();refreshIndex()
     }catch(e){save.disabled=false;trouble(e)}
    }
    box.onclose=()=>box.remove();box.showModal();input.select()
   }
   function context(r,target){
    menu?.remove();menu=make('div','xsa-context','',document.body)
    const rect=target.getBoundingClientRect()
    const add=(label,fn)=>act(menu,label,()=>{menu.remove();return fn()}).textContent=label
    if(r.sid)add('重命名',()=>rename(r))
    add('委派工作',()=>open(r,sid=>panel('intake',{sid})))
    if(r.current)add('进度与导出',()=>panel('report',{batch:r.current}))
    if(r.current)add('调整与授权',()=>panel('control',{batch:r.current}))
    menu.style.left=Math.max(5,Math.min(innerWidth-170,rect.right-152))+'px'
    menu.style.top=Math.max(5,Math.min(innerHeight-menu.offsetHeight-6,rect.bottom))+'px'
    menu.firstElementChild.focus()
   }
   function child(r,n){
    selection={...r,n}
    layout.selectPanel('xsa-child')
    emit()
   }
   function draw(){
    if(!rail)return
    const last=rail.querySelector('.xsa-items')?.scrollTop||0
    const oldFocus=rail.contains(document.activeElement)?document.activeElement.dataset.xsa:null
    rail.replaceChildren()
    rail.className='xsa-rail'+(wide?'':' slim')
    const deskBtn=act(rail,'桌面助手',()=>tell({op:'deskToggle'}),'xsa-entry','desk')
    svg(deskBtn,'desk',wide?16:18)
    if(wide)make('span','xsa-fill','桌面助手',deskBtn)
    deskBtn.title=desk.wake?'桌面助手 · Ctrl + Alt + J':'桌面助手'
    deskBtn.setAttribute('aria-pressed',!!desk.open)
    if(desk.open&&wide)make('span','xsa-dot','',deskBtn)
    const head=make('div','xsa-row','',rail)
    const group=act(head,'Super Agent',()=>{if(!wide){folded=false;layout.toggleSidebar()}else{folded=!folded;draw()}},'xsa-entry','group')
    svg(group,'stack',wide?16:18)
    if(!wide)return
    make('span','xsa-fill','Super Agent',group).style.fontWeight='600'
    const count=rows.reduce((n,r)=>n+(r.attention||0),0)+incoming.length
    if(count)make('small','xsa-warn',count+' 待处理',group)
    group.setAttribute('aria-expanded',!folded)
    svg(group,folded?'arrow':'down',14)
    svg(act(head,'新建 Super Agent 会话',()=>open(),'xsa-add','create'),'plus',18)
    if(folded)return
    const items=make('div','xsa-items','',rail)
    for(const entry of incoming){
     const i=act(items,'核对待处理的委派',()=>panel('incoming',{request:entry.id,sid:entry.source}),'xsa-name xsa-warn','review-'+entry.id)
     svg(i,'file',14);make('span','xsa-fill','核对委派与授权',i)
    }
    for(const r of rows){
     const k=ids(r),activeRow=!selected()&&r.sid&&r.sid===mainId(),isOpen=expanded.has(k)
     const b=batch(r),title=r.title||snapshot().byId[r.sid]?.title||'新 Super Agent'
     const row=make('div','xsa-row','',items)
     if(b){
      const arrow=act(row,(isOpen?'收起':'展开')+title+'的子会话',()=>{
       if(expanded.has(k)){expanded.delete(k);kids.delete(r.current)}
       else{expanded.add(k);children(r)}
       draw()
      },'xsa-arrow','expand-'+k)
      arrow.setAttribute('aria-expanded',isOpen)
      svg(arrow,isOpen?'down':'arrow',14)
     }else make('span','xsa-arrow','',row)
     const name=act(row,'打开主会话 '+title,()=>open(r),'xsa-name','parent-'+k)
     name.setAttribute('aria-current',!!activeRow)
     name.oncontextmenu=e=>{e.preventDefault();context(r,name)}
     make('span','xsa-fill',title,name)
     if(status(r))make('small',r.attention?'xsa-warn':b&&r.counts.done===b.total?'xsa-green':'xsa-blue',status(r),name)
     const menuBtn=act(row,'主会话选项',()=>context(r,name),'xsa-menu','menu-'+k)
     menuBtn.textContent='···'
     if(!isOpen||!b)continue
     const list=kids.get(r.current)
     if(!list?.rows.length)make('small','xsa-less',list?.loading?'正在读取…':'暂无子会话',items)
     for(const t of list?.rows||[]){
      const btn=act(items,'查看子会话 #'+t.n+' '+t.title,()=>child(r,t.n),'xsa-child','child-'+k+'-'+t.n)
      btn.setAttribute('aria-current',selected()==='xsa-child'&&selection?.current===r.current&&selection?.n===t.n)
      make('small','','#'+t.n,btn);make('span','xsa-fill',t.title,btn)
      make('small',tone(t.state),numState[t.state]||'',btn)
     }
     if(list?.more)act(items,'继续加载子会话',()=>children(r,true),'xsa-less').textContent='加载更多子会话'
    }
    if(more)act(items,'更多主会话',()=>{if(limit>=240)panel('history');else{limit+=50;refreshIndex()}},'xsa-less').textContent='显示更多'
    items.scrollTop=last
    if(oldFocus)rail.querySelector('[data-xsa="'+CSS.escape(oldFocus)+'"]')?.focus({preventScroll:true})
   }
   function Rail({wide:show,useTheme}){
    const scheme=useTheme(v=>v.active.colorScheme)
    React.useLayoutEffect(()=>{
     tell({op:'theme',theme:scheme})
     document.documentElement.dataset.xsaTheme=scheme
     return ()=>{delete document.documentElement.dataset.xsaTheme}
    },[scheme])
    const ref=React.useRef(null)
    React.useLayoutEffect(()=>{
     const fallback=ref.current
     const root=fallback.closest('[data-slot=sidebar]')||document.querySelector('[data-sidebar-scrollport]')?.parentElement||document.body
     wide=show!==false
     const seat=rail=make('div','xsa-rail')
     function place(){
      const nav=root.querySelector('[data-sidebar-scrollport] > nav')||root.querySelector('nav:has(button[aria-describedby])')
      const list=nav||fallback
      let anchor=nav?.querySelector('button[aria-haspopup=menu]')
      while(anchor&&anchor.parentElement!==list)anchor=anchor.parentElement
      if(seat.parentElement!==list||seat.nextElementSibling!==(anchor||null))list.insertBefore(seat,anchor||null)
      if(nav&&nav!==railHost){railHost=nav}
     }
     place();draw()
     const watch=new MutationObserver(list=>{
      if(list.every(m=>seat.contains(m.target)))return
      if(!seat.isConnected||seat.parentElement!==railHost||list.some(m=>m.target===seat.parentElement))place()
      if(list.some(m=>m.target.closest?.('[data-sidebar-scrollport]')||Array.from(m.addedNodes).some(n=>n.nodeType===1&&n.matches?.('[data-row-key]'))))hideDuplicates()
     })
     watch.observe(root,{subtree:true,childList:true})
     return ()=>{watch.disconnect();seat.remove();if(rail===seat)rail=null}
    },[show])
    return h('span',{ref,style:{display:'contents'}})
   }
   function Extra({onDismiss}){
    const item=(label,key,fn,shortcut)=>h('button',{type:'button',role:'menuitem','data-xsa':key,onClick:()=>{onDismiss?.();fn()}},icon(key),label,shortcut?h('small',null,shortcut):null)
    return h('div',{className:'xsa-extra'},
     item('多 AI 讨论','discuss',()=>panel('discuss',{sid:find(mainId())?.sid||''})),
     item('标记问题','mark',()=>{tell({op:'manualMark'});panel('diagnosis')},'Ctrl + Shift + M'),
     item('个人数据','folder',()=>panel('data')),
     item('设置','settings',()=>settings()))
   }
   function Section({kind,close}){
    const ref=React.useRef(null)
    React.useLayoutEffect(()=>{
     const node=ref.current,dialog=node.closest('[data-shortcut-modal=settings]')
     if(!dialog)return
     const area=Array.from(dialog.children).find(c=>c.contains(node))
     if(!area)return
     if(close)closeSettings=close
     const footer=node.closest('[data-slot="settings.models.footer"]')
     const holder=kind==='models'?(footer||node).parentElement:null
     if(holder)holder.dataset.xsaModels=''
     area.dataset.xsaHost=''
     let before='',frame=0,open=true
     const sync=()=>{
      if(!open||!node.isConnected)return
      const r=area.getBoundingClientRect()
      const data={op:'seat',section:kind,x:r.x+5,y:r.y+3,width:r.width-10,height:r.height-9,viewport:innerWidth}
      const str=JSON.stringify(data)
      if(r.width>100&&r.height>95&&str!==before){tell(data);before=str}
     }
     sync()
     const observer=new ResizeObserver(sync)
     observer.observe(area);observer.observe(dialog)
     window.addEventListener('resize',sync)
     const begin=performance.now()
     const follow=()=>{sync();if(open&&performance.now()-begin<560)frame=requestAnimationFrame(follow)}
     frame=requestAnimationFrame(follow)
     return ()=>{
      open=false;cancelAnimationFrame(frame);observer.disconnect()
      window.removeEventListener('resize',sync)
      if(holder)delete holder.dataset.xsaModels
      delete area.dataset.xsaHost
      if(closeSettings===close)closeSettings=null
      tell({op:'unseat',section:kind})
     }
    },[kind])
    return h('div',{ref,className:'xsa-hold','data-xsa-section':kind})
   }
   function MainDock({sessionId}){
    useRefresh()
    const r=find(sessionId),msg=incoming.find(i=>i.source===sessionId)
    if(!r&&!msg)return null
    const b=batch(r),counts=r?.counts||{},issue=r?.highlight
    const command=(label,action,p={},cls='')=>h('button',{type:'button',className:cls,'data-xsa':action,onClick:()=>panel(action,{sid:sessionId,batch:r?.current||'',...p})},label)
    const reference=n=>h('button',{type:'button',onClick:()=>child(r,n)},'查看 #'+n+' 的子会话 ›')
    const change=async e=>{
     try{await query('switch',{sid:sessionId,batch:e.target.value});refreshIndex()}catch(e){trouble(e)}
    }
    return h('div',{className:'xsa-strip','data-xsa-strip':sessionId},
     msg&&h('div',{className:'xsa-buttons'},command('核对委派与授权','incoming',{request:msg.id},'xsa-warn')),
     r&&h('div',{className:'xsa-summary'},
      h('strong',null,'Super Agent　'),
      !b?'直接说目标，也可以用 @ 引用文件。':
       issue?h(React.Fragment,null,h('span',{className:'xsa-warn'},'#'+issue.n+' '+numState[issue.state]+'　'),(issue.summary||issue.title).slice(0,108),' ',reference(issue.n)):
       counts.done===b.total?'已完成 '+b.total+' 项。可以继续追问，或导出报告。':
       '已完成 '+(counts.done||0)+' / '+b.total+(counts.running?'，'+counts.running+' 项进行中':'')+(counts.queued?'，'+counts.queued+' 项排队中':'')+(counts.paused?'，'+counts.paused+' 项已暂停':'')+(counts.cancelled?'，'+counts.cancelled+' 项已取消':'')+'。'),
     r&&h('div',{className:'xsa-buttons'},
      r.batches.length>1?h('select',{value:r.current,onChange:change,'aria-label':'选择当前批次'},r.batches.map(x=>h('option',{key:x.id,value:x.id},x.title))):null,
      command('委派工作','intake'),command('多 AI 讨论','discuss'),
      b&&command('进度与导出','report'),b&&command('调整与授权','control'),
      issue&&command('处理 #'+issue.n,'decision',{n:issue.n},'xsa-warn')
     ))
   }
   function Log(){
    useRefresh()
    const r=selection,id=r?.current,n=r?.n,sid=r?.sid
    const [record,setRecord]=React.useState(null),[failed,setFailed]=React.useState(false)
    const [retry,setRetry]=React.useState(0)
    const body=React.useRef(null)
    const address=id+'-'+n
    const valid=record?.address===address
    React.useEffect(()=>{
     let stopped=false,reading=false,pending=false,timer
     if(!id)return
     async function pull(){
      if(reading){pending=true;return}
      reading=true
      try{
       const data=await query('child',{sid,batch:id,n})
       if(stopped)return
       setFailed(false)
       setRecord(old=>{
        if(old?.address!==address)return {...data,address}
        const first=data.messages[0]?.seq||0
        const early=old.messages.filter(m=>m.seq<first)
        return {...data,address,messages:[...early,...data.messages].slice(-100),more:early.length?old.more||early.length+data.messages.length>100:data.more}
       })
      }catch{if(!stopped)setFailed(true)}
      finally{reading=false;if(pending&&!stopped){pending=false;update()}}
     }
     const update=()=>{if(!timer)timer=setTimeout(()=>{timer=0;pull()},350)}
     const listener=e=>{if(e.data?.op==='batchUpdate'&&e.data.batch===id)update()}
     window.chrome.webview.addEventListener('message',listener)
     if(body.current)body.current.scrollTop=0
     pull()
     return ()=>{stopped=true;clearTimeout(timer);window.chrome.webview.removeEventListener('message',listener)}
    },[address,retry])
    if(!r)return h('div',{className:'xsa-log'},h('button',{onClick:()=>layout.selectPanel(null)},'返回主会话'))
    const older=async()=>{
     try{
      const data=await query('child',{sid,batch:id,n,before:record.messages[0].seq})
      setRecord(old=>old?.address===address?{...old,messages:[...data.messages.filter(m=>!old.messages.some(t=>t.seq===m.seq)),...old.messages],more:data.more}:old)
     }catch(e){trouble(e)}
    }
    const back=()=>open(r).catch(trouble)
    const time=t=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
    return h('div',{className:'xsa-log','data-xsa-log':address},
     h('header',null,h('button',{onClick:back},icon('back'),'主会话'),h('span',{className:'xsa-fill'},r.title+'　/　#'+n),h('small',null,'只读')),
     h('main',{ref:body},h('article',null,
      failed&&h('button',{onClick:()=>setRetry(v=>v+1)},'未能读取，重试'),
      !valid&&!failed?'正在读取执行记录…':valid&&h(React.Fragment,null,
       h('h2',null,'#'+n+'　'+record.title),h('small',{className:tone(record.state)},[record.ref,numState[record.state],time(record.updated)].filter(Boolean).join(' · ')),
       h('div',{className:'xsa-bubble'},record.body||record.title),
       h('details',null,h('summary',null,'工作目标'),h('p',null,record.goal)),
       record.proof&&h('p',null,h('strong',null,'核验依据　'),record.proof),
       record.review&&h('p',null,h('strong',null,'复核意见　'),record.review),
       record.sources?.length>0&&h('details',null,h('summary',null,'已核对的文件 · '+record.sources.length),
        record.sources.map((s,i)=>h('p',{key:i},s.path+'　'+(s.location||'L')+s.start+'–'+s.end))),
       record.receipts.length>0&&h('details',null,h('summary',null,'操作回执 · '+record.receipts.length),
        record.receipts.map(rc=>h('p',{key:rc.id},time(rc.stamp)+'　'+rc.description+'　'+(rc.proof||rc.state)))),
       record.more&&h('button',{onClick:older},'读取更早记录'),
       !record.messages.length&&h('p',null,record.summary||'正在等待派发。'),
       record.messages.map(m=>h('div',{key:m.seq,className:'xsa-step'},h('strong',null,m.label),h('small',null,time(m.stamp)),m.body&&h('p',null,m.body),m.truncated&&h('small',null,'此处节选，完整记录见导出的报告。'))),
       record.question&&h('p',{className:'xsa-warn'},record.question)))),
     h('footer',null,h('span',null,'由 Super Agent 统一跟进'),h('button',{className:'xsa-action',onClick:()=>backTo(r,n).catch(trouble)},'带 #'+n+' 回主会话')))
   }
   function Discuss({readText,clearSelection,dismiss}){
    return h('button',{type:'button',className:'ph-annotate','aria-label':'多 AI 讨论',onPointerDown:e=>e.preventDefault(),onClick:()=>{
     const text=readText?.()
     if(!text?.trim())return
     if(text.length>10000){notify('所选文字过长，请缩小到一万字以内。');return}
     clearSelection?.();dismiss?.()
     panel('discuss',{sid:find(mainId())?.sid||'',text})
    }},'多 AI 讨论')
   }
   function clearGuide(){
    clearTimeout(guideTimer);guide?.remove();mark?.classList.remove('xsa-indicate')
    guide=mark=null
   }
   function pointTo(el,text){
    clearGuide()
    if(!el||!el.isConnected)return false
    el.scrollIntoView({block:'nearest'})
    const rect=el.getBoundingClientRect()
    if(!rect.width||!rect.height)return false
    mark=el;mark.classList.add('xsa-indicate')
    guide=make('div','xsa-guide',text,document.body)
    const x=rect.right+12+guide.offsetWidth<innerWidth?rect.right+12:Math.max(8,rect.left-guide.offsetWidth-12)
    guide.style.left=x+'px';guide.style.top=Math.max(6,Math.min(innerHeight-42,rect.top+rect.height/2-16))+'px'
    guideTimer=setTimeout(clearGuide,6000)
    return true
   }
   let located=null
   async function locate(p){
    const result={op:'guideResult',token:p.token,found:false,message:'请先打开有任务的 Super Agent 主会话。'}
    const target=focusToken=p.token
    try{
     const r=selected()==='xsa-child'?selection:find(mainId())
     if(!wide)layout.toggleSidebar()
     if(folded){folded=false;draw()}
     if(p.action==='create'){
      result.message='点 Super Agent 右侧的加号。'
      result.found=pointTo(rail?.querySelector('[data-xsa=create]'),'新建主会话')
     }else if(p.action==='models'){
      settings('models');result.message='在设置的「模型」中添加接口或配置备用模型。';result.found=true
     }else if(p.action==='expand'){
      const key=r&&ids(r)
      const el=key?rail?.querySelector('[data-xsa="expand-'+CSS.escape(key)+'"]'):rail?.querySelector('[data-xsa^=expand-]')
      if(pointTo(el,'点箭头展开或收起')){result.found=true;result.message='只点左侧箭头。点击名称会打开主会话。'}
     }else if(p.action==='task'&&r?.current){
      const a=await query('child',{sid:r.sid,batch:r.current,n:p.n})
      if(focusToken!==target||current()!==r.sid)return
      located={sid:r.sid,batch:r.current,n:a.n}
      child(r,a.n)
      result.found=true;result.n=a.n;result.message='#'+a.n+' '+a.title+' · '+numState[a.state]
      result.text='#'+a.n+' 请核对「'+a.title+'」'+(a.question?'，补充说明：'+a.question.slice(0,600):'，列出还缺哪些证据，再给出下一步排查建议。')
      window.requestAnimationFrame(()=>{if(focusToken===target)pointTo(document.querySelector('.xsa-log header .xsa-fill'),'#'+a.n)})
     }
    }catch{result.message='未找到对应项目，请检查会话和编号。'}
    if(focusToken===target)tell(result)
   }
   async function onMessage(e){
    const p=e.data
    if(!p?.op||unmounted)return
    if(p.op==='index')index(p.data)
    if(p.op==='sessionResult')requests.get(p.token)?.(p)
    if(p.op==='notice')notify(p.message)
    if(p.op==='showSettings')settings(p.section)
    if(p.op==='dockDocument'&&(p.action==='intake'||p.action==='discuss')){
     const parent=selected()==='xsa-child'?selection:find(mainId())
     panel(p.action,{sid:parent?.sid||'',text:p.text})
    }
    if(p.op==='dismissSettings'){
     if(closeSettings)closeSettings()
     else document.querySelector('[data-shortcut-modal=settings] button[aria-label="关闭"]')?.click()
    }
    if(p.op==='deskState'){desk=p;draw();if(!p.open){focusToken=0;clearGuide();located=null}}
    if(p.op==='cancelGuide'){clearGuide();focusToken=0}
    if(p.op==='guide')await locate(p)
    if(p.op==='draft'){
     let ok=false
     try{
      const r=selected()==='xsa-child'?selection:find(mainId())
      if(p.n&&(!r||located?.batch!==r.current||located?.sid!==r.sid||p.n!==located.n))throw new Error()
      const sid=r?.sid||mainId()
      if(selected()==='xsa-child'&&sid)await open(r)
      ok=await append(sid,String(p.text||''))
     }catch{}
     tell({op:'draftResult',token:p.token,ok})
    }
    if(p.op==='reference'){
     try{
      if(p.sid){
       await query('switch',{sid:p.sid,batch:p.batch})
       refreshIndex()
      }
      await backTo({sid:p.sid,current:p.batch,title:p.title||''},p.n)
     }catch(e){trouble(e)}
    }
    if(p.op==='accepted'){
     refreshIndex()
     if(p.sid&&snapshot().byId[p.sid]){
      if(p.title&&find(p.sid)?.batches.length===1&&find(p.sid)?.title===p.title)renameSession(p.sid,p.title).catch(()=>{})
      nav.openSession(p.sid)
     }else if(p.batch)await open({current:p.batch,title:p.title||''})
    }
    if(p.op==='batchUpdate'){
     const r=rows.find(item=>item.current===p.batch)
     if(r&&expanded.has(ids(r)))children(r)
    }
    if(p.op==='overlay'){
     layer?.remove()
     if(p.open){
      layer=make('div','xsa-layer','',document.body)
      layer.addEventListener('click',()=>tell({op:'overlayClose'}))
     }
    }
   }
   const registerSection=(id,label,order,key)=>{
    slot('settings.section',id,props=>h(Section,{...props,kind:id}),{order,label:()=>label})
    slot('settings.section.icon',id,props=>icon(key,props.size||16))
   }
   slot('sidebar.footer.action','xsa-rail',Rail,{order:-100})
   slot('sidebar.panellist.actions','xsa-extras',Extra,{order:-90})
   slot('conversation.chat.selection-actions','xsa-discuss',Discuss,{order:99})
   slot('conversation.input.dock','xsa-progress',MainDock,{order:90})
   slot('main',null,Log,{key:'xsa-child'})
   slot('settings.models.footer','xsa-models',p=>h(Section,{...p,kind:'models'}))
   registerSection('super','Super Agent',60,'stack')
   registerSection('desktop','桌面助手',61,'desk')
   registerSection('performance','会话与性能',62,'meter')
   registerSection('diagnostics','数据与诊断',63,'folder')
   const message=e=>{onMessage(e).catch(trouble)}
   window.chrome.webview.addEventListener('message',message)
   document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target))menu.remove()},{capture:true,signal})
   document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
     if(menu?.isConnected){menu.remove();e.stopPropagation()}
     else if(layer?.isConnected){e.stopPropagation();tell({op:'overlayClose'})}
     else if(selected()==='xsa-child'&&selection&&!dialog()){e.stopPropagation();open(selection).catch(trouble)}
    }
    if(e.ctrlKey&&e.altKey&&e.code==='KeyJ'&&!desk.wake&&!e.repeat){e.preventDefault();tell({op:'deskToggle'})}
   },{signal,capture:true})
   const release=sessions.list.subscribe(activeChanged),panels=layout.panelInfo.subscribe(activeChanged)
   refreshIndex()
   ctx.on('dispose',()=>{
    if(sessions.create===guardedCreate)sessions.create=create
    unmounted=true;release();panels();controller.abort()
    window.chrome.webview.removeEventListener('message',message)
    clearGuide();clearTimeout(noteTimer);notice?.remove();layer?.remove();menu?.remove()
    for(const node of hiddenParents)node.removeAttribute('data-xsa-hide')
    for(const dispose of [...requests.values()])dispose({error:'会话正在重新连接。'})
   })
  }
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
   if(window.chrome?.webview?.postMessage)installWorkspace(ctx)
   tell(12387)
   ctx.on('dispose',()=>{
    window.chrome?.webview?.removeEventListener?.('message',listen)
    signal.abort();wake()
    if(window.personalWorkbench===handoff)delete window.personalWorkbench
    css.remove();delete document.documentElement.dataset.phChat
   })
  }
  return {name:'personal-harness-chat',inject:['slots','sessions','uiWorkspace','workspaces','layout','conversation','shortcuts','theme'],apply}
 }
})
