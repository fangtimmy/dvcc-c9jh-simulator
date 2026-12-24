import { dvccRom, micro, MICRO_ROM_SIZE } from './microcode'

// 实验八在表 3-6 的五条指令上增加 50H。P(1) 把它分派到 0DH，
// 因而把 STA 的最后一个微操作移到空闲的 19H，并改接 07H 的出口。
export function shiftRom(): Uint32Array {
  const rom = dvccRom(true)
  rom[0x19] = rom[0x0d]
  rom[0x07] = micro({ sel: 1, b: 0, a: 6, ua: 0x19 }) // RAM → AR
  rom[0x0d] = micro({ sel: 3, b: 1, s: 3, ua: 0x1a }) // RS → 299
  rom[0x1a] = micro({ sel: 3, b: 4, s: 1, ua: 0x1b }) // ROL
  rom[0x1b] = micro({ sel: 3, b: 4, a: 1 })           // 299 → RD
  return rom
}

export const SHIFT_PROGRAM = [0x00, 0x50, 0x20, 0x0b, 0x30, 0x0b, 0x40, 0x00]

// 实验九按公开 .dvc 示例的指令编码组织取指及分支，保留控制台读写。
// B1B0 (sel) 选 KD / RAM / LED / 无，B 字段另选内部总线源。
export function complexRom(): Uint32Array {
  const rom = new Uint32Array(MICRO_ROM_SIZE)
  rom[0x00] = micro({ sel: 3, b: 0, c: 4, ua: 0x08 }) // P(4)
  rom[0x01] = micro({ sel: 3, b: 6, a: 6, c: 6, ua: 0x02 }) // PC → AR, PC++
  rom[0x02] = micro({ sel: 1, b: 0, a: 4, c: 1, ua: 0x10 }) // RAM → IR, P(1)

  rom[0x08] = micro({ sel: 3, b: 6, a: 6, c: 6, ua: 0x0a }) // 读内存
  rom[0x09] = micro({ sel: 3, b: 6, a: 6, c: 6, ua: 0x0c }) // 写内存
  rom[0x0a] = micro({ sel: 1, b: 0, a: 2, ua: 0x3b })
  rom[0x0b] = micro({ sel: 3, b: 0 }) // 运行，从 01H 取指
  rom[0x0c] = micro({ sel: 0, b: 0, a: 2, ua: 0x3c })
  rom[0x3b] = micro({ sel: 2, b: 5, we: 1, ua: 0x08 })
  rom[0x3c] = micro({ sel: 1, b: 5, we: 1, ua: 0x09 })

  // 直接寻址。第二字节同时作为主存地址和转移目标，P(2) 选操作。
  rom[0x10] = micro({ sel: 3, b: 6, a: 6, c: 6, ua: 0x03 })
  rom[0x03] = micro({ sel: 1, b: 0, a: 2, ua: 0x04 }) // RAM → DR1
  rom[0x04] = micro({ sel: 1, b: 0, a: 6, c: 2, ua: 0x20 }) // RAM → AR
  rom[0x20] = micro({ sel: 1, b: 0, a: 1 }) // LDA
  rom[0x21] = micro({ sel: 1, b: 2, we: 1 }) // STA
  rom[0x22] = micro({ sel: 3, b: 5, a: 5, c: 6 }) // JMP
  rom[0x23] = micro({ sel: 3, b: 0, c: 3, ua: 0x24 }) // BZC, P(3)
  rom[0x24] = rom[0x0b] // 顺序取指
  rom[0x34] = rom[0x22] // CY 或 ZI 置位，DR1 → PC

  rom[0x14] = micro({ sel: 0, b: 0, a: 1 }) // IN
  rom[0x15] = micro({ sel: 2, b: 2, we: 1 }) // OUT
  rom[0x16] = micro({ sel: 3, b: 0, ua: 0x16 }) // 停在本微址
  rom[0x18] = micro({ sel: 3, b: 1, a: 1 }) // MOV
  rom[0x19] = micro({ sel: 3, b: 1, a: 2, ua: 0x2a }) // ADC, RS → DR1
  rom[0x2a] = micro({ sel: 3, b: 2, a: 3, ua: 0x2b }) // RD → DR2
  rom[0x2b] = micro({ sel: 3, b: 5, a: 1, s: 9, c: 5 }) // 加上 CY，更新标志
  rom[0x1f] = micro({ sel: 3, b: 1, s: 3, ua: 0x39 }) // RS → 299
  rom[0x39] = micro({ sel: 3, b: 4, s: 1, m: 1, ua: 0x3a }) // RLC
  rom[0x3a] = micro({ sel: 3, b: 4, a: 1 }) // 299 → RD
  return rom
}

// 在示例的 BZC 后追加 OUT R1 和停机，便于观察条件不成立的路径。
export const COMPLEX_PROGRAM = [0x44, 0x46, 0x98, 0x81, 0xf5, 0x0c, 0x00, 0x51, 0x60]
