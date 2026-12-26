'use strict'
// The authenticated panel and native dock share the same revision. Never derive an action from visible text.
const desk={s:null,goal:null,target:'',way:'read',point:null,text:'',box:null,last:0,keys:null,clock:0}
const deskQuiet=s=>['empty','draft','error','interrupted','done'].includes(s.stage)
let bufferStamp=0,bufferWaiting=false,bufferNext=null
async function bufferGoal(value){
 bufferNext={cmd:'buffer',rev:desk.s.rev,stamp:Math.max(++bufferStamp,Date.now()*1000),goal:value}
 bufferStamp=bufferNext.stamp
 if(bufferWaiting)return
 bufferWaiting=true
 try{
  while(bufferNext){
   const next=bufferNext;bufferNext=null
   try{await call('desktop',next)}catch(e){if(e.code!=='STALE')complain(e)}
  }
 }finally{bufferWaiting=false}
}
const deskTarget=()=>desk.s.targets.find(m=>m.id===desk.target)
const deskDraft=()=>qv('deskGoal',desk.goal??desk.s?.goal??'')
function leaveDesk(){
 clearInterval(desk.clock)
 ++desk.last;desk.s=null;desk.text='';desk.goal=null
 desk.point=null;desk.box=null
}
async function loadDesk(force=false){
 const serial=++desk.last
 const framed=UI.view==='desktop'||force
 const s=await call('desktop',{cmd:'state',frame:framed})
 if(UI.view!=='desktop'||serial!==desk.last||s.rev<(desk.s?.rev||0))return
 const prev=desk.s
 if(!s.targets.some(m=>m.id===desk.target))desk.target=s.lastVision||s.targets[0]?.id||''
 if(prev?.id!==s.id||prev?.goal!==s.goal||s.stage==='empty')desk.goal=s.goal
 if(prev?.rev!==s.rev){
  desk.point=null;desk.box=null
  if(s.stage==='preview'){
   desk.way=!s.practice&&s.targets.length?(desk.target===s.model?'read':desk.way):'manual'
   if(!['read','manual','assist'].includes(desk.way))desk.way='read'
   const match=s.goal.match(/(?:输入|填写|填入|写入)[\s“「"：]*(.{1,400}?)[”」"。！!]*$/u)
   desk.text=s.hint?.text||match?.[1]||''
   desk.point=s.point||null
   if(s.practice)desk.way='manual'
  }
  if(s.region)desk.region=s.region
  if(s.stage==='after'){desk.way=s.mode;if(s.model)desk.target=s.model}
  if(s.stage==='empty'){desk.text='';desk.goal=s.goal;desk.way='read'}
 }
 if(UI.view!=='desktop'&&!force){s.picture='';s.rows=[]}
 desk.s=s
 const dot=$('#deskDot')
 if(dot){dot.hidden=!s.live;dot.textContent=s.stageName}
 if(UI.view==='desktop'){
  const preserve=prev?.stage===s.stage&&prev?.id===s.id
  render(preserve)
 }
}
async function deskEvent(p){
 if(p.show){
  if(UI.modal||!['home','desktop','attention'].includes(UI.view)){
   toast('桌面助手有新进度。请从顶部「桌面助手」继续。')
   return
  }
  await on.desktop()
 }else if(UI.view==='desktop')await loadDesk()
 else if($('#deskDot')){$('#deskDot').hidden=!p.live;$('#deskDot').textContent=p.stageName||''}
}
on.desktop=async()=>{
 if(UI.modal){toast('请先处理当前对话框。');return}
 if(UI.view==='home')updateGoal()
 if(UI.view==='preview')keepPreview()
 if(UI.view!=='desktop'){desk.back=UI.view;UI.view='desktop';UI.seed++;header('桌面助手');content('<div class="page col">正在读取桌面任务…</div>');foot()}
 await loadDesk(true)
}
on.deskBack=()=>desk.back&&views[desk.back]&&desk.back!=='home'?nav(desk.back,true):on.home()
async function deskDo(cmd,p={},rev=desk.s?.rev){
 try{await call('desktop',{cmd,rev,...p})}
 finally{if(UI.view==='desktop')await loadDesk()}
}
function deskStatus(s){
 const busy=s.live&&s.active
 return `<div class="between wrap d-status"><div class="row tight">
 <span class="d-status-dot ${busy?'busy':s.stage==='error'?'err':''}"></span>
 <b role="status">${esc(s.stageName)}</b>${s.expires?'<span class="hint" id="deskExpiry"></span>':''}
 ${s.fromChat?pill('来自原版会话'):''}</div>
 <div class="row tight">${s.count?pill('已执行 '+s.count+' / '+s.maxSteps+' 步','blue'):''}${ib('deskHelp','操作范围与隐私','help')}</div></div>`
}
function deskKeys(){
 if(!native)return ''
 const s=desk.s,k=desk.keys
 return `<div class="d-dock">${checkbox('deskDock','显示桌面悬浮条',s.dock)}
 ${!s.dock?'<p class="hint">主窗口最小化后，也能听写、看文字和接管。</p>':
 '<p class="hint">Ctrl + Alt + J 唤醒　·　Ctrl + Alt + 空格 听写　·　Ctrl + Alt + X 接管<br>点悬浮条的「文字」查看指令或结果，30 秒后自动收起。</p>'+
 (k&&(!k.wake||!k.speak||!k.stop)?'<p class="hint danger">以下快捷键被占用，请点悬浮条。'+[!k.wake?'唤醒':'',!k.speak?'听写':'',!k.stop?'接管':''].filter(Boolean).join('、')+'</p>':'')}</div>`
}
function deskRoute(s,probe=false){
 if(!s.targets.length)return `<div class="row wrap">${btn('settings','添加支持图片的模型','plus','outline small')}<span class="hint">本地听写和点选不需要接口。</span></div>`
 const m=deskTarget()
 return `<div class="col d-route">${s.stage==='after'?'':dropdown('接收图片的模型','deskModel',s.targets.map(t=>[t.id,t.label]),desk.target)}
 <div id="deskEndpoint">${deskEndpoint(m)}</div>
 ${probe?btn('deskProbe','用随机数字图测试','eye','outline')+'<p class="hint">只发应用生成的数字图。会调用一次上面的模型。</p>':''}</div>`
}
function deskEndpoint(m){
 return m?`<div class="hint break">${esc(m.protocol==='anthropic'?'Anthropic':'OpenAI')}　·　${esc(m.model)}<br>${esc(m.endpoint)}</div>`:''
}
function deskLog(s){
 if(!s.ledger.length)return ''
 return `<details class="d-details"><summary>操作记录　<span class="hint">仅保留步骤和结果</span></summary>
 <div class="col mt">${s.saveWarning?notice('保存进度遇到问题，请确认个人数据目录可写。','error'):''}
 ${s.ledger.map(r=>`<div class="d-log"><time class="hint">${dateTime(r.when)}</time><span>${esc([r.action,r.label].filter(Boolean).join(' · '))}</span><span class="hint">${esc(r.code||r.id)}</span></div>`).join('')}
 ${btn('deskFile','查看进度文档','folder','outline small')}</div></details>`
}
function deskGoalCard(s){
 return `<div class="d-hero"><span class="d-pane">${icon('display',23)}</span><div class="fill"><h1>${s.stage==='empty'?'要我看哪个窗口？':'核对你的要求'}</h1>
 <p class="hint">MiniSkydive　·　一次只操作一个窗口</p></div></div>
 <div class="editor">
 ${area('deskGoal',desk.goal??s.goal,'例如，读出这条错误的关键信息，或在第三行输入测试通过。',3,'maxlength="3000" aria-label="桌面指令"')}
 <div class="tail">${btn('deskVoice','听写一句','mic','small tint')}${btn('deskWindows','选择窗口','forward','primary')}</div></div>
 <p class="hint">听写在本机完成，停顿后自动结束。选择窗口后先在本机预览，你可以只发框选区域。</p>`
}
function deskOutput(s){
 return `<section class="d-output col"><div class="between"><b>${s.stage==='done'?'这次的结果':'转到其他工作'}</b>${s.answer||s.goal?ib('deskCopy','复制文字','copy'):''}</div>
 ${s.answer&&s.stage!=='draft'?'<div class="pre break d-answer">'+esc(s.answer)+'</div>':''}
 <div class="row wrap tight">${btn('deskTo:chat',native?'填入聊天草稿':'复制到聊天','chat','outline small')}${btn('deskTo:work','转为委派','layers','outline small')}${btn('deskTo:discuss','多 AI 讨论','speech','outline small')}</div>
 <p class="hint">可以编辑要带走的文字。不会附带原图或自动发送。</p></section>`
}
function deskPick(s){
 return `<div class="col"><div class="between"><h2>选择一个窗口</h2>${btn('deskWindows','刷新','refresh','small outline')}</div>
 <p class="hint">仅列出可见且允许读取的窗口。标题只在本机显示。</p>
 ${s.rows.length>5?'<input id="deskFilter" placeholder="筛选标题或程序名" aria-label="筛选窗口" autocomplete="off">':''}
 <div class="divided">${s.rows.map(w=>`<button class="rowpick d-window" data-go="deskCapture:${esc(w.id)}"><span class="round">${icon('display',19)}</span>
 <div class="fill"><b class="truncate">${esc(w.title)}</b><p class="hint truncate">${esc(w.app)}　·　${w.width} × ${w.height}</p></div>${icon('next',15)}</button>`).join('')}</div></div>`
}
function deskAction(a){
 if(!a)return ''
 const label={fill:'填写空白输入框',click:'单击一次',scroll:a.direction==='up'?'向上滚动一次':'向下滚动一次'}[a.kind]
 return `<div class="d-action col"><h2>${esc(label)}</h2>${a.kind==='fill'?'<div class="pre break d-fill">'+esc(a.text)+'</div>':''}
 <p class="smalltext">位置在图中红点。${a.kind==='fill'?'不替换已有文字，密码框或不支持的控件会停止。':'请核对具体控件，避免提交、支付、授权等操作。'}</p></div>`
}
const deskPin=pos=>pos?`<i class="d-pin" aria-hidden="true" style="left:${pos.x/10}%;top:${pos.y/10}%"></i>`:''
function deskFrame(s){
 const first=s.stage==='preview',approve=s.stage==='approval',manual=desk.way==='manual'
 const max=s.count>=s.maxSteps
 return `<div class="d-frame-col col">
 ${approve?deskAction(s.action):''}
 <div class="between tight"><b class="truncate fill d-window-label" title="${esc(s.rows?.[0]?.title)}">${esc(s.rows?.[0]?.title||s.app)}</b><span class="hint">${s.dimensions?.join(' × ')}　·　${first?'本机预览':approve?'待确认':'操作后画面'}</span></div>
 <div class="d-plate"><div id="deskFrame" class="${first?'selectable':''}" ${approve?'':'tabindex="0" role="group" aria-label="窗口预览。拖动框选区域，点选空白输入框可本地填写。"'}><img id="deskImage" src="${s.picture}" alt="所选窗口区域" draggable="false"><div id="deskOver">${deskPin(s.action||desk.point)}</div></div></div>
 ${first?`<div class="between wrap"><span class="hint">按住并拖动可框选范围</span><div class="row tight">${btn('deskWhole','完整窗口','refresh','small muted')}${btn('deskCrop','只看框选区域','','small outline','disabled')}</div></div>`:''}
 ${approve?checkbox('deskAfter','操作后再预览同一范围，仅在本机显示',true):max?notice('本轮已到 5 步上限，请核对后结束。'):`<div class="col">
 ${s.practice?pill("本地练习 · 不联网","blue"):first?`<div class="switch d-ways">${[['read','只读问答'],['assist','逐步操作'],['manual','本地填写']].map(([v,n])=>btn('deskMode:'+v,n,'',desk.way===v?'chosen':'')).join('')}</div>`:''}
 ${manual?`<p class="smalltext">${desk.point?'请核对红点。点其他空框可以改位置。':'点图中空白输入框，校对下方文字。不调用模型。'}</p>
 ${s.hint?.row&&first&&!desk.point?btn('deskLocate','尝试定位第 '+s.hint.row+' 行','display','outline small'):''}
 <input id="deskFill" autocomplete="off" aria-label="本地填写内容" maxlength="400" value="${esc(desk.text)}" placeholder="请输入要填写的一行文字">
 <p class="hint" id="deskPointInfo">${desk.point?'已选择图中标记位置。':'尚未选择填写位置。'}</p>`:
 `<div class="hint">${desk.way==='read'?'只回答画面问题，不能执行动作。':'模型每次只提议一步，需要你逐步确认。'} 画面不会转给备用模型。</div>${deskRoute(s)}`}
 </div>`}
 </div>`
}
function deskFoot(s){
 const acts=[]
 if(s.live){
  acts.push(btn('deskStop','我来接管','stop','danger outline small'))
  if(!['running'].includes(s.stage)&&!s.voice)acts.push(btn('deskRevise','改口','edit','small'))
  if(s.stage==='approval')acts.push(btn('deskConfirm','确认这一步','tick','primary'))
  if(s.stage==='after')acts.push(btn('deskFinish','结束','','small outline'))
  if(['preview','after'].includes(s.stage)&&s.count<s.maxSteps){
   if(desk.way==='manual')acts.push(btn('deskPoint','预览填写','eye','primary',disabled(!desk.point)))
   else if(desk.s.targets.length)acts.push(btn('deskSend',s.stage==='after'?'发送复核':desk.way==='read'?'发送提问':'请求建议','arrow','primary'))
  }
 }else{
  if(s.id)acts.push(btn('deskClear','清空本轮','close','outline small'))
  acts.push(btn('home','委派进度','layers','small muted'))
 }
 foot(`<div class="between wrap d-foot">${acts.join('')}</div>`)
}
views.desktop=()=>{
 const s=desk.s
 if(!s)return
 header('桌面助手','deskBack')
 const calm=deskQuiet(s)
 const output=!!(desk.goal||s.goal||s.answer)
 const bits=[deskStatus(s)]
 if(s.receipt)bits.push(notice(s.receipt,'good','tick'))
 if(s.note&&!['preview','approval'].includes(s.stage))bits.push(notice(s.note,s.code?'warn':'',s.code?'alert':'info'))
 if(!calm&&s.goal)bits.push(`<div class="d-scope"><span>当前指令</span><p class="pre break">${esc(s.goal)}</p></div>`)
 if(calm){
  if(s.stage==='done'&&output)bits.push(deskOutput(s))
  bits.push(deskGoalCard(s))
  if(s.canPractice)bits.push(btn('deskPractice','打开本地练习表','grid','outline small','title="打开三个空白输入框，仅在本机练习，不发送图片"'))
  if(s.stage!=='done')bits.push(`<div id="deskOther" ${output?'':'hidden'}>${deskOutput(s)}</div>`)
  bits.push(`<details class="d-details"><summary>测试模型能否看图</summary><div class="mt">${deskRoute(s,true)}</div></details>`)
  bits.push(deskKeys())
 }else if(s.stage==='pick')bits.push(deskPick(s))
 else if(s.picture)bits.push(deskFrame(s))
 else bits.push(`<div class="d-spinner">${icon(s.voice?'mic':'clock',27)}<b>${esc(s.stageName)}</b><span class="hint">${s.voice?'最多听 25 秒。说完后稍停，再检查转写文字。':'可以继续处理会话。接管后会放弃迟到的回复。'}</span></div>`)
 if(calm)bits.push(deskLog(s))
 content(`<div class="page narrow stack d-page">${bits.join('')}</div>`)
 deskFoot(s)
 clearInterval(desk.clock)
 if(s.expires){
  const tick=()=>{const el=$('#deskExpiry');if(!el){clearInterval(desk.clock);return}el.textContent=Math.max(0,Math.ceil((s.expires-Date.now())/1000))+' 秒后失效'}
  desk.clock=setInterval(tick,1000);tick()
 }
 if(s.picture)wireFrame(s)
}
function positionOnFrame(el,e){
 const r=el.getBoundingClientRect()
 const ratio=(v,start,size)=>Math.max(0,Math.min(1000,Math.round((v-start)*1000/size)))
 return {x:ratio(e.clientX,r.left,r.width),y:ratio(e.clientY,r.top,r.height)}
}
function wireFrame(s){
 const place=$('#deskFrame'),over=$('#deskOver')
 if(!place||s.stage==='approval')return
 const pointAt=p=>{
  if(desk.way!=='manual')return
  desk.box=null;desk.point=p;over.innerHTML=deskPin(p)
  const note=$('#deskPointInfo')
  if(note)note.textContent='已选择图中标记位置。使用方向键可微调。'
  const confirm=$('[data-go=deskPoint]')
  if(confirm)confirm.disabled=false
  const crop=$('[data-go=deskCrop]')
  if(crop)crop.disabled=true
 }
 let anchor=null
 function drag(p){
  if(s.stage!=='preview')return false
  const l=Math.min(anchor.x,p.x),t=Math.min(anchor.y,p.y),r=Math.max(anchor.x,p.x),b=Math.max(anchor.y,p.y)
  if(r-l<20||b-t<20)return false
  desk.point=null;desk.box=[l,t,r,b]
  over.innerHTML=`<div class="d-crop" style="left:${l/10}%;top:${t/10}%;width:${(r-l)/10}%;height:${(b-t)/10}%"></div>`
  $('[data-go=deskCrop]').disabled=false
  const confirm=$('[data-go=deskPoint]')
  if(confirm)confirm.disabled=true
  return true
 }
 place.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  anchor=positionOnFrame(place,e)
  place.setPointerCapture(e.pointerId)
 })
 place.addEventListener('pointermove',e=>{if(anchor)drag(positionOnFrame(place,e))})
 place.addEventListener('pointercancel',()=>{anchor=null})
 place.addEventListener('pointerup',e=>{
  if(!anchor)return
  const p=positionOnFrame(place,e)
  if(!drag(p)&&desk.way==='manual')pointAt(p)
  anchor=null
 })
 place.addEventListener('keydown',e=>{
  const arrows={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}
  const move=arrows[e.key]
  if(!move||desk.way!=='manual')return
  e.preventDefault()
  const at=desk.point||{x:500,y:500},step=e.shiftKey?20:2
  const clamp=n=>Math.min(1000,Math.max(0,n))
  pointAt({x:clamp(at.x+move[0]*step),y:clamp(at.y+move[1]*step)})
 })
}
on.deskHelp=()=>modal('操作范围与隐私',`<p>可在支持工具的原版会话中说“请用桌面助手查看这个窗口”。聊天只会创建草稿。手动选择窗口后，先在本机显示窗口内容。</p>
 <p>只读问答和逐步操作，会把当前预览区域、要求和本轮已确认的文字步骤发给你选择的视觉模型。遇到错误、超额或收到不完整的回复，立即停止。</p>
 <p>操作只发给选中的窗口。窗口移动以外的变化可能会要求重新预览。点击和滚动仍须核对实际效果。网页、Excel 等自绘控件可能不支持填写，请自行粘贴。</p>
 <p>请勿选取含密钥、口令、支付、个人隐私或未授权资料的窗口。屏幕内容可能诱导模型，确认前请检查红点。</p>
 <p>接管会停止后续动作，已发送的请求或动作无法撤回。听写不常开，关闭悬浮条可释放快捷键。</p>`,{ok:'知道了',cancel:''})
on.deskStop=()=>deskDo('stop')
on.deskClear=async()=>{desk.goal='';desk.text='';await deskDo('clear')}
on.deskFile=()=>openOutput(desk.s.progress,'桌面助手进度')
on.deskVoice=()=>deskDo('voice',{goal:deskDraft()})
on.deskPractice=async()=>{
 desk.region=[0,0,1000,1000]
 await deskDo('practice',{goal:deskDraft()})
}
on.deskLocate=async()=>{
 await deskDo('locate')
 if(!desk.point)toast('找不到唯一的空白输入框。请在预览上手动点选。')
}
on.deskWindows=async()=>{
 const goal=must(deskDraft().trim(),'请先说一句或输入目标。')
 desk.region=[0,0,1000,1000]
 await deskDo('windows',{goal})
}
on.deskCapture=id=>{desk.win=id;desk.region=[0,0,1000,1000];return deskDo('capture',{id})}
on.deskWhole=()=>on.deskCapture(desk.s.rows[0].id)
on.deskCrop=async()=>{
 if(!desk.box)return
 const before=desk.region||[0,0,1000,1000]
 const region=desk.box.map((v,i)=>Math.round(before[i%2]+(before[i%2+2]-before[i%2])*v/1000))
 desk.region=region
 await deskDo('capture',{id:desk.s.rows[0].id,region})
}
on.deskMode=way=>{desk.way=way;desk.point=null;desk.box=null;render(true)}
on.deskPoint=async()=>{
 must($('#deskImage')?.naturalWidth,'请等待画面加载。')
 const p=must(desk.point,'请先点图中要填写的位置。')
 await deskDo('point',{...p,text:qv('deskFill')})
}
on.deskConfirm=async()=>{
 const s=desk.s
 must($('#deskImage')?.naturalWidth&&(!s.action?.text||$('.d-fill')?.textContent===s.action.text),'画面或填写内容还未显示，请核对后重试。')
 must(s.stage==='approval'&&s.action&&s.expires>Date.now(),'本步已失效。')
 await deskDo('confirm',{confirm:true,after:qc('deskAfter')},s.rev)
}
on.deskRevise=async()=>{
 const goal=desk.s.goal
 await deskDo('revise',{goal})
 if(UI.view==='desktop'){$('#deskGoal')?.focus();$('#deskGoal')?.select()}
}
on.deskFinish=()=>deskDo('finish')
async function sendDeskImage(probe){
 const m=must(deskTarget(),'请在设置中添加并选择视觉模型。')
 const s=desk.s,mode=desk.way
 const ok=await modal(probe?'发送随机测试图':'确认图片接收方',
 `<div class="box col"><b class="break">${esc(m.label)}</b>${deskEndpoint(m)}</div>
 <p>${probe?'只发送一张本机生成的随机数字图。':'只发送当前预览范围、文字目标和本轮已确认的文字步骤。请先检查画面是否含敏感信息。'}</p>
 <p class="hint">本次仅发往上方地址。不会转发给备用模型。</p>`,{ok:probe?'测试一次':'发送这张图'})
 if(!ok)return
 if(!probe)must($('#deskImage')?.naturalWidth,'画面未能正确显示，请重新选择。')
 await deskDo(probe?'probe':'send',{id:m.id,grant:m.grant,mode,consent:true},s.rev)
}
on.deskProbe=()=>sendDeskImage(true)
on.deskSend=()=>sendDeskImage(false)
const deskMaterial=()=>desk.s.stage==='draft'?(deskDraft()||desk.s.answer):(desk.s.answer||deskDraft())
on.deskCopy=()=>copy(deskMaterial())
on.deskTo=async mode=>{
 const original=UI.draft
 const chat=mode==='chat',talk=mode==='discuss'
 const text=must(deskMaterial().trim(),'请先填写文字。')
 const value=await modal('核对带走的文字',area('deskMaterial',text,'',7,'aria-label="转交文字" maxlength="12000"')+
 `<p class="hint">仅带走以上文字。${chat?'填入后由你发送。':'请在委派首页检查模型和要求，预览后再授权。'}</p>`,
 {ok:chat?(native?'填入新会话':'复制'):talk?'打开讨论草稿':'打开委派草稿',collect:()=>must(qv('deskMaterial').trim(),'请保留需要转交的文字。')})
 if(!value)return
 if(chat){
  if(!native)return copy(value)
  UI.handoff=value;host('handoff',{text:value});return
 }
 if((original?.goal||original?.parsed)&&!await confirmAction('替换首页草稿','首页有尚未提交的内容。打开新草稿会替换首页输入区，已有委派不受影响。','替换草稿'))return
 const extra={mode:talk?'discuss':'work',goal:value,source:'桌面助手'}
 const d=freshDraft(extra)
 if(talk&&models().length)d.room={style:'exchange',seats:[0,1,2].map(i=>defaultSeat(i,d))}
 UI.draft=d
 await refreshHome()
}
document.addEventListener('input',e=>{
 if(e.target.id==='deskGoal'){
  desk.goal=e.target.value
  if(desk.s&&deskQuiet(desk.s))void bufferGoal(desk.goal)
  const other=$('#deskOther');if(other)other.hidden=!desk.goal.trim()&&!desk.s?.answer
 }
 if(e.target.id==='deskFilter')for(const el of $$('.d-window'))el.hidden=!el.innerText.toLowerCase().includes(e.target.value.trim().toLowerCase())
 if(e.target.id==='deskFill')desk.text=e.target.value
})
document.addEventListener('change',e=>{
 if(e.target.id==='deskModel'){desk.target=e.target.value;$('#deskEndpoint').innerHTML=deskEndpoint(deskTarget())}
 if(e.target.id==='deskDock')deskDo('dock',{enabled:e.target.checked}).catch(complain)
})
document.addEventListener('keydown',e=>{
 if(UI.view==='desktop'&&e.key==='Escape'&&desk.s?.live&&!UI.modal){e.preventDefault();on.deskStop().catch(complain)}
})
if(native)native.addEventListener('message',e=>{
 if(e.data?.op==='desktop')on.desktop().catch(complain)
 if(e.data?.op==='deskKeys'){
  desk.keys=e.data.value
  const el=$('.d-dock')
  if(el&&UI.view==='desktop')el.outerHTML=deskKeys()
 }
})
