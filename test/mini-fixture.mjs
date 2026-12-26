import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const here=dirname(fileURLToPath(import.meta.url))
export const sleep=ms=>new Promise(r=>setTimeout(r,ms))
export async function wait(test,deadline=15000){
 const until=Date.now()+deadline
 do{const x=await test();if(x)return x;await sleep(35)}while(Date.now()<until)
 throw Error('Synthetic test deadline exceeded')
}
export function sample(file){
 const wav=readFileSync(file)
 assert.equal(wav.toString('ascii',0,4),'RIFF')
 let pos=12
 while(pos+8<wav.length){
  const chunk=wav.toString('ascii',pos,pos+4),n=wav.readUInt32LE(pos+4);pos+=8
  if(chunk==='fmt '){
   assert.equal(wav.readUInt16LE(pos),1)
   assert.equal(wav.readUInt16LE(pos+2),1)
   assert.equal(wav.readUInt32LE(pos+4),16000)
   assert.equal(wav.readUInt16LE(pos+14),16)
  }
  if(chunk==='data')return wav.subarray(pos,pos+n).toString('base64')
  pos+=n+(n%2)
 }
 throw Error('Expected 16 kHz PCM')
}
export async function fixture(){
 const dir=mkdtempSync(join(process.env.WB_DEV_HOME||tmpdir(),'panel-'))
 const file=join(dir,'Fixture.exe')
 execFileSync(join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/t:exe','/platform:x64','/out:'+file,join(here,'MiniFixture.cs')],{windowsHide:true})
 const child=spawn(file,[],{windowsHide:true,stdio:['pipe','pipe','ignore']})
 const updates=[]
 createInterface({input:child.stdout}).on('line',v=>updates.push(v))
 child.stdin.on('error',()=>{})
 await wait(()=>updates.includes('ready'))
 assert(child.pid>0)
 return {dir,updates,pid:child.pid,command:async text=>{
   const before=updates.length
   child.stdin.write(text+'\n')
   await wait(()=>updates.slice(before).includes('ack '+text))
  },quit:async()=>{child.stdin.end('quit\n');await wait(()=>child.exitCode!==null)}}
}
