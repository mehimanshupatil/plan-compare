// Installs or removes the launchd job that runs `pnpm fetch:bsnl` on this Mac on the 1st and 16th
// at 10:00. launchd runs a missed time once on the next wake, so a sleeping Mac catches up.
// Usage: node scripts/bsnl-schedule.ts install | uninstall | print
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const LABEL = 'plan-compare.fetch-bsnl'
const repo = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
const plistPath = join(homedir(), 'Library/LaunchAgents', `${LABEL}.plist`)
const logPath = join(homedir(), 'Library/Logs', `${LABEL}.log`)
const domain = `gui/${userInfo().uid}`

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const when = [1, 16].map(
  (day) =>
    `    <dict><key>Day</key><integer>${day}</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>0</integer></dict>`,
)
// A login shell, so node, pnpm and git's credentials are found as in Terminal
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>-lc</string>
    <string>cd ${xml(JSON.stringify(repo))} &amp;&amp; pnpm fetch:bsnl</string>
  </array>
  <key>StartCalendarInterval</key>
  <array>
${when.join('\n')}
  </array>
  <key>StandardOutPath</key><string>${xml(logPath)}</string>
  <key>StandardErrorPath</key><string>${xml(logPath)}</string>
</dict>
</plist>
`

const unload = () => {
  try {
    execFileSync('launchctl', ['bootout', domain, plistPath], { stdio: 'ignore' })
  } catch {} // not loaded
}

switch (process.argv[2]) {
  case 'install':
    mkdirSync(join(homedir(), 'Library/LaunchAgents'), { recursive: true })
    writeFileSync(plistPath, plist)
    unload()
    execFileSync('launchctl', ['bootstrap', domain, plistPath], { stdio: 'inherit' })
    console.log(`Installed ${plistPath}\nRuns on the 1st and 16th at 10:00; log: ${logPath}`)
    break
  case 'uninstall':
    unload()
    if (existsSync(plistPath)) rmSync(plistPath)
    console.log(`Removed ${LABEL}`)
    break
  case 'print':
    process.stdout.write(plist)
    break
  default:
    console.error('Usage: node scripts/bsnl-schedule.ts install | uninstall | print')
    process.exit(1)
}
