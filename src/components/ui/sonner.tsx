"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      // Bottom right of the screen. On phones it sits above the
      // bottom bar and the till's cart bar. Soft pastel backgrounds per kind (green, red,
      // amber, blue) with dark text, so it reads at a glance without shouting.
      position="bottom-right"
      mobileOffset={{ bottom: 140 }}
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast shadow-lg !border",
          default: "!bg-violet-50 !text-violet-950 !border-violet-200 dark:!bg-violet-950/70 dark:!text-violet-100 dark:!border-violet-800/60",
          success: "!bg-emerald-50 !text-emerald-950 !border-emerald-200 dark:!bg-emerald-950/70 dark:!text-emerald-100 dark:!border-emerald-800/60 [&_[data-icon]]:!text-emerald-600",
          error: "!bg-rose-50 !text-rose-950 !border-rose-200 dark:!bg-rose-950/70 dark:!text-rose-100 dark:!border-rose-800/60 [&_[data-icon]]:!text-rose-600",
          warning: "!bg-amber-50 !text-amber-950 !border-amber-200 dark:!bg-amber-950/70 dark:!text-amber-100 dark:!border-amber-800/60 [&_[data-icon]]:!text-amber-600",
          info: "!bg-sky-50 !text-sky-950 !border-sky-200 dark:!bg-sky-950/70 dark:!text-sky-100 dark:!border-sky-800/60 [&_[data-icon]]:!text-sky-600",
          loading: "!bg-slate-50 !text-slate-900 !border-slate-200 dark:!bg-slate-900/80 dark:!text-slate-100",
          title: "font-semibold",
          description: "!opacity-100 !text-current",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
