import { formatPortLabel } from "@/lib/format"
import { RX_PREVIEW_BYTES } from "@/lib/constants"
import { MavlinkParser } from "@/lib/mavlink/parser"
import type { SerialPortSummary } from "@/lib/serial/types"

export function isWebSerialSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "serial" in navigator &&
    typeof navigator.serial?.requestPort === "function"
  )
}

export function webSerialHint(): string {
  const brave = typeof navigator !== "undefined" && "brave" in navigator
  if (brave) {
    return "Brave: enable brave://flags/#brave-web-serial-api, restart, then click Connect again."
  }
  return "Use Chrome, Edge, or Brave with Web Serial enabled on http://localhost."
}

type DataListener = (chunk: Uint8Array) => void
type WriteListener = (bytes: number) => void
type DisconnectListener = () => void

type LinkKind = "serial" | "sitl" | null

class SerialManager {
  private port: SerialPort | null = null
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null
  private readLoopActive = false
  private link: LinkKind = null
  private sitlAbort: AbortController | null = null
  private dataListeners = new Set<DataListener>()
  private writeListeners = new Set<WriteListener>()
  private disconnectListeners = new Set<DisconnectListener>()
  private boundHandleDisconnect = this.handleBrowserDisconnect.bind(this)

  onData(listener: DataListener): () => void {
    this.dataListeners.add(listener)
    return () => this.dataListeners.delete(listener)
  }

  onWrite(listener: WriteListener): () => void {
    this.writeListeners.add(listener)
    return () => this.writeListeners.delete(listener)
  }

  onDisconnected(listener: DisconnectListener): () => void {
    this.disconnectListeners.add(listener)
    return () => this.disconnectListeners.delete(listener)
  }

  getPort(): SerialPort | null {
    return this.port
  }

  getPortInfo(): SerialPortInfo | null {
    return this.port?.getInfo() ?? null
  }

  async listAuthorizedPorts(): Promise<SerialPortSummary[]> {
    if (!isWebSerialSupported()) return []
    const ports = await navigator.serial.getPorts()
    return ports.map((port, index) => {
      const info = port.getInfo()
      return {
        id: `${info.usbVendorId ?? "na"}-${info.usbProductId ?? "na"}-${index}`,
        label: formatPortLabel(info),
        info,
      }
    })
  }

  async requestPort(): Promise<SerialPort> {
    if (!isWebSerialSupported()) {
      throw new Error("Web Serial is not supported in this browser.")
    }
    return navigator.serial.requestPort()
  }

  async probe(
    port: SerialPort,
    baudRate: number,
    timeoutMs: number
  ): Promise<number> {
    if (this.port) await this.disconnect()

    try {
      await port.open({ baudRate })
    } catch {
      return 0
    }

    if (!port.readable) {
      try {
        await port.close()
      } catch {
        // ignore
      }
      return 0
    }

    const reader = port.readable.getReader()
    const parser = new MavlinkParser()
    let frames = 0
    const deadline = Date.now() + timeoutMs

    try {
      while (Date.now() < deadline && frames < 2) {
        const remaining = Math.max(0, deadline - Date.now())
        const result = await Promise.race([
          reader.read(),
          new Promise<ReadableStreamReadResult<Uint8Array>>((resolve) => {
            window.setTimeout(
              () => resolve({ done: true, value: undefined }),
              remaining
            )
          }),
        ])
        if (result.done || !result.value) break
        frames += parser.push(result.value).messages.length
      }
    } catch {
      frames = 0
    } finally {
      try {
        await reader.cancel()
      } catch {
        // ignore
      }
      try {
        reader.releaseLock()
      } catch {
        // ignore
      }
      try {
        await port.close()
      } catch {
        // ignore
      }
    }

    return frames
  }

  async connect(port: SerialPort, baudRate: number): Promise<void> {
    if (this.port || this.link === "sitl") {
      await this.disconnect()
    }

    await port.open({ baudRate })
    this.link = "serial"
    this.port = port
    this.writer = port.writable?.getWriter() ?? null
    this.attachDisconnectListener()
    void this.startReadLoop()
  }

  async connectSitl(): Promise<void> {
    if (this.port || this.link === "sitl") {
      await this.disconnect()
    }

    const status = await fetch("/api/sitl/status")
    if (!status.ok) {
      const body = (await status.json().catch(() => null)) as { error?: string } | null
      throw new Error(
        body?.error ??
          "SITL is not reachable. Start the simulator (docker compose sitl or npm run sitl)."
      )
    }

    this.sitlAbort = new AbortController()
    const stream = await fetch("/api/sitl/stream", { signal: this.sitlAbort.signal })
    if (!stream.ok || !stream.body) {
      this.sitlAbort.abort()
      this.sitlAbort = null
      throw new Error("SITL telemetry stream failed.")
    }

    this.link = "sitl"
    this.readLoopActive = true
    void this.startSitlReadLoop(stream.body.getReader())
  }

  async write(data: Uint8Array): Promise<void> {
    if (this.link === "sitl") {
      const response = await fetch("/api/sitl/tx", { method: "POST", body: data })
      if (!response.ok) {
        throw new Error("SITL is not writable.")
      }
      this.writeListeners.forEach((listener) => listener(data.byteLength))
      return
    }
    if (!this.writer) {
      throw new Error("Serial port is not writable.")
    }
    await this.writer.write(data)
    this.writeListeners.forEach((listener) => listener(data.byteLength))
  }

  async disconnect(): Promise<void> {
    this.readLoopActive = false
    this.sitlAbort?.abort()
    this.sitlAbort = null
    this.link = null
    this.detachDisconnectListener()

    try {
      await this.reader?.cancel()
    } catch {
      // Reader may already be released.
    }
    try {
      this.reader?.releaseLock()
    } catch {
      // ignore
    }
    this.reader = null

    try {
      this.writer?.releaseLock()
    } catch {
      // ignore
    }
    this.writer = null

    try {
      await this.port?.close()
    } catch {
      // Port may already be closed after unplug.
    }

    this.port = null
  }

  private async startSitlReadLoop(
    reader: ReadableStreamDefaultReader<Uint8Array>
  ): Promise<void> {
    try {
      while (this.readLoopActive) {
        const { value, done } = await reader.read()
        if (done) break
        if (value && value.byteLength > 0) {
          this.dataListeners.forEach((listener) => listener(value))
        }
      }
    } catch {
      // aborted or stream closed
    } finally {
      try {
        reader.releaseLock()
      } catch {
        // ignore
      }
      if (this.link === "sitl") {
        this.link = null
        this.disconnectListeners.forEach((listener) => listener())
      }
    }
  }

  private async startReadLoop(): Promise<void> {
    if (!this.port?.readable) return
    this.readLoopActive = true

    while (this.readLoopActive && this.port.readable) {
      const reader = this.port.readable.getReader()
      this.reader = reader

      try {
        while (this.readLoopActive) {
          const { value, done } = await reader.read()
          if (done) break
          if (value && value.byteLength > 0) {
            this.dataListeners.forEach((listener) => listener(value))
          }
        }
      } catch {
        break
      } finally {
        try {
          reader.releaseLock()
        } catch {
          // ignore
        }
        if (this.reader === reader) {
          this.reader = null
        }
      }
    }
  }

  private attachDisconnectListener(): void {
    if (!isWebSerialSupported()) return
    navigator.serial.addEventListener("disconnect", this.boundHandleDisconnect)
  }

  private detachDisconnectListener(): void {
    if (!isWebSerialSupported()) return
    navigator.serial.removeEventListener(
      "disconnect",
      this.boundHandleDisconnect
    )
  }

  private handleBrowserDisconnect(event: Event): void {
    const disconnected = event.target
    if (disconnected && this.port && disconnected !== this.port) return
    void this.disconnect().finally(() => {
      this.disconnectListeners.forEach((listener) => listener())
    })
  }
}

export const serialManager = new SerialManager()

export function appendRxPreview(
  current: Uint8Array,
  incoming: Uint8Array,
  max = RX_PREVIEW_BYTES
): Uint8Array {
  const merged = new Uint8Array(current.length + incoming.length)
  merged.set(current)
  merged.set(incoming, current.length)
  return merged.length <= max ? merged : merged.slice(merged.length - max)
}
