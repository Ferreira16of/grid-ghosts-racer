import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { sb } from "@/lib/sb";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Entrar — F1 Draft League" }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    }).catch(() => undefined);
  }, [navigate]);

  function withTimeout<T>(promise: Promise<T>, label: string) {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error(`${label} demorou demais. Tente novamente.`)), 15000),
      ),
    ]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "login") {
        const { error } = await withTimeout(sb.auth.signInWithPassword({ email, password }), "Login");
        if (error) throw error;
        toast.success("Entrou na pista!");
      } else {
        const { error } = await withTimeout(sb.auth.signUp({
          email, password,
          options: { data: { handle: handle || email.split("@")[0], display_name: handle || email.split("@")[0] } },
        }), "Cadastro");
        if (error) throw error;
        toast.success("Conta criada! Bora correr.");
      }
      navigate({ to: "/dashboard", replace: true });
    } catch (err: any) {
      toast.error(err.message || "Erro");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-background">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2 mb-8">
          <Logo className="h-12 w-12" />
          <span className="font-display text-2xl font-bold">F1 <span className="text-primary">DRAFT</span></span>
        </Link>
        <div className="rounded-xl border border-border bg-card p-6 shadow-xl">
          <div className="flex gap-2 mb-6">
            <button onClick={() => setMode("login")} className={`flex-1 rounded-md py-2 text-sm font-semibold ${mode === "login" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>Entrar</button>
            <button onClick={() => setMode("signup")} className={`flex-1 rounded-md py-2 text-sm font-semibold ${mode === "signup" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>Criar conta</button>
          </div>
          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <div>
                <label className="text-xs uppercase tracking-wider text-muted-foreground">Handle</label>
                <input value={handle} onChange={e => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="seu_nick" className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
              </div>
            )}
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Email</label>
              <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-muted-foreground">Senha</label>
              <input type="password" required minLength={6} value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
            </div>
            <button disabled={loading} className="w-full rounded-md bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {loading ? "..." : (mode === "login" ? "ENTRAR" : "CRIAR CONTA")}
            </button>
          </form>
          <p className="text-xs text-center text-muted-foreground mt-4">
            Admin: thony.ferreira.az@gmail.com
          </p>
        </div>
      </div>
    </div>
  );
}
