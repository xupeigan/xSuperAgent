'use strict'
const freshDraft=(extra={})=>({mode:'work',title:'',goal:'',lines:'',model:models()[0]?.[0]||'',reviewer:models()[1]?.[0]||models()[0]?.[0]||'',rounds:1,rows:[],file:null,parsed:null,mapping:{},policy:{},once:crypto.randomUUID(),...extra})
const art=`<svg class="hero-art" viewBox="0 0 112 75" fill="none" aria-hidden="true"><path d="M1 38h29q11 0 11-11t11-11h23M1 38h79M1 38h29q11 0 11 11t11 11h23" stroke="#adc6ff" stroke-width="1.6" stroke-linecap="round"/><path d="M58 16h15M58 38h25M55 60h10" stroke="#507ff4" stroke-width="1.6" stroke-dasharray="3 3"/><rect x="12" y="24" width="26" height="26" rx="8" fill="#3267ec"/><path d="m18 37 8-5 7 5-7 5z" fill="#fff"/><rect x="71" y="5" width="33" height="21" rx="6" fill="#eaf1ff" stroke="#cbdcff"/><path d="m78 15 3 3 5-6m4 4h7" stroke="#3267ec" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><rect x="80" y="29" width="28" height="18" rx="6" fill="#d8e6ff"/><path d="M87 36h14m-14 4h8" stroke="#658fef" stroke-width="1.7" stroke-linecap="round"/><rect x="66" y="51" width="31" height="18" rx="6" fill="#e2f6ef"/><path d="m74 60 3 3 5-6m4 3h5" stroke="#239673" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const standbys=[['排查并给证据','逐项排查，给出复现条件、根因、文件与行号、建议和待确认事项。仅分析，不改文件。'],['修复与验证','逐项定位原因，在本批授权内做最小修改并运行指定测试。汇总改动、测试结果和遗留风险。'],['需求交叉复核','核对所附材料的差异，找出冲突和缺失，引用对应条款并列出需要确认的决策。'],['代码审查','按风险排序列出问题，逐项给出证据、实际影响与可验证的改进建议。']]
function updateGoal(){
 if(!UI.draft||UI.view!=='home')return
 const input=$('#goal')
 if(!input)return
 const changed=!!UI.draft.goal!==!!input.value;UI.draft.goal=input.value;if(changed)editBar();input.style.height='auto';input.style.height=Math.min(218,input.scrollHeight+2)+'px'
}
function incomingHtml(){
 const list=UI.boot.inbox||[]
 return attentionHint()+list.map(i=>`<div class="guide mb"><span class="round">${icon('inbox',20)}</span><div class="fill"><h3>${i.action==='preview'?'来自原版会话的委派':'收到调整要求'}</h3><p>${esc(short(i.goal||i.lines,130))}</p><div class="row mt">${btn('incoming:'+i.id,'核对要求','forward','primary small')}${btn('dismiss:'+i.id,'忽略','','small muted')}</div></div></div>`).join('')
}
function recentHtml(){
 const rows=UI.list
 return `<div class="between mb"><h2>${UI.archive?'已归档':'最近委派'}</h2><div class="row tight"><span class="hint">后台 ${UI.boot.capacity.active||0} / ${UI.boot.capacity.effective||2}</span>${ib('openFind','查找所有委派','search')}${btn('archiveList',UI.archive?'返回最近':'归档','box','small muted')}</div></div>
 ${rows.length?'<div class="divided">'+rows.map(b=>batchRow(b)).join('')+'</div>':`<div class="empty">${icon('inbox',25)}<h3>${UI.archive?'暂无归档':'还没有委派记录'}</h3><p class="hint">${UI.archive?'归档后可以随时找回。':'运行后可在这里查看进度、接着处理或导出。'}</p></div>`}
 <div class="row between mt">${UI.homeSkip?btn('listPrev','上一页','back','small outline'):'<span></span>'}${rows.length===50?btn('listNext','下一页','next','small outline'):''}</div>`
}
function batchRow(b){
 const done=b.counts.done||0,waits=(b.counts.blocked||0)+(b.counts.verify||0),running=b.counts.running||b.counts.queued
 const badge=waits?pill(waits+' 项待处理','amber'):b.counts.failed?pill(b.counts.failed+' 项失败','failed'):done===b.total?status('done'):running?status('running'):b.counts.paused?status('paused'):status('cancelled')
 return `<button data-go="batch:${b.id}" class="rowpick"><span class="round ${b.mode}">${icon(b.mode==='discuss'?'speech':b.mode==='demo'?'play':'layers',19)}</span><div class="fill"><div class="truncate"><b>${esc(b.title)}</b></div><p class="hint truncate">${dateTime(b.created)}　·　完成 ${done} / ${b.total}</p></div>${badge}${icon('next',14)}</button>`
}
async function latest(){
 const r=await call('list',{skip:UI.homeSkip,archived:UI.archive})
 UI.boot.capacity=r.capacity;UI.boot.inbox=r.inbox;UI.boot.overview=r.overview;UI.list=r.rows
 if(UI.view==='home'&&$('#recent')){$('#recent').innerHTML=recentHtml();$('#incoming').innerHTML=incomingHtml()}
}
views.home=()=>{
 const d=UI.draft||=freshDraft(),discuss=d.mode==='discuss',b=UI.boot
 header()
 const n=d.parsed?.rows.length
 content(`<div class="page narrow">
 <div id="incoming">${incomingHtml()}</div>
 <div class="stack">
 <div class="hero"><div><h1>${discuss?'邀请 AI 一起讨论':'想交给我什么工作？'}</h1><p>${discuss?'预览时可选双人复核或 2 至 6 席讨论。':'一次交代，逐项跟进，汇总到这里。'}</p></div>${art}</div>
 <div class="col">
 <div class="between"><div class="switch">${btn('mode:work','委派任务','layers',!discuss?'chosen':'')}${btn('mode:discuss','多 AI 讨论','speech',discuss?'chosen':'')}</div>${btn('template','用模板','mark','small muted')}</div>
 <div class="editor">
 ${area('goal',d.goal,discuss?'例如，找出这两份需求中相互矛盾的条款，附上依据。':'描述完成标准，例如“逐项找出原因，给出证据和修复建议”。',3,'maxlength="12000" aria-label="工作目标"')}
 ${d.parsed?`<div class="row soft smalltext mb"><span class="blue">${icon('grid')}</span><div class="fill truncate">${esc(d.file?.name||d.source||'已粘贴清单')} · ${n} 行</div>${ib('removeFile','移除清单','close')}</div>`:''}
 <div class="tail"><div class="row tight">${btn('import','导入','clip','small muted','title="Excel 或 CSV"')}${btn('paste','粘贴','list','small muted')}${!discuss&&!d.parsed?btn('plan','拆分','split','small muted','title="让模型规划独立子项"'):''}</div>${btn('prepare','预览','forward','primary')}</div>
 </div>
 ${b.desktop?'<div class="row d-home">'+btn('desktop','桌面助手','display','small muted')+'<span id="deskDot" class="hint" hidden></span><span class="hint">听写 · 看图 · 填写</span></div>':''}
 <div id="draftBar">${draftBar(d)}</div>
 <input id="fileInput" type="file" accept=".xlsx,.csv,.tsv,.txt,.md">
 ${b.models.length?`<div class="row smalltext"><span class="muted">${discuss?'分析模型':'模型'}</span><div class="fill">${combo('homeModel',models(),d.model,'aria-label="主模型"')}</div>${ib('settings','配置模型','tune')}</div>`:''}
 </div>
 ${!b.models.length?`<div class="guide"><span class="round">${icon('link',20)}</span><div class="fill"><h3>接入公司模型</h3><p>支持 OpenAI 和 Anthropic 接口。现在就能在本机预览自己的清单，也能用固定样例体验执行流程。</p><div class="row mt wrap">${btn('addModel','添加模型','plus','primary small')}${btn('demo','离线演示','play','outline small')}</div></div></div>`:!b.ready?notice(b.starting?'原版引擎正在加载…':'原版服务未连接，请在设置中重新启动。','amber'):''}
 <section id="recent">${recentHtml()}</section>
 </div></div>`)
 foot()
 updateGoal()
}
on.home=async()=>{if(UI.view==='preview')keepPreview();await refreshHome()}
async function refreshHome(){UI.homeSkip=0;UI.archive=false;await loadBoot();if(UI.draft&&!models().some(m=>m[0]===UI.draft.model))UI.draft.model=models()[0]?.[0]||'';await latest();nav('home')}
on.archiveList=async()=>{UI.archive=!UI.archive;UI.homeSkip=0;await latest()}
on.listNext=async()=>{UI.homeSkip+=50;await latest()}
on.listPrev=async()=>{UI.homeSkip=Math.max(0,UI.homeSkip-50);await latest()}
on.mode=mode=>{updateGoal();const d=UI.draft;if(d.mode!==mode){d.policy={};d.auditOn=false;d.autoBrief=false}d.mode=mode;render(true)}
on.demo=async()=>{
 if(!await confirmAction('离线演示','将运行 6 个固定样例，用于体验暂停、恢复和查看进度。不会调用模型、读取项目或验证真实缺陷。','运行示例'))return
 const id=await call('create',{mode:'demo',once:crypto.randomUUID()});await on.batch(id)
}
on.incoming=async id=>{
 const i=UI.boot.inbox.find(t=>t.id===id)
 if(!i)return
 if(i.action==='change'){
  await on.batch(i.batch)
  UI.command=i.goal;UI.requestId=i.id
  $('#command').value=i.goal
  await on.command();return
 }
 if((UI.draft?.goal||UI.draft?.parsed)&&!await confirmAction('打开委派预览','将替换输入区尚未提交的内容。','打开'))return
 UI.draft=freshDraft({requestId:id,goal:i.goal||'按清单逐项处理',source:'会话委派'})
 if(i.lines)UI.draft.parsed=await call('parse',{text:i.lines,mode:'lines'})
 nav('home')
 await on.prepare()
}
on.dismiss=async id=>{await call('dismiss',{id});await latest()}
on.template=async()=>{
 const all=[...UI.boot.templates.map(t=>[t.title,t.goal]),...standbys]
 const val=await modal('选择工作模板',`<div class="col">${all.map(([n,s],i)=>`<label class="check"><input type="radio" name="tmpl" value="${i}"${checked(!i)}><span><b>${esc(n)}</b><br><span class="muted">${esc(short(s,110))}</span></span></label>`).join('')}</div>`,{ok:'使用模板',collect:()=>$('input[name=tmpl]:checked').value})
 if(val!==false){UI.draft.goal=all[Number(val)][1];render(true);$('#goal').focus()}
}
on.import=()=>$('#fileInput').click()
async function reading(op,input,options={}){
 must(!UI.importing,'正在读取另一份清单。')
 const controller=new AbortController()
 const dialog=document.createElement('dialog')
 dialog.id='importDialog';dialog.setAttribute('aria-label','读取清单')
 dialog.innerHTML='<div class="col"><h2>正在读取清单</h2><p class="hint">读取完成前仍保留上一份内容。其他会话和后台工作继续运行。</p><div class="end"><button type="button" class="outline">取消读取</button></div></div>'
 const stop=()=>controller.abort()
 dialog.querySelector('button').onclick=stop
 dialog.oncancel=e=>{e.preventDefault();stop()}
 document.body.append(dialog)
 UI.importing=controller;UI.modal=dialog
 try{
  dialog.showModal()
  const result=await call(op,input,{...options,signal:controller.signal})
  controller.signal.throwIfAborted()
  return result
 }finally{
  if(dialog.open)dialog.close()
  dialog.remove()
  if(UI.importing===controller)UI.importing=null
  if(UI.modal===dialog)UI.modal=null
 }
}
async function fileChosen(file,index=0){
 if(!file||UI.importing)return
 must(file.size<=12*1024*1024,'文件大小不能超过 12 MB。')
 const draft=UI.draft,seed=UI.seed,same=UI.view==='preview'&&draft.file===file
 const previous=draft.parsed?.sheet
 const restore=()=>{if(same&&draft===UI.draft&&$('#sheet'))$('#sheet').value=previous}
 if(draft.modified&&!await confirmAction('重新载入清单','将使用新表格，原有条目编辑和授权输入会被清空。','重新载入')){restore();return}
 const title=same?draft.title:''
 let parsed
 try{parsed=await reading('import',{}, {file,index})}
 catch(e){restore();if(e.name==='AbortError'){toast('已取消读取，保留原清单。');return}throw e}
 if(draft!==UI.draft||UI.seed!==seed)return
 resetRows(draft)
 Object.assign(draft,{title,lines:'',file,parsed,source:file.name,mapping:{},rows:[]})
 if(UI.view==='preview'){populate(draft);render(true)}else nav('home')
 toast(parsed.rows.length?'已识别 '+parsed.rows.length+' 行':'工作表是空的，请在预览中切换。')
}
on.removeFile=async()=>{if(UI.draft.modified&&!await confirmAction('移除清单','这份清单中的条目调整将一同移除。','移除'))return
 resetRows(UI.draft);Object.assign(UI.draft,{file:null,lines:'',parsed:null,mapping:{},source:'',rows:[]});render(true)}
on.paste=async()=>{
 const v=await modal('粘贴任务清单',`<p class="hint">可以从 Excel 复制多列，或每行输入一项。工作目标和条目分开填写。</p>${area('pasted',UI.draft.lines,'编号    标题    描述',8,'maxlength="2000000"') }${dropdown('内容格式','pasteMode',[['auto','自动识别'],['lines','每行一项'],['tab','制表符分隔'],['csv','CSV']],'auto')}`,{focus:'pasted',ok:'识别清单',collect:()=>({text:must(qv('pasted').trim(),'请粘贴清单。'),mode:qv('pasteMode')})})
 if(!v)return
 if(UI.draft.modified&&!await confirmAction('使用新清单','这会替换原有的条目调整和授权输入。','使用新清单'))return
 const parsed=await reading('parse',v);must(parsed.rows.length,'没有识别到任务。')
 resetRows(UI.draft)
 Object.assign(UI.draft,{lines:v.text,file:null,source:'粘贴清单',parsed,mapping:{},rows:[]});render(true)
}
function mappingOf(rows){
 const head=rows[0]?.cells||[]
 const idx=regex=>head.findIndex(h=>regex.test(String(h).trim()))
 const ref=idx(/^(编号|序号|id|单号|缺陷编号|需求编号|问题编号|工单号|key)$/i)
 const title=idx(/^(任务|标题|主题|问题|任务名称|缺陷标题|title|name|summary|需求名称)$/i)
 const body=idx(/^(描述|内容|详细描述|说明|详情|缺陷描述|问题描述|details?|description|body)$/i)
 const priority=idx(/^(优先级|priority|等级|严重程度)$/i)
 return {head:rows.length>1&&[ref,title,body,priority].some(n=>n>=0),title:title>=0?title:ref===0&&head.length>1?1:0,ref,body,priority}
}
function populate(d){
 d.origin='import';d.modified=false;d.rowSearch='';d.planPage=0
 const table=d.parsed.rows
 const m=d.mapping=Object.hasOwn(d.mapping,'head')?d.mapping:mappingOf(table)
 const seen=new Map(),refs=new Set(),labels=table[0]?.cells||[]
 d.rows=table.slice(m.head?1:0).map(r=>{
  const get=i=>r.cells[i]?.trim()||''
  const ref=get(m.ref),title=get(m.title)||get(m.body)||r.cells.find(Boolean)||''
  const body=m.body>=0?[title,get(m.body)].filter((v,i,a)=>v&&a.indexOf(v)===i).join('\n'):r.cells.map((v,i)=>v&&m.head?(labels[i]||('列'+(i+1)))+'　'+v:v).filter(Boolean).join('\n')
  const key=JSON.stringify(r.cells.map(s=>String(s).trim()))
  const duplicate=seen.get(key),clash=ref&&refs.has(ref)
  if(!duplicate)seen.set(key,r.row)
  if(ref)refs.add(ref)
  return {title:short(title,144),body,ref,source:(d.parsed.sheets?.[d.parsed.sheet]||d.source||'清单')+' · 行 '+r.row,
   priority:/^(p0|p1|高|紧急|最高|严重|high|critical|urgent)$/i.test(get(m.priority))?2:m.priority>=0&&!/^(p[34]|低|次要|low|minor|trivial)$/i.test(get(m.priority))?1:0,
   info:duplicate?'同第 '+duplicate+' 行':clash?'同编号，请复核':'',use:!duplicate,duplicate:!!duplicate}
 })
}
function mapHtml(d){
 if(!d.parsed)return ''
 const rows=d.parsed.rows
 if(!rows.length)return `<div class="box col">${dropdown('工作表','sheet',d.parsed.sheets.map((s,i)=>[i,s]),d.parsed.sheet)}${notice('此表没有可导入内容，请切换其他工作表。','amber')}</div>`
 const size=Math.max(...rows.map(r=>r.cells.length)),m=d.mapping
 const cols=Array.from({length:size},(_,i)=>[i,(i+1)+' · '+short(m.head&&rows[0].cells[i]||'第 '+(i+1)+' 列',24)])
 return `<details class="box" ${d.parsed.sheets?.length>1?'open':''}><summary>${icon('grid')}　来源与列对应　<span class="hint">${esc(short(d.source,30))} · ${rows.length} 行</span></summary>
 <div class="col">${d.parsed.sheets?.length?dropdown('工作表','sheet',d.parsed.sheets.map((s,i)=>[i,s]),d.parsed.sheet):''}
 ${d.parsed.hasFormula?notice('检测到公式，仅使用表中已有的缓存值，不执行公式。','amber'):''}
 ${checkbox('mapHead','第一行是列名',m.head)}
 <div class="grid">${dropdown('标题','mapTitle',cols,m.title)}${dropdown('编号','mapRef',[[-1,'无'],...cols],m.ref)}
 ${dropdown('描述','mapBody',[[-1,'全部非空列'],...cols],m.body)}${dropdown('优先级','mapPriority',[[-1,'按顺序'],...cols],m.priority)}</div>
 <div class="between"><span class="hint">重新套用将恢复原始行。</span>${btn('mapApply','套用列设置','refresh','outline small')}</div></div></details>`
}
on.mapApply=async()=>{
 keepPreview()
 if(UI.draft.modified&&!await confirmAction('按原始表格重新整理','将清除条目编辑和序号授权。','套用'))return
 newSelection()
 UI.draft.mapping={head:qc('mapHead'),title:+qv('mapTitle'),ref:+qv('mapRef'),body:+qv('mapBody'),priority:+qv('mapPriority')}
 populate(UI.draft);render(true)
}
on.prepare=async(_,button,e,split=false)=>{
 must(!UI.importing,'清单尚未读取完成。')
 updateGoal();const d=UI.draft
 must(d.goal.trim()||d.parsed&&!split,'请写下希望完成的工作和结束条件。')
 if(split&&!UI.boot.models.length){
  if(await confirmAction('接入模型后即可委派','已保留本次输入。请先在本机配置内网模型。','添加模型'))on.addModel()
  return
 }
 if(split){
  must(UI.boot.ready,'正在等待原版服务，请稍后再试。')
  if(d.rows.length&&!await confirmAction('重新拆分','将调用所选模型重新规划，替换当前条目并清空授权输入。','重新拆分'))return
  const {goal,model,mode}=d,seed=UI.seed
  busy(button,true,'拆分中…')
  try{
   const rows=await call('plan',{goal,model})
   if(UI.view!=='home'||UI.draft!==d||UI.seed!==seed||d.goal!==goal||d.model!==model||d.mode!==mode||d.parsed)return toast('输入已变更，已保留新内容。')
   resetRows(d);d.origin='plan';d.modified=true
   d.rows=rows.map(r=>({...r,use:true,priority:0}))
  }finally{busy(button,false)}
 }else if(!d.rows.length||d.origin==='single'&&!d.modified){
  if(d.parsed)populate(d)
  else{
   d.origin='single';d.rows=[{title:short(d.goal.trim(),80),body:d.goal,use:true,priority:0,source:d.source||'单项委派'}]
  }
 }
 if(d.mode==='discuss'&&!d.room&&models().length>1&&d.model===d.reviewer)d.reviewer=models().find(m=>m[0]!==d.model)?.[0]
 d.title||=d.file?d.file.name.replace(/\.[^.]+$/,''):short(d.goal.trim(),48)
 nav('preview')
}
on.plan=(a,b,e)=>on.prepare(a,b,e,true)
