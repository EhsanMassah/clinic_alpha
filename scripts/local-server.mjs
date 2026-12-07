/**
 * Local stand-in for Vercel, for tests and protected local previews only.
 *
 *   node scripts/local-server.mjs [port]
 *
 * - Serves dist/ with the rewrites and headers from vercel.json (including the CSP).
 * - Runs the real API handlers from api/ (contact.ts is compiled on the fly).
 * - Points them at in-memory mocks of Resend and Upstash Redis, so nothing leaves this
 *   machine and no real email is ever sent. The mocks are inspectable and controllable:
 *     GET  /__mock/outbox          emails "sent" so far
 *     POST /__mock/control         {"resend":"ok"|"fail"|"fail-receipt","booking":"configured"|"unconfigured","redis":"ok"|"down"}
 *     POST /__mock/reset           clear outbox, redis and controls
 *     GET  /__mock/redis-dump      current mock redis keys
 *     POST /__mock/staff-owner     {"email","name","password"} create the first owner (synthetic)
 * Never deploy this file's behaviour: it exists so failure paths can be tested.
 */
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import { randomBytes } from 'node:crypto'
import { root } from './load-clinic.mjs'
import { startLocalDatabase } from './local-db.mjs'
import { bootstrapOwner } from './staff-bootstrap.mjs'

const port = Number(process.argv[2] || process.env.PORT || 4300)
const dist = resolve(root, 'dist')
const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'))
const require = createRequire(import.meta.url)

const base = `http://127.0.0.1:${port}`
Object.assign(process.env, {
  RESEND_API_KEY: 'local-test-key',
  RESEND_API_URL: `${base}/__mock/resend`,
  BOOKING_INBOX: 'appointments@inbox.test',
  REPORT_KV_REST_API_URL: `${base}/__mock/redis`,
  REPORT_KV_REST_API_TOKEN: 'local-test-token',
  ALLOWED_ORIGINS: `${base},http://localhost:${port}`,
  // Staff workspace: a fresh random secret per run, so local sessions never outlive the server.
  STAFF_AUTH_SECRET: randomBytes(32).toString('base64url'),
  STAFF_AUTH_URL: base,
  BOOKING_ENGINE: 'legacy',
  CRON_SECRET: 'local-cron-secret-0123456789abcdef',
})

// Isolated PostgreSQL (PGlite) with migrations and synthetic seed data, unless one is supplied.
if (!process.env.DATABASE_URL) {
  const local = await startLocalDatabase({ port: port + 10_000 })
  process.env.DATABASE_URL = local.url
  // PGlite's socket server can't interleave queries from several connections; real PostgreSQL can.
  process.env.DATABASE_POOL_MAX = '1'
}

// ---------------------------------------------------------------- mocks
let outbox = []
let redis = new Map()
let controls = { resend: 'ok', booking: 'configured', redis: 'ok' }
const reset = () => {
  outbox = []
  redis = new Map()
  controls = { resend: 'ok', booking: 'configured', redis: 'ok' }
  process.env.BOOKING_INBOX = 'appointments@inbox.test'
  process.env.BOOKING_ENGINE = 'legacy'
}

const b64 = (value) => Buffer.from(String(value)).toString('base64')

function redisCommand([cmd, ...args]) {
  const name = String(cmd).toUpperCase()
  const now = Date.now()
  const live = (key) => {
    const entry = redis.get(key)
    if (entry && entry.expires && entry.expires < now) redis.delete(key)
    return redis.get(key)
  }
  switch (name) {
    case 'INCR': {
      const entry = live(args[0]) ?? { value: 0 }
      entry.value = Number(entry.value) + 1
      redis.set(args[0], entry)
      return entry.value
    }
    case 'EXPIRE': {
      const entry = live(args[0])
      if (!entry) return 0
      entry.expires = now + Number(args[1]) * 1000
      return 1
    }
    case 'SET': {
      const [key, value, ...opts] = args
      const upper = opts.map((o) => String(o).toUpperCase())
      if (upper.includes('NX') && live(key)) return null
      const exIndex = upper.indexOf('EX')
      redis.set(key, { value, expires: exIndex >= 0 ? now + Number(opts[exIndex + 1]) * 1000 : undefined })
      return 'OK'
    }
    case 'GET':
      return live(args[0])?.value ?? null
    case 'DEL':
      return args.reduce((n, key) => n + (redis.delete(key) ? 1 : 0), 0)
    case 'LPUSH': {
      const entry = live(args[0]) ?? { value: [] }
      entry.value = [...args.slice(1).reverse(), ...entry.value]
      redis.set(args[0], entry)
      return entry.value.length
    }
    default:
      throw new Error(`mock redis: unsupported ${name}`)
  }
}

// ---------------------------------------------------------------- api handlers
const handlers = {}
async function loadHandler(name) {
  if (handlers[name]) return handlers[name]
  const js = resolve(root, `api/${name}.js`)
  const ts = resolve(root, `api/${name}.ts`)
  if (existsSync(js)) handlers[name] = require(js)
  else if (existsSync(ts)) {
    const out = resolve(root, `node_modules/.cache/local-api/${name}.cjs`)
    await build({ entryPoints: [ts], outfile: out, bundle: true, platform: 'node', format: 'cjs', external: ['@upstash/redis'], logLevel: 'error' })
    handlers[name] = require(out)
  } else return null
  return handlers[name]
}

function shimResponse(res) {
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (body) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(body))
    return res
  }
  return res
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

// ---------------------------------------------------------------- static + headers
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif' }

const sourceToRegex = (source) => new RegExp(`^${source.replace(/\(\.\*\)/g, '.*')}$`)
function applyHeaders(res, path) {
  for (const rule of vercel.headers ?? []) {
    if (sourceToRegex(rule.source).test(path)) for (const { key, value } of rule.headers) res.setHeader(key, value)
  }
}

function staticFile(path) {
  const clean = decodeURIComponent(path).replace(/\/+$/, '') || '/'
  const candidates = clean === '/' ? ['index.html'] : [clean.slice(1), `${clean.slice(1)}/index.html`]
  for (const candidate of candidates) {
    const file = join(dist, candidate)
    if (file.startsWith(dist) && existsSync(file) && statSync(file).isFile()) return file
  }
  return join(dist, 'index.html') // vercel.json rewrite
}

createServer(async (req, res) => {
  const url = new URL(req.url, base)
  const path = url.pathname
  try {
    if (path.startsWith('/__mock/')) {
      if (path === '/__mock/outbox') return shimResponse(res).status(200).json(outbox)
      if (path === '/__mock/redis-dump') return shimResponse(res).status(200).json(Object.fromEntries([...redis].map(([k, v]) => [k, v.value])))
      if (path === '/__mock/reset') {
        reset()
        return shimResponse(res).status(200).json({ ok: true })
      }
      if (path === '/__mock/staff-owner') {
        const body = await readJson(req)
        try {
          await bootstrapOwner(process.env.DATABASE_URL, body)
        } catch (error) {
          if (!/already exists/.test(error.message)) throw error
        }
        return shimResponse(res).status(200).json({ ok: true })
      }
      if (path === '/__mock/control') {
        Object.assign(controls, await readJson(req))
        if (controls.booking === 'unconfigured') delete process.env.BOOKING_INBOX
        else process.env.BOOKING_INBOX = 'appointments@inbox.test'
        if (['legacy', 'pilot', 'native'].includes(controls.engine)) process.env.BOOKING_ENGINE = controls.engine
        return shimResponse(res).status(200).json(controls)
      }
      if (path === '/__mock/resend/emails') {
        const body = await readJson(req)
        const rejectReceipt = controls.resend === 'fail-receipt' && body.to[0] !== process.env.BOOKING_INBOX
        if (controls.resend === 'fail' || rejectReceipt) return shimResponse(res).status(500).json({ message: 'mock provider failure' })
        outbox.push({ ...body, receivedAt: new Date().toISOString() })
        return shimResponse(res).status(200).json({ id: `mock-${outbox.length}` })
      }
      if (path === '/__mock/redis' || path.startsWith('/__mock/redis/')) {
        if (controls.redis === 'down') return shimResponse(res).status(503).json({ error: 'mock redis down' })
        const body = await readJson(req)
        const encode = req.headers['upstash-encoding'] === 'base64'
        const wrap = (result) => ({ result: encode && typeof result === 'string' && result !== 'OK' ? b64(result) : result })
        // Single command: ["SET", ...]. Pipeline / multi-exec: [["INCR", ...], ["EXPIRE", ...]].
        const pipelined = path !== '/__mock/redis' || Array.isArray(body[0])
        return shimResponse(res).status(200).json(pipelined ? body.map((c) => wrap(redisCommand(c))) : wrap(redisCommand(body)))
      }
    }

    applyHeaders(res, path)
    if (path.startsWith('/api/')) {
      // vercel.json rewrites into functions, e.g. /api/v1/x -> /api/platform?route=x (query kept).
      let target = path
      for (const rule of vercel.rewrites ?? []) {
        const match = rule.destination.startsWith('/api/') && path.match(new RegExp(`^${rule.source}$`))
        if (!match) continue
        const dest = new URL(rule.destination.replace(/\$(\d)/g, (_, i) => match[Number(i)] ?? ''), base)
        for (const [k, v] of url.searchParams) if (!dest.searchParams.has(k)) dest.searchParams.set(k, v)
        req.url = dest.pathname + dest.search
        target = dest.pathname
        break
      }
      const handler = await loadHandler(target.slice(5).replace(/\/+$/, ''))
      if (!handler) return shimResponse(res).status(404).json({ error: 'Not found' })
      return await handler(req, shimResponse(res))
    }
    const file = staticFile(path)
    const type = types[extname(file)] ?? 'application/octet-stream'
    res.setHeader('Content-Type', type)
    let body = readFileSync(file)
    // Compress text like Vercel does, so local performance measurements are comparable.
    if (/text|javascript|json|xml|svg/.test(type) && /gzip/.test(String(req.headers['accept-encoding'] ?? ''))) {
      body = gzipSync(body)
      res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Vary', 'Accept-Encoding')
    }
    res.end(body)
  } catch (error) {
    console.error('[local-server]', error)
    if (!res.headersSent) shimResponse(res).status(500).json({ error: 'local server error' })
  }
}).listen(port, '127.0.0.1', () => console.log(`[local-server] ${base} (mock Resend + Upstash; nothing leaves this machine)`))
