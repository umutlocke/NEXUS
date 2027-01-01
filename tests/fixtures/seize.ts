import { spawn } from 'node:child_process'
import { once } from 'node:events'

/** Opens the file without sharing, as a virus scanner or a backup program can do on Windows. */
export async function seize(path: string) {
  const program = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$f=[IO.File]::Open($env:NEXUS_LOCK,'Open','Read','None');'gesperrt';[void][Console]::In.ReadLine();$f.Close()",
    ],
    { env: { ...process.env, NEXUS_LOCK: path }, windowsHide: true },
  )
  const ended = once(program, 'exit')
  await once(program.stdout, 'data')
  return async () => {
    program.stdin.end('\n')
    await ended
  }
}
