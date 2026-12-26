import {check,hash} from './lib.mjs'
import {permissions,inspectSources} from './tools.mjs'

function selected(store,id,numbers){
 const b=store.batch(id)
 check(b.mode==='work','请在工作委派中使用。')
 check(Array.isArray(numbers)&&numbers.length>0&&numbers.length<=b.total&&numbers.every(n=>Number.isInteger(n)&&n>=1&&n<=b.total),'请勾选需要处理的条目。')
 return {b,nums:[...new Set(numbers)].sort((a,b)=>a-b)}
}

// One answer may unblock several entries. Bind exactly the entries, states and grants
// displayed in the dialog. Anything that was not stopped stays outside this operation.
export function pendingReply(store,id,numbers){
 const {b,nums}=selected(store,id,numbers)
 check(!b.archived,'请先恢复已归档的批次。')
 const rows=[],stamp=[]
 for(const n of nums){
  const t=store.task(id+'-'+n)
  if(!['blocked','failed','paused'].includes(t.state)||store.doubtful(t.id))continue
  const p=permissions(b,t)
  rows.push({n,title:t.title,state:t.state,note:t.note,review:!!t.checkpoint,
   read:!!p.root,write:!!p.writes.length,test:!!p.tests.length})
  stamp.push([n,t.state,t.revision,t.note,!!t.checkpoint,p])
 }
 check(rows.length,'请选择待决定、已暂停或失败的条目。待核实的操作需要逐项确认。')
 return {rows,skipped:nums.length-rows.length,stamp:hash(JSON.stringify([id,stamp]))}
}
export function replyToWaiting(runner,p){
 const current=pendingReply(runner.store,p.id,p.numbers)
 check(p.confirmed===true&&p.stamp===current.stamp,'待处理条目或授权已有变化，请重新核对。','STALE')
 check(typeof p.text==='string'&&p.text.trim().length>0&&p.text.trim().length<=12000,'请填写 1 至 12000 字的补充说明。')
 return runner.update(p.id,current.rows.map(r=>r.n),'reply',{text:p.text})
}

// A single user-initiated, local pass. Only digests live in the per-request cache.
// Never return file text or absolute project roots to the browser.
export async function compareBatch(store,id,numbers,signal){
 const {b,nums}=selected(store,id,numbers)
 const cache={seen:new Map(),bytes:0},rows=[]
 let skipped=0,checked=0
 for(const n of nums){
  signal?.throwIfAborted()
  const tid=id+'-'+n,t=store.task(tid)
  if(t.state!=='done'){skipped++;continue}
  const matches=await inspectSources(b,t,()=>store.task(tid),cache,signal)
  const first=matches.find(x=>x.status!=='same')||matches[0]
  rows.push({n,revision:t.revision,updated:t.updated,title:t.title,ref:t.ref,
   status:first?.status||'unread',path:first?.path||'',count:matches.length,
   problems:matches.filter(x=>x.status!=='same').length})
  checked+=matches.length
  if(rows.length%12===0)await new Promise(res=>setImmediate(res))
 }
 check(rows.length,'还没有可比对的已完成条目。')
 const fresh=new Map(store.cards(id).map(x=>[x.n,x]))
 for(const r of rows){
  const t=fresh.get(r.n)
  if(!t||t.revision!==r.revision||t.updated!==r.updated||t.state!=='done'){
   r.status='stale';r.path=''
  }
 }
 return {rows,skipped,files:cache.seen.size,checked}
}
