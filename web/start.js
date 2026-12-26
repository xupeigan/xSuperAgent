'use strict'
const logUiError=()=>host('uiError')
window.addEventListener('error',logUiError)
window.addEventListener('unhandledrejection',logUiError)
hooks.input=e=>{
 const el=e.target
 switch(el.id){
 case 'goal':updateGoal();break
 case 'taskSearch':UI.search=el.value;resetItemPage();break
 case 'rowSearch':UI.draft.rowSearch=el.value;UI.draft.planPage=0;refreshRows(true);break
 case 'reply':UI.reply=el.value;break
 case 'reportQuestion':UI.reportQuestion=el.value;break
 case 'command':UI.command=el.value;break
 case 'projectRoot':if($('#trustProject'))$('#trustProject').checked=false;setPolicyView();break
 case 'endpoint':updateUrl();break
 }
}
hooks.change=async e=>{
 const el=e.target
 if(el.classList.contains('rowCheck')){
  UI.draft.rows[+el.dataset.index].use=el.checked;newSelection();refreshRows();return
 }
 if(el.classList.contains('taskCheck')){
  if(el.checked)UI.pick.add(+el.dataset.n);else UI.pick.delete(+el.dataset.n)
  el.closest('.cell').classList.toggle('selected',el.checked);renderPick();return
 }
 switch(el.id){
 case 'fileInput':try{await fileChosen(el.files[0])}finally{el.value=''}break
 case 'homeModel':UI.draft.model=el.value;break
 case 'sheet':keepPreview();await fileChosen(UI.draft.file,+el.value);break
 case 'projectRoot':case 'canWrite':case 'canTest':setPolicyView();break
 case 'roomTarget':UI.seat={key:UI.task.id+'-'+UI.task.revision,value:el.value};break
 case 'roomFocus0':case 'roomFocus1':case 'roomFocus2':case 'roomFocus3':case 'roomFocus4':case 'roomFocus5':
  el.closest('details').querySelector('summary span').textContent=el.value.trim()||'补充关注点';break
 case 'roomModel2':case 'roomModel3':case 'roomModel4':case 'roomModel5':
 case 'owner':case 'reviewer':case 'auditor':case 'auditOn':case 'rounds':case 'autoBrief':reviewInfo();auditDisplay();break
 case 'taskFilter':UI.filter=el.value;resetItemPage();break
 case 'planPage':case 'itemPage':on[el.id](el.value);break
 case 'selectTasks':for(const t of visibleItems())if(el.checked)UI.pick.add(t.n);else UI.pick.delete(t.n);refreshItems();break
 case 'protocol':updateUrl();break
 case 'trimView':case 'trimIdle':{
  try{
   UI.boot.historyPolicy=await call('historyPolicy',{windowed:qc('trimView'),trim:qc('trimIdle')})
   toast('长会话选项已更新，无需重载。')
  }catch(e){el.checked=!el.checked;throw e}
  break
 }
 case 'monitor':await toggleMonitor(el);break
 case 'reminders':{
  const old=!!UI.boot.reminders
  el.disabled=true
  try{
   UI.boot.reminders=await call('reminders',{enabled:el.checked})
   toast(UI.boot.reminders?'已开启后台提醒':'已关闭后台提醒')
  }catch(e){el.checked=old;throw e}finally{el.disabled=false}
  break
 }
 case 'concurrency':UI.boot.capacity=await call('capacity',{limit:+el.value});render(true);toast('后台并发已更新');break
 }
}
hooks.keydown=e=>{
 if(e.key!=='Enter'||e.isComposing||UI.modal)return
 if(e.target.id==='findText'){e.preventDefault();$('[data-go=findHistory]')?.click()}
 if(e.target.id==='command'){e.preventDefault();$('[data-go=command]')?.click()}
 if(!e.ctrlKey)return
 if(e.target.id==='reportQuestion'){e.preventDefault();$('[data-go=submitReport]')?.click()}
 if(e.target.id==='goal'){e.preventDefault();$('[data-go=prepare]')?.click()}
 if(e.target.id==='reply'){e.preventDefault();$('[data-go=reply],[data-go=replyNext]')?.click()}
}
document.addEventListener('dragover',e=>{
 if(!e.dataTransfer?.types.includes('Files'))return
 e.preventDefault();if(UI.view==='home'&&!UI.modal)document.body.classList.add('drag')
})
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')})
document.addEventListener('drop',e=>{
 e.preventDefault();document.body.classList.remove('drag')
 if(UI.view!=='home'||UI.modal){toast('请在委派首页导入清单。');return}
 fileChosen(e.dataTransfer?.files?.[0]).catch(complain)
})
let reloadTimer=null,refreshing=false,pendingRefresh=false
async function refreshLater(){
 if(reloadTimer)return
 reloadTimer=setTimeout(async()=>{
  reloadTimer=null
  if(refreshing){pendingRefresh=true;return}
  refreshing=true
  try{await reloadView()}catch(e){complain(e)}finally{refreshing=false;if(pendingRefresh){pendingRefresh=false;refreshLater()}}
 },175)
}
async function received(p){
 if(p.event==='desktop'||p.event==='connected'&&UI.view==='desktop'){await deskEvent(p);return}
 if(p.event==='delta'){
  if(UI.task?.id!==p.task||UI.view!=='task'||p.revision!==UI.task?.revision)return
  const next=((UI.streams.get(p.task)||'')+p.text).slice(-14000)
  UI.streams.set(p.task,next)
  const output=$('#stream')
  if(output)output.textContent=next
  return
 }
 if(p.event==='status'){
  UI.boot.ready=p.ready
  if(p.ready)await loadBoot()
  if(UI.view==='home'){updateGoal();render(true)}
  if(UI.view==='settings')render(true)
 }
 if(p.event==='inbox'){
  await latest()
  if(UI.view!=='home')toast('收到一份待确认的委派，请到面板首页查看。')
 }
 if(p.event==='connected'||p.event==='inbox-read'||p.event==='change'&&(UI.view==='home'||UI.view==='attention'||p.batch===UI.current?.id))refreshLater()
 if(p.event==='marked')toast('问题已标记　'+precise(p.time)+'。刷新诊断可查看记录。')
 if(p.event==='memory'){
  if(UI.boot.monitor)UI.boot.memory=p.sample
  if($('#memoryStatus'))$('#memoryStatus').innerHTML=memoryStatus()
 }
 if(p.event==='capacity'){
  UI.boot.capacity=p.value
  if($('#capValue'))$('#capValue').innerHTML=pill(capacityLabel(p.value),p.value.active?'blue':'')
 }
 if(p.event==='modelRoute')toast(p.message,!p.switched)
 if(p.event==='warning')toast(p.message,true)
}
async function listen(){
 for(;;){
  try{
   const res=await fetch('/events',{headers:{'X-Panel':apiKey}})
   if(!res.ok)throw Error('未连接')
   const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
   let buffer=''
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    buffer+=value
    const lines=buffer.split('\n');buffer=lines.pop()
    for(const s of lines)if(s)received(JSON.parse(s)).catch(complain)
   }
  }catch{}
  await new Promise(resolve=>setTimeout(resolve,1750))
 }
}
async function startup(){
 try{
  await loadBoot();await latest();nav('home');listen()
  host('ready')
 }catch(e){
  content('<div class="page col"><h2>暂时无法读取工作台</h2>'+notice(e.message,'error')+btn('retryPanel','重试','refresh','outline')+'</div>')
  console.error('UI initialization failed',e.message)
 }
}
on.retryPanel=startup
startup()
