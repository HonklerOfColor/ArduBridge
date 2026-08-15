import { FileText } from "lucide-react"
import { ComingSoon } from "@/components/shared/coming-soon"

export default function LogsPage() {
  return (
    <ComingSoon
      title="Log analysis"
      description="Pull DataFlash logs and inspect flights in the browser."
      icon={FileText}
      items={[
        "Log download from the flight controller",
        "Attitude, speed and battery charts",
        "Map replay of the recorded track",
      ]}
    />
  )
}
