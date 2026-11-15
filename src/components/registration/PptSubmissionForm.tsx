import { useState, useEffect } from "react";
import { Upload, ExternalLink, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface Team {
  id: string;
  registrationId: string;
  name: string;
  hasPpt: boolean;
}

interface PptSubmissionFormProps {
  onSubmit: (data: {
    registrationId: string;
    email: string;
    pptLink: string;
  }) => Promise<{ error?: string; success?: boolean }>;
  isOpen: boolean;
}

export function PptSubmissionForm({ onSubmit, isOpen }: PptSubmissionFormProps) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [registrationId, setRegistrationId] = useState("");
  const [email, setEmail] = useState("");
  const [pptLink, setPptLink] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ error?: string; success?: boolean } | null>(null);

  // Fetch teams list on mount
  useEffect(() => {
    const fetchTeams = async () => {
      try {
        const { getApiUrl } = await import("@/lib/api");
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/api/teams?limit=1000`);

        if (response.ok) {
          const data = await response.json();
          const teamsList: Team[] = data.teams.map((t: any) => ({
            id: t.id,
            registrationId: t.registration_id,
            name: t.name,
            hasPpt: !!t.ppt_link,
          }));
          setTeams(teamsList.sort((a, b) => a.registrationId.localeCompare(b.registrationId)));
        }
      } catch (err) {
        console.error("Failed to fetch teams:", err);
      } finally {
        setLoadingTeams(false);
      }
    };

    fetchTeams();
  }, []);

  const selectedTeam = teams.find((t) => t.registrationId === registrationId);
  const alreadySubmitted = selectedTeam?.hasPpt ?? false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alreadySubmitted) return; // block double submission
    setSubmitting(true);
    setResult(null);

    try {
      const res = await onSubmit({ registrationId, email, pptLink });
      setResult(res);

      if (res.success) {
        // Clear form on success
        setRegistrationId("");
        setEmail("");
        setPptLink("");
      }
    } catch (err) {
      setResult({ error: err instanceof Error ? err.message : "Submission failed" });
    } finally {
      setSubmitting(false);
    }
  };

  // Check if submission window is closed
  if (!isOpen) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <AlertCircle className="size-12 text-muted-foreground" />
        <h3 className="font-hero text-4xl text-primary">Submission Window Closed</h3>
        <p className="max-w-sm text-muted-foreground">
          PPT submission is currently closed. Please check back later or contact the organizers for
          more information.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="ppt-team-select" className="text-sm font-bold uppercase tracking-wider">
          Select Your Team <span className="text-destructive">*</span>
        </Label>
        {loadingTeams ? (
          <div className="flex items-center gap-2 p-3 border-2 border-input rounded-md">
            <Loader2 className="size-4 animate-spin" />
            <span className="text-sm text-muted-foreground">Loading teams...</span>
          </div>
        ) : (
          <Select value={registrationId} onValueChange={setRegistrationId} disabled={submitting}>
            <SelectTrigger id="ppt-team-select" className="font-mono">
              <SelectValue placeholder="Choose your team" />
            </SelectTrigger>
            <SelectContent>
              {teams.map((team) => (
                <SelectItem
                  key={team.id}
                  value={team.registrationId}
                  className="font-mono"
                  disabled={team.hasPpt}
                >
                  {team.registrationId} - {team.name}
                  {team.hasPpt ? " ✓ Already submitted" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <p className="text-xs text-muted-foreground">Select your team from the dropdown list</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ppt-email" className="text-sm font-bold uppercase tracking-wider">
          Team Leader Email <span className="text-destructive">*</span>
        </Label>
        <Input
          id="ppt-email"
          type="email"
          placeholder="leader@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={submitting}
        />
        <p className="text-xs text-muted-foreground">
          Must match the email provided during registration
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ppt-link" className="text-sm font-bold uppercase tracking-wider">
          PPT Drive Link (PDF only) <span className="text-destructive">*</span>
        </Label>
        <Input
          id="ppt-link"
          type="url"
          placeholder="https://drive.google.com/..."
          value={pptLink}
          onChange={(e) => setPptLink(e.target.value)}
          required
          disabled={submitting || alreadySubmitted}
        />
        <p className="text-xs text-muted-foreground">
          Share your Google Drive link with "Anyone with the link can view" access.{" "}
          <strong>Format: PDF only.</strong>
        </p>
      </div>

      {alreadySubmitted && (
        <div className="brut-sm flex items-start gap-3 bg-amber-50 border-2 border-amber-600 p-4">
          <AlertCircle className="size-5 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <p className="font-bold text-sm text-amber-900">Already submitted</p>
            <p className="text-sm mt-1 text-amber-800">
              Your team has already submitted a PPT. Only one submission is allowed per team.
              Contact the organizers if you need to update it.
            </p>
          </div>
        </div>
      )}

      {result?.error && (
        <div
          className="brut-sm flex items-start gap-3 bg-red-100 border-2 border-red-700 p-4"
          style={{ color: "#7f1d1d" }}
        >
          <AlertCircle className="size-5 shrink-0 mt-0.5" style={{ color: "#dc2626" }} />
          <div>
            <p className="font-bold text-sm" style={{ color: "#7f1d1d" }}>
              Submission failed
            </p>
            <p className="text-sm mt-1" style={{ color: "#7f1d1d" }}>
              {result.error}
            </p>
          </div>
        </div>
      )}

      {result?.success && (
        <div
          className="brut-sm flex items-start gap-3 bg-green-100 border-2 border-green-700 p-4"
          style={{ color: "#14532d" }}
        >
          <CheckCircle className="size-5 shrink-0 mt-0.5" style={{ color: "#16a34a" }} />
          <div>
            <p className="font-bold text-sm" style={{ color: "#14532d" }}>
              PPT submitted successfully!
            </p>
            <p className="text-sm mt-1" style={{ color: "#14532d" }}>
              Your presentation link has been recorded. You can update it anytime using this form.
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <Button
          type="submit"
          disabled={submitting || !registrationId || !email || !pptLink || alreadySubmitted}
          className="flex-1"
        >
          <Upload className="size-4" />
          {submitting ? "Submitting..." : "Submit PPT Link"}
        </Button>
      </div>

      <div className="brut-sm bg-haldi/20 border-2 border-haldi p-4 text-sm">
        <p className="font-bold text-xs uppercase tracking-wider mb-2">Important Notes:</p>
        <ul className="space-y-1 text-xs">
          <li className="flex gap-2">
            <span className="text-haldi">•</span>
            <span>Make sure your Drive link is publicly accessible</span>
          </li>
          <li className="flex gap-2">
            <span className="text-haldi">•</span>
            <span>
              <strong>Format: PDF only.</strong> No PPTX, no Google Slides links.
            </span>
          </li>
          <li className="flex gap-2">
            <span className="text-haldi">•</span>
            <span>
              <strong>One submission per team.</strong> You cannot resubmit — contact organizers to
              update.
            </span>
          </li>
          <li className="flex gap-2">
            <span className="text-haldi">•</span>
            <span>Your submission will appear in the admin dashboard instantly</span>
          </li>
        </ul>
      </div>
    </form>
  );
}
