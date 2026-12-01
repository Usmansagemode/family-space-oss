import { describe, expect, it } from 'vitest'
import { normalizeGeminiModel } from './csv-import'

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
