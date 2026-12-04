/**
 * The repo-root CHANGELOG.md, bundled as text and parsed for the WHAT'S NEW dialog.
 * The file is the single source of truth: the app version shown in the UI is its newest entry.
 *
 * Understood subset of Markdown: `## [x.y.z] - YYYY-MM-DD` releases, `### Section` headings,
 * `- ` bullets (continuation lines are joined), and free paragraphs under a release.
 * Inline `code`, **bold** and [links](url) are rendered by the dialog.
 */
import raw from "../../../../CHANGELOG.md?raw";

export interface ChangelogSection {
  title: string;
  items: string[];
}

export interface ChangelogRelease {
  version: string;
  date: string;
  notes: string[];
  sections: ChangelogSection[];
}

const RELEASE_RE = /^##\s+\[?([^\]\s]+)\]?(?:\s+[-–—]\s+(\S+))?/;

export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = [];
  let release: ChangelogRelease | null = null;
  let section: ChangelogSection | null = null;
  // Where a continuation line goes: the last bullet or the last paragraph.
  let last: { list: string[]; index: number } | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const releaseMatch = RELEASE_RE.exec(line);
    if (releaseMatch) {
      const next: ChangelogRelease = {
        version: releaseMatch[1] ?? "",
        date: releaseMatch[2] ?? "",
        notes: [],
        sections: [],
      };
      releases.push(next);
      release = next;
      section = null;
      last = null;
      continue;
    }
    if (!release) continue;

    const trimmed = line.trim();
    if (trimmed === "") {
      last = null;
      continue;
    }
    if (trimmed.startsWith("### ")) {
      section = { title: trimmed.slice(4).trim(), items: [] };
      release.sections.push(section);
      last = null;
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const list = section ? section.items : release.notes;
      list.push(trimmed.replace(/^[-*]\s+/, ""));
      last = { list, index: list.length - 1 };
      continue;
    }
    if (last) {
      last.list[last.index] += ` ${trimmed}`;
      continue;
    }
    const list = section ? section.items : release.notes;
    list.push(trimmed);
    last = { list, index: list.length - 1 };
  }
  return releases;
}

export const CHANGELOG: ChangelogRelease[] = parseChangelog(raw);

/** The current app version: the newest changelog entry. */
export const APP_VERSION: string = CHANGELOG[0]?.version ?? "0.0.0";

const SEEN_KEY = "strack:lastSeenVersion";

export function hasUnseenChangelog(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== APP_VERSION;
  } catch {
    return false;
  }
}

export function markChangelogSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, APP_VERSION);
  } catch {
    // Storage off or full: the dot just stays.
  }
}
