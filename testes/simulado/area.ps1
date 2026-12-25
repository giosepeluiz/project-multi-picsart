# Compara a área de transferência com o arquivo original, pixel a pixel.
param([string]$Original)
Add-Type -AssemblyName System.Drawing, System.Windows.Forms, PresentationCore, WindowsBase
Add-Type @'
using System;using System.Runtime.InteropServices;
public static class A{
[DllImport("user32.dll")]static extern bool OpenClipboard(IntPtr h);[DllImport("user32.dll")]static extern bool CloseClipboard();
[DllImport("user32.dll")]static extern IntPtr GetClipboardData(uint f);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern uint RegisterClipboardFormat(string s);
[DllImport("kernel32.dll")]static extern IntPtr GlobalLock(IntPtr h);[DllImport("kernel32.dll")]static extern bool GlobalUnlock(IntPtr h);[DllImport("kernel32.dll")]static extern UIntPtr GlobalSize(IntPtr h);
public static byte[] Ler(string nome,uint f){if(nome!=null)f=RegisterClipboardFormat(nome);for(int i=0;i<20&&!OpenClipboard(IntPtr.Zero);i++)System.Threading.Thread.Sleep(50);
try{var h=GetClipboardData(f);if(h==IntPtr.Zero)return null;var b=new byte[(int)GlobalSize(h)];Marshal.Copy(GlobalLock(h),b,0,b.Length);GlobalUnlock(h);return b;}finally{CloseClipboard();}}
// Diferença entre BGRA de cima para baixo e o DIB, que vem de baixo para cima.
public static bool Dib(byte[] d,byte[] p,int w,int h){int s=w*4;for(int y=0;y<h;y++){int a=124+(h-1-y)*s,b=y*s;for(int x=0;x<s;x++)if(d[a+x]!=p[b+x])return false;}return true;}
public static bool Igual(byte[] a,byte[] b){if(a.Length!=b.Length)return false;for(int i=0;i<a.Length;i++)if(a[i]!=b[i])return false;return true;}
}
'@
function Pixels($fluxo) {
  $q = [Windows.Media.Imaging.BitmapDecoder]::Create($fluxo, 'PreservePixelFormat,IgnoreColorProfile', 'OnLoad').Frames[0]
  $c = New-Object Windows.Media.Imaging.FormatConvertedBitmap $q, ([Windows.Media.PixelFormats]::Bgra32), $null, 0
  $b = New-Object byte[] ($c.PixelWidth * 4 * $c.PixelHeight); $c.CopyPixels($b, $c.PixelWidth * 4, 0)
  , @($b, $c.PixelWidth, $c.PixelHeight)
}
$f = [IO.File]::OpenRead($Original); $o = Pixels $f; $f.Close()
$png = Pixels (New-Object IO.MemoryStream (, [A]::Ler('PNG', 0)))
$h = [A]::Ler('CanIncludeInClipboardHistory', 0)
"png=$(if ([A]::Igual($png[0], $o[0])) {'igual'} else {'DIFERENTE'}) dib=$(if ([A]::Dib([A]::Ler([NullString]::Value, 17), $o[0], $o[1], $o[2])) {'igual'} else {'DIFERENTE'}) historico=$([BitConverter]::ToInt32($h, 0)) $($o[1])x$($o[2])"
