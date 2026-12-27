// A synthetic 0.7-style store without the new link tables. Do not open real user data.
import {mkdtempSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {Store} from '../core/store.mjs'
import {SessionTree} from '../core/sessions.mjs'
import {Runner} from '../core/runner.mjs'
import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(process.env.WB_DEV_HOME,'会话迁移 '))
const batch=(id,title,n,sid)=> {
 const b={id,mode:'work',created:Date.now(),title,modelLabel:'本机验证',model:'unit',goal:'核对资料',policy:{},total:n}
 const rows=Array.from({length:n},(_,i)=>({id:id+'-'+(i+1),batch:id,n:i+1,revision:1,ref:'CASE-'+i,title:'案例 '+(i+1),
  state:i===n-1?'blocked':'done',summary:'已查阅',body:'大段独立材料'.repeat(380),sources:[{path:'example.txt',start:4,end:15}]}))
 store.create(b,rows,null,null,'test-'+id,null,null,sid)
 return id
}
const a='session-aaaa',b='session-bbbb',orphan='000000000001'
let store=new Store(dir)
batch(orphan,'升级前的批次',500)
const tid=orphan+'-9'
for(let i=0;i<35;i++)store.line(orphan,tid,'answer','依据 '+i,'真实作业内容不会出现在索引 '+i)
store.set('release','0.7.0')
store.close()
store=new Store(dir)
let tree=new SessionTree(store)
const prior=new DatabaseSync(join(dir,'backups',readdirSync(join(dir,'backups'))[0],'tasks.sqlite'),{readOnly:true})
assert.equal(prior.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='super_sessions'").get().n,0)
assert.equal(prior.prepare("SELECT COUNT(*) n FROM tasks").get().n,500);prior.close()
const index=()=>tree.index().rows
const legacy=index()[0]
assert.equal(legacy.sid,'')
assert.equal(legacy.highlight.n,500)
assert.equal(legacy.counts.done,499)
assert(!JSON.stringify(legacy).includes('大段独立材料'))
tree.register({sid:a,batch:orphan})
tree.register({sid:a,batch:orphan})
assert.equal(index().length,1)
assert.equal(tree.parent(a).title,'升级前的批次')
assert.throws(()=>tree.register({sid:b,batch:orphan}))
assert.equal(index().length,1)
assert.throws(()=>tree.register({sid:'wb-0001'}))
tree.register({sid:b,title:'另一个主会话'})
const children=p=>tree.query({kind:'children',sid:a,batch:orphan,...p})
const first=children({})
assert.equal(first.rows[0].n,500)
assert.equal(first.rows.length,40)
assert(first.more&&!JSON.stringify(first).includes('大段独立材料'))
assert.equal(children({limit:80}).rows.length,80)
assert.equal(children({skip:480}).rows.length,20)
const all=Array.from({length:13},(_,i)=>children({skip:i*40}).rows).flat()
assert.equal(new Set(all.map(r=>r.n)).size,500)
const item={kind:'child',sid:a,batch:orphan,n:9}
assert.throws(()=>tree.read({...item,sid:b}))
assert.throws(()=>tree.read({...item,n:999}))
assert.equal(tree.read(item).messages.length,8)
assert.equal(tree.read(item).sources[0].path,'example.txt')
const seq=[]
let before=0
for(let i=0;i<6;i++){
 const p=tree.read({...item,before})
 seq.unshift(...p.messages.map(r=>r.seq));before=p.messages[0].seq
 if(!p.more)break
}
assert.equal(seq.length,35);assert.equal(new Set(seq).size,35)
assert.deepEqual(seq,[...seq].sort((x,y)=>x-y))
const next=batch('000000000002','第二轮',1,a)
assert.equal(store.fromSession(a).id,next)
assert.equal(store.fromSession(b,orphan),null)
assert.equal(index().find(r=>r.sid===a).batches.length,2)
tree.read({kind:'switch',sid:a,batch:orphan})
assert.equal(store.fromSession(a).id,orphan)
assert.throws(()=>tree.read({kind:'switch',sid:b,batch:orphan}))
const plan=store.savePlan({parentSid:a,title:'待确认',goal:'只读检查',rows:[{use:true,title:'草稿条目',body:'材料'}]})
assert.equal(store.openPlan(plan.id).parentSid,a)
assert.throws(()=>store.create({...store.batch(next),id:'000000000003'},[],null,null,'test-attachment',plan.id,plan.stamp,b))
assert.equal(store.openPlan(plan.id).parentSid,a)
const req=store.incoming(a,{action:'preview',goal:'合成委派',lines:'合成'})
assert.throws(()=>store.create({...store.batch(next),id:'000000000003'},[],req,null,'test-attachment',null,null,b))
assert(store.inbox().some(i=>i.id===req))
assert.equal(store.batch('000000000003',false),null)
assert.match(readFileSync(store.flush(orphan),'utf8'),/升级前的批次/)
assert.equal(tree.query({kind:'owner',batch:next}),a)
tree.read({kind:'switch',sid:a,batch:next})
const old=store.batch(next)
store.putBatch({...old,archived:true})
assert.equal(store.fromSession(a).id,orphan)
assert.equal(store.fromSession(a,next).id,next)
assert.equal(index().find(r=>r.sid===a).batches.length,1)
assert.throws(()=>tree.read({...item,batch:next,n:1}))
store.close()
store=new Store(dir);tree=new SessionTree(store)
assert.equal(store.db.prepare('pragma integrity_check').get().integrity_check,'ok')
assert.equal(tree.read(item).messages.length,8)
assert.equal(index().find(r=>r.sid===a).current,orphan)
assert.equal(store.workingCount(),0)
const run=new Runner(store,Object.assign(new EventEmitter(),{ready:false,profiles:[]}),{get:()=>null})
assert.match(await run.fromChat({action:'progress',items:'#9'},a),/#9/)
assert.doesNotMatch(await run.fromChat({action:'progress',items:'#9',batch:orphan},b),/案例 9/)
store.close()
console.log('PASS old backup, 500 children, 35 records, isolated grants, restart and scoped lookup')
