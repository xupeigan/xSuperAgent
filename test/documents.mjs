// Exercise mixed source materials as evidence. No importer or user profile.
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,copyFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {ProjectTools,validatePolicy,permissions,inspectSources,localDocumentPath} from '../core/tools.mjs'
import {readDocument} from '../core/documents.mjs'
import {requires,hash} from '../core/lib.mjs'
const {zipSync,strToU8}=requires('fflate')
const base=mkdtempSync(join(process.env.WB_DEV_HOME,'工作资料 ')),root=join(base,'项目'),scope=join(root,'说明')
mkdirSync(scope,{recursive:true})
const container=entries=>zipSync(Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,strToU8(v)])))
const xlsx=join(scope,'合同.xlsx')
copyFileSync(new URL('../examples/sample.xlsx',import.meta.url),xlsx)
const word=container({'word/document.xml':'<w:document><w:body><w:p><w:r><w:t>第一项</w:t></w:r><w:r><w:t> 复核</w:t></w:r><w:del><w:t>旧版文字</w:t></w:del></w:p><w:tbl><w:tr><w:tc><w:p><w:t>本地资料 43</w:t></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'})
writeFileSync(join(scope,'条款.docx'),word)
writeFileSync(join(root,'不在授权范围.docx'),word)
const slides=container({
 'ppt/presentation.xml':'<p:presentation><p:sldIdLst><p:sldId r:id="b"/><p:sldId r:id="a"/></p:sldIdLst></p:presentation>',
 'ppt/_rels/presentation.xml.rels':'<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="/ppt/slides/slide2.xml"/></Relationships>',
 'ppt/slides/slide1.xml':'<p:sld><a:p><a:r><a:t>第二页内容</a:t></a:r></a:p></p:sld>',
 'ppt/slides/slide2.xml':'<p:sld><a:p><a:r><a:t>第一页内容</a:t></a:r></a:p></p:sld>'
})
writeFileSync(join(scope,'展示.pptx'),slides)
const batch={policy:validatePolicy({root,reads:['说明'],requireRead:true},1,join(base,'local'))}
const tool=new ProjectTools({}),task={id:'1',batch:'demo',n:1,revision:1,attempt:1}
const ctx={task,policy:permissions(batch,task),seen:new Map(),fresh(){},signal:new AbortController().signal}
const read=(path,options={})=>tool.run(ctx,'work_read',{path,...options})
assert.equal(localDocumentPath(root,'说明/合同.xlsx'),xlsx)
assert.equal(localDocumentPath(root,xlsx),xlsx)
for(const path of ['../合同.xlsx','.git/合同.xlsx','说明/../合同.xlsx','说明/文件.zip','C:\\elsewhere\\data.docx']){
 assert.throws(()=>localDocumentPath(root,path),e=>e.code==='SCOPE')
}
await assert.rejects(read('不在授权范围.docx'),e=>e.code==='SCOPE')
await assert.rejects(read('说明/条款.docx',{page:2}))
const none=await read('说明/条款.docx',{start:500})
assert.match(none,/此范围无/)
assert.equal(ctx.sources,undefined)
const terms=await read('说明/条款.docx')
assert.match(terms,/第一项 复核/)
assert.match(terms,/本地资料 43/)
assert.doesNotMatch(terms,/旧版文字/)
const excerpt=await read('说明/合同.xlsx',{page:2,start:2,lines:1})
assert.match(excerpt,/工作表 2「需求复核」行/)
assert.match(excerpt,/REQ-001/)
assert.doesNotMatch(excerpt,/REQ-002|BUG-001/)
assert.match(excerpt,/从 3 开始/)
assert.match(await read('说明/展示.pptx',{page:1}),/第一页内容/)
assert.match(await read('说明/展示.pptx',{page:2}),/第二页内容/)
assert.equal(ctx.seen.size,0)
assert.equal(ctx.sources.length,4)
assert.deepEqual(ctx.sources.map(v=>[v.start,v.end]),[[1,2],[2,2],[1,1],[1,1]])
task.sources=ctx.sources
const latest=await inspectSources(batch,task)
assert.deepEqual(latest.map(r=>r.status),Array(4).fill('same'))
assert.equal(latest[1].location,'工作表 2「需求复核」行')
assert.equal(hash(readFileSync(xlsx)),task.sources[1].digest)
const invalid=container({'word/document.xml':'<!DOCTYPE a><a><t>invalid</t></a>'})
await assert.rejects(readDocument(invalid,'bad.docx'))
await assert.rejects(readDocument(Buffer.from('invalid'),'bad.docx'))
assert.throws(()=>readDocument(slides,'test.pptx',{page:0}))
assert.throws(()=>readDocument(new Uint8Array(12*1024*1024+1),'large.xlsx'))
const cancel=new AbortController()
const job=readDocument(slides,'test.pptx',{},cancel.signal)
cancel.abort()
await assert.rejects(job,{name:'AbortError'})
console.log('PASS workspace scope, document excerpts, sheet and slide order, evidence, size and cancellation')
