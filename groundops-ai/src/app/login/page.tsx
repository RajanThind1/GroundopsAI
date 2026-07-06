"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PlaneTakeoff, ShieldCheck, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabaseBrowser, supabaseConfigured } from "@/lib/auth/supabase";
import { ROLE_LABEL, SESSION_COOKIE, type Session } from "@/lib/auth/roles";
import type { RoleName } from "@/lib/data/types";

const credentialsSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type Credentials = z.infer<typeof credentialsSchema>;

const DEMO_ROLES: { role: RoleName; name: string; blurb: string }[] = [
  { role: "ADMIN", name: "Dana Reyes", blurb: "Full platform control, user management, exports" },
  { role: "OPERATIONS_MANAGER", name: "Marcus Chen", blurb: "OCC lead — gates, alerts, PDF reports" },
  { role: "GROUND_SUPERVISOR", name: "Priya Nair", blurb: "Ramp-side — task control, alert acknowledgment" },
  { role: "GROUND_CREW", name: "Leo Alvarez", blurb: "Task view and updates for assigned flights" },
  { role: "VIEWER", name: "Sam Whitfield", blurb: "Read-only dashboards and analytics" },
];

function setSessionCookie(session: Session) {
  document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(session))}; path=/; max-age=${60 * 60 * 12}; samesite=lax`;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/dashboard";
  const [pendingRole, setPendingRole] = useState<RoleName | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const supabaseMode = supabaseConfigured();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>({ resolver: zodResolver(credentialsSchema) });

  const signInDemo = (role: RoleName, name: string) => {
    setPendingRole(role);
    setSessionCookie({ name, email: `${role.toLowerCase()}@groundops.demo`, role });
    router.push(next);
  };

  const signInSupabase = handleSubmit(async ({ email, password }) => {
    setAuthError(null);
    const supabase = supabaseBrowser();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      setAuthError(error?.message ?? "Sign-in failed. Check your credentials.");
      return;
    }
    const role = ((data.user.app_metadata?.role as RoleName) ?? "VIEWER") as RoleName;
    setSessionCookie({
      name: (data.user.user_metadata?.name as string) ?? data.user.email ?? "Operator",
      email: data.user.email ?? "",
      role: role in ROLE_LABEL ? role : "VIEWER",
    });
    router.push(next);
  });

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-ops-950 bg-grid-faint px-4 py-10 [background-size:32px_32px]">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-status-info/15 text-status-info">
            <PlaneTakeoff className="h-5 w-5" />
          </span>
          <span className="font-display text-xl font-semibold uppercase tracking-wider text-white">
            GroundOps <span className="text-status-info">AI</span>
          </span>
        </Link>

        <div className="glass p-6">
          <h1 className="font-display text-lg font-semibold uppercase tracking-wide text-white">Operations sign-in</h1>
          <p className="mt-1 font-mono text-xs text-slate-500">
            {supabaseMode
              ? "Authenticate with your Supabase credentials."
              : "Demo mode — pick a role to enter the operations center. Permissions are enforced per role."}
          </p>

          {supabaseMode ? (
            <form onSubmit={signInSupabase} className="mt-5 space-y-3" noValidate>
              <div>
                <label htmlFor="email" className="eyebrow mb-1 block">
                  Email
                </label>
                <Input id="email" type="email" autoComplete="email" placeholder="ops@yourairport.com" {...register("email")} />
                {errors.email && <p className="mt-1 text-xs text-status-critical">{errors.email.message}</p>}
              </div>
              <div>
                <label htmlFor="password" className="eyebrow mb-1 block">
                  Password
                </label>
                <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••" {...register("password")} />
                {errors.password && <p className="mt-1 text-xs text-status-critical">{errors.password.message}</p>}
              </div>
              {authError && (
                <p className="rounded-md border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-xs text-status-critical">
                  {authError}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Sign in
              </Button>
            </form>
          ) : (
            <ul className="mt-5 space-y-2">
              {DEMO_ROLES.map(({ role, name, blurb }) => (
                <li key={role}>
                  <button
                    onClick={() => signInDemo(role, name)}
                    disabled={pendingRole !== null}
                    className="group flex w-full items-center justify-between gap-3 rounded-md border border-ops-line bg-ops-850/60 px-3 py-2.5 text-left transition-colors hover:border-status-info/50 hover:bg-ops-800 disabled:opacity-60"
                  >
                    <span>
                      <span className="block text-sm font-medium text-slate-100">{ROLE_LABEL[role]}</span>
                      <span className="block font-mono text-[11px] text-slate-500">
                        {name} · {blurb}
                      </span>
                    </span>
                    {pendingRole === role ? (
                      <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-status-info" />
                    ) : (
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500 group-hover:text-status-info">
                        Enter →
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-4 text-center font-mono text-[11px] text-slate-600">
          {supabaseMode
            ? "Roles are read from the Supabase user's app_metadata.role claim."
            : "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable production auth."}
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
