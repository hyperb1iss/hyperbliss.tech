import { describe, expect, it } from 'vitest'
import { BASE_URL } from '@/lib/company'
import { WEBMCP_TRIAL_TOKEN } from '@/lib/originTrial'

describe('WEBMCP_TRIAL_TOKEN', () => {
  it('is signed for WebMCP on this site', () => {
    // A version byte, a 64-byte signature, a 4-byte length, then the claims.
    const token = Buffer.from(WEBMCP_TRIAL_TOKEN, 'base64')
    const claims = JSON.parse(token.subarray(69).toString())
    expect(token.readUInt32BE(65)).toBe(token.length - 69)
    expect(claims.feature).toBe('WebMCP')
    expect(new URL(claims.origin).origin).toBe(new URL(BASE_URL).origin)
  })
})
