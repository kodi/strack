/**
 * Facts the legal pages (/privacy-policy, /terms, /copyright, /credits) share. Change them
 * here, and bump `LEGAL_UPDATED` whenever the wording of a page changes in substance.
 */

export const LEGAL_UPDATED = "2026-12-05";

export const OPERATOR_NAME = "Dragan Bajcic";
export const OPERATOR_COUNTRY = "Serbia";

export const LEGAL_EMAIL = "legal@strack.fm";
export const X_HANDLE = "kodisha";
export const X_URL = `https://x.com/${X_HANDLE}`;

export const SOURCE_URL = "https://github.com/kodi/strack";
export const ISSUES_URL = `${SOURCE_URL}/issues`;

/** Serbia's data-protection supervisory authority (Poverenik). */
export const SERBIAN_DPA_NAME =
  "Commissioner for Information of Public Importance and Personal Data Protection";
export const SERBIAN_DPA_URL = "https://www.poverenik.rs/en/";

export const LEGAL_PAGES = [
  { to: "/privacy-policy", label: "Privacy" },
  { to: "/terms", label: "Terms" },
  { to: "/copyright", label: "Copyright" },
  { to: "/credits", label: "Credits" },
] as const;
