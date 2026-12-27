'use strict'
function policyHtml(p={},grant=false){
 const root=p.root||'',tests=p.tests||[]
 const targets=(field)=>grant?'':field==='write'?fieldFor('writeFor',p.writeNumbers):fieldFor('testFor',p.testNumbers)
 function fieldFor(id,v){return field('允许的任务序号',id,v||'','例如 5,9 或 全部','maxlength="1800"')}
 return `<div class="box col" id="policy"><div class="between"><h3 class="row">${icon('shield',18)}本批操作权限</h3><span class="pill" id="pLabel">仅使用给定材料</span></div>
 <div class="hint">授权只对面板中的任务生效。原版会话仍使用它自己的权限设置。</div>
 <div><span class="legend">项目或资料目录</span><div class="row"><input id="projectRoot" aria-label="项目目录" value="${esc(root)}" placeholder="留空则只用本次提供的材料">${native?btn('folder','选择','folder','outline'):''}</div></div>
 <div id="pOpts" class="col"${root?'':' hidden'}>
 ${field('允许读取的相对路径','reads',p.reads?.join('; ')||'.','使用分号分隔')}
 <p class="hint">点号代表整个项目。指定文件或子目录请填相对路径，例如 src; docs/需求.md。选定内容可能传给本批模型。</p>
 ${checkbox('requireRead','每项交付前必须实际读取项目文件，记录文件和读取位置',!!p.requireRead)}
 <p class="hint">需要文件依据时勾选。支持 UTF-8 文本、代码和只读的 XLSX、DOCX、PPTX。仅搜索文件名或收到模型答复时，该项会等你核实。读取记录不保证结论正确。</p>
 <hr>${checkbox('canWrite','允许修改或新建指定文本文件',!!p.write)}
 <div id="writeBox" class="col"${p.write?'':' hidden'}>${field('允许写入的相对路径','writes',p.writes?.join('; ')||'','例如 src/order; tests/order')}${targets('write')}
 <p class="hint">修改已有文件前先保留原文备份，写入时核对文件版本。不会授予删除、提交或推送权限。</p></div>
 <hr>${checkbox('canTest','允许运行指定的项目测试',!!tests.length)}
 <div id="testBox" class="col"${tests.length?'':' hidden'}>${Object.entries(UI.boot.presets).map(([k,v])=>checkbox('test-'+k,v,tests.includes(k),'class="preset"')).join('')}
 ${targets('test')}
  ${checkbox('requireTests','交付前必须通过全部已选测试，仅对允许测试的序号生效',!!p.requireTests)}
  <p class="hint">勾选后，如没有最后一次修改之后的成功回执，工作台会补跑缺少的测试。失败或没有找到测试时，会保留分析供你处理。</p>
 ${notice('测试会以当前 Windows 用户运行项目内的代码。代码本身可能访问网络、写文件或启动其他进程。只对可信项目授权。','amber','alert')}
 ${checkbox('trustProject','我已核对项目和测试脚本，同意运行以上命令',!!p.trusted)}</div>
 </div>
 <details><summary class="smalltext muted">单项执行预算</summary>${field('最多模型轮次，2 至 32','maxSteps',p.maxSteps||12,'','type="number" min="2" max="32"')}</details>
 </div>`
}
function setPolicyView(){
 if(!$('#policy'))return
 const has=!!qv('projectRoot').trim(),w=qc('canWrite'),t=qc('canTest')
 $('#pOpts').hidden=!has;$('#writeBox').hidden=!w;$('#testBox').hidden=!t
 $('#pLabel').textContent=!has?'仅给定材料':w&&t?'可修改、可测试':w?'允许修改':t?'读取和测试':'只读项目'
 $('#pLabel').className='pill '+(has&&(w||t)?'amber':'blue')
}
on.folder=()=>host('folder')
function numbers(raw,max){
 const cleaned=raw.trim()
 if(cleaned==='全部')return 'all'
 must(cleaned,'请明确允许操作的序号，例如 5,9 或输入“全部”。')
 const out=[]
 for(const v of cleaned.split(/[\s,，、;；]+/)){
  const nums=v.split(/[-~到至]/)
  if(!v)continue
  const a=Number(nums[0]),b=Number(nums[1]||nums[0])
  must(nums.length<=2&&Number.isInteger(a)&&Number.isInteger(b)&&a>0&&a<=b&&b<=max,'序号超出当前选中的任务范围。')
  for(let k=a;k<=b;k++)out.push(k)
 }
 must(out.length,'请填写有效的任务序号。')
 return [...new Set(out)]
}
function policyValue(count,validate=false,grant=false){
 const root=qv('projectRoot').trim(),paths=id=>qv(id).split(/[;；\n]/).map(s=>s.trim()).filter(Boolean)
 const write=!!root&&qc('canWrite'),test=!!root&&qc('canTest')
 const tests=test?$$('.preset:checked').map(n=>n.id.slice(5)):[]
 const p={root,reads:paths('reads'),requireRead:!!root&&qc('requireRead'),write,writes:write?paths('writes'):[],writeNumbers:qv('writeFor'),testNumbers:qv('testFor'),tests,requireTests:test&&qc('requireTests'),trusted:qc('trustProject'),maxSteps:Number(qv('maxSteps'))}
 if(validate){
  must(!root||p.reads.length,'请填写读取范围。')
  must(!write||p.writes.length,'请明确写入范围，例如 src 或具体文件。')
  must(!test||tests.length,'请勾选允许的测试。')
  must(!test||p.trusted,'请先确认测试脚本可信。')
  if(!grant&&write)p.writeFor=numbers(p.writeNumbers,count)
  if(!grant&&test)p.testFor=numbers(p.testNumbers,count)
  if(!grant&&(write||test)){
   const list=UI.draft.rows.filter(r=>r.use)
   for(const v of [p.writeFor,p.testFor].filter(Boolean))if(v!=='all')for(const i of v)must(list[i-1],'请检查任务序号。')
  }
 }
 return p
}
function policySummary(p){
 if(!p?.root)return '仅使用提供的材料，不读写本地项目'
 const fmt=v=>v==='all'?'全部':(v||[]).map(i=>'#'+i).join('、')
 return ['项目　'+p.root,'可读　'+p.reads.join('、')+(p.requireRead?'　· 必须提供读取记录':''),
  p.writes?.length?'可写　'+p.writes.join('、')+'　'+(p.writeFor?fmt(p.writeFor):'当前所选项'):'禁止写文件',
  p.tests?.length?(p.requireTests?'必须通过　':'允许测试　')+p.tests.map(k=>UI.boot.presets[k]).join('、')+'　'+(p.testFor?fmt(p.testFor):'当前所选项'):'禁止执行命令'].join('\n')
}
function keepPreview(){
 if(UI.view!=='preview')return
 const d=UI.draft
 d.goal=qv('reviewGoal',d.goal);d.title=qv('batchName',d.title);d.model=qv('owner',d.model)
 d.reviewer=qv('reviewer',d.reviewer);d.rounds=Number(qv('rounds',d.rounds))
 keepRoom(d);keepDelivery(d)
 if($('#policy'))d.policy=policyValue(d.rows.length)
}
function planData(){
 const d=UI.draft,search=String(d.rowSearch||'').trim().toLowerCase()
 let n=0
 const list=[]
 for(const [i,r] of d.rows.entries()){
  const serial=r.use?'#'+(++n):'—'
  if(!search||[r.title,r.body,r.ref,r.source,serial].join(' ').toLowerCase().includes(search))list.push({i,r,serial})
 }
 return pageSlice(list,'planPage',d)
}
function rowMarkup(data=planData()){
 if(!data.count)return '<div class="empty">没有符合条件的条目</div>'
 return data.part.map(({r,i,serial})=>{
  return `<div class="cell"><input type="checkbox" class="rowCheck" data-index="${i}" aria-label="保留第 ${i+1} 项"${checked(r.use)}>
   <span class="num">${serial}</span><button class="fill rowbtn" data-go="editRow:${i}">
   <div class="row wrap tight"><span class="hint truncate">${esc(['位置 '+(i+1),r.source,r.ref].filter(Boolean).join(' · '))}</span>${r.info?pill(r.info,'amber'):''}${r.priority===2?pill('高优先级','blue'):r.priority===1?pill('中'):(UI.draft.mapping?.priority>=0?pill('低'):'')}${r.after?.length?pill('等待位置 '+r.after.join('、')):''}</div>
   <h3 class="break">${esc(r.title)}</h3>${r.body!==r.title?'<span class="bodytext">'+esc(short(r.body,220))+'</span>':''}</button>
   ${ib('editRow:'+i,'编辑任务','edit')}</div>`
 }).join('')
}
function updateTotal(){
 const d=UI.draft,n=d.rows.filter(r=>r.use).length
 reviewInfo()
 $('#selectedRows').textContent='选中 '+n+' / '+d.rows.length+' 项'
 if(!$('#sendBatch'))return
 $('#sendBatch').textContent='确认并开始 '+n+' 项'
 $('#sendBatch').disabled=!n||n>500
 $('#previewTip').textContent=n>500?'一次最多执行 500 项，请减少选择。':'授权范围内自动执行'
}
function refreshRows(reset=false){
 const data=planData(),scroll=reset?0:$('#previewList').scrollTop
 $('#previewList').innerHTML=rowMarkup(data);$('#previewList').scrollTop=scroll
 $('#planPager').innerHTML=pager(data,'planPage');updateTotal()
}
views.preview=()=>{
 const d=UI.draft,local=!models().length,discussion=d.mode==='discuss',dups=d.rows.filter(r=>r.duplicate).length
 header(discussion?'核对讨论安排':'核对委派','draftBack')
 content(`<div class="page narrow stack">
 ${local?notice('本机预览 · 可切换工作表、修改条目和存草稿。没有模型调用，也不会访问项目。'):''}
 ${d.requestId?notice('来自原版会话。确认后，原会话可查询本批的进度、短摘要和回执说明，请留意它所用的模型。'):''}
 <div class="col">${field('批次名称','batchName',d.title,'简短的名称','maxlength="65"')}
 <label><span>完成标准</span>${area('reviewGoal',d.goal,'写下做到哪一步',3,'maxlength="12000"')}</label>
 ${mapHtml(d)}</div>
 <div class="col">
 <div class="between wrap"><h3 id="selectedRows"></h3><div class="actions small">${btn('rowSelect:all','全选','','outline')}${btn('rowSelect:unique','去重','','outline')}${btn('rowSelect:none','清空选择','','outline')}${btn('addRow','添加','plus','tint')}</div></div>
 ${dups?notice('找到 '+dups+' 行完全重复的内容，默认只勾选首次出现的条目。同编号的其他要求会保留。'):''}
  ${d.rows.length>12?`<div class="row tight"><input id="rowSearch" type="search" value="${esc(d.rowSearch||'')}" placeholder="定位编号、标题、正文或 #序号" aria-label="查找计划内条目">${btn('rowSelect:matches','仅选匹配项','','outline small')}</div>`:''}
  ${d.rows.some(r=>r.ref)?`<div class="row end">${btn('matchRefs','比对历史编号','clock','small muted')}</div>`:''}
  <div id="previewList" class="preview divided">${rowMarkup()}</div>
  <div id="planPager">${pager(planData(),'planPage')}</div>
  <p class="hint">点击条目可修改、排序或合并。前置关系用位置编号，授权按选中后的 # 序号生效。${d.rows.length>12?'全选、去重和清空均适用于所有页。':''}</p></div>
 <div class="col">
 ${local?'':`${discussion?discussionOptions(d):dropdown('本批模型','owner',models(),d.model)+policyHtml(d.policy)}
 <div id="routeNotice"></div>${auditOptions(d)}`}
 </div></div>`)
 foot(`<div class="between">${btn('savePlan','存草稿','box','outline')}<div class="fill end row"><span class="hint hide-xs" id="previewTip"></span>${local?btn('configurePreview','添加模型','plus','primary'):btn('submitBatch','确认并开始','','primary','id="sendBatch"')}</div></div>`)
 updateTotal();setPolicyView();reviewInfo();auditDisplay()
}
on.configurePreview=async()=>{await on.settings();on.addModel()}
on.draftBack=()=>{keepPreview();nav('home')}
on.rowSelect=k=>{
 const d=UI.draft
 let hits
 if(k==='matches'){
  const s=qv('rowSearch').trim().toLowerCase()
  must(s,'请先输入查找内容。')
  let n=0;hits=new Set()
  d.rows.forEach((r,i)=>{const serial=r.use?'#'+(++n):'—';if([r.title,r.body,r.ref,r.source,serial].join(' ').toLowerCase().includes(s))hits.add(i)})
  must(hits.size>0,'没有找到匹配的条目。')
 }
 let changed=false
 d.rows.forEach((r,i)=>{const use=hits?hits.has(i):k==='all'||k==='unique'&&!r.duplicate;if(use!==r.use)changed=true;r.use=use})
 if(changed)newSelection()
 if(hits){d.rowSearch='';$('#rowSearch').value='';d.planPage=0}
 refreshRows(!!hits)
}
on.addRow=()=>on.editRow('-1')
on.editRow=async index=>{
 const d=UI.draft,rows=d.rows,i=Number(index),r=rows[i]||{},at=i<0?rows.length:i
 const val=await modal(i<0?'添加任务':'编辑任务 · 位置 '+(i+1),
  field('任务标题','rowTitle',r.title||'','','maxlength="150"')+field('原始编号（可选）','ref',r.ref||'','','maxlength="90"')+
  '<label><span>条目内容</span>'+area('rowBody',r.body||'','材料或具体要求',4,'maxlength="30000"')+'</label>'+
  dropdown('本批内的优先级','priority',[[2,'高'],[1,'中'],[0,'低']],r.priority??1)+
  '<div class="grid">'+field('调整到位置','position',at+1,'','type="number" min="1" max="'+(rows.length+(i<0?1:0))+'"')+
  (at?field('等哪些位置先完成','deps',(r.after||[]).join(','),'例如 1,2'):'')+'</div>'+
  '<p class="hint">按调整前的位置填写前置关系，保存时会自动更新编号。依赖项必须排在前面。</p>'+
  (i>0?checkbox('mergePrev','与上一项合并 · '+short(rows[i-1].title,42),false):''),
  {focus:'rowTitle',collect:()=>{
   const deps=qv('deps')?numbers(qv('deps'),at):[]
   must(deps!=='all','请给出具体的前置位置。')
   const title=must(qv('rowTitle').trim(),'请填入任务标题。')
   const row={...r,title,body:qv('rowBody').trim()||title,ref:qv('ref').trim(),priority:Number(qv('priority')),source:r.source||'手动添加',after:deps,use:true,info:'',duplicate:false}
   const target=Number(qv('position'))-1,merge=qc('mergePrev')
   return {rows:editPlan(rows,i,row,target,merge),focus:merge?at-1:target}
  }})
 if(!val)return
 keepPreview();newSelection()
 d.rows=val.rows;d.rowSearch='';d.planPage=Math.floor(val.focus/pageRows)
 if(d.rows.length<=12&&$('#rowSearch')||d.rows.length>12&&!$('#rowSearch'))render(true)
 else{if($('#rowSearch'))$('#rowSearch').value='';refreshRows()}
 $('[data-go="editRow:'+val.focus+'"]')?.scrollIntoView({block:'nearest'})
}
on.submitBatch=async(_,button)=>{
 must(!UI.importing,'请先完成或取消读取。')
 must(models().length&&UI.boot.ready,'请先添加模型并等待原版服务就绪。')
 keepPreview()
 const d=UI.draft,rows=d.rows.filter(r=>r.use).map(r=>({...r})),idMap=new Map()
 must(d.goal.trim(),'请提供完成标准。')
 must(rows.length&&rows.length<=500,'请选择 1 到 500 项。')
 let j=0
 d.rows.forEach((r,i)=>{if(r.use)idMap.set(i+1,++j)})
 for(const r of rows)if(r.after?.length){
  must(r.after.every(n=>idMap.has(n)),'有前置任务未勾选，请核对依赖关系。')
  r.after=r.after.map(n=>idMap.get(n))
 }
 const policy=d.mode==='discuss'?{}:policyValue(rows.length,true)
 const auditFor=d.mode==='work'&&d.auditOn?numbers(d.auditNumbers,rows.length):null
 const delivery={auditFor,auditor:d.auditor,reviewGoal:d.auditGoal,autoBrief:d.autoBrief}
 if(policy.write||policy.tests?.length||auditFor){
  const privileged=rows.map((r,i)=>{
   const tags=[]
   if(policy.writeFor==='all'||policy.writeFor?.includes(i+1))tags.push('修改')
   if(policy.testFor==='all'||policy.testFor?.includes(i+1))tags.push('测试')
   if(auditFor==='all'||auditFor?.includes(i+1))tags.push('复核 · '+(models().find(x=>x[0]===d.auditor)?.[1]||''))
   return tags.length?'#'+(i+1)+' '+r.title+' · '+tags.join('、'):''
  }).filter(Boolean)
  if(!await modal('确认本批操作权限',`<div class="soft pre smalltext">${esc(policySummary(policy))}</div><h3>允许执行以下操作的任务</h3><div class="scroller pre smalltext">${esc(privileged.join('\n'))}</div><p class="hint">仅当前范围内自动执行。已经产生的修改不会随暂停自动撤销。</p>`,{ok:'授权并启动'}))return
 }
 busy(button,true,'启动中…')
 try{
  const id=await call('create',{parentSid:d.parentSid,rows,...delivery,mode:d.mode,model:d.model,reviewer:d.reviewer,rounds:d.rounds,room:d.mode==='discuss'?d.room:null,policy,requestId:d.requestId,planId:d.planId,planStamp:d.planStamp,goal:d.goal,title:d.title,once:d.once,confirmed:true})
  UI.draft=freshDraft({model:d.model})
  if(d.planId)UI.boot.drafts=(UI.boot.drafts||[]).filter(t=>t.id!==d.planId)
  await on.batch(id)
  await afterAccepted(d,id)
 }finally{busy(button,false)}
}
on.grant=async()=>{
 const nums=[...UI.pick]
 must(nums.length,'请先选择要调整权限的任务。')
 UI.grantNumbers=nums
 const v=await call('task',{id:UI.current.id+'-'+nums[0]})
 UI.grantPolicy={...v.policy,write:v.policy.writes.length>0}
 nav('grant')
}
views.grant=()=>{
 header('调整操作范围','batchBack')
 content(`<div class="page narrow stack">${notice('仅调整 #'+UI.grantNumbers.join('、')+'。下方以第一个所选任务的权限为基础。未完成项保存后暂停，核对后点继续。已完成项只调整今后追问时的权限，保留当前结论。','amber')}${policyHtml(UI.grantPolicy,true)}</div>`)
 foot(`<div class="between">${btn('batchBack','取消','','outline')}${btn('grantSave','核对新范围','shield','primary')}</div>`);setPolicyView()
}
on.grantSave=async()=>{
 const policy=policyValue(0,true,true)
 if(!await confirmAction('核对新权限',policySummary(policy),'保存'))return
 await call('adjust',{id:UI.current.id,numbers:UI.grantNumbers,action:'grant',policy,confirmed:true})
 await on.batch(UI.current.id)
}
