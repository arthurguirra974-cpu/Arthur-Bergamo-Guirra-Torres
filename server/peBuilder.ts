/**
 * Pure TypeScript 64-bit Windows PE32+ (AMD64) Executable Builder.
 * Emits standards-compliant Windows GUI executables (Subsystem = WINDOWS_GUI,
 * ASLR/DEP/HighEntropyVA enabled) with .text (x86-64 RIP-relative machine code),
 * .rdata (Import Directory, IAT, Hint/Name table, read-only strings/structs),
 * and .rsrc (multi-size Windows .ico icon + DPI-aware manifest).
 */

export type Reg64 =
  | 'rax'
  | 'rcx'
  | 'rdx'
  | 'rbx'
  | 'rsp'
  | 'rbp'
  | 'rsi'
  | 'rdi'
  | 'r8'
  | 'r9'
  | 'r10'
  | 'r11'
  | 'r12'
  | 'r13'
  | 'r14'
  | 'r15';

const REG_INDEX: Record<Reg64, number> = {
  rax: 0,
  rcx: 1,
  rdx: 2,
  rbx: 3,
  rsp: 4,
  rbp: 5,
  rsi: 6,
  rdi: 7,
  r8: 8,
  r9: 9,
  r10: 10,
  r11: 11,
  r12: 12,
  r13: 13,
  r14: 14,
  r15: 15,
};

interface CodeFixup {
  kind: 'rel32-label' | 'rel32-data' | 'rel32-iat';
  /** Byte offset of the 4-byte displacement inside the emitted code buffer */
  dispOffset: number;
  /** Byte offset immediately after the instruction (RIP base) */
  nextIpOffset: number;
  target: string;
}

/**
 * Minimal, strictly verified x86-64 assembler for Microsoft x64 ABI PE32+ code.
 * All external data and API calls use RIP-relative addressing so the resulting
 * binary is 100% position-independent (ASLR-compatible without .reloc).
 */
export class X64Assembler {
  private readonly bytes: number[] = [];
  private readonly labels = new Map<string, number>();
  private readonly fixups: CodeFixup[] = [];

  public get offset(): number {
    return this.bytes.length;
  }

  public emit(...values: number[]): this {
    for (const v of values) {
      this.bytes.push(v & 0xff);
    }
    return this;
  }

  public emitU32(val: number): this {
    this.bytes.push(val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff, (val >>> 24) & 0xff);
    return this;
  }

  public emitI32(val: number): this {
    return this.emitU32(val | 0);
  }

  public label(name: string): this {
    if (this.labels.has(name)) {
      throw new Error(`Duplicate label: ${name}`);
    }
    this.labels.set(name, this.bytes.length);
    return this;
  }

  public nop(): this {
    return this.emit(0x90);
  }

  public ret(): this {
    return this.emit(0xc3);
  }

  public push(reg: Reg64): this {
    const idx = REG_INDEX[reg];
    if (idx >= 8) this.emit(0x41);
    return this.emit(0x50 + (idx & 7));
  }

  public pop(reg: Reg64): this {
    const idx = REG_INDEX[reg];
    if (idx >= 8) this.emit(0x41);
    return this.emit(0x58 + (idx & 7));
  }

  public subRspImm32(imm: number): this {
    return this.emit(0x48, 0x81, 0xec).emitU32(imm);
  }

  public addRspImm32(imm: number): this {
    return this.emit(0x48, 0x81, 0xc4).emitU32(imm);
  }

  public movRegReg(dst: Reg64, src: Reg64): this {
    const d = REG_INDEX[dst];
    const s = REG_INDEX[src];
    const rex = 0x48 | ((s >> 3) << 2) | (d >> 3);
    const modrm = 0xc0 | ((s & 7) << 3) | (d & 7);
    return this.emit(rex, 0x89, modrm);
  }

  public xorRegReg32(reg: Reg64): this {
    const r = REG_INDEX[reg];
    if (r >= 8) {
      this.emit(0x45);
    }
    const modrm = 0xc0 | ((r & 7) << 3) | (r & 7);
    return this.emit(0x31, modrm);
  }

  public xorRegImm32(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    const rex = 0x48 | (r >> 3);
    const modrm = 0xf0 | (r & 7);
    return this.emit(rex, 0x81, modrm).emitI32(imm);
  }

  /** mov reg64, sign-extended imm32 */
  public movRegImm32(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    const rex = 0x48 | (r >> 3);
    const modrm = 0xc0 | (r & 7);
    return this.emit(rex, 0xc7, modrm).emitI32(imm);
  }

  /** mov r32, zero-extended u32 */
  public movReg32Imm(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    if (r >= 8) this.emit(0x41);
    return this.emit(0xb8 + (r & 7)).emitU32(imm);
  }

  /** add reg64, sign-extended imm32 */
  public addRegImm32(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    const rex = 0x48 | (r >> 3);
    const modrm = 0xc0 | (r & 7);
    return this.emit(rex, 0x81, modrm).emitI32(imm);
  }

  /** sub reg32, imm32 */
  public subReg32Imm(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    if (r >= 8) this.emit(0x41);
    const modrm = 0xe8 | (r & 7);
    return this.emit(0x81, modrm).emitI32(imm);
  }

  /** sar reg32, 1 (signed divide by 2) */
  public sarReg32By1(reg: Reg64): this {
    const r = REG_INDEX[reg];
    if (r >= 8) this.emit(0x41);
    const modrm = 0xf8 | (r & 7);
    return this.emit(0xd1, modrm);
  }

  /** lea dst, [rsp + disp32] */
  public leaRegRspDisp(dst: Reg64, disp: number): this {
    const d = REG_INDEX[dst];
    const rex = 0x48 | ((d >> 3) << 2);
    const modrm = 0x80 | ((d & 7) << 3) | 4; // SIB follows
    const sib = 0x24; // base=rsp, index=none
    return this.emit(rex, 0x8d, modrm, sib).emitI32(disp);
  }

  /** mov qword ptr [rsp + disp32], src */
  public movMemRspDispReg64(disp: number, src: Reg64): this {
    const s = REG_INDEX[src];
    const rex = 0x48 | ((s >> 3) << 2);
    const modrm = 0x80 | ((s & 7) << 3) | 4;
    const sib = 0x24;
    return this.emit(rex, 0x89, modrm, sib).emitI32(disp);
  }

  /** mov dword ptr [rsp + disp32], src32 */
  public movMemRspDispReg32(disp: number, src: Reg64): this {
    const s = REG_INDEX[src];
    if (s >= 8) this.emit(0x44);
    const modrm = 0x80 | ((s & 7) << 3) | 4;
    const sib = 0x24;
    return this.emit(0x89, modrm, sib).emitI32(disp);
  }

  /** mov qword ptr [rsp + disp32], sign-extended imm32 */
  public movMemRspDispImm64(disp: number, imm: number): this {
    return this.emit(0x48, 0xc7, 0x84, 0x24).emitI32(disp).emitI32(imm);
  }

  /** mov dword ptr [rsp + disp32], imm32 */
  public movMemRspDispImm32(disp: number, imm: number): this {
    return this.emit(0xc7, 0x84, 0x24).emitI32(disp).emitI32(imm);
  }

  /** mov dst64, qword ptr [rsp + disp32] */
  public movReg64MemRspDisp(dst: Reg64, disp: number): this {
    const d = REG_INDEX[dst];
    const rex = 0x48 | ((d >> 3) << 2);
    const modrm = 0x80 | ((d & 7) << 3) | 4;
    const sib = 0x24;
    return this.emit(rex, 0x8b, modrm, sib).emitI32(disp);
  }

  /** mov dst32, dword ptr [base + disp32] (base must not be rsp/r12) */
  public movReg32MemBaseDisp(dst: Reg64, base: Reg64, disp: number): this {
    const d = REG_INDEX[dst];
    const b = REG_INDEX[base];
    if ((b & 7) === 4) {
      throw new Error('Use movReg64MemRspDisp for rsp/r12 base');
    }
    const rex = 0x40 | ((d >> 3) << 2) | (b >> 3);
    if (rex !== 0x40) this.emit(rex);
    const modrm = 0x80 | ((d & 7) << 3) | (b & 7);
    return this.emit(0x8b, modrm).emitI32(disp);
  }

  /** movsxd dst64, dword ptr [base + disp32] (sign-extend i32 -> i64) */
  public movsxdReg64MemBaseDisp(dst: Reg64, base: Reg64, disp: number): this {
    const d = REG_INDEX[dst];
    const b = REG_INDEX[base];
    if ((b & 7) === 4) {
      throw new Error('rsp/r12 not supported as base in movsxdReg64MemBaseDisp');
    }
    const rex = 0x48 | ((d >> 3) << 2) | (b >> 3);
    const modrm = 0x80 | ((d & 7) << 3) | (b & 7);
    return this.emit(rex, 0x63, modrm).emitI32(disp);
  }

  /** cmp reg32, imm32 */
  public cmpReg32Imm(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    if (r >= 8) this.emit(0x41);
    const modrm = 0xf8 | (r & 7);
    return this.emit(0x81, modrm).emitI32(imm);
  }

  /** cmp reg64, imm32 (sign-extended) */
  public cmpReg64Imm(reg: Reg64, imm: number): this {
    const r = REG_INDEX[reg];
    const rex = 0x48 | (r >> 3);
    const modrm = 0xf8 | (r & 7);
    return this.emit(rex, 0x81, modrm).emitI32(imm);
  }

  /** test reg64, reg64 */
  public testReg64(reg: Reg64): this {
    const r = REG_INDEX[reg];
    const rex = 0x48 | ((r >> 3) << 2) | (r >> 3);
    const modrm = 0xc0 | ((r & 7) << 3) | (r & 7);
    return this.emit(rex, 0x85, modrm);
  }

  /** test reg32, reg32 */
  public testReg32(reg: Reg64): this {
    const r = REG_INDEX[reg];
    if (r >= 8) this.emit(0x45);
    const modrm = 0xc0 | ((r & 7) << 3) | (r & 7);
    return this.emit(0x85, modrm);
  }

  /** test al, imm8 */
  public testAlImm8(imm8: number): this {
    return this.emit(0xa8, imm8 & 0xff);
  }

  /** lea dst, [rip + disp32] pointing to a named blob in .rdata */
  public leaRegData(dst: Reg64, dataName: string): this {
    const d = REG_INDEX[dst];
    const rex = 0x48 | ((d >> 3) << 2);
    const modrm = 0x05 | ((d & 7) << 3);
    this.emit(rex, 0x8d, modrm);
    const dispOffset = this.bytes.length;
    this.emitU32(0);
    this.fixups.push({
      kind: 'rel32-data',
      dispOffset,
      nextIpOffset: this.bytes.length,
      target: dataName,
    });
    return this;
  }

  /** lea dst, [rip + disp32] pointing to a code label inside .text */
  public leaRegLabel(dst: Reg64, labelName: string): this {
    const d = REG_INDEX[dst];
    const rex = 0x48 | ((d >> 3) << 2);
    const modrm = 0x05 | ((d & 7) << 3);
    this.emit(rex, 0x8d, modrm);
    const dispOffset = this.bytes.length;
    this.emitU32(0);
    this.fixups.push({
      kind: 'rel32-label',
      dispOffset,
      nextIpOffset: this.bytes.length,
      target: labelName,
    });
    return this;
  }

  /** call qword ptr [rip + disp32] targeting an imported Win32 API ("DLL!Func") */
  public callIat(apiKey: string): this {
    this.emit(0xff, 0x15);
    const dispOffset = this.bytes.length;
    this.emitU32(0);
    this.fixups.push({
      kind: 'rel32-iat',
      dispOffset,
      nextIpOffset: this.bytes.length,
      target: apiKey,
    });
    return this;
  }

  private emitBranch32(opcodes: number[], labelName: string): this {
    this.emit(...opcodes);
    const dispOffset = this.bytes.length;
    this.emitU32(0);
    this.fixups.push({
      kind: 'rel32-label',
      dispOffset,
      nextIpOffset: this.bytes.length,
      target: labelName,
    });
    return this;
  }

  public jmp(labelName: string): this {
    return this.emitBranch32([0xe9], labelName);
  }

  public je(labelName: string): this {
    return this.emitBranch32([0x0f, 0x84], labelName);
  }

  public jne(labelName: string): this {
    return this.emitBranch32([0x0f, 0x85], labelName);
  }

  public jle(labelName: string): this {
    return this.emitBranch32([0x0f, 0x8e], labelName);
  }

  public jg(labelName: string): this {
    return this.emitBranch32([0x0f, 0x8f], labelName);
  }

  public finalize(
    textRva: number,
    dataRvas: Map<string, number>,
    iatRvas: Map<string, number>
  ): Buffer {
    const buf = Buffer.from(this.bytes);
    for (const fx of this.fixups) {
      let targetRva: number | undefined;
      if (fx.kind === 'rel32-label') {
        const off = this.labels.get(fx.target);
        if (off === undefined) throw new Error(`Undefined code label: ${fx.target}`);
        targetRva = textRva + off;
      } else if (fx.kind === 'rel32-data') {
        targetRva = dataRvas.get(fx.target);
        if (targetRva === undefined) throw new Error(`Undefined .rdata symbol: ${fx.target}`);
      } else {
        targetRva = iatRvas.get(fx.target);
        if (targetRva === undefined) throw new Error(`Undefined IAT symbol: ${fx.target}`);
      }
      const nextIpRva = textRva + fx.nextIpOffset;
      const rel = targetRva - nextIpRva;
      buf.writeInt32LE(rel, fx.dispOffset);
    }
    return buf;
  }
}

export function utf16leNull(text: string): Buffer {
  return Buffer.from(`${text}\0`, 'utf16le');
}

export function alignUp(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}

export interface ImportSpec {
  dllName: string;
  functions: string[];
}

export interface Pe64BuildInput {
  assembler: X64Assembler;
  imports: ImportSpec[];
  rdataBlobs: Record<string, Buffer>;
  icoBuffer?: Buffer | null;
  manifestXml?: string;
}

interface ResourceLeaf {
  typeId: number;
  nameId: number;
  langId: number;
  data: Buffer;
}

/**
 * Parses a standard Windows .ico file into RT_ICON (type 3) + RT_GROUP_ICON (type 14)
 * resource leaves suitable for direct embedding in a PE .rsrc section.
 */
function parseIcoToResourceLeaves(ico: Buffer): ResourceLeaf[] {
  if (ico.length < 22) return [];
  const reserved = ico.readUInt16LE(0);
  const icoType = ico.readUInt16LE(2);
  const count = ico.readUInt16LE(4);
  if (reserved !== 0 || icoType !== 1 || count <= 0 || count > 32) return [];
  if (ico.length < 6 + count * 16) return [];

  const leaves: ResourceLeaf[] = [];
  const grpEntries: Buffer[] = [];

  for (let i = 0; i < count; i += 1) {
    const entryOff = 6 + i * 16;
    const width = ico.readUInt8(entryOff);
    const height = ico.readUInt8(entryOff + 1);
    const colorCount = ico.readUInt8(entryOff + 2);
    const res = ico.readUInt8(entryOff + 3);
    const planes = ico.readUInt16LE(entryOff + 4);
    const bitCount = ico.readUInt16LE(entryOff + 6);
    const bytesInRes = ico.readUInt32LE(entryOff + 8);
    const imageOffset = ico.readUInt32LE(entryOff + 12);

    if (imageOffset + bytesInRes > ico.length || bytesInRes === 0) continue;

    const iconId = leaves.length + 1;
    leaves.push({
      typeId: 3, // RT_ICON
      nameId: iconId,
      langId: 0x0409,
      data: ico.subarray(imageOffset, imageOffset + bytesInRes),
    });

    const grp = Buffer.alloc(14);
    grp.writeUInt8(width, 0);
    grp.writeUInt8(height, 1);
    grp.writeUInt8(colorCount, 2);
    grp.writeUInt8(res, 3);
    grp.writeUInt16LE(planes || 1, 4);
    grp.writeUInt16LE(bitCount || 32, 6);
    grp.writeUInt32LE(bytesInRes, 8);
    grp.writeUInt16LE(iconId, 12);
    grpEntries.push(grp);
  }

  if (grpEntries.length === 0) return [];

  const grpHeader = Buffer.alloc(6);
  grpHeader.writeUInt16LE(0, 0);
  grpHeader.writeUInt16LE(1, 2);
  grpHeader.writeUInt16LE(grpEntries.length, 4);

  leaves.push({
    typeId: 14, // RT_GROUP_ICON
    nameId: 1,
    langId: 0x0409,
    data: Buffer.concat([grpHeader, ...grpEntries]),
  });

  return leaves;
}

/**
 * Compiles a 3-level Windows PE .rsrc section (Type -> ID -> Lang) with exact RVAs.
 */
function buildResourceSection(
  rsrcRva: number,
  icoBuffer?: Buffer | null,
  manifestXml?: string
): Buffer {
  const leaves: ResourceLeaf[] = [];
  if (icoBuffer && icoBuffer.length > 0) {
    leaves.push(...parseIcoToResourceLeaves(icoBuffer));
  }
  if (manifestXml) {
    leaves.push({
      typeId: 24, // RT_MANIFEST
      nameId: 1,
      langId: 0x0409,
      data: Buffer.from(manifestXml, 'utf8'),
    });
  }

  if (leaves.length === 0) {
    return Buffer.alloc(0);
  }

  // Group strictly sorted by ascending typeId -> nameId -> langId
  const typeMap = new Map<number, Map<number, ResourceLeaf[]>>();
  for (const leaf of leaves) {
    if (!typeMap.has(leaf.typeId)) typeMap.set(leaf.typeId, new Map());
    const nameMap = typeMap.get(leaf.typeId)!;
    if (!nameMap.has(leaf.nameId)) nameMap.set(leaf.nameId, []);
    nameMap.get(leaf.nameId)!.push(leaf);
  }

  const sortedTypes = [...typeMap.keys()].sort((a, b) => a - b);

  // Calculate exact byte layout:
  // [Root Dir] [Type Dirs...] [Name Dirs...] [Data Entries...] [Raw Payloads...]
  const dirSize = (entryCount: number) => 16 + entryCount * 8;

  let cursor = dirSize(sortedTypes.length);

  const typeDirOffsets = new Map<number, number>();
  for (const t of sortedTypes) {
    typeDirOffsets.set(t, cursor);
    cursor += dirSize(typeMap.get(t)!.size);
  }

  const nameDirOffsets = new Map<string, number>();
  for (const t of sortedTypes) {
    const names = [...typeMap.get(t)!.keys()].sort((a, b) => a - b);
    for (const n of names) {
      nameDirOffsets.set(`${t}:${n}`, cursor);
      cursor += dirSize(typeMap.get(t)!.get(n)!.length);
    }
  }

  const dataEntryOffsets = new Map<ResourceLeaf, number>();
  for (const t of sortedTypes) {
    const names = [...typeMap.get(t)!.keys()].sort((a, b) => a - b);
    for (const n of names) {
      const langs = typeMap.get(t)!.get(n)!.sort((a, b) => a.langId - b.langId);
      for (const leaf of langs) {
        dataEntryOffsets.set(leaf, cursor);
        cursor += 16; // IMAGE_RESOURCE_DATA_ENTRY
      }
    }
  }

  cursor = alignUp(cursor, 8);
  const payloadOffsets = new Map<ResourceLeaf, number>();
  for (const t of sortedTypes) {
    const names = [...typeMap.get(t)!.keys()].sort((a, b) => a - b);
    for (const n of names) {
      const langs = typeMap.get(t)!.get(n)!.sort((a, b) => a.langId - b.langId);
      for (const leaf of langs) {
        payloadOffsets.set(leaf, cursor);
        cursor = alignUp(cursor + leaf.data.length, 4);
      }
    }
  }

  const out = Buffer.alloc(cursor);

  const writeDir = (offset: number, entries: { id: number; targetOffset: number; isSubdir: boolean }[]) => {
    out.writeUInt16LE(0, offset + 12); // NumberOfNamedEntries
    out.writeUInt16LE(entries.length, offset + 14); // NumberOfIdEntries
    entries.forEach((e, idx) => {
      const pos = offset + 16 + idx * 8;
      out.writeUInt32LE(e.id >>> 0, pos);
      const val = e.isSubdir ? (e.targetOffset | 0x80000000) >>> 0 : e.targetOffset >>> 0;
      out.writeUInt32LE(val, pos + 4);
    });
  };

  // Root directory
  writeDir(
    0,
    sortedTypes.map((t) => ({ id: t, targetOffset: typeDirOffsets.get(t)!, isSubdir: true }))
  );

  // Level 2 (Name/ID) & Level 3 (Lang) directories
  for (const t of sortedTypes) {
    const names = [...typeMap.get(t)!.keys()].sort((a, b) => a - b);
    writeDir(
      typeDirOffsets.get(t)!,
      names.map((n) => ({ id: n, targetOffset: nameDirOffsets.get(`${t}:${n}`)!, isSubdir: true }))
    );

    for (const n of names) {
      const langs = typeMap.get(t)!.get(n)!.sort((a, b) => a.langId - b.langId);
      writeDir(
        nameDirOffsets.get(`${t}:${n}`)!,
        langs.map((leaf) => ({
          id: leaf.langId,
          targetOffset: dataEntryOffsets.get(leaf)!,
          isSubdir: false,
        }))
      );

      for (const leaf of langs) {
        const entryOff = dataEntryOffsets.get(leaf)!;
        const payOff = payloadOffsets.get(leaf)!;
        out.writeUInt32LE(rsrcRva + payOff, entryOff); // OffsetToData (RVA!)
        out.writeUInt32LE(leaf.data.length, entryOff + 4); // Size
        out.writeUInt32LE(0, entryOff + 8); // CodePage
        out.writeUInt32LE(0, entryOff + 12); // Reserved
        leaf.data.copy(out, payOff);
      }
    }
  }

  return out;
}

const DEFAULT_DOS_STUB = Buffer.from([
  0x0e, 0x1f, 0xba, 0x0e, 0x00, 0xb4, 0x09, 0xcd, 0x21, 0xb8, 0x01, 0x4c, 0xcd, 0x21,
  0x54, 0x68, 0x69, 0x73, 0x20, 0x70, 0x72, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x20, 0x63,
  0x61, 0x6e, 0x6e, 0x6f, 0x74, 0x20, 0x62, 0x65, 0x20, 0x72, 0x75, 0x6e, 0x20, 0x69,
  0x6e, 0x20, 0x44, 0x4f, 0x53, 0x20, 0x6d, 0x6f, 0x64, 0x65, 0x2e, 0x0d, 0x0d, 0x0a,
  0x24, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

/**
 * Builds a complete, valid 64-bit Windows PE32+ GUI executable buffer.
 */
export function buildPe64Executable(input: Pe64BuildInput): Buffer {
  const SECTION_ALIGNMENT = 0x1000;
  const FILE_ALIGNMENT = 0x200;
  const IMAGE_BASE = 0x140000000n;
  const SIZE_OF_HEADERS = 0x200; // DOS(0x80) + PE(4) + COFF(20) + Opt64(240) + 3*Sec(120) = 0x1D8 <= 0x200

  const textRva = 0x1000;
  const textRawLen = input.assembler.offset;
  const textVirtualAligned = alignUp(Math.max(textRawLen, 1), SECTION_ALIGNMENT);
  const rdataRva = textRva + textVirtualAligned;

  // 1. Lay out .rdata section:
  //    [IAT] -> [Import Dir Table] -> [ILT] -> [DLL ASCII names + Hint/Name] -> [rdataBlobs]
  const iatOffsets = new Map<string, number>();
  const dllIatOffsets = new Map<string, number>();
  let rdataCursor = 0;

  for (const imp of input.imports) {
    rdataCursor = alignUp(rdataCursor, 8);
    dllIatOffsets.set(imp.dllName, rdataCursor);
    for (const fn of imp.functions) {
      iatOffsets.set(`${imp.dllName}!${fn}`, rdataCursor);
      rdataCursor += 8;
    }
    rdataCursor += 8; // null terminator
  }
  const iatSize = rdataCursor;

  // Import Directory Table (20 bytes per DLL + 20-byte null terminator)
  rdataCursor = alignUp(rdataCursor, 4);
  const idtOffset = rdataCursor;
  const idtSize = (input.imports.length + 1) * 20;
  rdataCursor += idtSize;

  // Import Lookup Tables (OriginalFirstThunk)
  const dllIltOffsets = new Map<string, number>();
  for (const imp of input.imports) {
    rdataCursor = alignUp(rdataCursor, 8);
    dllIltOffsets.set(imp.dllName, rdataCursor);
    rdataCursor += (imp.functions.length + 1) * 8;
  }

  // DLL Name ASCII strings
  const dllNameOffsets = new Map<string, number>();
  for (const imp of input.imports) {
    dllNameOffsets.set(imp.dllName, rdataCursor);
    rdataCursor += Buffer.byteLength(imp.dllName, 'ascii') + 1;
  }

  // Hint/Name entries (2-byte aligned)
  const hintNameOffsets = new Map<string, number>();
  for (const imp of input.imports) {
    for (const fn of imp.functions) {
      rdataCursor = alignUp(rdataCursor, 2);
      hintNameOffsets.set(`${imp.dllName}!${fn}`, rdataCursor);
      rdataCursor += 2 + Buffer.byteLength(fn, 'ascii') + 1;
    }
  }

  // Read-only data blobs (4-byte aligned)
  const dataRvas = new Map<string, number>();
  const blobOffsets = new Map<string, number>();
  for (const [key, blob] of Object.entries(input.rdataBlobs)) {
    rdataCursor = alignUp(rdataCursor, 4);
    blobOffsets.set(key, rdataCursor);
    dataRvas.set(key, rdataRva + rdataCursor);
    rdataCursor += blob.length;
  }

  const rdataBuf = Buffer.alloc(rdataCursor);

  // Fill Import Directory Table, ILT, IAT, DLL names, Hint/Names
  input.imports.forEach((imp, idx) => {
    const entryOff = idtOffset + idx * 20;
    const iltOff = dllIltOffsets.get(imp.dllName)!;
    const iatOff = dllIatOffsets.get(imp.dllName)!;
    const nameOff = dllNameOffsets.get(imp.dllName)!;

    rdataBuf.writeUInt32LE(rdataRva + iltOff, entryOff); // OriginalFirstThunk
    rdataBuf.writeUInt32LE(0, entryOff + 4); // TimeDateStamp
    rdataBuf.writeUInt32LE(0, entryOff + 8); // ForwarderChain
    rdataBuf.writeUInt32LE(rdataRva + nameOff, entryOff + 12); // Name RVA
    rdataBuf.writeUInt32LE(rdataRva + iatOff, entryOff + 16); // FirstThunk (IAT)

    rdataBuf.write(`${imp.dllName}\0`, nameOff, 'ascii');

    imp.functions.forEach((fn, fIdx) => {
      const apiKey = `${imp.dllName}!${fn}`;
      const hnOff = hintNameOffsets.get(apiKey)!;
      const hnRva = BigInt(rdataRva + hnOff);
      rdataBuf.writeBigUInt64LE(hnRva, iltOff + fIdx * 8);
      rdataBuf.writeBigUInt64LE(hnRva, iatOff + fIdx * 8);
      rdataBuf.writeUInt16LE(0, hnOff); // Hint = 0
      rdataBuf.write(`${fn}\0`, hnOff + 2, 'ascii');
    });
  });

  // Copy read-only data blobs
  for (const [key, blob] of Object.entries(input.rdataBlobs)) {
    blob.copy(rdataBuf, blobOffsets.get(key)!);
  }

  // Finalize .text with resolved RVAs
  const iatRvas = new Map<string, number>();
  for (const [apiKey, off] of iatOffsets.entries()) {
    iatRvas.set(apiKey, rdataRva + off);
  }
  const textBuf = input.assembler.finalize(textRva, dataRvas, iatRvas);

  // Build .rsrc section
  const rdataVirtualAligned = alignUp(Math.max(rdataBuf.length, 1), SECTION_ALIGNMENT);
  const rsrcRva = rdataRva + rdataVirtualAligned;
  const rsrcBuf = buildResourceSection(rsrcRva, input.icoBuffer, input.manifestXml);
  const hasRsrc = rsrcBuf.length > 0;

  const sections: {
    name: string;
    rva: number;
    data: Buffer;
    characteristics: number;
  }[] = [
    { name: '.text', rva: textRva, data: textBuf, characteristics: 0x60000020 },
    { name: '.rdata', rva: rdataRva, data: rdataBuf, characteristics: 0x40000040 },
  ];
  if (hasRsrc) {
    sections.push({
      name: '.rsrc',
      rva: rsrcRva,
      data: rsrcBuf,
      characteristics: 0x40000040,
    });
  }

  let fileCursor = SIZE_OF_HEADERS;
  const sectionLayout = sections.map((sec) => {
    const rawSize = alignUp(Math.max(sec.data.length, 1), FILE_ALIGNMENT);
    const rawPtr = fileCursor;
    fileCursor += rawSize;
    return {
      ...sec,
      virtualSize: sec.data.length,
      rawSize,
      rawPtr,
    };
  });

  const lastSec = sectionLayout[sectionLayout.length - 1];
  const sizeOfImage = alignUp(lastSec.rva + Math.max(lastSec.virtualSize, 1), SECTION_ALIGNMENT);

  const peBuf = Buffer.alloc(fileCursor);

  // --- DOS Header (0x00 .. 0x7F) ---
  peBuf.write('MZ', 0, 'ascii');
  peBuf.writeUInt16LE(0x90, 2); // e_cblp
  peBuf.writeUInt16LE(0x03, 4); // e_cp
  peBuf.writeUInt16LE(0x04, 8); // e_cparhdr (64 bytes)
  peBuf.writeUInt16LE(0xffff, 12); // e_maxalloc
  peBuf.writeUInt16LE(0xb8, 16); // e_sp
  peBuf.writeUInt16LE(0x40, 24); // e_lfarlc
  peBuf.writeUInt32LE(0x80, 60); // e_lfanew -> PE header at 0x80
  DEFAULT_DOS_STUB.copy(peBuf, 0x40);

  // --- PE Signature (0x80) ---
  const peOff = 0x80;
  peBuf.write('PE\0\0', peOff, 'ascii');

  // --- COFF File Header (0x84 .. 0x97) ---
  const coffOff = peOff + 4;
  peBuf.writeUInt16LE(0x8664, coffOff); // Machine: AMD64
  peBuf.writeUInt16LE(sectionLayout.length, coffOff + 2); // NumberOfSections
  peBuf.writeUInt32LE(Math.floor(Date.now() / 1000) >>> 0, coffOff + 4); // TimeDateStamp
  peBuf.writeUInt32LE(0, coffOff + 8); // PointerToSymbolTable
  peBuf.writeUInt32LE(0, coffOff + 12); // NumberOfSymbols
  peBuf.writeUInt16LE(240, coffOff + 16); // SizeOfOptionalHeader (PE32+ = 240)
  peBuf.writeUInt16LE(0x0022, coffOff + 18); // EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE

  // --- Optional Header PE32+ (0x98 .. 0x187) ---
  const optOff = coffOff + 20;
  peBuf.writeUInt16LE(0x020b, optOff); // Magic: PE32+
  peBuf.writeUInt8(14, optOff + 2); // MajorLinkerVersion
  peBuf.writeUInt8(0, optOff + 3); // MinorLinkerVersion
  peBuf.writeUInt32LE(sectionLayout[0].rawSize, optOff + 4); // SizeOfCode
  peBuf.writeUInt32LE(
    sectionLayout.slice(1).reduce((acc, s) => acc + s.rawSize, 0),
    optOff + 8
  ); // SizeOfInitializedData
  peBuf.writeUInt32LE(0, optOff + 12); // SizeOfUninitializedData
  peBuf.writeUInt32LE(textRva, optOff + 16); // AddressOfEntryPoint
  peBuf.writeUInt32LE(textRva, optOff + 20); // BaseOfCode
  peBuf.writeBigUInt64LE(IMAGE_BASE, optOff + 24); // ImageBase
  peBuf.writeUInt32LE(SECTION_ALIGNMENT, optOff + 32); // SectionAlignment
  peBuf.writeUInt32LE(FILE_ALIGNMENT, optOff + 36); // FileAlignment
  peBuf.writeUInt16LE(6, optOff + 40); // MajorOperatingSystemVersion (Vista+/Win10/11)
  peBuf.writeUInt16LE(0, optOff + 42); // MinorOperatingSystemVersion
  peBuf.writeUInt16LE(2, optOff + 44); // MajorImageVersion
  peBuf.writeUInt16LE(0, optOff + 46); // MinorImageVersion
  peBuf.writeUInt16LE(6, optOff + 48); // MajorSubsystemVersion
  peBuf.writeUInt16LE(0, optOff + 50); // MinorSubsystemVersion
  peBuf.writeUInt32LE(0, optOff + 52); // Win32VersionValue
  peBuf.writeUInt32LE(sizeOfImage, optOff + 56); // SizeOfImage
  peBuf.writeUInt32LE(SIZE_OF_HEADERS, optOff + 60); // SizeOfHeaders
  peBuf.writeUInt32LE(0, optOff + 64); // CheckSum (0 allowed for user-mode apps)
  peBuf.writeUInt16LE(2, optOff + 68); // Subsystem: IMAGE_SUBSYSTEM_WINDOWS_GUI
  peBuf.writeUInt16LE(0x8160, optOff + 70); // HIGH_ENTROPY_VA | DYNAMIC_BASE | NX_COMPAT | TERMINAL_SERVER_AWARE
  peBuf.writeBigUInt64LE(0x100000n, optOff + 72); // SizeOfStackReserve (1 MB)
  peBuf.writeBigUInt64LE(0x1000n, optOff + 80); // SizeOfStackCommit (4 KB)
  peBuf.writeBigUInt64LE(0x100000n, optOff + 88); // SizeOfHeapReserve (1 MB)
  peBuf.writeBigUInt64LE(0x1000n, optOff + 96); // SizeOfHeapCommit (4 KB)
  peBuf.writeUInt32LE(0, optOff + 104); // LoaderFlags
  peBuf.writeUInt32LE(16, optOff + 108); // NumberOfRvaAndSizes

  // Data Directories (starts at optOff + 112; 16 * 8 = 128 bytes)
  const ddOff = optOff + 112;
  // [1] Import Table
  peBuf.writeUInt32LE(rdataRva + idtOffset, ddOff + 1 * 8);
  peBuf.writeUInt32LE(idtSize, ddOff + 1 * 8 + 4);
  // [2] Resource Table
  if (hasRsrc) {
    peBuf.writeUInt32LE(rsrcRva, ddOff + 2 * 8);
    peBuf.writeUInt32LE(rsrcBuf.length, ddOff + 2 * 8 + 4);
  }
  // [12] IAT
  peBuf.writeUInt32LE(rdataRva, ddOff + 12 * 8);
  peBuf.writeUInt32LE(iatSize, ddOff + 12 * 8 + 4);

  // --- Section Headers (0x188) ---
  const secHeadersOff = optOff + 240;
  sectionLayout.forEach((sec, idx) => {
    const sh = secHeadersOff + idx * 40;
    peBuf.write(sec.name.slice(0, 8), sh, 'ascii');
    peBuf.writeUInt32LE(sec.virtualSize, sh + 8);
    peBuf.writeUInt32LE(sec.rva, sh + 12);
    peBuf.writeUInt32LE(sec.rawSize, sh + 16);
    peBuf.writeUInt32LE(sec.rawPtr, sh + 20);
    peBuf.writeUInt32LE(sec.characteristics >>> 0, sh + 36);
    sec.data.copy(peBuf, sec.rawPtr);
  });

  return peBuf;
}
