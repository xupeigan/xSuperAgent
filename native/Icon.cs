using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
class IconMaker {
 static void Main(string[] a){
  using(var output=new BinaryWriter(File.Create(a[0]))){
   var sizes=new int[]{16,24,32,48,64,128,256};var chunks=new byte[sizes.Length][];
   output.Write((short)0);output.Write((short)1);output.Write((short)sizes.Length);
   int offset=6+16*sizes.Length;
   for(int i=0;i<sizes.Length;i++){
    int w=sizes[i];
    using(var img=new Bitmap(w,w,PixelFormat.Format32bppArgb))
    using(var g=Graphics.FromImage(img))
    using(var path=new GraphicsPath())
    using(var ink=new LinearGradientBrush(new Point(4,0),new Point(41,46),Color.FromArgb(88,139,255),Color.FromArgb(32,79,232)))
    using(var buf=new MemoryStream()){
     g.SmoothingMode=SmoothingMode.AntiAlias;g.ScaleTransform(w/48f,w/48f);
     path.AddArc(1,1,24,24,180,90);path.AddArc(23,1,24,24,270,90);path.AddArc(23,23,24,24,0,90);path.AddArc(1,23,24,24,90,90);path.CloseFigure();
     g.FillPath(ink,path);
     g.FillPolygon(Brushes.LightSteelBlue,new[]{new Point(9,26),new Point(24,18),new Point(39,26),new Point(24,34)});
     g.FillPolygon(Brushes.White,new[]{new Point(9,20),new Point(24,12),new Point(39,20),new Point(24,28)});
     using(var pen=new Pen(Color.White,2.7f))g.DrawLines(pen,new[]{new Point(12,32),new Point(24,38),new Point(36,32)});
     img.Save(buf,ImageFormat.Png);chunks[i]=buf.ToArray();
    }
    output.Write((byte)w);output.Write((byte)w);output.Write((short)0);output.Write((short)1);output.Write((short)32);
    output.Write(chunks[i].Length);output.Write(offset);offset+=chunks[i].Length;
   }
   foreach(byte[] blob in chunks)output.Write(blob);
  }
 }
}
