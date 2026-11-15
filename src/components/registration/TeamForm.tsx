import { useState } from "react";
import { Minus, Plus, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FieldErrors, RegistrationInput } from "@/lib/validation";
import { cn } from "@/lib/utils";

interface Props {
  initial?: RegistrationInput;
  minSize: number;
  maxSize: number;
  submitLabel: string;
  disabled?: boolean;
  onSubmit: (
    input: RegistrationInput,
  ) => Promise<{ fieldErrors?: FieldErrors; error?: string } | void>;
  compact?: boolean;
}

const emptyMembers = (n: number) =>
  Array.from({ length: n }, () => ({ name: "", email: "", academicYear: "", branch: "" }));

export function Field({
  id,
  label,
  error,
  children,
  hint,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-bold uppercase tracking-wider">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-err`} role="alert" className="text-xs font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputCls = (err?: string) =>
  cn(
    "h-12 w-full rounded-none border-2 border-ink bg-card px-3 text-base sm:text-sm outline-none transition-shadow focus:shadow-hard-sm focus:bg-background",
    err && "border-destructive bg-destructive/5",
  );

export const selectCls = (err?: string) =>
  cn(
    "h-12 w-full rounded-none border-2 border-ink bg-card px-3 text-base sm:text-sm outline-none transition-shadow focus:shadow-hard-sm focus:bg-background appearance-none cursor-pointer",
    err && "border-destructive bg-destructive/5",
  );

export function TeamForm({
  initial,
  minSize,
  maxSize,
  submitLabel,
  disabled,
  onSubmit,
  compact,
}: Props) {
  const [teamName, setTeamName] = useState(initial?.teamName ?? "");
  const [leaderPhone, setLeaderPhone] = useState(initial?.leaderPhone ?? "");
  const [members, setMembers] = useState(initial?.members ?? emptyMembers(minSize));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const setMember = (i: number, key: "name" | "email" | "academicYear" | "branch", v: string) =>
    setMembers((m) => m.map((x, j) => (j === i ? { ...x, [key]: v } : x)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || disabled) return;
    setBusy(true);
    setFormError(undefined);
    setErrors({});
    try {
      const res = await onSubmit({ teamName, leaderPhone, members });
      if (res?.fieldErrors) {
        setErrors(res.fieldErrors);
        const first = Object.keys(res.fieldErrors)[0];
        setTimeout(() => {
          document
            .getElementById(`f-${first.replace(/\./g, "-")}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
          document.getElementById(`f-${first.replace(/\./g, "-")}`)?.focus();
        }, 100);
      }
      setFormError(res?.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <fieldset disabled={disabled || busy} className="flex flex-col gap-6">
        <div className={cn("grid gap-4", !compact && "md:grid-cols-2")}>
          <Field id="f-teamName" label="Team name" error={errors.teamName}>
            <input
              id="f-teamName"
              className={inputCls(errors.teamName)}
              value={teamName}
              maxLength={40}
              onChange={(e) => setTeamName(e.target.value)}
              aria-invalid={!!errors.teamName}
              autoComplete="off"
            />
          </Field>
          <Field
            id="f-leaderPhone"
            label="Leader phone"
            error={errors.leaderPhone}
            hint="10-digit Indian mobile"
          >
            <input
              id="f-leaderPhone"
              className={inputCls(errors.leaderPhone)}
              value={leaderPhone}
              inputMode="tel"
              onChange={(e) => setLeaderPhone(e.target.value)}
              aria-invalid={!!errors.leaderPhone}
              autoComplete="tel"
              placeholder="98XXXXXXXX"
            />
          </Field>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-y-2 border-dashed border-ink py-3">
          <p className="text-sm font-bold uppercase tracking-wider">
            Team members · <span className="font-mono text-base">{members.length}</span>/{maxSize}
          </p>
          <div className="flex w-full sm:w-auto gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={members.length <= minSize}
              onClick={() => setMembers((m) => m.slice(0, -1))}
              aria-label="Remove last member"
              className="flex-1 sm:flex-none h-10 touch-manipulation"
            >
              <Minus className="size-4" /> Remove
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={members.length >= maxSize}
              onClick={() =>
                setMembers((m) => [...m, { name: "", email: "", academicYear: "", branch: "" }])
              }
              className="flex-1 sm:flex-none h-10 touch-manipulation font-bold"
            >
              <Plus className="size-4" /> Add member
            </Button>
          </div>
        </div>
        {errors.teamSize && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {errors.teamSize}
          </p>
        )}

        <ol className="flex flex-col gap-4">
          {members.map((m, i) => (
            <li
              key={i}
              className={cn(
                "relative border-2 border-ink p-3.5 sm:p-5",
                i === 0 ? "bg-secondary/30" : "bg-card",
              )}
            >
              <span
                className={cn(
                  "absolute -top-3 left-3 border-2 border-ink px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider",
                  i === 0 ? "bg-primary text-primary-foreground shadow-hard-sm" : "bg-card",
                )}
              >
                {i === 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <Crown className="size-3" /> Team leader
                  </span>
                ) : (
                  `Member ${i + 1}${i >= minSize ? " · optional" : ""}`
                )}
              </span>
              <div className={cn("mt-3 grid gap-3.5", !compact && "sm:grid-cols-2")}>
                <Field
                  id={`f-members-${i}-name`}
                  label="Full name"
                  error={errors[`members.${i}.name`]}
                >
                  <input
                    id={`f-members-${i}-name`}
                    className={inputCls(errors[`members.${i}.name`])}
                    value={m.name}
                    onChange={(e) => setMember(i, "name", e.target.value)}
                    autoComplete={i === 0 ? "name" : "off"}
                    placeholder="Full name"
                  />
                </Field>
                <Field
                  id={`f-members-${i}-email`}
                  label="Email address"
                  error={errors[`members.${i}.email`]}
                >
                  <input
                    id={`f-members-${i}-email`}
                    type="email"
                    className={inputCls(errors[`members.${i}.email`])}
                    value={m.email}
                    onChange={(e) => setMember(i, "email", e.target.value)}
                    autoComplete={i === 0 ? "email" : "off"}
                    placeholder="example@college.edu"
                  />
                </Field>
                <Field
                  id={`f-members-${i}-academicYear`}
                  label="Academic Year"
                  error={errors[`members.${i}.academicYear`]}
                >
                  <div className="relative">
                    <select
                      id={`f-members-${i}-academicYear`}
                      className={selectCls(errors[`members.${i}.academicYear`])}
                      value={m.academicYear}
                      onChange={(e) => setMember(i, "academicYear", e.target.value)}
                    >
                      <option value="">-- Select Year --</option>
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink">
                      ▼
                    </div>
                  </div>
                </Field>
                <Field
                  id={`f-members-${i}-branch`}
                  label="Branch (e.g. CSE, ECE, IT, ME)"
                  error={errors[`members.${i}.branch`]}
                >
                  <input
                    id={`f-members-${i}-branch`}
                    className={inputCls(errors[`members.${i}.branch`])}
                    value={m.branch}
                    onChange={(e) => setMember(i, "branch", e.target.value)}
                    placeholder="CSE, ECE, IT, EE, ME, CE..."
                  />
                </Field>
              </div>
            </li>
          ))}
        </ol>
      </fieldset>

      {formError && (
        <p
          role="alert"
          className="border-2 border-red-700 bg-red-100 px-4 py-3 text-sm font-bold"
          style={{ color: "#7f1d1d" }}
        >
          {formError}
        </p>
      )}
      <Button
        type="submit"
        size={compact ? "lg" : "xl"}
        disabled={disabled || busy}
        className="w-full"
      >
        {busy ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
