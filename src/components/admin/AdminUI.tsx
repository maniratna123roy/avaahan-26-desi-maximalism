import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import type { DomainStatus } from "@/lib/logic";

export function PageHeader({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b-[3px] border-ink pb-5 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{kicker}</p>
        <h1 className="font-hero mt-1 text-5xl md:text-6xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  tone = "bg-card",
}: {
  label: string;
  value: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className={cn("brut-sm flex flex-col justify-between gap-2 p-4", tone)}>
      <p className="text-[11px] font-bold uppercase tracking-widest opacity-80">{label}</p>
      <p className="font-mono text-3xl font-bold leading-none">{value}</p>
    </div>
  );
}

export function Bar({
  value,
  max,
  tone = "bg-primary",
}: {
  value: number;
  max: number;
  tone?: string;
}) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      className="h-5 w-full border-2 border-ink bg-card"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemax={max}
      aria-valuemin={0}
    >
      <div
        className={cn(
          "h-full border-r-2 border-ink transition-[width] duration-500",
          tone,
          pct === 0 && "border-r-0",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

const STATUS: Record<DomainStatus, [string, string]> = {
  pending: ["bg-card", "○ Pending"],
  partial: ["bg-haldi", "◐ Partial"],
  complete: ["bg-success text-cream", "● Complete"],
};
export function DomainStatusTag({ status }: { status: DomainStatus }) {
  const [cls, label] = STATUS[status];
  return (
    <span
      className={cn(
        "inline-block border-2 border-ink px-2 py-0.5 text-[11px] font-bold uppercase",
        cls,
      )}
    >
      {label}
    </span>
  );
}

export function Notice({
  tone = "warn",
  children,
}: {
  tone?: "warn" | "error" | "info";
  children: React.ReactNode;
}) {
  const cls =
    tone === "error"
      ? "bg-destructive text-destructive-foreground"
      : tone === "info"
        ? "bg-card"
        : "bg-haldi";
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("brut-sm px-4 py-3 text-sm", cls)}
    >
      {children}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  typeToConfirm,
  destructive = true,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  typeToConfirm?: string;
  destructive?: boolean;
}) {
  const [typed, setTyped] = useState("");
  const ok = !typeToConfirm || typed.trim().toUpperCase() === typeToConfirm.toUpperCase();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setTyped("");
        onOpenChange(v);
      }}
    >
      <AlertDialogContent className="brut-lg rounded-none border-ink bg-cream">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-hero text-3xl">{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm text-foreground">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {typeToConfirm && (
          <label className="flex flex-col gap-1 text-xs font-bold uppercase">
            Type <span className="font-mono text-primary">{typeToConfirm}</span> to confirm
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="h-10 border-2 border-ink bg-card px-3 font-mono text-sm normal-case"
              autoFocus
            />
          </label>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-sm border-2 border-ink font-bold uppercase">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={!ok}
            onClick={() => {
              onConfirm();
              setTyped("");
            }}
            className={cn(
              "rounded-sm border-2 border-ink font-bold uppercase shadow-hard-sm",
              destructive
                ? "bg-destructive text-destructive-foreground"
                : "bg-primary text-primary-foreground",
            )}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const fmt = (iso: string) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";
