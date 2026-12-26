import {join,dirname}from'node:path';import{readFileSync,statSync,readdirSync}from'node:fs';import{zstdDecompressSync}from'node:zlib'
const d=join(process.env.MEM_SEED,'harness','sessions')
// Only the runner's new, locally generated history is accepted.
assert.ok(d.startsWith(process.env.MEM_LAB+'\\大历史 '))
const files=readdirSync(d,{recursive:true}).map(i=>join(d,i)).filter(i=>i.endsWith('.zstd')).sort((a,b)=>statSync(b).size-statSync(a).size)
const src=files[0]
const rows=zstdDecompressSync(readFileSync(src)).toString().trim().split('\n').map(JSON.parse)

import {mkdirSync,writeFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {zstdCompressSync,constants} from 'node:zlib'
import assert from 'node:assert/strict'
const enc=x=>'--'+x.replace(/[:]/g,'').replace(/[\\/]/g,'-').replace(/[^a-zA-Z0-9_-]/g,c=>'~'+c.charCodeAt(0).toString(16).padStart(4,'0').toUpperCase())+'--'
assert.equal(enc(rows[0].cwd),dirname(dirname(src)).slice(d.length+1))
const template=rows.slice(0,27)
assert.equal(template[26].data.turn,2)
assert.equal(template[26].type,'turn/end')
assert.ok(rows.some(x=>x.type==='assistant/message'&&x.data.message.content[0].text.includes('回复标记-96-END')))
const oldData=process.env.MEM_SEED
const alt=template.slice(19,27)
export async function seed(data,q,scenario){
 const desc=[],sessionIds=[]
 const small=scenario.startsWith('history-cn')
 const cn=small||scenario.includes('chinese')
 const n=small?96:900
 const cwd=join(data,'profile','Documents','deepseek-harness','default-workspace')
 mkdirSync(cwd,{recursive:true})
 const base=Date.now()-(n+2)*1100-15000
 for(let num=1;num<=(small?1:6);num++){
  const label='MEM-TEST-'+num
  const id='session-'+randomUUID()
  sessionIds.push(id)
  const start=base+num*1000
  const dir=join(data,'harness','sessions',enc(cwd),id)
  mkdirSync(dir,{recursive:true})
  const records=[{...template[0],id,cwd,createdAt:start}]
  let chars=0
  for(let j=1;j<=n;j++){
   const turn=structuredClone(j===1?template.slice(1,19):alt)
   const uid=randomUUID(),rpc=randomUUID(),rid=randomUUID()
   const userText=label+' question '+j
   let reply=''
   if (small)reply=rows.find(x=>x.type==='assistant/message'&&x.data.turn===j).data.message.content[0].text
   else if (cn)reply='### 复核记录 '+j+'\n\n'+('合成历史仅作性能复核，核对金额、时间、条款和变更回执。'.repeat(115)).slice(0,2980)
   else reply='R25 response '+j+'\n\n'+('Historical explanation '+(j-1)+'. ').repeat(Math.ceil(3000/28))
   reply+='\n\nEND-'+num+'-'+j+'-OK'
   chars+=reply.length
   for(const e of turn){
    if(e.data?.turn)e.data.turn=j
    if(e.type==='session/title')e.data.title=label
    const msg=e.type==='user/message'&&e.data.source.kind==='user'?e.data:e.type==='agent/inbox/spliced'?e.data.inserted[0]:null
    if(msg){msg.content[0].text=userText;msg.source.rpcId=rpc;msg.id=uid}
    e.seq=records.length-1
    e.time=start+1100*(j-1)+records.length-8*(j-1)+10
    if(e.type==='assistant/message'){
     e.data.message.id=randomUUID()
     e.data.message.content[0].text=reply
     e.data.message.source.replayState.response.responseId=rid
     for(const piece of e.data.stream){
      if(piece.type==='text-chunks'){piece.texts=[reply];piece.time0=e.time}
      if(piece.chunk?.block?.text)piece.chunk.block.text=reply
      if(piece.chunk?.replayState)piece.chunk.replayState.response.responseId=rid
      if(piece.time)piece.time=e.time
     }
    }
    records.push(e)
   }
  }
  assert.equal(records.at(-1).data.turn,n)
  assert.ok(records.every((row,i)=>!i||row.seq===i-1))
  const text=records.map(e=>JSON.stringify(e)).join('\n').replaceAll(JSON.stringify(oldData).slice(1,-1),JSON.stringify(data).slice(1,-1)).replaceAll(template[0].id,id)+'\n'
  const lines=text.trimEnd().split('\n')
  const pack=chunk=>zstdCompressSync(Buffer.from(chunk+'\n'),{params:{[constants.ZSTD_c_checksumFlag]:1}})
  const blocks=[pack(lines[0])]
  for (let t=1;t<lines.length;t+=8)blocks.push(pack(lines.slice(t,t+8).join('\n')))
  const compressed=Buffer.concat(blocks)
  assert.equal(zstdDecompressSync(compressed).toString(),text)
  writeFileSync(join(dir,'session.v4.jsonl.zstd'),compressed,{flag:'wx'})
  const seq=records.at(-1).seq
  const identity={formatVersion:4,createdAt:start,cwd,isSeeded:false,inheritedEventCount:0}
  const cached=val=>({ver:1,seq,val})
  const cache={version:7,record:{identity,rows:{title:cached(label),titleSnapshot:cached({title:label,messageSeqs:[8],source:{kind:"fallback"},eventSeq:14,updatedAt:records[15].time}),sessionListMetadata:cached({blank:false,lastPromptAt:records.at(-4).time})}}}
  const proj=join(data,'harness','storages','session_projcache','sessions')
  mkdirSync(proj,{recursive:true})
  writeFileSync(join(proj,id+'.json'),JSON.stringify(cache),{flag:'wx'})
  desc.push({label,turns:n,chars,events:records.length-1,fileBytes:compressed.length})
 }
 const storage=join(data,'harness','storages')
 mkdirSync(storage,{recursive:true})
 const key=randomUUID()
 const workspace={unit:{name:'workspace',version:2},global:{initialized:true,workspaceIds:[key],archivedSessionIds:[],pinnedSessionIds:[],defaultWorkspaceId:key},tables:{workspaces:{[key]:{path:cwd,title:'default-workspace',sessionIds,createdAt:new Date(base).toISOString(),updatedAt:new Date().toISOString()}}}}
 writeFileSync(join(storage,'workspace.json'),JSON.stringify(workspace,null,2),{flag:'wx'})
 console.log('Seeded',desc.length,'histories',n,'turns',desc[0].chars,'chars/session')
 writeFileSync(join(q,'history.json'),JSON.stringify(desc,null,2))
}
