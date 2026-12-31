# Draws one window of the test browser, with its title bar, into a PNG. Only that window: nothing else on the screen.
#   powershell -File window.ps1 <process id> <window title> <out.png>
param([int]$ProcessId, [string]$Title, [string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class Win {
  public delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [StructLayout(LayoutKind.Sequential)] public struct Box { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out Box b);
  public static IntPtr Find(uint pid, string title) { IntPtr found = IntPtr.Zero; EnumWindows((h, p) => { uint id; GetWindowThreadProcessId(h, out id); if (id == pid && IsWindowVisible(h)) { var s = new StringBuilder(300); GetWindowText(h, s, 300); if (s.ToString().StartsWith(title) && !s.ToString().Contains("Google Chrome")) { found = h; return false; } } return true; }, IntPtr.Zero); return found; }
}
'@
[void][Win]::SetProcessDPIAware()
$h = [Win]::Find($ProcessId, $Title); if ($h -eq [IntPtr]::Zero) { Write-Error "window not found"; exit 1 }
$b = New-Object Win+Box; [void][Win]::GetWindowRect($h, [ref]$b)
$image = New-Object Drawing.Bitmap ($b.R - $b.L), ($b.B - $b.T); $g = [Drawing.Graphics]::FromImage($image); $dc = $g.GetHdc(); [void][Win]::PrintWindow($h, $dc, 2); $g.ReleaseHdc($dc)
$image.Save($Out); $p = $image.GetPixel([int]($image.Width / 2), 14); "{0:x2}{1:x2}{2:x2} {3}x{4}" -f $p.R, $p.G, $p.B, $image.Width, $image.Height
