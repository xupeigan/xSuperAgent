using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PersonalHarness {
 // One short-lived, topmost tool window. The main chat and its draft stay mounted.
 internal sealed class DesktopDock : Form {
  readonly CoreWebView2Environment environment;
  readonly Uri source;
  readonly float scale;
  readonly Action<Dictionary<string,object>> relay;
  readonly WebView2 bar=new WebView2();
  bool dragging,ready,expanded,queuedVoice;
  int position=0,lastRev;
  string theme="";
  bool voiceKey,stopKey,external;
  Point grab;
  int Px(int v){return (int)Math.Round(v*scale);}
  internal CoreWebView2 Browser {get{return bar.CoreWebView2;}}
  public bool ShowingText {get{return expanded;}}
  public bool Ready {get{return ready;}}
  protected override CreateParams CreateParams {get{var p=base.CreateParams;p.ExStyle|=0x80;return p;}}
  public DesktopDock(CoreWebView2Environment env,string url,float zoom,bool dark,bool fromApp,Action<Dictionary<string,object>> onCommand){
   environment=env;source=new Uri(url);scale=zoom;relay=onCommand;external=fromApp;
   FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;
   ShowInTaskbar=false;TopMost=true;AutoScaleMode=AutoScaleMode.None;Text="xSuperAgent · 桌面助手";
   BackColor=dark?Color.FromArgb(34,37,44):Color.White;
   bar.DefaultBackgroundColor=BackColor;bar.Dock=DockStyle.Fill;Controls.Add(bar);
   var area=Screen.FromPoint(Cursor.Position).WorkingArea;
   ClientSize=new Size(Math.Min(Px(350),area.Width),Px(50));
   Location=Desktop.QA?new Point(-5200,-1500):new Point(area.Left+(area.Width-Width)/2,area.Top+Px(14));
   if(Desktop.QA){Opacity=0;}
   Round();
   FormClosing+=(o,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;RequestClose();}};
   Shown+=async delegate{
    try{await Init();}
    catch(Exception ex){
     if(IsDisposed||Disposing)return;
     Desktop.Trace("DOCK_ERROR "+ex.GetType().Name);Desktop.WindowIssue("DESK_BOOT");RequestClose();
    }
   };
  }
  void RequestClose(){relay(new Dictionary<string,object>{{"op","close"}});}
  async Task Init(){
   await bar.EnsureCoreWebView2Async(environment);
   if(IsDisposed||Disposing)return;
   var c=Browser;
   c.Settings.AreDevToolsEnabled=false;c.Settings.IsStatusBarEnabled=false;
   c.Settings.AreHostObjectsAllowed=false;c.Settings.IsWebMessageEnabled=true;
   c.Settings.IsPasswordAutosaveEnabled=false;c.Settings.IsGeneralAutofillEnabled=false;
   c.Settings.IsZoomControlEnabled=false;c.Settings.AreBrowserAcceleratorKeysEnabled=false;
   c.Settings.AreDefaultContextMenusEnabled=false;
   c.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
   c.WebResourceRequested+=(o,e)=>{
    Uri u;
    if(!Same(e.Request.Uri,out u)||!(u.AbsolutePath=="/sky.html"||u.AbsolutePath=="/sky.js"||u.AbsolutePath=="/sky.css"||u.AbsolutePath=="/sky"))
     e.Response=environment.CreateWebResourceResponse(null,403,"Unavailable","Content-Type: text/plain");
   };
   c.NavigationStarting+=(o,e)=>{Uri u;if(!Same(e.Uri,out u)||u.AbsolutePath!="/sky.html")e.Cancel=true;};
   c.NewWindowRequested+=(o,e)=>e.Handled=true;
   c.PermissionRequested+=(o,e)=>e.State=CoreWebView2PermissionState.Deny;
   c.NavigationCompleted+=(o,e)=>{if(!e.IsSuccess&&!IsDisposed)RequestClose();};
   c.ProcessFailed+=delegate{if(!IsDisposed){Desktop.WindowIssue("DESK_WEBVIEW");RequestClose();}};
   c.WebMessageReceived+=(o,e)=>{
    Uri u;if(IsDisposed||!Same(e.Source,out u)||u.AbsolutePath!="/sky.html")return;
    try{
     var msg=Desktop.Json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
     switch(Convert.ToString(msg["op"])){
      case "ready":ready=true;Options();Sync(lastRev);FocusBar();if(queuedVoice){queuedVoice=false;Speak();}break;
      case "dragStart":grab=new Point(Cursor.Position.X-Left,Cursor.Position.Y-Top);dragging=true;break;
      case "drag":if(dragging&&(Control.MouseButtons&MouseButtons.Left)!=0)MoveTo(Cursor.Position.X-grab.X,Cursor.Position.Y-grab.Y,Screen.FromPoint(Cursor.Position).WorkingArea);break;
      case "dragEnd":dragging=false;Options();break;
      case "size":ResizeBar(Convert.ToInt32(msg["height"]),Convert.ToBoolean(msg["open"]));break;
      case "place":Place(Convert.ToString(msg["key"]));break;
      default:relay(msg);break;
     }
    }catch{Desktop.WindowIssue("DESK_COMMAND");}
   };
   c.Navigate(source.AbsoluteUri);
  }
  bool Same(string value,out Uri u){
   return Uri.TryCreate(value,UriKind.Absolute,out u)&&u.Scheme=="http"&&u.Host=="127.0.0.1"&&u.Port==source.Port;
  }
  public void Post(object msg){
   if(!ready||IsDisposed||Disposing)return;
   try{Browser.PostWebMessageAsJson(Desktop.Json.Serialize(msg));}catch(InvalidOperationException){}
  }
  public void FocusBar(){
   if(IsDisposed)return;
   if(!Desktop.QA){Activate();BringToFront();bar.Focus();}
   Post(new{op="focus"});
  }
  public void Sync(int rev){lastRev=rev;Post(new{op="sync",rev=rev});}
  public void Speak(){if(!ready)queuedVoice=true;else Post(new{op="voice"});}
  public void Reveal(string text){Post(new{op="peek",text=text});}
  public void Shortcuts(bool speak,bool cancel){voiceKey=speak;stopKey=cancel;Options();}
  public void WithContext(bool fromApp){external=fromApp;Options();}
  public void Scheme(string value){theme=value;Options();}
  void Options(){Post(new{op="options",theme=theme,external=external,speak=voiceKey,stop=stopKey,space=(int)(Screen.FromControl(this).WorkingArea.Height/scale)});}
  void Round(){
   int r=expanded?Px(19):Height/2;
   int d=Math.Min(Math.Min(r*2,Width),Height);
   if(d<=0)return;
   using(var p=new GraphicsPath()){
    p.AddArc(0,0,d,d,180,90);p.AddArc(Width-d,0,d,d,270,90);
    p.AddArc(Width-d,Height-d,d,d,0,90);p.AddArc(0,Height-d,d,d,90,90);p.CloseFigure();
    var old=Region;Region=new Region(p);if(old!=null)old.Dispose();
   }
  }
  void MoveTo(int x,int y,Rectangle q){
   if(Desktop.QA)return;
   Location=new Point(Math.Max(q.Left,Math.Min(q.Right-Width,x)),Math.Max(q.Top,Math.Min(q.Bottom-Height,y)));
  }
  public void Place(string key){
   var q=Screen.FromControl(this).WorkingArea;
   if(key=="Home"||key=="next"){
    position=key=="Home"?0:(position+1)%3;
    MoveTo(position==0?q.Left+(q.Width-Width)/2:position==1?q.Right-Width-Px(14):q.Left+Px(14),q.Top+Px(14),q);
   }else{
    int dx=key=="ArrowLeft"?-20:key=="ArrowRight"?20:0;
    int dy=key=="ArrowUp"?-20:key=="ArrowDown"?20:0;
    MoveTo(Left+Px(dx),Top+Px(dy),q);
   }
  }
  void ResizeBar(int h,bool open){
   var q=Screen.FromControl(this).WorkingArea;
   h=Math.Max(50,Math.Min(h,600));
   var size=new Size(Math.Min(q.Width,Px(open?412:350)),Math.Min(q.Height,Px(h)));
   if(expanded==open&&ClientSize==size)return;
   var x=Left+Width/2;
   expanded=open;ClientSize=size;Round();MoveTo(x-Width/2,Top,q);
  }
  public void Shutdown(){ready=false;Hide();Dispose();}
 }

 // No cursor movement or input injection. Hide on occlusion, movement or timeout.
 internal sealed class DeskPointer:Form{
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flag);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rectangle r);
  readonly Timer clock=new Timer{Interval=120};
  readonly Point center;
  readonly IntPtr target;
  Rectangle first;
  int ticks;
  protected override bool ShowWithoutActivation {get{return true;}}
  protected override CreateParams CreateParams {get{var p=base.CreateParams;p.ExStyle|=0x080800A0;return p;}}
  public DeskPointer(int x,int y,long window,int size){
   target=new IntPtr(window);center=new Point(x,y);
   FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;StartPosition=FormStartPosition.Manual;
   AutoScaleMode=AutoScaleMode.None;
   BackColor=Color.FromArgb(44,113,249);
   Bounds=new Rectangle(x-size/2,y-size/2,size,size);
   using(var ring=new GraphicsPath()){
    ring.AddEllipse(0,0,size,size);int inset=Math.Max(3,size/10);
    ring.AddEllipse(inset,inset,size-inset*2,size-inset*2);Region=new Region(ring);
   }
   clock.Tick+=delegate{if(++ticks>42||!Valid()){clock.Stop();Hide();}};
   if(GetWindowRect(target,out first)&&Valid()&&!Desktop.QA){Opacity=.91;Show();clock.Start();}
  }
  bool Valid(){Rectangle current;return GetAncestor(WindowFromPoint(center),2)==target&&GetWindowRect(target,out current)&&first==current;}
  protected override void Dispose(bool disposing){if(disposing)clock.Dispose();base.Dispose(disposing);}
 }
}
