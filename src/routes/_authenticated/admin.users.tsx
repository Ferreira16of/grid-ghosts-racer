import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sb } from "@/lib/sb";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/users")({ component: AdminUsers });

function AdminUsers() {
  const qc = useQueryClient();
  const { data: users } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => (await sb.from("profiles").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: roles } = useQuery({
    queryKey: ["admin-user-roles"],
    queryFn: async () => (await sb.from("user_roles").select("*")).data ?? [],
  });

  const roleMap = new Map<string, string[]>();
  roles?.forEach(r => { const a = roleMap.get(r.user_id) ?? []; a.push(r.role); roleMap.set(r.user_id, a); });

  async function toggleAdmin(uid: string, isAdmin: boolean) {
    if (isAdmin) {
      const { error } = await sb.from("user_roles").delete().eq("user_id", uid).eq("role", "admin");
      if (error) toast.error(error.message);
    } else {
      const { error } = await sb.from("user_roles").insert({ user_id: uid, role: "admin" });
      if (error) toast.error(error.message);
    }
    qc.invalidateQueries({ queryKey: ["admin-user-roles"] });
  }
  async function setBudget(uid: string, v: number) {
    await sb.from("profiles").update({ budget_current: v }).eq("id", uid);
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  }

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Usuários</h1>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase">
            <tr><th className="p-2 text-left">Handle</th><th className="p-2 text-left">Nome</th><th className="p-2 text-left">Budget</th><th className="p-2 text-left">Pts</th><th className="p-2 text-left">Roles</th><th></th></tr>
          </thead>
          <tbody>
            {users?.map((u: any) => {
              const userRoles = roleMap.get(u.id) ?? [];
              const isA = userRoles.includes("admin");
              return (
                <tr key={u.id} className="border-t border-border">
                  <td className="p-2 font-mono">@{u.handle}</td>
                  <td className="p-2">{u.display_name}</td>
                  <td className="p-2"><input type="number" defaultValue={u.budget_current} onBlur={e => { if (+e.target.value !== u.budget_current) setBudget(u.id, +e.target.value); }} className="w-32 rounded border border-input bg-background px-1.5 py-0.5 text-xs" /></td>
                  <td className="p-2 font-bold">{u.total_points}</td>
                  <td className="p-2">{userRoles.map(r => <span key={r} className={`mr-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${r === "admin" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{r}</span>)}</td>
                  <td className="p-2"><button onClick={() => toggleAdmin(u.id, isA)} className="text-xs underline">{isA ? "remover admin" : "tornar admin"}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
