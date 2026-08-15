import type { CSSProperties, PointerEventHandler, ReactNode } from "react"
import type { ResizeEdge } from "@/components/dashboard/panel-layout"
import { cn } from "@/lib/utils"

export function DashPanel({
  title,
  children,
  className,
  bodyClassName,
  style,
  panelId,
  dragging,
  dropTarget,
  resizing,
  onDragHandlePointerDown,
  onResizePointerDown,
}: {
  title: string
  children: ReactNode
  className?: string
  bodyClassName?: string
  style?: CSSProperties
  panelId?: string
  dragging?: boolean
  dropTarget?: boolean
  resizing?: boolean
  onDragHandlePointerDown?: PointerEventHandler<HTMLDivElement>
  onResizePointerDown?: (edge: ResizeEdge) => PointerEventHandler<HTMLDivElement>
}) {
  return (
    <section
      data-dash-panel={panelId}
      style={style}
      className={cn(
        "relative flex min-h-0 overflow-hidden rounded-lg border border-white/8 bg-[#10141c]",
        dragging && "opacity-45",
        (dropTarget || resizing) && "ring-2 ring-sky-400/80",
        className
      )}
    >
      <div
        className={cn(
          "group flex w-7 shrink-0 touch-none items-center justify-center border-r border-white/8 bg-black/25 select-none",
          onDragHandlePointerDown &&
            "cursor-grab hover:bg-black/40 active:cursor-grabbing"
        )}
        title={onDragHandlePointerDown ? "Drag to move" : undefined}
        onPointerDown={onDragHandlePointerDown}
      >
        <span className="rotate-180 text-[10px] font-medium tracking-[0.2em] text-white/45 uppercase group-hover:text-white/70 [writing-mode:vertical-rl]">
          {title}
        </span>
      </div>
      <div className={cn("relative min-h-0 min-w-0 flex-1", bodyClassName)}>
        {children}
      </div>
      {onResizePointerDown && (
        <>
          <div
            className="absolute inset-y-1 right-0 z-10 hidden w-1.5 cursor-ew-resize hover:bg-sky-400/35 xl:block"
            title="Resize width"
            onPointerDown={onResizePointerDown("e")}
          />
          <div
            className="absolute inset-x-1 bottom-0 z-10 hidden h-1.5 cursor-ns-resize hover:bg-sky-400/35 xl:block"
            title="Resize height"
            onPointerDown={onResizePointerDown("s")}
          />
          <div
            className="absolute right-0 bottom-0 z-20 hidden size-3.5 cursor-nwse-resize xl:block"
            title="Resize"
            onPointerDown={onResizePointerDown("se")}
          >
            <span className="absolute right-1 bottom-1 h-2 w-2 border-r border-b border-white/35" />
          </div>
        </>
      )}
    </section>
  )
}
