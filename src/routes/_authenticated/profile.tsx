import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { sb } from "@/lib/sb";
import { useAuth, useMyProfile } from "@/lib/auth";
import { fmtMoney } from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Perfil" }] }),
  component: Profile,
});

function Profile() {
  const { userId } = useAuth();
  const { data: profile, refetch } = useMyProfile(userId);
  const [displayName, setDisplayName] = useState("");
  useEffect(() => { if (profile) setDisplayName(profile.display_name ?? ""); }, [profile]);

  async function save() {
    const { error } = await sb.from("profiles").update({ display_name: displayName }).eq("id", userId!);
    if (error) toast.error(error.message); else { toast.success("Salvo"); refetch(); }
  }
  if (!profile) return null;
  return (
    <div className="max-w-xl space-y-5">
      <h1 className="font-display text-3xl font-bold">Perfil</h1>
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div>
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Handle</label>
          <div className="font-mono font-bold text-lg">@{profile.handle}</div>
        </div>
        <div>
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Display name</label>
          <input value={displayName} onChange={e => setDisplayName(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-3 gap-3 pt-2">
          <Stat label="Budget" value={fmtMoney(profile.budget_current)} />
          <Stat label="Inicial" value={fmtMoney(profile.budget_initial)} />
          <Stat label="Pontos" value={String(profile.total_points)} />
        </div>
        <button onClick={save} className="w-full rounded-md bg-primary py-2 font-bold text-primary-foreground">Salvar</button>
      </div>
    </div>
  );
}
function Stat({ label, value }: any) {
  return <div className="rounded border border-border p-2"><div className="text-[10px] text-muted-foreground uppercase">{label}</div><div className="font-bold">{value}</div></div>;
}
