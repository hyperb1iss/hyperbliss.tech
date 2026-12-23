import { describe, expect, it } from 'vitest'
import { engine, gpuName } from '@/components/terminal/machine'

describe('gpuName', () => {
  it.each([
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)', 'Apple M4 Max'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 4090'],
    [
      'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'Intel Iris Xe Graphics',
    ],
    ['Apple GPU', 'Apple GPU'],
  ])('%s', (renderer, name) => {
    expect(gpuName(renderer)).toBe(name)
  })
})

describe('engine', () => {
  it('names Edge and Safari as themselves, not as the browsers they claim to be', () => {
    expect(engine('Mozilla/5.0 AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0')).toBe('Edge/159')
    expect(engine('Mozilla/5.0 AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.2 Safari/605.1.15')).toBe(
      'Safari/19',
    )
  })
})
