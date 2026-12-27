import {MiniDriver} from '../adapters/miniskydive/driver.mjs'
import {DesktopHub} from '../core/desktop.mjs'
import {Store} from '../core/store.mjs'
import {localHint} from '../core/desktop-words.mjs'
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
assert.deepEqual(localHint('在第二行输入测试通过。\n补充或纠正　改到第三行。'),{row:3,text:'测试通过'})
assert.deepEqual(localHint('改成在第二行输入测试通过'),{row:2,text:'测试通过'})
assert.deepEqual(localHint('第十二行输入 A'),{row:12,text:'A'})
for(const text of ['随便弄一下','第四行','第零行输入文字','在第一行输入 A\n还要输入 B','请清空输入框'])assert(!localHint(text).row)
const dir=mkdtempSync(join(process.env.WB_DEV_HOME,'practice-'))
console.log(dir)
const store=new Store(dir)
const driver=new MiniDriver()
const hub=new DesktopHub({store,driver,models:{list:()=>[],get:()=>null},counts(){},notify(){},event(){}})
const go=(cmd,p={})=>hub.handle({cmd,rev:hub.rev,...p})
try{
 assert(hub.view().canPractice,'Set WB_PRACTICE to a local development build of the included test window.')
 await go('practice',{goal:'在第二行输入测试通过'})
 assert.equal(hub.s.stage,'preview',hub.s.note)
 assert([...hub.s.rows].every(w=>w.title.includes('本地练习表')))
 assert(hub.s.point&&hub.s.point.y<600&&hub.s.point.y>420,JSON.stringify(hub.s.point))
 assert(hub.s.practice)
 await assert.rejects(go('send',{mode:'read',consent:true}),{code:'LOCAL_ONLY'})
 await go('point',{...hub.s.point,text:'测试通过'})
 const rev=hub.rev
 await go('revise',{goal:'在第二行输入测试通过\n补充或纠正　改到第三行'})
 await go('practice',{goal:hub.s.goal})
 assert(hub.s.point&&hub.s.point.y>600&&hub.s.point.y<800)
 await go('point',{...hub.s.point,text:hub.view().hint.text})
 await assert.rejects(hub.handle({cmd:'confirm',rev,confirm:true}),{code:'STALE'})
 await go('confirm',{after:true,confirm:true})
 assert.equal(hub.s.stage,'after',hub.s.note)
 assert.match(hub.s.receipt,/一致/)
 writeFileSync(join(dir,'练习结果.jpg'),Buffer.from(hub.frame.picture.split(',')[1],'base64'))
 await go('finish')
 assert(!driver.practice&&!driver.vision.child&&!driver.audio.child)
 const report=readFileSync(hub.book.file,'utf8')
 assert(report.includes('读回一致')&&!report.includes('测试通过'))
 console.log('PASS local practice without a model, correction, stale nonce, real readback')
}finally{hub.close();store.close()}
