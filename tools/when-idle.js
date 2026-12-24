// Starts a game test only while nobody plays MW3 on this PC, and stops it when somebody does.
//   node tools/when-idle.js <max minutes to wait> <node script> [args]
// It starts nothing but the scripts that run the two test copies (RUNNERS, and "runners" in local/game.json for scripts of your own), and
// stops nothing but what it started itself. Tests: node tools/checkpoint-run.js --self-test
'use strict';
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), K = require('./copies.js');
const ROOT = path.join(__dirname, '..'), GAME = path.join(__dirname, 'game.js'), CURRENT = path.join(ROOT, 'local', 'gametests', 'current.json');
const RUNNERS = ['tools/pair.js', 'tools/game.js', 'tools/checkpoint-run.js'], full = f => path.resolve(ROOT, f).toLowerCase();
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

const mayStart = (script, more = []) => [...RUNNERS, ...more].map(full).includes(path.resolve(script || '').toLowerCase());
// The installed game among the programs that run: lines "exe:<path>". Windows may keep the path back when a
// program runs as administrator. Our copies never do, so that one is not ours.
const ownersGame = (S, lines) => lines.some(l => l.startsWith('exe:') && (!l.slice(4).trim() || K.ownersGame(S, l.slice(4).trim(), ROOT)));
// Is the test that runs now ours to stop? now: gametests/current.json. before: the id that stood there when we started our script. A test whose
// owner still lives is somebody else's: ours is dead by then.
const isOurs = (now, before, lives = alive) => !!now && now.id !== before && ['starting', 'running'].includes(now.state) && !(now.owner && lives(now.owner));

function main() {
  const [max, ...cmd] = process.argv.slice(2);
  const S = readJson(path.join(ROOT, 'local', 'game.json')), more = (S && S.runners) || [];
  if (!(+max > 0) || !mayStart(cmd[0], more)) { console.error(`node tools/when-idle.js <max minutes to wait> <one of ${[...RUNNERS, ...more].join(', ')}> [args]\nNothing was started.`); process.exit(2); }
  for (const n of K.NAMES) try { K.folder(S, n); } catch (e) { console.error(e.message); process.exit(2); }

  const ps = spawn('powershell.exe', ['-NoProfile', '-Command', `Add-Type 'using System;using System.Runtime.InteropServices;public class F{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}'; while($true){$p=0;[void][F]::GetWindowThreadProcessId([F]::GetForegroundWindow(),[ref]$p);$n=(Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName;[Console]::Out.WriteLine("front:$n");Start-Sleep 5}`], { windowsHide: true });
  const playing = () => ownersGame(S, String(spawnSync('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='iw5sp.exe'\" | ForEach-Object { 'exe:' + $_.ExecutablePath }"], { encoding: 'utf8', windowsHide: true, timeout: 15000 }).stdout || '').split(/\r?\n/));
  const born = Date.now(); let own = false, looked = 0, away = 0, here = 0, run = null, before = '', said = '', buf = '';
  const say = t => { if (t !== said) console.log(new Date().toTimeString().slice(0, 8) + ' ' + (said = t)); }, end = c => { ps.kill(); process.exit(c); };
  ps.stdout.on('data', d => {
    buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const l of lines) {
      if (!l.startsWith('front:')) continue;
      if (Date.now() - looked > 8000) looked = Date.now(), own = playing();
      if (own) here++, away = 0; else away++, here = 0;
      const free = os.freemem() / 2 ** 30;
      if (!run) {
        say(here ? 'waiting: somebody plays MW3' : free < 7 ? 'waiting: under 7 GB free' : 'waiting: a quiet minute');
        if (away >= 5 && free >= 7) { say('start'); before = (readJson(CURRENT) || {}).id; run = spawn(process.execPath, cmd, { stdio: 'inherit', windowsHide: true }); run.on('exit', c => { say('ended ' + c); end(c || 0); }); }
        else if (Date.now() - born > max * 60000) { say('gave up waiting'); end(3); }
      } else if (here >= 3) {
        say('somebody plays MW3: stopping the test'); spawnSync('taskkill', ['/PID', String(run.pid), '/T', '/F']);
        if (isOurs(readJson(CURRENT), before)) spawnSync(process.execPath, [GAME, 'stop'], { stdio: 'inherit' });
        end(4);
      }
    }
  });
}
module.exports = { mayStart, ownersGame, isOurs, main };
if (require.main === module) main();
