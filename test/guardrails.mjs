import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {Store} from '../core/store.mjs'
import {ProjectTools,permissions,validatePolicy,schemas} from '../core/tools.mjs'
import {parseOffThread,workbook,delimited} from '../core/imports.mjs'
import {requires} from '../core/lib.mjs'
const temp=mkdtempSync(join(process.env.WB_DEV_HOME,'批次 测试 ')),project=join(temp,'示例'),data=join(temp,'资料')
mkdirSync(project);mkdirSync(join(project,'src'))
writeFileSync(join(project,'src','入口.js'),'const sum=(a,b)=>a-b\r\nmodule.exports=sum\r\n')
writeFileSync(join(project,'demo.test.cjs'),"const assert=require('node:assert');assert.equal(require('./src/入口.js')(2,3),5)")
writeFileSync(join(project,'other.txt'),'secret-outside')
writeFileSync(join(project,'src','.env'),'TEST_VALUE=secret')
const policy=validatePolicy({root:project,reads:['src'],write:true,writes:['src'],writeFor:[5,9],tests:['node'],testFor:[5,9],trusted:true},24,data)
const store=new Store(data),pt=new ProjectTools(store),b={policy}
const task=n=>({n,revision:1,attempt:1,batch:'trial',id:''+n})
const context=n=>({task:task(n),policy:permissions(b,task(n)),signal:new AbortController().signal,fresh(){},seen:new Map()})
const tc=context(5),t2=context(9),read=context(2)
const path='src/入口.js'
const run=(c,n,p)=>pt.run(c,n,p)
try{
 assert.deepEqual(schemas(read.policy).map(s=>s.name),['need_user','work_list','work_search','work_read'])
 assert.match(await run(read,'work_list',{}),/入口.js/)
 assert.match(await run(read,'work_search',{query:'sum'}),/入口.js:1/)
 assert.doesNotMatch(await run(read,'work_search',{query:'secret'}),/TEST_VALUE|other.txt/)
 for(const name of ['other.txt','../other.txt','src/../other.txt','src/.env',project,'src/入口.js:x']){
  await assert.rejects(run(tc,'work_read',{path:name}),e=>e.code==='SCOPE')
 }
 await assert.rejects(run(read,'work_edit',{path,before:'a-b',after:'a+b'}),e=>e.code==='SCOPE')
 await assert.rejects(run(read,'work_test',{preset:'node'}),e=>e.code==='SCOPE')
 await assert.rejects(run(tc,'work_edit',{path,before:'a-b',after:'a+b'}),e=>e.code==='READ_FIRST')
 await assert.rejects(run(tc,'work_test',{preset:'npm'}),e=>e.code==='SCOPE')
 await run(t2,'work_read',{path})
 assert.match(await run(tc,'work_test',{preset:'node'}),/退出码 1/)
 await run(tc,'work_read',{path})
 await run(tc,'work_edit',{path,before:'a-b\nmodule',after:'a+b\nmodule'})
 assert.match(await run(tc,'work_test',{preset:'node'}),/退出码 0/)
 await assert.rejects(run(t2,'work_edit',{path,before:'a-b',after:'a+b'}),e=>e.code==='CHANGED')
 assert.ok(readFileSync(join(project,path),'utf8').includes('a+b\r\n'))
 assert.equal(store.receipts(tc.task.id).length,3)
 assert.equal(await run(tc,'work_create',{path:'src/新建.md',content:'新说明'}).then(s=>s.includes('已创建')),true)
 await assert.rejects(run(tc,'work_create',{path:'src/新建.md',content:'覆盖'}))
 assert.equal(readFileSync(join(project,'src/新建.md'),'utf8'),'新说明')
 console.log('scope, conflict, known failure, edit, real test, receipts OK')
 const csv=await parseOffThread(Buffer.from('编号,标题,详情\r\n3,"中文, A","第一行\n第二行"\r\n5,"A""B",end'),'查.csv')
 assert.equal(csv.rows.length,3);assert.deepEqual(csv.rows[1].cells,['3','中文, A','第一行\n第二行']);assert.equal(csv.rows[2].row,4)
 const {zipSync,strToU8}=requires('fflate')
 const x=zipSync({
  'xl/workbook.xml':strToU8('<workbook><sheets><sheet name="甲" r:id="r1"/><sheet name="乙" r:id="r2"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels':strToU8('<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="worksheets/sheet2.xml"/></Relationships>'),
  'xl/sharedStrings.xml':strToU8('<sst><si><t>任务</t></si></sst>'),
  'xl/worksheets/sheet2.xml':strToU8('<worksheet><sheetData><row r="5"><c r="B5" t="s"><v>0</v></c><c r="C5" t="inlineStr"><is><t>审核中文</t></is></c></row></sheetData></worksheet>')
 })
 const sheet=await parseOffThread(x,'样例.xlsx',1)
 assert.deepEqual(sheet.sheets,['甲','乙']);assert.deepEqual(sheet.rows[0],{row:5,cells:['','任务','审核中文']})
 assert.equal(delimited('任务一\n任务二').length,2)
 assert.equal(delimited('1\tabc\n2\t交易').length,2)
 console.log('xlsx, quoted CSV, TSV and text passed')
}finally{store.close()}
