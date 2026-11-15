import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowUpDown, Search } from "lucide-react";
import { useAppState } from "@/lib/store";
import { PageHeader, fmt } from "@/components/admin/AdminUI";
import { inputCls } from "@/components/registration/TeamForm";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/history")({
  head: () => ({
    meta: [
      { title: "Assignment History · Avaahan Ideathon" },
      { name: "description", content: "Saved team allocation history for Avaahan Ideathon." },
      { property: "og:title", content: "Assignment History · Avaahan Ideathon" },
      {
        property: "og:description",
        content: "Saved team allocation history for Avaahan Ideathon.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const app = useAppState();
  const [q, setQ] = useState("");
  const [dom, setDom] = useState("all");
  const [asc, setAsc] = useState(true);
  const currentName = new Map(app.domains.map((d) => [d.id, d.name]));

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return app.assignments
      .filter(
        (a) =>
          (dom === "all" || a.domainId === dom) &&
          (!n ||
            a.teamLabel.toLowerCase().includes(n) ||
            a.teamRegistrationId.toLowerCase().includes(n)),
      )
      .sort((a, b) => (asc ? 1 : -1) * a.confirmedAt.localeCompare(b.confirmedAt));
  }, [app.assignments, q, dom, asc]);

  return (
    <div>
      <PageHeader
        kicker={`${app.assignments.filter((a) => a.status === "confirmed").length} confirmed records`}
        title="Assignment History"
      />
      <div className="mb-4 flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2" />
          <input
            className={inputCls() + " pl-9"}
            placeholder="Search by team"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search by team"
          />
        </div>
        <select
          className={inputCls() + " md:w-56"}
          value={dom}
          onChange={(e) => setDom(e.target.value)}
          aria-label="Filter by domain"
        >
          <option value="all">All domains</option>
          {[...app.domains]
            .sort((a, b) => a.order - b.order)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
        <Button variant="outline" onClick={() => setAsc(!asc)}>
          <ArrowUpDown /> {asc ? "Oldest first" : "Newest first"}
        </Button>
      </div>
      <div className="brut overflow-x-auto bg-card">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-ink text-left text-xs uppercase tracking-wider text-cream">
            <tr>
              {[
                "Time",
                "Team",
                "Reg ID",
                "Domain (at assignment)",
                "Domain ID",
                "Assignment ID",
                "Status",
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
                  No confirmed assignments yet.
                </td>
              </tr>
            )}
            {rows.map((a) => (
              <tr key={a.id} className="border-t-2 border-ink/15">
                <td className="px-3 py-2 text-xs">{fmt(a.confirmedAt)}</td>
                <td className="px-3 py-2 font-bold">{a.teamLabel}</td>
                <td className="px-3 py-2 font-mono text-xs">{a.teamRegistrationId}</td>
                <td className="px-3 py-2">
                  {a.domainLabel}
                  {currentName.get(a.domainId) && currentName.get(a.domainId) !== a.domainLabel && (
                    <span className="block text-xs text-muted-foreground">
                      now “{currentName.get(a.domainId)}”
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-[10px]">{a.domainId.slice(0, 12)}…</td>
                <td className="px-3 py-2 font-mono text-[10px]">{a.id.slice(0, 12)}…</td>
                <td className="px-3 py-2">
                  <span
                    className={
                      "border-2 border-ink px-1.5 text-[11px] font-bold uppercase " +
                      (a.status === "confirmed" ? "bg-success text-cream" : "bg-muted")
                    }
                  >
                    {a.status}
                  </span>
                  {a.revokedReason && (
                    <span className="block text-[10px] text-muted-foreground">
                      {a.revokedReason}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
