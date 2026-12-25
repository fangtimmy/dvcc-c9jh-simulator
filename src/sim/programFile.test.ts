import { describe, expect, it } from 'bun:test'
import { dvccRom } from './microcode'
import { parseProgram, serializeProgram } from './programFile'

describe('启东与 DVC 程序文件', () => {
  it('reads the 25 EEPROM triples from the 实验七 preset in low-byte-first order', () => {
    const words = [
      '108105', '82ED05', '48C004', '04E004', '05B004', '06A205', '019A95', '0DE004',
      '011004', '83ED05', '87ED05', '8EED05', '96ED05', '018206', '0FE004', '15A004',
      '92ED05', '94ED05', '17A004', '018005', '182004', '010A07', '81D104', '100A07', '118A06',
    ]
    const records = words.map((word, index) => '$M' + index.toString(16).padStart(4, '0') + word)
    const input = ['$P000000\tINPUT　DEVICE→R0', '$P000110\tR0＋［0AH］→R0', '$P000A01', '', ...records].join('\r\n')
    const data = parseProgram(input)
    expect(Object.values(data.rom)).toEqual(Array.from(dvccRom(true).slice(0, 25)))
    expect(data.ram).toEqual({ 0: 0, 1: 0x10, 10: 1 })
    expect(data.mode).toBe('dvcc')
    expect(parseProgram(serializeProgram(data, 'dvc'))).toEqual(data)
  })

  it('retains the leading machine code and high ROM addresses from 实验九', () => {
    const data = parseProgram('$P000044    IN  01, R0\n$P000298   ADC R2,R0\n$M0000088105 \n$M003C098A06')
    expect(data.ram).toEqual({ 0: 0x44, 2: 0x98 })
    expect(data.rom).toEqual({ 0: 0x058108, 0x3c: 0x068a09 })
  })

  it('preserves the manual 0D WE=0 byte, mixed address widths and the first marker', () => {
    const input = '\uFEFF ; note\r\n  ＄m 0D 018204//原表\r\n# 注释\n￥P00ff 09 ; data\n$P0d77'
    const data = parseProgram(new TextEncoder().encode(input))
    expect(data.rom).toEqual({ 13: 0x048201 })
    expect(data.ram).toEqual({ 13: 0x77, 255: 9 })
    expect(data.format).toBe('dvc')
    expect(serializeProgram(data, 'txt', data.marker)).toContain('＄M0D018204')
  })

  it('decodes GBK full-width markers and leaves the decoder unspecified for RAM only', () => {
    // GBK ￥p0A1F followed by a space and the character 中.
    const bytes = Uint8Array.of(0xa3, 0xa4, 0x70, 0x30, 0x41, 0x31, 0x46, 0x20, 0xd6, 0xd0)
    expect(parseProgram(bytes)).toEqual({ rom: {}, ram: { 10: 31 }, format: 'txt', marker: '￥' })
  })

  it.each(['legacy', 'dvcc'] as const)('round-trips the %s decoder and all address limits', mode => {
    const image = { rom: { 0: 0x058110, 63: 0xffffff }, ram: { 0: 0, 255: 0xff }, mode }
    for (const format of ['dvc', 'txt'] as const) {
      const text = serializeProgram(image, format)
      expect(text).toContain(format === 'dvc' ? '$M0000108105' : '$M00108105')
      expect(parseProgram(text)).toMatchObject(image)
    }
  })

  it.each([
    ['$P0000\n$p000001', '地址重复'],
    ['$M3f010203\n$M003F030201', '地址重复'],
    ['$P0000\n$P010000', 'RAM 地址越界'],
    ['$P0000\n$M40abcdef', 'ROM 地址越界'],
    ['// comment\n$P00012', '十六进制'],
    ['$P0000\n$M00000123GG', '十六进制'],
    ['$P0000\n$M00 12345', '十六进制'],
    ['$M00108105\n$R0000', '记录类型'],
    ['$M00108105\nAABBCC', '行首标记'],
    ['AABBCC\n$P0000', '混入'],
  ])('rejects malformed records with the source line number in %s', (text, message) => {
    expect(() => parseProgram(text)).toThrow(new RegExp('第 2 行.*' + message))
  })
})

describe('旧版 HEX 微指令文件', () => {
  it('reads sequential, comma-delimited, and addressed words in natural order', () => {
    const data = parseProgram('058110, 0xAB1234 ; 注释\n0x0D: 0x048201\n3f 123abc')
    expect(data.rom).toEqual({ 0: 0x058110, 1: 0xab1234, 13: 0x048201, 63: 0x123abc })
    expect(data.mode).toBeUndefined()
    expect(parseProgram(serializeProgram(data, 'hex'))).toEqual(data)
    expect(serializeProgram({ rom: [0x058110, 0], ram: {} }, 'hex')).toBe('058110\n000000')
  })

  it('rejects empty, overlapping, invalid and oversized input', () => {
    expect(() => parseProgram(' ; comment\n #')).toThrow('没有可导入的记录')
    expect(() => parseProgram('111111\n0: 222222')).toThrow(/第 2 行.*重复/)
    expect(() => parseProgram('123456\n12345Z')).toThrow(/第 2 行.*HEX/)
    expect(() => parseProgram('000000\n'.repeat(65))).toThrow(/第 65 行.*越界/)
  })
})
