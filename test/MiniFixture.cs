// Self-contained test form. The driver in these tests sees only this PID.
using System;
using System.Windows.Forms;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public class Fixture:Form {
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams { get { var p=base.CreateParams; p.ExStyle|=0x08000000;return p; } }
    TextBox[] cells=new TextBox[4];
    Label bar;
    public Fixture(){
        Text="Super Agent Demo Sheet";
        FormBorderStyle=FormBorderStyle.FixedDialog;
        ShowInTaskbar=false;AutoScaleMode=AutoScaleMode.None;
        StartPosition=FormStartPosition.Manual;Location=new Point(-13500,200);
        ClientSize=new Size(600,400);
        BackColor=Color.White;Font=new Font("Segoe UI",12);
        bar=new Label{Location=new Point(0,0),Size=new Size(600,50),Text="  A    Review record     /    2026-12-26",ForeColor=Color.White,BackColor=Color.DarkSlateGray,TextAlign=ContentAlignment.MiddleLeft};
        Controls.Add(bar);
        for(int i=0;i<4;i++){
            int n=i;
            Controls.Add(new Label{Text="Row "+(i+1),Location=new Point(30,82+i*70),Size=new Size(110,30)});
            cells[i]=new TextBox{Location=new Point(155,76+i*70),Width=395,Text=i==0?"Finished":"",PasswordChar=i==3?'*':'\0'};
            Controls.Add(cells[i]);
            cells[i].TextChanged+=(s,e)=>Write("changed "+(n+1)+" "+cells[n].Text);
            cells[i].MouseDown+=(s,e)=>Write("clicked "+(n+1));
            cells[i].MouseWheel+=(s,e)=>Write("scrolled "+(n+1)+" "+e.Delta);
        }
        var b=new Button{Text="OK",Location=new Point(240,340),Size=new Size(120,42)};
        Controls.Add(b);b.Click+=(s,e)=>Write("button");
        Shown+=(s,e)=>BeginInvoke(new Action(()=>{Write("ready"); new Thread(Read){IsBackground=true}.Start();}));
    }
    static void Write(string v){ Console.WriteLine(v); Console.Out.Flush(); }
    void Read(){
        for(;;){
            string input=Console.ReadLine();
            if(input==null||input=="quit"){BeginInvoke(new Action(()=>Close()));return;}
            BeginInvoke(new Action(()=>{
                if(input=="redraw")bar.BackColor=Color.LightBlue;
                if(input=="rename")Text="New test document";
                if(input=="row")cells[1].BackColor=Color.Black;
                if(input=="clear")cells[2].Clear();
                Refresh();Write("ack "+input);
            }));
        }
    }
    [STAThread] public static void Main(){
        SetProcessDpiAwarenessContext(new IntPtr(-4));
        Console.OutputEncoding=new UTF8Encoding(false);
        Application.EnableVisualStyles();
        Application.Run(new Fixture());
    }
}
