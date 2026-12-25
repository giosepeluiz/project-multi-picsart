# Preenche e confirma a tela de salvar (1001) ou de abrir (1148) do app, sem mexer no mouse nem no teclado da pessoa.
param([int]$Processo, [string]$Destino)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]; $T = [Windows.Automation.TreeScope]
function Cond($p, $v) { New-Object Windows.Automation.PropertyCondition $p, $v }
for ($i = 0; $i -lt 60; $i++) {
  $d = $A::RootElement.FindAll($T::Children, (Cond $A::ProcessIdProperty $Processo)) | ForEach-Object { if ($_.Current.ClassName -eq '#32770') { $_ } else { $_.FindFirst($T::Descendants, (Cond $A::ClassNameProperty '#32770')) } } | Select-Object -First 1
  $campo = if ($d) { $d.FindFirst($T::Descendants, (New-Object Windows.Automation.AndCondition (New-Object Windows.Automation.OrCondition (Cond $A::AutomationIdProperty '1001'), (Cond $A::AutomationIdProperty '1148')), (Cond $A::ClassNameProperty 'Edit'))) }
  if ($campo) { break }; Start-Sleep -Milliseconds 200
}
Add-Type @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class J{
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessage(IntPtr h,uint m,IntPtr w,string l);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessage(IntPtr h,uint m,IntPtr w,StringBuilder l);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);}
'@
$h = [IntPtr]$campo.Current.NativeWindowHandle; $t = New-Object Text.StringBuilder 300
[void][J]::SendMessage($h, 0x0D, [IntPtr]300, $t); "sugerido=$t"
Start-Sleep -Milliseconds 300
# Trocar a seleção avisa a tela da mudança; só escrever o texto não avisa e ela salvaria no lugar errado.
[void][J]::SendMessage($h, 0xB1, [IntPtr]::Zero, [NullString]::Value)
[void][J]::SendMessage($h, 0x0C, [IntPtr]::Zero, '')
[void][J]::SendMessage($h, 0xC2, [IntPtr]1, $Destino)
Start-Sleep -Milliseconds 500
[void][J]::PostMessage([IntPtr]$d.Current.NativeWindowHandle, 0x111, [IntPtr]1, [IntPtr]::Zero)
