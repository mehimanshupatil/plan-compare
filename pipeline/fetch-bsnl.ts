// pnpm fetch:bsnl: run on the owner's Mac (by launchd on the 1st and 16th, or by hand), since
// GitHub runners can't reach bsnl.co.in. Fetches and validates BSNL, then commits only BSNL's
// file and pushes it to main, which deploys the site.
//
// - Invalid data: throws before writing, so nothing is committed.
// - Not on main: writes the file and stops, so a feature branch never gets pushed by a timer.
// - Rebase conflict: aborts the rebase and stops without pushing.
// - `--no-push`: commit but don't pull or push.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dataFile, updateOperator } from './update.ts'

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()

const file = fileURLToPath(dataFile('bsnl'))

console.log(`${new Date().toISOString()} fetching BSNL…`)
console.log(`bsnl: ${await updateOperator('bsnl')} plans written to ${file}`)
// The history update (#10) goes here, before the commit.

const branch = git('branch', '--show-current')
if (branch !== 'main') {
  console.log(`On branch "${branch}", not main: leaving the change uncommitted.`)
  process.exit(0)
}
if (git('status', '--porcelain', '--', file) === '') {
  console.log('No change in BSNL plans.')
  process.exit(0)
}

// A pathspec commit takes only BSNL's file, whatever else is staged
git('commit', '--message', 'Update BSNL plan data', '--', file)
if (process.argv.includes('--no-push')) process.exit(0)

try {
  git('pull', '--rebase', '--autostash')
} catch (error) {
  try {
    git('rebase', '--abort')
  } catch {}
  console.error('Rebase onto main failed; the commit is kept locally and nothing was pushed.')
  throw error
}
git('push')
console.log('Pushed to main.')
