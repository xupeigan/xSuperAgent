'use strict'
const decisionNames={issues:'待处理',blocked:'待决定',verify:'待核实',failed:'失败',paused:'暂停'}
function attentionHint(){
 const {attention:n=0,paused=0,verify=0,blocked=0,failed=0}=UI.boot.overview||{}
 if(!n&&!paused)return ''
 const text=n?[verify?'核对 '+verify+' 项操作':'',blocked?'补充 '+blocked+' 项信息':'',failed?'检查 '+failed+' 项失败':''].filter(Boolean).join(' · '):'打开清单，选择要继续的任务'
 return `<button class="desk-call ${n?'warn':''}" type="button" data-go="attention:${n?'issues':'paused'}"><span class="round">${icon(n?'inbox':'clock',19)}</span><div class="fill"><strong>${n?n+' 项等你处理':paused+' 项已暂停'}</strong><div class="hint truncate">${esc(text)}</div></div>${icon('next',16)}</button>`
}
async function inboxList(filter='issues',skip=0,quiet=false){
 const seed=UI.seed,request=UI.issueRequest=(UI.issueRequest||0)+1
 const data=await call('attention',{filter,skip})
 if(seed!==UI.seed||request!==UI.issueRequest)return
 UI.boot.overview=data.overview;UI.issuePage=data
 if(!data.rows.length&&skip>0)return inboxList(filter,Math.max(0,skip-40),quiet)
 if(quiet&&UI.view==='attention')render(true)
 else nav('attention')
}
on.attention=filter=>inboxList(filter||'issues',0)
on.deskBack=()=>inboxList(UI.issuePage?.filter,UI.issuePage?.offset)
on.moreIssues=direction=>inboxList(UI.issuePage.filter,UI.issuePage.offset+Number(direction)*40)
on.issue=async id=>{
 const item=UI.issuePage.rows.find(x=>x.id===id)
 if(!item)return
 const seed=UI.seed
 const [b,t]=await Promise.all([call('detail',{id:item.batch}),call('task',{id})])
 if(seed!==UI.seed)return
 UI.current=b;UI.task=t;UI.pick.clear();UI.command='';UI.requestId='';UI.reply='';UI.search='';UI.filter='all'
 UI.batchY=0;UI.itemPage=0;UI.history=[];UI.exhausted=0;UI.fromDesk=true;UI.fromReport=false;UI.fromFind=false;UI.findBatchId=''
 nav('task')
}
on.issueBatch=async()=>{UI.fromDesk=false;await on.batch(UI.current.id)}
on.replyNext=async()=>{
 const prev=UI.task.id
 if(!await on.reply())return
 await inboxList(UI.issuePage.filter,UI.issuePage.offset)
 const next=UI.issuePage.rows.find(t=>t.id!==prev)
 if(next&&UI.view==='attention')await on.issue(next.id)
}
views.attention=()=>{
 const {overview:o,filter,offset,rows,more}=UI.issuePage
 const counts={...o,issues:o.attention}
 header('需要你处理')
 const entries=rows.map(t=>{
  const subtitle=decisionNames[t.state]||'待处理'
  const hint=t.state==='verify'?'请先核对操作回执':t.state==='failed'?'查看失败原因':t.state==='paused'?'检查后继续':'打开并补充信息'
  return `<button class="desk-entry rowpick" data-go="issue:${esc(t.id)}"><div class="fill">
   <div class="row between"><div class="truncate hint">${esc(t.batchTitle)}　·　#${t.n}</div>${pill(subtitle,t.state)}</div>
   <h3 class="break">${esc(t.title)}</h3>
   <p class="hint break">${esc(short(t.note||hint,170))}</p>
   <div class="row between mt smalltext"><span class="muted truncate">${esc(t.modelLabel)}</span><span class="blue row tight">${hint}${icon('next',13)}</span></div></div></button>`
 }).join('')
 content(`<div class="page narrow stack"><div class="col">
 <h1>${filter==='paused'?'接着上次的工作':o.attention?o.attention+' 项等你处理':'当前没有待处理事项'}</h1>
 <div class="hint">跨批次查看。待核实的操作请先对照回执，其余工作会继续进行。</div>
 <div class="row wrap tight">${Object.entries(decisionNames).map(([k,v])=>btn('attention:'+k,v+' '+(counts[k]||0),'',filter===k?'tint small':'outline small')).join('')}</div></div>
 <div class="divided">${entries||'<div class="empty">'+icon('tick',23)+'<h3>这里已经处理完了</h3></div>'}</div>
 <div class="row between">${offset?btn('moreIssues:-1','上一页','back','outline small'):'<span></span>'}${more?btn('moreIssues:1','下一页','next','outline small'):''}</div></div>`)
 foot()
}
async function commandDialog(text){
 const b=UI.current
 const p=await call('command',{id:b.id,text})
 const caution=p.plan.some(r=>r.action==='cancel')
 const changes=p.plan.some(r=>['scope','reply','retry','resume'].includes(r.action))
 const rows=p.plan.map(row=>{
  const title=({scope:'改为新要求',reply:'补充并继续'})[row.action]||actionsList[row.action][0]
  return `<div class="col"><div class="row">${pill(title,caution?'amber':'blue')}<b>${row.numbers.length} 项</b></div>${row.text?'<div class="pre break">'+esc(row.text)+'</div>':''}
   ${row.numbers.length?'<div class="smalltext pre scroller soft">'+esc(row.numbers.map(n=>'#'+n+'　'+b.items[n-1].title).join('\n'))+'</div>':''}
   ${row.skipped.length?'<p class="hint">状态不适用或已暂停，跳过 #'+row.skipped.join('、')+'</p>':''}</div>`
 }).join('')
 const confirmed=await modal('确认调整 · '+p.numbers.length+' 项',`<p class="hint pre">${esc(text)}</p>${rows}${notice(changes?'继续、重试或修改要求会沿用现有授权。调整不会扩大范围，已完成的修改不会撤销。':'仅调整所列任务。已发生的操作不会撤销。',changes||caution?'amber':'')}`,{ok:'确认调整',danger:caution})
 if(!confirmed)return
 const res=await call('applyCommand',{id:b.id,text,version:p.version,requestId:UI.requestId})
 UI.requestId='';UI.pick.clear();UI.command='';if($('#command'))$('#command').value=''
 toast('已调整 '+res.changed+' 项'+(res.skipped?'，跳过 '+res.skipped+' 项':''))
 await reloadView()
}
