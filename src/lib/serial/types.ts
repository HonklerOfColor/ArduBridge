export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error"

export type SerialPortSummary = {
  id: string
  label: string
  info: SerialPortInfo
}

export type SerialStats = {
  bytesReceived: number
  bytesSent: number
  lastRxAt: number | null
}
