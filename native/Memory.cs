using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace PersonalHarness {
 // Only aggregate counters leave the collector. Process names never go into diagnostics.
 internal static class ProcessMemory {
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
  struct Entry {
   public uint size,count,pid;
   public UIntPtr heap;
   public uint module,threads,parent;
   public int priority;
   public uint flags;
   [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)]public string name;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Counters {
   public uint size,faults;
   public UIntPtr peakWs,working,peakPaged,paged,peakNonpaged,nonpaged,page,peakPage,commit,unique,shared;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Memory {
   public uint length,load;
   public ulong total,available,pageTotal,pageAvailable,virtualTotal,virtualAvailable,extra;
  }
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags,uint pid);
  [DllImport("kernel32.dll",EntryPoint="Process32FirstW",ExactSpelling=true)] static extern bool First(IntPtr h,ref Entry e);
  [DllImport("kernel32.dll",EntryPoint="Process32NextW",ExactSpelling=true)] static extern bool Next(IntPtr h,ref Entry e);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx(ref Memory memory);
  [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr h,out long created,out long ended,out long kernel,out long user);
  [DllImport("psapi.dll")] static extern bool GetProcessMemoryInfo(IntPtr h,ref Counters data,uint size);
  static long MiB(ulong bytes){return (long)((bytes+524288UL)>>20);}
  public static string Snapshot(uint root,uint service){
   var memory=new Memory();memory.length=(uint)Marshal.SizeOf(typeof(Memory));
   if(!GlobalMemoryStatusEx(ref memory))return null;
   IntPtr list=CreateToolhelp32Snapshot(2,0);
   if(list==IntPtr.Zero||list==new IntPtr(-1))return null;
   var entries=new Dictionary<uint,Entry>();
   var children=new Dictionary<uint,List<uint>>();
   try{
    var row=new Entry();row.size=(uint)Marshal.SizeOf(typeof(Entry));
    if(!First(list,ref row))return null;
    do{
     entries[row.pid]=row;
     List<uint> group;
     if(!children.TryGetValue(row.parent,out group))children[row.parent]=group=new List<uint>();
     group.Add(row.pid);
    }while(Next(list,ref row));
   }finally{CloseHandle(list);}
   if(!entries.ContainsKey(root))return null;
   var seen=new HashSet<uint>();
   var pending=new Queue<uint>();pending.Enqueue(root);
   var started=new Dictionary<uint,long>();
   ulong ws=0,commit=0,web=0,engine=0,server=0,window=0,other=0,desktop=0;
   int measured=0;
   while(pending.Count>0){
    uint id=pending.Dequeue();
    if(!seen.Add(id))continue;
    Entry e=entries[id];
    List<uint> group;
    if(children.TryGetValue(id,out group))foreach(uint child in group)pending.Enqueue(child);
    IntPtr proc=OpenProcess(0x1000,false,id);
    if(proc==IntPtr.Zero)continue;
    try{
     long birth,end,kernel,user,parent;
     if(!GetProcessTimes(proc,out birth,out end,out kernel,out user)||end!=0)continue;
     if(id!=root&&(!started.TryGetValue(e.parent,out parent)||parent>birth))continue;
     started[id]=birth;
     var pm=new Counters();pm.size=(uint)Marshal.SizeOf(typeof(Counters));
     if(!GetProcessMemoryInfo(proc,ref pm,pm.size))continue;
     ulong b=pm.unique.ToUInt64();
     ws+=b;commit+=pm.commit.ToUInt64();measured++;
     if(id==root)window+=b;
     else if(id==service)server+=b;
     else if(String.Equals(e.name,"msedgewebview2.exe",StringComparison.OrdinalIgnoreCase))web+=b;
     else if(e.parent==service&&String.Equals(e.name,"node.exe",StringComparison.OrdinalIgnoreCase))engine+=b;
     else if(e.parent==service&&(String.Equals(e.name,"python.exe",StringComparison.OrdinalIgnoreCase)||String.Equals(e.name,"Practice.exe",StringComparison.OrdinalIgnoreCase)||String.Equals(e.name,"VoiceInput.exe",StringComparison.OrdinalIgnoreCase)))desktop+=b;
     else other+=b;
    }finally{CloseHandle(proc);}
   }
   // Never substitute shared RSS on older systems without EX2 support.
   bool complete=measured==seen.Count&&window>0&&server>0&&web>0;
   return new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {
    processes=seen.Count,measured=measured,complete=complete,ws=MiB(ws),commit=MiB(commit),web=MiB(web),
    engine=MiB(engine),service=MiB(server),window=MiB(window),desktop=MiB(desktop),other=MiB(other),
    total=MiB(memory.total),available=MiB(memory.available)
   });
  }
 }
 internal partial class Window {
  Button issue=new Button();
  System.Windows.Forms.Timer sampler=new System.Windows.Forms.Timer(),notes=new System.Windows.Forms.Timer();
  ToolTip hints=new ToolTip();
  string toast="",level="normal";
  bool recording=false,sampling=false,windowed=true,trimHistory=true;
  long frequentUntil,scheduledAt;
  bool restingHistory,lowChat,lowPanel,canHint=true;
  // Hint only. Never suspend a renderer, discard an input or stop a running call.
  void MemoryTargets(){
   if(!canHint||quitting||IsDisposed)return;
   bool away=WindowState==FormWindowState.Minimized||(!Visible&&tray.Visible);
   bool idle=active==0&&chat==0;
   bool chatHint=trimHistory&&idle&&(away||wide||restingHistory);
   bool panelHint=trimHistory&&idle&&(away||!open);
   try{
    if(ready&&lowChat!=chatHint&&original.CoreWebView2!=null){
     original.CoreWebView2.MemoryUsageTargetLevel=chatHint?CoreWebView2MemoryUsageTargetLevel.Low:CoreWebView2MemoryUsageTargetLevel.Normal;
     lowChat=chatHint;
     if(Desktop.QA)Desktop.Trace("CHAT_TARGET_LOW "+chatHint);
    }
    if(panelReady&&lowPanel!=panelHint&&panel.CoreWebView2!=null){
     panel.CoreWebView2.MemoryUsageTargetLevel=panelHint?CoreWebView2MemoryUsageTargetLevel.Low:CoreWebView2MemoryUsageTargetLevel.Normal;
     lowPanel=panelHint;
    }
   }catch(NotImplementedException){canHint=false;}
   catch(Exception){if(!quitting)Desktop.WindowIssue("MEMORY_TARGET");}
  }
  void SetupMonitoring(){
   Design(issue,"标记问题",false);header.Controls.Add(issue);
   hints.SetToolTip(issue,"记录此刻的问题时间　Ctrl + Shift + M");
   issue.Click+=delegate{MarkNow();};
   VisibleChanged+=delegate{MemoryTargets();};Resize+=delegate{MemoryTargets();};
   sampler.Interval=1000;
   sampler.Tick+=delegate{if(elapsed.ElapsedMilliseconds>=scheduledAt)CollectMemory();};
   notes.Tick+=delegate{notes.Stop();toast="";Arrange();};
   FormClosed+=delegate{sampler.Dispose();notes.Dispose();hints.Dispose();};
  }
  void Say(string text){
   if(quitting||IsDisposed)return;
   toast=text;notes.Stop();notes.Interval=9500;notes.Start();Arrange();
  }
  void MarkNow(){
   try{
    if(service==null||service.HasExited||quitting){Say("请先等待工作台启动");return;}
    service.StandardInput.WriteLine("mark");
   }catch{Say("未能标记，请查看服务状态");}
  }
  async void CollectMemory(){
   if(!recording||sampling||quitting||!ready||service==null)return;
   sampling=true;
   try{
    uint pid;
    using(var self=Process.GetCurrentProcess())pid=(uint)self.Id;
    uint node=(uint)service.Id;
    var raw=await Task.Run(()=>ProcessMemory.Snapshot(pid,node));
    if(quitting||!recording||IsDisposed)return;
    if(raw==null){service.StandardInput.WriteLine("perf_error");return;}
    service.StandardInput.WriteLine("perf "+raw);
    if(Desktop.QA)Desktop.Trace("MEMORY "+raw);
   }catch{if(!quitting)Desktop.WindowIssue("MEMORY_SAMPLE");}
   finally{
    int seconds=elapsed.ElapsedMilliseconds<frequentUntil||level=="low"?5:active>0||level=="watch"?15:45;
    scheduledAt=elapsed.ElapsedMilliseconds+seconds*1000;sampling=false;
   }
  }
  void MonitorEvent(string op,Dictionary<string,object> m){
   if(op=="monitor"){
    recording=Convert.ToBoolean(m["enabled"]);windowed=Convert.ToBoolean(m["windowed"]);trimHistory=Convert.ToBoolean(m["trim"]);
    if(!trimHistory)restingHistory=false;
    SendPreferences();MemoryTargets();
    if(recording){scheduledAt=0;sampler.Start();}
    else sampler.Stop();
   }
   if(op=="pressure"){
    level=Str(m,"level");if(level!="normal")scheduledAt=0;
    SendPreferences();
   }
   if(op=="marked"){
    frequentUntil=elapsed.ElapsedMilliseconds+120000;
    Say("问题已标记　"+DateTime.Now.ToString("HH:mm:ss"));
    CollectMemory();
   }
   if(op=="memoryNow")CollectMemory();
   if(op=="modelRoute")Say(Str(m,"message"));
  }
  void SendPreferences(){
   try{
    if(original.CoreWebView2!=null&&original.Source!=null&&Trusted(original.Source.AbsoluteUri,dshUrl))
     original.CoreWebView2.PostWebMessageAsJson(Desktop.Json.Serialize(new{op="resource",pressure=level,windowed=windowed,trim=trimHistory}));
   }catch(InvalidOperationException){}
  }
 }
}
