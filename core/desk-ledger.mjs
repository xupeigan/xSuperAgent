// Bounded receipt history. No text supplied by a model, window, chat or dictation is stored here.
import {join} from 'node:path'
import {jsonFile,now} from './lib.mjs'
const labels={
 draft:'接到草稿',revise:'已改口，旧提议失效',capture:'本机预览',speech:'本机转写',probe:'测试图通过',
 read:'只读回答',approval:'待确认',running:'已授权，等待回执',sent:'已发定向消息，效果待核对',
 readBack:'文字读回一致',after:'操作后本机预览',done:'结束本轮',stop:'已接管',expired:'预览失效',
 interrupted:'窗口关闭，本轮停止',uncertain:'结果未知，请核对目标窗口',error:'中断',clear:'已清空'
}
export const actionName={fill:'填写',click:'单击',scroll:'滚动'}
export class DeskLedger{
 constructor(store){
  this.store=store
  this.file=join(store.progress,'desktop','进度.md')
  this.key='desktop-ledger-v1'
  this.rows=store.get(this.key,[]).filter(r=>Object.hasOwn(labels,r.kind)&&/^[a-f0-9]{8}$/.test(r.id)).slice(0,100)
  const previous=this.rows[0]
  if(previous&&['running','capture','approval','after','draft','revise','speech'].includes(previous.kind)){
   this.record(previous.id,previous.kind==='running'?'uncertain':'interrupted',previous.action)
  }
 }
 record(id,kind,action='',code='',required=false){
  if(!Object.hasOwn(labels,kind)||!id)return
  const item={when:now(),id:id.slice(0,8),kind,action:Object.hasOwn(actionName,action)?action:'',code:/^[A-Z0-9_]{2,48}$/.test(code)?code:''}
  const next=[item,...this.rows].slice(0,100)
  try{this.store.set(this.key,next);this.rows=next}catch{
   this.failed=true
   if(required)throw Object.assign(Error('JOURNAL'),{code:'JOURNAL'})
   return
  }
  this.store.log('desktop_'+kind.toLowerCase(),{code:item.code})
  try{
   jsonFile(this.file,['# 桌面助手进度','','只记最近 100 条事件。未收到结果时请核对目标窗口。重启不会继续操作。','','| 时间 | 本轮 | 动作 | 记录 | 编号 |','|---|---|---|---|---|',
    ...this.view(100).map(r=>'| '+[new Date(r.when).toLocaleString('zh-CN',{hour12:false}),r.id,r.action,r.label,r.code].join(' | ')+' |'),''].join('\n'))
   this.failed=false
  }catch{this.failed=true;this.store.log('progress_error',{code:'DESK_MD'})}
 }
 view(n=10){return this.rows.slice(0,n).map(r=>({id:r.id,when:r.when,label:labels[r.kind],action:actionName[r.action]||'',code:r.code}))}
}
