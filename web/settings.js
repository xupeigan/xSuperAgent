'use strict'
on.settings=async()=>{
 const prev=UI.view
 if(prev==='home')updateGoal()
 if(prev==='preview')keepPreview()
 if(!['settings','model','diagnosis'].includes(prev))UI.settingsBack=prev
 await loadBoot();nav('settings')
}
on.addModel=()=>{
 if(UI.view==='home')UI.settingsBack='home'
 UI.config={label:'',protocol:'openai',model:'',endpoint:'',context:65536,maxTokens:4096,timeout:180}
 nav('model')
}
on.editModel=id=>{UI.config={...UI.boot.models.find(m=>m.id===id)};nav('model')}
on.leaveSettings=async()=>{
 const prev=UI.settingsBack
 if(!prev||prev==='home')return on.home()
 nav(prev);await reloadView()
}
views.settings=()=>{
 const b=UI.boot
 header('模型与设置','leaveSettings')
 content(`<div class="page narrow stack">
 <section data-parts="models">
 <div class="between mb"><h2>模型</h2>${btn('addModel','添加模型','plus','primary small')}</div>
 <p class="hint mb">普通会话与 Super Agent共用这里的模型。使用你获准连接的服务地址。保存变更会重新加载原版窗口。</p>
 ${b.models.length?'<div class="box divided" style="padding:2px 5px">'+b.models.map((m,i)=>`<button data-go="editModel:${m.id}" class="rowpick"><div class="round">${icon('link',19)}</div><div class="fill"><div class="truncate"><b>${esc(m.label)}</b></div><div class="hint truncate">${m.protocol==='openai'?'OpenAI':'Anthropic'}　·　${esc(m.model)}</div></div>${!i?pill('默认','blue'):''}${icon('next',14)}</button>`).join('')+'</div>':notice('首次接入请先添加模型。离线演示只使用固定样例。')}
 ${b.models.length?`<div class="box mt col">
 <div class="between"><b>额度用尽后自动切换</b>${pill(b.models.some(m=>m.fallback)?'已配置':'未启用',b.models.some(m=>m.fallback)?'blue':'')}</div>
 <p class="hint">普通会话和后台任务共用。可在 OpenAI Chat 和 Anthropic Messages 之间切换。普通限流、网络错误或已开始输出时不切换。</p>
 ${b.models.map(m=>`<div class="between"><span class="fill break smalltext">${esc(m.label)} → ${esc(b.models.find(x=>x.id===m.fallback)?.label||'不切换')}</span>${btn('fallback:'+m.id,'设置备用','','small outline')}</div>`).join('')}
 </div>`:''}
 </section><hr>
 <section class="col" data-parts="performance">
 <div class="between"><h2>后台任务</h2><span id="capValue">${pill(capacityLabel(b.capacity),b.capacity.active?'blue':'')}</span></div>
 ${dropdown('同时执行的任务数','concurrency',Array.from({length:6},(_,i)=>[i+1,(i+1)+' 项'+(i===1?' · 建议起点':'')]),b.capacity.limit)}
 <p class="hint">多个批次轮流使用空位，同批内优先处理你指定的项。调整并发数不终止已有会话。内存紧张或遇到模型限流时暂缓新任务。</p>
 <div>${checkbox('reminders','最小化或留在托盘时，用 Windows 提醒我',!!b.reminders)}</div>
 <p class="hint">整批任务完成或需要处理时合并提醒。通知不含项目名、标题和正文。系统设置可能会阻止显示。</p>
 <div class="row wrap">${btn('demo','运行离线演示','play','outline small')}${btn('help','使用说明','help','outline small')}</div>
 </section><hr>
 ${native?`<section class="col" data-parts="performance">
 <h2>长会话显示</h2>
 ${checkbox('trimView','优先渲染阅读位置附近的回复',b.historyPolicy.windowed)}
 ${checkbox('trimIdle','回到最新消息并空闲后收起早期记录',b.historyPolicy.trim)}
 <p class="hint">长记录回到底部并空闲约 1 分钟后，原版会话只显示近期消息。内存紧张时提前。向上滚动可重新查看，磁盘记录不变。阅读中段、正在回复或草稿非空时保留当前范围。完全空闲时会提示网页组件少保留缓存，重新操作即恢复。</p>
 </section><hr>`:''}
 <section class="col" data-parts="super">
 <h2>模板</h2>
 <p class="hint">保留工作要求，下一次仍需单独确认授权。模板只存在当前用户的本机目录。</p>
 ${b.templates.map((t,i)=>`<div class="row between"><span class="truncate">${esc(t.title)}</span>${btn('forget:'+i,'移出模板','','small muted')}</div>`).join('')}
 <div>${btn('newTemplate','新建模板','plus','outline small')}</div>
 </section><hr>
 <section class="col" data-parts="data diagnostics">
 <h2>数据与诊断</h2>
 <div class="soft smalltext break">${esc(b.data)}</div>
 <p class="hint">个人会话、任务、备份和报告可能含内部资料。更新请完全退出并先备份个人目录。不要将该目录随程序发给他人。</p>
 <div class="row wrap">${native?btn('openData','打开数据目录','folder','outline small'):btn('copyData','复制目录','copy','outline small')}</div>
 ${healthSettings()}
 </section><hr>
 <section class="col" data-parts="diagnostics"><div class="between"><h2>运行环境</h2>${pill(b.starting?'加载中':b.ready?'运行正常':'服务未连接',b.ready?'done':'amber')}</div>
 <p class="muted smalltext">Super Agent ${esc(b.version)}　·　${esc(b.engineName)}</p>
 <p class="hint">委派授权与普通会话相互独立。请只打开受信项目。原版模型请求通过本应用配置的接口转发。原版的电脑控制默认关闭。</p>
 <div class="row wrap">${btn('restart','重载原版服务','refresh','outline small')}${native?btn('licenses','开源许可','file','outline small')+btn('miniLicenses','桌面组件许可','file','outline small'):''}</div>
 </section></div>`)
 foot()
}
on.fallback=async id=>{
 const list=UI.boot.models,m=list.find(x=>x.id===id)
 const others=list.filter(x=>x.id!==m.id&&x.context>=m.context&&x.maxTokens>=m.maxTokens&&(!m.reasoning||x.reasoning))
 const result=await modal('为 '+m.label+' 设置备用模型',`
 <div class="col">
 ${dropdown('备用模型','fallbackId',[['','不自动切换'],...others.map(x=>[x.id,x.label+' · '+(x.protocol==='openai'?'OpenAI':'Anthropic')])],m.fallback||'')}
 ${!others.length?notice('请先添加上下文和输出容量不低于主模型的配置。主模型启用推理时，备用也需要启用。','amber'):''}
 <div class="soft break smalltext" id="fallbackTarget"></div>
 <p class="hint">只有收到明确的余额或额度耗尽提示才转发。5 分钟内的新请求优先使用备用模型，随后恢复尝试主模型。每个请求最多切换一次。备用配置用自己的凭据。跨协议会用备用接口重新组织对话和工具记录。</p>
 ${checkbox('fallbackGrant','我同意把原请求内容（包括可能包含的项目文件和对话）发送给所选备用服务。',false)}
 </div>`,{ok:'保存切换规则',init:()=>{
   const update=()=>{
    const x=others.find(x=>x.id===qv('fallbackId'))
    $('#fallbackTarget').textContent=x?x.model+' · '+x.endpoint:'不将请求交给其他模型'
    $('#fallbackGrant').checked=false
    $('#fallbackGrant').closest('label').hidden=!x
   }
   const clear=()=>{$('#modal-err').hidden=true}
   $('#fallbackGrant').addEventListener('change',clear)
   $('#fallbackId').addEventListener('change',()=>{clear();update()});update()
 },collect:()=>{
    const target=qv('fallbackId')
    must(!target||qc('fallbackGrant'),'请核对备用服务地址并确认允许转发。')
    return {source:id,target,confirmed:qc('fallbackGrant')}
 }})
 if(!result)return
 UI.boot.models=(await call('routeModel',result)).models
 render(true);toast(result.target?'已保存备用模型，无需重载当前窗口。':'已关闭此模型的自动切换。')
}
on.openData=()=>host('data')
on.licenses=()=>host('licenses')
on.miniLicenses=()=>host('miniLicenses')
on.copyData=()=>copy(UI.boot.data)
on.restart=async(_,button)=>{
 if(!await confirmAction('重新加载原版服务','原版页面将刷新，请先确认所有原版会话已经完成，未发送的内容可能丢失。','重新加载'))return
 busy(button,true,'重新连接…')
 try{await call('restart');await on.settings()}finally{busy(button,false)}
}
on.forget=async index=>{
 const title=UI.boot.templates[+index].title
 if(await confirmAction('移出模板',title+' 将从个人模板中移出。已有任务不受影响。','移出')){
  UI.boot.templates=await call('forgetTemplate',{title});render(true)
 }
}
on.newTemplate=async()=>{
 const result=await modal('新建工作模板',field('名称','tplName','','例如 排查支付问题')+'<label><span>要求</span>'+area('tplBody',UI.draft?.goal||'','写下可复用的工作目标与完成标准',6)+'</label>',{ok:'保存',collect:()=>({title:must(qv('tplName').trim(),'请输入名称。'),goal:must(qv('tplBody').trim(),'请输入要求。')})})
 if(result){UI.boot.templates=await call('template',result);render(true);toast('模板已保存')}
}
views.model=()=>{
 const m=UI.config,exists=!!m.id
 header(exists?'编辑内网模型':'添加内网模型','settings')
 content(`<div class="page narrow stack">
 <div class="col">
 ${field('显示名称','modelLabel',m.label,'例如 研发 GLM 或 DeepSeek 复核','maxlength="50"')}
 ${dropdown('接口协议','protocol',[['openai','OpenAI Chat Completions'],['anthropic','Anthropic Messages']],m.protocol)}
 ${field('模型 ID','modelId',m.model,'按公司网关的模型 ID 填写','maxlength="130" spellcheck="false"')}
 ${field('服务地址','endpoint',m.endpoint,'https://模型网关/v1','type="url" spellcheck="false" maxlength="1500"')}
 <p id="endpointHint" class="hint"></p>
 <div id="httpHint"></div>
 ${field('API 密钥','secret','',m.hasKey?'已保存，留空保持原密钥':'无需凭据的服务可留空','type="password" maxlength="8100" spellcheck="false"')}
 ${m.hasKey?checkbox('clearSecret','移除原密钥，不随请求发送凭据',false):''}
 <p class="hint">密钥通过当前 Windows 账号保护，不写进任务记录或诊断包。请勿把密钥粘到聊天输入框中。</p>
 ${checkbox('primary','用作新任务的默认模型',(!exists&&!UI.boot.models.length)||UI.boot.models[0]?.id===m.id)}
 <details class="box"><summary>容量与超时</summary><div class="grid">
 ${field('上下文窗口','context',m.context,'','type="number" min="4096" max="1048576"')}
 ${field('单次输出上限','maxTokens',m.maxTokens,'','type="number" min="256" max="65536"')}
 ${field('超时秒数','timeout',m.timeout,'','type="number" min="15" max="1800"')}
 </div><div class="mt">${checkbox('reasoning','声明模型支持推理（需网关兼容）',m.reasoning)}</div></details>
 ${exists?`<div class="soft"><div class="between row"><b class="smalltext">验证已保存的模型</b>${btn('toolCheck','测试工具调用','tick','small outline')}</div><p class="hint">使用当前已保存的配置模拟工具往返，两次模型请求。不会访问项目。刚修改的配置需先保存。</p></div>`:''}
 <div id="checkResult" role="status"></div>
 <p class="hint">连接测试会向该地址发送一条简短的测试请求，不含工作区文件和会话内容。</p>
 ${exists?'<div>'+btn('removeModel','移除此模型','','small danger')+'</div>':''}
 </div></div>`)
 foot(`<div class="between">${btn('checkModel','测试连接','link','outline')}${btn('saveModel','保存并应用','tick','primary')}</div>`)
 updateUrl()
}
function updateUrl(){
 const v=qv('endpoint').trim(),proto=qv('protocol')
 const suffix=proto==='openai'?'/chat/completions':'/messages'
 let hint='可以填完整接口地址，或以 /v1 结束的基础地址。'
 try{
  const u=new URL(v);let path=u.pathname.replace(/\/+$/,'')||'/v1'
  if(!path.endsWith(suffix)){if(proto==='anthropic'&&!path.endsWith('/v1'))path+='/v1';path+=suffix}
  hint='请求路径　'+u.origin+path
 }catch{}
 $('#endpointHint').textContent=hint
 $('#httpHint').innerHTML=/^http:\/\//i.test(v)?notice('此地址使用明文 HTTP。仅在公司允许且网络可信时使用。','amber','alert'):''
}
function readModel(){
 return {id:UI.config.id,label:qv('modelLabel').trim(),model:must(qv('modelId').trim(),'请填写模型 ID。'),
 endpoint:must(qv('endpoint').trim(),'请填写服务地址。'),protocol:qv('protocol'),secret:qv('secret').trim(),clearSecret:qc('clearSecret'),
 primary:qc('primary'),reasoning:qc('reasoning'),context:+qv('context'),maxTokens:+qv('maxTokens'),timeout:+qv('timeout')}
}
on.toolCheck=async(_,button)=>{
 const m=UI.boot.models.find(m=>m.id===UI.config.id)
 must(m,'请先保存模型配置。')
 const v=readModel()
 must(v.endpoint===m.endpoint&&v.model===m.model&&v.protocol===m.protocol&&!v.secret&&!v.clearSecret,'请先保存修改后的配置，再进行工具测试。')
 busy(button,true,'验证中…')
 const el=$('#checkResult')
 try{
  const r=await call('toolCheck',{id:m.id,confirmed:true})
  el.innerHTML=notice('工具调用和结果回传均成功，两次请求用时 '+r.ms+' 毫秒。','ok','tick')
 }catch(e){el.innerHTML=notice(e.message,'error','alert')}
 finally{busy(button,false);el.scrollIntoView({block:'nearest'})}
}
on.checkModel=async(_,button)=>{
 const model=readModel()
 busy(button,true,'测试中…')
 const el=$('#checkResult')
 el.innerHTML=notice('正在验证连接，请稍候。')
 try{
  const r=await call('checkModel',{model})
  el.innerHTML=r.stream?notice('已收到流式回复，用时 '+r.ms+' 毫秒。工具调用需另测。','ok','tick'):notice('模型已响应，但未检测到流式数据。请核对网关流式兼容性。','amber')
 }catch(e){el.innerHTML=notice(e.message,'error','alert')}
 finally{busy(button,false);el.scrollIntoView({block:'nearest'})}
}
async function changeConfig(op,button,model){
 if(!await confirmAction(op==='removeModel'?'移除当前模型？':'保存后重载原版窗口？','请确认原版聊天已结束当前回答。重载会中断未完成的原版操作，已保存记录会保留。','确认重载'))return
 busy(button,true,'正在重载…')
 try{
  const result=await call(op,{model,id:model.id,confirm:true})
  UI.boot.models=result.models;UI.boot.ready=result.ready
  if(UI.draft&&!result.models.some(m=>m.id===UI.draft.model))UI.draft.model=result.models[0]?.id||''
  if(UI.draft&&!result.models.some(m=>m.id===UI.draft.reviewer))UI.draft.reviewer=result.models[1]?.id||result.models[0]?.id||''
  toast(result.ready?'模型配置已生效':'配置已保存，服务未能重新启动',!result.ready)
  if(UI.view!=='model')return
  if(UI.mounted||UI.section==='models'){nav('settings');return}
  if(op==='saveModel'&&UI.settingsBack==='home')await on.home()
  else if(op==='saveModel'&&UI.settingsBack==='preview')await on.leaveSettings()
  else await on.settings()
 }finally{busy(button,false)}
}
on.saveModel=(_,b)=>changeConfig('saveModel',b,readModel())
on.removeModel=(_,b)=>changeConfig('removeModel',b,UI.config)
on.diagnosis=()=>inspectDiagnostics()
views.diagnosis=()=>{
 header('诊断记录','settings')
 const d=UI.diag
 const names={...healthLabels,window_shutdown:'退出窗口',web_error:'页面异常',ui_failure:'界面异常',toolbar_ready:'窗口就绪',panel_ready:'面板可用',chat_ready:'聊天区可输入',memory_engine:'原版服务内存',chat_activity:'原版会话执行',bootstrap_prepare:'准备运行组件',bootstrap_upgrade:'复用组件升级',bootstrap_cached:'复用已缓存组件',brief_done:'完成汇总',brief_issue:'汇总未完成',version_backup:'升级前备份',app_start:'启动面板',app_stop:'退出面板',host_start:'启动原版',host_ready:'原版就绪',host_stop:'原版退出',host_issue:'原版启动失败',host_fault:'原版意外退出',task_start:'任务开始',task_done:'任务结束',task_issue:'任务待检查',model_headers:'收到模型响应头',model_done:'模型返回',model_retry:'重试模型请求',request_error:'操作未完成',first_chunk:'首段回复',gateway_ok:'接口完成',gateway_error:'模型接口异常',gateway_cancel:'请求取消',batch_created:'委派完成登记',task_control:'调整任务',memory_parent:'任务服务内存',panel_latency:'面板等待',progress_error:'进度文件写入异常',settings_saved:'模型设置已保存',recovered:'恢复未完成任务',demo:'离线样例'}
 content(`<div class="page narrow col">
 <div class="between"><h2>${d.clip?'问题附近':'诊断快照'}</h2><div class="row">${d.clip?btn('diagnosis','看全部','','small outline'):''}${btn('diagRefresh','刷新','refresh','small outline')}</div></div>
 ${incidents(d)}
 ${trend(d.samples||[])}
 ${notice('本机保留 2,400 条技术事件、1,440 次采样与 64 个标记。导出前可预览，不包含请求正文、进程路径或凭据。')}
 <div class="between"><b>${d.entries.length} 条技术事件</b></div>
 <div class="divided">${d.entries.slice(0,180).map(x=>`<div style="padding:10px 0"><div class="between"><b class="smalltext">${esc(names[x.event]||x.event)}</b><span class="hint">${precise(x.time)}</span></div><p class="mono muted">${esc(Object.entries(x).filter(([k])=>!['time','event'].includes(k)).map(([k,v])=>k+' '+v).join('　'))}</p></div>`).join('')}</div>
 <div class="hint">事件列表显示最近 180 条。导出与当前快照的完整预览一致。</div></div>`)
 foot(`<div class="between">${btn('diagPreview','完整预览','eye','outline')}${btn('diagExport',d.clip?'导出片段':'导出诊断','download','primary')}</div>`)
}
on.diagPreview=()=>modal('诊断包预览',area('diagView',JSON.stringify(UI.diag,null,2),'',16,'readonly'),{ok:'关闭',cancel:''})
on.diagExport=()=>exportReport('diag')
