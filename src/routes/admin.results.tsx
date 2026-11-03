import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck, CircleAlert } from "lucide-react";
import { useAppState } from "@/lib/store";
import { integrityIssues, progress } from "@/lib/logic";
import { domainRows, teamRows } from "@/lib/export";
import { PageHeader } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/results")({
  head: () => ({ meta: [{ title: "Final Results · Avaahan Ideathon" }, { name: "description", content: "Domain allocations and final team results for Avaahan Ideathon." }, { property: "og:title", content: "Final Results · Avaahan Ideathon" }, { property: "og:description", content: "Domain allocations and final team results for Avaahan Ideathon." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ResultsPage,
});

const TONES = ["bg-vermilion text-cream", "bg-haldi", "bg-teal text-cream", "bg-pink text-cream", "bg-indigo text-cream"];

function ResultsPage() {
  const app = useAppState();
  const issues = integrityIssues(app);
  const final = issues.length === 0;
  const p = progress(app);

  return (
    <div>
      <PageHeader kicker={final ? "Verified & complete" : "Provisional"} title="Final Results">
        <Button asChild variant="teal"><Link to="/admin/exports">Export</Link></Button>
      </PageHeader>

      <div className={cn("brut mb-8 p-5", final ? "bg-success text-cream" : "bg-haldi")}>
        <p className="flex items-center gap-2 font-hero text-3xl">{final ? <CircleCheck /> : <CircleAlert />}{final ? "Allocation verified" : "Allocation not complete yet"}</p>
        <p className="mt-1 font-mono text-sm">{p.completedDomains}/{p.totalDomains} domains · {p.confirmed}/{p.requiredSlots} assignments · {p.totalTeams} teams</p>
        {!final && <ul className="mt-2 list-disc pl-5 text-sm">{issues.slice(0, 8).map((i) => <li key={i}>{i}</li>)}</ul>}
      </div>

      <h2 className="font-hero mb-4 text-4xl">By domain</h2>
      <ol className="grid gap-4 md:grid-cols-2">
        {domainRows(app).map((d, i) => (
          <li key={d.no} className="brut flex bg-card">
            <span className={cn("font-hero grid w-16 shrink-0 place-items-center border-r-[3px] border-ink text-4xl", TONES[i % TONES.length])}>{String(d.no).padStart(2, "0")}</span>
            <div className="flex-1 p-4">
              <p className="text-lg font-extrabold">{d.domain}</p>
              <ul className="mt-2 space-y-1">
                {[0, 1].map((k) => (
                  <li key={k} className="flex justify-between gap-2 border-b border-dashed border-ink/30 pb-1 text-sm">
                    <span className={d.teams[k] ? "font-bold" : "text-muted-foreground"}>{d.teams[k]?.name ?? "— slot open —"}</span>
                    <span className="font-mono text-xs">{d.teams[k]?.reg}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>

      <h2 className="font-hero mb-4 mt-12 text-4xl">By team</h2>
      <div className="brut overflow-x-auto bg-card">
        <table className="w-full min-w-[600px] text-sm">
          <thead className="bg-ink text-left text-xs uppercase tracking-wider text-cream">
            <tr>{["Reg ID", "Team", "Leader", "Domain"].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody>
            {teamRows(app).map((t) => (
              <tr key={t.reg} className="border-t-2 border-ink/15">
                <td className="px-3 py-2 font-mono text-xs">{t.reg}</td>
                <td className="px-3 py-2 font-bold">{t.name}</td>
                <td className="px-3 py-2">{t.leader}</td>
                <td className="px-3 py-2">{t.domain || <span className="text-muted-foreground">Unassigned</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
