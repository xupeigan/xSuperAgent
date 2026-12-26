'use strict'
const typesOfIssue={MANUAL:'现场标记',SLOW:'响应慢',MEMORY:'内存偏高',MODEL:'模型出错',CHAT:'会话异常',OTHER:'其他问题'}
const healthLabels={desktop_approval:'桌面等待确认',desktop_running:'桌面已授权一步',desktop_readback:'文字读回一致',desktop_sent:'已发送定向操作',desktop_stop:'用户接管',desktop_uncertain:'桌面结果未知',desktop_capture:'桌面本机预览',desktop_error:'桌面助手中断',desktop_expired:'桌面预览已过期',voice_total:'本机听写耗时',voice_recognition:'语音识别耗时',vision_response:'视觉回复耗时',local_port_retry:'重新申请本机网页端口',monitor_setting:'内存记录设置',issue_mark:'问题标记',monitor_error:'内存计数不可用',queue_capacity:'后台并发调整',quota_switch:'切换到备用模型',quota_exhausted:'额度用尽',gateway_quota:'无可用额度',routing_updated:'变更备用配置',history_window:'历史显示调整',history_trim:'空闲时收起已保存的历史',history_restore:'继续操作，恢复常规缓存',adapter_loaded:'会话扩展就绪',adapter_limited:'会话扩展不可用'}
const precise=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})
function capacityLabel(v){
 const reason=v.rateLimited?'网关限流':v.pressure==='low'?'内存紧张':v.pressure==='watch'?'优先前台':''
 return '运行 '+v.active+' · 可并发 '+v.effective+(reason?' · '+reason:'')
}
function memoryStatus(){
 const sample=UI.boot.memory
 if(!UI.boot.monitor)return '<span class="hint">未采集新的内存数据。低内存保护仍然有效。</span>'
 if(!sample)return '<span class="hint">等待独立窗口的第一次采样</span>'
 return `<span class="hint">${sample.complete?'工作台 '+sample.ws+' MiB':'采样不完整，未显示总数'}　·　系统可用 ${sample.available} MiB<br>${precise(sample.time)}</span>`
}
function healthSettings(){
 return `<div class="soft col">
 ${checkbox('monitor','记录工作台和子进程的内存占用',!!UI.boot.monitor)}
 <div id="memoryStatus">${memoryStatus()}</div>
 <p class="hint">只记录总量和分项数值。空闲时约 45 秒一次，工作时约 15 秒一次。标记后两分钟内改为每 5 秒一次。</p>
 <div class="row wrap">${btn('markNow','标记此刻','','outline small')}${btn('diagnosis','查看诊断','report','outline small')}</div>
 </div>`
}
function trend(samples){
 const rows=samples.filter(r=>r.complete).slice(0,100).reverse()
 if(!rows.length)return notice(samples.length?'部分进程暂时无法读取。只保留系统余量，不把残缺的采样当作完整占用。':'当前快照内还没有完整的内存采样。')
 const tip=rows.at(-1),max=Math.max(...rows.map(x=>x.ws)),height=Math.ceil(Math.max(256,max)/256)*256
 const t0=Date.parse(rows[0].time),t1=Date.parse(tip.time)
 const points=rows.map(s=>(2+296*(Date.parse(s.time)-t0)/Math.max(1,t1-t0)).toFixed(1)+','+(68-64*s.ws/height).toFixed(1)).join(' ')
 return `<div class="box col">
 <div class="between"><b>工作台 ${tip.ws} MiB</b>${pill('系统可用 '+tip.available+' MiB',tip.pressure==='low'?'amber':'blue')}</div>
 <p class="hint">${precise(tip.time)}　共 ${tip.measured} 个进程</p>
 ${rows.length>=2?`<svg role="img" aria-label="工作台专用工作集随时间变化，单位 MiB" viewBox="0 0 300 72" width="100%" style="max-height:123px"><path d="M2 4H298M2 36H298M2 68H298" stroke="currentColor" opacity=".14" fill="none"/><polyline fill="none" stroke="#4281e5" stroke-width="2" points="${points}"/></svg><p class="hint">最近 ${rows.length} 个完整样本，最高 ${max} MiB。纵轴 0 至 ${height} MiB。</p>`:''}
 <p class="smalltext">界面 ${tip.web}　引擎 ${tip.engine}　服务 ${tip.service}　窗口 ${tip.window}　${tip.desktop==null?'':'桌面助手 '+tip.desktop+'　'}其他 ${tip.other} MiB</p>
 <p class="hint">上图是专用工作集，分项分别取整。私有提交量 ${tip.commit} MiB，与工作集不能相加。</p>
 ${rows.length>=2?btn('compareMemory','比较两次采样','','small outline'):''}
 </div>`
}
on.compareMemory=async()=>{
 const samples=UI.diag.samples.filter(x=>x.complete)
 const choices=samples.map((x,i)=>[i,precise(x.time)+'　'+x.ws+' MiB'])
 await modal('比较两次完整采样',dropdown('较早的采样','firstPoint',choices,Math.min(10,samples.length-1))+dropdown('较晚的采样','lastPoint',choices,0)+'<div class="col" id="compareResults"></div>',{ok:'关闭',cancel:'',init:()=>{
  const update=()=>{
   const a=samples[+qv('firstPoint')],b=samples[+qv('lastPoint')]
   const metrics={ws:'工作台专用工作集',web:'网页界面',engine:'引擎',service:'任务服务',window:'窗口',desktop:'桌面助手',other:'其他进程',available:'系统可用',commit:'私有提交量'}
   $('#compareResults').innerHTML=Object.entries(metrics).map(([key,title])=>`<div class="between smalltext"><span>${title}</span><span>${a[key]} → ${b[key]}　${pill((b[key]>a[key]?'+':'')+(b[key]-a[key])+' MiB')}</span></div>`).join('')
  }
  for(const id of ['firstPoint','lastPoint'])$('#'+id).onchange=update
  update()
 }})
}
function incidents(d){
 const markers=d.markers||[]
 return `<div class="between"><b>问题标记</b>${btn('markNow','标记此刻','','outline small')}</div>
 ${d.clip?notice('已选标记前后各两分钟。快照截至 '+precise(d.clip.exportedThrough)+'。如需包含后续记录，请稍后刷新。'):''}
 ${markers.length?`<div class="box col">${markers.slice(0,5).map((x,i)=>`<div class="between"><span class="smalltext">${typesOfIssue[x.code]||'问题'}　${precise(x.time)}</span>${btn('issueClip:'+i,'只看附近','','small outline')}</div>`).join('')}${markers.length>5?btn('olderMarks','选择较早的标记','','small outline'):''}</div>`:'<p class="hint">遇到卡顿或错误时，可按 Ctrl + Shift + M 标记。导出前可以选取标记前后各两分钟的记录。</p>'}`
}
async function inspectDiagnostics(mark){
 const {preview,...data}=await call('diagnostic',{mark})
 UI.diag=data;UI.diagKey=preview;nav('diagnosis')
}
on.issueClip=i=>inspectDiagnostics(UI.diag.markers[+i].time)
on.olderMarks=async()=>{
 const m=await choose('选择问题标记',UI.diag.markers.map(x=>[x.time,precise(x.time)+'　'+typesOfIssue[x.code]]))
 if(m)await inspectDiagnostics(m)
}
on.diagRefresh=()=>inspectDiagnostics(UI.diag?.clip?.at)
on.markNow=async()=>{
 const code=await choose('标记现在遇到的问题',Object.entries(typesOfIssue))
 if(!code)return
 await call('mark',{code})
 if(UI.view==='diagnosis')await inspectDiagnostics()
}
async function toggleMonitor(el){
 const old=!!UI.boot.monitor
 el.disabled=true
 try{
  UI.boot.monitor=await call('monitor',{enabled:el.checked})
  UI.boot.memory=null
  const status=$('#memoryStatus');if(status)status.innerHTML=memoryStatus()
  toast(UI.boot.monitor?'已开启内存记录。':'已停止采样。已保存的记录仍可查看。')
 }catch(e){el.checked=old;throw e}finally{el.disabled=false}
}
