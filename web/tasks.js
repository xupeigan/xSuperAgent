'use strict'
const actionable={pause:['running','queued'],resume:['paused','blocked'],cancel:['queued','running','paused','blocked','failed'],retry:['failed','blocked','cancelled'],ack:['verify']}
const actionsList={pause:['暂停','pause'],resume:['继续','play'],priority:['优先','flag'],retry:['重试','refresh'],cancel:['取消任务','stop'],scope:['改要求','edit'],ack:['核对完成','tick'],reply:['继续处理','send']}
function visibleItems(){
 const b=UI.current,s=UI.search.toLowerCase(),filter=UI.filter
 return b.items.filter(t=>(filter==='all'||t.state===filter||filter==='issues'&&['failed','blocked','verify'].includes(t.state))&&(!s||(/^#\d+$/.test(s)?t.n===Number(s.slice(1)):[t.title,t.ref,t.source,t.n,t.summary].join(' ').toLowerCase().includes(s))))
}
function batchStats(b){
 const n=s=>b.counts[s]||0,done=n('done'),attention=n('failed')+n('blocked')+n('verify')
 const cards=[['已完成',done,'var(--green)'],['执行中',n('running'),'var(--blue2)'],['排队',n('queued'),'var(--ink)'],['待处理',attention,'var(--gold)']]
 return `<div class="kpi">${cards.map(([a,v,c])=>`<div><b style="color:${c}">${v}</b><span class="hint">${a}</span></div>`).join('')}</div>
 <div class="track mt"><span class="done" style="width:${100*done/b.total}%"></span><span style="width:${100*n('running')/b.total}%"></span><span class="issue" style="width:${100*attention/b.total}%"></span></div>
 <div class="between hint mt"><span>共 ${b.total} 项　${n('paused')?'暂停 '+n('paused')+'　':''}${n('cancelled')?'已取消 '+n('cancelled'):''}</span><span>完成 ${Math.round(done*100/b.total)}%</span></div>`
}
function filters(){
 return combo('taskFilter',[['all','全部状态'],['issues','待处理'],...Object.entries(UI.boot.states)],UI.filter,'aria-label="状态筛选" style="width:119px"')
}
function taskList(){
 const list=visibleItems()
 if(!list.length)return '<div class="empty mt">没有符合条件的任务</div>'
 const data=pageSlice(list,'itemPage')
 return '<div class="preview divided" id="taskRows" style="max-height:none;border:0;border-radius:0">'+data.part.map(t=>`<div class="cell ${UI.pick.has(t.n)?'selected':''}">
 ${UI.current.archived?'':`<input type="checkbox" class="taskCheck" data-n="${t.n}" aria-label="选择第 ${t.n} 项"${checked(UI.pick.has(t.n))}>`}
 <span class="num">#${t.n}</span><button type="button" class="fill rowbtn" data-go="task:${t.id}"><div class="row between top">
 <h3 class="fill break">${t.expedited?'<span class="blue smalltext">优先 · </span> ':t.priority===2?'<span class="blue">'+icon('flag',14)+'</span> ':''}${esc(t.title)}</h3>${status(t.state)}</div>
 <div class="hint truncate">${esc([t.source,t.ref,t.audit&&!t.reviewNote?'需复核':'',t.proof,t.after?.length?'前置 #'+t.after.join('、'):''].filter(Boolean).join(' · '))}</div>
 <span class="bodytext">${esc(short(t.note||t.step||t.summary||'点击查看任务与操作记录',170))}</span></button></div>`).join('')+'</div>'
}
function renderPick(){
 const node=$('#picked')
 if(!node)return
 const count=UI.pick.size
 const selectedRows=UI.current.items.filter(t=>UI.pick.has(t.n))
 const supported=action=>selectedRows.some(t=>actionable[action]?.includes(t.state))
 const controls=['pause','resume','retry','priority','scope','cancel'].filter(a=>!actionable[a]||supported(a)).filter(a=>UI.current.mode!=='demo'||a!=='scope')
 node.innerHTML=count?`<div class="actionbar mt"><span class="smalltext">已选 ${count}</span>${controls.map(k=>btn('bulk:'+k,...actionsList[k],'small')).join('')}${UI.current.mode!=='demo'?btn('reportChosen','只问所选','file','tint small'):''}${UI.current.mode==='work'?btn('grant','授权','shield','small')+(selectedRows.some(t=>['blocked','paused','failed'].includes(t.state))?btn('replyToWaiting','统一补充','send','tint small'):''):''}${ib('clearPick','清除选择','close')}</div>`:''
 const compare=$('[data-go=compareBatch]')
 if(compare)compare.setAttribute('title',count?'只比对选中条目中的已完成项':'比对全部已完成项')
 const all=visibleItems()
 const pages=$('#itemPager');if(pages)pages.innerHTML=pager(pageSlice(all,'itemPage'),'itemPage')
 const pick=$('#selectTasks')
 if(pick){pick.checked=all.length>0&&all.every(t=>UI.pick.has(t.n));pick.indeterminate=!pick.checked&&all.some(t=>UI.pick.has(t.n))}
}
function refreshItems(){
 if(!$('#items'))return
 $('#items').innerHTML=taskList();renderPick()
}
function batchPage(){
 const b=UI.current
 header('委派详情',UI.findBatchId===b.id?'findBack':'home')
 content(`<div class="page stack">
 <div class="col"><div class="row wrap tight">${pill(b.mode==='demo'?'本机演示':b.mode==='discuss'?'多 AI 讨论':'任务委派','blue')}<span class="hint">${b.room?b.room.seats.length+' 席 · '+b.rounds+' 轮':esc(b.modelLabel)+(b.reviewLabel?' × '+esc(b.reviewLabel):'')}　·　${dateTime(b.created)}</span></div>
 <h1 class="break">${esc(b.title)}</h1>
 <details class="smalltext"><summary class="muted">完成标准与批次授权</summary><p class="pre">${esc(b.goal)}</p><div class="soft pre mt">${esc(policySummary(b.policy))}</div><p class="hint mt">批次编号 ${b.id}。单项权限变更和回执请在任务详情中核对。</p></details>
 <div id="stats">${batchStats(b)}</div>
  <div id="reportStrip">${statusReport(b)}</div>
 <div class="actions small">${btn('progress','进度文件','file','outline')}${btn('saveMarkdown','导出报告','download','outline')}${btn('saveCsv','CSV','grid','outline')}${btn('archive',b.archived?'恢复归档':'归档','box','muted')}</div></div>
 <section><div class="sticky">${batchExtras(b)}<div class="row">${!b.archived?'<input type="checkbox" id="selectTasks" title="全选筛选结果" aria-label="全选筛选结果">':''}<div class="fill"><input type="search" id="taskSearch" placeholder="搜索标题、编号或结论" value="${esc(UI.search)}"></div>${filters()}</div>
 <div id="itemPager"></div><div id="picked"></div></div><div id="items">${taskList()}</div></section>
 </div>`)
 renderPick()
 foot(b.archived?'':`<div class="submit"><input id="command" placeholder="${b.mode==='demo'?'暂停第 3 项，先做支付类':'暂停第 3 项，或提问'}" maxlength="4000" value="${esc(UI.command)}">${b.mode==='demo'?'':btn('quickAsk','询问','','outline','title="只读询问，不执行项目操作"')}<button type="button" class="primary" data-go="command" title="预览调整">${icon('forward')}调整</button></div>
 <p class="hint mt">${b.mode==='demo'?'用逗号分开多个动作。也可直接选中多项，一并调整。':'询问只分析'+(UI.pick.size?'所选记录':'工作记录')+'。调整会先预览，例如“暂停第 3 项，先做支付类”。'}</p>`)
}
views.batch=batchPage
on.batch=async id=>{
 const data=await call('detail',{id})
 UI.current=data;UI.fromFind=false;UI.findBatchId='';UI.itemPage=0;UI.batchY=0;UI.task=null;UI.fromDesk=false;UI.fromReport=false;UI.pick.clear();UI.command='';UI.requestId='';UI.search='';UI.filter='all'
 nav('batch')
}
on.batchBack=async()=>{
 UI.fromFind=false;UI.fromReport=false;UI.fromDesk=false;UI.reply='';UI.current=await call('detail',{id:UI.current.id})
 UI.task=null;nav('batch');$('#body').scrollTop=UI.batchY||0
}
on.progress=async()=>{const {file}=await call('progress',{id:UI.current.id});await openOutput(file,'已保存最新进度')}
on.archive=async()=>{
 await call('archive',{id:UI.current.id,value:!UI.current.archived})
 toast(UI.current.archived?'已放回最近委派':'已归档，仍可在首页查看')
 await on.home()
}
on.clearPick=()=>{UI.pick.clear();refreshItems()}
on.bulk=key=>adjustConfirm(key,[...UI.pick])
on.single=key=>adjustConfirm(key,[UI.task.n])
async function adjustConfirm(action,numbers,text=''){
 const b=UI.current
 const targets=b.items.filter(t=>numbers.includes(t.n)&&(!actionable[action]||actionable[action].includes(t.state)))
 must(targets.length,'没有符合操作条件的条目。请先核对状态。')
 const verb=actionsList[action]?.[0]||action
 const msg=action==='ack'?'请检查文件和测试回执，确认上一步是否已经发生。确认后会改为暂停，你可决定是否继续。':
  action==='pause'||action==='cancel'?'将停止后续步骤。已经执行的修改不会自动撤销。':
  action==='scope'?'新要求替换所选项目的工作目标并重新排队，原授权上限不变。若需缩小写入权限，请先调整授权。':
  action==='retry'||action==='resume'?'将沿用这些项目目前的授权范围和已有回执。':'只调整所列的任务。'
 const html=`<p class="muted smalltext">${esc(msg)}</p><div class="soft pre scroller smalltext">${esc(targets.map(t=>'#'+t.n+'　'+t.title).join('\n'))}</div>${action==='scope'?area('newScope',text,'请填写新的要求',4):''}`
 const value=await modal(verb+' · '+targets.length+' 项',html,{ok:action==='ack'?'我已核对':verb,danger:action==='cancel',collect:()=>action==='scope'?must(qv('newScope').trim(),'请填写新的目标。'):true})
 if(!value)return
 const res=await call('adjust',{id:b.id,numbers:targets.map(t=>t.n),action,text:action==='scope'?value:'',requestId:UI.requestId})
 UI.requestId='';UI.pick.clear();UI.command='';if($('#command'))$('#command').value=''
 toast('已调整 '+res.changed+' 项'+(res.skipped?'，跳过 '+res.skipped+' 项':''))
 await reloadView()
}
on.quickAsk=async(_,button,e,reviewOnly=false)=>{
 const text=qv('command').trim(),id=UI.current.id
 must(text.length<=2400,'只读追问限 2400 字，请精简问题。')
 await openReport([...UI.pick])
 if(UI.view!=='report'||UI.current?.id!==id)return
 if(!text)return
 UI.reportQuestion=text;$('#reportQuestion').value=text
 UI.command=''
 if(reviewOnly||UI.report.state.running){$('#reportQuestion').focus();return}
 await on.submitReport('', $('[data-go=submitReport]'))
}
on.command=async()=>{
 const text=qv('command').trim()
 if(!UI.requestId&&UI.current.mode!=='demo'){
  if(/^(?:看下|查看|看看|查一下|目前|当前|现在|任务|本批|的)*进度[？?吗。]*$/.test(text)){UI.command='';return openReport([...UI.pick])}
  if(/[？?]$|为什么|怎么样|怎么回事|哪些|几项|什么原因|多少|是否|有没有|怎样|怎么了|能否/.test(text))return on.quickAsk('',null,null,true)
 }
 if(UI.pick.size&&text&&!/暂停|重试|优先|继续|取消/.test(text))return adjustConfirm('scope',[...UI.pick],text)
 return commandDialog(text)
}
function entries(t){
 return t.messages.map(m=>{
  const label=`<div class="between entry-title"><span class="break">${esc(m.label)}</span><time>${dateTime(m.stamp)}</time></div>`
  if(m.kind==='tool'||m.kind==='state'||m.kind==='note')return `<details class="tool"><summary>${esc(m.label)}　<span class="hint">${dateTime(m.stamp)}</span></summary><p class="mono pre">${esc(m.body||'已记录')}</p></details>`
  const reply=['answer','opinion','consensus','partial','audit','candidate'].includes(m.kind)
  return `<div class="message ${esc(m.kind)}">${label}<div class="mt" id="msg${m.seq}">${reply?md(m.body):'<p class="pre">'+esc(m.body)+'</p>'}</div>${reply?'<div class="end row mt">'+btn('copy:msg'+m.seq,'复制','copy','small muted')+'</div>':''}</div>`
 }).join('')
}
function taskControls(t,b){
 if(b.archived)return ''
 const ks=['pause','resume','retry','ack','cancel'].filter(key=>actionable[key].includes(t.state))
 return `<div class="actions small">${ks.map(key=>btn('single:'+key,...actionsList[key],key==='ack'?'tint':'outline')).join('')}
 ${b.mode==='work'&&!['cancelled','verify'].includes(t.state)?btn('grantOne','授权','shield','outline'):''}
 ${b.mode!=='demo'&&t.state!=='verify'?btn('single:scope','改要求','edit','outline'):''}
 ${['done','failed','blocked','paused'].includes(t.state)&&b.mode!=='demo'?btn('discussItem','交叉复核','speech','tint'):''}
 ${b.mode!=='demo'?btn('handoff',native?'转到原版续聊':'复制续聊材料','forward','outline'):''}</div>`
}
function taskHtml(t,b){
 return `<div class="page narrow stack">
 <div class="col"><div class="row between"><span class="truncate hint">${esc([t.source,t.ref].filter(Boolean).join(' · '))}　·　执行 ${t.attempt} 次</span>${status(t.state)}</div>
 <h1 class="break">${esc(t.title)}</h1>${UI.fromDesk||UI.fromFind?btn('issueBatch','查看所属批次 · '+short(b.title,28),'layers','small muted'):''}${t.proof?notice(t.proof,t.evidence==='stale'?'amber':''):''}${t.note?notice(t.note,t.state==='failed'?'error':'amber','info'):''}
   ${taskControls(t,b)}
  ${t.pendingReview?notice('主任务结果已保存。重试或补充信息只会继续复核。需要重新执行原任务时请使用“改要求”。','amber'):''}
  ${t.state==='done'&&b.mode!=='demo'?btn('askItem','只追问结论，不执行操作','file','outline small'):''}
 <details><summary>原始材料与当前要求</summary><div class="soft smalltext pre">${esc(t.goal)}\n\n${esc(t.body)}</div></details>
 ${t.sources?.length?`<details><summary>实际读取记录　<span class="hint">${t.sources.length} 段</span></summary>
 <div class="col"><p class="hint">显示最近有记录的读取范围。版本对应读取时刻。后续修改可能改变文件内容。比对只在当前授权内计算本机版本，不发送给模型。</p>
 <div class="soft mono pre smalltext" id="sourceProof">${esc(t.sources.map(x=>x.path+'　'+(x.location||'L')+x.start+'–'+x.end+'　'+x.digest.slice(0,12)).join('\n'))}</div>
 <div class="actions small">${btn('sourceStatus','比对当前版本','refresh','outline')}${btn('copy:sourceProof','复制依据','copy','muted')}</div></div></details>`:''}
 <details><summary>授权与执行回执　<span class="hint">${t.receipts.length} 条</span></summary>
 <div class="col"><div class="soft pre smalltext">${esc(policySummary(t.policy))}</div>
 ${t.receipts.map(r=>`<div><div class="row">${pill(({ok:'已核对',failed:'失败',unknown:'未知',empty:'无测试',started:'已发起',user_checked:'人工核对'})[r.state]||r.state,r.state)}<b class="smalltext break">${esc(r.description)}</b></div><div class="hint break mt">${esc(r.proof)} · ${dateTime(r.stamp)}</div><div class="hint">回执 ${esc(r.id)}</div></div>`).join('')}</div></details>
 </div>
 <section class="timeline">${t.messages.length>=50&&t.messages[0]?.seq!==UI.exhausted?btn('older','加载更早记录','clock','outline small'):''}${entries(t)}
 ${t.state==='running'?`<div class="message"><div class="row">${status('running')}<span class="hint">${esc(t.step)}</span></div><div class="pre mt" id="stream">${esc(UI.streams.get(t.id)||'')}</div></div>`:''}
 </section></div>`
}
on.returnParent=async()=>{
 const b=UI.current,t=UI.task
 const sid=await call('sessionTree',{kind:'owner',batch:b.id})
 if(UI.task?.id===t.id&&UI.current?.id===b.id&&UI.view==='task')integrated('reference',{sid,batch:b.id,n:t.n,title:b.title})
}
function taskFoot(){
 const t=UI.task,b=UI.current
 if(UI.unified&&b.mode==='work'&&!b.archived){
  foot('<div class="between wrap"><span class="hint">补充要求由 Super Agent 统一跟进</span>'+btn('returnParent','带 #'+t.n+' 回主会话','forward','primary')+'</div>')
  return
 }
 const ok=!b.archived&&b.mode!=='demo'&&['done','failed','blocked','paused'].includes(t.state)
 if(!ok){foot();return}
 const label=t.state==='done'?'追问':'补充并继续'
 const inRoom=t.state==='done'&&b.room
 foot(`${inRoom?roomReply(t,b):''}<div class="submit"><textarea rows="2" id="reply" style="min-height:50px;max-height:136px" placeholder="只对本项补充要求或追问" maxlength="12000">${esc(UI.reply)}</textarea>${btn(UI.fromDesk?'replyNext':'reply',UI.fromDesk?'补充并下一项':label,'send','primary')}</div><div class="hint mt">${inRoom?'追问附带本项材料和近期观点摘要。点名只由该成员答复。':b.mode==='discuss'?'补充后按本项讨论安排重新分析。':'沿用本项当前授权范围。更改权限请先选择“授权”。'}</div>`)
}
views.task=()=>{
 header('任务 #'+UI.task.n,UI.fromFind?'findBack':UI.fromDesk?'deskBack':UI.fromReport?'reportBack':'batchBack');content(taskHtml(UI.task,UI.current));taskFoot()
}
on.grantOne=()=>{UI.pick=new Set([UI.task.n]);return on.grant()}
on.task=async id=>{
 UI.batchY=$('#body').scrollTop;UI.history=[];UI.reply='';UI.exhausted=0
 UI.task=await call('task',{id})
 nav('task')
}
on.older=async()=>{
 const current=UI.task,first=current.messages[0]?.seq
 const earlier=(await call('task',{id:current.id,before:first})).messages
 if(current!==UI.task)return
 if(earlier.length<50)UI.exhausted=earlier[0]?.seq||first
 UI.history=[...earlier,...UI.history]
 current.messages=[...earlier,...current.messages]
 const y=$('#body').scrollTop,h=$('#body').scrollHeight
 content(taskHtml(current,UI.current));$('#body').scrollTop=y+$('#body').scrollHeight-h
}
on.reply=async()=>{
 const t=UI.task
 const reply=must(qv('reply').trim(),'请告诉我需要补充或追问的内容。')
 if(t.policy.writes.length||t.policy.tests.length){
  if(!await confirmAction('沿用本项授权继续',policySummary(t.policy)+'\n\n如仅需分析，可先收窄授权。','继续'))return
 }
 const target=qv('roomTarget'),seat=target==='all'?target:target===''?undefined:Number(target)
 await call('adjust',{id:t.batch,numbers:[t.n],action:'reply',text:reply,expected:t.revision,seat})
 UI.reply='';if($('#reply'))$('#reply').value=''
 await reloadView()
 return true
}
on.sourceStatus=async(_,button)=>{
 const {id,revision}=UI.task
 busy(button,true)
 try{
  const data=await call('inspectSources',{id,revision})
  if(UI.view!=='task'||UI.task?.id!==id)return
  const labels={same:'版本一致',changed:'版本有变',denied:'当前无读取权限',unavailable:'当前不可读'}
  const result=data.map(x=>`<div class="between cell"><span class="fill break smalltext">${esc(x.path)}　L${x.start}–${x.end}</span>${pill(labels[x.status],x.status==='same'?'done':'amber')}</div>`).join('')
  await modal('文件版本核对','<p class="hint">按整个文件与读取时的内容比对。该任务本身的修改也会标记有变，不代表引用的行一定变了。不会修改或发送文件。</p><div class="preview divided">'+result+'</div>',{ok:'关闭',cancel:''})
 }finally{busy(button,false)}
}
on.handoff=async()=>{
 const t=UI.task,b=UI.current
 const part=(s,n)=>s&&s.length>n?s.slice(0,n)+'\n〔内容已节选，请回到原任务核对全文〕':s
 const result=t.messages.filter(x=>['answer','candidate','consensus','partial'].includes(x.kind)).at(-1)?.body||t.summary||t.note
 const note=['请基于以下委派记录继续分析。原有的项目授权不适用于这次对话。请先讨论，不执行修改。','来自 Super Agent '+b.id+' #'+t.n+' '+t.title,
  '完成标准\n'+part(t.goal,2200),'条目材料\n'+part(t.body,5200),result?'目前结果\n'+part(result,6500):'尚未得出最终结论',t.proof?'回执摘要\n'+part(t.proof,950):''].filter(Boolean).join('\n\n')
 const value=await modal('把这一项带到独立会话',
  '<p class="hint">可先编辑或删减。原版会话使用自己的模型、工作区和权限，不会自动接收本项后续进度。原任务状态不变。</p>'+
  area('handoffText',note,'',10,'maxlength="20000" aria-label="续聊材料"')+
  notice(native?'只填入原版新会话的空白输入框，发送前请核对模型和工作区。':'复制后，粘贴到原版空白会话核对内容。'),
  {ok:native?'填入新会话':'复制',collect:()=>must(qv('handoffText').trim(),'请保留要带到会话的材料。')})
 if(!value)return
 if(!native)return copy(value)
 UI.handoff=value
 host('handoff',{text:value})
}
on.handoffResult=async ok=>{
 const text=UI.handoff;UI.handoff=''
 if(ok||!text)return
 if(await confirmAction('请手动打开新会话','原版没有可用的空白输入框，已保留现有输入。可以复制刚才核对的材料，在新会话粘贴。','复制材料'))await copy(text)
}
on.discussItem=async()=>{
 const t=UI.task,material=t.messages.filter(x=>['answer','opinion','consensus','partial','audit','candidate'].includes(x.kind)).at(-1)?.body||t.summary||''
 const v=await modal('独立复核所选内容',`<p class="hint">下列材料将发送给你选择的两个模型。可以去掉无关内容。复核任务不继承写入权限。</p>
 <label><span>复核要求</span>${area('reviewPurpose','检查依据是否充分，列出反例和需要人工确认之处。','',2)}</label>
 <label><span>仅发送下列材料</span>${area('reviewSource',short(t.body+'\n\n'+material,24000),'',7)}</label>`,
 {ok:'选择模型',collect:()=>({goal:must(qv('reviewPurpose').trim(),'请填入要求。'),data:must(qv('reviewSource').trim(),'请填入材料。')})})
 if(!v)return
 const parentSid=UI.unified?await call('sessionTree',{kind:'owner',batch:UI.current.id}):''
 if(UI.unified){
  const key=draftKey('discuss',parentSid)
  preserveDraft()
  if(!await canReplace(drafts.get(key)||{}))return
  useDraft(key,{parentSid})
 }else if(!await canReplace())return
 UI.draft=freshDraft({parentSid,goal:v.goal,title:'复核 · '+t.title,mode:'discuss',rows:[{title:t.title,body:v.data,source:'复核 #'+t.n,ref:t.ref,use:true}]})
 nav('preview')
}
async function reloadView(){
 const {view,seed,current,task}=UI
 if(view==='home')return latest()
 if(view==='report')return refreshReport()
 if(view==='attention')return inboxList(UI.issuePage.filter,UI.issuePage.offset,true)
 if(view!=='batch'&&view!=='task')return
 const data=await call('detail',{id:current.id})
 if(UI.seed!==seed)return
 UI.current=data
 if(view==='batch'&&$('#stats')){
  $('#stats').innerHTML=batchStats(data)
  if($('#reportStrip'))$('#reportStrip').innerHTML=statusReport(data)
  refreshItems()
 }else if(view==='task'&&task){
  const next=await call('task',{id:task.id})
  if(UI.seed!==seed||task.id!==UI.task?.id)return
  const was=UI.task,body=$('#body'),y=body.scrollTop,tail=body.scrollHeight-y-body.clientHeight<65
  const opened=$$('#body details').map((d,i)=>d.open?i:-1)
  const extra=UI.history.filter(r=>r.seq<(next.messages[0]?.seq||0))
  next.messages=[...extra,...next.messages];UI.task=next
  if(next.state!=='running'||next.step!==was.step)UI.streams.delete(task.id)
  content(taskHtml(next,data))
  $$('#body details').forEach((d,i)=>{if(opened.includes(i))d.open=true})
  if(next.state!==was.state)taskFoot()
  body.scrollTop=tail?body.scrollHeight:y
 }
}
