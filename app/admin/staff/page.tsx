"use client";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { api, DataTable, FormDialog, Page, type Any } from "@/components/app/kit";
import { useSession } from "@/components/app/session";
import { Badge, Button } from "@/components/ui";
import { useApi, when } from "@/lib/client";
export default function Staff() {
  const s = useSession(), { data, loading, error, reload } = useApi("/staff"), [e, setE] = useState<Any | null>(null), roles = (data?.roles ?? []).filter((r: Any) => r.rank <= s.user.rank), full = (v: Any) => ["owner", "super_admin"].includes(v.role_id);
  return <Page title="Staff" intro="Give each person their own sign-in. They can only see the branches you choose." actions={<Button onClick={() => setE({ is_active: 1, branches: [] })}><UserPlus className="size-4" />Add staff</Button>}><DataTable rows={data?.users ?? null} loading={loading} error={error} onRow={setE} cols={[{ key: "name", label: "Name" }, { key: "username", label: "Username" }, { key: "role_name", label: "Role" }, { key: "b", label: "Branches", render: (u) => (full(u) ? "All" : u.branches.map((b: string) => s.branches.find((x) => x.id === b)?.name).join(", ") || "None") }, { key: "last_login_at", label: "Last sign-in", render: (u) => (u.last_login_at ? when(u.last_login_at) : "Never") }, { key: "is_active", label: "Status", render: (u) => (u.is_active ? <Badge tone="good">Active</Badge> : <Badge>Off</Badge>) }]} />
    {e && <FormDialog title={e.id ? e.name : "Add staff"} data={e} onClose={() => setE(null)} fields={[{ name: "name", label: "Name", required: true }, { name: "username", label: "Username", required: true }, { name: "role_id", label: "Role", kind: "select", required: true, options: roles.map((r: Any) => [r.id, r.name]) }, { name: "password", label: e.id ? "New temporary password" : "Temporary password", kind: "password", required: !e.id, hint: "At least 10 characters. They must change it at first sign-in." }, { name: "branches", label: "Branches", kind: "multi", options: s.branches.map((b) => [b.id, b.name]), show: (v) => !full(v) }, { name: "is_active", label: "Can sign in", kind: "switch" }]} onSubmit={async (v) => { await api(e.id ? `/staff/${e.id}` : "/staff", { method: e.id ? "PATCH" : "POST", body: { ...v, branches: v.branches ?? [] } }); await reload(); }} />}</Page>;
}
