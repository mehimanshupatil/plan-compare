// pnpm fetch:bsnl: run on the owner's Mac (daily by launchd, or by hand), since GitHub runners
// can't reach bsnl.co.in. Fetches the BSNL circles that are due (all of them on the 1st and 16th,
// otherwise only those that failed; `--all` for everything), then commits only BSNL's plans and
// history and pushes them to main, which deploys the site.
//
// - A circle that fails or gives invalid plans keeps its last good data; the rest are committed
//   and the job exits with an error naming it.
// - Not on main: writes the files and stops, so a feature branch never gets pushed by a timer.
// - Rebase conflict: aborts the rebase and stops without pushing.
// - `--no-push`: commit but don't pull or push.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dataFile, historyFile, updateOperator } from './update.ts'

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()

const files = [fileURLToPath(dataFile('bsnl')), fileURLToPath(historyFile('bsnl'))]

console.log(`${new Date().toISOString()} fetching BSNL…`)
const failed = await updateOperator('bsnl', { all: process.argv.includes('--all') })
/** Whatever got committed, a failed circle fails the job, naming it. */
function done(): never {
  if (failed.length) console.error(`Failed: ${failed.map((f) => `bsnl/${f.scope}`).join(', ')}`)
  process.exit(failed.length ? 1 : 0)
}

const branch = git('branch', '--show-current')
if (branch !== 'main') {
  console.log(`On branch "${branch}", not main: leaving the change uncommitted.`)
  done()
}
if (git('status', '--porcelain', '--', ...files) === '') {
  console.log('No change in BSNL plans.')
  done()
}

// A pathspec commit takes only BSNL's files, whatever else is staged (add: a first run's are new)
git('add', '--', ...files)
git('commit', '--message', 'Update BSNL plan data', '--', ...files)
if (process.argv.includes('--no-push')) done()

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
done()
