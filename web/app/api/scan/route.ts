import { NextResponse } from 'next/server'
import { spawn } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import dns from 'node:dns/promises'
import os from 'node:os'
import {
  allowedTarget, assertEngine, countRunning, isValidId, listRuns, pickRunner,
  PUBKEY_RE, REPO_RE, RUNS_DIR,
} from '@/lib/cachorro'
import { planFor, recordHunt, huntsLeft, keyFingerprint } from '@/lib/plans'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_CONCURRENT = 3

// refuse hosts that resolve to private/loopback/link-local — SSRF guard
async function privateHost(url: string): Promise<string | null> {
  try {
    const host = new URL(url).hostname
    const addrs = (await dns.lookup(host, { all: true })).map((a) => a.address)
    const blocked = addrs.some((ip) => {
      const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip
      return (
        /^127\.|^10\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(v4) ||
        v4 === '::1' || /^f[cd]/i.test(v4) || /^fe8|^fe9|^fea|^feb/i.test(v4)
      )
    })
    if (blocked || addrs.length === 0) return 'refused: host resolves to a private address'
    return null
  } catch {
    return 'refused: host does not resolve'
  }
}

export async function GET() {
  try {
    assertEngine()
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
  return NextResponse.json({ runs: listRuns(10) })
}

export async function POST(req: Request) {
  try {
    assertEngine()
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }

  let body: { target?: string; kind?: string; cluster?: string; mode?: string; deployed?: string; scope?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 })
  }

  const target = (body.target || '').trim()
  const cluster = (body.cluster || 'mainnet').trim()
  const mode = (body.mode || 'deep').trim()
  let kind = (body.kind || '').trim()
  // grey box: the source (target, a repo) plus the live thing it ships as
  const deployed = (body.deployed || '').trim()
  // scope: paths/globs to focus on, one per line or comma; "!path" excludes.
  // tight charset — this text reaches the agent, so it stays data, not prose
  const scopeRaw = (body.scope || '').trim()

  // GitHub OAuth session — "scan my private repo" (Snyk-style). The
  // session cookie maps to a server-side token; consent = their repos.
  const ghSid = req.headers.get('cookie')?.match(/cch_gh_session=([a-f0-9]+)/)?.[1]
  let ghToken: string | undefined
  let ghLogin: string | undefined
  if (ghSid) {
    try {
      const store = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'data', 'gh_oauth.json'), 'utf8')
      ) as Record<string, { token: string; login: string }>
      const e = store[ghSid]
      if (e) { ghToken = e.token; ghLogin = e.login }
    } catch { /* no store yet */ }
  }

  if (!['quick', 'deep', 'full'].includes(mode)) {
    return NextResponse.json({ error: 'mode must be quick, deep or full' }, { status: 400 })
  }

  // plan gate: anonymous = STRAY (quick+deep); FULL needs a paid key
  const apiKey = req.headers.get('x-cachorro-key')
  const { plan, keyEntry } = planFor(apiKey)
  if (apiKey && !keyEntry) {
    return NextResponse.json({ error: 'invalid API key' }, { status: 401 })
  }
  if (!plan.modes.includes(mode)) {
    return NextResponse.json(
      { error: `mode ${mode.toUpperCase()} requires ${plan.id === 'free' ? 'a paid plan — see /pricing' : 'a higher plan'}` },
      { status: 402 }
    )
  }
  // monthly quota for keyed hunts (anonymous stays on the shared concurrency cap)
  if (keyEntry) {
    if (huntsLeft(apiKey, 0) === 0) {
      return NextResponse.json({ error: `monthly hunt quota reached for ${plan.name}` }, { status: 429 })
    }
  }

  if (!target) return NextResponse.json({ error: 'target is required' }, { status: 400 })
  if (!kind) {
    kind = target.startsWith('http')
      ? REPO_RE.test(target) ? 'repo' : 'site'
      : 'program-id'
  }

  // anonymous QUICK is open season — any public repo. DEEP/FULL stay keyed:
  // deeper hunts run heavier, paid, claimed-workload pipelines. A GitHub-
  // connected user consented via OAuth — their repos bypass the org gate
  // (DEEP allowed on own code), still unkeyed.
  if (!keyEntry && mode !== 'quick' && !(ghToken && kind === 'repo')) {
    const gate = allowedTarget(target, kind)
    if (!gate.ok) return NextResponse.json({ error: gate.why }, { status: 403 })
  }

  if (kind === 'repo') {
    if (!REPO_RE.test(target)) {
      return NextResponse.json(
        { error: 'not a valid public GitHub repo URL (https://github.com/org/repo)' },
        { status: 400 }
      )
    }
  } else if (kind === 'program-id') {
    if (!PUBKEY_RE.test(target)) {
      return NextResponse.json({ error: 'not a valid base58 Solana pubkey' }, { status: 400 })
    }
    if (cluster !== 'mainnet' && cluster !== 'devnet') {
      return NextResponse.json({ error: 'cluster must be mainnet or devnet' }, { status: 400 })
    }
  } else if (kind === 'site') {
    // black-box web target — GET-only recon, SSRF-guarded at fetch time
    if (!/^https?:\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}/i.test(target)) {
      return NextResponse.json({ error: 'not a valid site URL (https://app.example.com)' }, { status: 400 })
    }
    const why = await privateHost(target)
    if (why) return NextResponse.json({ error: why }, { status: 400 })
  } else {
    return NextResponse.json({ error: 'kind must be repo, program-id, or site' }, { status: 400 })
  }

  let deployedKind: 'program-id' | 'site' | undefined
  if (deployed) {
    if (kind !== 'repo') {
      return NextResponse.json({ error: 'deployed only goes with a repo target (grey box)' }, { status: 400 })
    }
    if (PUBKEY_RE.test(deployed)) {
      deployedKind = 'program-id'
      if (cluster !== 'mainnet' && cluster !== 'devnet') {
        return NextResponse.json({ error: 'cluster must be mainnet or devnet' }, { status: 400 })
      }
    } else if (/^https?:\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}/i.test(deployed)) {
      deployedKind = 'site'
      const why = await privateHost(deployed)
      if (why) return NextResponse.json({ error: `deployed: ${why}` }, { status: 400 })
    } else {
      return NextResponse.json({ error: 'deployed must be a Solana program id or a site URL' }, { status: 400 })
    }
  }

  let scope: string[] = []
  if (scopeRaw) {
    if (kind !== 'repo') return NextResponse.json({ error: 'scope needs source code — use it with a repo' }, { status: 400 })
    if (scopeRaw.length > 600 || !/^[\w./*!@\-,\s]+$/.test(scopeRaw)) {
      return NextResponse.json({ error: 'scope: up to 600 chars of paths, globs and !excludes' }, { status: 400 })
    }
    scope = scopeRaw.split(/[,\n]+/).map((x) => x.trim()).filter(Boolean).slice(0, 30)
  }
  const box = kind === 'repo' ? (deployedKind ? 'grey' : 'white') : 'black'

  if (countRunning() >= MAX_CONCURRENT) {
    return NextResponse.json(
      { error: `the pack is busy — ${MAX_CONCURRENT} hunts already running, try again in a minute` },
      { status: 429 }
    )
  }

  // anonymous abuse guard: one open hunt per IP per 10min, and no duplicate
  // hunt on a repo that's already running. Keyed hunts skip this.
  if (!keyEntry) {
    const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim()
    const rlPath = path.join(process.cwd(), 'data', 'ratelimit.json')
    let rl: Record<string, number[]> = {}
    try { rl = JSON.parse(fs.readFileSync(rlPath, 'utf8')) } catch { /* fresh */ }
    const now = Math.floor(Date.now() / 1000)
    const recent = (Array.isArray(rl[ip]) ? rl[ip] : []).filter((t) => now - t < 600)
    // 3 free hunts per 10min per IP — tolerates shared event NAT, still stops spam
    if (recent.length >= 3) {
      return NextResponse.json(
        { error: 'easy, cowboy — 3 free hunts per 10 minutes. paid keys have no leash (/pricing)' },
        { status: 429 }
      )
    }
    const dup = listRuns(10).some((r) => r.status === 'running')
    if (dup) {
      for (const d of fs.readdirSync(RUNS_DIR)) {
        try {
          const st = JSON.parse(fs.readFileSync(path.join(RUNS_DIR, d, 'status.json'), 'utf8'))
          if (st.status === 'running' && st.target === target) {
            return NextResponse.json(
              { error: `the pack is already hunting that repo — watch it live at /report/${d}` },
              { status: 409 }
            )
          }
        } catch { /* skip */ }
      }
    }
    rl[ip] = [...recent, now]
    fs.mkdirSync(path.dirname(rlPath), { recursive: true })
    fs.writeFileSync(rlPath, JSON.stringify(rl))
  }

  if (keyEntry) recordHunt(apiKey!)

  const id = `run_${Math.floor(Date.now() / 1000)}_${crypto.randomBytes(3).toString('hex')}`
  if (!isValidId(id)) {
    return NextResponse.json({ error: 'failed to mint job id' }, { status: 500 })
  }

  const dir = path.join(RUNS_DIR, id)
  fs.mkdirSync(dir, { recursive: true })
  const status = {
    id,
    target,
    kind,
    cluster: kind === 'program-id' || deployedKind === 'program-id' ? cluster : undefined,
    box,
    deployed: deployedKind ? deployed : undefined,
    deployedKind,
    scope: scope.length ? scope : undefined,
    status: 'running',
    stage: 'fetch',
    mode,
    stages: { fetch: 'running' },
    githubLogin: ghLogin,
    keyOwner: keyEntry ? keyFingerprint(apiKey!) : undefined,
    createdAt: Math.floor(Date.now() / 1000),
  }
  const tmp = path.join(dir, 'status.json.tmp')
  fs.writeFileSync(tmp, JSON.stringify(status, null, 2))
  fs.renameSync(tmp, path.join(dir, 'status.json'))
  // the runner picks these up from the run dir — the spawn wrapper's argv stays fixed
  if (deployedKind) fs.writeFileSync(path.join(dir, 'deployed.txt'), `${deployedKind} ${deployed} ${cluster}\n`)
  if (scope.length) fs.writeFileSync(path.join(dir, 'scope.txt'), scope.join('\n') + '\n')

  const runner = pickRunner()
  const runnerCwd = path.dirname(path.dirname(runner))
  // Escapes the web service cgroup: a cachorro-web restart must not kill a
  // running hunt. Preferred: /usr/local/sbin/cachorro-hunt-spawn — a
  // root-owned, sudoers-gated wrapper that puts the job in a transient
  // SYSTEM unit (the untrusted-hunt sandbox needs real root: unshare -m,
  // /var/lib dirs). Fallback: systemd-run --user under the service
  // account's manager (needs `loginctl enable-linger`; the bus path is the
  // real viability test — bare systemd-run from non-root fails polkit with
  // "Interactive authentication required" and silently spawns nothing).
  // Last resort: setsid (dies with the web service — degraded, not dead).
  const SPAWN = '/usr/local/sbin/cachorro-hunt-spawn'
  const uid = process.getuid?.() ?? 0
  const xdgRuntime = `/run/user/${uid}`
  const userBus = `${xdgRuntime}/bus`
  const useSpawn = fs.existsSync(SPAWN)
  const useSystemd = !useSpawn && fs.existsSync('/usr/bin/systemd-run') && fs.existsSync(userBus)
  // private-repo consent token — env-only, never written to the run dir
  const ghEnv = ghToken ? { CACHORRO_GH_TOKEN: ghToken } : {}
  const trust = keyEntry || ghToken ? 'trusted' : 'untrusted'
  const child = useSpawn
    ? spawn('sudo', [
        '-n', SPAWN, id, kind, target, cluster, mode, trust, ghToken || '',
      ], { detached: true, stdio: 'ignore', cwd: runnerCwd })
    : useSystemd
    ? spawn('systemd-run', [
        '--user', '--quiet', '--collect', '--unit', `cachorro-hunt-${id}`,
        '--property', 'MemoryMax=4G', '--property', 'CPUQuota=200%', '--property', 'TasksMax=512',
        '--setenv', `HOME=${process.env.HOME || os.homedir()}`,
        '--setenv', `PATH=${process.env.PATH}`,
        '--setenv', `CACHORRO_ROOT=${runnerCwd}`,
        ...(ghToken ? ['--setenv', `CACHORRO_GH_TOKEN=${ghToken}`] : []),
        'bash', runner, id, kind, target, cluster, mode, trust,
      ], {
        detached: true, stdio: 'ignore', cwd: runnerCwd,
        env: {
          ...process.env,
          XDG_RUNTIME_DIR: xdgRuntime,
          DBUS_SESSION_BUS_ADDRESS: `unix:path=${userBus}`,
        },
      })
    : spawn('setsid', ['bash', runner, id, kind, target, cluster, mode,
        trust], {
        detached: true, stdio: 'ignore', cwd: runnerCwd,
        env: { ...process.env, ...ghEnv },
      })
  child.unref()

  return NextResponse.json({ id, status: 'running' }, { status: 202 })
}
