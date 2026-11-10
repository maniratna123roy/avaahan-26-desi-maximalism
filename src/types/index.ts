export interface EventConfig {
  eventName: string;
  tagline: string;
  parentEventName: string;
  organiserName: string;
  institutionName: string;
  eventDates: string;
  venue: string;
  description: string;
  footerNote: string;
  heroFont: string;
  registrationCapacity: number;
  minTeamSize: number;
  maxTeamSize: number;
  domainCount: number;
  teamsPerDomain: number;
  registrationIdPrefix: string;
  canvaTemplateLink: string;
}

export interface Member {
  id: string;
  name: string;
  email: string;
  academicYear: string;
  branch: string;
  isLeader: boolean;
}

export interface Team {
  id: string;
  registrationId: string;
  name: string;
  leaderPhone: string;
  members: Member[]; // members[0] is always the leader
  createdAt: string;
  updatedAt: string;
  pptLink?: string;
  pptSubmittedAt?: string;
  isFinalist?: boolean;
  selectedForFinaleAt?: string;
}

export interface Domain {
  id: string;
  name: string;
  description: string;
  order: number;
  capacity: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AssignmentStatus = "confirmed" | "revoked";

export interface Assignment {
  id: string;
  teamId: string;
  domainId: string;
  confirmedAt: string;
  status: AssignmentStatus;
  revokedAt?: string;
  revokedReason?: string;
  domainLabel: string;
  teamLabel: string;
  teamRegistrationId: string;
  drawId: string;
}

export type ActivityType =
  | "team_registered"
  | "team_edited"
  | "team_deleted"
  | "domain_updated"
  | "domain_added"
  | "assignment_confirmed"
  | "assignment_revoked"
  | "registration_opened"
  | "registration_closed"
  | "settings_updated"
  | "data_reset"
  | "backup_imported";

export interface Activity {
  id: string;
  type: ActivityType;
  entityId?: string;
  timestamp: string;
  description: string;
}

export interface AppSettings {
  registrationOpen: boolean;
  soundEnabled: boolean;
  pptSubmissionOpen: boolean;
  resultsRevealed: boolean;
}

export interface AppState {
  version: number;
  config: EventConfig;
  settings: AppSettings;
  teams: Team[];
  domains: Domain[];
  assignments: Assignment[];
  activity: Activity[];
  registrationSequence: number;
}

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

export type RegistrationState = "open" | "closed" | "full";
