'use strict'
function auditOptions(d){
 const discussion=d.mode==='discuss'
 return `<div class="box col" id="delivery">
 <div class="between"><h3>交付时再做什么</h3>${pill('可选')}</div>
 ${!discussion?`${checkbox('auditOn','指定条目交给另一轮独立复核',!!d.auditOn)}
 <div class="col" id="auditOptions"${d.auditOn?'':' hidden'}>
 ${dropdown('复核模型','auditor',models(),d.auditor||d.reviewer)}
 ${field('复核哪些序号','auditNumbers',d.auditNumbers??'全部','例如 5,9 或 全部','maxlength="1800"')}
 ${area('auditGoal',d.auditGoal||'','复核时重点查什么，例如结论是否有对应的日志或代码行号',2,'maxlength="1600"')}
 <div id="auditNote"></div><p class="hint">每个选中条目完成后多调用一次。复核模型只收到该项目标、条目材料、候选结论和回执，不能读写项目。未通过时只暂停这项。</p>
 </div>`:''}
 ${checkbox('autoBrief','全批完成后自动汇总一次，标明任务编号',!!d.autoBrief)}
 <p class="hint">汇总由主模型只读完成，多调用一次。未勾选时仍有本地统计，可随时追问。</p>
 </div>`
}
function auditDisplay(){
 const el=$('#auditOptions')
 if(!el)return
 el.hidden=!qc('auditOn')
 const [a,b]=[qv('owner'),qv('auditor')].map(id=>UI.boot.models.find(m=>m.id===id))
 $('#auditNote').innerHTML=a&&b&&(a.id===b.id||a.endpoint===b.endpoint&&a.model===b.model)?notice('这是同一模型的两次独立调用。','amber'):''
}
function keepDelivery(d){
 if(!$('#delivery'))return
 d.auditOn=qc('auditOn');d.auditor=qv('auditor');d.auditNumbers=qv('auditNumbers');d.auditGoal=qv('auditGoal')
 d.autoBrief=qc('autoBrief')
}
function statusReport(b){
 const state=b.briefState||{}
 return `<button class="report-strip" data-go="report"><span class="round">${icon('file',17)}</span><span class="fill">
 <b>${state.running?'正在汇总':state.issue?'汇总需要处理':b.hasBrief?'查看汇总与追问':b.mode==='demo'?'工作小结':'汇总与追问'}</b>
 <span class="hint truncate">${state.running?'可以离开页面，其他任务继续运行':state.issue?esc(short(state.issue,86)):b.mode==='demo'?'仅查看离线样例统计':b.autoBrief&&!b.briefAttempted?'全部完成时自动汇总':'查看证据，合并相似问题，按编号追溯'}</span></span>${icon('next',16)}</button>`
}
function batchProof(t){
 const labels={tested:'有测试回执',stale:'需重新测试',written:'写入已核对',read:'已读取文件',answer:'分析答复',discuss:'讨论结果',demo:'固定样例'}
 return t.state==='done'?pill(labels[t.evidence]||'已完成',t.evidence==='tested'?'done':t.evidence==='stale'?'amber':'blue'):status(t.state)
}
function selectOrder(records,scope){
 return scope?.length?records.filter(r=>scope.includes(r.n)):records
}
function reportRefs(result){
 const warn=result.invalid?.length?'存在范围外的引用 #'+result.invalid.join('、')+'。请先核实这条回答。':!result.refs?.length?'模型没有给出可定位的序号，请对照下方清单。':'编号只定位到任务，结论请对照原始证据。'
 return `<div class="row wrap tight">${(result.refs||[]).map(n=>btn('reportItem:'+n,'#'+n,'','small tint')).join('')}</div><p class="hint ${result.invalid?.length?'danger':''}">${esc(warn)}</p>`
}
function reportText(r){
 const scope=r.numbers.length===UI.current.total?'全部 '+r.numbers.length+' 项':'仅 #'+short(r.numbers.join('、'),120)
 return `<div class="message answer col"><div class="between wrap"><strong>${esc(r.modelLabel)} · ${esc(scope)}</strong><span class="hint">${dateTime(r.finished)}</span></div>
 ${r.stale?notice('任务有新进展。以下为当时的答复，请根据最新情况再问。','amber'):''}
 ${r.shortened||r.compact?notice((r.compact?'本次使用精简清单。':'')+(r.shortened?r.shortened+' 项结论按容量节选。':'')+'可选择少量条目深入追问。'):''}
 <p class="smalltext muted pre">${esc(r.question)}</p>
 <div id="report-${r.seq}">${md(r.answer)}</div>${reportRefs(r)}
 <div class="end row">${btn('copy:report-'+r.seq,'复制回答','copy','small muted')}</div>
 </div>`
}
function reportContents(){
 const r=UI.report,b=UI.current,subset=selectOrder(r.rows,UI.reportScope)
 const other=r.past?.slice(1)||[]
 return `<div class="col"><div class="between"><span class="hint truncate">${esc(b.title)}</span>${btn('saveMarkdown','导出报告','download','small outline')}</div>
 <h1>${r.counts.done||0} / ${b.total} 项已完成</h1>
 <p class="muted smalltext">${esc(r.text.split('　·　').slice(1).join('　·　')||'本地统计不额外调用模型。')}</p>
 <div class="track"><span class="done" style="width:${100*(r.counts.done||0)/b.total}%"></span><span class="issue" style="width:${100*r.issues/b.total}%"></span></div>
 ${r.state.running?`<div class="soft between gap"><span class="blue">正在汇总 · ${esc(b.modelLabel)}</span>${btn('cancelReport','停止','stop','small outline')}</div>`:''}
 ${r.state.issue?notice(r.state.issue,'amber'):''}</div>
 ${r.past?.length?reportText(r.past[0]):''}
 ${other.length?`<details><summary>更早的汇总与回答 · ${other.length}</summary>${other.map(x=>`<details class="mt"><summary>${dateTime(x.finished)}　${esc(short(x.question,42))}</summary>${reportText(x)}</details>`).join('')}</details>`:''}
 <div><div class="between mb"><h2>${UI.reportScope?.length?'已选任务':'逐项核对'}</h2><span class="hint">${subset.length} 项 · 优先显示未解决部分</span></div>
 <div class="divided">${subset.map(t=>`<button class="report-row rowpick" data-go="reportItem:${t.n}"><span class="num">#${t.n}</span><div class="fill"><div class="between row"><h3 class="break fill">${esc(t.title)}</h3>${batchProof(t)}</div>
 <div class="hint truncate">${esc([t.ref,t.source,t.proof].filter(Boolean).join(' · '))}</div>
 ${t.text?'<span class="bodytext">'+esc(short(t.text,180))+'</span>':''}</div>${icon('next',14)}</button>`).join('')}</div></div>`
}
const reportSuggestions=['汇总结果','合并同类问题','只看缺口']
const questionExamples=['','请找出可能属于同一根因或相互关联的条目，给出引用、支持与反对依据和建议处理顺序。','哪些结论还缺证据，哪些操作需要我决定？按优先次序列出编号和最小下一步。']
function reportFoot(){
 const r=UI.report,b=UI.current
 if(b.mode==='demo'||b.archived){foot();return}
 const scope=UI.reportScope?.length?'只问 #'+short(UI.reportScope.join('、'),65):'询问整批'
 foot(`<div class="col"><div class="row tight wrap">${reportSuggestions.map((n,i)=>btn('presetQuestion:'+i,n,'','small muted')).join('')}</div>
 <div class="submit"><textarea rows="2" maxlength="2400" id="reportQuestion" placeholder="有哪些共同根因？留空生成汇总" aria-label="整批追问">${esc(UI.reportQuestion||'')}</textarea>${btn('submitReport','询问','send','primary',disabled(r.state.running))}</div>
 <span class="hint">${esc(scope)} · ${esc(b.modelLabel)} 只读分析结论、进度与回执，不执行项目操作。</span></div>`)
}
views.report=()=>{
 header('工作小结','batchBack')
 content(`<div class="page narrow stack" id="reportContent">${reportContents()}</div>`)
 reportFoot()
}
async function openReport(numbers,back=false){
 const id=UI.current.id,data=await call('summary',{id})
 if(UI.current?.id!==id)return
 UI.report=data;UI.fromFind=false;UI.fromReport=false;UI.fromDesk=false;UI.task=null
 if(!back){UI.reportScope=numbers;UI.reportQuestion='';UI.batchY=$('#body').scrollTop}
 nav('report')
 if(back)$('#body').scrollTop=UI.reportY||0
}
on.report=()=>openReport([])
on.reportChosen=()=>openReport([...UI.pick])
on.askItem=()=>openReport([UI.task.n])
on.reportBack=()=>openReport(null,true)
on.reportItem=async n=>{
 const id=UI.current.id+'-'+n
 UI.reportQuestion=qv('reportQuestion')
 UI.reportY=$('#body').scrollTop;UI.fromReport=true;UI.fromDesk=false
 await on.task(id)
}
on.presetQuestion=n=>{
 UI.reportQuestion=questionExamples[+n]||UI.report.question
 $('#reportQuestion').value=UI.reportQuestion;$('#reportQuestion').focus()
}
on.submitReport=async(_,button)=>{
 const b=UI.current
 busy(button,true,'请稍候')
 try{
  await call('summarize',{id:b.id,numbers:UI.reportScope,question:qv('reportQuestion').trim(),signature:UI.report.signature,confirmed:true})
  if(UI.view!=='report'||b.id!==UI.current?.id)return
  UI.reportQuestion='';$('#reportQuestion').value=''
  await refreshReport()
  $('#body').scrollTop=0
 }finally{if(button.isConnected)busy(button,false)}
}
on.cancelReport=async()=>{await call('stopSummary',{id:UI.current.id});await refreshReport()}
async function refreshReport(){
 const rev=UI.seed
 const info=await call('summary',{id:UI.current.id})
 if(rev!==UI.seed||UI.view!=='report')return
 const updated=UI.report.state.running!==info.state.running||UI.report.last?.id!==info.last?.id
 const y=$('#body').scrollTop
 UI.report=info
 const opened=$$('#reportContent details').map(d=>d.open)
 $('#reportContent').innerHTML=reportContents()
 $$('#reportContent details').forEach((d,i)=>{d.open=!!opened[i]})
 const send=$('[data-go="submitReport"]')
 if(send)send.disabled=!!info.state.running
 $('#body').scrollTop=updated?0:y
}
