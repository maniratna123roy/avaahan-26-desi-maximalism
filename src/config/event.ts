import type { EventConfig } from "@/types";

/**
 * Central event identity + rules. Every editable value here is also editable
 * from Admin → Settings (stored values override these defaults).
 * The Ideathon's own name is not final yet — keep it neutral until supplied.
 */
export const EVENT_ASSETS = {
  logo: "/avaahan_logo.png",
  banner: "/avaahan_banner.png",
  ideathonLogo: "/दिमाग-এ-Dangal Comic Logo.png",
};

export const DEFAULT_CONFIG: EventConfig = {
  eventName: "Ideathon",
  tagline: "",
  parentEventName: "Avaahan '26",
  organiserName: "Phoenix — Official Tech Club of NSEC",
  institutionName: "Netaji Subhash Engineering College, Kolkata",
  eventDates: "",
  venue: "",
  description:
    "An intra-college Ideathon organised by Phoenix, the official tech club of NSEC, as part of Avahaan '26. Form a team, register, and find out your domain live at the allocation lottery.",
  footerNote: "",
  heroFont: "Bangers",
  registrationCapacity: 100,
  minTeamSize: 2,
  maxTeamSize: 3,
  domainCount: 10,
  teamsPerDomain: 999,
  registrationIdPrefix: "AVH-IDEA",
  canvaTemplateLink: "https://www.canva.com/design/DAHZ-IH-rHs/QOWYZYcZNi3jcsyVFs0v0g/edit", // Replace with actual Canva link
};

export const STORAGE_KEYS = {
  app: "ideathon_app_v1",
  auth: "ideathon_auth_v1",
  session: "ideathon_session_v1",
};

export const SCHEMA_VERSION = 1;

/**
 * Display name conversion: converts "Avaahan" to "Avahaan" for UI display only.
 * This keeps all files unchanged while showing the correct name in the interface.
 */
export function displayEventName(text: string): string {
  return text.replace(/Avaahan/g, "Avahaan").replace(/avaahan/g, "avahaan");
}

