import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Code,
  DataTable,
  Ext,
  LegalPage,
  List,
  Mail,
  Section,
  SubHeading,
} from "@/components/legal/LegalPage";
import {
  OPERATOR_COUNTRY,
  OPERATOR_NAME,
  SERBIAN_DPA_NAME,
  SERBIAN_DPA_URL,
  SOURCE_URL,
  X_HANDLE,
  X_URL,
} from "@/lib/legal";

export const Route = createFileRoute("/privacy-policy")({
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      summary={
        <ul>
          <li>
            <strong>No account? Nothing about you is stored on our servers.</strong> Your songs live
            in your own browser.
          </li>
          <li>
            Signing in is optional. If you do, we keep your name, profile picture, email (GitHub
            only), sign-in sessions and the songs you choose to save to the cloud.
          </li>
          <li>No ads, no tracking cookies, no selling or renting your data. Ever.</li>
          <li>
            You can delete your account, along with every cloud song and share link, from{" "}
            <strong>Settings</strong> in the account menu at any time.
          </li>
        </ul>
      }
    >
      <Section id="who" title="1. Who we are">
        <p>
          Strack (<Code>strack.fm</Code>) is a free, open-source music live-coding app run by{" "}
          {OPERATOR_NAME}, an individual based in {OPERATOR_COUNTRY} ("we", "us"). We are the
          controller of the personal data described here.
        </p>
        <p>
          Contact for anything in this policy: <Mail subject="Privacy" />. You can also reach us as{" "}
          <Ext href={X_URL}>@{X_HANDLE}</Ext> on X, but please don't post personal details publicly;
          email is best for privacy requests.
        </p>
      </Section>

      <Section id="without-account" title="2. Using Strack without an account">
        <p>
          Strack is built to work entirely in your browser. Playing, editing, mixing, organizing and
          exporting songs needs no account and sends none of your songs to us.
        </p>
        <List>
          <li>
            <strong>Your songs, folders and settings</strong> are kept in your browser's local
            storage (keys starting with <Code>strack:</Code>). They stay on your device and are
            deleted if you clear your browser's site data.
          </li>
          <li>
            <strong>Long share links</strong> (the ones that contain the whole song) put the song in
            the part of the URL after <Code>#</Code>, which browsers never send to a server.
          </li>
          <li>
            <strong>Song files</strong> you export or import (<Code>.strack.json</Code>) are handled
            by your browser and never uploaded.
          </li>
        </List>
        <p>
          Like any website, loading Strack means your browser connects to the services below, which
          see your IP address and basic browser information as part of delivering the content. See{" "}
          <a href="#third-parties">section 6</a>.
        </p>
      </Section>

      <Section id="with-account" title="3. What we store if you sign in">
        <p>
          Signing in with GitHub or X is optional and unlocks cloud saves and short share links. We
          never see or store your GitHub or X password.
        </p>
        <DataTable
          rows={[
            {
              what: "Profile",
              detail: (
                <>
                  Your display name, profile picture URL and account ID from the provider you chose.
                  From GitHub we also receive your email address. X doesn't share an email with us,
                  so we store a placeholder instead.
                </>
              ),
            },
            {
              what: "Provider tokens",
              detail: (
                <>
                  The access token issued by GitHub or X at sign-in, stored encrypted. Strack does
                  not use it to call GitHub or X after you've signed in. X requires apps that read a
                  basic profile to also request "read posts" permission; we never read, store or
                  publish your posts.
                </>
              ),
            },
            {
              what: "Sessions",
              detail: (
                <>
                  For each device you sign in on: a session record with its IP address, browser user
                  agent and expiry time. We use it to keep you signed in and to protect your
                  account. A session expires after 7 days without use.
                </>
              ),
            },
            {
              what: "Cloud songs",
              detail: (
                <>
                  Only the songs you explicitly mark <strong>Save to cloud</strong>: their content
                  (patterns, code, mixer settings), title, tempo, sharing setting and
                  created/updated times. Songs you don't save to the cloud never leave your browser.
                </>
              ),
            },
          ]}
        />
        <p>
          Please don't put personal information in song titles or code. Anything in a song you share
          can be seen by whoever has the link.
        </p>
      </Section>

      <Section id="sharing" title="4. Short share links">
        <p>
          When you create a short link (<Code>strack.fm/p/…</Code>), anyone who has the link can
          open and play the song and see its title, your display name, your profile picture and when
          it was last updated. Links are long random IDs that can't practically be guessed, but
          whoever you send one to can pass it on.
        </p>
        <p>
          People who open your link can <strong>save a copy</strong> into their own browser. Using{" "}
          <strong>Make private</strong>, deleting the song from the cloud or deleting your account
          stops the link from working, but it can't remove copies others have already saved.
        </p>
      </Section>

      <Section id="purposes" title="5. Why we use your data, and our legal basis">
        <p>
          We follow the EU General Data Protection Regulation (GDPR) and Serbia's Law on Personal
          Data Protection, which closely mirrors it.
        </p>
        <List>
          <li>
            <strong>Running the features you asked for</strong> (signing in, cloud saves, syncing
            between devices, share links): necessary to provide the service to you (performance of a
            contract).
          </li>
          <li>
            <strong>Keeping Strack secure and working</strong> (session records, preventing abuse,
            fixing errors): our legitimate interest in running a safe service.
          </li>
          <li>
            <strong>Counting visits</strong> with privacy-friendly, aggregate analytics: our
            legitimate interest in knowing whether Strack is used and works well. It identifies no
            one; see below.
          </li>
          <li>
            <strong>Complying with the law</strong>, for example answering a valid legal request or
            a copyright notice: legal obligation.
          </li>
        </List>
        <p>
          We don't use your data for advertising or profiling, we don't make automated decisions
          about you, and we don't sell, rent or trade it.
        </p>
      </Section>

      <Section id="third-parties" title="6. Services we rely on">
        <DataTable
          rows={[
            {
              what: "Cloudflare",
              detail: (
                <>
                  Hosts the app, runs our server code and stores the database (accounts, sessions
                  and cloud songs). Cloudflare also provides our <strong>Web Analytics</strong>,
                  which uses no cookies or local storage and doesn't track you across sites: it
                  records page views, referrer, browser type, country and page-load speed in
                  aggregate.{" "}
                  <Ext href="https://www.cloudflare.com/privacypolicy/">
                    Cloudflare privacy policy
                  </Ext>
                </>
              ),
            },
            {
              what: "GitHub",
              detail: (
                <>
                  Sign-in, if you choose it. GitHub also hosts the sound sample libraries and
                  instrument soundfonts Strack loads when you play (
                  <Code>raw.githubusercontent.com</Code>, <Code>github.io</Code>), so GitHub sees
                  your IP address when sounds load, and it serves profile pictures on share pages.{" "}
                  <Ext href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
                    GitHub privacy statement
                  </Ext>
                </>
              ),
            },
            {
              what: "X",
              detail: (
                <>
                  Sign-in, if you choose it, and profile pictures on share pages.{" "}
                  <Ext href="https://x.com/en/privacy">X privacy policy</Ext>
                </>
              ),
            },
            {
              what: "strudel.cc",
              detail: (
                <>
                  Only if you use <strong>OPEN IN STRUDEL.CC</strong>: your song's code opens on the
                  Strudel website, an independent project with its own policies.
                </>
              ),
            },
          ]}
        />
        <p>
          These providers may process data outside your country, including in the United States.
          Where that happens they rely on recognized safeguards such as the European Commission's
          standard contractual clauses or the EU–US Data Privacy Framework.
        </p>
      </Section>

      <Section id="cookies" title="7. Cookies and browser storage">
        <p>
          Strack sets <strong>no cookies at all unless you sign in</strong>. When you sign in, our
          sign-in system (Better Auth) sets a few strictly necessary cookies, named{" "}
          <Code>better-auth.*</Code> (with a <Code>__Secure-</Code> prefix on the live site):
        </p>
        <List>
          <li>a session cookie that keeps you signed in (up to 7 days, renewed as you use it);</li>
          <li>a short-lived signed copy of your session (5 minutes) to make pages load faster;</li>
          <li>short-lived security cookies used only during the sign-in round trip.</li>
        </List>
        <p>
          Because these are essential for a feature you've asked for, they don't need a consent
          banner. We use no advertising, social-media or cross-site tracking cookies. Local storage
          is described in <a href="#without-account">section 2</a>.
        </p>
      </Section>

      <Section id="retention" title="8. How long we keep data">
        <List>
          <li>
            <strong>Account and cloud songs:</strong> until you delete them. Deleting a song from
            the cloud removes it right away; deleting your account removes your profile, sessions,
            provider tokens and every cloud song and share link right away.
          </li>
          <li>
            <strong>Sessions:</strong> a session stops working when you sign out or after 7 days
            without use. Its record has no other use and is deleted with your account.
          </li>
          <li>
            <strong>Backups:</strong> our database host keeps automatic point-in-time backups for up
            to 30 days, so deleted data fully disappears from backups within that time. We only
            restore a backup to recover from a fault, and we would re-apply any deletions.
          </li>
        </List>
      </Section>

      <Section id="rights" title="9. Your rights">
        <p>Wherever you live, you can ask us to:</p>
        <List>
          <li>
            <strong>Access</strong> the personal data we hold about you;
          </li>
          <li>
            <strong>Correct</strong> it if it's wrong;
          </li>
          <li>
            <strong>Delete</strong> it: open <strong>Settings</strong> from the account menu and use{" "}
            <strong>Delete account</strong>, or email us;
          </li>
          <li>
            <strong>Take it with you</strong>: export any song as a <Code>.strack.json</Code> file
            from SHARE & EXPORT, or ask us for a copy of everything;
          </li>
          <li>
            <strong>Object to</strong> or <strong>restrict</strong> how we use it.
          </li>
        </List>
        <p>
          Email <Mail subject="Privacy request" /> from an address we can link to your account, or
          tell us which account it is. We'll answer within one month. It's free.
        </p>
        <p>
          You can also complain to a data-protection authority: in Serbia, the{" "}
          <Ext href={SERBIAN_DPA_URL}>{SERBIAN_DPA_NAME}</Ext>; in the EU/EEA or UK, the authority
          where you live or work. We'd appreciate the chance to sort it out with you first.
        </p>
      </Section>

      <Section id="security" title="10. Security">
        <p>
          All traffic uses HTTPS. We store no passwords, provider tokens are encrypted, session
          cookies can't be read by page scripts, and every cloud request is checked against the
          signed-in owner. The code is open, so anyone can{" "}
          <Ext href={SOURCE_URL}>review how it works</Ext>.
        </p>
        <p>
          Songs are code that runs in your browser when you play them. Only play shared songs from
          people you trust; see the{" "}
          <Link
            to="/terms"
            hash="song-code"
            className="text-led-cyan underline decoration-led-cyan/40 underline-offset-2 hover:decoration-led-cyan"
          >
            Terms
          </Link>
          . If you find a security problem, please email <Mail subject="Security" /> rather than
          opening a public issue.
        </p>
      </Section>

      <Section id="children" title="11. Children">
        <p>
          Anyone can make music in Strack without an account. Accounts are only for people aged 16
          or older. If you believe a younger child has created an account, email us and we'll delete
          it.
        </p>
      </Section>

      <Section id="changes" title="12. Changes to this policy">
        <p>
          If we change what we collect or how we use it, we'll update this page and the date at the
          top, note it in the app's <strong>What's new</strong> list, and for significant changes
          tell signed-in users in the app before the change applies.
        </p>
        <SubHeading>Earlier versions</SubHeading>
        <p>
          Every version of this policy is kept in the{" "}
          <Ext href={`${SOURCE_URL}/commits/main/apps/app/src/routes/privacy-policy.tsx`}>
            public source history
          </Ext>
          .
        </p>
      </Section>
    </LegalPage>
  );
}
