/** Serialize local full suites across worktrees. CI and SUITE_LOCK=0 bypass the lock. */
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface Owner {
  pid: number;
  /** Child process group. A launcher may exit before its worker does. */
  group?: number;
  repo: string;
  branch: string;
  started: string;
}
interface LockOptions {
  directory?: string;
  repo?: string;
  branch?: string;
  env?: NodeJS.ProcessEnv;
  log?: (message: string) => void;
  wait?: () => Promise<void>;
}

export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
    return true; // EPERM is a live process, not permission to take its lock.
  }
}
function active(holder: Owner): boolean {
  return (
    alive(holder.pid) ||
    (process.platform !== 'win32' && holder.pid > 1 && holder.group === holder.pid && alive(-holder.pid))
  );
}
function readOwner(path: string): Owner | undefined {
  try {
    const owner = JSON.parse(readFileSync(path, 'utf8')) as Owner;
    if (Number.isInteger(owner.pid) && owner.pid > 0) return owner;
  } catch {
    // The holder may still be writing its owner file.
  }
  return undefined;
}
function code(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code;
}

interface Lease {
  release(): void;
  transfer?(pid: number, grouped: boolean): void;
}
export async function acquireSuiteLock(options: LockOptions = {}): Promise<() => void> {
  return (await leaseSuite(options)).release;
}

// All three launchers share a monotonic clock on one host. A ticket orders
// waiters only. Ownership still requires the directory and its owner record,
// including for older launchers that know nothing about the queue.
function queueFor(directory: string, log: (message: string) => void) {
  const parent = dirname(directory);
  const prefix = basename(directory) + '.wait-';
  const sequence = String(process.hrtime.bigint()).padStart(24, '0');
  const file = prefix + sequence + '-' + process.pid + '-' + randomUUID();
  const ticket = join(parent, file);
  writeFileSync(ticket, '', { flag: 'wx' });
  function remove(path: string) {
    try {
      unlinkSync(path);
    } catch (error) {
      if (code(error) !== 'ENOENT') log('Could not remove suite ticket: ' + String(error));
    }
  }
  const leave = () => remove(ticket);
  process.once('exit', leave);
  return {
    close() {
      process.off('exit', leave);
      leave();
    },
    earlier() {
      for (const entry of readdirSync(parent)) {
        if (entry >= file || !entry.startsWith(prefix)) continue;
        const match = /^\d{24}-(\d{1,10})-[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.exec(
          entry.slice(prefix.length),
        );
        const pid = Number(match?.[1]);
        if (!pid || pid > 2147483647) continue;
        if (alive(pid)) return pid;
        // Each caller has a unique immutable name, even in a single process.
        remove(join(parent, entry));
      }
      return undefined;
    },
  };
}

async function leaseSuite(options: LockOptions): Promise<Lease> {
  const env = options.env ?? process.env;
  if (env.CI !== undefined || env.SUITE_LOCK === '0') return { release() {} };
  const directory =
    options.directory ?? env.HF_SUITE_LOCK_DIR ?? join(homedir(), 'code/.lab-scratch/locks/full-suite');
  const ownerPath = join(directory, 'owner.json');
  const log = options.log ?? console.log;
  const wait = (ms: number) => options.wait?.() ?? new Promise<void>((done) => setTimeout(done, ms));
  const owner: Owner = {
    pid: process.pid,
    repo: options.repo ?? process.cwd(),
    branch: options.branch ?? execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim(),
    started: new Date().toISOString(),
  };
  const matches = (current: Owner | undefined) =>
    current?.pid === owner.pid && current.started === owner.started;
  // A stale takeover can race the wrapper releasing its just-exited child.
  // Both must hold the same exclusive claim before retiring the old directory.
  function retire(releasing: boolean): boolean {
    // One reaper at a time. Re-read after claiming it: another waiter may already
    // have replaced the stale directory. Rename keeps the marker with the old lock.
    const marker = join(directory, '.reaper');
    const token = `${process.pid}-${randomUUID()}`;
    const prepared = `${directory}.reaper-${token}`;
    let claimed = false;
    // Publish a nonempty claim directory atomically. rename cannot replace
    // another nonempty claim, and there is no empty initialization window.
    mkdirSync(prepared);
    try {
      writeFileSync(join(prepared, token), '');
      renameSync(prepared, marker);
      claimed = true;
      const current = readOwner(ownerPath);
      if (current && (!releasing || matches(current)) && !active(current)) {
        const retired = `${directory}.stale-${token}`;
        renameSync(directory, retired);
        claimed = false;
        rmSync(retired, { recursive: true });
        if (!releasing)
          log(
            `Taking over stale suite lock: PID ${current.pid}, ${current.repo} (${current.branch}), since ${current.started}`,
          );
        return true;
      }
    } catch (error) {
      if (!['EEXIST', 'ENOTEMPTY', 'ENOENT'].includes(code(error) ?? '')) throw error;
      // A dead reaper's immutable token can be removed by only one waiter.
      // A late waiter cannot unlink a replacement claim's different token.
      try {
        for (const entry of readdirSync(marker)) {
          const pid = Number(entry.split('-')[0]);
          if (Number.isInteger(pid) && pid > 0 && !alive(pid)) {
            unlinkSync(join(marker, entry));
            rmdirSync(marker);
          }
        }
      } catch (cleanupError) {
        if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(code(cleanupError) ?? '')) throw cleanupError;
      }
    } finally {
      rmSync(prepared, { recursive: true, force: true });
      if (claimed) {
        try {
          unlinkSync(join(marker, token));
          rmdirSync(marker);
        } catch (error) {
          if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(code(error) ?? ''))
            log(`Could not release reaper claim: ${String(error)}`);
        }
      }
    }
    return false;
  }
  mkdirSync(dirname(directory), { recursive: true });
  let announced = false;
  let ownerlessObservations = 0;
  const ticket = queueFor(directory, log);
  try {
    for (;;) {
      const first = ticket.earlier();
      if (first !== undefined) {
        if (!announced) log('Waiting for suite lock: earlier request from PID ' + first);
        announced = true;
        await wait(2000);
        continue;
      }
      try {
        mkdirSync(directory);
        try {
          writeFileSync(ownerPath, JSON.stringify(owner));
        } catch (error) {
          rmSync(directory, { recursive: true, force: true });
          throw error;
        }
        let released = false;
        const held = () => matches(readOwner(ownerPath));
        return {
          transfer(pid, grouped) {
            if (!held()) throw new Error('Lost suite lock before launch');
            const child = { ...owner, pid, ...(grouped ? { group: pid } : {}) };
            const temporary = join(directory, 'owner.next');
            writeFileSync(temporary, JSON.stringify(child));
            renameSync(temporary, ownerPath);
            Object.assign(owner, child);
          },
          release() {
            if (released) return;
            released = true;
            // Never release a replacement lock or a worker still using this one.
            if (!held()) return;
            if (owner.pid === process.pid) rmSync(directory, { recursive: true });
            else if (!active(owner)) retire(true);
          },
        };
      } catch (error) {
        if (code(error) !== 'EEXIST') throw error;
      }
      const holder = readOwner(ownerPath);
      if (holder) ownerlessObservations = 0;
      else if (++ownerlessObservations >= 6)
        throw new Error(
          `Suite lock has no readable owner at ${ownerPath} after six observations. No lock was taken or removed. Inspect the lock before retrying.`,
        );
      if (holder && !active(holder) && retire(false)) continue;
      if (!announced) {
        log(
          holder
            ? `Waiting for suite lock: PID ${holder.pid}, ${holder.repo} (${holder.branch}), since ${holder.started}`
            : 'Waiting for suite lock: owner is being recorded',
        );
        announced = true;
      }
      await wait(holder ? 1000 : 5000);
    }
  } finally {
    ticket.close();
  }
}

export async function runSuite(command: string, args: string[], options: LockOptions = {}): Promise<void> {
  // Install handlers before waiting so an interrupted waiter never starts a suite.
  let lease: Lease | undefined;
  let target: number | undefined;
  let interrupted: NodeJS.Signals | undefined;
  const release = () => lease?.release();
  const forward = (signal: NodeJS.Signals) => {
    interrupted = signal;
    if (target === undefined) process.exit(signal === 'SIGINT' ? 130 : 143);
    try {
      process.kill(target, signal);
    } catch (error) {
      if (code(error) !== 'ESRCH') throw error;
    }
  };
  process.on('SIGINT', forward);
  process.on('SIGTERM', forward);
  process.on('exit', release);
  try {
    lease = await leaseSuite(options);
    const grouped = Boolean(lease.transfer) && process.platform !== 'win32';
    // The POSIX gate cannot start work before its PID owns the lock. Losing
    // the wrapper early closes fd 3. exec preserves the PID, argv and stdio.
    const gate = 'IFS= read -r start <&3 && [ "$start" = go ] || exit 125\nexec 3<&-\nexec "$@"';
    const child = grouped
      ? spawn('/bin/sh', ['-c', gate, 'suite-lock', command, ...args], {
          detached: true,
          stdio: ['inherit', 'inherit', 'inherit', 'pipe'],
        })
      : spawn(command, args, { stdio: 'inherit' });
    process.exitCode = await new Promise<number>((done, reject) => {
      child.once('error', reject);
      child.once('exit', (status, signal) =>
        done(status ?? ((signal ?? interrupted) === 'SIGINT' ? 130 : 143)),
      );
      if (!child.pid) return;
      target = grouped ? -child.pid : child.pid;
      const pipe = child.stdio[3];
      try {
        lease?.transfer?.(child.pid, grouped);
        if (pipe && 'end' in pipe) pipe.once('error', reject).end('go\n');
      } catch (error) {
        pipe?.destroy();
        child.kill('SIGTERM');
        reject(error);
      }
    });
  } finally {
    process.off('exit', release);
    process.off('SIGINT', forward);
    process.off('SIGTERM', forward);
    release();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const separator = process.argv.indexOf('--');
  const [command, ...args] = separator < 0 ? [] : process.argv.slice(separator + 1);
  if (!command) throw new Error('Usage: node scripts/suite-lock.ts -- <command...>');
  await runSuite(command, args);
}
