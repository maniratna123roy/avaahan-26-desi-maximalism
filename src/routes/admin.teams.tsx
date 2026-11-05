import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Search, Pencil, Trash2, Eye, X } from "lucide-react";
import { commit, deleteTeamFromBackend, getState, useAppState } from "@/lib/store";
import { assignmentByTeam, deleteTeam, editTeam, registrationState, setRegistrationOpen, sortedTeams } from "@/lib/logic";
import { exportRegistrationCsv } from "@/lib/export";
import { ConfirmDialog, PageHeader, fmt } from "@/components/admin/AdminUI";
import { TeamForm, inputCls } from "@/components/registration/TeamForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Team } from "@/types";

export const Route = createFileRoute("/admin/teams")({
  head: () => ({ meta: [{ title: "Teams · Avaahan Ideathon" }, { name: "description", content: "Manage registered teams for Avaahan Ideathon." }, { property: "og:title", content: "Teams · Avaahan Ideathon" }, { property: "og:description", content: "Manage registered teams for Avaahan Ideathon." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: TeamsPage,
});

type Filter = "all" | "assigned" | "unassigned" | `dom:${string}`;

function TeamsPage() {
  const app = useAppState();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<Team | null>(null);
  const [edit, setEdit] = useState<Team | null>(null);
  const [del, setDel] = useState<Team | null>(null);
  const asg = assignmentByTeam(app);
  const domName = new Map(app.domains.map((d) => [d.id, d.name]));
  const reg = registrationState(app);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sortedTeams(app).filter((t) => {
      const a = asg.get(t.id);
      if (filter === "assigned" && !a) return false;
      if (filter === "unassigned" && a) return false;
      if (filter.startsWith("dom:") && a?.domainId !== filter.slice(4)) return false;
      if (!needle) return true;
      return [t.name, t.registrationId, ...t.members.flatMap((m) => [m.name, m.email])].some((v) => v.toLowerCase().includes(needle));
    });
  }, [app, q, filter, asg]);

  const toggleReg = () => {
    const r = commit(setRegistrationOpen(getState(), !app.settings.registrationOpen));
    if (!r.ok) toast.error(r.error);
    else toast.success(`Registration ${!app.settings.registrationOpen ? "opened" : "closed"}.`);
  };

  return (
    <div>
      <PageHeader kicker={`${app.teams.length} / ${app.config.registrationCapacity} registered · ${reg}`} title="Teams">
        <Button variant={app.settings.registrationOpen ? "ink" : "secondary"} onClick={toggleReg}>
          {app.settings.registrationOpen ? "Close registration" : "Open registration"}
        </Button>
        <Button variant="outline" onClick={() => exportRegistrationCsv(app)} disabled={!app.teams.length}>Export CSV</Button>
      </PageHeader>
      {reg === "full" && <p className="brut-sm mb-6 bg-pink px-4 py-2 text-sm font-bold text-cream">Capacity reached — registration is full.</p>}

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" />
          <input className={inputCls() + " pl-9"} placeholder="Search team, reg ID, member name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search teams" />
        </div>
        <select className={inputCls() + " md:w-56"} value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Filter teams">
          <option value="all">All teams</option>
          <option value="assigned">Assigned</option>
          <option value="unassigned">Unassigned</option>
          {[...app.domains].sort((a, b) => a.order - b.order).map((d) => <option key={d.id} value={`dom:${d.id}`}>Domain: {d.name}</option>)}
        </select>
        {(q || filter !== "all") && <Button variant="outline" onClick={() => { setQ(""); setFilter("all"); }}><X /> Clear</Button>}
      </div>
      <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">{rows.length} result{rows.length === 1 ? "" : "s"}</p>

      <div className="brut overflow-x-auto bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-ink text-left text-xs uppercase tracking-wider text-cream">
            <tr>{["Reg ID", "Team", "Leader", "Size", "Registered", "Status", "Domain", ""].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">{app.teams.length ? "No teams match." : "No teams have registered yet."}</td></tr>}
            {rows.map((t) => {
              const a = asg.get(t.id);
              return (
                <tr key={t.id} className="border-t-2 border-ink/15 hover:bg-muted/50">
                  <td className="px-3 py-2 font-mono text-xs">{t.registrationId}</td>
                  <td className="px-3 py-2 font-bold">{t.name}</td>
                  <td className="px-3 py-2">{t.members[0]?.name}</td>
                  <td className="px-3 py-2 font-mono">{t.members.length}</td>
                  <td className="px-3 py-2 text-xs">{fmt(t.createdAt)}</td>
                  <td className="px-3 py-2"><span className={"border-2 border-ink px-1.5 text-[11px] font-bold uppercase " + (a ? "bg-success text-cream" : "bg-card")}>{a ? "Assigned" : "Unassigned"}</span></td>
                  <td className="px-3 py-2">{a ? domName.get(a.domainId) : "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" aria-label={`View ${t.name}`} onClick={() => setView(t)}><Eye /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Edit ${t.name}`} onClick={() => setEdit(t)}><Pencil /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Delete ${t.name}`} onClick={() => setDel(t)}><Trash2 /></Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={!!view} onOpenChange={(v) => !v && setView(null)}>
        <DialogContent className="brut-lg max-h-[90vh] overflow-y-auto rounded-none border-ink bg-cream">
          {view && (() => {
            const a = asg.get(view.id);
            return (
              <>
                <DialogHeader><DialogTitle className="font-hero text-4xl">{view.name}</DialogTitle></DialogHeader>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs font-bold uppercase text-muted-foreground">Reg ID</dt><dd className="font-mono">{view.registrationId}</dd></div>
                  <div><dt className="text-xs font-bold uppercase text-muted-foreground">Leader phone</dt><dd className="font-mono">{view.leaderPhone}</dd></div>
                  <div><dt className="text-xs font-bold uppercase text-muted-foreground">Registered</dt><dd>{fmt(view.createdAt)}</dd></div>
                  <div><dt className="text-xs font-bold uppercase text-muted-foreground">Last updated</dt><dd>{fmt(view.updatedAt)}</dd></div>
                  <div><dt className="text-xs font-bold uppercase text-muted-foreground">Domain</dt><dd>{a ? domName.get(a.domainId) : "Unassigned"}</dd></div>
                  <div><dt className="text-xs font-bold uppercase text-muted-foreground">Assigned at</dt><dd>{a ? fmt(a.confirmedAt) : "—"}</dd></div>
                </dl>
                <ol className="mt-2 space-y-2">
                  {view.members.map((m, i) => (
                    <li key={m.id} className="border-2 border-ink bg-card px-3 py-2 text-sm">
                      <b>{m.name}</b> {m.isLeader && <span className="ml-1 bg-primary px-1 text-[10px] font-bold uppercase text-primary-foreground">Leader</span>}
                      <span className="block text-xs text-muted-foreground">#{i + 1} · {m.email}</span>
                    </li>
                  ))}
                </ol>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)}>
        <DialogContent className="brut-lg max-h-[90vh] overflow-y-auto rounded-none border-ink bg-cream sm:max-w-2xl">
          <DialogHeader><DialogTitle className="font-hero text-4xl">Edit {edit?.name}</DialogTitle></DialogHeader>
          {edit && (
            <TeamForm
              compact
              initial={{ teamName: edit.name, leaderPhone: edit.leaderPhone, members: edit.members.map((m) => ({ name: m.name, email: m.email })) }}
              minSize={app.config.minTeamSize}
              maxSize={app.config.maxTeamSize}
              submitLabel="Save changes"
              onSubmit={async (input) => {
                const res = editTeam(getState(), edit.id, input);
                if (!res.ok) return { error: res.error, fieldErrors: res.fieldErrors };
                const s = commit(res.state);
                if (!s.ok) return { error: s.error };
                toast.success("Team updated.");
                setEdit(null);
                return undefined;
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        title={`Delete ${del?.name ?? ""}?`}
        confirmLabel="Delete team"
        typeToConfirm={del && asg.get(del.id) ? "DELETE" : undefined}
        description={
          del && asg.get(del.id) ? (
            <>
              <p><b>This team is assigned to {domName.get(asg.get(del.id)?.domainId ?? "")}.</b></p>
              <p>Deleting it will revoke that assignment (kept in history as revoked) and free one slot in the domain. You can then draw a replacement team for that domain from the Live Lottery.</p>
              <p>This cannot be undone. Export a backup first if unsure.</p>
            </>
          ) : (
            <p>The registration and all member details will be permanently removed. This cannot be undone.</p>
          )
        }
        onConfirm={async () => {
          if (!del) return;
          // Delete from Supabase backend
          await deleteTeamFromBackend(del.id);
          // Delete from local store
          const r = deleteTeam(getState(), del.id);
          if (!r.ok) { toast.error(r.error); return; }
          const s = commit(r.value);
          if (!s.ok) { toast.error(s.error); return; }
          toast.success("Team deleted.");
          setDel(null);
        }}
      />
    </div>
  );
}
