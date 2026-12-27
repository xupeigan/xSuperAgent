'use strict'
function batchExtras(b){
 if(b.mode==='demo')return ''
 return `<div class="row wrap tight mb">${b.mode==='work'?btn('compareBatch','核对文件依据','search','small tint'):''}
 ${btn('again','沿用要求开新批次','plus','small muted')}</div>`
}
on.again=async()=>{
 const b=UI.current
 if(!await canReplace())return
 const available=models().map(([k])=>k)
 const fresh=freshDraft({goal:b.goal,mode:b.mode,rounds:b.rounds})
 if(available.includes(b.model))fresh.model=b.model
 if(available.includes(b.reviewer))fresh.reviewer=b.reviewer
 UI.draft=fresh
 await on.home()
 toast('已沿用要求。请核对模型，另选材料并重新授权。')
 $('#goal')?.focus()
}
on.replyToWaiting=async(_,button)=>{
 const {id}=UI.current,seed=UI.seed,numbers=[...UI.pick]
 busy(button,true,'读取中…')
 try{
  const {rows,stamp,skipped}=await call('pendingReply',{id,numbers})
  if(UI.seed!==seed||UI.modal)return
  const elevated=rows.some(t=>!t.review&&(t.write||t.test))
  const list=rows.map(t=>{
   const rights=t.review?'接续复核':[(t.read?'可读项目':'仅材料'),t.write?'能修改':'',t.test?'能运行测试':''].filter(Boolean).join('、')
   return `<div class="col cell">
   <div class="between wrap"><b class="break">#${t.n}　${esc(t.title)}</b>${status(t.state)}</div>
   <div class="hint break">${esc(short(t.note,260))}</div><b class="smalltext ${!t.review&&(t.write||t.test)?'danger':'muted'}">${rights}</b></div>`
  }).join('')
  const key=id+'|'+stamp
  const prior=UI.unsentBatchReply?.key===key?UI.unsentBatchReply.text:''
  const reply=await modal('统一补充给 '+rows.length+' 项',`
   <p class="hint">仅继续下面的任务，保留各自的目标和授权。${skipped?'已跳过另外 '+skipped+' 项。':''}复核中断的条目只会继续复核。</p>
   <div class="preview divided" style="max-height:27vh">${list}</div>
   ${elevated?notice('部分任务具备写入或测试权限。需要收窄时，请先取消并修改授权。','amber','alert'):''}
   ${area('replyGroup',prior,'例如以第六版合同为准。付款日起算点统一采用签收日。',4,'maxlength="12000" aria-label="共同补充说明"')}`,
   {ok:'补充并继续',focus:'replyGroup',collect:()=>must(qv('replyGroup').trim(),'请填写补充说明。')})
  if(!reply||UI.seed!==seed)return
  UI.unsentBatchReply={key,text:reply}
  const res=await call('replyToWaiting',{id,numbers,stamp,text:reply,confirmed:true})
  UI.unsentBatchReply=null
  if(UI.seed===seed){UI.pick.clear();await reloadView()}
  toast('已补充并继续 '+res.changed+' 项')
 }finally{busy(button,false)}
}
on.compareBatch=async(_,button)=>{
 const b=UI.current,seed=UI.seed,selected=UI.pick.size>0
 const numbers=selected?[...UI.pick]:b.items.map(t=>t.n)
 const label=selected?'所选 '+numbers.length+' 项':'全部 '+numbers.length+' 项'
 const ok=await confirmAction('核对文件依据 · '+label,'只检查已完成项。按当前读取权限，对比每次读取时记录的文件版本与此刻内容。核对在本机进行，不发给模型，不写入项目。','开始核对')
 if(!ok||seed!==UI.seed)return
 busy(button,true,'核对中…')
 try{
  const {rows,files,skipped}=await call('compareBatch',{id:b.id,numbers})
  if(UI.seed!==seed||UI.modal)return
  const names={same:'版本一致',changed:'文件有变',denied:'已无权限',limited:'超过本次上限',unavailable:'不可读取',unread:'无文件依据',stale:'任务有更新'}
  const attention=rows.filter(r=>!['same','stale'].includes(r.status))
  const summary=Object.entries(names).map(([k,v])=>{const n=rows.filter(r=>r.status===k).length;return n?pill(v+' '+n,k==='same'?'done':'amber'):''}).join('')
  const list=rows.sort((a,b)=>Number(a.status==='same')-Number(b.status==='same')||a.n-b.n).map(r=>
   `<div class="col cell"><div class="between wrap"><b class="break">#${r.n}　${esc(r.title)}</b>${pill(names[r.status],r.status==='same'?'done':'amber')}</div>
   ${r.path?'<span class="hint break">'+esc(r.path)+(r.count>1?'　·　共 '+r.count+' 处记录，需核对 '+r.problems+' 处':'')+'</span>':''}</div>`).join('')
  const pick=await modal('核对结果 · '+rows.length+' 项',`
   <div class="row wrap tight">${summary}</div>
   <p class="hint">本机读取 ${files} 份文件。${skipped?'跳过未完成的 '+skipped+' 项。':''}同一文件只比对一次，按完整文件判断。本批自己的改动也会显示有变，版本一致不代表结论正确。</p>
   <div class="preview divided" style="max-height:39vh">${list}</div>
   ${rows.some(x=>x.status==='limited')?notice('一次最多读取 600 份文件或 120 MiB。请分组选中并核对。','amber'):''}
   ${attention.length?'<p class="hint">只更换勾选范围，不运行任何任务。可前往单项核对读取位置，或统一调整要求。</p>':''}`,
    {ok:attention.length?'选中需核对的 '+attention.length+' 项':'关闭',cancel:attention.length?'保留原选择':''})
  if(pick&&attention.length&&UI.seed===seed){
   const current=await call('detail',{id:b.id})
   if(UI.seed!==seed)return
   const keep=attention.filter(r=>{
    const t=current.items[r.n-1]
    return t?.state==='done'&&t.revision===r.revision&&t.updated===r.updated
   })
   must(keep.length,'核对期间任务已更新，请重新比对。')
   UI.current=current;UI.pick=new Set(keep.map(r=>r.n))
   UI.filter='all';UI.search='';UI.itemPage=Math.floor((keep[0].n-1)/50)
   nav('batch',true)
   $('#picked')?.scrollIntoView({block:'nearest'})
   toast('已选中 '+keep.length+' 项，尚未执行操作')
  }
 }finally{busy(button,false)}
}
