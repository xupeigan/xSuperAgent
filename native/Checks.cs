using System;
using System.Threading.Tasks;
using System.IO;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
namespace PersonalHarness {
 internal partial class Window {
  // Invoked only with an isolated, keyless, loopback acceptance profile from test/portable.mjs.
  async Task ExpectUi(WebView2 view,string condition,string step,int ticks=150){
   for(int j=0;j<ticks&&!quitting;j++){
    if((await view.CoreWebView2.ExecuteScriptAsync("Boolean("+condition+")"))=="true")return;
    await Task.Delay(150);
   }
   throw new InvalidOperationException("Synthetic UI did not reach "+step);
  }
  async Task InsertSample(string content){
   var c=original.CoreWebView2;
   // Synthetic profiles start with a welcome sheet. It may appear shortly after
   // the editor mounts, so wait for the editable and empty state before typing.
   await Task.Delay(480);
   await ExpectUi(original,"(()=>{if(document.body.innerText.includes('预览版说明'))Array.from(document.querySelectorAll('button')).find(x=>x.innerText.trim()==='继续')?.click();return window.personalWorkbench?.focusBlank()})()","blank editor");
   original.Focus();
   await Task.Delay(160);
   await ExpectUi(original,"window.personalWorkbench?.focusBlank()","focused editor");
   await c.CallDevToolsProtocolMethodAsync("Input.insertText",Desktop.Json.Serialize(new {text=content}));
   await ExpectUi(original,"window.personalWorkbench?.hasDraft()","inserted synthetic prompt");
   await Task.Delay(230);
   await c.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent","{\"type\":\"rawKeyDown\",\"key\":\"Enter\",\"code\":\"Enter\",\"windowsVirtualKeyCode\":13}");
   await c.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent","{\"type\":\"keyUp\",\"key\":\"Enter\",\"code\":\"Enter\",\"windowsVirtualKeyCode\":13}");
  }
  async Task ExpectDock(string condition,string step,int ticks=150){
   for(int j=0;j<ticks&&!quitting;j++){
    if(dock!=null&&dock.Ready&&dock.Browser!=null&&(await dock.Browser.ExecuteScriptAsync("Boolean("+condition+")"))=="true")return;
    await Task.Delay(125);
   }
   if(dock!=null&&dock.Ready)Desktop.Trace("Dock state "+await dock.Browser.ExecuteScriptAsync("document.querySelector('#sky')?.dataset.stage"));
   throw new InvalidOperationException("Synthetic dock did not reach "+step);
  }
  async Task Snapshot(CoreWebView2 c,string name){
   await Task.Delay(150);
   using(var fs=new FileStream(Path.Combine(Desktop.CheckRoot,name+".png"),FileMode.Create,FileAccess.Write))
    await c.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
  }
  async Task VerifyDesk(){
   string qa=Desktop.CheckRoot;
   if(!Desktop.QA||!File.Exists(Path.Combine(qa,"test-desktop.txt")))return;
   if(File.ReadAllText(Path.Combine(qa,"test-desktop.txt")).Trim()!="isolated practice only")throw new InvalidOperationException("Unexpected practice scope");
   var p=panel.CoreWebView2;
   for(int i=0;i<100&&chat<3;i++)await Task.Delay(120);
   if(chat<3)throw new InvalidOperationException("Expected 3 foreground requests");
   await ExpectUi(panel,"UI.current?.counts.running===2","2 waiting background requests");
   await original.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-xsa=desk]').click()");
   await ExpectDock("document.querySelector('#sky')?.dataset.stage==='empty'&&document.querySelector('#card').hidden","floating input");
   if(open||!dock.Visible||hotWake||hotSpeak||hotStop)throw new InvalidOperationException("Unexpected dock state");
   await Snapshot(dock.Browser,"native-dock");
   // Only this isolated acceptance profile invokes the dedicated synthetic target.
   await p.ExecuteScriptAsync("void call('desktop',{cmd:'state'}).then(v=>call('desktop',{cmd:'practice',rev:v.rev,goal:'在第三行输入测试通过'}))");
   const string image="document.querySelector('#detail img')?.naturalWidth>0";
   await ExpectDock("document.querySelector('#sky')?.dataset.stage==='preview'&&document.querySelector('#value')?.value==='测试通过'&&"+image,"local practice",400);
   await Snapshot(dock.Browser,"native-dock-text");
   await dock.Browser.ExecuteScriptAsync("document.querySelector('#actions .primary').click()");
   await ExpectDock("document.querySelector('#sky')?.dataset.stage==='approval'&&document.querySelector('.field')?.textContent==='测试通过'&&"+image,"practice grant");
   if(!dock.ShowingText)throw new InvalidOperationException("No local preview");
   Desktop.Trace("NATIVE_MINI_ARMED");
   CollectMemory();
   await ExpectUi(panel,"UI.boot.memory?.desktop>0","desktop worker meter",90);
   await Snapshot(dock.Browser,"native-practice");
   for(int k=0;k<400&&!File.Exists(Path.Combine(qa,"measurement.complete"));k++)await Task.Delay(100);
   if(chat<3||!File.Exists(Path.Combine(qa,"measurement.complete")))throw new InvalidOperationException("Missing concurrent window measurement");
   await dock.Browser.ExecuteScriptAsync("document.querySelector('#actions .primary').click()");
   await ExpectDock("document.querySelector('#sky')?.dataset.stage==='after'&&document.querySelector('#message').innerText.includes('读回一致')&&"+image,"practice feedback");
   await Snapshot(dock.Browser,"native-feedback");
   SendDesk("stop");
   await ExpectDock("document.querySelector('#sky')?.dataset.stage==='interrupted'&&!document.querySelector('#detail img')","stop from dock");
   await dock.Browser.ExecuteScriptAsync("document.querySelector('#close').click()");
   for(int k=0;k<60&&dock!=null;k++)await Task.Delay(120);
   if(dock!=null||open)throw new InvalidOperationException("Unexpected dock or sheet after dismiss");
   await ExpectUi(panel,"UI.view!=='desktop'&&UI.current?.counts.running===2","unchanged work");
   if(chat<3)throw new InvalidOperationException("A chat request stopped during practice");
   Desktop.Trace("NATIVE_MINI_OK");
  }
  async Task VerifyPortable(){
   string qa=Desktop.CheckRoot;
   if(!Desktop.QA||File.ReadAllText(Path.Combine(qa,"test-flow.txt")).Trim()!="synthetic loopback only")throw new InvalidOperationException("Missing test scope");
   var p=panel.CoreWebView2;
   await ExpectUi(panel,"UI.boot.models.length===2&&UI.boot.models.every(m=>new URL(m.endpoint).origin.startsWith('http://127.0.0.1:')&&!m.hasKey)&&UI.boot.models.map(m=>m.model).join(',')==='glm-local,deepseek-local'&&!UI.list.length&&!UI.boot.inbox.length&&UI.boot.ready","isolated models",8);
   await ExpectUi(original,"document.documentElement.dataset.phChat==='1'&&typeof window.personalWorkbench?.openDraft==='function'","official chat extension");
   MarkNow();
   await ExpectUi(panel,"UI.boot.monitor&&UI.boot.memory?.complete&&UI.boot.memory.measured>=4","native counters",100);
   Desktop.Trace("NATIVE_COUNTERS_OK");
   ShowPanel(false,false);
   TellChat(new {op="showSettings",section="models"});
   await ExpectUi(panel,"UI.mounted&&UI.section==='models'&&document.querySelector('[data-go=addModel]')","models section",65);
   await Task.Delay(250);
   if(mounted!="models"||!side.Visible||seat.Width<210||seat.Height<180||!main.Bounds.Contains(side.Bounds))throw new InvalidOperationException("Settings bounds");
   await Snapshot(p,"native-models");
   await original.CoreWebView2.ExecuteScriptAsync("Array.from(document.querySelectorAll('[data-shortcut-modal=settings] nav button')).find(b=>b.innerText.includes('会话与性能'))?.click()");
   await ExpectUi(panel,"UI.mounted&&UI.section==='performance'&&document.querySelector('#concurrency')","performance section",45);
   TellChat(new {op="dismissSettings"});
   await ExpectUi(original,"!document.querySelector('[data-shortcut-modal=settings]')","dismiss settings",45);
   await ExpectUi(panel,"!UI.mounted","unseat",45);
   if(open||side.Visible)throw new InvalidOperationException("Orphan settings");
   Desktop.Trace("NATIVE_SETTINGS_OK");
   await ExpectUi(original,"document.querySelector('[data-xsa=create]')&&document.querySelector('[data-xsa=desk]')","sidebar");
   await original.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-xsa=create]').click()");
   await ExpectUi(original,"document.querySelector('[data-xsa-strip]')","parent session");
   Desktop.Trace("NATIVE_SUPERVISOR");
   await InsertSample("PACKED_ASSIGN · 读取交付说明.md 和参考.xlsx 的需求复核部分作为依据，委派 24 份合成材料。");
   await ExpectUi(original,"document.querySelector('.xsa-strip [data-xsa=incoming]')","delegation");
   await original.CoreWebView2.ExecuteScriptAsync("document.querySelector('.xsa-strip [data-xsa=incoming]').click()");
   await ExpectUi(panel,"document.querySelectorAll('.rowCheck:checked').length===24&&document.querySelector('#projectRoot')?.value===''&&UI.draft.requestId","rows");
   Desktop.Trace("NATIVE_24_PREVIEW");
   await p.ExecuteScriptAsync("document.querySelector('#auditOn').click();document.querySelector('#auditor').value=UI.boot.models[1].id;document.querySelector('#auditNumbers').value='5,9';document.querySelector('#autoBrief').click();document.querySelector('#sendBatch').click()");
   await ExpectUi(panel,"document.querySelector('#dialog').open&&document.querySelector('#dialog').innerText.includes('#5')&&document.querySelector('#dialog').innerText.includes('#9')","grant");
   await p.ExecuteScriptAsync("document.querySelector('#modalOK').click()");
   await ExpectUi(panel,"UI.current?.counts.running===2&&UI.current.total===24&&UI.current.policy.root===''","background tasks");
   await ExpectUi(original,"document.body.innerText.includes('已生成委派预览')","native response");
   if(lowChat)throw new InvalidOperationException("Unexpected memory hint while working");
   await ExpectUi(original,"document.querySelector('[data-xsa^=expand-]')&&!document.querySelector('.xsa-child')","collapsed tree");
   if(open)throw new InvalidOperationException("Authorization sheet remained open");
   Desktop.Trace("NATIVE_BACKGROUND_2");
   ShowPanel(false,false);await Task.Delay(650);
   for(int j=1;j<=3;j++){
    var c=original.CoreWebView2;
    string newChat="Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim()==='新会话'&&x.getBoundingClientRect().width>0)";
    await ExpectUi(original,newChat,"new session");
    await c.ExecuteScriptAsync(newChat+".click()");
    await Task.Delay(730);
    await InsertSample("PACKED_CHAT_"+j+" · 整理独立会话的材料");
    await Task.Delay(870);
    Desktop.Trace("NATIVE_PROMPT "+j);
   }
   await VerifyDesk();
   await ExpectUi(original,"document.body.innerText.includes('第 3 份独立材料已收到')","third foreground session",430);
   await original.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-xsa^=parent-]').click()");
   await ExpectUi(original,"document.querySelector('.xsa-strip [data-xsa=control]')&&!document.querySelector('.xsa-child')","parent selection");
   await original.CoreWebView2.ExecuteScriptAsync("document.querySelector('.xsa-strip [data-xsa=control]').click()");
   await ExpectUi(panel,"UI.current?.counts.done===24&&document.querySelector('#reportStrip')?.innerText.includes('查看汇总')","24 complete and report",350);
   await p.ExecuteScriptAsync("document.querySelector('[data-go=report]').click()");
   await ExpectUi(panel,"document.querySelector('#reportContent .message.answer')?.innerText.includes('所有 24 项已经核对')","evidence report");
   using(var fs=new FileStream(Path.Combine(qa,"native-accepted.png"),FileMode.Create,FileAccess.Write))await p.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
   Desktop.Trace("NATIVE_FOREGROUND_3_BACKGROUND_24_OK");
   await p.ExecuteScriptAsync("document.querySelector('[data-go=\"reportItem:5\"]').click()");
   await ExpectUi(panel,"document.querySelector('[data-go=handoff]')&&UI.task?.n===5","chosen item");
   await p.ExecuteScriptAsync("document.querySelector('[data-go=handoff]').click()");
   await ExpectUi(panel,"document.querySelector('#handoffText')?.value.includes('WB-CARD-5')","manual handoff preview");
   await p.ExecuteScriptAsync("document.querySelector('#modalOK').click()");
   await ExpectUi(original,"document.querySelector('[contenteditable=true]')?.innerText.includes('WB-CARD-5')","new draft in original chat",45);
   Desktop.Trace("NATIVE_HANDOFF_OK");
   await Task.Delay(1200);
  }
 }
}
