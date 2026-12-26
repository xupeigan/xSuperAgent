using System;
using System.IO;
using System.Threading.Tasks;
using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
namespace PersonalHarness{
 internal partial class Window{
  async Task HistoryTest(string qa){
   var c=original.CoreWebView2;
   Func<string,Task> counters=async delegate(string where){try{Desktop.Trace("BROWSER_DATA "+where+" "+await c.CallDevToolsProtocolMethodAsync("Runtime.getHeapUsage","{}")+" "+await c.CallDevToolsProtocolMethodAsync("Memory.getDOMCounters","{}"));}catch{}};
   var scenario=File.ReadAllText(Path.Combine(qa,"scenario.txt")).Trim();
   bool small=scenario.StartsWith("history-cn");
   int total=small?96:900;
   ShowPanel(false,false);
   await Task.Delay(1000);
   string newChat="Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim()==='新会话'&&x.getBoundingClientRect().width>0)";
   await ExpectUi(original,newChat,"new session");
   await c.ExecuteScriptAsync(newChat+".click()");
   await Task.Delay(1000);
   Desktop.Trace("SYNTHETIC_MENU "+await c.ExecuteScriptAsync("(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'').slice(0,390)"));
   await c.ExecuteScriptAsync("Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim().startsWith('展开其余')&&x.getBoundingClientRect().width>0)?.click()");
   await Task.Delay(500);
   Desktop.Trace("HISTORY_IDLE");
   await Task.Delay(12000);
   int idx=0;
   foreach(int i in small?new int[]{1,1}:new int[]{1,2,3,4,5,6,5,1}){
    idx++;
    if(small&&idx>1){
      await c.ExecuteScriptAsync(newChat+".click()");
      await ExpectUi(original,"!(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'').includes('END-1-96-OK')","blank");
      await Task.Delay(1300);
    }
    string match="Array.from(document.querySelectorAll('*')).find(x=>!x.children.length&&x.textContent.trim().startsWith('MEM-TEST-"+i+"')&&x.getBoundingClientRect().width>0)";
    await ExpectUi(original,match,"seeded title "+i,60);
    var mark="END-"+i+"-"+total+"-OK";
    Desktop.Trace("HISTORY_OPEN "+idx+" "+i);
    string click="(()=>{window.__openMs=performance.now();"+match+".click()})()";
    await c.ExecuteScriptAsync(click);
    int waited=0;
    while(waited++<600&&!quitting){
     string view=await c.ExecuteScriptAsync("(()=>{const s=(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'');if(!s.includes('"+mark+"'))return false;return [Math.round(performance.now()-window.__openMs),s.length,s.match(/END-\\d+-\\d+-OK/g)?.length,s.includes('END-"+i+"-1-OK')]})()");
     if(view!="false"&&view!="null"){
      Desktop.Trace("HISTORY_MATCH "+idx+" "+i+" "+view);break;
     }
     await Task.Delay(45);
    }
    if(waited>600){
     Desktop.Trace("HISTORY_TIMEOUT "+await c.ExecuteScriptAsync("(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'').slice(-420)"));
     throw new InvalidOperationException("Missing "+mark);
    }
    await Task.Delay(small?2800:1350);
    Desktop.Trace("HISTORY_VISIBLE "+idx+" "+i+" "+await c.ExecuteScriptAsync("(()=>{const s=(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'');return [s.length,s.match(/END-\\d+-\\d+-OK/g)?.length,s.includes('"+mark+"'),s.includes('END-"+i+"-1-OK')]})()"));
    await counters("open-"+idx);
    if(idx==1){
      Desktop.Trace("SCROLLBOX "+await c.ExecuteScriptAsync("Array.from(document.querySelectorAll('*')).filter(e=>e.scrollHeight>e.clientHeight+160&&e.clientHeight>150).slice(-6).map(e=>[e.tagName,e.clientHeight,e.scrollHeight,e.scrollTop,getComputedStyle(e).overflowY])"));
      using(var fs=new FileStream(Path.Combine(qa,"history-first.png"),FileMode.CreateNew,FileAccess.Write))await c.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
    }
    if(scenario.Contains("scroll")&&idx<=(small?1:6)){
      Desktop.Trace("SCROLL_BEGIN "+i);
      string scroll="(()=>{let el=document.querySelector('[data-chat-flow]:not([data-step-process-content])');while(el&&getComputedStyle(el).overflowY!=='auto')el=el.parentElement;return el})()";
      int last=0,retry=0;
      bool top=false;
      for(int k=0;k<90&&!quitting;k++){
       await c.ExecuteScriptAsync("(()=>{const sc="+scroll+";if(sc){sc.scrollTo({top:0,behavior:'instant'});sc.dispatchEvent(new Event('scroll'))}})()");
       await Task.Delay(490);
       string marks=await c.ExecuteScriptAsync("(()=>{let s=(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'');return (s.match(/END-"+i+"-\\d+-OK/g)||[]).length})()");
       int seen=Int32.Parse(marks);
       string topFound=await c.ExecuteScriptAsync("(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'').includes('END-"+i+"-1-OK')");
       Desktop.Trace("SCROLL_STEP "+i+" "+(k+1)+" "+marks+" "+topFound);
       if(topFound=="true"){top=true;break;}
       retry=last==seen?retry+1:0;
       if(retry>=7)break;
       last=seen;
      }
      if(!top)throw new InvalidOperationException("Earlier turns did not load "+i);
      Desktop.Trace("SCROLL_FIRST "+i);
      await Task.Delay(850);
      Desktop.Trace("SCROLL_VISIBLE "+i+" "+await c.ExecuteScriptAsync("(()=>{let s=(document.querySelector('[data-chat-flow]:not([data-step-process-content])')?.textContent||'');return [s.length,(s.match(/END-"+i+"-\\d+-OK/g)||[]).length,s.includes('END-"+i+"-1-OK'),s.includes('"+mark+"')]})()"));
      Desktop.Trace("WINDOW_ACTIVE "+i+" "+await c.ExecuteScriptAsync("(()=>{const d=[...document.querySelectorAll('[data-ph-window]')];return [d.length,d.filter(e=>e.querySelector('p')?.checkVisibility({contentVisibilityAuto:true})).length]})()"));
      if(small)await Task.Delay(12000);
      await c.ExecuteScriptAsync("(()=>{const sc="+scroll+";if(sc)sc.scrollTo({top:sc.scrollHeight,behavior:'instant'})})()");
      await Task.Delay(800);
      await counters("end-"+i);
      Desktop.Trace("SCROLL_END "+i);
    }
    if(idx==6&&scenario.Contains("stay")){
      Desktop.Trace("IDLE_HISTORY_START");await Task.Delay(71000);
      await counters("idle");
      Desktop.Trace("IDLE_HISTORY_END "+await c.ExecuteScriptAsync("document.querySelectorAll('[data-chat-flow-kind=assistant-step]').length"));
    }
    if(idx==(small?2:7)){
     Desktop.Trace("HISTORY_REST_BEGIN");
     await Task.Delay(small?18500:scenario.Contains("quick")?51000:266000);
     await counters("rest");
     Desktop.Trace("HISTORY_REST_END");
    }
   }
   Desktop.Trace("HISTORY_RETURNED");
   await Task.Delay(6500);
  }
 }
}
