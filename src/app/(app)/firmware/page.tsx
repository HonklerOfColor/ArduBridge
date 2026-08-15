import { Cpu } from "lucide-react"
import { ComingSoon } from "@/components/shared/coming-soon"

export default function FirmwarePage() {
  return (
    <ComingSoon
      title="Firmware flash"
      description="Install ArduPlane from the browser."
      icon={Cpu}
      items={[
        "Board detection over Web Serial / WebUSB",
        "Official ArduPilot firmware catalog",
        "DFU and bootloader flashing flow",
      ]}
    />
  )
}
