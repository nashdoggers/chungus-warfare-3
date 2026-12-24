# Code from other projects

## mw2_enhanced (stxlvn)
Read at tag [v1.7.5](https://github.com/stxlvn/mw2_enhanced/tree/v1.7.5), which is under the MIT licence. Later versions are GPL-3.0 and were not used.

| Our file | What follows theirs |
|---|---|
| `proxy.c` | a table of jumps filled from the real winmm.dll (`src/proxy.c`) |
| `hook.c` | one page per hook, never writable and executable at once; the pointer to the original is stored before the change (`src/hook.c`) |
| `log.c` | the line format and setting aside a log over 5 MB (`src/log.c`) |
| `crash.c` | which exceptions count, skipping kernel32's own pointer probes, the scan of the stack (`src/crash.c`) |
| `saves.c` | the way only, no code: both PCs keep a checkpoint of the same step in memory and load it together only when both hold it (`src/saves.c`) |
| `commands.c` | reading new lines of a file, starting over when it shrinks (`src/control.c`) |

Its licence:

```
MIT License

Copyright (c) 2026 mw2coop contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
