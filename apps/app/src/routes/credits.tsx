import { createFileRoute } from "@tanstack/react-router";
import { Code, DataTable, Ext, LegalPage, List, Section } from "@/components/legal/LegalPage";
import { APP_VERSION } from "@/lib/changelog";
import { SOURCE_URL } from "@/lib/legal";

export const Route = createFileRoute("/credits")({
  component: CreditsPage,
});

const SAMPLE_SOURCES = [
  {
    name: "Dirt-Samples",
    by: "TidalCycles community",
    href: "https://github.com/tidalcycles/Dirt-Samples",
  },
  {
    name: "uzu-drumkit",
    by: "TidalCycles / uzu",
    href: "https://github.com/tidalcycles/uzu-drumkit",
  },
  {
    name: "dough-samples: drum machines, piano, VCSL, mridangam",
    by: "Felix Roos and the original sample authors",
    href: "https://github.com/felixroos/dough-samples",
  },
  {
    name: "WebAudioFont soundfonts (General MIDI instruments)",
    by: "Sergey Surikov, packaged by Felix Roos",
    href: "https://github.com/felixroos/webaudiofontdata",
  },
];

const LIBRARIES: { name: string; license: string; href: string }[] = [
  {
    name: "Strudel (@strudel/*)",
    license: "AGPL-3.0-or-later",
    href: "https://codeberg.org/uzu/strudel",
  },
  { name: "React", license: "MIT", href: "https://react.dev/" },
  { name: "TanStack Router & Query", license: "MIT", href: "https://tanstack.com/" },
  { name: "CodeMirror", license: "MIT", href: "https://codemirror.net/" },
  { name: "Tailwind CSS", license: "MIT", href: "https://tailwindcss.com/" },
  { name: "Lucide icons", license: "ISC", href: "https://lucide.dev/" },
  { name: "Hono", license: "MIT", href: "https://hono.dev/" },
  { name: "Better Auth", license: "MIT", href: "https://www.better-auth.com/" },
  { name: "Drizzle ORM", license: "Apache-2.0", href: "https://orm.drizzle.team/" },
  { name: "Zod", license: "MIT", href: "https://zod.dev/" },
  { name: "Acorn", license: "MIT", href: "https://github.com/acornjs/acorn" },
  { name: "Vite", license: "MIT", href: "https://vite.dev/" },
  {
    name: "iTerm2-Color-Schemes (Ghostty themes)",
    license: "MIT",
    href: "https://github.com/mbadolato/iTerm2-Color-Schemes",
  },
  {
    name: "Sheprd (PK theme & Ghostty theming inspiration)",
    license: "Apache-2.0",
    href: "https://github.com/sheprd-labs/sheprd",
  },
];

function CreditsPage() {
  return (
    <LegalPage
      title="Credits & Open Source"
      summary={
        <p>
          Strack stands on the shoulders of Strudel, TidalCycles and the people who recorded and
          shared the sounds it plays. Its own code is free software: you can read it, run it and
          change it.
        </p>
      }
    >
      <Section id="source" title="Source code">
        <p>
          Strack is licensed under the{" "}
          <Ext href="https://www.gnu.org/licenses/agpl-3.0.html">
            GNU Affero General Public License v3.0 or later
          </Ext>
          . The complete source of the version running here (v{APP_VERSION}) is at{" "}
          <Ext href={`${SOURCE_URL}/tree/v${APP_VERSION}`}>
            github.com/kodi/strack @ v{APP_VERSION}
          </Ext>
          , and the latest development code at <Ext href={SOURCE_URL}>github.com/kodi/strack</Ext>.
          If you run a modified version for others over a network, the AGPL asks you to offer them
          your source too.
        </p>
      </Section>

      <Section id="strudel" title="Strudel">
        <p>
          Strack's sound engine, pattern language and mini-notation are{" "}
          <Ext href="https://strudel.cc/">Strudel</Ext>, created by Felix Roos and the Strudel
          contributors, itself a JavaScript port of the ideas behind{" "}
          <Ext href="https://tidalcycles.org/">TidalCycles</Ext> by Alex McLean and community.
          Strudel is licensed under AGPL-3.0-or-later. Strack is an independent project and isn't
          affiliated with or endorsed by Strudel or TidalCycles.
        </p>
      </Section>

      <Section id="sounds" title="Sounds">
        <p>
          When you play, Strack loads sample libraries and soundfonts directly from their public
          repositories. All credit belongs to their authors; licenses vary by library, so check each
          repository before releasing music commercially.
        </p>
        <DataTable
          rows={SAMPLE_SOURCES.map((s) => ({
            what: s.name,
            detail: (
              <>
                {s.by} · <Ext href={s.href}>{s.href.replace("https://", "")}</Ext>
              </>
            ),
          }))}
        />
      </Section>

      <Section id="themes" title="Themes">
        <p>
          Alongside <Code>Strack Dark</Code>, Strack bundles 32 Ghostty color schemes from{" "}
          <Ext href="https://github.com/mbadolato/iTerm2-Color-Schemes">iTerm2-Color-Schemes</Ext>{" "}
          (MIT License; individual scheme copyrights belong to their authors) and the{" "}
          <Code>PK</Code> theme from <Ext href="https://github.com/sheprd-labs/sheprd">sheprd</Ext>{" "}
          (Apache-2.0). Full attribution is in{" "}
          <Ext href={`${SOURCE_URL}/blob/main/apps/app/src/assets/themes/THEMES-NOTICE.md`}>
            <Code>THEMES-NOTICE.md</Code>
          </Ext>
          .
        </p>
      </Section>

      <Section id="libraries" title="Libraries">
        <p>Strack is built with these open-source projects, among others:</p>
        <List className="sm:columns-2 sm:gap-8">
          {LIBRARIES.map((lib) => (
            <li key={lib.name} className="break-inside-avoid">
              <Ext href={lib.href}>{lib.name}</Ext>{" "}
              <span className="text-muted">({lib.license})</span>
            </li>
          ))}
        </List>
        <p>
          The full dependency list, with exact versions, is in the repository's{" "}
          <Ext href={`${SOURCE_URL}/blob/main/apps/app/package.json`}>
            <Code>package.json</Code>
          </Ext>{" "}
          files.
        </p>
      </Section>
    </LegalPage>
  );
}
