import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { FileText, FileType, Sheet, Database, Trophy, Download } from "lucide-react";
import { useAppState } from "@/lib/store";
import { integrityIssues } from "@/lib/logic";
import {
  exportBackup,
  exportDocx,
  exportDomainCsv,
  exportFinaleCsv,
  exportFinalePdf,
  exportPdf,
  exportPreliminaryCsv,
  exportPreliminaryPdf,
  exportRegistrationCsv,
  exportTeamCsv,
} from "@/lib/export";
import { Notice, PageHeader } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/exports")({
  head: () => ({
    meta: [
      { title: "Exports · Avaahan Ideathon" },
      {
        name: "description",
        content: "Download registration and allocation records for Avaahan Ideathon.",
      },
      { property: "og:title", content: "Exports · Avaahan Ideathon" },
      {
        property: "og:description",
        content: "Download registration and allocation records for Avaahan Ideathon.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ExportsPage,
});

function ExportsPage() {
  const app = useAppState();
  const issues = integrityIssues(app);
  const final = issues.length === 0;
  const [busy, setBusy] = useState<string | null>(null);

  const finalistsCount = app.teams.filter((t) => !!t.isFinalist).length;

  const run = async (key: string, fn: () => unknown) => {
    setBusy(key);
    try {
      await fn();
      toast.success("Download started.");
    } catch (e) {
      toast.error(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const Card = ({
    icon: Icon,
    title,
    text,
    tone,
    children,
  }: {
    icon: typeof FileText;
    title: string;
    text: string;
    tone: string;
    children: React.ReactNode;
  }) => (
    <div className="brut flex flex-col bg-card">
      <div className={"flex items-center gap-3 border-b-[3px] border-ink px-4 py-3 " + tone}>
        <Icon className="size-6" />
        <h2 className="font-hero text-3xl">{title}</h2>
      </div>
      <p className="flex-1 p-4 text-sm text-muted-foreground">{text}</p>
      <div className="flex flex-wrap gap-2 p-4 pt-0">{children}</div>
    </div>
  );

  return (
    <div>
      <PageHeader kicker="Data downloads for Preliminary & Finale rounds" title="Export Centre" />

      {/* Featured: Round 1 & Round 2 Exports */}
      <div className="grid gap-5 md:grid-cols-2 mb-8">
        <div className="brut bg-haldi p-5 border-2 border-ink">
          <p className="text-xs uppercase font-black tracking-wider text-ink/80">
            Section 1 · Preliminary Round
          </p>
          <h3 className="font-hero text-3xl mt-1">Preliminary Teams & PPTs</h3>
          <p className="text-sm mt-2 text-ink/90">
            Complete dataset of all {app.teams.length} registered teams with their allocated domain,
            PPT submission link, and contact details.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="ink"
              disabled={!!busy || !app.teams.length}
              onClick={() => run("prelim", () => exportPreliminaryCsv(app))}
            >
              <Download className="size-4 mr-1.5" /> Download CSV
            </Button>
            <Button
              variant="outline"
              disabled={!!busy || !app.teams.length}
              onClick={() => run("prelim-pdf", () => exportPreliminaryPdf(app))}
              className="border-2 border-ink"
            >
              <FileText className="size-4 mr-1.5" /> Download PDF
            </Button>
          </div>
        </div>

        <div className="brut bg-vermilion text-cream p-5 border-2 border-ink">
          <p className="text-xs uppercase font-black tracking-wider text-cream/80">
            Section 2 · Finale Round
          </p>
          <h3 className="font-hero text-3xl mt-1">Grand Finale Selected Teams</h3>
          <p className="text-sm mt-2 text-cream/90">
            Dataset of the {finalistsCount} selected finalists (2 per domain) with domain slot, PPT
            link, and team details for judges.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="cream"
              disabled={!!busy || finalistsCount === 0}
              onClick={() => run("finale", () => exportFinaleCsv(app))}
              className="text-ink font-bold"
            >
              <Trophy className="size-4 mr-1.5" /> Download CSV ({finalistsCount})
            </Button>
            <Button
              variant="outline"
              disabled={!!busy || finalistsCount === 0}
              onClick={() => run("finale-pdf", () => exportFinalePdf(app))}
              className="border-2 border-cream text-cream hover:bg-cream hover:text-ink"
            >
              <FileText className="size-4 mr-1.5" /> Download PDF
            </Button>
          </div>
          {finalistsCount === 0 && (
            <p className="text-xs text-cream/70 mt-2">
              ⓘ Select 2 finalists per domain in Teams tab to enable finale exports
            </p>
          )}
        </div>
      </div>

      <h2 className="font-hero text-3xl mb-4">Additional Export Formats</h2>

      <div className="grid gap-5 md:grid-cols-2">
        <Card
          icon={FileType}
          title="Word (DOCX)"
          tone="bg-indigo text-cream"
          text="Editable Word document with heading styles, real tables, header, footer and page numbers."
        >
          <Button disabled={!!busy} onClick={() => run("docx", () => exportDocx(app))}>
            {busy === "docx"
              ? "Generating…"
              : final
                ? "Download final DOCX"
                : "Download provisional DOCX"}
          </Button>
        </Card>
        <Card
          icon={Sheet}
          title="Legacy CSV"
          tone="bg-teal text-cream"
          text="Spreadsheet-ready files for raw registrations and domain grids."
        >
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={() => run("c1", () => exportDomainCsv(app))}
          >
            Domain-wise
          </Button>
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={() => run("c2", () => exportTeamCsv(app))}
          >
            Team-wise
          </Button>
          <Button
            variant="outline"
            disabled={!!busy || !app.teams.length}
            onClick={() => run("c3", () => exportRegistrationCsv(app))}
          >
            Registrations
          </Button>
        </Card>
        <Card
          icon={Database}
          title="Full backup"
          tone="bg-pink text-cream"
          text="Complete JSON snapshot of registrations, domains, assignments, settings and history. Restore it from Settings on any browser."
        >
          <Button
            variant="outline"
            disabled={!!busy}
            onClick={() => run("json", () => exportBackup(app))}
          >
            Download backup
          </Button>
        </Card>
      </div>
    </div>
  );
}
