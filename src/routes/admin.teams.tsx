import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Search,
  Pencil,
  Trash2,
  Eye,
  X,
  FileUp,
  ExternalLink,
  Dices,
  Layers,
  Download,
  CheckCircle,
  Clock,
} from "lucide-react";
import { commit, deleteTeamFromBackend, getState, useAppState } from "@/lib/store";
import {
  assignTeamToDomain,
  assignmentByTeam,
  autoAllocateAllTeams,
  deleteTeam,
  editTeam,
  registrationState,
  setRegistrationOpen,
  sortedTeams,
  updateTeamPpt,
} from "@/lib/logic";
import { exportPreliminaryCsv, exportRegistrationCsv } from "@/lib/export";
import { ConfirmDialog, PageHeader, fmt } from "@/components/admin/AdminUI";
import { TeamForm, inputCls } from "@/components/registration/TeamForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Team } from "@/types";

export const Route = createFileRoute("/admin/teams")({
  head: () => ({
    meta: [
      { title: "Preliminary Teams · Avahaan Ideathon" },
      { name: "description", content: "Preliminary Round Teams and PPT Submissions." },
    ],
  }),
  component: TeamsPage,
});

type Filter = "all" | "assigned" | "unassigned" | "ppt_submitted" | "ppt_pending" | `dom:${string}`;

function TeamsPage() {
  const app = useAppState();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<Team | null>(null);
  const [edit, setEdit] = useState<Team | null>(null);
  const [del, setDel] = useState<Team | null>(null);
  const [pptModalTeam, setPptModalTeam] = useState<Team | null>(null);
  const [pptUrlInput, setPptUrlInput] = useState("");
  const [assignModalTeam, setAssignModalTeam] = useState<Team | null>(null);
  const [selectedDomainId, setSelectedDomainId] = useState("");

  const asg = assignmentByTeam(app);
  const domName = new Map(app.domains.map((d) => [d.id, d.name]));
  const reg = registrationState(app);

  const pptCount = app.teams.filter((t) => !!t.pptLink).length;
  const assignedCount = asg.size;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sortedTeams(app).filter((t) => {
      const a = asg.get(t.id);
      if (filter === "assigned" && !a) return false;
      if (filter === "unassigned" && a) return false;
      if (filter === "ppt_submitted" && !t.pptLink) return false;
      if (filter === "ppt_pending" && t.pptLink) return false;
      if (filter.startsWith("dom:") && a?.domainId !== filter.slice(4)) return false;
      if (!needle) return true;
      return [
        t.name,
        t.registrationId,
        t.pptLink || "",
        ...t.members.flatMap((m) => [m.name, m.email]),
      ].some((v) => v.toLowerCase().includes(needle));
    });
  }, [app, q, filter, asg]);

  const toggleReg = () => {
    const r = commit(setRegistrationOpen(getState(), !app.settings.registrationOpen));
    if (!r.ok) toast.error(r.error);
    else toast.success(`Registration ${!app.settings.registrationOpen ? "opened" : "closed"}.`);
  };

  const handleAutoAllocate = async () => {
    const res = autoAllocateAllTeams(getState());
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const saved = commit(res.value);
    if (!saved.ok) {
      toast.error(saved.error);
      return;
    }

    // Sync allocations to backend database using the shared function (includes registration_id)
    const { syncAllAssignmentsToBackend, syncAssignmentsFromBackend } = await import("@/lib/store");
    const syncResult = await syncAllAssignmentsToBackend(res.value.assignments);

    if (!syncResult.success) {
      toast.error(`Failed to sync to database: ${syncResult.error}`, { duration: 10000 });
      return;
    }

    toast.success("All unassigned teams successfully allocated across domains!");

    // Refresh from backend
    setTimeout(() => syncAssignmentsFromBackend(), 500);
  };

  const handleSavePpt = async () => {
    if (!pptModalTeam) return;

    // First update backend
    const { updateTeamPptBackend, syncTeamsFromBackend } = await import("@/lib/store");
    const backendSuccess = await updateTeamPptBackend(pptModalTeam.id, pptUrlInput);

    if (!backendSuccess) {
      toast.error("Failed to update backend. Changes may not persist.");
    }

    // Then update local state
    const res = updateTeamPpt(getState(), pptModalTeam.id, pptUrlInput);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const saved = commit(res.value);
    if (!saved.ok) {
      toast.error(saved.error);
      return;
    }

    toast.success(`PPT link ${pptUrlInput.trim() ? "saved" : "cleared"} for ${pptModalTeam.name}.`);
    setPptModalTeam(null);

    // Refresh teams data from backend
    setTimeout(() => syncTeamsFromBackend(), 500);
  };

  const handleManualAssign = async () => {
    if (!assignModalTeam || !selectedDomainId) return;

    // Get domain name
    const domain = app.domains.find((d) => d.id === selectedDomainId);
    const domainName = domain?.name || `Domain ${selectedDomainId}`;

    console.log("🎯 Manual assignment starting:", {
      team: assignModalTeam.name,
      teamId: assignModalTeam.id,
      domain: domainName,
      domainId: selectedDomainId,
    });

    // First update local state
    const res = assignTeamToDomain(getState(), assignModalTeam.id, selectedDomainId);
    if (!res.ok) {
      console.error("❌ Assignment failed:", res.error);
      toast.error(res.error);
      return;
    }

    console.log("✅ Local state updated, now syncing to backend...");
    console.log("📊 Total assignments to sync:", res.value.assignments.length);

    const saved = commit(res.value);
    if (!saved.ok) {
      console.error("❌ Commit failed:", saved.error);
      toast.error(saved.error || "Failed to save assignment locally");
      return;
    }

    // Then sync ALL assignments to backend (not just this one!)
    const { syncAllAssignmentsToBackend, syncAssignmentsFromBackend } = await import("@/lib/store");

    console.log(
      "🚀 Calling syncAllAssignmentsToBackend with",
      res.value.assignments.length,
      "assignments",
    );
    const syncResult = await syncAllAssignmentsToBackend(res.value.assignments);

    if (!syncResult.success) {
      console.error("❌ Backend sync failed:", syncResult.error);
      toast.error(`Failed to sync to database: ${syncResult.error}`, { duration: 10000 });
      return;
    }

    console.log("✅ Backend sync successful, showing success toast");
    toast.success(`${assignModalTeam.name} allocated to ${domName.get(selectedDomainId)}.`);
    setAssignModalTeam(null);

    // Refresh from backend to confirm
    console.log("🔄 Scheduling refresh from backend in 500ms...");
    setTimeout(() => {
      console.log("🔄 Refreshing assignments from backend now...");
      syncAssignmentsFromBackend();
    }, 500);
  };

  return (
    <div>
      <PageHeader
        kicker="Preliminary Round · Teams, Allocation & PPT Submissions"
        title="Preliminary Round"
      >
        <Button variant={app.settings.registrationOpen ? "ink" : "secondary"} onClick={toggleReg}>
          {app.settings.registrationOpen ? "Close registration" : "Open registration"}
        </Button>
        <Button variant="teal" onClick={handleAutoAllocate} disabled={app.teams.length === 0}>
          <Dices className="size-4 mr-1.5" /> Auto-Allocate All Teams
        </Button>
        <Button
          variant="outline"
          onClick={() => exportPreliminaryCsv(app)}
          disabled={!app.teams.length}
        >
          <Download className="size-4 mr-1.5" /> Export Preliminary CSV
        </Button>
      </PageHeader>

      {/* Summary KPI Cards for Preliminary Round */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="brut bg-card p-3">
          <p className="text-xs uppercase font-bold text-muted-foreground">Total Teams</p>
          <p className="font-hero text-3xl">{app.teams.length}</p>
        </div>
        <div className="brut bg-haldi p-3">
          <p className="text-xs uppercase font-bold text-ink">Domains Allocated</p>
          <p className="font-hero text-3xl">
            {assignedCount} / {app.teams.length}
          </p>
        </div>
        <div className="brut bg-teal text-cream p-3">
          <p className="text-xs uppercase font-bold text-cream/90">PPTs Submitted</p>
          <p className="font-hero text-3xl">
            {pptCount} / {app.teams.length}
          </p>
        </div>
        <div className="brut bg-pink text-cream p-3">
          <p className="text-xs uppercase font-bold text-cream/90">Unassigned Teams</p>
          <p className="font-hero text-3xl">{app.teams.length - assignedCount}</p>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" />
          <input
            className={inputCls() + " pl-9"}
            placeholder="Search team, reg ID, PPT link, member name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search teams"
          />
        </div>
        <select
          className={inputCls() + " md:w-56"}
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
          aria-label="Filter teams"
        >
          <option value="all">All teams</option>
          <option value="assigned">Assigned domain</option>
          <option value="unassigned">Unassigned</option>
          <option value="ppt_submitted">PPT Submitted</option>
          <option value="ppt_pending">PPT Pending</option>
          {[...app.domains]
            .sort((a, b) => a.order - b.order)
            .map((d) => (
              <option key={d.id} value={`dom:${d.id}`}>
                Domain: {d.name}
              </option>
            ))}
        </select>
        {(q || filter !== "all") && (
          <Button
            variant="outline"
            onClick={() => {
              setQ("");
              setFilter("all");
            }}
          >
            <X /> Clear
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold uppercase text-muted-foreground">
          {rows.length} team{rows.length === 1 ? "" : "s"} found
        </p>
        <Link
          to="/admin/lottery"
          className="text-xs font-bold uppercase underline text-vermilion hover:text-ink flex items-center gap-1"
        >
          <Dices className="size-3.5" /> Open Live Lottery Wheel
        </Link>
      </div>

      <div className="brut overflow-x-auto bg-card">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-ink text-left text-xs uppercase tracking-wider text-cream">
            <tr>
              {[
                "Reg ID",
                "Team",
                "Leader Phone",
                "Allocated Domain",
                "PPT Status",
                "PPT Link",
                "Actions",
              ].map((h) => (
                <th key={h} className="px-3 py-2.5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                  {app.teams.length
                    ? "No teams match this filter."
                    : "No teams have registered yet."}
                </td>
              </tr>
            )}
            {rows.map((t) => {
              const a = asg.get(t.id);
              return (
                <tr key={t.id} className="border-t-2 border-ink/15 hover:bg-muted/50">
                  <td className="px-3 py-2 font-mono text-xs font-bold">{t.registrationId}</td>
                  <td className="px-3 py-2">
                    <span className="font-bold block">{t.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.members[0]?.name} · {t.members.length} members
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{t.leaderPhone}</td>
                  <td className="px-3 py-2">
                    {a ? (
                      <span className="inline-flex items-center gap-1 border-2 border-ink bg-haldi px-2 py-0.5 text-xs font-bold">
                        <Layers className="size-3" /> {domName.get(a.domainId) || a.domainLabel}
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          setAssignModalTeam(t);
                          setSelectedDomainId(app.domains[0]?.id || "");
                        }}
                        className="border-2 border-dashed border-ink px-2 py-0.5 text-xs font-bold uppercase hover:bg-muted"
                      >
                        + Assign Domain
                      </button>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {t.pptLink ? (
                      <span className="inline-flex items-center gap-1 border-2 border-ink bg-success text-cream px-2 py-0.5 text-xs font-bold">
                        <CheckCircle className="size-3" /> Submitted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 border-2 border-ink bg-muted text-muted-foreground px-2 py-0.5 text-xs font-bold">
                        <Clock className="size-3" /> Pending
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 max-w-[200px] truncate">
                    {t.pptLink ? (
                      <a
                        href={t.pptLink.startsWith("http") ? t.pptLink : `https://${t.pptLink}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-vermilion underline font-mono text-xs hover:text-ink"
                      >
                        <ExternalLink className="size-3" /> Open PPT
                      </a>
                    ) : (
                      <span className="text-muted-foreground text-xs italic">No link</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setPptModalTeam(t);
                          setPptUrlInput(t.pptLink || "");
                        }}
                      >
                        <FileUp className="size-3 mr-1" /> {t.pptLink ? "Edit PPT" : "Add PPT"}
                      </Button>
                      {t.pptLink && (
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-7 px-2 text-xs"
                          onClick={async () => {
                            if (confirm(`Delete PPT submission for ${t.name}?`)) {
                              // Update backend first
                              const { updateTeamPptBackend, syncTeamsFromBackend } =
                                await import("@/lib/store");
                              const backendSuccess = await updateTeamPptBackend(t.id, "");

                              if (!backendSuccess) {
                                toast.error("Failed to delete from backend.");
                                return;
                              }

                              // Update local state
                              const res = updateTeamPpt(getState(), t.id, "");
                              if (!res.ok) {
                                toast.error(res.error);
                                return;
                              }
                              const saved = commit(res.value);
                              if (!saved.ok) {
                                toast.error(saved.error);
                                return;
                              }
                              toast.success(`PPT link removed for ${t.name}.`);

                              // Refresh from backend
                              setTimeout(() => syncTeamsFromBackend(), 500);
                            }
                          }}
                          title="Delete PPT submission"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`View ${t.name}`}
                        onClick={() => setView(t)}
                      >
                        <Eye className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Edit ${t.name}`}
                        onClick={() => setEdit(t)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${t.name}`}
                        onClick={() => setDel(t)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal: Add/Update PPT Link */}
      <Dialog open={!!pptModalTeam} onOpenChange={(v) => !v && setPptModalTeam(null)}>
        <DialogContent className="brut-lg max-h-[90vh] overflow-y-auto rounded-none border-ink bg-cream sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-hero text-3xl">
              PPT Submission · {pptModalTeam?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground block mb-1">
                Presentation Link (Google Drive / Canva / OneDrive / URL)
              </label>
              <input
                className={inputCls() + " w-full"}
                placeholder="https://drive.google.com/..."
                value={pptUrlInput}
                onChange={(e) => setPptUrlInput(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPptModalTeam(null)}>
                Cancel
              </Button>
              {pptModalTeam?.pptLink && (
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (confirm(`Remove PPT submission for ${pptModalTeam.name}?`)) {
                      setPptUrlInput("");
                      handleSavePpt();
                    }
                  }}
                >
                  Clear PPT Link
                </Button>
              )}
              <Button variant="vermilion" onClick={handleSavePpt}>
                Save PPT Submission
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Manual Domain Allocation */}
      <Dialog open={!!assignModalTeam} onOpenChange={(v) => !v && setAssignModalTeam(null)}>
        <DialogContent className="brut-lg max-h-[90vh] overflow-y-auto rounded-none border-ink bg-cream sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-hero text-3xl">
              Allocate Domain · {assignModalTeam?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground block mb-1">
                Select Domain (No limit of teams per domain)
              </label>
              <select
                className={inputCls() + " w-full"}
                value={selectedDomainId}
                onChange={(e) => setSelectedDomainId(e.target.value)}
              >
                {app.domains
                  .filter((d) => d.active)
                  .sort((a, b) => a.order - b.order)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAssignModalTeam(null)}>
                Cancel
              </Button>
              <Button variant="haldi" onClick={handleManualAssign}>
                Confirm Allocation
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Team Dialog */}
      <Dialog open={!!view} onOpenChange={(v) => !v && setView(null)}>
        <DialogContent className="brut-lg max-h-[90vh] overflow-y-auto rounded-none border-ink bg-cream">
          {view &&
            (() => {
              const a = asg.get(view.id);
              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="font-hero text-4xl">{view.name}</DialogTitle>
                  </DialogHeader>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs font-bold uppercase text-muted-foreground">Reg ID</dt>
                      <dd className="font-mono">{view.registrationId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase text-muted-foreground">
                        Leader phone
                      </dt>
                      <dd className="font-mono">{view.leaderPhone}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase text-muted-foreground">
                        Registered
                      </dt>
                      <dd>{fmt(view.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase text-muted-foreground">Domain</dt>
                      <dd>{a ? domName.get(a.domainId) : "Unassigned"}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs font-bold uppercase text-muted-foreground">
                        PPT Submission
                      </dt>
                      <dd>
                        {view.pptLink ? (
                          <a
                            href={view.pptLink}
                            target="_blank"
                            rel="noreferrer"
                            className="text-vermilion underline font-mono text-xs"
                          >
                            {view.pptLink}
                          </a>
                        ) : (
                          "Pending"
                        )}
                      </dd>
                    </div>
                  </dl>
                  <ol className="mt-2 space-y-2">
                    {view.members.map((m, i) => (
                      <li key={m.id} className="border-2 border-ink bg-card px-3 py-2 text-sm">
                        <b>{m.name}</b>{" "}
                        {m.isLeader && (
                          <span className="ml-1 bg-primary px-1 text-[10px] font-bold uppercase text-primary-foreground">
                            Leader
                          </span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          #{i + 1} · {m.branch} ({m.academicYear}) · {m.email}
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>

      {/* Edit Team Dialog */}
      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)}>
        <DialogContent className="brut-lg max-h-[90vh] overflow-y-auto rounded-none border-ink bg-cream sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-hero text-4xl">Edit {edit?.name}</DialogTitle>
          </DialogHeader>
          {edit && (
            <TeamForm
              compact
              initial={{
                teamName: edit.name,
                leaderPhone: edit.leaderPhone,
                members: edit.members.map((m) => ({ name: m.name, email: m.email })),
              }}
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

      {/* Delete Team Dialog */}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        title={`Delete ${del?.name ?? ""}?`}
        confirmLabel="Delete team"
        description={
          <p>
            The registration and all member details will be permanently removed. This cannot be
            undone.
          </p>
        }
        onConfirm={async () => {
          if (!del) return;
          await deleteTeamFromBackend(del.id);
          const r = deleteTeam(getState(), del.id);
          if (!r.ok) {
            toast.error(r.error);
            return;
          }
          const s = commit(r.value);
          if (!s.ok) {
            toast.error(s.error);
            return;
          }
          toast.success("Team deleted.");
          setDel(null);
        }}
      />
    </div>
  );
}
