'use strict'
// Room editing belongs to the personal panel. No stock chat selectors or plug-in globals.
const roleSamples=[
 ['主分析','提出可执行的方案，列明依据和假设。'],
 ['质疑者','找反例、证据缺口和容易遗漏的边界条件。'],
 ['验证者','给出能区分不同判断的最短验证步骤。'],
 ['实施者','核对改动范围、代价和回退方式。'],
 ['使用者','从实际使用流程检查效果和遗漏场景。'],
 ['评审者','核查结论能否追溯到原始材料。']
]
const seatField=i=>i===0?'owner':i===1?'reviewer':'roomModel'+i
function defaultSeat(i,d){
 const [role,focus]=roleSamples[i]
 return {role,focus,model:i===0?d.model:i===1?d.reviewer:models()[i%models().length]?.[0]}
}
function keepRoom(d){
 if(!d.room||!$('#roomStyle'))return
 d.room.style=qv('roomStyle')
 d.room.seats=d.room.seats.map((s,i)=>({role:qv('roomRole'+i,s.role),focus:qv('roomFocus'+i,s.focus),model:qv(seatField(i),s.model)}))
}
function discussionOptions(d){
 const seats=d.room?.seats,length=seats?.length||2
 const rounds=[1,2,3].map(n=>[n,n+' 轮 · 每项 '+(length*n+1)+' 次模型调用'])
 return `<section class="box col" id="discussion">
  <div class="between wrap"><h3>讨论方式</h3><div class="switch">${btn('roomMode:quick','双人复核','',seats?'':'chosen')}${btn('roomMode:room','多席讨论','',seats?'chosen':'')}</div></div>
  ${seats?`${dropdown('发言顺序','roomStyle',[['exchange','自由讨论 · 可回应前面的发言'],['blind','独立作答 · 下一轮再交换观点']],d.room.style)}
  <div class="between wrap"><h3>${length} 位成员</h3><span class="hint">第一位负责最后汇总</span></div>
  <div id="roomMembers">${seats.map((s,i)=>`<div class="room-seat">
   <div class="row tight"><span class="num">${i+1}</span>
   <input class="fill" id="roomRole${i}" value="${esc(s.role)}" aria-label="第 ${i+1} 位角色" placeholder="自定义角色" maxlength="32">
   <div class="fill">${combo(seatField(i),models(),i===0?d.model:i===1?d.reviewer:s.model,'aria-label="第 '+(i+1)+' 位模型"')}</div>
   ${i>=2?ib('roomRemove:'+i,'移除第 '+(i+1)+' 位','close'):''}</div>
   <details class="role-focus"><summary><span class="truncate">${esc(s.focus||'补充关注点')}</span></summary>${area('roomFocus'+i,s.focus,'指定要关注的证据、问题或角度',2,'aria-label="第 '+(i+1)+' 位关注点" maxlength="320"')}</details>
  </div>`).join('')}</div>
  ${length<6?btn('roomAdd','添加成员','plus','outline small'):''}
  <p class="hint">成员依次发言，完成一席就保存一次。汇总后可点名追问，也可再问全体。</p>`:
  `${dropdown('分析与汇总模型','owner',models(),d.model)}${dropdown('独立复核模型','reviewer',models(),d.reviewer)}<p class="hint">两位成员首轮独立作答，后续各轮互相核对。</p>`}
  ${dropdown('讨论轮次','rounds',rounds,d.rounds)}
  <div id="roomBudget"></div><div id="reviewInfo"></div>
  <p class="hint">成员可看到所选材料和本项相关记录。讨论不读取本地项目，也不继承修改和命令权限。</p>
 </section>`
}
function redrawRoom(){
 const node=$('#discussion')
 if(!node)return
 node.outerHTML=discussionOptions(UI.draft);reviewInfo()
}
on.roomMode=style=>{
 keepPreview()
 const d=UI.draft
 if(style==='room')d.room||=d.savedRoom||{style:'exchange',seats:[0,1,2].map(i=>defaultSeat(i,d))}
 else if(d.room){d.savedRoom=d.room;d.room=null}
 redrawRoom()
}
on.roomAdd=()=>{
 keepPreview()
 const d=UI.draft,ss=d.room.seats
 if(ss.length>=6)return
 const slot=roleSamples.findIndex(([name])=>!ss.some(s=>s.role===name))
 ss.push(defaultSeat(slot<0?ss.length:slot,d));redrawRoom()
 $('#roomRole'+(ss.length-1)).select()
}
on.roomRemove=i=>{
 keepPreview()
 const ss=UI.draft.room.seats
 if(+i>=2&&ss.length>2)ss.splice(+i,1)
 redrawRoom()
}
function reviewInfo(){
 const d=UI.draft
 if(!d||!$('#owner'))return
 const room=d.mode==='discuss'&&d.room
 const ids=d.mode!=='discuss'?[qv('owner'),...(qc('auditOn')?[qv('auditor')]:[])]:
    Array.from({length:room?.seats?.length||2},(_,i)=>qv(seatField(i)))
 const get=id=>UI.boot.models.find(m=>m.id===id)
 const active=ids.map(get).filter(Boolean)
 const same=active.some((m,i)=>active.slice(0,i).some(p=>p.id===m.id||p.endpoint===m.endpoint&&p.model===m.model))
 const routes=[...new Set(active.filter(m=>get(m.fallback)).map(m=>m.label+' → '+get(m.fallback).label))]
 if($('#routeNotice'))$('#routeNotice').innerHTML=routes.length?notice('余额不足时，本项材料可按已授权设置发给备用模型。'+routes.join('，'),'amber'):''
 if($('#reviewInfo'))$('#reviewInfo').innerHTML=same?notice('有多个角色使用同一模型，代表不同分析角度。','amber'):''
 if($('#roomBudget')){
  const n=d.rows.filter(x=>x.use).length,per=ids.length*Number(qv('rounds',1))+1,total=per*n+(qc('autoBrief')?1:0)
  $('#roomBudget').innerHTML=`<div class="soft smalltext"><b>计划调用 ${total} 次</b>　${n} 项 × 每项 ${per} 次${qc('autoBrief')?' ＋ 1 次整批汇总':''}<p class="hint">每项含一次汇总。重试、备用请求和后续追问另计。</p></div>`
 }
}
function roomReply(t,b){
 const selected=UI.seat?.key===t.id+'-'+t.revision?UI.seat.value:'all'
 const list=[['all','追问全体 · '+(b.room.seats.length+1)+' 次'],...b.room.seats.map((s,i)=>[i,'只问'+s.role+' · '+s.label+' · 1 次'])]
 return `<div class="row tight mb"><span class="hint">发给</span><div class="fill">${combo('roomTarget',list,selected,'aria-label="追问对象"')}</div></div>`
}
