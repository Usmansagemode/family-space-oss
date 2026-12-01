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

  it('tries the model 3 times on 503, then answers from the fallback model', async () => {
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
    expect(calls).toEqual([...Array<string>(3).fill('gemini-3.8-flash'), 'gemini-3.6-flash'])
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

  it.each([400, 401, 403, 404])('throws %i at once, with no retry or fallback', async (status) => {
    const calls: string[] = []
    const out = callGeminiWithRetry(
      'gemini-3.8-flash',
      (m) => (calls.push(m), Promise.reject(httpError(status))),
      noSleep,
    )
    await expect(out).rejects.toThrow(`[${status}`)
    expect(calls).toEqual(['gemini-3.8-flash'])
  })

  it('sends a 429 that outlasts the retries to the fallback model', async () => {
    const calls: string[] = []
    const out = await callGeminiWithRetry(
      'gemini-3.8-flash',
      (m) => (calls.push(m), m === 'gemini-3.8-flash' ? Promise.reject(httpError(429)) : Promise.resolve('ok')),
      noSleep,
    )
    expect(out.model).toBe('gemini-3.6-flash')
    expect(calls).toHaveLength(4)
  })
})
