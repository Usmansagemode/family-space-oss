import { describe, expect, it } from 'vitest'
import { callGeminiWithRetry, normalizeGeminiModel } from './csv-import'

describe('normalizeGeminiModel', () => {
  it('trims whitespace and strips a models/ prefix', () => {
    expect(normalizeGeminiModel('  models/gemini-3.8-flash \n')).toBe('gemini-3.8-flash')
    expect(normalizeGeminiModel('gemini-3.1-pro-preview')).toBe('gemini-3.1-pro-preview')
  })

  it('returns empty for blank input', () => {
    expect(normalizeGeminiModel('   ')).toBe('')
    expect(normalizeGeminiModel('models/ ')).toBe('')
  })
})

describe('callGeminiWithRetry', () => {
  const noSleep = () => Promise.resolve()
  const httpError = (status: number) => Object.assign(new Error(`[${status} x]`), { status })

  it('retries 503 three times, then answers from the fallback model', async () => {
    const calls: string[] = []
    const out = await callGeminiWithRetry(
      'gemini-3.8-flash',
      (m) => {
        calls.push(m)
        return m === 'gemini-3.8-flash' ? Promise.reject(httpError(503)) : Promise.resolve('ok')
      },
      noSleep,
    )
    expect(out).toEqual({ result: 'ok', model: 'gemini-3.6-flash' })
    expect(calls).toEqual([...Array<string>(4).fill('gemini-3.8-flash'), 'gemini-3.6-flash'])
  })

  it("reports the selected model's 503 when the fallback fails too", async () => {
    const out = callGeminiWithRetry(
      'gemini-3.8-flash',
      (m) => Promise.reject(httpError(m === 'gemini-3.8-flash' ? 503 : 404)),
      noSleep,
    )
    await expect(out).rejects.toThrow('[503')
  })

  it('recovers from a transient 429 on the same model', async () => {
    let n = 0
    const out = await callGeminiWithRetry(
      'gemini-3.6-flash',
      () => (n++ === 0 ? Promise.reject(httpError(429)) : Promise.resolve('ok')),
      noSleep,
    )
    expect(out).toEqual({ result: 'ok', model: 'gemini-3.6-flash' })
  })

  it('throws other errors and exhausted 429s without a fallback', async () => {
    let n = 0
    const count = () => {
      n++
    }
    await expect(
      callGeminiWithRetry('x', () => (count(), Promise.reject(httpError(400))), noSleep),
    ).rejects.toThrow('[400')
    expect(n).toBe(1)
    n = 0
    await expect(
      callGeminiWithRetry('x', () => (count(), Promise.reject(httpError(429))), noSleep),
    ).rejects.toThrow('[429')
    expect(n).toBe(4)
  })
})
