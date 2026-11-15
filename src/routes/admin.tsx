import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Users,
  Layers,
  Dices,
  History,
  Trophy,
  Download,
  Settings,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import { EVENT_ASSETS } from "@/config/event";
import { toDisplayName } from "@/lib/displayNames";
import { endSession, hasSession, startSession, verifyPasscode } from "@/lib/auth";
import { getLoadMessages, useAppState, useStoreLoaded, obtainAdminToken } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Field, inputCls } from "@/components/registration/TeamForm";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Organiser Console · Ideathon" },
      { name: "description", content: "Private organiser console for the Ideathon." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Organiser Console · Ideathon" },
      { property: "og:description", content: "Private organiser console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminLayout,
});

const NAV_PRELIM = [
  { to: "/admin/teams", label: "Teams & PPT Portal", icon: Users },
  { to: "/admin/lottery", label: "Domain Allocation", icon: Dices },
] as const;

const NAV_FINALE = [
  { to: "/admin/results", label: "Finalist Selection (2/Dom)", icon: Trophy },
] as const;

const NAV_GENERAL = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/domains", label: "Domains", icon: Layers },
  { to: "/admin/exports", label: "Export Centre", icon: Download },
  { to: "/admin/history", label: "History", icon: History },
  { to: "/admin/settings", label: "Settings", icon: Settings },
] as const;

function AdminLayout() {
  const [auth, setAuth] = useState<"checking" | "login" | "in">("checking");
  useEffect(() => {
    setAuth(hasSession() ? "in" : "login");
  }, []);

  useEffect(() => {
    // Get admin token when in admin section
    if (auth === "in") {
      obtainAdminToken();
    }
  }, [auth]);

  if (auth === "checking") return <div className="min-h-screen bg-maroon" />;
  if (auth !== "in") return <Gate onDone={() => setAuth("in")} />;
  return (
    <Shell
      onLogout={() => {
        endSession();
        setAuth("login");
      }}
    />
  );
}

function Shell({ onLogout }: { onLogout: () => void }) {
  const app = useAppState();
  const loaded = useStoreLoaded();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const msgs = loaded ? getLoadMessages() : [];

  return (
    <div className="flex min-h-screen w-full flex-col bg-background lg:flex-row">
      <aside className="border-b-[3px] border-ink bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r-[3px]">
        <div className="flex items-center justify-between gap-3 px-4 py-4 lg:flex-col lg:items-start">
          <div className="flex items-center gap-3">
            <img
              src={EVENT_ASSETS.logo}
              alt={app.config.parentEventName}
              className="h-7 w-auto brightness-0 invert lg:h-8"
            />
          </div>
          <div className="text-right lg:text-left">
            <p className="font-hero text-2xl leading-none text-haldi">{app.config.eventName}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-cream/60">
              Organiser console
            </p>
          </div>
        </div>
        <nav
          aria-label="Admin"
          className="flex gap-1 overflow-x-auto px-2 pb-3 lg:flex-col lg:overflow-visible lg:px-3"
        >
          <div className="hidden lg:block pt-2 pb-1 px-3 text-[11px] font-black tracking-wider uppercase text-haldi/90 border-b border-ink/20 mb-1">
            Section 1 · Preliminary Round
          </div>
          {NAV_PRELIM.map((n) => {
            const active = path.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 border-2 px-3 py-2 text-sm font-bold uppercase tracking-wide transition-colors",
                  active
                    ? "border-ink bg-sidebar-primary text-sidebar-primary-foreground shadow-hard-sm"
                    : "border-transparent hover:bg-sidebar-accent",
                )}
                aria-current={active ? "page" : undefined}
              >
                <n.icon className="size-4" /> {n.label}
              </Link>
            );
          })}

          <div className="hidden lg:block pt-4 pb-1 px-3 text-[11px] font-black tracking-wider uppercase text-haldi/90 border-b border-ink/20 mb-1">
            Section 2 · Finale Round
          </div>
          {NAV_FINALE.map((n) => {
            const active = path.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 border-2 px-3 py-2 text-sm font-bold uppercase tracking-wide transition-colors",
                  active
                    ? "border-ink bg-sidebar-primary text-sidebar-primary-foreground shadow-hard-sm"
                    : "border-transparent hover:bg-sidebar-accent",
                )}
                aria-current={active ? "page" : undefined}
              >
                <n.icon className="size-4" /> {n.label}
              </Link>
            );
          })}

          <div className="hidden lg:block pt-4 pb-1 px-3 text-[11px] font-black tracking-wider uppercase text-muted-foreground/70 border-b border-ink/20 mb-1">
            General & Config
          </div>
          {NAV_GENERAL.map((n) => {
            const active =
              "exact" in n ? path === n.to || path === `${n.to}/` : path.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 border-2 px-3 py-2 text-sm font-bold uppercase tracking-wide transition-colors",
                  active
                    ? "border-ink bg-sidebar-primary text-sidebar-primary-foreground shadow-hard-sm"
                    : "border-transparent hover:bg-sidebar-accent",
                )}
                aria-current={active ? "page" : undefined}
              >
                <n.icon className="size-4" /> {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden px-3 lg:absolute lg:bottom-4 lg:block lg:w-64">
          <Button variant="outline" size="sm" className="w-full" onClick={onLogout}>
            <LogOut /> Lock console
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b-[3px] border-ink bg-haldi px-4 py-2 text-xs font-semibold lg:px-8">
          <p className="flex items-center gap-2">
            <ShieldAlert className="size-4 shrink-0" />
            Data is stored in this browser on this device only — not synced across devices. Clearing
            browser data erases it. Export a backup regularly.
          </p>
          <Button variant="outline" size="sm" className="lg:hidden" onClick={onLogout}>
            <LogOut />
          </Button>
        </div>
        <main className="flex-1 px-4 py-8 lg:px-10">
          {loaded ? <Outlet /> : <p className="text-muted-foreground">Loading data…</p>}
        </main>
      </div>
    </div>
  );
}

function Gate({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(undefined);
    setBusy(true);
    try {
      if (await verifyPasscode(pass)) {
        startSession();
        onDone();
      } else {
        setErr("Incorrect passcode.");
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-maroon pattern-jaali px-4 py-10">
      <form onSubmit={submit} className="brut-lg w-full max-w-md bg-cream p-7">
        <img src={EVENT_ASSETS.logo} alt="" className="h-10 w-auto" />
        <h1 className="font-hero mt-5 text-5xl">Organiser login</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter the organiser passcode to access the admin console.
        </p>
        <div className="mt-6 flex flex-col gap-4">
          <Field id="pass" label="Passcode">
            <input
              id="pass"
              type="password"
              autoFocus
              className={inputCls()}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoComplete="current-password"
            />
          </Field>
          {err && (
            <p role="alert" className="text-sm font-bold text-destructive">
              {err}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Checking…" : "Unlock"}
          </Button>
        </div>
        <p className="mt-6 border-t-2 border-dashed border-ink pt-3 text-[11px] text-muted-foreground">
          This is a local browser gate, not server-side security. Anyone with access to this
          device's browser data could bypass it.
        </p>
      </form>
    </div>
  );
}
