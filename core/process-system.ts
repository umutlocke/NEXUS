import { execFile } from 'node:child_process'
import { basename, join } from 'node:path'

export const win = process.platform === 'win32'
/** `group` is the process group and does not exist on Windows. `label` is only shown. */
export type Seen = {
  pid: number
  parent: number
  group?: number
  started: number
  name?: string
  label?: string
}
const system = (path: string) => join(process.env.SystemRoot ?? 'C:/Windows', 'System32', path)
function powershell(script: string, timeout: number) {
  return new Promise<string | undefined>((resolve) => {
    execFile(
      system('WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout, maxBuffer: 4000000, encoding: 'utf8' },
      (error, out) => resolve(error ? undefined : out),
    )
  })
}
/**
 * `taskkill` and Get-CimInstance need the same Windows service and fail together. The second way
 * reads the process table directly. It leaves out ids that were given out again in between.
 */
const table = (direct: boolean) => `$ErrorActionPreference='Stop'
try { [Console]::OutputEncoding=[Text.Encoding]::UTF8 } catch {}
function Line($id,$parent,$at,$name) { '{0}|{1}|{2}|{3}' -f $id,$parent,([DateTimeOffset]$at).ToUnixTimeMilliseconds(),$name }
try {
  if (${direct ? '$true' : '$false'}) { throw 'direkt' }
  $out=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,CreationDate,Name -OperationTimeoutSec 5 | Where-Object CreationDate | ForEach-Object { Line $_.ProcessId $_.ParentProcessId $_.CreationDate $_.Name })
} catch {
  Add-Type -Namespace Nexus -Name Table -MemberDefinition @'
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] public struct Entry { public uint size,use,pid; public IntPtr heap; public uint module,threads,parent; public int priority; public uint flags; [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string name; }
[DllImport("kernel32.dll")] public static extern IntPtr CreateToolhelp32Snapshot(uint flags,uint pid);
[DllImport("kernel32.dll",CharSet=CharSet.Unicode)] public static extern bool Process32FirstW(IntPtr table,ref Entry entry);
[DllImport("kernel32.dll",CharSet=CharSet.Unicode)] public static extern bool Process32NextW(IntPtr table,ref Entry entry);
[DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr table);
'@
  $entry=New-Object Nexus.Table+Entry
  $entry.size=[Runtime.InteropServices.Marshal]::SizeOf($entry)
  $table=[Nexus.Table]::CreateToolhelp32Snapshot(2,0)
  $taken=Get-Date
  $more=[Nexus.Table]::Process32FirstW($table,[ref]$entry)
  if (-not $more) { throw 'Keine Auskunft' }
  $out=@(while ($more) {
    try { $at=[Diagnostics.Process]::GetProcessById($entry.pid).StartTime; if ($at -le $taken) { Line $entry.pid $entry.parent $at $entry.name } } catch {}
    $more=[Nexus.Table]::Process32NextW($table,[ref]$entry)
  })
  [void][Nexus.Table]::CloseHandle($table)
}
$out
'Ende'`

/** Every process of the system. Undefined if the system gives no answer. */
export async function list(direct = false): Promise<Seen[] | undefined> {
  if (win) {
    const out = await powershell(table(direct), 15000)
    const lines = out?.split(/\r?\n/).map((s) => s.trim())
    if (!lines?.includes('Ende')) return undefined
    return lines.flatMap((line) => {
      const m = line.match(/^(\d+)\|(\d+)\|(\d+)\|(.+)$/)
      if (!m) return []
      const name = m[4].replace(/\.exe$/i, '')
      return [{ pid: +m[1], parent: +m[2], started: +m[3], name, label: name }]
    })
  }
  return new Promise((resolve) => {
    execFile(
      '/bin/ps',
      ['-A', '-o', 'pid=,ppid=,pgid=,stat=,lstart=,comm='],
      {
        timeout: 15000,
        maxBuffer: 4000000,
        encoding: 'utf8',
        env: { ...process.env, LC_ALL: 'C' },
      },
      (error, out) => {
        if (error) return resolve(undefined)
        resolve(
          out.split('\n').flatMap((line) => {
            const m = line.match(
              /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\w+\s+\w+\s+\d+\s+[\d:]+\s+\d+)\s+(.*)$/,
            )
            // An ended process stays in the table until its parent asks for the result.
            if (!m || m[4].startsWith('Z')) return []
            // A script shows up under the name of its interpreter, so the name proves nothing.
            return [
              {
                pid: +m[1],
                parent: +m[2],
                group: +m[3],
                started: Date.parse(m[5]),
                label: basename(m[6].trim()),
              },
            ]
          }),
        )
      },
    )
  })
}

/** Ends exactly these processes. Whoever got one of the ids in the meantime is left alone. */
export async function finish(targets: Seen[]) {
  if (!targets.length) return
  if (win) {
    // The open handle keeps the id from being given out between comparing and ending.
    const ids = targets.map((t) => `'${Number(t.pid)}|${Number(t.started)}'`).join(',')
    await powershell(
      `foreach ($t in @(${ids})) { $id,$at=$t.Split('|'); try { $p=[Diagnostics.Process]::GetProcessById([int]$id); $null=$p.Handle; if ([Math]::Abs(([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds()-[long]$at) -le 1) { $p.Kill() } } catch {} }`,
      15000,
    )
    return
  }
  for (const { pid } of targets)
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      /* The next look shows whether it is still there. */
    }
}

/** Ends a process and what it started. `refused` is called if Windows does not do it. */
export function endTree(pid: number, signal: NodeJS.Signals, refused: () => void) {
  if (win)
    execFile(
      system('taskkill.exe'),
      ['/PID', String(pid), '/T', '/F'],
      { windowsHide: true, timeout: 4000 },
      (e) => {
        if (e) refused()
      },
    )
  else
    try {
      process.kill(-pid, signal)
    } catch {
      refused()
    }
}
