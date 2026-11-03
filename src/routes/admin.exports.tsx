import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { FileText, FileType, Sheet, Database } from "lucide-react";
import { useAppState } from "@/lib/store";
import { integrityIssues } from "@/lib/logic";
import { exportBackup, exportDocx, exportDomainCsv, exportPdf, exportRegistrationCsv, exportTeamCsv } from "@/lib/export";
import { Notice, PageHeader } from "@/components/admin/AdminUI";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/exports")({
  head: () => ({ meta: [{ title: "Exports · Avaahan Ideathon" }, { name: "description", content: "Download registration and allocation records for Avaahan Ideathon." }, { property: "og:title", content: "Exports · Avaahan Ideathon" }, { property: "og:description", content: "Download registration and allocation records for Avaahan Ideathon." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ExportsPage,
});

function ExportsPage() {
  const app = useAppState();
  const issues = integrityIssues(app);
  const final = issues.length === 0;
  const [busy, setBusy] = useState<string | null>(null);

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

  const Card = ({ icon: Icon, title, text, tone, children }: { icon: typeof FileText; title: string; text: string; tone: string; children: React.ReactNode }) => (
    <div className="brut flex flex-col bg-card">
      <div className={"flex items-center gap-3 border-b-[3px] border-ink px-4 py-3 " + tone}><Icon className="size-6" /><h2 className="font-hero text-3xl">{title}</h2></div>
      <p className="flex-1 p-4 text-sm text-muted-foreground">{text}</p>
      <div className="flex flex-wrap gap-2 p-4 pt-0">{children}</div>
    </div>
  );

  return (
    <div>
      <PageHeader kicker={final ? "Final exports available" : "Interim exports are marked provisional"} title="Export Centre" />
      {!final && (
        <div className="mb-6"><Notice><b>Final export unavailable:</b> {issues.slice(0, 3).join(" ")}{issues.length > 3 && " …"} Documents generated now are labelled PROVISIONAL.</Notice></div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <Card icon={FileText} title="PDF" tone="bg-vermilion text-cream" text="Formatted A4 document with logo, summary, domain-wise and team-wise tables, and page numbers.">
          <Button disabled={!!busy} onClick={() => run("pdf", () => exportPdf(app))}>{busy === "pdf" ? "Generating…" : final ? "Download final PDF" : "Download provisional PDF"}</Button>
        </Card>
        <Card icon={FileType} title="Word (DOCX)" tone="bg-indigo text-cream" text="Editable Word document with heading styles, real tables, header, footer and page numbers.">
          <Button disabled={!!busy} onClick={() => run("docx", () => exportDocx(app))}>{busy === "docx" ? "Generating…" : final ? "Download final DOCX" : "Download provisional DOCX"}</Button>
        </Card>
        <Card icon={Sheet} title="CSV" tone="bg-haldi" text="Spreadsheet-ready files with proper escaping for commas, quotes and special characters.">
          <Button variant="outline" disabled={!!busy} onClick={() => run("c1", () => exportDomainCsv(app))}>Domain-wise</Button>
          <Button variant="outline" disabled={!!busy} onClick={() => run("c2", () => exportTeamCsv(app))}>Team-wise</Button>
          <Button variant="outline" disabled={!!busy || !app.teams.length} onClick={() => run("c3", () => exportRegistrationCsv(app))}>Registrations</Button>
        </Card>
        <Card icon={Database} title="Full backup" tone="bg-teal text-cream" text="Complete JSON snapshot of registrations, domains, assignments, settings and history. Restore it from Settings on any browser. The admin passcode is not included.">
          <Button variant="teal" disabled={!!busy} onClick={() => run("json", () => exportBackup(app))}>Download backup</Button>
        </Card>
      </div>
    </div>
  );
}
