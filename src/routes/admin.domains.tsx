import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Archive, ArchiveRestore } from "lucide-react";
import { commit, getState, useAppState } from "@/lib/store";
import { addDomain, domainStats, setDomainActive, updateDomain } from "@/lib/logic";
import { DomainStatusTag, PageHeader } from "@/components/admin/AdminUI";
import { Field, inputCls } from "@/components/registration/TeamForm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Domain } from "@/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/domains")({
  head: () => ({
    meta: [
      { title: "Domains · Avaahan Ideathon" },
      { name: "description", content: "Manage the two-team domains for Avaahan Ideathon." },
      { property: "og:title", content: "Domains · Avaahan Ideathon" },
      { property: "og:description", content: "Manage the two-team domains for Avaahan Ideathon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DomainsPage,
});

const TONES = [
  "bg-vermilion text-cream",
  "bg-haldi",
  "bg-teal text-cream",
  "bg-pink text-cream",
  "bg-indigo text-cream",
];

function DomainsPage() {
  const app = useAppState();
  const stats = domainStats(app);
  const [edit, setEdit] = useState<Domain | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [err, setErr] = useState<string>();

  const run = (r: { ok: true; value: typeof app } | { ok: false; error: string }, msg?: string) => {
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    const s = commit(r.value);
    if (!s.ok) {
      toast.error(s.error);
      return;
    }
    if (msg) toast.success(msg);
  };

  return (
    <div>
      <PageHeader
        kicker={`${stats.filter((s) => s.domain.active).length} active · ${app.config.teamsPerDomain} teams each`}
        title="Domains"
      >
        <Button
          variant="secondary"
          onClick={() => run({ ok: true, value: addDomain(getState()) }, "Domain added.")}
        >
          <Plus /> Add domain
        </Button>
      </PageHeader>
      <ol className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {stats.map((st, i) => (
          <li
            key={st.domain.id}
            className={cn(
              "brut flex flex-col bg-card",
              (!st.domain.active || st.status === "complete") && "grayscale opacity-60",
            )}
          >
            <div
              className={cn(
                "flex items-center justify-between border-b-[3px] border-ink px-4 py-2",
                TONES[i % TONES.length],
              )}
            >
              <span className="font-hero text-4xl">{String(i + 1).padStart(2, "0")}</span>
              <DomainStatusTag status={st.status} />
            </div>
            <div className="flex flex-1 flex-col gap-2 p-4">
              <h3 className="text-xl font-extrabold leading-tight">
                {st.domain.name}
                {!st.domain.active && <span className="ml-2 text-xs uppercase">(archived)</span>}
              </h3>
              <p className="text-sm text-muted-foreground">
                {st.domain.description || "No description yet."}
              </p>
              <p className="mt-auto pt-2 text-xs font-bold uppercase">
                <span className="font-mono text-sm">{st.assigned.length}</span> team
                {st.assigned.length === 1 ? "" : "s"} allocated
              </p>
              {st.assigned.length > 0 && (
                <p className="text-xs">{st.assigned.map((a) => a.teamLabel).join(" · ")}</p>
              )}
            </div>
            <div className="flex gap-1 border-t-2 border-ink p-2">
              <Button
                size="sm"
                variant="outline"
                className="ml-auto"
                onClick={() => {
                  setEdit(st.domain);
                  setName(st.domain.name);
                  setDesc(st.domain.description);
                  setErr(undefined);
                }}
              >
                <Pencil /> Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={st.domain.active && st.assigned.length > 0}
                title={st.assigned.length ? "Has confirmed teams" : undefined}
                onClick={() =>
                  run(
                    setDomainActive(getState(), st.domain.id, !st.domain.active),
                    st.domain.active ? "Domain archived." : "Domain restored.",
                  )
                }
              >
                {st.domain.active ? (
                  <>
                    <Archive /> Archive
                  </>
                ) : (
                  <>
                    <ArchiveRestore /> Restore
                  </>
                )}
              </Button>
            </div>
          </li>
        ))}
      </ol>

      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)}>
        <DialogContent className="brut-lg rounded-none border-ink bg-cream">
          <DialogHeader>
            <DialogTitle className="font-hero text-4xl">Edit domain</DialogTitle>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!edit) return;
              const r = updateDomain(getState(), edit.id, { name, description: desc });
              if (!r.ok) return setErr(r.error);
              const s = commit(r.value);
              if (!s.ok) return setErr(s.error);
              toast.success("Domain saved.");
              setEdit(null);
            }}
          >
            <Field id="dn" label="Name" error={err}>
              <input
                id="dn"
                className={inputCls(err)}
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field id="dd" label="Description">
              <textarea
                id="dd"
                className={inputCls() + " h-28 py-2"}
                maxLength={300}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </Field>
            <Button type="submit">Save domain</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
