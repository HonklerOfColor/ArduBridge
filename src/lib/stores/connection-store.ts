"use client"

import { toast } from "sonner"
import { create } from "zustand"
import {
  AUTO_BAUD,
  BAUD_STORAGE_KEY,
  BAUDRATES,
  DEFAULT_BAUD,
} from "@/lib/constants"
import {
  detectBaudRate,
  loadLastBaud,
  saveLastBaud,
} from "@/lib/serial/baud"
import { formatPortLabel } from "@/lib/format"
import {
  appendRxPreview,
  isWebSerialSupported,
  serialManager,
} from "@/lib/serial/manager"
import type {
  ConnectionStatus,
  SerialPortSummary,
} from "@/lib/serial/types"
import {
  ingestMavlink,
  startMavlinkSession,
  stopMavlinkSession,
} from "@/lib/mavlink/session"
import { useTelemetryStore } from "@/lib/stores/telemetry-store"

type ConnectionState = {
  status: ConnectionStatus
  supported: boolean
  baudRate: number
  detectedBaud: number | null
  portLabel: string | null
  error: string | null
  bytesReceived: number
  bytesSent: number
  lastRxAt: number | null
  rxPreview: Uint8Array
  messagesDecoded: number
  packetsSent: number
  crcErrors: number
  lostPackets: number
  authorizedPorts: SerialPortSummary[]
  setBaudRate: (baudRate: number) => void
  refreshAuthorizedPorts: () => Promise<void>
  connectWithPort: (port: SerialPort) => Promise<void>
  connectAuthorized: (index: number) => Promise<void>
  connectSitl: () => Promise<void>
  disconnect: () => Promise<void>
}

let dataUnsubscribe: (() => void) | null = null
let writeUnsubscribe: (() => void) | null = null
let disconnectUnsubscribe: (() => void) | null = null

function bindManagerListeners(
  set: (
    partial:
      | Partial<ConnectionState>
      | ((state: ConnectionState) => Partial<ConnectionState>)
  ) => void
) {
  dataUnsubscribe?.()
  writeUnsubscribe?.()
  disconnectUnsubscribe?.()

  dataUnsubscribe = serialManager.onData((chunk) => {
    const decoded = ingestMavlink(chunk)
    set((state) => ({
      bytesReceived: state.bytesReceived + chunk.byteLength,
      lastRxAt: Date.now(),
      rxPreview: appendRxPreview(state.rxPreview, chunk),
      messagesDecoded: state.messagesDecoded + decoded.messages,
      crcErrors: state.crcErrors + decoded.crcErrors,
      lostPackets: state.lostPackets + decoded.lostPackets,
    }))
  })

  writeUnsubscribe = serialManager.onWrite((bytes) => {
    set((state) => ({
      bytesSent: state.bytesSent + bytes,
      packetsSent: state.packetsSent + 1,
    }))
  })

  disconnectUnsubscribe = serialManager.onDisconnected(() => {
    stopMavlinkSession()
    useTelemetryStore.getState().stopDemo()
    set({
      status: "disconnected",
      portLabel: null,
      detectedBaud: null,
      error: "Flight controller disconnected.",
    })
    toast.warning("Serial link lost")
  })
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  status: "disconnected",
  supported: false,
  baudRate: DEFAULT_BAUD,
  detectedBaud: null,
  portLabel: null,
  error: null,
  bytesReceived: 0,
  bytesSent: 0,
  lastRxAt: null,
  rxPreview: new Uint8Array(),
  messagesDecoded: 0,
  packetsSent: 0,
  crcErrors: 0,
  lostPackets: 0,
  authorizedPorts: [],

  setBaudRate: (baudRate) => {
    set({ baudRate })
    if (typeof window !== "undefined") {
      window.localStorage.setItem(BAUD_STORAGE_KEY, String(baudRate))
    }
  },

  refreshAuthorizedPorts: async () => {
    const supported = isWebSerialSupported()
    const authorizedPorts = supported
      ? await serialManager.listAuthorizedPorts()
      : []
    const stored =
      typeof window === "undefined"
        ? DEFAULT_BAUD
        : Number(window.localStorage.getItem(BAUD_STORAGE_KEY))
    const baudRate =
      stored === AUTO_BAUD ||
      BAUDRATES.includes(stored as (typeof BAUDRATES)[number])
        ? stored
        : DEFAULT_BAUD
    set({ supported, authorizedPorts, baudRate })
  },

  connectWithPort: async (port) => {
    set({ status: "connecting", error: null, detectedBaud: null })
    try {
      const selected = get().baudRate
      const baud =
        selected === AUTO_BAUD
          ? await detectBaudRate(port, loadLastBaud())
          : selected
      await serialManager.connect(port, baud)
      bindManagerListeners(set)
      useTelemetryStore.getState().stopDemo()
      saveLastBaud(baud)
      set({
        status: "connected",
        detectedBaud: baud,
        portLabel: formatPortLabel(port.getInfo()),
        bytesReceived: 0,
        bytesSent: 0,
        lastRxAt: null,
        rxPreview: new Uint8Array(),
        messagesDecoded: 0,
        packetsSent: 0,
        crcErrors: 0,
        lostPackets: 0,
      })
      await startMavlinkSession()
      await get().refreshAuthorizedPorts()
      toast.success(
        selected === AUTO_BAUD
          ? `Connected · ${baud.toLocaleString("en-US")} baud`
          : "Connected to flight controller"
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not open the serial port."
      set({ status: "disconnected", error: message })
      toast.error(message)
    }
  },

  connectSitl: async () => {
    set({ status: "connecting", error: null, detectedBaud: null })
    try {
      await serialManager.connectSitl()
      bindManagerListeners(set)
      useTelemetryStore.getState().stopDemo()
      set({
        status: "connected",
        detectedBaud: null,
        portLabel: "SITL ArduCopter",
        bytesReceived: 0,
        bytesSent: 0,
        lastRxAt: null,
        rxPreview: new Uint8Array(),
        messagesDecoded: 0,
        packetsSent: 0,
        crcErrors: 0,
        lostPackets: 0,
      })
      await startMavlinkSession()
      toast.success("Connected to SITL ArduCopter")
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not connect to SITL."
      set({ status: "disconnected", error: message })
      toast.error(message)
    }
  },

  connectAuthorized: async (index) => {
    if (!isWebSerialSupported()) return
    set({ status: "connecting", error: null })
    try {
      const ports = await navigator.serial.getPorts()
      const port = ports[index]
      if (!port) throw new Error("Saved port is no longer available.")
      await get().connectWithPort(port)
      return
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not open the serial port."
      set({ status: "disconnected", error: message })
      toast.error(message)
    }
  },

  disconnect: async () => {
    stopMavlinkSession()
    await serialManager.disconnect()
    dataUnsubscribe?.()
    writeUnsubscribe?.()
    disconnectUnsubscribe?.()
    dataUnsubscribe = null
    writeUnsubscribe = null
    disconnectUnsubscribe = null
    useTelemetryStore.getState().stopDemo()
    set({
      status: "disconnected",
      portLabel: null,
      detectedBaud: null,
      error: null,
    })
    toast.message("Disconnected")
  },
}))
