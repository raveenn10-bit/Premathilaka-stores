"use client";
import { useState } from "react";
import { DataTable, Page, useDebounced, type Any } from "@/components/app/kit";
import { Empty, Input } from "@/components/ui";
import { useApi, when } from "@/lib/client";
export default function Audit() {
  const [q, setQ] = useState(""), d = useDebounced(q.trim()), { data, loading, error } = useApi<Any[]>(`/audit?q=${encodeURIComponent(d)}`);
  return <Page title="Audit trail" intro="Entries cannot be edited or deleted. The latest 200 are shown."><Input type="search" aria-label="Search the audit trail" placeholder="Person, action or record" className="mb-4 max-w-md" value={q} onChange={(e) => setQ(e.target.value)} /><DataTable rows={data} loading={loading} error={error} name="Audit trail" empty={<Empty title="No matching entries" />} cols={[{ key: "at", label: "Time", render: (r) => <span className="whitespace-nowrap">{when(r.at)}</span>, value: (r) => when(r.at) }, { key: "user_name", label: "Person" }, { key: "action", label: "Action" }, { key: "branch_name", label: "Branch" }, { key: "detail", label: "Details", render: (r) => <span className="block max-w-lg break-words text-sm text-soft">{r.detail ?? "—"}</span> }, { key: "ip", label: "Network" }]} /></Page>;
}
