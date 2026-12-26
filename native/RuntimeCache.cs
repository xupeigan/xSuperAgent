using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace PersonalHarness {
 // Separate the immutable upstream files from the frequently changed personal workbench.
 internal sealed class RuntimeCache {
  readonly string root,layerTag,appTag,layerDir,appDir,miniTag,miniDir;
  readonly bool needLayer,needApp,needMini;
  public string MiniHome {get {return Path.Combine(miniDir,"mini");}}
  long Planned {get {return Release.Size-(needLayer?0:Release.LayerBytes)-(needMini?0:Release.MiniBytes);}}
  public string PathToApp {get {return appDir;}}
  public bool NeedsSetup {get {return needLayer||needApp;}}
  public string Kind {get {return needLayer?"prepare":needApp?"upgrade":"cached";}}
  public RuntimeCache(string home,bool force){
   root=home;
   layerTag="rt-"+Release.Layer.Substring(0,16);
   appTag=Release.Version+"-"+Release.Digest.Substring(0,12);
   string layer=force?null:Ready(root,layerTag,Release.Layer,Release.EngineFiles);
   needLayer=layer==null;
   layerDir=layer??Fresh(root,layerTag);
   miniTag="desk-"+Release.Mini.Substring(0,18);
   string mini=force?null:Ready(root,miniTag,Release.Mini,Release.MiniFiles);
   if(mini!=null){
    var inner=Path.Combine(mini,"mini");
    if(!Directory.Exists(inner))mini=null;
    else{
     Normal(inner);
     foreach(var part in new[]{"base","voice"}){
      var path=Path.Combine(inner,"mini-"+part+".pack");
      if(!File.Exists(path)){mini=null;break;}
      Normal(path);
      if(new FileInfo(path).Length!=(part=="base"?Release.BaseSize:Release.VoiceSize)){mini=null;break;}
     }
    }
   }
   needMini=mini==null;miniDir=mini??Fresh(root,miniTag);
   string app=needLayer||needMini?null:Ready(layerDir,appTag,Release.Digest,Release.WindowFiles);
   needApp=app==null;
   appDir=app??Fresh(layerDir,appTag);
  }
  static string Fresh(string dir,string name){
   var full=Path.Combine(dir,name);
   return Directory.Exists(full)||File.Exists(full)?full+"-"+Guid.NewGuid().ToString("N").Substring(0,8):full;
  }
  static string Ext(string dir){
   var full=Path.GetFullPath(dir);
   if(full.StartsWith(@"\\?\",StringComparison.Ordinal))return full;
   return full.StartsWith(@"\\",StringComparison.Ordinal)?@"\\?\UNC\"+full.Substring(2):@"\\?\"+full;
  }
  static void Normal(string path){
   if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("组件目录指向其他位置。请使用普通的本地目录。");
  }
  static string Digest(Stream input){
   using(var h=new SHA256CryptoServiceProvider())return BitConverter.ToString(h.ComputeHash(input)).Replace("-","").ToLowerInvariant();
  }
  static string Ready(string parent,string tag,string digest,string[] list){
   var pointer=Path.Combine(parent,tag+".ref");
   var name=tag;
   if(File.Exists(pointer)){
    Normal(pointer);
    var s=File.ReadAllText(pointer,Encoding.UTF8).Trim();
    if(s!=tag&&(!s.StartsWith(tag+"-",StringComparison.Ordinal)||s.Length!=tag.Length+9||s.IndexOfAny(Path.GetInvalidFileNameChars())>=0))return null;
    name=s;
   }
   var dir=Path.Combine(parent,name);
   if(!Directory.Exists(dir))return null;Normal(dir);
   var marker=Path.Combine(dir,"payload.sha256");
   if(!File.Exists(marker))return null;Normal(marker);
   if(File.ReadAllText(marker).Trim()!=digest)return null;
   for(int i=0;i<list.Length;i+=2){
    var file=Ext(dir)+"\\"+list[i].Replace('/','\\');
    if(!File.Exists(file))return null;Normal(file);
    using(var input=File.OpenRead(file))if(Digest(input)!=list[i+1])return null;
   }
   return dir;
  }
  static string Validate(string relative){
   string name=relative.Replace('/','\\');
   if(name.Contains(":")||Path.IsPathRooted(name)||name.Length>1200)throw new IOException("无效的程序包条目。");
   foreach(string part in name.Split('\\'))if(part==""||part=="."||part==".."||part.EndsWith(".")||part.EndsWith(" "))throw new IOException("无效的程序包路径。");
   return name;
  }
  static bool Mini(string path){return path.StartsWith(@"mini\",StringComparison.Ordinal);}
  static bool Shared(string path){
   return path=="node.exe"||path.StartsWith(@"node_modules\",StringComparison.Ordinal)||path.StartsWith(@"licenses\",StringComparison.Ordinal);
  }
  static Stream Open(){
   return Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip");
  }
  static void Finish(string parent,string tag,string dir,string digest){
   var marker=Path.Combine(dir,"payload.sha256");
   using(var f=new StreamWriter(new FileStream(marker,FileMode.CreateNew,FileAccess.Write,FileShare.None),Encoding.ASCII))f.Write(digest);
   var pointer=Path.Combine(parent,tag+".ref");
   if(File.Exists(pointer))Normal(pointer);
   File.WriteAllText(pointer,Path.GetFileName(dir),Encoding.UTF8);
  }
  public void Install(IProgress<int> progress){
   if(!NeedsSetup)return;
   if(new DriveInfo(Path.GetPathRoot(root)).AvailableFreeSpace<Planned+60000000L)throw new IOException("剩余磁盘空间不足。");
   var jobs=new List<int>();long planned=0,total=0;
   using(var resource=Open()){
    if(Digest(resource)!=Release.Digest)throw new IOException("程序包校验没有通过，请重新复制完整程序。");
    resource.Position=0;
    using(var zip=new ZipArchive(resource,ZipArchiveMode.Read,false,Encoding.UTF8)){
     var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
     if(zip.Entries.Count!=Release.Count)throw new IOException("程序包文件数不符。");
     for(int i=0;i<zip.Entries.Count;i++){
      var e=zip.Entries[i];
      var rel=Validate(e.FullName);
      if(!seen.Add(rel))throw new IOException("程序包条目重复。");
      total+=e.Length;
      if(Mini(rel)?needMini:needLayer||!Shared(rel)){jobs.Add(i);planned+=e.Length;}
     }
     if(total!=Release.Size||planned!=Planned)throw new IOException("程序包内容不完整。");
    }
   }
   if(needLayer){
    if(Directory.Exists(layerDir))throw new IOException("运行目录已被占用，请重新打开。");
    Directory.CreateDirectory(layerDir);
   }
   if(needMini){
    if(Directory.Exists(miniDir))throw new IOException("桌面资源目录已被占用，请重新打开。");
    Directory.CreateDirectory(miniDir);
   }
   Normal(miniDir);
   Normal(layerDir);
   if(Directory.Exists(appDir))throw new IOException("工作台目录已被占用，请重新打开。");
   Directory.CreateDirectory(appDir);Normal(appDir);
   string prefix=Ext(layerDir)+"\\",appPrefix=Ext(appDir)+"\\";
   string miniPrefix=Ext(miniDir)+"\\";
   int cursor=-1,complete=0,last=-1;
   long bytes=0;
   var gate=new object();
   int workers=needLayer?Math.Min(5,Math.Max(2,Environment.ProcessorCount/2)):1;
   try{
    Parallel.For(0,workers,new ParallelOptions{MaxDegreeOfParallelism=workers},worker=>{
     using(var resource=Open())
     using(var zip=new ZipArchive(resource,ZipArchiveMode.Read,false,Encoding.UTF8)){
      var dirs=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
      var buffer=new byte[65536];
      while(true){
       int j=Interlocked.Increment(ref cursor);
       if(j>=jobs.Count)break;
       var entry=zip.Entries[jobs[j]];
       var name=entry.FullName.Replace('/','\\');
       var path=(Mini(name)?miniPrefix:Shared(name)?prefix:appPrefix)+name;
       string parent=Path.GetDirectoryName(path);
       if(dirs.Add(parent)){Directory.CreateDirectory(parent);Normal(parent);}
       using(var src=entry.Open())
       using(var dest=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None,8192)){
        int n;
        while((n=src.Read(buffer,0,buffer.Length))>0)dest.Write(buffer,0,n);
        if(dest.Length!=entry.Length)throw new IOException("未能准备完整组件。");
       }
       lock(gate){
        complete++;bytes+=entry.Length;
        int pct=(int)(45L*bytes/planned+55L*complete/jobs.Count);
        if(progress!=null&&pct>last){last=pct;progress.Report(pct);}
       }
      }
     }
    });
   }catch(AggregateException e){throw e.GetBaseException();}
   if(bytes!=planned||complete!=jobs.Count)throw new IOException("未完成全部准备工作。");
   if(needMini)Finish(root,miniTag,miniDir,Release.Mini);
   Finish(layerDir,appTag,appDir,Release.Digest);
   if(needLayer)Finish(root,layerTag,layerDir,Release.Layer);
  }
 }
}
