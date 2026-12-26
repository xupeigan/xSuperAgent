// A separate, disposable Win32 edit target. No files, clipboard, network or model access.
using System;
using System.Drawing;
using System.Windows.Forms;
using System.Threading;
using System.IO;
using System.Text;
namespace PersonalHarness {
 internal sealed class Practice : Form {
  readonly bool isolated;
  readonly float scale;
  int Px(int x){return (int)Math.Round(scale*x);}
  readonly TextBox[] rows=new TextBox[3];
  readonly Label count;
  protected override bool ShowWithoutActivation{get{return true;}}
  protected override CreateParams CreateParams{get{var p=base.CreateParams;if(isolated)p.ExStyle|=0x08000000;return p;}}
  static Color Blue=Color.FromArgb(39,87,190),Ink=Color.FromArgb(23,32,53),Sub=Color.FromArgb(92,105,130);
  Label Line(string text,Color color,int x,int y,int w,int h,float size=10,bool strong=false){
   var l=new Label{Text=text,ForeColor=color,TextAlign=ContentAlignment.MiddleLeft,Font=new Font("Microsoft YaHei UI",size,strong?FontStyle.Bold:FontStyle.Regular)};
   l.SetBounds(Px(x),Px(y),Px(w),Px(h));Controls.Add(l);return l;
  }
  public Practice(bool hidden){
   isolated=hidden;
   AutoScaleMode=AutoScaleMode.None;
   using(var g=CreateGraphics())scale=g.DpiX/96f;
   Text="Super Agent · 本地练习表";FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
   BackColor=Color.White;StartPosition=FormStartPosition.Manual;ShowInTaskbar=!hidden;
   Font=new Font("Microsoft YaHei UI",10f);ClientSize=new Size(Px(564),Px(344));
   Line("本地练习表",Ink,24,14,235,36,15,true);
   Line("SUPER AGENT     /     01",Blue,345,16,195,30,9,true).TextAlign=ContentAlignment.MiddleRight;
   Line("在桌面助手里点选下方空框。关闭此表后，练习内容即释放。",Sub,24,51,520,25,10);
   for(int i=0;i<3;i++){
    var y=94+62*i;
    Line("第 "+(i+1)+" 行",Sub,24,y,82,36,11,true);
    var cell=rows[i]=new TextBox{Font=new Font("Microsoft YaHei UI",14f),MaxLength=400,BorderStyle=BorderStyle.FixedSingle};
    cell.SetBounds(Px(112),Px(y),Px(423),Px(36));Controls.Add(cell);cell.TextChanged+=Changed;
   }
   count=Line("0 / 3 已填写",Blue,24,279,250,36,11,true);
   Line("不会提交或保存",Sub,295,279,241,36).TextAlign=ContentAlignment.MiddleRight;
   Paint+=(o,e)=>{using(var pen=new Pen(Color.FromArgb(223,230,240)))e.Graphics.DrawLine(pen,Px(24),Px(271),Px(535),Px(271));};
   var area=Screen.PrimaryScreen.WorkingArea;
   Location=isolated?new Point(-12100,-1550):new Point(area.Left+Px(20),area.Top+Px(90));
   Shown+=delegate{
    Console.Out.WriteLine("READY");Console.Out.Flush();
    var watch=new Thread(delegate(){
     try{while(Console.ReadLine()!=null){} }catch{}
     try{if(IsHandleCreated)BeginInvoke(new Action(Close));}catch{}
    });watch.IsBackground=true;watch.Start();
   };
  }
  void Changed(object o,EventArgs e){
   int filled=0;
   foreach(var cell in rows)if(cell!=null&&cell.TextLength>0)filled++;
   if(count!=null)count.Text=filled+" / 3 已填写";
  }
  [STAThread] public static void Main(string[] args){
   if(args.Length!=1||(args[0]!="--practice"&&args[0]!="--isolated")||!Console.IsInputRedirected)return;
   Console.OutputEncoding=new UTF8Encoding(false);
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   Application.Run(new Practice(args[0]=="--isolated"));
  }
 }
}
