import logoAsset from "@/assets/avaahan_logo.png.asset.json";
import bannerAsset from "@/assets/avaahan_banner.png.asset.json";
import type { EventConfig } from "@/types";

/**
 * Central event identity + rules. Every editable value here is also editable
 * from Admin → Settings (stored values override these defaults).
 * The Ideathon's own name is not final yet — keep it neutral until supplied.
 */
export const EVENT_ASSETS = {
  logo: logoAsset.url,
  banner: bannerAsset.url,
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
    "An intra-college Ideathon organised by Phoenix, the official tech club of NSEC, as part of Avaahan '26. Form a team, register, and find out your domain live at the allocation lottery.",
  footerNote: "",
  heroFont: "Bangers",
  registrationCapacity: 20,
  minTeamSize: 2,
  maxTeamSize: 4,
  domainCount: 10,
  teamsPerDomain: 2,
  registrationIdPrefix: "AVH-IDEA",
};

export const STORAGE_KEYS = {
  app: "ideathon_app_v1",
  auth: "ideathon_auth_v1",
  session: "ideathon_session_v1",
};

export const SCHEMA_VERSION = 1;
