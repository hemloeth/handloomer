"use client"

import { useEffect, useState } from "react"
import { apiGet } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { storeName, useReportStore } from "../report-store"

type Enquiry = {
  _id: string
  storeId: string
  name: string
  email: string
  phone?: string
  message: string
  createdAt: string
  status: string
}

export default function EnquiriesPage() {
  const store = useReportStore()
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<{ messages: Enquiry[], pages: number, total: number }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    setResult(undefined)
    setFailed(false)
    apiGet(`/api/contact/admin?storeId=${store}&page=${page}&limit=20`).then(data => {
      if (!current) return
      if (!data.success || data.storeId !== store) throw Error("Unexpected inbox")
      setResult({ messages: data.messages, pages: data.pagination.totalPages, total: data.pagination.totalCount })
    }).catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [store, page, reload])

  return <section className="space-y-5">
    <h1 className="text-2xl font-semibold">Enquiries {result && <span className="text-muted-foreground">({result.total})</span>}</h1>
    {failed ? <p role="alert">Unable to load enquiries. <Button variant="outline" onClick={() => setReload(n => n + 1)}>Try again</Button></p>
      : !result ? <p role="status">Loading enquiries…</p> : result.messages.length === 0 ? <p>No enquiries yet.</p>
      : result.messages.map(m => <article key={m._id} className="rounded-lg border bg-card p-5 space-y-3 break-words">
        <header className="flex justify-between flex-wrap gap-2 text-sm">
          <strong>{storeName(m.storeId)}</strong>
          <time dateTime={m.createdAt} className="text-muted-foreground">{new Date(m.createdAt).toLocaleString("en-IN", {timeZone:"Asia/Kolkata"})} IST</time>
        </header>
        <p className="font-medium">{m.name} · <a className="underline" href={"mailto:" + m.email}>{m.email}</a> {m.phone}</p>
        <p className="whitespace-pre-wrap text-sm">{m.message}</p>
      </article>)}
    {result && result.pages > 1 && <div className="flex items-center gap-3">
      <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span>{page} / {result.pages}</span>
      <Button variant="outline" disabled={page >= result.pages} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
  </section>
}
