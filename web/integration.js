'use strict'
// This surface owns the privileged panel capability. The original chat only
// exchanges typed UI requests, never model credentials or confirmation calls.
const integrated=(op,v={})=>host('integration',{value:{op,...v}})
const drafts=new Map(),changes=new Set()
let refreshIndexTimer,refreshSequence=0,indexArgs={kind:'index'},indexValue={rows:[]},surfaceSequence=0
const parentFor=id=>indexValue.rows.find(row=>row.current===id||row.batches.some(b=>b.id===id))?.sid||''
const draftKey=(action,sid,request='')=>[action,sid||'',request||''].join('/')
async function queryTree({token,op,...args}=indexArgs){
 const index=args.kind==='index'&&!token
 if(index)indexArgs=args
 const sequence=index?++refreshSequence:0
 try{
  const data=await call('sessionTree',args)
  if(index){
   if(sequence!==refreshSequence)return
   indexValue=data
   integrated('index',{data})
   for(const batch of changes)integrated('batchUpdate',{batch})
   changes.clear()
  }else integrated('sessionResult',{token,data})
 }catch(e){
  if(index)integrated('notice',{message:'暂时无法读取 Super Agent 会话，稍后可重新打开。'})
  else integrated('sessionResult',{token,error:e.message})
 }
}
function queueIndex(batch){
 if(!UI.unified)return
 if(batch)changes.add(batch)
 if(!refreshIndexTimer)refreshIndexTimer=setTimeout(()=>{refreshIndexTimer=null;queryTree()},250)
}
function integrationEvent(p){
 if(!UI.unified)return
 if(['connected','change','inbox','inbox-read','status'].includes(p.event))queueIndex(p.batch)
 if(p.event==='warning'||p.event==='modelRoute')integrated('notice',{message:p.message})
}
function preserveDraft(){
 if(UI.view==='home')updateGoal()
 if(UI.view==='preview')keepPreview()
 const d=UI.draft
 if(!d||!UI.draftKey)return
 if(d.goal||d.parsed||d.rows.length||d.planId||d.requestId)drafts.set(UI.draftKey,d)
 else drafts.delete(UI.draftKey)
}
function useDraft(key,extra){
 UI.draftKey=key
 UI.draft=drafts.get(key)||freshDraft(extra)
 if(!models().some(m=>m[0]===UI.draft.model))UI.draft.model=models()[0]?.[0]||''
}
async function afterAccepted(d,id){
 if(!UI.unified||!UI.surface)return
 const title=UI.current?.id===id?UI.current.title:d.title
 if(d&&UI.draftKey&&UI.draft!==d)drafts.delete(UI.draftKey)
 await queryTree()
 integrated('accepted',{batch:id,sid:parentFor(id),title})
}
async function routeSurface(p){
 const seq=++surfaceSequence
 preserveDraft()
 if(UI.modal)UI.modal.close()
 const {action,sid='',request=''}=p
 UI.surface=action;UI.section=p.section||'';UI.mounted=action==='settings'
 if(action==='data')UI.section='data'
 if(action==='models')UI.section='models'
 if(['data','settings','models'].includes(action)){
  await loadBoot()
  if(seq!==surfaceSequence)return
  UI.settingsBack='home'
  nav('settings')
  return
 }
 if(action==='diagnosis'){await inspectDiagnostics();return}
 if(['control','report','decision'].includes(action)){
  await on.batch(p.batch)
  if(seq!==surfaceSequence)return
  if(action==='report')await on.report()
  if(action==='decision'){
   const t=UI.current.items.find(t=>t.n===Number(p.n))
   if(t){UI.pick.add(t.n);UI.search='#'+t.n;render(true);$('#command')?.focus()}
  }
  return
 }
 await loadBoot()
 if(seq!==surfaceSequence)return
 if(action==='incoming'){
  const existing=UI.boot.inbox.find(i=>i.id===request)
  if(!existing){on.collapse();queueIndex();return}
  useDraft(draftKey(action,sid,request),{})
  if(UI.draft.requestId===request&&UI.draft.rows.length){nav('preview');return}
  await on.incoming(request);return
 }
 if(action==='intake'||action==='discuss'){
  const discuss=action==='discuss'
  useDraft(draftKey(action,sid),{mode:discuss?'discuss':'work',parentSid:sid})
  const d=UI.draft
  if(p.text){
   const text=String(p.text).trim().slice(0,10500)
   const quote=discuss?'请从不同角度讨论下面这段材料，检查依据并给出结论。\n\n'+text:text
   if(!d.goal)d.goal=quote
   else if(!d.goal.includes(text)){
    nav('home')
    const append=await confirmAction('保留已有草稿','将所选文字追加到当前要求中，已导入的清单不变。','追加选文')
    if(append){
     must(d.goal.length+text.length+2<=12000,'草稿过长，请先精简内容。')
     d.goal+='\n\n'+text
    }
   }
  }
  nav(d.rows.length?'preview':'home')
  $('#goal')?.focus()
  return
 }
 useDraft('overview',{})
 await refreshHome()
}
function decorateSurface(){
 if(!UI.unified)return
 const body=document.body,filter=UI.section
 body.classList.toggle('embedded',!!UI.mounted)
 body.classList.toggle('focused',['intake','discuss','incoming'].includes(UI.surface))
 body.dataset.view=UI.view
 if(UI.view!=='settings'||!filter)return
 const sections=$$('#body .page > section')
 for(const item of sections)item.hidden=!item.dataset.parts?.split(' ').includes(filter)
 if(filter==='desktop')desktopSettings()
 if(filter==='data'){
  const card=$('#body section[data-parts~="data"]')
  if(card)card.insertAdjacentHTML('beforeend',`<div class="row wrap">${btn('allProgress','查找委派和报告','report','outline small')}${btn('draftList','本机草稿','box','outline small')}</div>`)
 }
 if(filter==='super')$('#body .page')?.insertAdjacentHTML('afterbegin','<section class="col"><h2>Super Agent</h2><p>在左侧点 ＋ 新建主会话。点击名称打开主会话，点击左侧箭头查看下属执行记录。</p><div class="row wrap">'+btn('allProgress','查找委派和报告','report','outline small')+btn('draftList','本机草稿','box','outline small')+'</div></section>')
}
on.allProgress=async()=>{UI.section='';UI.surface='history';await refreshHome();await on.openFind()}
function surfaceHeader(title,back){
 const first=UI.view==='home'||UI.view==='settings'&&!!UI.section||UI.view==='diagnosis'&&UI.surface==='diagnosis'||UI.view==='batch'&&['control','decision'].includes(UI.surface)||UI.view==='report'&&UI.surface==='report'
 const label=UI.view==='home'?(UI.draft?.mode==='discuss'?'多 AI 讨论':UI.surface==='intake'?'委派工作':'委派与记录'):UI.view==='settings'&&UI.section==='data'?'个人数据':title
 $('#bar').innerHTML=(!first?ib(back,'返回','back'):'')+'<div class="bar-title fill truncate">'+esc(label)+'</div>'+
  (!UI.mounted?ib('wide',UI.wide?'还原':'放大',UI.wide?'collapse':'expand')+ib('collapse','关闭','close'):'')
}
if(native)native.addEventListener('message',({data:p})=>{
 if(!['sessionQuery','syncIndex','surface','unseat'].includes(p.op))return
 if(!UI.unified){
  UI.unified=true;UI.draftKey='overview'
  document.body.classList.add('integrated')
  if(UI.view==='home')render(true)
 }
 if(p.op==='sessionQuery')queryTree(p.value)
 if(p.op==='syncIndex')queryTree()
 if(p.op==='surface')routeSurface(p.value).catch(e=>{
  if(UI.section==='desktop')return complain(e)
  content('<div class="page col">'+notice(e.message,'error')+btn('collapse','关闭','close','outline')+'</div>');foot();complain(e)
 })
 if(p.op==='unseat'){
  ++surfaceSequence
  preserveDraft()
  if(UI.modal)UI.modal.close()
  UI.section='';UI.surface='';UI.mounted=false
  if(UI.config)UI.config=null
  useDraft('overview',{})
  nav('home')
 }
})
document.addEventListener('keydown',e=>{
 if(UI.unified&&e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!UI.modal){
  e.preventDefault()
  if(UI.view==='model')on.settings().catch(complain)
  else on.collapse()
 }
})
