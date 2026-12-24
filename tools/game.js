#!/usr/bin/env node
// The only way we start the game. One test at a time, only from a test copy, in a small silent window, always closed again.
// How to use it: docs/TESTING.md, or run it without arguments.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net'), crypto = require('crypto');
const { spawn, spawnSync, execFileSync } = require('child_process'), K = require('./copies.js'); // copies.js: what we may touch, and nothing else

const ROOT = path.join(__dirname, '..'), LOCAL = path.join(ROOT, 'local'), GT = path.join(LOCAL, 'gametests');
const SLOTS = path.join(GT, 'slots'), LOCK = path.join(SLOTS, 'game.lock'), RUNS = path.join(GT, 'runs'), BIN = path.join(GT, 'bin');
const SHOTS = path.join(LOCAL, 'shots'), HISTORY = path.join(GT, 'history.txt'), CURRENT = path.join(GT, 'current.json');
const PIPE = '\\\\.\\pipe\\cw3-game-' + crypto.createHash('md5').update(ROOT.toLowerCase()).digest('hex').slice(0, 8);
const APP = '42680', EXE = K.EXE, GB = 2 ** 30, MAX_SECONDS = 5400;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clock = () => new Date().toTimeString().slice(0, 8);
const norm = p => path.resolve(p).toLowerCase();
const standIn = p => K.standIn(p, ROOT);
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const die = (msg, code = 1) => { console.error(msg); process.exit(code); };

// Machine-specific places live in local/game.json (never committed).
function settings() {
  const s = readJson(path.join(LOCAL, 'game.json'));
  if (!s || !s.copies || !s.copies.A) die('local/game.json is missing. Example:\n' + JSON.stringify({ copies: { A: 'X:/copies/copy-A', B: 'X:/copies/copy-B' }, steamInstall: 'X:/SteamLibrary/steamapps/common/<game>', size: '1024x576', modFolder: 'cw3coop' }, null, 1));
  return Object.assign({ size: '1024x576', modFolder: 'cw3coop', ports: { A: 28960, B: 28970 }, minFreeGB: { one: 5, pair: 7 } }, s);
}

// ---------------------------------------------------------------- Windows helper (C#, built once by PowerShell into local/)
const CS = String.raw`
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Imaging;
using System.Globalization; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DevEnumCom {}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevEnum { [PreserveSig] int EnumAudioEndpoints(int f, int m, out IDevColl c); [PreserveSig] int GetDefaultAudioEndpoint(int f, int r, out IDev d); }
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevColl { [PreserveSig] int GetCount(out int n); [PreserveSig] int Item(int i, out IDev d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDev { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMgr2 { int a(); int b(); [PreserveSig] int GetSessionEnumerator(out ISessEnum e); }
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISessEnum { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
[ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISess2 { int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j(); int k(); [PreserveSig] int GetProcessId(out uint pid); }
[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVol { [PreserveSig] int SetMasterVolume(float v, ref Guid g); [PreserveSig] int GetMasterVolume(out float v); [PreserveSig] int SetMute(int m, ref Guid g); [PreserveSig] int GetMute(out int m); }
[ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMeter { [PreserveSig] int GetPeakValue(out float v); }

static class H {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desk, title; public int x, y, xs, ys, xc, yc, fill, flags; public short show, cb2; public IntPtr r2, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr hp, ht; public int pid, tid; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, int m, IntPtr w, StringBuilder l, int f, int t, out IntPtr r);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int c);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
  static bool Game(int pid) { try { return Ours(pid) || Process.GetProcessById(pid).ProcessName.StartsWith("iw5"); } catch { return true; } }
  static IntPtr Next() { IntPtr best = IntPtr.Zero; EnumWindows((h, l) => { if (!IsWindowVisible(h) || IsIconic(h)) return true; RECT r; GetWindowRect(h, out r); if (r.R - r.L < 200 || r.B - r.T < 100) return true; var t = new StringBuilder(8); GetWindowText(h, t, 8); if (t.Length == 0 || Game(PidOf(h))) return true; best = h; return false; }, IntPtr.Zero); return best != IntPtr.Zero ? best : GetShellWindow(); }
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessW(string app, StringBuilder cmd, IntPtr a, IntPtr b, bool inh, uint fl, [MarshalAs(UnmanagedType.LPWStr)] string env, string dir, ref SI si, out PI pi);
  [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr t);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint c);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateProcess(IntPtr h, uint c);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, int pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool QueryFullProcessImageNameW(IntPtr h, int f, StringBuilder s, ref int n);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObjectW(IntPtr a, string n);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr p, int n);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);

  static Dictionary<int, IntPtr> mine = new Dictionary<int, IntPtr>(); static IntPtr job; static object gate = new object();
  static volatile bool guardFocus = true; static int stolen, returned; static IntPtr lastOther;
  static string Q(string s) { var b = new StringBuilder("\""); foreach (char c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.AppendFormat("\\u{0:x4}", (int)c); else b.Append(c); } return b.Append('"').ToString(); }
  static string F(double d) { return d.ToString("0.####", CultureInfo.InvariantCulture); }
  static string PathOf(int pid) { IntPtr h = OpenProcess(0x1000, false, pid); if (h == IntPtr.Zero) return ""; var s = new StringBuilder(1024); int n = 1024; bool ok = QueryFullProcessImageNameW(h, 0, s, ref n); CloseHandle(h); return ok ? s.ToString() : ""; }
  static int PidOf(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return (int)p; }
  static bool Ours(int pid) { lock (gate) return mine.ContainsKey(pid); }

  // Kill-on-close job: if this helper dies for any reason, the game it started dies with it.
  static string Launch(string exe, string dir, string args, string extra) {
    if (job == IntPtr.Zero) { job = CreateJobObjectW(IntPtr.Zero, null); int n = 144; IntPtr m = Marshal.AllocHGlobal(n); for (int i = 0; i < n; i++) Marshal.WriteByte(m, i, 0); Marshal.WriteInt32(m, 16, 0x2000); if (!SetInformationJobObject(job, 9, m, n)) return "{\"error\":\"no job object\"}"; Marshal.FreeHGlobal(m); }
    var all = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase); foreach (System.Collections.DictionaryEntry e in Environment.GetEnvironmentVariables()) all[(string)e.Key] = (string)e.Value;
    foreach (string kv in extra.Split('\u001f')) { int eq = kv.IndexOf('='); if (eq > 0) all[kv.Substring(0, eq)] = kv.Substring(eq + 1); } var block = new StringBuilder(); foreach (var e in all) block.Append(e.Key).Append('=').Append(e.Value).Append('\0'); block.Append('\0');
    var si = new SI(); si.cb = Marshal.SizeOf(typeof(SI)); si.flags = 1; si.show = 4; PI pi;
    if (!CreateProcessW(exe, new StringBuilder("\"" + exe + "\"" + (args == "" ? "" : " " + args)), IntPtr.Zero, IntPtr.Zero, false, 0x404, block.ToString(), dir, ref si, out pi)) return "{\"error\":\"could not start, Windows error " + Marshal.GetLastWin32Error() + "\"}";
    if (!AssignProcessToJobObject(job, pi.hp)) { TerminateProcess(pi.hp, 1); return "{\"error\":\"could not put the game in the job\"}"; }
    lock (gate) mine[pi.pid] = pi.hp; ResumeThread(pi.ht); CloseHandle(pi.ht); return "{\"pid\":" + pi.pid + "}";
  }
  static string Procs(string names) {
    var b = new StringBuilder("["); foreach (string n in names.Split(',')) foreach (Process p in Process.GetProcessesByName(n)) { try { string st = ""; double cpu = 0; try { st = p.StartTime.ToUniversalTime().ToString("o"); cpu = p.TotalProcessorTime.TotalSeconds; } catch { }
      if (b.Length > 1) b.Append(','); b.Append("{\"name\":" + Q(n) + ",\"pid\":" + p.Id + ",\"ours\":" + (Ours(p.Id) ? "true" : "false") + ",\"path\":" + Q(PathOf(p.Id)) + ",\"start\":" + Q(st) + ",\"mem\":" + p.WorkingSet64 + ",\"priv\":" + p.PrivateMemorySize64 + ",\"cpu\":" + F(cpu) + "}"); } catch { } }
    return b.Append("]").ToString();
  }
  static string TextOf(IntPtr h) { var s = new StringBuilder(2048); IntPtr r; SendMessageTimeout(h, 13, (IntPtr)2000, s, 2, 200, out r); return s.ToString(); }
  static string Wins(int pid) {
    var b = new StringBuilder("["); EnumWindows((h, l) => { if (PidOf(h) != pid || !IsWindowVisible(h)) return true; var t = new StringBuilder(512); var c = new StringBuilder(256); GetWindowText(h, t, 512); GetClassName(h, c, 256); RECT r, k; GetWindowRect(h, out r); GetClientRect(h, out k);
      if (b.Length > 1) b.Append(','); b.Append("{\"hwnd\":" + (long)h + ",\"title\":" + Q(t.ToString()) + ",\"cls\":" + Q(c.ToString()) + ",\"x\":" + r.L + ",\"y\":" + r.T + ",\"w\":" + (r.R - r.L) + ",\"h\":" + (r.B - r.T) + ",\"cw\":" + k.R + ",\"ch\":" + k.B + ",\"min\":" + (IsIconic(h) ? "true" : "false") + ",\"hung\":" + (IsHungAppWindow(h) ? "true" : "false") + ",\"front\":" + (GetForegroundWindow() == h ? "true" : "false") + ",\"texts\":[");
      if (c.ToString() == "#32770") { bool first = true; EnumChildWindows(h, (q, z) => { string s = TextOf(q); if (s != "") { if (!first) b.Append(','); first = false; b.Append(Q(s)); } return true; }, IntPtr.Zero); }
      b.Append("]}"); return true; }, IntPtr.Zero);
    return b.Append("]").ToString();
  }
  // Only this window's own picture; never the screen, so nothing else of the desktop can end up in it.
  static string Shot(IntPtr h, string file) {
    RECT k; IntPtr own = GetWindowDpiAwarenessContext(h), was = SetThreadDpiAwarenessContext(own); GetClientRect(h, out k); SetThreadDpiAwarenessContext(was); int w = k.R, ht = k.B; if (w < 8 || ht < 8) return "{\"error\":\"window has no size\"}"; if (IsIconic(h)) return "{\"error\":\"window is minimised\"}";
    var bmp = new Bitmap(w, ht, PixelFormat.Format32bppRgb); bool ok = false; var th = new Thread(() => { SetThreadDpiAwarenessContext(own); using (var g = Graphics.FromImage(bmp)) { IntPtr dc = g.GetHdc(); ok = PrintWindow(h, dc, 3); g.ReleaseHdc(dc); } }); th.IsBackground = true; th.Start(); if (!th.Join(2500)) return "{\"error\":\"the window did not answer\"}"; if (!ok) return "{\"error\":\"PrintWindow failed\"}";
    long sum = 0; int n = 0, dark = 0; var col = new HashSet<int>(); ulong hash = 1469598103934665603; for (int y = 2; y < ht; y += Math.Max(1, ht / 90)) for (int x = 2; x < w; x += Math.Max(1, w / 160)) { int c = bmp.GetPixel(x, y).ToArgb(); int lum = ((c >> 16 & 255) * 3 + (c >> 8 & 255) * 6 + (c & 255)) / 10; sum += lum; n++; if (lum < 12) dark++; col.Add(c & 0xF0F0F0); hash = (hash ^ (uint)(c & 0xF0F0F0)) * 1099511628211; }
    if (file != "") bmp.Save(file, ImageFormat.Png); bmp.Dispose();
    return "{\"w\":" + w + ",\"h\":" + ht + ",\"light\":" + F((double)sum / n) + ",\"dark\":" + F((double)dark / n) + ",\"colors\":" + col.Count + ",\"hash\":\"" + hash.ToString("x") + "\"}";
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct DM { [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dev; public short v1, v2, size, extra; public int fields, px, py, o, fo; public short c1, c2, c3, c4, c5; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form; public short lp; public int bpp, w, h, fl, hz, x1, x2, x3, x4, x5, x6, x7, x8; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string d, int i, ref DM m);
  // The window sizes the game will offer on the screen at this point: it takes them from the screen's own list.
  static string Modes(int x, int y) { string dev = System.Windows.Forms.Screen.FromPoint(new Point(x, y)).DeviceName; var seen = new SortedSet<string>(); var m = new DM(); m.size = (short)Marshal.SizeOf(typeof(DM)); for (int i = 0; EnumDisplaySettingsW(dev, i, ref m); i++) if (m.bpp == 32 && m.w >= 640 && m.h >= 480) seen.Add("\"" + m.w + "x" + m.h + "\""); return "[" + string.Join(",", seen) + "]"; }
  static string Fit(IntPtr h, int w, int ht) { IntPtr was = SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(h)); try { RECT r, k; GetWindowRect(h, out r); GetClientRect(h, out k); bool ok = SetWindowPos(h, (IntPtr)1, 0, 0, w + r.R - r.L - k.R, ht + r.B - r.T - k.B, 0x4012); return "{\"ok\":" + (ok ? "true" : "false") + "}"; } finally { SetThreadDpiAwarenessContext(was); } }
  static string Kill(int pid, string under) {
    string p = PathOf(pid); if (p == "") return "{\"gone\":true}"; if (!p.ToLowerInvariant().StartsWith(under.ToLowerInvariant())) return "{\"error\":\"refused: that process is not where you said\"}";
    IntPtr h = OpenProcess(1 | 0x100000, false, pid); if (h == IntPtr.Zero) return "{\"error\":\"Windows error " + Marshal.GetLastWin32Error() + "\"}"; bool ok = TerminateProcess(h, 1); WaitForSingleObject(h, 5000); CloseHandle(h); return "{\"killed\":" + (ok ? "true" : "false") + "}";
  }
  static string Exit(int pid) { IntPtr h; lock (gate) if (!mine.TryGetValue(pid, out h)) return "{\"error\":\"not ours\"}"; if (WaitForSingleObject(h, 0) != 0) return "{\"running\":true}"; uint c; GetExitCodeProcess(h, out c); return "{\"running\":false,\"code\":" + c + "}"; }
  // Silence at Windows level too, in case the game makes noise before it reads its own volume setting.
  static string Audio(int pid, bool mute) {
    int found = 0, muted = 0; float peak = 0; var none = Guid.Empty; var iid = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
    try { var en = (IDevEnum)new DevEnumCom(); IDevColl all; int nd; if (en.EnumAudioEndpoints(0, 1, out all) != 0) return "{\"error\":\"no sound devices\"}"; all.GetCount(out nd);
      for (int d = 0; d < nd; d++) { IDev dev; object o; if (all.Item(d, out dev) != 0 || dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) continue; ISessEnum se; if (((IMgr2)o).GetSessionEnumerator(out se) != 0) continue; int n; se.GetCount(out n);
        for (int i = 0; i < n; i++) { object s; uint p; if (se.GetSession(i, out s) != 0) continue; ((ISess2)s).GetProcessId(out p); if (p != pid) continue; found++; var v = (IVol)s; if (mute) v.SetMute(1, ref none); int m; v.GetMute(out m); if (m != 0) muted++; float k; ((IMeter)s).GetPeakValue(out k); if (k > peak) peak = k; } }
    } catch (Exception e) { return "{\"error\":" + Q(e.Message) + "}"; }
    return "{\"streams\":" + found + ",\"muted\":" + muted + ",\"peak\":" + F(peak) + "}";
  }
  // If the game window takes the keyboard by itself while starting, give it back to the window that had it.
  static void Watch() {
    int tick = 0; IntPtr seen = IntPtr.Zero; while (true) { Thread.Sleep(40); tick++; try {
      IntPtr f = GetForegroundWindow(); int p = f == IntPtr.Zero ? 0 : PidOf(f); bool ours = p != 0 && Ours(p);
      if (f != IntPtr.Zero && !ours && f != seen) { seen = f; if (!Game(p)) lastOther = f; }
      if (ours) seen = f; if (ours && guardFocus) { if (lastOther == IntPtr.Zero || !IsWindow(lastOther) || !IsWindowVisible(lastOther)) lastOther = Next(); stolen++; uint x, t = GetWindowThreadProcessId(f, out x), me = GetCurrentThreadId(); AttachThreadInput(me, t, true); SetForegroundWindow(lastOther); AttachThreadInput(me, t, false); Thread.Sleep(30); if (GetForegroundWindow() != f) { returned++; SetWindowPos(f, (IntPtr)1, 0, 0, 0, 0, 0x4013); } }
      if (tick % 6 == 0) { int[] ids; lock (gate) { ids = new int[mine.Count]; mine.Keys.CopyTo(ids, 0); } foreach (int id in ids) Audio(id, true); }
    } catch { } }
  }
  [STAThread] static int Main(string[] a) {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch { } Console.OutputEncoding = new UTF8Encoding(false); var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    var w = new Thread(Watch); w.IsBackground = true; w.SetApartmentState(ApartmentState.MTA); w.Start(); string line;
    while ((line = input.ReadLine()) != null) { string[] s = line.Split('\t'); string r; try { switch (s[1]) {
      case "launch": r = Launch(s[2], s[3], s[4], s.Length > 5 ? s[5] : ""); break; case "modes": r = Modes(int.Parse(s[2]), int.Parse(s[3])); break; case "fit": r = Fit((IntPtr)long.Parse(s[2]), int.Parse(s[3]), int.Parse(s[4])); break; case "procs": r = Procs(s[2]); break; case "wins": r = Wins(int.Parse(s[2])); break; case "shot": r = Shot((IntPtr)long.Parse(s[2]), s[3]); break;
      case "close": r = "{\"sent\":" + (PostMessage((IntPtr)long.Parse(s[2]), 16, IntPtr.Zero, IntPtr.Zero) ? "true" : "false") + "}"; break;
      case "answer": r = "{\"sent\":" + (PostMessage((IntPtr)long.Parse(s[2]), 0x111, (IntPtr)int.Parse(s[3]), IntPtr.Zero) ? "true" : "false") + "}"; break;
      case "kill": r = Kill(int.Parse(s[2]), s[3]); break; case "exit": r = Exit(int.Parse(s[2])); break; case "audio": r = Audio(int.Parse(s[2]), true); break;
      case "place": r = "{\"ok\":" + (SetWindowPos((IntPtr)long.Parse(s[2]), (IntPtr)1, int.Parse(s[3]), int.Parse(s[4]), 0, 0, 0x4011) ? "true" : "false") + "}"; break;
      case "focus": if (s[2] != "") guardFocus = s[2] == "on"; r = "{\"taken\":" + stolen + ",\"given_back\":" + returned + ",\"guarding\":" + (guardFocus ? "true" : "false") + "}"; break;
      case "busy": int q; r = "{\"state\":" + (SHQueryUserNotificationState(out q) == 0 ? q : 0) + "}"; break;
      case "screens": var b = new StringBuilder("["); foreach (var c in System.Windows.Forms.Screen.AllScreens) { if (b.Length > 1) b.Append(','); b.Append("{\"main\":" + (c.Primary ? "true" : "false") + ",\"x\":" + c.WorkingArea.X + ",\"y\":" + c.WorkingArea.Y + ",\"w\":" + c.WorkingArea.Width + ",\"h\":" + c.WorkingArea.Height + "}"); } r = b.Append("]").ToString(); break;
      default: r = "{\"error\":\"unknown request\"}"; break; } } catch (Exception e) { r = "{\"error\":" + Q(e.Message) + "}"; } Console.WriteLine(s[0] + "\t" + r); }
    return 0;
  }
}`;
function helperExe() {
  const exe = path.join(BIN, 'gamehelper-' + crypto.createHash('md5').update(CS).digest('hex').slice(0, 8) + '.exe');
  if (fs.existsSync(exe)) return exe;
  fs.mkdirSync(BIN, { recursive: true });
  const src = exe.replace(/exe$/, 'cs'), tmp = exe + '.' + process.pid + '.tmp.exe'; fs.writeFileSync(src, CS);
  const ps = `$ErrorActionPreference='Stop'; Add-Type -TypeDefinition ([IO.File]::ReadAllText($env:CW3_SRC)) -OutputAssembly $env:CW3_OUT -OutputType ConsoleApplication -ReferencedAssemblies System.Drawing,System.Windows.Forms`;
  try { execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { env: { ...process.env, CW3_SRC: src, CW3_OUT: tmp }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { die('The window helper did not build:\n' + (e.stderr || e.message)); }
  try { fs.renameSync(tmp, exe); } catch { fs.rmSync(tmp, { force: true }); }
  return exe;
}
function helper(extraEnv) {
  const p = spawn(helperExe(), [], { env: { ...process.env, ...extraEnv }, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }), open = new Map(); let n = 0, buf = '';
  p.stdout.setEncoding('utf8'); p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(), t = l.indexOf('\t'); buf = buf.slice(i + 1); const f = open.get(l.slice(0, t)); if (f) { open.delete(l.slice(0, t)); let v; try { v = JSON.parse(l.slice(t + 1)); } catch { v = { error: 'bad answer' }; } f(v); } } });
  p.on('exit', () => { for (const f of open.values()) f({ error: 'helper ended' }); open.clear(); p.gone = true; }); p.stdin.on('error', () => { });
  const ask = (cmd, ...a) => new Promise(r => { if (p.gone) return r({ error: 'helper ended' }); const id = String(++n); open.set(id, r); p.stdin.write([id, cmd, ...a.map(x => String(x ?? '').replace(/[\t\r\n]/g, ' '))].join('\t') + '\n'); });
  return { ask, end: () => { try { p.stdin.end(); } catch { } } };
}

// ---------------------------------------------------------------- small pieces
const history = (who, state) => { fs.mkdirSync(GT, { recursive: true }); fs.appendFileSync(HISTORY, `${clock()} ${who} ${state}\n`); };
function takeLock(who) {
  fs.mkdirSync(SLOTS, { recursive: true });
  for (let i = 0; i < 3; i++) {
    try { fs.writeFileSync(LOCK, `${who} pid=${process.pid} since=${new Date().toISOString()}`, { flag: 'wx' }); return null; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const t = read(LOCK), pid = +(/pid=(\d+)/.exec(t) || [])[1];
    if (!pid) { let age = 0; try { age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch { continue; } if (age < 5000) return t || 'someone'; }
    else if (alive(pid)) return t;
    const old = LOCK + '.dead' + process.pid; try { fs.renameSync(LOCK, old); fs.rmSync(old, { force: true }); } catch { } // its owner is dead
  }
  return 'someone';
}
const dropLock = () => { if (new RegExp(`pid=${process.pid}\\b`).test(read(LOCK))) fs.rmSync(LOCK, { force: true }); };
// Names, sizes and times of what we must never change, so every run can prove it did not.
function snapshot(dir, deep) { const o = {}; const go = (d, rel, lvl) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of l) { const f = path.join(d, e.name), r = rel + e.name; if (e.isDirectory()) { if (deep || lvl === 0 && /^(players|save)/i.test(e.name)) go(f, r + '/', lvl + 1); else o[r + '/'] = 'folder'; } else try { const s = fs.statSync(f); o[r] = s.size + '@' + Math.round(s.mtimeMs); } catch { } } }; if (dir) go(dir, '', 0); return o; }
const changes = (a, b) => [...Object.keys(b).filter(k => a[k] !== b[k]).map(k => (k in a ? 'changed ' : 'new ') + k), ...Object.keys(a).filter(k => !(k in b)).map(k => 'gone ' + k)];
function cloudFolders() { let base = ''; try { base = /SteamPath\s+REG_SZ\s+(.+)/.exec(execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { encoding: 'utf8', windowsHide: true }))[1].trim(); } catch { return []; } try { return fs.readdirSync(path.join(base, 'userdata')).map(u => path.join(base, 'userdata', u, APP)); } catch { return []; } }
const cloud = () => { const o = {}; cloudFolders().forEach((d, i) => { const s = snapshot(d, true); for (const k in s) o[`account${i + 1}/${k}`] = s[k]; }); return o; };
// The game's old Steam library finds Steam only through this record. Read only: we never change it (docs/TESTING.md).
function steamRecord() { try { return parseInt(/\spid\s+REG_DWORD\s+(0x[0-9a-f]+)/i.exec(execFileSync('reg', ['query', 'HKCU\\Software\\Valve\\Steam\\ActiveProcess'], { encoding: 'utf8', windowsHide: true }))[1], 16); } catch { return 0; } }
function ports(pids) { const o = {}; try { for (const l of execFileSync('netstat', ['-ano'], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 24 }).split('\n')) { const m = /^\s*(UDP|TCP)\s+\S*:(\d+)\s+\S+(?:\s+\w+)?\s+(\d+)\s*$/.exec(l); if (m && pids.includes(+m[3])) (o[m[3]] = o[m[3]] || new Set()).add(m[1].toLowerCase() + ' ' + m[2]); } } catch { } for (const k in o) o[k] = [...o[k]]; return o; }
function writeConfig(f, set) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const names = Object.keys(set).map(s => s.toLowerCase()), old = read(f) || '// generated by Infinity Ward, do not modify\r\n';
  const keep = old.split(/\r?\n/).filter(l => { const m = /^\s*set[as]?\s+(\S+)/i.exec(l); return !(m && names.includes(m[1].toLowerCase())); }); while (keep.length && !keep[keep.length - 1].trim()) keep.pop();
  fs.rmSync(f, { force: true }); // the old file may have a second name in another folder (a hard link): never write through it
  fs.writeFileSync(f, [...keep, ...Object.entries(set).map(([k, v]) => `seta ${k} "${v}"`), ''].join('\r\n'));
}

// Asks for a picture until there is one that is not black: Windows sometimes hands out a black one between two of the game's.
async function patiently(shoot, closing, rest = sleep) {
  let r = { error: 'the test is closing' };
  for (let i = 0; i < 12 && !closing(); i++) { r = await shoot(); if (r.blank && i < 8) { await rest(150); continue; } if (!r.error) break; await rest(r.error === 'the window did not answer' ? 1200 : 400); }
  return r;
}
// Only the two test copies, and no setting that leads out of them. Before anything is started or written. The copy that does not play counts
// too: a left-over test script is taken out of both, and --scripts puts the mission scripts into both.
function checkJob(S, job) { for (const n of new Set([...job.copies, ...K.NAMES.filter(n => S.copies[n])])) K.inMod(S, n); K.checkWords([job.args || '', ...Object.keys(job.set || {}), ...Object.keys(S.dvars || {})]); }

// ---------------------------------------------------------------- the guard: a background process that owns the lock and the game
async function guard(job) {
  const S = settings(); checkJob(S, job);
  const log = path.join(RUNS, job.id + '.log'), t0 = Date.now(), who = job.who, H = helper({ SteamAppId: APP, SteamGameId: APP, ...job.env });
  const st = { id: job.id, who, state: 'starting', guard: process.pid, owner: job.owner || 0, began: new Date().toISOString(), closesAt: new Date(t0 + job.seconds * 1000).toISOString(), games: {}, notes: [], shots: [] };
  const save = () => { const s = JSON.stringify(st, null, 1); fs.writeFileSync(path.join(RUNS, job.id + '.json'), s); fs.writeFileSync(CURRENT, s); }, at = () => ((Date.now() - t0) / 1000).toFixed(1);
  const say = (m, note) => { fs.appendFileSync(log, `${clock()} +${at()}s ${m}\n`); if (note) st.notes.push(m); save(); };
  fs.writeFileSync(LOCK, `${who} pid=${process.pid} since=${st.began}`); save(); history(who, 'running');
  let done = false, verdict = job.expect === 'crash' ? 'closed' : null; const install = S.steamInstall && norm(S.steamInstall), before = snapshot(S.steamInstall), cloudBefore = cloud();
  const finish = async why => {
    if (done) return; done = true; st.state = 'closing'; say('closing: ' + why);
    for (const g of Object.values(st.games)) if (!g.exited) { for (const w of [].concat(await H.ask('wins', g.pid))) if (w.hwnd) await H.ask('close', w.hwnd); }
    for (let i = 0; i < 24 && Object.values(st.games).some(g => !g.exited); i++) { for (const g of Object.values(st.games)) if (!g.exited) { const e = await H.ask('exit', g.pid); if (e.running === false) { g.exited = true; g.exitCode = e.code; g.closedBy = 'asked nicely'; } } await sleep(250); }
    for (const [n, g] of Object.entries(st.games)) { if (!g.exited) { await H.ask('kill', g.pid, norm(S.copies[n]) + path.sep); g.exited = true; g.closedBy = 'ended by the guard'; } const lf = K.inCopy(S, n, '__iw5sp'); g.pidFile = fs.existsSync(lf) ? 'left behind, removed' : 'removed by the game'; fs.rmSync(lf, { force: true }); }
    const c1 = changes(before, snapshot(S.steamInstall)), c2 = changes(cloudBefore, cloud()); if (c1.length) say('WARNING, the real install changed: ' + c1.join(', '), true); else say('the real install is unchanged'); say(c2.length ? 'Steam cloud folder changed: ' + c2.join(', ') : 'Steam cloud folder unchanged', c2.length > 0);
    st.focus = await H.ask('focus', ''); st.state = verdict || (st.readyAt ? 'closed' : 'failed'); st.ended = new Date().toISOString(); st.why = why; say('finished: ' + st.state); history(who, st.state); H.end(); dropLock(); setTimeout(() => process.exit(0), 300);
  };
  process.on('uncaughtException', e => { say('guard error: ' + e.stack, true); verdict = 'failed'; finish('guard error'); });

  const boxes = async n => [].concat(await H.ask('wins', st.games[n].pid)).filter(x => x.hwnd && x.cls === '#32770');
  const main = async n => { const w = [].concat(await H.ask('wins', st.games[n].pid)).filter(x => x.hwnd); return w.find(x => x.cls !== '#32770' && x.cw > 300 && !/splash/i.test(x.cls)) || null; };
  const shoot = async (n, name) => { const w = await main(n) || (await boxes(n))[0]; if (!w) return { error: 'no game window' }; if (w.hung) return { error: 'the window did not answer' }; fs.mkdirSync(SHOTS, { recursive: true }); const f = path.join(SHOTS, K.plainName(name || job.id + '-' + n + '-' + Math.round((Date.now() - t0) / 1000) + 's') + '.png'); const r = await H.ask('shot', w.hwnd, f); if (!r.error) { r.file = f; r.blank = r.colors < 6; st.shots.push(f); say(`picture ${n}: ${path.basename(f)} (${r.w}x${r.h}, ${r.colors} colours)`); } return r; };
  const again = {}; const shootSoon = async n => { const r = await shoot(n); again[n] = r.error === 'the window did not answer' ? Date.now() + 1500 : 0; if (again[n] && !st.games[n].quiet) { st.games[n].quiet = true; say(`${n}: the window does not answer (busy loading?); the picture is tried again`); } if (!again[n]) st.games[n].quiet = false; return r; };
  const shootPatiently = async (n, name) => { const r = await patiently(() => shoot(n, name), () => done); if (r.error || r.blank) say(`no picture of ${n}: ${r.error || 'black'}`); return r; };
  const send = (n, text) => { const f = K.inMod(S, n, 'commands.txt'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, text.split(/\s*;\s*|\n/).filter(Boolean).join('\r\n') + '\r\n'); say(`command for ${n}: ${text}`); };
  const door = net.createServer(c => { c.setEncoding('utf8'); c.on('error', () => { }); let b = ''; c.on('data', async d => { b += d; if (!b.includes('\n')) return; let q; try { q = JSON.parse(b); } catch { return c.end('{"error":"bad request"}\n'); } b = ''; let r = { error: 'unknown request' };
    try { if (q.name) K.plainName(q.name); if (q.copy) K.folder(S, q.copy); } catch (e) { return c.end(JSON.stringify({ error: e.message }) + '\n'); }
    if (q.do === 'shot') { r = {}; for (const n of q.copy ? [q.copy] : Object.keys(st.games)) r[n] = st.games[n] ? await shootPatiently(n, q.name && (q.name + (q.copy || Object.keys(st.games).length < 2 ? '' : '-' + n))) : { error: 'not running' }; }
    if (q.do === 'cmd') { for (const n of q.copy ? [q.copy] : Object.keys(st.games)) send(n, q.text); r = { ok: true }; }
    if (q.do === 'stop') { if (q.result) verdict = q.result; await finish('asked to stop'); r = st; }
    c.end(JSON.stringify(r) + '\n'); }); }); let knocks = 0; door.on('error', e => { if (e.code === 'EADDRINUSE' && knocks++ < 40) setTimeout(() => { if (!done) door.listen(PIPE); }, 250); else say('no control pipe: ' + e.message, true); }).listen(PIPE);

  const [sw, sh] = S.size.split('x').map(Number), screens = [].concat(await H.ask('screens')), scr = S.screen === 'main' ? screens.find(s => s.main) : screens.find(s => !s.main) || screens[0] || { x: 0, y: 0, w: 1920, h: 1080 };
  // The game only takes sizes its screen offers (1BC8A0); anything else becomes the screen's full size. So: draw in the nearest offered size, then shrink the window.
  const offered = [].concat(await H.ask('modes', scr.x + 10, scr.y + 10)).filter(m => typeof m === 'string').map(m => m.split('x').map(Number)), fits = offered.filter(([w, h]) => w >= sw && h >= sh).sort((a, b) => Math.abs(a[0] / a[1] - sw / sh) - Math.abs(b[0] / b[1] - sw / sh) || a[0] * a[1] - b[0] * b[1]);
  const drawn = (offered.some(([w, h]) => w === sw && h === sh) || !fits.length ? [sw, sh] : fits[0]).join('x'); if (drawn !== S.size) say(`this screen does not offer ${S.size}: the game draws ${drawn} and the window is made smaller`);
  const left = K.dropTestScript(S); if (left.length) say(`took away a test script (maps/_cw3_main) that an earlier run had left in copy ${left.join(' and ')}`, true);
  if (job.scripts) { // here, inside our own turn: nobody else's test reads them now
    const r = spawnSync(process.execPath, [path.join(ROOT, 'content', 'build.js'), ...(job.scripts === true ? ['--install'] : ['--package', job.scripts]), '--now'], { encoding: 'utf8', windowsHide: true, timeout: 90000 }), said = (r.stdout || '') + (r.stderr || '');
    if (r.status !== 0) { say('the mission scripts could not be installed: ' + said.trim().split('\n').slice(-3).join(' / '), true); verdict = 'failed'; return finish('could not install the mission scripts'); }
    say(`mission scripts put in both copies, version ${(/version (\w+)/.exec(said) || [])[1]}`); for (const m of said.matchAll(/NOTE: (.*)/g)) say('scripts: ' + m[1]);
  }
  for (const [i, n] of job.copies.entries()) {
    const dir = K.folder(S, n), exe = K.inCopy(S, n, EXE), lf = K.inCopy(S, n, '__iw5sp');
    if (fs.existsSync(lf)) { fs.rmSync(lf, { force: true }); say(`${n}: removed a leftover PID file, so the game does not offer safe mode`); }
    const pos = S.pos && S.pos[n] || [scr.x + Math.max(0, scr.w - sw - 30 - i * 60), scr.y + Math.max(0, scr.h - sh - 60 - i * 60)];
    writeConfig(K.inCopy(S, n, 'players2', 'config.cfg'), { r_displayMode: 'windowed', r_mode: drawn, vid_xpos: pos[0], vid_ypos: pos[1], snd_volume: '0', intro: '0', com_maxfps: '60', com_recommendedSet: '1', ...(S.dvars || {}), ...job.set });
    for (const f of ['commands.txt', 'status.json', 'pilot.csv']) fs.rmSync(K.inMod(S, n, f), { force: true });
    if (job.dll) try { const to = K.inCopy(S, n, 'winmm.dll'); if (norm(job.dll) !== norm(to)) { fs.accessSync(job.dll); fs.rmSync(to, { force: true }); fs.copyFileSync(job.dll, to); } say(`${n}: put ${path.basename(path.dirname(job.dll))}/${path.basename(job.dll)} of ${fs.statSync(job.dll).mtime.toTimeString().slice(0, 8)} in the copy`); } catch (e) { say(`${n}: could not put the mod in: ${e.message}`, true); verdict = 'failed'; return finish('could not install the mod'); }
    const vars = { CW3_PORT: S.ports[n], ...job.env, ...(job.envs || {})[n] };
    const g = st.games[n] = { pid: 0, pos, env: vars, modded: fs.existsSync(path.join(dir, 'winmm.dll')), started: Date.now() }, r = await H.ask('launch', exe, dir, job.args || '', Object.entries(vars).map(([k, v]) => k + '=' + v).join('\x1f'));
    if (r.error) { say(`${n}: ${r.error}`, true); g.exited = true; verdict = 'failed'; return finish('could not start'); }
    g.pid = r.pid; say(`${n}: started, pid ${r.pid}, ${g.modded ? 'with our winmm.dll' : 'unmodified'}`);
    if (i + 1 < job.copies.length) await sleep(3000);
  }
  let shotAt = job.every ? Date.now() + job.every * 1000 : Infinity, portsAt = Date.now() + 4000, lastTexts = ''; const nameless = {};
  for (let k = 0; !done; k++) {
    await sleep(250); if (done) return;
    // 1. Only our copies may run. If Steam swapped ours for the real install, our test ends; the other one is not ours to close.
    for (const p of [].concat(await H.ask('procs', 'iw5sp,iw5mp'))) {
      if (!p.pid || p.ours) { const e = p.pid && Object.entries(st.games).find(([, g]) => g.pid === p.pid); if (e) { const g = e[1]; g.mem = Math.max(g.mem || 0, p.mem); g.priv = Math.max(g.priv || 0, p.priv); g.cpu = p.cpu; g.path = g.path || p.path; if (norm(p.path) !== norm(path.join(S.copies[e[0]], EXE))) { say(`${e[0]}: wrong program is running`, true); verdict = 'failed'; return finish('wrong program'); } g.isCopy = true; } continue; }
      const relaunch = p.name === 'iw5sp' && install && norm(p.path).startsWith(install + path.sep) && Date.parse(p.start) > t0 && Object.values(st.games).some(g => g.exited && Date.now() - g.exitedAt < 60000);
      if (relaunch) { say('Steam started the real install instead of the copy (pid ' + p.pid + '). We do not touch it: please close it', true); verdict = 'failed'; return finish('Steam started the real install'); }
      else if (p.path ? standIn(p.path) : (nameless[p.pid] = (nameless[p.pid] || 0) + 1) < 8) continue;
      else if (!st.other) { st.other = true; say('another copy of the game is running that we did not start (' + (p.path || 'unknown place') + '); leaving it alone', true); return finish('somebody seems to be playing'); }
    }
    // 2. How is each copy doing?
    for (const [n, g] of Object.entries(st.games)) {
      if (g.exited) continue; const e = await H.ask('exit', g.pid);
      if (e.running === false) { g.exited = true; g.exitedAt = Date.now(); g.exitCode = e.code; say(`${n}: the game ended by itself, code ${e.code}${e.code === 53 ? ' (Steam wrapper handed over to Steam)' : ''}`, true); if (!verdict && e.code !== 0) verdict = 'failed'; continue; }
      const wins = [].concat(await H.ask('wins', g.pid)).filter(x => x.hwnd), dlg = wins.filter(w => w.cls === '#32770'), texts = dlg.map(w => w.title + ': ' + w.texts.join(' | ')).join(' || ');
      if (texts && texts !== lastTexts) { lastTexts = texts; g.dialog = texts; say(`${n}: message box: ${texts}`, true); const safe = dlg.find(w => /safe mode|optimal settings/i.test(w.title)); if (safe) { await H.ask('answer', safe.hwnd, 7); say(`${n}: answered "no" to a start-up question: safe mode`); g.dialog = null; } else if (/fatal error/i.test(texts)) { await sleep(400); await shoot(n); verdict = 'failed'; return finish('the game stopped with an error box'); } } else if (!texts && g.dialog) g.dialog = null;
      const w = await main(n); if (!w) continue;
      if (!g.windowAt) { g.windowAt = +at(); g.window = { title: w.title, cls: w.cls, size: w.cw + 'x' + w.ch }; say(`${n}: window up, "${w.title}" ${w.cw}x${w.ch} at ${w.x},${w.y}`); await H.ask('place', w.hwnd, g.pos[0], g.pos[1]); await H.ask('fit', w.hwnd, sw, sh); g.fits = 1; }
      if (w.cw + 'x' + w.ch !== g.window.size) { g.window.size = w.cw + 'x' + w.ch; say(`${n}: window is now ${g.window.size} at ${w.x},${w.y}`); if (g.window.size !== S.size && g.fits < 6) { g.fits++; await H.ask('fit', w.hwnd, sw, sh); } }
      if (!g.pictureAt && k % 2 === 0) { const r = await H.ask('shot', w.hwnd, ''); if (r.colors >= 12) { g.pictureAt = +at(); say(`${n}: first real picture`); } }
      if (k % 20 === 0) g.audio = await H.ask('audio', g.pid);
    }
    const live = Object.values(st.games).filter(g => !g.exited);
    if (!live.length && !Object.values(st.games).some(g => g.exitCode === 53 && Date.now() - g.exitedAt < 20000)) return finish('no copy is running any more');
    if (st.state === 'starting' && live.length && live.every(g => g.pictureAt)) { st.state = 'running'; st.readyAt = +at(); say('all windows show a picture'); if (job.cmd) for (const [n, g] of Object.entries(st.games)) if (!g.exited) send(n, job.cmd); } // the mod only reads lines added while the game runs
    if (st.readyAt && +at() > st.readyAt + 25 && !st.focusFree) { st.focusFree = true; st.focus = await H.ask('focus', 'off'); } // after that you may click it
    if (Date.now() > portsAt && live.length) { portsAt = Date.now() + 5000; const p = ports(live.map(g => g.pid)); for (const g of live) g.ports = p[g.pid] || []; const [from, to] = S.keepOffPorts || [1, 0], bad = live.flatMap(g => g.ports).filter(x => { const v = +x.slice(4); return x.startsWith('udp') && v >= from && v <= to; }); if (bad.length) { say('took a port that has to stay free, see keepOffPorts in local/game.json (' + bad.join(', ') + ')', true); verdict = 'failed'; return finish('forbidden port'); } }
    if (Date.now() > shotAt) { shotAt = Date.now() + job.every * 1000; for (const n of Object.keys(st.games)) again[n] = 1; }
    for (const n of Object.keys(st.games)) if (again[n] && Date.now() > again[n] && !st.games[n].exited) await shootSoon(n);
    if (job.owner && !alive(job.owner)) { say('the program that ordered this test is gone', true); return finish('nobody is waiting for this test'); }
    if (k % 4 === 0) save();
    if (Date.now() - t0 > job.seconds * 1000) return finish('time is up');
  }
}

// ---------------------------------------------------------------- commands
const ask = q => new Promise((ok, no) => { const c = net.connect(PIPE); let b = ''; c.setEncoding('utf8'); c.on('connect', () => c.write(JSON.stringify(q) + '\n')); c.on('data', d => b += d); c.on('end', () => { try { ok(JSON.parse(b)); } catch { no(new Error('no answer')); } }); c.on('error', () => no(new Error('No game test is running.'))); });
function options(argv) { const o = { _: [], env: {}, enva: {}, envb: {}, set: {} }; for (let i = 0; i < argv.length; i++) { const m = /^--([a-z]+)$/.exec(argv[i]); if (!m) o._.push(argv[i]); else if (['env', 'enva', 'envb', 'set'].includes(m[1])) { const [k, ...v] = String(argv[++i]).split('='); o[m[1]][k] = v.join('='); } else o[m[1]] = argv[++i]; } return o; }
function report(s) {
  console.log(`${s.id}: ${s.state}${s.why ? ' (' + s.why + ')' : ''}`);
  for (const [n, g] of Object.entries(s.games)) console.log(`  ${n}: pid ${g.pid}, ${g.isCopy ? 'running from the test copy' : 'program ' + (g.path || 'unknown')}, ${g.modded ? 'with winmm.dll' : 'unmodified'}, window after ${g.windowAt ?? '-'} s, picture after ${g.pictureAt ?? '-'} s, ${g.window ? g.window.size : 'no window'}, memory ${g.mem ? (g.mem / GB).toFixed(2) + ' GB' : '-'} (private ${g.priv ? (g.priv / GB).toFixed(2) + ' GB' : '-'}), ports ${(g.ports || []).join(', ') || '-'}, sound ${g.audio ? `${g.audio.streams} streams, ${g.audio.muted} muted, peak ${g.audio.peak}` : '-'}${g.dialog ? ', MESSAGE BOX: ' + g.dialog : ''}${g.exited ? `, ended code ${g.exitCode ?? '-'} ${g.closedBy || 'by itself'}` : ''}`);
  if (s.focus) console.log(`  focus: taken ${s.focus.taken} times, given back ${s.focus.given_back}`);
  for (const n of s.notes) console.log('  note: ' + n);
}
async function start(o) {
  const S = settings(), what = (o._[1] || 'A').toUpperCase(), copies = what === 'PAIR' ? ['A', 'B'] : [what]; const name = o.name || process.env.CW3_NAME;
  if (!name) die('Give the test a name: --name mytest'); checkJob(S, { copies, args: o.args, set: o.set }); for (const n of copies) if (!S.copies[n] || !fs.existsSync(path.join(S.copies[n], EXE))) die(`Copy ${n} is not there.`);
  for (const n of copies) { const l = read(S.copies[n].replace(/[\\/]+$/, '') + '.log'); if (l && !/Ended\s*:/.test(l.split(/Started\s*:/).pop())) die(`Copy ${n} is still being copied. Try later.`, 3); }
  const clean = s => s.replace(/[^\w-]+/g, '-'), who = clean(name) + '/' + clean(o.test || 'test'), seconds = Math.min(MAX_SECONDS, Math.max(10, +(o.seconds || 90))), limit = Date.now() + 1000 * +(o.wait || 90), H = helper(); let told = '';
  for (; ;) { // politely wait for our turn, the screen, the memory, and Steam
    const games = [].concat(await H.ask('procs', 'iw5sp,iw5mp')).filter(p => p.pid && p.path && !standIn(p.path)), steam = [].concat(await H.ask('procs', 'steam')).filter(p => p.pid), busy = await H.ask('busy'), need = copies.length > 1 ? S.minFreeGB.pair : S.minFreeGB.one;
    let why = !steam.length ? 'Steam is not running, please start it' : fs.existsSync(path.join(LOCAL, 'SCREEN-BUSY')) ? 'something else needs the screen (local/SCREEN-BUSY is there)' : busy.state === 3 || busy.state === 4 ? 'a full-screen program is open' : os.freemem() < need * GB ? `only ${(os.freemem() / GB).toFixed(1)} GB of memory is free, need ${need}` : null;
    const outside = games.find(p => K.ownersGame(S, p.path, ROOT)); if (!why && outside) why = 'the installed game is open';
    if (!why && !o.anyway && !steam.some(p => p.pid === steamRecord())) { H.end(); die('Not started: Steam is running, but its record in Windows says it is not, so the game would stop with "Steam must be running".\nWhat that means: docs/TESTING.md, "Steam must be running to play this game". To see the message anyway: --anyway yes', 4); }
    if (!why) { why = takeLock(who); if (!why) { if (!games.length) break; dropLock(); why = 'a copy is still running'; } else why = 'a test is running: ' + why; }
    const kind = why.replace(/[\d.]+/g, ''); if (kind !== told) { console.log('Waiting: ' + why); if (!told) history(who, 'waiting'); told = kind; }
    if (Date.now() > limit) { H.end(); history(who, 'closed'); die('Gave up waiting: ' + why + '. Nothing was started.', 3); } await sleep(1000);
  }
  H.end(); fs.mkdirSync(RUNS, { recursive: true });
  const id = new Date().toISOString().slice(5, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + who.replace('/', '-'), job = { id, who, copies, seconds, cmd: o.cmd, every: +o.every || 0, env: o.env, envs: { A: o.enva, B: o.envb }, set: o.set, args: o.args, dll: o.dll && path.resolve(o.dll), scripts: o.scripts === 'yes' || (o.scripts && path.resolve(o.scripts)), owner: +o.owner || 0 };
  const out = fs.openSync(path.join(RUNS, id + '.err'), 'a'), p = spawn(process.execPath, [__filename, '_guard', JSON.stringify(job)], { detached: true, windowsHide: true, stdio: ['ignore', out, out] }); p.unref();
  let s; for (const t = Date.now(); Date.now() - t < 100000; await sleep(300)) { s = readJson(path.join(RUNS, id + '.json')); if (s && (!['closing', 'starting'].includes(s.state) || s.state === 'starting' && Object.values(s.games).some(g => g.dialog && !/fatal error/i.test(g.dialog)))) break; if (!alive(p.pid)) break; }
  if (!s) { fs.rmSync(LOCK, { force: true }); die('The guard did not start: ' + read(path.join(RUNS, id + '.err'))); }
  report(s); console.log(`It closes by itself at ${new Date(s.closesAt).toTimeString().slice(0, 8)}. Pictures: node tools/game.js shot    End: node tools/game.js stop --result passed`); if (s.state === 'failed' || Object.values(s.games).some(g => g.dialog)) process.exitCode = 1;
}
async function cli() {
  const o = options(process.argv.slice(2)), c = o._[0], copy = /^[AB]$/i.test(o._[1] || '') ? o._[1].toUpperCase() : undefined;
  if (c === '_guard') return guard(JSON.parse(o._[1]));
  if (c === 'start') return start(o);
  if (c === 'shot') { const r = await ask({ do: 'shot', copy, name: o.out }); if (typeof r.error === 'string') die(r.error); for (const n in r) console.log(r[n].error ? `${n}: ${r[n].error}` : `${n}: ${r[n].file} (${r[n].w}x${r[n].h}, brightness ${r[n].light}, ${r[n].colors} colours${r[n].blank ? ', BLANK' : ''})`); return; }
  if (c === 'cmd') { await ask({ do: 'cmd', copy, text: o._.slice(copy ? 2 : 1).join(' ') }); return console.log('Handed over. The mod in the copy has to pick it up; see the log.'); }
  if (c === 'stop') return report(await ask({ do: 'stop', result: o.result }));
  if (c === 'status') { const t = read(LOCK), s = readJson(CURRENT); console.log(t ? 'Lock: ' + t : 'Free: no test is running.'); if (s) report(s); return; }
  if (c === 'log') { const S = settings(), s = readJson(CURRENT), n = +(o.lines || 40), tail = f => read(f).trimEnd().split(/\r?\n/).slice(-n).join('\n'); if (s) console.log(`-- ${s.id}\n` + tail(path.join(RUNS, s.id + '.log')) + read(path.join(RUNS, s.id + '.err'))); for (const k of copy ? [copy] : Object.keys(S.copies)) { const d = path.join(S.copies[k], S.modFolder); let l = []; try { l = fs.readdirSync(d).filter(f => /\.log$/.test(f)); } catch { } for (const f of l) console.log(`-- copy ${k}: ${S.modFolder}/${f}\n` + tail(path.join(d, f))); } return; }
  console.log(`node tools/game.js <command>
  start [A|B|pair] --name mytest [--test menu] [--seconds 90] [--cmd "map so_x; ..."] [--set dvar=value] [--env NAME=value] [--enva NAME=value (copy A only)] [--envb ...] [--every 5] [--wait 90] [--dll build/winmm.dll (put it in the copy first)] [--scripts yes (the mission scripts too, content/build.js; or the folder of an unpacked package: its scripts and patches)] [--owner pid (the test ends when that program does)]
  shot [A|B] [--out name]      picture of the game window, in local/shots
  cmd [A|B] "command; ..."     hand more commands to the mod in the running copy
  log [A|B] [--lines 40]       what the runner saw, and the mod's own log
  start ... --anyway yes       start even if Steam's record in Windows says Steam is not running
  status                       who is testing now, or how the last test went
  stop [--result passed|failed]`);
}
module.exports = { patiently, checkJob };
if (require.main === module) cli().catch(e => die(e.message));
