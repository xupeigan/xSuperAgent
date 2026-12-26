using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Drawing;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Threading;
using System.Text;
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

namespace PersonalHarness {
 static class Entry {
  static readonly string App="Super Agent";
  static bool qa;
  static string qaRoot;
  [STAThread] public static void Main(string[] args){
   var watch=Stopwatch.StartNew();
   AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling",false);
   AppContext.SetSwitch("Switch.System.IO.BlockLongPaths",false);
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   try{
    qaRoot=Environment.GetEnvironmentVariable("PH_VERIFY_ROOT");
    qa=!String.IsNullOrEmpty(qaRoot)&&Path.IsPathRooted(qaRoot)&&File.Exists(Path.Combine(qaRoot,"test-scope.txt"));
    string local=qa?qaRoot:Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    var home=Path.Combine(local,"SuperAgentRuntime");
    Directory.CreateDirectory(home);CheckDirectory(home);
    using(var gate=new Mutex(false,"Local\\PersonalHarness_Boot_Desktop")){
     bool entered=false;
     try{
      try{entered=gate.WaitOne(180000);}catch(AbandonedMutexException){entered=true;}
      if(!entered)throw new IOException("正在准备程序，请等另一个窗口完成。");
      var cache=new RuntimeCache(home,args.Length==1&&args[0]=="--repair");
      if(cache.NeedsSetup){
       if(qa)cache.Install(null);else Prepare(cache);
      }
      string target=cache.PathToApp;
      if(qa)File.AppendAllText(Path.Combine(qaRoot,"verification.txt"),DateTime.Now.ToString("HH:mm:ss.fff")+" Runtime "+Release.Version+" "+cache.Kind+" "+watch.ElapsedMilliseconds+" ms"+Environment.NewLine,Encoding.UTF8);
      var psi=new ProcessStartInfo(Path.Combine(target,"Workspace.exe")){UseShellExecute=false,WorkingDirectory=target,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};
      psi.EnvironmentVariables["PH_MINI_HOME"]=cache.MiniHome;
      psi.EnvironmentVariables["PH_BOOT_MS"]=watch.ElapsedMilliseconds.ToString();
      psi.EnvironmentVariables["PH_BOOT_KIND"]=cache.Kind;
      if(!qa)psi.WindowStyle=ProcessWindowStyle.Normal;
      Process p=Process.Start(psi);
      if(qa){
       if(!p.WaitForExit(165000))throw new TimeoutException("窗口自检超时。");
       Environment.ExitCode=p.ExitCode;
      }
     }finally{if(entered)gate.ReleaseMutex();}
    }
   }catch(Exception ex){
    Environment.ExitCode=1;
    string report="程序未启动。\n\n"+ex.Message+"\n\n请检查可用磁盘空间、路径长度与本机运行权限。个人会话目录与程序缓存分开保存。";
    if(qa)File.WriteAllText(Path.Combine(qaRoot,"bootstrap-error.txt"),report,Encoding.UTF8);
    else MessageBox.Show(report,App,MessageBoxButtons.OK,MessageBoxIcon.Warning);
   }
  }

  static void CheckDirectory(string path){
   if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("运行目录指向了其他位置，请换用普通目录。");
  }
  static void Prepare(RuntimeCache cache){
   Exception error=null;
   using(var f=new Form()){
    f.Text=App;f.Width=462;f.Height=222;f.StartPosition=FormStartPosition.CenterScreen;f.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);f.BackColor=Color.White;f.FormBorderStyle=FormBorderStyle.FixedSingle;f.ControlBox=false;
    var label=new Label{Text="Super Agent",Left=26,Top=22,Width=394,Height=36,Font=new Font("Segoe UI",17,FontStyle.Bold),ForeColor=Color.FromArgb(35,72,184)};
    var caption=new Label{Text="首次打开此版本，正在核对程序文件…",Left=27,Top=74,Width=390,Height=27,Font=new Font("Microsoft YaHei UI",10)};
    var bar=new ProgressBar{Left=30,Top=115,Width=387,Height=9,Minimum=0,Maximum=100};
    var hint=new Label{Text="只在本机准备运行组件，不需要管理员权限。",Left=27,Top=142,Width=390,Height=28,ForeColor=Color.DimGray,Font=new Font("Microsoft YaHei UI",9)};
    f.Controls.AddRange(new Control[]{label,caption,bar,hint});
    f.Shown+=async delegate{
     var prog=new Progress<int>(n=>{bar.Value=n;caption.Text="正在准备工作台与原版引擎　"+n+"%";});
     try{await Task.Run(()=>cache.Install(prog));}catch(Exception ex){error=ex;}finally{f.Close();}
    };
    Application.Run(f);
   }
   if(error!=null)throw error;
  }

 }
}
