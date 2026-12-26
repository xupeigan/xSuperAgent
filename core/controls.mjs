import {check,cut,hash,UserError} from './lib.mjs'

// Deliberately small grammar. Never let the planner or imported text update grants.
export const verbs={pause:'暂停',resume:'继续',retry:'重试',priority:'优先处理',cancel:'取消',scope:'修改要求',reply:'补充说明'}
export const eligible={
 pause:['running','queued'],resume:['paused','blocked'],retry:['failed','blocked','cancelled'],
 priority:['queued','paused','blocked','running'],cancel:['queued','running','paused','blocked','failed'],
 scope:['queued','running','paused','blocked','done','failed','cancelled'],
 reply:['queued','running','paused','blocked','done','failed']
}
const operation=/^(?:请|麻烦|先把|把|将|再|然后|并且|并|同时|接着|再把|再将|请把|请将|帮我|请帮我){0,3}(优先处理|优先排查|优先做|优先看|提前处理|先处理|先做|先查|先看|优先|提前|暂停执行|暂停处理|先暂停|暂停|停下|先停|恢复执行|恢复处理|恢复|继续执行|继续处理|继续|重试|重做|重新执行|取消任务|取消|补充说明|补充|修改要求|改要求|调整要求)/
const verbKey=s=>/暂停|停下|先停/.test(s)?'pause':/恢复|继续/.test(s)?'resume':/重试|重做|重新执行/.test(s)?'retry':/取消/.test(s)?'cancel':/优先|提前|先处理|先做|先查|先看/.test(s)?'priority':s.startsWith('补充')?'reply':'scope'
const norm=v=>v.normalize('NFKC').replace(/[\s\u3000]+/g,' ').trim()
const numRE=/^((?:(?:第|序号|#)\s*)?\d+(?:(?:\s*(?:[,，、和及与]|至|到|[-~—])\s*)(?:(?:第|#)\s*)?\d+)*)\s*(?:个|条|项|号)?\s*(?:任务|事项|条目|个缺陷)?/
function select(s,items){
 const match=s.match(numRE)
 if(match){
  const numbers=new Set()
  for(const part of match[1].replace(/第|序号|#| /g,'').split(/[、和与及,，]/)){
   const range=part.split(/[-~到至—]/).map(Number)
   const a=range[0],b=range.at(-1)
   check(range.length<=2&&a>0&&b>=a&&b<=items.length,'序号不在当前清单内，请检查要调整的任务。')
   for(let n=a;n<=b;n++)numbers.add(n)
  }
  return {numbers:[...numbers],rest:s.slice(match[0].length).trim()}
 }
 const subset=s.match(/^(?:所有|全部)?(已暂停|暂停中|失败|排队中|正在执行|待决定)(?:的)?(?:任务|项|条目)$/)
 if(subset){
  const required={'已暂停':'paused','暂停中':'paused','失败':'failed','排队中':'queued','正在执行':'running','待决定':'blocked'}[subset[1]]
  return {numbers:items.filter(t=>t.state===required).map(t=>t.n),rest:''}
 }
 const all=s.match(/^(全部|所有|整批|这一批)(?:的)?(任务|事项|项目|条目)?/)
 if(all)return {numbers:items.map(t=>t.n),rest:s.slice(all[0].length).trim()}
 return null
}
function parsePart(part,items){
 let s=norm(part).replace(/^(?:接着|然后|再|同时|并且|请|帮我|把|将)\s*/g,'').trim()
 check(s&&!/(?:不|不要|别|无需|不用|禁止|暂不|除了|除外|以外|之外|排除|取消暂停|防止|不要再|不再)\s*(?:再|去|做|让我)?(?:暂停|恢复|优先|重试|继续|取消|先做|停下|重做)|除了|排除|以外|不要|不许|禁止|其余|剩下|其他|跳过|保留|除.+外|[?？]/.test(s),'这句话里有否定、排除或不明确的范围。请改用明确序号，或直接勾选相应任务。')
 let prefix=s.match(operation),act,targets,rest
 if(prefix){
  act=verbKey(prefix[1]);s=s.slice(prefix[0].length).replace(/^\s*(?:把|将)?\s*/,'')
  targets=select(s,items)
  if(!targets&&s&&['priority','pause','retry','resume'].includes(act)){
   const tag=s.replace(/^(?:标题包含|关键词|编号为|编号|含有|包含|与|关于|和)\s*/,'').replace(/(?:相关的?|类的?|方面的?|的)?(?:缺陷|任务|问题|事项|条目)?$/,'').replace(/^[「“"]|[」”"]$/g,'').trim().toLowerCase()
   check(tag.length>=2&&tag.length<=50&&!/[,，、。;；]|暂停|取消|继续|重试|优先|全部|所有/.test(tag),'请用序号或具体关键词指定范围。')
   const exact=items.filter(t=>norm(String(t.ref||'')).toLowerCase()===tag)
   const matched=exact.length?exact:items.filter(t=>[t.title,t.ref,t.body].some(v=>norm(String(v||'')).toLowerCase().includes(tag)))
   targets={numbers:matched.map(t=>t.n),rest:''}
  }
  rest=targets?.rest
 }else{
  targets=select(s,items)
  if(targets){
   const tail=targets.rest.replace(/^[,，:：\s]+/,'')
   const code=tail.match(operation)
   act=code?verbKey(code[1]):'scope';rest=code?tail.slice(code[0].length).trim():tail
  }
 }
 check(targets?.numbers.length&&act,'没找到要调整的条目。可以说“暂停第 3 项，先做支付类”，也可以直接勾选。')
 const message=(rest||'').replace(/^(?:\s*[改转]为|\s*[:：])\s*/,'').trim()
 if(act==='scope'||act==='reply')check(message,'请写清新的要求或补充内容。')
 else check(!message||/^(?:的)?(?:任务|事项|条目|一下|吧|执行|处理|的任务|的处理)$/.test(message),'这句指令没有读完整。请分开填写，或使用任务勾选。')
 return {action:act,numbers:targets.numbers,text:message}
}
export function commandPreview(raw,items){
 const text=cut(raw,4000)
 check(text&&String(raw).trim().length<=4000,'请输入 4000 字以内的调整要求。')
 const parts=text.replace(/[。；;，,]\s*$/,'').split(/[\n；;。]+|[,，]\s*(?=(?:然后|接着|再|并且|同时|请|并|暂停|重试|优先|继续|恢复|取消|先做|先查|先看|先处理|提前|补充|修改要求|调整要求|将第|把第|第\d+\s*项(?:暂停|优先|恢复|取消|重试)))/).map(s=>s.trim()).filter(Boolean)
 check(parts.length&&parts.length<=12,'每次最多调整 12 组任务。')
 const plan=parts.map(s=>parsePart(s,items))
 const seen=new Map()
 for(const row of plan){
  const skipped=[],nums=[]
  for(const n of row.numbers){
   const t=items[n-1]
   check(t?.n===n,'条目序号已变化，请重新打开。')
   if(t.state&&!eligible[row.action].includes(t.state)){skipped.push(n);continue}
   const prev=seen.get(n)
   if(prev){
    if(row.action==='priority'&&prev==='pause'){skipped.push(n);continue}
    if(row.action==='priority'&&prev==='priority'){skipped.push(n);continue}
    throw new UserError('第 '+n+' 项被指定了多种操作，请拆开核对。')
   }
   seen.set(n,row.action);nums.push(n)
  }
  row.numbers=nums;row.skipped=skipped
 }
 check(seen.size,'命中的条目目前都无法执行这些操作，请检查任务状态。')
 const version=hash(JSON.stringify([text,plan,items.filter(t=>seen.has(t.n)).map(t=>[t.id,t.revision,t.state,t.title,t.priority])]))
 return {action:plan.length===1?plan[0].action:'compound',text:plan.length===1?plan[0].text:text,numbers:[...seen.keys()],plan,version}
}
