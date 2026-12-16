"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"

const labels = { all: "Both stores", handloomer: "Handloomer", linen: "House of Qalakari" }
export type ReportStore = keyof typeof labels
export function storeName(id: string) {
  return Object.hasOwn(labels, id) ? labels[id as ReportStore] : "Unassigned"
}
const Store = createContext<ReportStore>("all")
export const useReportStore = () => useContext(Store)

export function ReportStoreScope({ children }: { children: ReactNode }) {
  const [id, setId] = useState<ReportStore>("all")
  const path = usePathname()
  const visible = /^\/admin\/(dashboard|orders|customers|reviews|enquiries)\/?$/.test(path)
  return (
    <>
      {visible && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <div className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Report store">
            {(Object.keys(labels) as ReportStore[]).map(key => (
              <button type="button" key={key} aria-pressed={key === id} onClick={() => setId(key)}
                className={"rounded-md px-3 py-2 text-sm font-medium " +
                  (key === id ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {labels[key]}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">Shared inventory and pickup</span>
        </div>
      )}
      <Store.Provider key={id} value={id}>{children}</Store.Provider>
    </>
  )
}
