/**
 * Windows scroll helper – compiles a tiny C# exe (via csc.exe) that sends
 * mouse-wheel events to a target window handle.  Falls back to a PowerShell
 * script if csc.exe is unavailable.
 *
 * The compiled exe starts in ~50ms vs PowerShell's ~500ms.
 */
import { execFile, execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';

let windowHandle = '';
let scrollExePath: string | null = null;
let scrollPs1Path: string | null = null;
let useExe = false;

// ── C# source for the compiled helper ──────────────────────────────

const SCROLL_CS = `using System;
using System.Runtime.InteropServices;
using System.Threading;
class ScrollTool {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern void mouse_event(uint f,int x,int y,int d,IntPtr e);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out RECT r);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x,int y);
  [StructLayout(LayoutKind.Sequential)]
  struct RECT { public int Left, Top, Right, Bottom; }
  static void Main(string[] a) {
    if (a.Length < 1) return;
    var h = new IntPtr(long.Parse(a[0]));
    int amt = a.Length > 1 ? int.Parse(a[1]) : -360;
    SetForegroundWindow(h);
    RECT r; GetWindowRect(h, out r);
    SetCursorPos((r.Left + r.Right) / 2, (r.Top + r.Bottom) / 2);
    Thread.Sleep(80);
    mouse_event(0x0800, 0, 0, amt, IntPtr.Zero);
  }
}`;

// ── PowerShell fallback script ─────────────────────────────────────

const SCROLL_PS1 = `param([string]$hwnd, [int]$amount = -360)
Add-Type -MemberDefinition '
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern void mouse_event(uint f,int x,int y,int d,IntPtr e);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out RECT r);
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
[StructLayout(LayoutKind.Sequential)] public struct RECT{public int L,T,R,B;}
' -Name U -Namespace W
$h=[IntPtr]::new([long]$hwnd)
[W.U]::SetForegroundWindow($h)
$r=New-Object W.U+RECT
[W.U]::GetWindowRect($h,[ref]$r)
[W.U]::SetCursorPos([int](($r.L+$r.R)/2),[int](($r.T+$r.B)/2))
Start-Sleep -Milliseconds 80
[W.U]::mouse_event(0x0800,0,0,$amount,[IntPtr]::Zero)
`;

// ── Helpers ────────────────────────────────────────────────────────

function getTmpDir(): string {
  const d = path.join(os.tmpdir(), 'screensnap');
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  return d;
}

function findCsc(): string | null {
  const windir = process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function tryCompileExe(): boolean {
  const tmp = getTmpDir();
  const exePath = path.join(tmp, 'scroll_tool.exe');

  // Reuse previously compiled exe
  if (fs.existsSync(exePath)) {
    scrollExePath = exePath;
    return true;
  }

  const csc = findCsc();
  if (!csc) return false;

  const csPath = path.join(tmp, 'scroll_tool.cs');
  try {
    fs.writeFileSync(csPath, SCROLL_CS);
    execFileSync(csc, ['/nologo', '/optimize', `/out:${exePath}`, csPath], {
      timeout: 15000,
      windowsHide: true,
    });
    if (fs.existsSync(exePath)) {
      scrollExePath = exePath;
      return true;
    }
  } catch (err) {
    console.warn('Failed to compile scroll helper exe:', err);
  }
  return false;
}

function ensurePs1(): string {
  if (scrollPs1Path && fs.existsSync(scrollPs1Path)) return scrollPs1Path;
  const tmp = getTmpDir();
  scrollPs1Path = path.join(tmp, 'scroll_tool.ps1');
  fs.writeFileSync(scrollPs1Path, SCROLL_PS1, 'utf8');
  return scrollPs1Path;
}

// ── Public API ─────────────────────────────────────────────────────

export function initScrollHelper(hwnd: string): Promise<void> {
  windowHandle = hwnd;

  // Try compiling a native exe first (fast ~50ms per scroll)
  useExe = tryCompileExe();

  // Fallback: prepare PowerShell script (~500ms per scroll)
  if (!useExe) {
    ensurePs1();
    console.log('scroll-helper: using PowerShell fallback');
  } else {
    console.log('scroll-helper: using compiled exe');
  }

  return Promise.resolve();
}

export function sendScroll(notches: number = -3): Promise<void> {
  return new Promise((resolve) => {
    if (!windowHandle) { resolve(); return; }

    const amount = notches * 120;

    if (useExe && scrollExePath) {
      execFile(scrollExePath, [windowHandle, String(amount)], {
        timeout: 5000,
        windowsHide: true,
      }, (err) => {
        if (err) console.warn('scroll exe failed:', err.message);
        resolve();
      });
    } else {
      const script = ensurePs1();
      execFile('powershell.exe', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass',
        '-File', script,
        '-hwnd', windowHandle,
        '-amount', String(amount),
      ], { timeout: 8000, windowsHide: true }, (err) => {
        if (err) console.warn('scroll ps1 failed:', err.message);
        resolve();
      });
    }
  });
}

export function stopScrollHelper(): void {
  windowHandle = '';
}
