import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

const dir = mkdtempSync(join(tmpdir(), 'prismantis-test-'))
try {
  cpSync(join(ROOT, 'plugin'), dir, { recursive: true })
  cpSync(join(ROOT, 'tests'), join(dir, 'tests'), { recursive: true })
  const windows = process.platform === 'win32'
  const version = spawnSync('claude', ['--version'], { encoding: 'utf8', shell: windows }).stdout ?? ''
  const [major, minor, patch] = (version.match(/(\d+)\.(\d+)\.(\d+)/) ?? []).slice(1).map(Number)
  for (const [from, api, file] of [[295, 'Button around colored text', 'cell-copy.test.tsx'], [295, 'Button around colored text', 'cell-selection.test.tsx'], [319, '$.theme', 'desktop.test.tsx'], [333, '$.fs.remove', 'open.test.tsx']]) {
    if (major !== 2 || minor !== 1 || patch >= from) continue
    rmSync(join(dir, 'tests', file))
    console.log(`Claude Code ${major}.${minor}.${patch} has no ${api}, so tests/${file} is left out`)
  }
  const args = ['plugin', 'test', dir, ...process.argv.slice(2)]
  const run = spawnSync('claude', windows ? args.map(a => `"${a}"`) : args, { stdio: 'inherit', shell: windows })
  process.exitCode = run.status ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
