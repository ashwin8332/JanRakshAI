"use client"

import type { ReactNode } from "react"
import type { ShowToastFn, ToastOptions } from "@astryxdesign/core/Toast"

/**
 * Module-level toast API backed by Astryx `useToast`.
 *
 * `<ToastBridge />` (mounted once in the root providers) registers the hook's
 * show function here, so any module can call `toast.success("Saved")` without
 * threading a hook through every component.
 */
let show: ShowToastFn | null = null
const queue: ToastOptions[] = []

export function registerToaster(fn: ShowToastFn | null) {
  show = fn
  if (fn) queue.splice(0).forEach((o) => fn(o))
}

function emit(options: ToastOptions) {
  if (show) show(options)
  else queue.push(options)
}

type Opts = Partial<ToastOptions> & { description?: ReactNode }

function make(type: "info" | "error") {
  return (body: ReactNode, opts: Opts = {}) => {
    const { description, ...rest } = opts
    const full = description && typeof body === "string" && typeof description === "string" ? `${body}. ${description}` : body
    emit({ body: full, type, ...rest })
  }
}

export const toast = {
  success: make("info"),
  message: make("info"),
  info: make("info"),
  error: make("error"),
}
