import type { LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export function ComingSoon({
  title,
  description,
  icon: Icon,
  items,
}: {
  title: string
  description: string
  icon: LucideIcon
  items: string[]
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-4 md:p-8">
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
              {title}
            </h1>
            <Badge variant="secondary">Next</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>

      <Card className="bg-card/80">
        <CardHeader>
          <CardTitle className="text-sm">Planned for this module</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 text-sm text-muted-foreground">
            {items.map((item) => (
              <li
                key={item}
                className="rounded-lg border border-border bg-muted/20 px-3 py-2"
              >
                {item}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
