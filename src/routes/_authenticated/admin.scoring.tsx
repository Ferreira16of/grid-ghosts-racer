import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/scoring")({ component: AdminScoring });

function AdminScoring() {
  const { data, refetch } = useQuery({
    queryKey: ["scoring-config"],
    queryFn: async () => (await sb.from("scoring_config").select("*").eq("id", 1).maybeSingle()).data,
  });
  const [txt, setTxt] = useState("");
  useEffect(() => { if (data) setTxt(JSON.stringify(data.config, null, 2)); }, [data]);

  async function save() {
    try {
      const parsed = JSON.parse(txt);
      const { error } = await sb.from("scoring_config").update({ config: parsed }).eq("id", 1);
      if (error) throw error;
      toast.success("Config salva");
      refetch();
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold">Configuração de pontuação</h1>
      <p className="text-sm text-muted-foreground">Edite o JSON. Aplica em todas as próximas pontuações.</p>
      <textarea value={txt} onChange={e => setTxt(e.target.value)} rows={28} className="w-full rounded-md border border-input bg-background p-3 text-xs font-mono" />
      <button onClick={save} className="rounded-md bg-primary px-4 py-2 font-bold text-primary-foreground">Salvar</button>
    </div>
  );
}
