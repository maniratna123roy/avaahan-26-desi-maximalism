import type { EventConfig, Team } from "@/types";

export interface MemberInput {
  name: string;
  email: string;
  academicYear: string;
  branch: string;
}

export interface RegistrationInput {
  teamName: string;
  leaderPhone: string;
  members: MemberInput[]; // members[0] = leader
}

export type FieldErrors = Record<string, string>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Letters (any script), spaces, dots, hyphens, apostrophes.
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'\-]*$/u;

export const normaliseSpaces = (s: string) => s.trim().replace(/\s+/g, " ");
export const normaliseEmail = (s: string) => s.trim().toLowerCase();
export const normaliseTeamName = (s: string) => normaliseSpaces(s).toLowerCase();

/** Accepts 10-digit Indian mobiles (6–9 start), optional +91 / 91 / 0 prefix, spaces or dashes. */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, "");
  const m = digits.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
  return m ? m[1] : null;
}

export function validateRegistration(
  input: RegistrationInput,
  config: Pick<EventConfig, "minTeamSize" | "maxTeamSize">,
  existingTeams: Team[],
  excludeTeamId?: string,
): { errors: FieldErrors; clean?: RegistrationInput } {
  const errors: FieldErrors = {};
  const teamName = normaliseSpaces(input.teamName);
  if (!teamName) errors.teamName = "Team name is required.";
  else if (teamName.length < 2) errors.teamName = "Team name must be at least 2 characters.";
  else if (teamName.length > 40) errors.teamName = "Team name must be 40 characters or fewer.";

  const phone = normalisePhone(input.leaderPhone);
  if (!input.leaderPhone.trim()) errors.leaderPhone = "Leader phone number is required.";
  else if (!phone) errors.leaderPhone = "Enter a valid 10-digit Indian mobile number.";

  const members = input.members.map((m) => ({
    name: normaliseSpaces(m.name),
    email: normaliseEmail(m.email),
    academicYear: normaliseSpaces(m.academicYear),
    branch: normaliseSpaces(m.branch),
  }));

  if (members.length < config.minTeamSize)
    errors.teamSize = `A team needs at least ${config.minTeamSize} members.`;
  if (members.length > config.maxTeamSize)
    errors.teamSize = `A team can have at most ${config.maxTeamSize} members.`;

  const seen = new Map<string, number>();
  members.forEach((m, i) => {
    const who = i === 0 ? "Team leader" : `Member ${i + 1}`;
    if (!m.name) errors[`members.${i}.name`] = `${who}'s name is required.`;
    else if (m.name.length > 60) errors[`members.${i}.name`] = "Name is too long.";
    else if (!NAME_RE.test(m.name))
      errors[`members.${i}.name`] = "Use letters, spaces, dots, hyphens or apostrophes only.";
    if (!m.email) errors[`members.${i}.email`] = `${who}'s email is required.`;
    else if (!EMAIL_RE.test(m.email) || m.email.length > 120)
      errors[`members.${i}.email`] = "Enter a valid email address.";
    else if (seen.has(m.email))
      errors[`members.${i}.email`] = `This email is already used by ${
        seen.get(m.email) === 0 ? "the team leader" : `member ${seen.get(m.email)! + 1}`
      } in this team.`;
    else seen.set(m.email, i);

    if (!m.academicYear)
      errors[`members.${i}.academicYear`] = `${who}'s academic year is required.`;
    if (!m.branch) errors[`members.${i}.branch`] = `${who}'s branch is required.`;
  });

  const others = existingTeams.filter((t) => t.id !== excludeTeamId);
  if (teamName && others.some((t) => normaliseTeamName(t.name) === teamName.toLowerCase()))
    errors.teamName = "A team with this name is already registered. Choose another name.";

  const takenEmails = new Set(others.flatMap((t) => t.members.map((m) => normaliseEmail(m.email))));
  members.forEach((m, i) => {
    if (m.email && !errors[`members.${i}.email`] && takenEmails.has(m.email))
      errors[`members.${i}.email`] = "This email is already registered with another team.";
  });

  if (Object.keys(errors).length) return { errors };
  return { errors, clean: { teamName, leaderPhone: phone!, members } };
}
