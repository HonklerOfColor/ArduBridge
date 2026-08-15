import { CRC_EXTRA, crcAccumulate, crcAccumulateBuffer } from "@/lib/mavlink/crc"

export type MavlinkMessage = {
  msgid: number
  sysid: number
  compid: number
  payload: Uint8Array
}

type ParsedFrame = MavlinkMessage & { seq: number; crcOk: boolean }
type FrameResult = ParsedFrame | "need-more" | "crc" | null

export type ParseResult = {
  messages: MavlinkMessage[]
  crcErrors: number
  lostPackets: number
}

const STX1 = 0xfe
const STX2 = 0xfd

export class MavlinkParser {
  private buffer = new Uint8Array(0)
  private lastSeq = new Map<string, number>()

  push(chunk: Uint8Array): ParseResult {
    const merged = new Uint8Array(this.buffer.length + chunk.length)
    merged.set(this.buffer)
    merged.set(chunk, this.buffer.length)
    this.buffer = merged

    const messages: MavlinkMessage[] = []
    let crcErrors = 0
    let lostPackets = 0
    while (this.buffer.length > 0) {
      const frame = this.takeFrame()
      if (frame === "need-more") break
      if (frame === "crc") {
        crcErrors += 1
        continue
      }
      if (frame) {
        if (frame.crcOk) {
          lostPackets += this.noteSequence(frame.sysid, frame.compid, frame.seq)
        }
        messages.push(frame)
      }
    }
    return { messages, crcErrors, lostPackets }
  }

  reset(): void {
    this.buffer = new Uint8Array(0)
    this.lastSeq.clear()
  }

  private noteSequence(sysid: number, compid: number, seq: number): number {
    const key = `${sysid}:${compid}`
    const previous = this.lastSeq.get(key)
    this.lastSeq.set(key, seq)
    if (previous === undefined) return 0
    const gap = (seq - previous - 1) & 0xff
    // 8-bit wrap or a new stream looks like a huge gap. USB does not drop 12 frames silently.
    if (gap > 12) return 0
    return gap
  }

  private takeFrame(): FrameResult {
    const start = this.buffer.findIndex((byte) => byte === STX1 || byte === STX2)
    if (start < 0) {
      this.buffer = new Uint8Array(0)
      return "need-more"
    }
    if (start > 0) this.buffer = this.buffer.subarray(start)

    const stx = this.buffer[0]
    if (stx === STX2) return this.takeMavlink2()
    return this.takeMavlink1()
  }

  private takeMavlink2(): FrameResult {
    if (this.buffer.length < 12) return "need-more"
    const payloadLen = this.buffer[1]
    const incompat = this.buffer[2]
    const signed = (incompat & 0x01) !== 0
    const frameLen = 10 + payloadLen + 2 + (signed ? 13 : 0)
    if (this.buffer.length < frameLen) return "need-more"

    const msgid =
      this.buffer[7] | (this.buffer[8] << 8) | (this.buffer[9] << 16)
    const extra = CRC_EXTRA[msgid]
    const crcOffset = 10 + payloadLen
    const received =
      this.buffer[crcOffset] | (this.buffer[crcOffset + 1] << 8)

    let crcOk = false
    if (extra !== undefined) {
      let crc = crcAccumulateBuffer(this.buffer.subarray(1, 10 + payloadLen))
      crc = crcAccumulate(extra, crc)
      if (crc !== received) {
        this.buffer = this.buffer.subarray(1)
        return "crc"
      }
      crcOk = true
    }

    const message = {
      msgid,
      sysid: this.buffer[5],
      compid: this.buffer[6],
      seq: this.buffer[4],
      crcOk,
      payload: this.buffer.subarray(10, 10 + payloadLen),
    }
    this.buffer = this.buffer.subarray(frameLen)
    return message
  }

  private takeMavlink1(): FrameResult {
    if (this.buffer.length < 8) return "need-more"
    const payloadLen = this.buffer[1]
    const frameLen = 6 + payloadLen + 2
    if (this.buffer.length < frameLen) return "need-more"

    const msgid = this.buffer[5]
    const extra = CRC_EXTRA[msgid]
    const crcOffset = 6 + payloadLen
    const received =
      this.buffer[crcOffset] | (this.buffer[crcOffset + 1] << 8)

    let crcOk = false
    if (extra !== undefined) {
      let crc = crcAccumulateBuffer(this.buffer.subarray(1, 6 + payloadLen))
      crc = crcAccumulate(extra, crc)
      if (crc !== received) {
        this.buffer = this.buffer.subarray(1)
        return "crc"
      }
      crcOk = true
    }

    const message = {
      msgid,
      sysid: this.buffer[3],
      compid: this.buffer[4],
      seq: this.buffer[2],
      crcOk,
      payload: this.buffer.subarray(6, 6 + payloadLen),
    }
    this.buffer = this.buffer.subarray(frameLen)
    return message
  }
}

export const mavlinkParser = new MavlinkParser()
