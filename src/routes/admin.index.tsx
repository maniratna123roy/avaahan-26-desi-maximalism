import { createFileRoute, Link } from "@tanstack/react-router";
import { useAppState } from "@/lib/store";
import { isComplete, progress, registrationState } from "@/lib/logic";
import { Bar, PageHeader, Stat, fmt } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Overview · Avaahan Ideathon" },
      {
        name: "description",
        content: "Registration and domain allocation summary for Avaahan Ideathon.",
      },
      { property: "og:title", content: "Overview · Avaahan Ideathon" },
      {
        property: "og:description",
        content: "Registration and domain allocation summary for Avaahan Ideathon.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
});

function Overview() {
  const app = useAppState();
  const p = progress(app);
  const reg = registrationState(app);
  const done = isComplete(app);
  const canDraw = p.unassignedTeams > 0 && p.completedDomains < p.totalDomains;

  return (
    <div>
      <PageHeader kicker="At a glance" title="Overview" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat
          label="Registered teams"
          value={`${p.totalTeams}/${app.config.registrationCapacity}`}
          tone="bg-vermilion text-cream"
        />
        <Stat label="Capacity left" value={p.remainingCapacity} />
        <Stat
          label="Registration"
          value={<span className="text-xl uppercase">{reg}</span>}
          tone={reg === "open" ? "bg-haldi" : "bg-ink text-cream"}
        />
        <Stat label="Domains" value={p.totalDomains} tone="bg-teal text-cream" />
        <Stat label="Completed domains" value={p.completedDomains} />
        <Stat label="Pending domains" value={p.pendingDomains + p.partialDomains} />
        <Stat
          label="Confirmed assignments"
          value={`${p.confirmed}/${p.requiredSlots}`}
          tone="bg-pink text-cream"
        />
        <Stat label="Teams to allocate" value={p.unassignedTeams} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section className="brut bg-card p-5">
          <h2 className="font-hero text-3xl">Allocation progress</h2>
          <div className="mt-4 space-y-4">
            <div>
              <p className="mb-1 flex justify-between text-sm font-bold">
                <span>Assignments</span>
                <span className="font-mono">
                  {p.confirmed} / {p.requiredSlots}
                </span>
              </p>
              <Bar value={p.confirmed} max={p.requiredSlots} />
            </div>
            <div>
              <p className="mb-1 flex justify-between text-sm font-bold">
                <span>Domains complete</span>
                <span className="font-mono">
                  {p.completedDomains} / {p.totalDomains}
                </span>
              </p>
              <Bar value={p.completedDomains} max={p.totalDomains} tone="bg-teal" />
            </div>
            <p className="text-sm text-muted-foreground">
              Remaining slots: <b className="font-mono">{p.remainingSlots}</b>
              {done && " · Allocation complete ✓"}
            </p>
            {p.totalTeams !== p.requiredSlots && (
              <p className="text-sm font-semibold text-destructive">
                {p.totalTeams} teams registered vs {p.requiredSlots} domain slots — the allocation
                can only complete when these match.
              </p>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/admin/teams">Manage registrations</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/admin/domains">Configure domains</Link>
            </Button>
            {canDraw ? (
              <Button asChild size="sm">
                <Link to="/admin/lottery">Open lottery</Link>
              </Button>
            ) : (
              <Button
                size="sm"
                disabled
                title={p.totalTeams === 0 ? "No teams registered yet" : "Nothing left to draw"}
              >
                Open lottery
              </Button>
            )}
            <Button asChild size="sm" variant="secondary">
              <Link to="/admin/results">View results</Link>
            </Button>
            <Button asChild size="sm" variant="teal">
              <Link to="/admin/exports">Export data</Link>
            </Button>
          </div>
          {!canDraw && (
            <p className="mt-2 text-xs text-muted-foreground">
              {p.totalTeams === 0
                ? "Lottery unlocks once teams register."
                : "All drawable slots are filled."}
            </p>
          )}
        </section>

        <section className="brut bg-card p-5">
          <h2 className="font-hero text-3xl">Recent activity</h2>
          {app.activity.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ol className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-2">
              {app.activity.slice(0, 30).map((a) => (
                <li
                  key={a.id}
                  className="flex gap-3 border-b border-dashed border-ink/30 pb-2 text-sm"
                >
                  <span className="w-32 shrink-0 font-mono text-[11px] text-muted-foreground">
                    {fmt(a.timestamp)}
                  </span>
                  <span>{a.description}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
