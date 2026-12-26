'use strict'
on.openFind=()=>{
 if(UI.view==='home')updateGoal()
 UI.lookup={text:'',archived:true,result:null,y:0}
 nav('find');$('#findText').focus()
}
views.find=()=>{
 const data=UI.lookup
 header('查找历史委派')
 content(`<div class="page narrow stack"><section class="col">
 <div class="submit"><input type="search" maxlength="120" id="findText" aria-label="查找所有委派" placeholder="编号、任务标题、来源或结论摘要" value="${esc(data.text)}">${btn('findHistory','查找','search','primary')}</div>
 <div class="between">${checkbox('findArchived','包含已归档',data.archived)}<span class="hint">仅在本机查找</span></div></section>
 <div id="findContent">${findHtml()}</div></div>`)
 foot()
}
function findHtml(){
 const r=UI.lookup.result
 if(!r)return '<div class="empty">'+icon('search',24)+'<h3>以前查过这个问题吗？</h3><p class="hint">例如输入原始工单号。搜索范围包含所有批次和任务摘要，不扫描源代码或原版会话。</p></div>'
 const {batches,items,skip,more}=r
 if(!batches.length&&!items.length)return notice('没有找到记录，试试标题里的关键词或去掉编号前缀。')
 const stamp=b=>esc(dateTime(b.stamp))+(b.archived?' · 归档':'')
 const page=skip||more?`<div class="between hint">${skip?btn('findPage:-1','上一页','back','small outline'):'<span></span>'}<span>第 ${1+skip/40} 页</span>${more?btn('findPage:1','下一页','next','small outline'):'<span></span>'}</div>`:''
 const list=items.map(t=>`<button class="desk-entry rowpick" data-go="findTask:${esc(t.id)}"><div class="fill">
 <div class="between row"><span class="hint truncate">${esc(t.label)} · #${t.n}</span>${status(t.state)}</div>
 <h3 class="break">${esc([t.ref,t.title].filter(Boolean).join(' · '))}</h3>
 <p class="hint">${esc(short(t.note||t.summary||t.proof||t.source,140))}</p>
 <div class="between mt"><span class="hint">${stamp(t)}</span><span class="row tight smalltext blue">查看记录${icon('next',14)}</span></div></div></button>`).join('')
 const groups=batches.map(b=>`<button class="rowpick" data-go="findBatch:${esc(b.id)}"><div class="fill"><h3 class="break">${esc(b.title)}</h3><p class="hint">${stamp(b)}</p></div>${icon('next',14)}</button>`).join('')
 return `<div class="stack">${groups?'<div><h2>批次</h2><div class="divided">'+groups+'</div></div>':''}${list?'<div><div class="between"><h2>任务</h2><span class="hint">相同编号优先</span></div><div class="divided">'+list+'</div></div>':''}${page}</div>`
}
on.findHistory=async(_,button,e,skip=0)=>{
 const data=UI.lookup
 const text=must(qv('findText').trim(),'请输入编号或关键词。')
 const archived=qc('findArchived')
 if(text!==data.text||archived!==data.archived)skip=0
 const seed=UI.seed,request=data.request=crypto.randomUUID()
 busy(button,true,'查找中…')
 try{
  const result=await call('findHistory',{text,archived,skip})
  if(UI.seed!==seed||request!==data.request||UI.lookup!==data)return
  Object.assign(data,{result,text,archived,y:0})
  $('#findContent').innerHTML=findHtml();$('#body').scrollTop=0
 }finally{busy(button,false)}
}
on.findPage=(n,b)=>on.findHistory('',b,null,Math.max(0,UI.lookup.result.skip+Number(n)*40))
on.findBack=()=>{UI.fromFind=false;nav('find');$('#body').scrollTop=UI.lookup?.y||0}
on.findBatch=async id=>{
 UI.lookup.y=$('#body').scrollTop
 await on.batch(id);UI.findBatchId=id;header('委派详情','findBack')
}
on.findTask=async id=>{
 const hit=must(UI.lookup.result.items.find(t=>t.id===id),'请重新查找。')
 const seed=UI.seed,y=$('#body').scrollTop
 const b=await call('detail',{id:hit.batch})
 if(seed!==UI.seed)return
 UI.lookup.y=y;UI.current=b;UI.fromDesk=false;UI.fromReport=false;UI.fromFind=true;UI.findBatchId=''
 UI.itemPage=0;UI.pick.clear();UI.command='';UI.requestId='';UI.search='';UI.filter='all'
 await on.task(id)
}
on.matchRefs=async(_,button)=>{
 keepPreview()
 const d=UI.draft,chosen=d.rows.map((row,i)=>({row,i})).filter(({row})=>row.use&&row.ref)
 must(chosen.length,'请先指定编号列，选中需要比对的条目。')
 must(chosen.length<=500,'请先选中最多 500 项。')
 busy(button,true,'比对中…')
 try{
  const data=await call('findHistory',{refs:chosen.map(t=>t.row.ref)})
  if(UI.view!=='preview'||d!==UI.draft)return
  const saved=new Map(data.map(row=>[row.ref.toLowerCase(),row]))
  const hits=chosen.map(t=>({...t,prev:saved.get(t.row.ref.trim().toLowerCase())})).filter(t=>t.prev)
  if(!hits.length)return toast('以往委派中没有相同的编号。')
  const cards=hits.map(({row,i,prev})=>`<label class="check"><input type="checkbox" class="skipPrevious" value="${i}"><span class="break">
   <b>${esc(row.ref)} · ${esc(row.title)}</b><br><span class="hint">上次 · ${esc(prev.label)}　${dateTime(prev.stamp)}</span><br>
   ${status(prev.state)} ${esc(short(prev.title,80))}<br><span class="hint">${esc(short(prev.summary||prev.note||prev.proof,140))}</span></span></label>`)
  const omit=await modal('有 '+hits.length+' 项编号在历史中出现过',notice('仅对照本机最近更新的同编号记录，可能属于不同项目。勾选本次要跳过的行。历史结论不会自动发送给模型。')+'<div class="col">'+cards.join('')+'</div>',{ok:'应用选择',collect:()=>$$('.skipPrevious:checked').map(e=>+e.value)})
  if(omit?.length){for(const i of omit)d.rows[i].use=false;newSelection();refreshRows()}
 }finally{busy(button,false)}
}
