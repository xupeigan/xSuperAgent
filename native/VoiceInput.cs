// One user-initiated utterance per process. Parent pipe only. Never opens in replay mode.
// Input API: https://learn.microsoft.com/windows/win32/api/mmeapi/nf-mmeapi-waveinopen
using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.IO;
using System.Text;
using System.Diagnostics;

namespace PersonalHarness {
 internal sealed class VoiceInput {
  [StructLayout(LayoutKind.Sequential,Pack=2)]
  struct Format {
   public ushort kind,channels;
   public uint rate,average;
   public ushort alignment,bits,extra;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Header {
   public IntPtr data;
   public uint size,recorded;
   public UIntPtr user;
   public uint flags,loops;
   public IntPtr next;
   public UIntPtr reserved;
  }
  [DllImport("winmm.dll")] static extern uint waveInOpen(out IntPtr mic,uint device,ref Format fmt,IntPtr callback,IntPtr context,uint flags);
  [DllImport("winmm.dll")] static extern uint waveInPrepareHeader(IntPtr mic,IntPtr header,uint size);
  [DllImport("winmm.dll")] static extern uint waveInUnprepareHeader(IntPtr mic,IntPtr header,uint size);
  [DllImport("winmm.dll")] static extern uint waveInAddBuffer(IntPtr mic,IntPtr header,uint size);
  [DllImport("winmm.dll")] static extern uint waveInStart(IntPtr mic);
  [DllImport("winmm.dll")] static extern uint waveInReset(IntPtr mic);
  [DllImport("winmm.dll")] static extern uint waveInClose(IntPtr mic);

  const int Samples=480,Block=Samples*2,Count=12;
  readonly MemoryStream raw=new MemoryStream(32000*25);
  volatile bool stopped;
  int voiced,quiet;
  bool started;
  static void Send(string s){Console.WriteLine(s);Console.Out.Flush();}
  static void Need(bool ok){if(!ok)throw new InvalidOperationException();}
  bool Accept(byte[] chunk){
   long energy=0;
   for(int j=0;j<Block;j+=2){
    int x=(short)(chunk[j]|(chunk[j+1]<<8));
    energy+=x*x;
   }
   // A coarse -38 dBFS gate bounds the one-shot buffer. MiniSkydive's VAD trims the PCM before ASR.
   bool talk=energy>=Samples*170177L;
   raw.Write(chunk,0,chunk.Length);
   if(talk){voiced+=30;quiet=0;}
   else{quiet+=30;voiced=0;}
   if(!started&&voiced>=60){started=true;Send("SPEECH");}
   return (started&&quiet>=540)||raw.Length>=32000*25||(!started&&raw.Length>=32000*10);
  }
  void Listen(){
   var fmt=new Format{kind=1,channels=1,rate=16000,average=32000,alignment=2,bits=16};
   Need(Marshal.SizeOf(typeof(Format))==18&&Marshal.SizeOf(typeof(Header))==48);
   IntPtr mic=IntPtr.Zero;
   var headers=new IntPtr[Count];var blocks=new IntPtr[Count];var prepared=new bool[Count];
   uint headerSize=(uint)Marshal.SizeOf(typeof(Header));
   using(var signal=new AutoResetEvent(false)){
    try{
     var rc=waveInOpen(out mic,0xffffffff,ref fmt,signal.SafeWaitHandle.DangerousGetHandle(),IntPtr.Zero,0x00050000);
     if(rc!=0){mic=IntPtr.Zero;throw new InvalidOperationException();}
     for(int i=0;i<Count;i++){
      var h=headers[i]=Marshal.AllocHGlobal((int)headerSize);
      blocks[i]=Marshal.AllocHGlobal(Block);
      Marshal.StructureToPtr(new Header{data=blocks[i],size=Block},h,false);
      Need(waveInPrepareHeader(mic,h,headerSize)==0);
      prepared[i]=true;
      Need(waveInAddBuffer(mic,h,headerSize)==0);
     }
     if(stopped)return;
     Need(waveInStart(mic)==0);
     var clock=Stopwatch.StartNew();
     Send("OPEN");
     var chunk=new byte[Block];
     int next=0;
     long received=0;
     while(!stopped){
      if(clock.ElapsedMilliseconds-received>2400)throw new TimeoutException();
      var h=headers[next];
      var info=(Header)Marshal.PtrToStructure(h,typeof(Header));
      if((info.flags&1)==0){signal.WaitOne(65);continue;}
      if(info.recorded!=Block)throw new TimeoutException();
      Marshal.Copy(blocks[next],chunk,0,Block);
      received=clock.ElapsedMilliseconds;
      if(Accept(chunk))break;
      Need(waveInAddBuffer(mic,h,headerSize)==0);
      next=(next+1)%Count;
     }
    }finally{
     if(mic!=IntPtr.Zero){
      waveInReset(mic);
      for(int i=0;i<Count;i++)if(prepared[i])waveInUnprepareHeader(mic,headers[i],headerSize);
      waveInClose(mic);
     }
     for(int i=0;i<Count;i++){
      if(headers[i]!=IntPtr.Zero)Marshal.FreeHGlobal(headers[i]);
      if(blocks[i]!=IntPtr.Zero)Marshal.FreeHGlobal(blocks[i]);
     }
    }
   }
  }
  void Replay(string b64){
   Need(b64!=null&&b64.Length<=1100000);
   var bytes=Convert.FromBase64String(b64);
   Send("OPEN");
   for(int j=0;j<bytes.Length+19200;j+=Block){
    var chunk=new byte[Block];
    if(j<bytes.Length)Buffer.BlockCopy(bytes,j,chunk,0,Math.Min(Block,bytes.Length-j));
    if(Accept(chunk))break;
   }
  }
  public static void Main(string[] args){
   try{
    if(!Console.IsInputRedirected||!Console.IsOutputRedirected||args.Length!=1)return;
    Console.OutputEncoding=new UTF8Encoding(false);
    var v=new VoiceInput();
    if(args[0]=="--sample")v.Replay(Console.ReadLine());
    else{
     if(args[0]!="--one"||Console.ReadLine()!="START_ONCE")return;
     var guard=new Thread(delegate(){try{Console.ReadLine();}catch{}v.stopped=true;});
     guard.IsBackground=true;guard.Start();
     v.Listen();
    }
    if(v.stopped)return;
    Send(v.started?"PCM "+Convert.ToBase64String(v.raw.GetBuffer(),0,(int)v.raw.Length):"EMPTY");
   }catch(TimeoutException){Send("DROPPED");}
   catch{try{Send("ERROR");}catch{}}
  }
 }
}
