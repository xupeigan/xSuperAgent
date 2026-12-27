'use strict'
const pageRows=50
function pageSlice(items,key,owner=UI){
 const last=Math.max(0,Math.ceil(items.length/pageRows)-1)
 const page=owner[key]=Math.max(0,Math.min(last,Number(owner[key])||0))
 const offset=page*pageRows
 return {part:items.slice(offset,offset+pageRows),offset,page,last,count:items.length}
}
function pager(data,action){
 const {offset,page,last,count}=data
 if(!last)return ''
 const opts=Array.from({length:last+1},(_,i)=>[i,'第 '+(i+1)+' / '+(last+1)+' 页'])
 return `<div class="between mt compact-pages"><span class="hint">${offset+1}–${Math.min(offset+pageRows,count)} / ${count}</span><div class="row tight">${btn(action+':'+(page-1),'','back','small outline','title="上一页" aria-label="上一页"'+disabled(!page))}${combo(action,opts,page,'aria-label="选择页数"')}${btn(action+':'+(page+1),'','next','small outline','title="下一页" aria-label="下一页"'+disabled(page===last))}</div></div>`
}
on.planPage=n=>{UI.draft.planPage=+n;refreshRows(true)}
function resetItemPage(n=0){
 UI.itemPage=+n;refreshItems()
 const list=$('#items'),top=$('.sticky')
 if(list&&top&&list.getBoundingClientRect().top<top.getBoundingClientRect().bottom-2)
  $('#body').scrollTop+=list.getBoundingClientRect().top-top.getBoundingClientRect().bottom
}
on.itemPage=n=>resetItemPage(n)
function newSelection(d=UI.draft){
 d.modified=true
 const p=d.policy||{}
 const wasSet=p.writeNumbers||p.testNumbers||p.trusted||d.auditOn||qv('writeFor')||qv('testFor')||qc('trustProject')||qc('auditOn')
 for(const k of ['writeFor','testFor','auditNumbers'])if($('#'+k))$('#'+k).value=''
 for(const k of ['trustProject','auditOn'])if($('#'+k))$('#'+k).checked=false
 Object.assign(p,{writeNumbers:'',testNumbers:'',trusted:false})
 d.auditOn=false;d.auditNumbers='';auditDisplay()
 if(wasSet)toast('条目已变化，请重新核对授权和复核序号。')
}
function resetRows(d){
 newSelection(d);d.planPage=0;d.rowSearch='';d.rows=[];d.policy={};d.origin='';d.modified=false;d.autoBrief=false;d.title=''
}
function editPlan(original,i,val,target,merge=false){
 const list=original.slice()
 const at=i<0?list.length:i
 list[at]=val
 must(list.length<=4000,'最多预览 4000 行。')
 must(Number.isInteger(target)&&target>=0&&target<list.length,'请指定有效的新位置。')
 const order=list.map((row,key)=>({row,key}))
 let pair
 if(merge){
  must(i>0&&target===at,'合并时请保留原有顺序。')
  const before=list[at-1]
  must(before.use&&original[at].use,'合并前，请先选中这两项。')
  const meta=r=>[r.title,r.ref,r.source].filter(Boolean).join(' · ')
  const body=[before,val].map(r=>'【'+meta(r)+'】\n'+r.body).join('\n\n')
  must(body.length<=30000,'合并后超过 3 万个字符，请精简内容。')
  order[at-1].row={...before,title:short(before.title+' / '+val.title,149),body,ref:[before.ref,val.ref].filter(Boolean).join('、').slice(0,90),
   source:short([before.source,val.source].filter(Boolean).join(' + '),71),priority:Math.max(before.priority||0,val.priority||0),
   after:[...new Set([...(before.after||[]),...(val.after||[])])].filter(n=>n!==at),duplicate:false,info:'已合并'}
  order.splice(at,1);pair=at-1
 }else order.splice(target,0,...order.splice(at,1))
 const map=new Map(order.map((item,j)=>[item.key+1,j+1]))
 if(merge)map.set(at+1,pair+1)
 return order.map(({row},j)=>{
  const after=[...new Set((row.after||[]).map(n=>map.get(n)))].sort((a,b)=>a-b)
  must(after.every(n=>n>0&&n<=j),'移动后，“'+short(row.title,32)+'”会排到前置项之前。请调整位置或前置关系。')
  return {...row,after}
 })
}
function draftBar(d){
 const count=UI.boot.drafts?.length||0
 const unfinished=d.goal||d.rows.length||d.parsed
 if(!count&&!unfinished)return ''
 return `<div class="between wrap smalltext">${count?btn('draftList','草稿箱 · '+count,'box','small muted'):'<span></span>'}${d.rows.length?'<span class="hint">'+(d.planId?'已打开草稿':('已保留 '+d.rows.length+' 项计划'))+'</span>':''}${unfinished?btn('newDraft','新委派','plus','small muted'):''}</div>`
}
function editBar(){const bar=$('#draftBar');if(bar)bar.innerHTML=draftBar(UI.draft)}
async function canReplace(d=UI.draft){
 if(!(d?.goal||d?.parsed||d?.rows?.length))return true
 return confirmAction('替换当前输入','尚未保存的要求和条目会被替换。可先在预览页存为草稿。','替换')
}
on.newDraft=async()=>{
 if(!await canReplace())return
 UI.draft=freshDraft({model:UI.draft.model,parentSid:UI.draft.parentSid,mode:UI.draft.mode});nav('home')
}
on.savePlan=async(_,button)=>{
 keepPreview()
 const d=UI.draft
 must(d.rows.length&&d.goal.trim(),'请先填写完成标准并保留条目。')
 if(!await confirmAction(d.planId?'更新本机草稿':'存为本机草稿','将当前材料、条目顺序、勾选和模型选择保存在本机任务库。不会保存原始文件、其他工作表、项目授权、自动汇总或独立复核设置。恢复后需重新确认范围。','保存并返回首页'))return
 busy(button,true)
 try{
  const {planId,planStamp,requestId,parentSid,goal,title,rows,model,reviewer,mode,rounds,room}=d
  const card=await call('savePlan',{plan:{planId,planStamp,requestId,parentSid,goal,title,rows,model,reviewer,mode,rounds,room}})
  UI.boot.drafts=[card,...(UI.boot.drafts||[]).filter(t=>t.id!==card.id)]
  if(UI.draft===d)UI.draft=freshDraft({model:d.model,parentSid:d.parentSid,mode:d.mode})
  await refreshHome();toast('已保存，随时可从草稿箱继续。')
 }finally{busy(button,false)}
}
on.draftList=async()=>{
 const drafts=UI.boot.drafts||[]
 if(!drafts.length)return toast('暂无草稿。')
 const value=await modal('本机草稿 · '+drafts.length+' / 12',
  '<p class="hint">打开后可以继续调整。启动任务会将草稿转为正式记录。</p><div class="col">'+drafts.map(({id,title,n,updated,linked},i)=>
   `<label class="check"><input type="radio" name="drafts" value="${id}"${checked(!i)}><span class="break"><b>${esc(title)}</b><br><span class="hint">${n} 项 · ${dateTime(updated)}${linked?' · 来自原版会话':''}</span></span></label>`).join('')+'</div>'+dropdown('操作','draftAction',[['open','继续编辑'],['discard','丢弃这份草稿']],'open'),
  {ok:'确认',collect:()=>({id:$('input[name=drafts]:checked').value,action:qv('draftAction')})})
 if(!value)return
 const item=drafts.find(t=>t.id===value.id)
 if(value.action==='discard'){
  if(!await confirmAction('丢弃草稿',item.title+(item.linked?'\n原版会话的委派请求将回到首页。':''),'丢弃',true))return
  await call('discardPlan',{id:item.id,stamp:item.stamp})
  if(UI.draft.planId===item.id)UI.draft=freshDraft()
  await on.home();return
 }
 if(!await canReplace())return
 const p=await call('openPlan',{id:item.id})
 if(p.parentSid&&UI.draft?.parentSid&&p.parentSid!==UI.draft.parentSid){toast('这份草稿属于另一个主会话，请在原主会话中打开。',true);return}
 if(!p.parentSid&&!p.requestId)p.parentSid=UI.draft?.parentSid
 const ids=models().map(x=>x[0]),missing=![p.model,...(p.mode==='discuss'?[p.reviewer,...(p.room?.seats||[]).map(s=>s.model)]:[])].every(id=>ids.includes(id))
 if(missing&&ids.length){
  p.model=ids[0]||'';p.reviewer=ids[1]||ids[0]||''
  if(p.room)p.room.seats.forEach((s,i)=>{if(!ids.includes(s.model))s.model=ids[i%ids.length]})
  await modal('原模型已不可用','<p>已恢复条目，请重新核对模型设置后再启动。</p>',{ok:'知道了',cancel:''})
 }
 UI.draft=freshDraft({...p,origin:'saved',modified:true})
 nav('preview')
}
