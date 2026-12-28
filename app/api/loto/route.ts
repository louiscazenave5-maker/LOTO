import { Pool } from 'pg'
import { NextRequest, NextResponse } from 'next/server'
import { createHmac, timingSafeEqual, createHash } from 'node:crypto'

export const runtime = 'nodejs'
let pool: Pool | undefined
let initialized = false

type Picks = [number[], number[]]
type Entry = { id: string; picks: Picks }

function equal(a: string, b: string) {
  const hash = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(hash(a), hash(b))
}

function reply(status: number, body: object = {}) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

function validNumbers(a: unknown, count: number, maximum: number): a is number[] {
  return Array.isArray(a) && a.length === count && new Set(a).size === count &&
    a.every(x => Number.isInteger(x) && x >= 1 && x <= maximum)
}

function validPicks(value: unknown): value is Picks {
  return Array.isArray(value) && value.length === 2 &&
    validNumbers(value[0], 5, 50) && validNumbers(value[1], 2, 12)
}

function canonicalPicks(picks: Picks): Picks {
  return [[...picks[0]].sort((a, b) => a - b), [...picks[1]].sort((a, b) => a - b)]
}

async function handle(req: NextRequest) {
  const secret = process.env.LTD_PASSWORD
  const connectionString = process.env.DATABASE_URL
  if (!secret || secret.length < 16 || !connectionString) return reply(503)
  const post = req.method === 'POST'
  if (post && req.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(400)
  const body = post ? await req.json().catch(() => null) : {}
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400)
  const sign = (exp: string) => createHmac('sha256', secret).update('ltd:' + exp).digest('hex')

  if (body.action === 'logout') {
    const response = reply(200)
    response.cookies.delete('ltd')
    return response
  }
  if (body.action === 'login') {
    if (typeof body.password !== 'string' || !equal(body.password, secret)) return reply(401)
    const exp = String(Date.now() + 28800000)
    const response = reply(200)
    response.cookies.set('ltd', exp + '.' + sign(exp), {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict', maxAge: 28800, path: '/',
    })
    return response
  }
  const [exp, mac] = (req.cookies.get('ltd')?.value || '').split('.')
  if (!mac || !(Number(exp) > Date.now()) || !equal(mac, sign(exp))) return reply(401)

  const { action, picks, name, phone, round } = body
  let entries: Entry[] = []
  if (post) {
    if (!['add', 'draw'].includes(action) || !Number.isSafeInteger(round) || round < 1) return reply(400)
    if (action === 'draw' && !validPicks(picks)) return reply(400)
    if (action === 'add') {
      if (typeof name !== 'string' || !name.trim() || name.length > 60 ||
          typeof phone !== 'string' || !/^[0-9+(). -]{1,26}$/.test(phone) || !/[0-9]/.test(phone)) return reply(400)
      // A single-grid request from an older client remains supported.
      const submitted = body.grids === undefined ? [{ id: body.id, picks }] : body.grids
      if (!Array.isArray(submitted) || !submitted.length || submitted.some(entry =>
        !entry || typeof entry.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.id) ||
        !validPicks(entry.picks))) return reply(400)
      entries = submitted.map(entry => ({ id: entry.id, picks: canonicalPicks(entry.picks) }))
      if (new Set(entries.map(entry => entry.id)).size !== entries.length) return reply(400)
    }
  }

  pool ??= new Pool({ connectionString, max: 3, connectionTimeoutMillis: 10000, idleTimeoutMillis: 5000 })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Serialize all registrations and draws, including the previous single-grid endpoint.
    if (!initialized || post) await client.query('SELECT pg_advisory_xact_lock(30157883)')
    if (!initialized) {
      // These definitions are identical to the existing database schema.
      await client.query('CREATE TABLE IF NOT EXISTS ltd_draws(round integer PRIMARY KEY,picks text NOT NULL,created bigint NOT NULL)')
      await client.query('CREATE TABLE IF NOT EXISTS ltd_tickets(id text PRIMARY KEY,round integer NOT NULL,name text NOT NULL,phone text NOT NULL,picks text NOT NULL,created bigint NOT NULL)')
    }

    let response: NextResponse
    if (!post) {
      const { rows } = await client.query(`SELECT
        COALESCE((SELECT json_agg(t ORDER BY created DESC, id) FROM ltd_tickets t),'[]') AS tickets,
        COALESCE((SELECT json_agg(d ORDER BY round DESC) FROM ltd_draws d),'[]') AS draws`)
      response = reply(200, rows[0])
    } else {
      // Stable IDs let the client retry a whole registration after a lost response.
      const previous = action === 'add'
        ? (await client.query('SELECT id,round,name,phone,picks FROM ltd_tickets WHERE id = ANY($1::text[])', [entries.map(entry => entry.id)])).rows
        : []
      if (previous.length) {
        const submitted = new Map(entries.map(entry => [entry.id, JSON.stringify(entry.picks)]))
        const sameRegistration = previous.length === entries.length && previous.every(row => {
          const savedPicks = JSON.parse(row.picks)
          return row.round === round && row.name === name.trim() && row.phone === phone.trim() &&
            validPicks(savedPicks) && JSON.stringify(canonicalPicks(savedPicks)) === submitted.get(row.id)
        })
        response = sameRegistration
          ? reply(200, { count: entries.length })
          : reply(409, { message: 'Ces grilles correspondent à une inscription déjà enregistrée. Vérifie la liste des grilles.' })
      } else {
        const { rows } = await client.query('SELECT COALESCE(MAX(round),0)+1 AS current_round FROM ltd_draws')
        if (round !== rows[0].current_round) {
          response = reply(409, { message: 'Ce tirage est clôturé. Tes grilles restent disponibles pour le prochain tirage.' })
        } else if (action === 'draw') {
          const result = await client.query(
            'INSERT INTO ltd_draws SELECT $1::integer,$2::text,$3::bigint WHERE EXISTS (SELECT 1 FROM ltd_tickets WHERE round=$1)',
            [round, JSON.stringify(canonicalPicks(picks)), Date.now()],
          )
          response = result.rowCount ? reply(201) : reply(409, { message: 'Enregistre au moins une grille avant le tirage.' })
        } else {
          await client.query(`INSERT INTO ltd_tickets (id,round,name,phone,picks,created)
            SELECT entry.id,$2::integer,$3::text,$4::text,entry.picks,$5::bigint
            FROM jsonb_to_recordset($1::jsonb) AS entry(id text,picks text)`,
            [JSON.stringify(entries.map(entry => ({ id: entry.id, picks: JSON.stringify(entry.picks) }))),
              round, name.trim(), phone.trim(), Date.now()],
          )
          response = reply(201, { count: entries.length })
        }
      }
    }
    await client.query('COMMIT')
    initialized = true
    return response
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

async function route(req: NextRequest) {
  try { return await handle(req) } catch { return reply(500) }
}
export { route as GET, route as POST }
