'use strict'
// One instance per visible tool window. No localStorage, clipboard reads, or auto-sharing.
;(() => {
 const $=id=>document.getElementById(id)
 const ask=$('ask'), root=$('sky'), card=$('card'), detail=$('detail'), actions=$('actions')
 const shell=window.chrome?.webview
 const host=(op,data={})=>shell?.postMessage({op,...data})
 const key=location.hash.slice(1)
 history.replaceState(null,'',location.pathname)
 let s=null,lastLoaded=0,intent=0,changed=false,composing=false,position=null,model='',typedAt=0
 let revoking=null,lastHeight='',voicePending=false,point=null,region=null,fill='',previous=0,local=false
 let transfer='',tipTimer=0,feedback='',pendingText='',focusedApp=false
 const $node=(tag,label,cls='',parent=detail)=>{
  const e=document.createElement(tag)
  if(label)e.textContent=label
  if(cls)e.className=cls
  parent.append(e)
  return e
 }
 function button(label,fn,cls='',parent=actions){
  const b=$node('button',label,cls,parent)
  b.type='button';b.onclick=fn
  return b
 }
 function resize(){
  const h=Math.ceil(root.getBoundingClientRect().height)
  const next=h+'-'+card.hidden
  if(next!==lastHeight){lastHeight=next;host('size',{height:h,open:!card.hidden})}
 }
 new ResizeObserver(resize).observe(root)
 function clearCard(title='',compact=false){
  clearTimeout(tipTimer)
  $('message').textContent=title
  detail.replaceChildren();actions.replaceChildren();card.scrollTop=0
  root.classList.toggle('compact',compact)
  root.classList.toggle('open',!!title)
  card.hidden=!title
 }
 function tip(text,fleeting=false){
  if(s?.live&&!revoking){feedback=text;paint();return}
  clearCard(text,true)
  if(fleeting)tipTimer=setTimeout(()=>{if(!s?.live)clearCard()},3200)
  else button('知道了',()=>clearCard())
 }
 function controls(){
  const active=!!s?.live
  $('go').hidden=!ask.value.trim()||composing||(!changed&&active)
  $('stop').hidden=!active
  $('mic').hidden=!!s?.voice
  $('mic').title=active?'改口 · 说一句话':'说一句话 · 本机识别'
  root.classList.toggle('working',!!s?.active)
  ask.placeholder=s?.voice?s.stageName+'…':'输入指令，或直接说话'
 }
 async function rpc(cmd,p={},rev=s?.rev){
  const result=await fetch('/sky',{method:'POST',headers:{'content-type':'application/json','x-sky':key},body:JSON.stringify({...p,rev,cmd})})
  const body=await result.json()
  if(!body.ok)throw Object.assign(new Error(body.error?.message||'请重新唤起桌面助手。'),{code:body.error?.code})
  return body.value
 }
 async function sync(min=0){
  if(s&&s.rev>=min&&min)return
  const seq=++lastLoaded
  try{
   const v=await rpc('state',{frame:true})
   if(!v.dock||v.rev<(s?.rev||0)||seq!==lastLoaded&&v.rev<=(s?.rev||0))return
   if(v.rev===s?.rev)return
   const old=s
   s=v;root.dataset.stage=v.stage
   if(!v.targets.some(m=>m.id===model))model=v.lastVision||v.targets[0]?.id||''
   if(v.stage==='preview'&&old?.stage!=='preview'||v.stage==='after'){
    point=v.point;region=null;fill=v.hint.text||'';local=v.stage==='after'?v.mode==='manual':!!fill||v.practice||v.mode==='manual'
   }
   if(v.stage==='preview'&&v.point)point=v.point
   if(!changed&&v.stage!=='interrupted')ask.value=v.goal||''
   if(v.stage==='interrupted'&&!changed){ask.value='';previous=0;transfer='';voicePending=false}
   if(!changed&&v.stage==='empty')ask.value=''
   feedback=''
   if(v.stage==='empty'){transfer='';point=null;region=null;fill='';previous=0}
   if(v.stage==='done'&&v.answer){transfer=v.answer;if(!changed)ask.value=''}
   controls();paint()
   if(v.stage==='draft'&&v.answer&&voicePending&&!changed&&v.note.includes('听写完成')){
    voicePending=false
    ask.value=v.goal
    submit(v.goal)
   }
  }catch{if(seq===lastLoaded)tip('未连接到桌面助手。请收起后重新唤起。')}
 }
 async function act(cmd,p={},rev=s?.rev){
  if(!s)return false
  if(['confirm','send','point'].includes(cmd)){
   const img=detail.querySelector('img')
   if(!img?.complete||!img.naturalWidth||!img.getBoundingClientRect().width){
    feedback='请先核对预览图。画面未加载时不能继续。';paint();return false
   }
  }
  const before=intent
  try{
   await rpc(cmd,p,rev)
   if(before===intent)await sync()
   return true
  }catch(e){
   if(before!==intent)return false
   await sync()
   if(before===intent&&(!s||s.rev===rev||e.code!=='STALE'))tip(e.message||'未能完成，请再试一次。')
   return false
  }
 }
 function stop(edit=false){
  ++intent;voicePending=false
  transfer='';host('hideSpot')
  if(!edit){changed=false;ask.value='';previous=0;host('cancelGuide')}
  if(!revoking)revoking=act('stop').finally(()=>{revoking=null;controls()})
  return revoking
 }
 function clean(){
  ++intent;changed=false;ask.value='';previous=0;transfer=''
  host('cancelGuide');host('hideSpot');controls();clearCard()
  return act('clear')
 }
 const number=t=>{
  if(/^\d+$/.test(t))return +t
  const digit=c=>'零一二三四五六七八九'.indexOf(c)
  if(t==='两')return 2
  if(t.length===1&&digit(t)>0)return digit(t)
  const m=t.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/)
  return m?(m[1]?digit(m[1]):1)*10+(m[2]?digit(m[2]):0):0
 }
 function localCommand(goal){
  const t=goal.split(/\n|补充或纠正/).at(-1).trim()
  if(/^(?:请)?(?:停止(?:操作|执行)?|停下|取消|暂停|我来接管|接管)[，。！! ]*$/.test(t))return 'stop'
  if(/(?:带回|带到|放进|放入|加入|写进|写入|送到|带入|追加到).{0,16}(?:草稿|主会话|输入框)/.test(t)&&(previous||transfer))return 'draft'
  if(/子会话|[Ss]ub[Aa]gent|子任务/.test(t)&&/展开|箭头|在哪|怎么看|哪里/.test(t))return 'expand'
  if(/(?:模型设置|添加模型|配置模型|模型管理).{0,10}(?:在哪|怎么|哪里)|(?:怎么|在哪|哪里).{0,10}(?:添加模型|配置模型|模型设置)/.test(t))return 'models'
  if(/(?:怎么|在哪|哪里).{0,10}(?:新建|创建).{0,10}(?:[Ss]uper ?[Aa]gent|主会话)/.test(t))return 'create'
  const m=t.match(/(?:#|＃|第)\s*([0-9一二三四五六七八九十两]{1,5})\s*(?:项|个|号|条|$|[。，,！!？?])/)
  if(m&&(!focusedApp||previous||/子会话|主会话|[Ss]uper ?[Aa]gent/.test(t))&&/找|切到|指给|定位|查看|改看|换|打开|改成|改为|看下|看一下/.test(t)){
   const n=number(m[1])
   if(n>0)return n
  }
  return ''
 }
 function mode(){
  const q=(s.goal||'').split(/补充或纠正/).at(-1)
  if(/只读|不要操作|别操作|只看|只解释|别动|只分析|不要动/.test(q))return 'read'
  if(/指给|标出|标一下|圈出|标记位置|哪里|在哪|位置|如何|怎么|帮我找|找到|定位|改看|改成第|which|where|point to/i.test(q))return 'guide'
  if(/帮我做|点击|点一下|输入|填写|填入|写入|滚动|翻页|向[上下]|打开|勾选|切换|操作|选择|按下|click|type |fill |scroll/i.test(q))return 'assist'
  return 'read'
 }
 function appendDraft(){
  const n=previous
  const text=transfer||(n?'#'+n+' 请核对这一项，列出还需要补充的证据和下一步建议。':'')
  if(!text)return
  host('draft',{text,n,token:++intent})
 }
 async function submit(raw){
  const text=raw.trim()
  if(!text||!s||composing)return
  const ticket=++intent
  clearTimeout(typedAt)
  if(revoking)await revoking
  if(ticket!==intent)return
  if(s.stage==='running'){await stop();return}
  changed=false
  const cmd=localCommand(text)
  if(cmd==='stop'){await stop();return}
  if(cmd==='draft'){appendDraft();return}
  host('hideSpot');host('cancelGuide')
  transfer=''
  if(s.live||s.goal!==text||s.stage!=='draft'){
   if(!await act('revise',{goal:text})||ticket!==intent)return
   if(s.stage!=='draft'||s.goal!==text){await sync();if(ticket!==intent||s.stage!=='draft')return}
  }
  if(cmd){
   pendingText=text
   host('guide',{action:typeof cmd==='number'?'task':cmd,n:typeof cmd==='number'?cmd:0,token:ticket})
   return
  }
  previous=0
  if(/^(?:我要|请|帮我)?(?:听写|记录|记下)[：:，, ]/.test(text)){
   transfer=text.replace(/^(?:我要|请|帮我)?(?:听写|记录|记下)[：:，, ]+/,'')
   showText(transfer,'已记下');return
  }
  await act('windows',{goal:text})
 }
 function showText(text,title){
  clearCard(title)
  $node('div',text,'answer')
  if(text){
   button('复制',async e=>{try{await navigator.clipboard.writeText(text);e.target.textContent='已复制'}catch{e.target.textContent='请选择文字复制'}})
   button('转交…',()=>{
    const shown=text.slice(0,12000)
    clearCard('只带走文字，确认后继续编辑')
    const box=$node('textarea','','share')
    box.value=shown;box.maxLength=12000;box.setAttribute('aria-label','带走的文字')
    const send=action=>{if(box.value.trim())host('fromDock',{action,text:box.value.trim()})}
    button('返回',()=>showText(text,title))
    button('委派',()=>send('intake'))
    button('多 AI 讨论',()=>send('discuss'),'primary')
   })
   button('带回草稿',appendDraft,'primary')
  }
  button('完成',clean)
 }
 function previewImage(){
  if(!s.picture)return
  const selectable=s.stage==='preview'||s.stage==='after'&&s.mode==='manual'
  const figure=$node('div','',selectable?'figure':'figure readonly')
  const img=$node('img','','',figure);img.alt='所选窗口的本机预览';img.draggable=false;img.src=s.picture
  img.onerror=()=>{
   if(img.isConnected)$node('p','无法显示这张预览，请重新选窗。','error')
  }
  const p=s.action||point
  if(p){
   const dot=$node('span','','dot',figure)
   dot.style.left=p.x/10+'%';dot.style.top=p.y/10+'%'
  }
  if(!selectable)return
  const coord=e=>{
   const box=img.getBoundingClientRect(),round=n=>Math.round(Math.min(1000,Math.max(0,n*1000)))
   return [round((e.clientX-box.left)/box.width),round((e.clientY-box.top)/box.height)]
  }
  let start=null,box=null
  figure.onpointerdown=e=>{
   if(e.button!==0)return
   start=coord(e);figure.setPointerCapture(e.pointerId)
   box=$node('span','','rect',figure);box.hidden=true
  }
  figure.onpointermove=e=>{
   if(!start||s.stage!=='preview')return
   const [x,y]=coord(e),[a,b]=start
   if(Math.abs(x-a)+Math.abs(y-b)<15)return
   box.hidden=false
   Object.assign(box.style,{left:Math.min(x,a)/10+'%',top:Math.min(y,b)/10+'%',width:Math.abs(x-a)/10+'%',height:Math.abs(y-b)/10+'%'})
  }
  figure.onpointercancel=()=>{start=null;box?.remove()}
  figure.onpointerup=e=>{
   if(!start)return
   const [x,y]=coord(e),[a,b]=start
   start=null
   if(!box.hidden){
    const [l,t,r,bottom]=s.region
    const px=n=>Math.round(l+n*(r-l)/1000),py=n=>Math.round(t+n*(bottom-t)/1000)
    region=[px(Math.min(x,a)),py(Math.min(y,b)),px(Math.max(x,a)),py(Math.max(y,b))]
    act('capture',{id:s.rows[0].id,region});return
   }
   point={x,y};local=true;paint()
   $('value')?.focus()
  }
 }
 function targets(kind,after){
  if(!s.targets.length){
   $node('p','需要支持图片的内网模型。也可点图中空白框，在本机填写。')
   button('设置模型',()=>host('models'))
   return
  }
  const list=$node('select');list.setAttribute('aria-label','这张图的接收模型')
  s.targets.forEach(m=>{const opt=$node('option',m.label+' · '+m.model,'',list);opt.value=m.id})
  list.value=after?s.model:model;list.disabled=after
  list.onchange=()=>{model=list.value;paint()}
  const m=s.targets.find(x=>x.id===list.value)
  if(!m)return
  const dest=$node('p','仅本次发送指令和这张图到 ','target')
  $node('strong',m.endpoint,'',dest)
  const action=after?'发图核对':kind==='guide'?'发图指示位置':kind==='assist'?'发图获取操作建议':'发图提问'
  const rev=s.rev
  button(action,()=>act('send',{mode:kind,id:m.id,grant:m.grant,consent:true},rev),'primary')
 }
 function paint(){
  const rev=s.rev,stage=s.stage
  if(stage==='empty'||changed&&!s.live){clearCard();return}
  if(stage==='draft'&&(!s.goal||changed)&&!s.note){clearCard();return}
  if(s.active){clearCard(s.stageName+'…',true);return}
  if(stage==='pick'){
   clearCard('要看哪个窗口？')
   $node('p','选中后只在本机预览，确认后才发送。')
   const search=$node('input')
   search.placeholder='按窗口标题或程序名筛选';search.setAttribute('aria-label','筛选窗口')
   const list=$node('div','','list')
   const entries=s.rows.map(row=>{
    const b=button(row.title,()=>act('capture',{id:row.id},rev),'',list)
    b.title=row.title
    $node('small',row.app,'',b)
    return b
   })
   search.oninput=()=>entries.forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(search.value.trim().toLowerCase()))
   button('刷新',()=>act('windows',{goal:s.goal},rev))
   button('只取文字',()=>{transfer=s.goal;appendDraft()})
  }else if(['preview','after'].includes(stage)){
   const after=stage==='after'
   clearCard(after?'已操作 · '+s.receipt:'本机预览 · '+(s.rows[0]?.title||s.app))
   previewImage()
   if(!after){
    $node('p','拖框缩小范围，单击空白输入框可本机填写。')
    button('换个窗口',()=>act('windows',{goal:s.goal},rev))
    if(s.region?.join(',')!=='0,0,1000,1000')button('整窗',()=>act('capture',{id:s.rows[0].id},rev))
   }else button('结束',()=>act('finish',{},rev))
   if(s.count>=s.maxSteps){$node('p','本轮已达上限，请核对结果。');return}
   if(local||after&&s.mode==='manual'){
    if(!after&&!s.practice)button('询问模型',()=>{local=false;point=null;paint()},'inline',detail)
    const v=$node('input');v.placeholder='填写到空白输入框的文字';v.id='value';v.value=fill;v.maxLength=400
    v.setAttribute('aria-label',v.placeholder)
    if(!point&&!after&&s.hint.row)button('定位第 '+s.hint.row+' 行',()=>act('locate',{},rev))
    const b=button('预览填写',()=>act('point',{...point,text:fill},rev),'primary')
    b.disabled=!point||!fill.trim()
    v.oninput=()=>{fill=v.value;b.disabled=!point||!fill.trim()}
    if(!point)$node('p','请点图中的目标空框。')
   }else targets(after?s.mode:mode(),after)
  }else if(stage==='approval'){
   const a=s.action
   const label=a.kind==='fill'?'填写':a.kind==='scroll'?'向'+(a.direction==='up'?'上':'下')+'滚动':'点击'
   clearCard('要在红点处'+label+'吗？')
   previewImage()
   $node('p',s.rows[0]?.title||s.app)
   if(a.kind==='fill')$node('p',a.text,'field')
   $node('p','只执行这一步。执行后在本机核对同一范围。')
   button('取消',()=>stop())
   button('确认'+label,()=>act('confirm',{confirm:true,after:true},rev),'primary')
  }else if(stage==='done'&&s.answer){
   showText(s.answer,s.note.includes('指示')?'已标出位置 · 未点击':'桌面助手')
  }else if(stage==='draft'){
   if(!s.goal){clearCard();return}
   clearCard(s.fromChat?'会话发来的指令':'核对指令')
   $node('p',s.goal)
   if(s.note)$node('p',s.note)
   button('清空',clean)
   button('继续',()=>submit(ask.value),'primary')
  }else{
   clearCard(stage==='interrupted'?'已停止':stage==='error'?'没有继续操作':'本轮结束')
   $node('p',s.note||s.receipt,s.code==='UNCERTAIN'?'danger':'')
   if(s.receipt)$node('p',s.receipt)
   if(s.answer)button('复制文字',()=>{transfer=s.answer;showText(s.answer,'建议文字')})
   button('清空',clean)
   if(stage==='error'&&s.code!=='UNCERTAIN'&&s.goal)button('重新选窗',()=>submit(s.goal),'primary')
  }
  if(feedback)$node('p',feedback,'error')
 }
 async function speak(){
  if(!s)return
  if(s.voice||s.stage==='running')return stop()
  const before=++intent
  changed=false
  clearTimeout(typedAt)
  const base=ask.value
  if(revoking)await revoking
  if(before!==intent)return
  host('hideSpot');host('cancelGuide')
  voicePending=true
  if(!await act('voice',{goal:base}))voicePending=false
 }
 $('bar').onsubmit=e=>{e.preventDefault();if(!composing)submit(ask.value)}
 ask.oncompositionstart=()=>{composing=true}
 ask.oncompositionend=()=>{composing=false;controls()}
 ask.oninput=()=>{
  changed=true;controls()
  ++intent
  if(s?.live){if(!revoking)stop(true)}
  else{clearCard();host('cancelGuide');host('hideSpot')}
  clearTimeout(typedAt)
  typedAt=setTimeout(()=>{
   if(changed&&!s?.live&&s)rpc('buffer',{goal:ask.value,stamp:Date.now()*1000}).catch(()=>{})
  },180)
 }
 $('mic').onclick=speak
 $('stop').onclick=()=>stop()
 $('close').onclick=()=>host('close')
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.isComposing){
   e.preventDefault()
   if(s?.live)stop()
   else if(!card.hidden)clean()
   else host('close')
  }
 })
 const orb=$('orb')
 let moving=false
 orb.onpointerdown=e=>{
  if(e.button!==0)return
  position=[e.screenX,e.screenY];moving=false;orb.setPointerCapture(e.pointerId)
  host('dragStart')
 }
 orb.onpointermove=e=>{
  if(!position)return
  if(!moving&&Math.hypot(e.screenX-position[0],e.screenY-position[1])<3)return
  moving=true;host('drag')
 }
 orb.onpointerup=orb.onpointercancel=()=>{position=null;host('dragEnd')}
 orb.onclick=e=>{if(!moving||e.detail===0)host('place',{key:'next'});moving=false}
 orb.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)){
   e.preventDefault();host('place',{key:e.key})
  }
 }
 shell?.addEventListener('message',e=>{
  const p=e.data
  if(p.op==='sync')sync(p.rev)
  if(p.op==='voice'){
   if(s)speak()
   else sync().then(()=>speak())
  }
  if(p.op==='stop')stop()
  if(p.op==='focus'){ask.focus();ask.select()}
  if(p.op==='options'){
   if(p.theme)document.documentElement.dataset.theme=p.theme
   focusedApp=p.external
   document.documentElement.style.setProperty('--available',Math.min(515,Math.max(145,p.space-72))+'px')
   if(p.speak)$('mic').title='说一句话 · Ctrl + Alt + Space'
   if(p.stop)$('stop').title='停止并接管 · Ctrl + Alt + X'
  }
  if(p.op==='guideResult'&&p.token===intent){
   previous=p.n||0
   transfer=p.text||''
   changed=false;ask.value='';controls()
   if(p.found){
    clearCard(p.message||'已标出位置')
    if(transfer||previous)button('带回草稿',appendDraft,'primary')
    button('完成',clean)
   }else{
    clearCard(p.message||'当前会话中没有找到。')
    button('选择其他窗口',()=>act('windows',{goal:pendingText}),'primary')
    button('取消',clean)
   }
  }
  if(p.op==='notice')tip(p.message)
  if(p.op==='draftResult'&&p.token===intent){
   if(p.ok){clean().then(()=>tip('已加入当前会话草稿，未发送。',true))}
   else{clearCard('请先打开目标主会话再试。');button('重新加入',appendDraft,'primary');button('取消',clean)}
  }
  if(p.op==='peek')showText(p.text,'当前文字')
 })
 host('ready')
 sync().then(()=>{ask.focus();ask.select();resize()})
})()
