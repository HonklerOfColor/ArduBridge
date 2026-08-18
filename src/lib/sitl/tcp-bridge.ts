import net from "node:net"

const HOST = process.env.SITL_HOST ?? "127.0.0.1"
const PORT = Number(process.env.SITL_PORT ?? 5760)

let socket: net.Socket | null = null
let connecting: Promise<net.Socket> | null = null
const listeners = new Set<(chunk: Uint8Array) => void>()

function bindSocket(sock: net.Socket) {
  sock.on("data", (buf: Buffer) => {
    const chunk = new Uint8Array(buf)
    listeners.forEach((listener) => listener(chunk))
  })
  sock.on("close", () => {
    if (socket === sock) socket = null
  })
  sock.on("error", () => {
    if (socket === sock) {
      try {
        sock.destroy()
      } catch {
        // ignore
      }
      socket = null
    }
  })
}

export function subscribeSitl(listener: (chunk: Uint8Array) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function getSitlSocket(): Promise<net.Socket> {
  if (socket && !socket.destroyed) return socket
  if (connecting) return connecting

  connecting = new Promise((resolve, reject) => {
    const sock = net.connect({ host: HOST, port: PORT })
    const onReady = () => {
      sock.off("error", onError)
      socket = sock
      connecting = null
      bindSocket(sock)
      resolve(sock)
    }
    const onError = (error: Error) => {
      sock.off("connect", onReady)
      connecting = null
      reject(error)
    }
    sock.once("connect", onReady)
    sock.once("error", onError)
  })

  return connecting
}

export async function writeSitl(data: Uint8Array): Promise<void> {
  const sock = await getSitlSocket()
  await new Promise<void>((resolve, reject) => {
    sock.write(data, (error) => {
      if (error) reject(error)
      else resolve()
    })
  })
}

export function sitlTarget() {
  return { host: HOST, port: PORT }
}

export function sitlConnected() {
  return Boolean(socket && !socket.destroyed)
}
