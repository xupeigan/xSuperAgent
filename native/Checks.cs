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
  async Task VerifyDesk(){
   string qa=Desktop.CheckRoot;
   if(!Desktop.QA||!File.Exists(Path.Combine(qa,"test-desktop.txt")))return;
   if(File.ReadAllText(Path.Combine(qa,"test-desktop.txt")).Trim()!="isolated practice only")throw new InvalidOperationException("Unexpected practice scope");
   var p=panel.CoreWebView2;
   for(int i=0;i<100&&chat<3;i++)await Task.Delay(120);
   if(chat<3)throw new InvalidOperationException("Expected 3 foreground requests");
   await ExpectUi(panel,"UI.current?.counts.running===2","2 waiting background requests");
   OpenDesk();
   await ExpectUi(panel,"UI.view==='desktop'&&desk.s?.stage==='empty'&&!!document.querySelector('#deskDock')","desktop home");
   await p.ExecuteScriptAsync("document.querySelector('#deskDock').click()");
   await ExpectUi(panel,"desk.s.dock","desktop dock");
   await Task.Delay(350);
   if(dock==null||!dock.Visible||hotWake||hotSpeak||hotStop)throw new InvalidOperationException("Unexpected dock state");
   using(var bitmap=new System.Drawing.Bitmap(dock.ClientSize.Width,dock.ClientSize.Height)){
    dock.DrawToBitmap(bitmap,new System.Drawing.Rectangle(0,0,bitmap.Width,bitmap.Height));
    bitmap.Save(Path.Combine(qa,"native-dock.png"),System.Drawing.Imaging.ImageFormat.Png);
   }
   await p.ExecuteScriptAsync("document.querySelector('[data-go=deskPractice]').click()");
   await ExpectUi(panel,"desk.s?.stage==='preview'&&desk.s.practice&&desk.point?.y>600&&document.querySelector('#deskImage')?.naturalWidth>0","local practice",400);
   await p.ExecuteScriptAsync("document.querySelector('[data-go=deskPoint]').click()");
   await ExpectUi(panel,"desk.s?.stage==='approval'&&document.querySelector('.d-fill')?.textContent==='测试通过'&&document.querySelector('#deskImage')?.naturalWidth>0","practice grant");
   SendDesk("peek");for(int j=0;j<35&&!dock.ShowingText;j++)await Task.Delay(120);
   if(!dock.ShowingText)throw new InvalidOperationException("Dock could not reveal local text");
   using(var bitmap=new System.Drawing.Bitmap(dock.ClientSize.Width,dock.ClientSize.Height)){
    dock.DrawToBitmap(bitmap,new System.Drawing.Rectangle(0,0,bitmap.Width,bitmap.Height));
    bitmap.Save(Path.Combine(qa,"native-dock-text.png"),System.Drawing.Imaging.ImageFormat.Png);
   }
   Desktop.Trace("NATIVE_MINI_ARMED");
   CollectMemory();
   await ExpectUi(panel,"UI.boot.memory?.desktop>0","desktop worker meter",90);
   using(var fs=new FileStream(Path.Combine(qa,"native-practice.png"),FileMode.Create,FileAccess.Write))await p.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
   for(int k=0;k<400&&!File.Exists(Path.Combine(qa,"measurement.complete"));k++)await Task.Delay(100);
   if(chat<3||!File.Exists(Path.Combine(qa,"measurement.complete")))throw new InvalidOperationException("Missing concurrent window measurement");
   await p.ExecuteScriptAsync("document.querySelector('[data-go=deskConfirm]').click()");
   await ExpectUi(panel,"desk.s?.stage==='after'&&desk.s.count===1&&desk.s.receipt.includes('读回一致')&&document.querySelector('#deskImage')?.naturalWidth>0","practice feedback");
   using(var fs=new FileStream(Path.Combine(qa,"native-feedback.png"),FileMode.Create,FileAccess.Write))await p.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
   SendDesk("stop");
   await ExpectUi(panel,"desk.s?.stage==='interrupted'&&!desk.s.picture","stop from dock");
   await p.ExecuteScriptAsync("document.querySelector('#deskDock').click()");
   await ExpectUi(panel,"!desk.s.dock","dock close");
   await p.ExecuteScriptAsync("document.querySelector('[data-go=deskClear]').click()");
   await ExpectUi(panel,"desk.s.stage==='empty'","task cleared");
   await p.ExecuteScriptAsync("document.querySelector('[data-go=deskBack]').click()");
   await ExpectUi(panel,"UI.view==='batch'&&UI.current?.counts.running===2","back to waiting batch");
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
   await InsertSample("PACKED_ASSIGN · 用 Super Agent 逐项核对以下 24 份合成材料。");
   await ExpectUi(panel,"document.querySelector('[data-go^=\"incoming:\"]')","delegation");
   await p.ExecuteScriptAsync("document.querySelector('[data-go^=\"incoming:\"]').click()");
   await ExpectUi(panel,"document.querySelectorAll('.rowCheck:checked').length===24&&document.querySelector('#projectRoot')?.value===''&&UI.draft.requestId","rows");
   Desktop.Trace("NATIVE_24_PREVIEW");
   await p.ExecuteScriptAsync("document.querySelector('#auditOn').click();document.querySelector('#auditor').value=UI.boot.models[1].id;document.querySelector('#auditNumbers').value='5,9';document.querySelector('#autoBrief').click();document.querySelector('#sendBatch').click()");
   await ExpectUi(panel,"document.querySelector('#dialog').open&&document.querySelector('#dialog').innerText.includes('#5')&&document.querySelector('#dialog').innerText.includes('#9')","grant");
   await p.ExecuteScriptAsync("document.querySelector('#modalOK').click()");
   await ExpectUi(panel,"UI.current?.counts.running===2&&UI.current.total===24&&UI.current.policy.root===''","background tasks");
   await ExpectUi(original,"document.body.innerText.includes('已生成委派预览')","native response");
   if(lowChat||lowPanel)throw new InvalidOperationException("Unexpected memory hint while working");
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
   ShowPanel(true,false);await Task.Delay(400);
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
