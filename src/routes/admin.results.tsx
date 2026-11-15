import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Trophy, CheckCircle, ExternalLink, Download, Layers, Users, Star } from "lucide-react";
import { commit, getState, useAppState } from "@/lib/store";
import { assignmentByTeam, toggleTeamFinalist } from "@/lib/logic";
import { exportFinaleCsv } from "@/lib/export";
import { PageHeader } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/results")({
  head: () => ({
    meta: [
      { title: "Finale Selection · Avaahan Ideathon" },
      {
        name: "description",
        content: "Select 2 finalists per domain for the Grand Finale based on PPT submissions.",
      },
    ],
  }),
  component: FinalePage,
});

const TONES = [
  "bg-vermilion text-cream",
  "bg-haldi text-ink",
  "bg-teal text-cream",
  "bg-pink text-cream",
  "bg-indigo text-cream",
];

function FinalePage() {
  const app = useAppState();
  const [activeDomainFilter, setActiveDomainFilter] = useState<string>("all");
  const asg = assignmentByTeam(app);

  const activeDomainsList = app.domains.filter((d) => d.active).sort((a, b) => a.order - b.order);

  // Group teams by domain
  const domainTeamsMap = new Map<string, typeof app.teams>();
  for (const dom of activeDomainsList) {
    domainTeamsMap.set(dom.id, []);
  }

  for (const team of app.teams) {
    const a = asg.get(team.id);
    if (a && domainTeamsMap.has(a.domainId)) {
      domainTeamsMap.get(a.domainId)!.push(team);
    }
  }

  // Count total finalists
  const totalFinalists = app.teams.filter((t) => !!t.isFinalist).length;
  const maxPossibleFinalists = activeDomainsList.length * 2;

  const handleToggleFinalist = async (teamId: string) => {
    const res = toggleTeamFinalist(getState(), teamId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    const saved = commit(res.value);
    if (!saved.ok) {
      toast.error(saved.error);
      return;
    }

    const updatedTeam = res.value.teams.find((t) => t.id === teamId);

    // Sync to backend so other devices see the change
    try {
      const { getApiUrl } = await import("@/lib/api");
      const apiUrl = getApiUrl();
      const syncRes = await fetch(`${apiUrl}/api/teams/${teamId}/finalist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFinalist: !!updatedTeam?.isFinalist }),
      });
      if (!syncRes.ok) {
        const err = await syncRes.text();
        console.error("❌ Finalist sync failed:", syncRes.status, err);
        toast.warning("Selection saved locally but failed to sync to database.");
      } else {
        console.log("✅ Finalist status synced to backend");
      }
    } catch (e) {
      console.error("❌ Finalist sync exception:", e);
      toast.warning("Selection saved locally but failed to sync to database.");
    }

    if (updatedTeam?.isFinalist) {
      toast.success(`${updatedTeam.name} selected for Finale! 🏆`);
    } else {
      toast.info(`${updatedTeam?.name} removed from Finale finalists.`);
    }
  };

  const displayedDomains =
    activeDomainFilter === "all"
      ? activeDomainsList
      : activeDomainsList.filter((d) => d.id === activeDomainFilter);

  return (
    <div className="space-y-6">
      <PageHeader kicker="Finale Round · Selection & Exports" title="Finale Selection">
        <Button
          variant={app.settings.resultsRevealed ? "destructive" : "teal"}
          onClick={() => {
            const next = {
              ...getState(),
              settings: { ...getState().settings, resultsRevealed: !app.settings.resultsRevealed },
            };
            commit(next);
            toast.success(
              app.settings.resultsRevealed
                ? "Results hidden from public page."
                : "🎉 Results revealed on public page!",
            );
          }}
        >
          {app.settings.resultsRevealed ? "🙈 Hide Results" : "🎉 Reveal Results"}
        </Button>
        <Button
          variant="vermilion"
          onClick={() => exportFinaleCsv(app)}
          disabled={totalFinalists === 0}
        >
          <Download className="size-4 mr-1.5" /> Export Finale Data (CSV)
        </Button>
      </PageHeader>

      {/* KPI banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="brut bg-haldi p-4">
          <p className="text-xs uppercase font-black tracking-wide text-ink">Finalists Selected</p>
          <p className="font-hero text-4xl">
            {totalFinalists} / {maxPossibleFinalists}
          </p>
          <p className="text-xs text-ink/80 mt-1">Rule: Maximum exactly 2 teams per domain</p>
        </div>
        <div className="brut bg-card p-4">
          <p className="text-xs uppercase font-black tracking-wide text-muted-foreground">
            Active Domains
          </p>
          <p className="font-hero text-4xl">{activeDomainsList.length}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {
              activeDomainsList.filter(
                (d) => (domainTeamsMap.get(d.id)?.filter((t) => t.isFinalist).length || 0) === 2,
              ).length
            }{" "}
            domains completed selection
          </p>
        </div>
        <div className="brut bg-teal text-cream p-4">
          <p className="text-xs uppercase font-black tracking-wide text-cream/90">Action Guide</p>
          <p className="text-sm font-bold mt-1">Review PPT links → Check 'Select for Finale'</p>
          <p className="text-xs text-cream/80 mt-1">
            The system limits you to 2 finalists per domain
          </p>
        </div>
      </div>

      {/* Filter by domain */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setActiveDomainFilter("all")}
          className={cn(
            "border-2 border-ink px-3 py-1 text-xs font-bold uppercase transition-colors shrink-0",
            activeDomainFilter === "all" ? "bg-ink text-cream" : "bg-card hover:bg-muted",
          )}
        >
          All Domains ({activeDomainsList.length})
        </button>
        {activeDomainsList.map((d) => {
          const domTeams = domainTeamsMap.get(d.id) || [];
          const finalistCount = domTeams.filter((t) => t.isFinalist).length;
          return (
            <button
              key={d.id}
              onClick={() => setActiveDomainFilter(d.id)}
              className={cn(
                "border-2 border-ink px-3 py-1 text-xs font-bold uppercase transition-colors shrink-0 flex items-center gap-1.5",
                activeDomainFilter === d.id ? "bg-ink text-cream" : "bg-card hover:bg-muted",
              )}
            >
              <span>{d.name}</span>
              <span
                className={cn(
                  "px-1 py-0.2 text-[10px] rounded-none border border-ink",
                  finalistCount === 2 ? "bg-success text-cream" : "bg-haldi text-ink",
                )}
              >
                {finalistCount}/2
              </span>
            </button>
          );
        })}
      </div>

      {/* Domains list with competing teams */}
      <div className="space-y-6">
        {displayedDomains.map((dom, idx) => {
          const teams = domainTeamsMap.get(dom.id) || [];
          const finalists = teams.filter((t) => t.isFinalist);
          const tone = TONES[idx % TONES.length];

          return (
            <div key={dom.id} className="brut bg-card overflow-hidden">
              <div
                className={cn(
                  "border-b-2 border-ink px-4 py-3 flex items-center justify-between",
                  tone,
                )}
              >
                <div className="flex items-center gap-2">
                  <Layers className="size-5" />
                  <h3 className="font-hero text-2xl tracking-wide">{dom.name}</h3>
                  <span className="text-xs font-mono font-bold bg-ink text-cream px-2 py-0.5 ml-2">
                    {teams.length} Competing Teams
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "border-2 border-ink px-2.5 py-0.5 text-xs font-black uppercase tracking-wider",
                      finalists.length === 2 ? "bg-success text-cream" : "bg-cream text-ink",
                    )}
                  >
                    {finalists.length === 2
                      ? "✓ 2 Finalists Selected"
                      : `${finalists.length} / 2 Selected`}
                  </span>
                </div>
              </div>

              {teams.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  No teams allocated to this domain yet in the Preliminary Round.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2">Reg ID</th>
                        <th className="px-4 py-2">Team Name</th>
                        <th className="px-4 py-2">Leader & Contact</th>
                        <th className="px-4 py-2">PPT Submission</th>
                        <th className="px-4 py-2 text-right">Selection (Max 2)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/10">
                      {teams.map((t) => {
                        const isFinalist = !!t.isFinalist;
                        const canSelectMore = finalists.length < 2 || isFinalist;

                        return (
                          <tr
                            key={t.id}
                            className={cn(
                              "transition-colors",
                              isFinalist ? "bg-haldi/20 font-medium" : "hover:bg-muted/40",
                            )}
                          >
                            <td className="px-4 py-3">
                              {isFinalist ? (
                                <span className="inline-flex items-center gap-1 border-2 border-ink bg-vermilion text-cream px-2 py-0.5 text-xs font-bold uppercase shadow-hard-sm">
                                  <Trophy className="size-3" /> Finalist
                                </span>
                              ) : (
                                <span className="border border-ink/40 bg-card text-muted-foreground px-2 py-0.5 text-xs font-bold uppercase">
                                  Preliminary
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-bold">
                              {t.registrationId}
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-bold text-base block">{t.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {t.members.map((m) => m.name).join(", ")}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <p className="font-bold">{t.members[0]?.name}</p>
                              <p className="font-mono text-muted-foreground">{t.leaderPhone}</p>
                              <p className="text-muted-foreground">{t.members[0]?.email}</p>
                            </td>
                            <td className="px-4 py-3">
                              {t.pptLink ? (
                                <a
                                  href={
                                    t.pptLink.startsWith("http")
                                      ? t.pptLink
                                      : `https://${t.pptLink}`
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 border-2 border-ink bg-cream px-2.5 py-1 text-xs font-bold text-vermilion hover:bg-ink hover:text-cream transition-colors"
                                >
                                  <ExternalLink className="size-3.5" /> Open PPT Link
                                </a>
                              ) : (
                                <span className="text-xs text-muted-foreground italic">
                                  No PPT submitted
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                size="sm"
                                variant={isFinalist ? "destructive" : "teal"}
                                onClick={() => handleToggleFinalist(t.id)}
                                disabled={!isFinalist && finalists.length >= 2}
                                className={cn(
                                  "font-bold uppercase text-xs tracking-wider",
                                  isFinalist ? "bg-vermilion text-cream" : "",
                                )}
                              >
                                {isFinalist ? "Remove Finalist" : "Select For Finale"}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
