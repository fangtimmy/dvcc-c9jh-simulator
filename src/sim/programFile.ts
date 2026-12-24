import { MICRO_ROM_SIZE, microToHex, type MicroMode } from './microcode'

export interface ProgramImage {
  rom: Record<number, number>
  ram: Record<number, number>
  mode?: MicroMode
}

export type ProgramFormat = 'hex' | 'txt' | 'dvc'
type Memory = 'rom' | 'ram'
const capacity = { rom: MICRO_ROM_SIZE, ram: 256 }
const digits = { rom: 6, ram: 2 }

function addressError(memory: Memory, address: number) {
  if (!Number.isInteger(address) || address < 0 || address >= capacity[memory]) {
    return memory === 'rom' ? 'ROM 地址越界（00H–3FH）' : 'RAM 地址越界（00H–FFH）'
  }
}

// The store also accepts images built directly by the programmer and lab presets.
export function validateProgram(image: ProgramImage) {
  if (image.mode !== undefined && image.mode !== 'legacy' && image.mode !== 'dvcc') {
    throw new Error('未知的微指令译码模式')
  }
  for (const memory of ['rom', 'ram'] as const) {
    for (const [key, value] of Object.entries(image[memory])) {
      const error = addressError(memory, Number(key))
      if (error) throw new Error(error)
      if (String(Number(key)) !== key || !Number.isInteger(value) || value < 0 || value >= 16 ** digits[memory]) {
        throw new Error(memory.toUpperCase() + ' 地址或数据无效')
      }
    }
  }
}

function decodeFile(input: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(input)
  } catch {
    return new TextDecoder('gbk').decode(input)
  }
}

// $M lists the three EEPROM bytes from low to high. Plain HEX uses word order.
function swapBytes(word: number) {
  return ((word & 0xff) << 16) | (word & 0xff00) | (word >>> 16)
}

function lineError(line: number, detail: string) {
  return new Error(`第 ${line} 行：${detail}`)
}

export function parseProgram(input: string | Uint8Array) {
  const text = typeof input === 'string' ? input : decodeFile(input)
  const image: ProgramImage = { rom: {}, ram: {} }
  let format: ProgramFormat | undefined
  let marker = '$'
  let mode: MicroMode | undefined
  let sequential = 0

  function add(line: number, memory: Memory, address: number, value: number) {
    const error = addressError(memory, address)
    if (error) throw lineError(line, error)
    if (Object.hasOwn(image[memory], address)) {
      throw lineError(line, `${memory.toUpperCase()} 地址重复（${address.toString(16).toUpperCase()}H）`)
    }
    image[memory][address] = value
  }

  for (const [index, raw] of text.split(/\r\n?|\n/).entries()) {
    const number = index + 1
    const header = raw.trim().match(/^;\s*DVCC-2012 mode=(legacy|dvcc)$/)
    if (header) {
      if (mode) throw lineError(number, '译码模式重复')
      mode = header[1] as MicroMode
      continue
    }
    const line = raw.replace(/(?:[#;]|\/\/).*$/, '').trim()
    if (!line) continue
    if (/^[$＄￥¥]/.test(line)) {
      if (format === 'hex') throw lineError(number, 'HEX 文件中混入了 $ 记录')
      const record = line.match(/^([$＄￥¥])\s*([MP])\s*(.*)$/i)
      if (!record) throw lineError(number, '记录类型应为 $M 或 $P')
      const memory = record[2].toUpperCase() === 'M' ? 'rom' : 'ram'
      const width = digits[memory]
      // Preset files append free-form assembly or Chinese text after whitespace.
      const [head, next] = record[3].split(/\s+/, 2)
      const separated = (head.length === 2 || head.length === 4) && next?.length === width && /^[0-9a-f]+$/i.test(next)
      const payload = separated ? head + next : head
      const addressWidth = payload.length - width
      if ((addressWidth !== 2 && addressWidth !== 4) || !/^[0-9a-f]+$/i.test(payload)) {
        throw lineError(number, `需提供 2 或 4 位地址和 ${width} 位十六进制数据`)
      }
      if (!format) marker = record[1]
      if (!format || addressWidth === 4) format = addressWidth === 4 ? 'dvc' : 'txt'
      const address = parseInt(payload.slice(0, addressWidth), 16)
      const value = parseInt(payload.slice(addressWidth), 16)
      add(number, memory, address, memory === 'rom' ? swapBytes(value) : value)
      continue
    }

    if (format && format !== 'hex') throw lineError(number, '缺少 $M 或 $P 行首标记')
    format = 'hex'
    const addressed = line.match(/^(?:0x)?([0-9a-f]{1,2})(?:\s*:\s*|\s+)(?:0x)?([0-9a-f]{6})$/i)
    const tokens = addressed ? [addressed[2]] : line.split(/[\s,]+/)
    for (const token of tokens) {
      if (!/^(?:0x)?[0-9a-f]{6}$/i.test(token)) throw lineError(number, '需要六位 HEX 微指令或 $M / $P 记录')
      const address = addressed ? parseInt(addressed[1], 16) : sequential++
      add(number, 'rom', address, parseInt(token, 16))
    }
  }
  if (!format) throw new Error('文件中没有可导入的记录')
  if (format !== 'hex' && (mode || Object.keys(image.rom).length)) image.mode = mode ?? 'dvcc'
  return { ...image, format, marker }
}

export function serializeProgram(image: ProgramImage, format: ProgramFormat, marker = '$') {
  validateProgram(image)
  const hex = (value: number, width: number) => value.toString(16).toUpperCase().padStart(width, '0')
  const rom = Object.entries(image.rom)
  if (format === 'hex') {
    const sequential = rom.every(([key], index) => Number(key) === index)
    return rom.map(([key, word]) => (sequential ? '' : hex(Number(key), 2) + ': ') + microToHex(word)).join('\n')
  }
  const width = format === 'dvc' ? 4 : 2
  const lines = image.mode ? [`; DVCC-2012 mode=${image.mode}`] : []
  for (const [key, value] of Object.entries(image.ram)) {
    lines.push(marker + 'P' + hex(Number(key), width) + hex(value, 2))
  }
  for (const [key, word] of rom) {
    lines.push(marker + 'M' + hex(Number(key), width) + microToHex(swapBytes(word)))
  }
  return lines.join('\n') + '\n'
}
