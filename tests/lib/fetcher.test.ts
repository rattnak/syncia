import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/fetcher'

const reply = (status: number, body: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })))
afterEach(() => vi.unstubAllGlobals())

describe('api', () => {
  it('sends JSON and returns the answer', async () => {
    reply(200, '{"ok":true}')
    await expect(api('POST', '/x', { a: 1 })).resolves.toEqual({ ok: true })
    expect(fetch).toHaveBeenCalledWith('/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' })
  })

  it('throws the server message', async () => {
    reply(403, '{"error":"Only leaders can do this."}')
    await expect(api('GET', '/x')).rejects.toThrow('Only leaders can do this.')
  })

  it('explains an expired session, a broken answer and a lost connection', async () => {
    reply(401, '{"error":"Unauthorized"}')
    await expect(api('GET', '/x')).rejects.toThrow('session has expired')
    reply(500, '<html>')
    await expect(api('GET', '/x')).rejects.toThrow('Something went wrong')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(api('GET', '/x')).rejects.toThrow('Could not reach Syncia')
  })
})
