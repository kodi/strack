import { createFileRoute, Link } from "@tanstack/react-router";
import { Code, Ext, LegalPage, List, Mail, Section } from "@/components/legal/LegalPage";
import { OPERATOR_COUNTRY, OPERATOR_NAME, SOURCE_URL, X_HANDLE, X_URL } from "@/lib/legal";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
});

const internalLink =
  "text-led-cyan underline decoration-led-cyan/40 underline-offset-2 hover:decoration-led-cyan";

function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      summary={
        <ul>
          <li>Strack is free and open source. Use it, and make whatever music you like.</li>
          <li>
            <strong>Your songs are yours.</strong> We only store and show them so the features you
            use work.
          </li>
          <li>
            Don't use Strack to break the law, infringe others' rights, or share harmful code.
          </li>
          <li>
            It's a hobby project provided as is. Keep backups of songs you care about, and watch
            your volume.
          </li>
        </ul>
      }
    >
      <Section id="agreement" title="1. The agreement">
        <p>
          These terms are an agreement between you and {OPERATOR_NAME}, an individual based in{" "}
          {OPERATOR_COUNTRY}, who runs Strack at <Code>strack.fm</Code> ("Strack", "we", "us"). By
          using Strack you accept them; if you don't, please don't use it. Our{" "}
          <Link to="/privacy-policy" className={internalLink}>
            Privacy Policy
          </Link>{" "}
          explains how we handle personal data.
        </p>
      </Section>

      <Section id="service" title="2. The service">
        <p>
          Strack is a free browser app for making music with code and a tracker-style interface,
          built on <Ext href="https://strudel.cc/">Strudel</Ext>. It is under active development:
          features can change, break or be removed, and we may pause or end the service. If we plan
          to shut down cloud features, we'll give signed-in users at least 30 days' notice in the
          app so they can export their songs, unless something outside our control makes that
          impossible.
        </p>
      </Section>

      <Section id="accounts" title="3. Accounts">
        <List>
          <li>
            Accounts are optional. You sign in with GitHub or X, whose own terms also apply to you.
          </li>
          <li>You must be at least 16 years old to create an account.</li>
          <li>
            You're responsible for what happens under your account. Tell us at <Mail /> if you think
            someone else has accessed it.
          </li>
          <li>
            You can delete your account at any time from the account menu. That removes your cloud
            songs and share links for good.
          </li>
        </List>
      </Section>

      <Section id="your-content" title="4. Your songs">
        <p>
          <strong>You keep all rights to the songs, patterns and code you make.</strong> We claim no
          ownership of them, or of any music you produce with Strack.
        </p>
        <p>
          When you save a song to the cloud or share it, you give us a worldwide, free,
          non-exclusive permission to store, copy, transmit and display it, only as needed to run
          Strack for you: syncing it to your devices and showing it to the people you share it with.
          This permission ends when you delete the song or your account, except for copies other
          people have already saved from a link you shared.
        </p>
        <p>
          By sharing a song you let people who open the link play it and save their own copy to
          edit. If you don't want that, don't create a link, or turn it off with{" "}
          <strong>Make private</strong>.
        </p>
        <p>
          You confirm that you have the right to save and share what you upload, and that it doesn't
          break these terms.
        </p>
        <p>
          <strong>Keep backups.</strong> Songs stored only in your browser can be lost if you clear
          site data, use private browsing or switch devices. Cloud saves can fail too. In{" "}
          <strong>SHARE & EXPORT</strong>, use <strong>DOWNLOAD .strack.json</strong> to keep a copy
          of anything you care about.
        </p>
      </Section>

      <Section id="song-code" title="5. Songs are code">
        <p>
          A Strack song contains JavaScript that runs in your browser when you play it. That's what
          makes live coding possible, but it also means a song made by someone else could contain
          code that misbehaves.
        </p>
        <List>
          <li>
            <strong>Only play shared songs from people you trust.</strong> Read the code first if
            you're unsure.
          </li>
          <li>
            Never share a song containing code meant to harm, track or deceive people, access their
            data or accounts, mine cryptocurrency, or attack Strack or anyone else. We remove such
            songs and the accounts that share them.
          </li>
        </List>
      </Section>

      <Section id="acceptable-use" title="6. Acceptable use">
        <p>When using Strack, don't:</p>
        <List>
          <li>break any law, or help someone else do so;</li>
          <li>
            upload or share material you don't have the rights to, such as copyrighted lyrics,
            melodies or recordings that aren't yours to share;
          </li>
          <li>
            use song titles, code or comments to harass, threaten or demean anyone, to promote hate
            or violence, or to share sexual content involving minors, or anyone's private
            information without consent;
          </li>
          <li>impersonate someone, or suggest an affiliation with Strack that doesn't exist;</li>
          <li>
            overload, probe or disrupt Strack's servers, get around usage limits, or access other
            people's accounts or data;
          </li>
          <li>
            use automated tools to create accounts or bulk-upload content, or use Strack as file
            storage for things that aren't songs.
          </li>
        </List>
      </Section>

      <Section id="third-party-material" title="7. Sounds, samples and other people's work">
        <p>
          The sounds Strack plays come from open sample libraries and soundfonts made by other
          people and loaded from their public repositories; they're listed on the{" "}
          <Link to="/credits" className={internalLink}>
            Credits
          </Link>{" "}
          page. Each has its own license. They are generally free for making music, but if you plan
          to release or sell recordings, check the license of the samples you used. We can't grant
          rights to third-party sounds.
        </p>
        <p>
          Links to and features using other services, such as GitHub, X or strudel.cc, are governed
          by those services' own terms. We aren't responsible for them.
        </p>
      </Section>

      <Section id="open-source" title="8. Open source">
        <p>
          Strack's source code is published under the{" "}
          <Ext href="https://www.gnu.org/licenses/agpl-3.0.html">
            GNU Affero General Public License v3.0 or later
          </Ext>{" "}
          at <Ext href={SOURCE_URL}>github.com/kodi/strack</Ext>. Nothing in these terms limits your
          rights under that license. These terms cover your use of the service running at{" "}
          <Code>strack.fm</Code>. If you run your own copy, don't present it as the official Strack
          service.
        </p>
      </Section>

      <Section id="copyright" title="9. Copyright complaints">
        <p>
          If you believe something shared on Strack infringes your copyright, follow the steps on
          our{" "}
          <Link to="/copyright" className={internalLink}>
            Copyright page
          </Link>
          . We disable access to infringing material when properly notified, and we close the
          accounts of people who repeatedly infringe.
        </p>
      </Section>

      <Section id="removal" title="10. Removing content and ending access">
        <p>
          We may remove songs or share links, or suspend or delete accounts, that break these terms
          or the law, or that put Strack or its users at risk. Where it's reasonable and safe, we'll
          tell you why and give you a chance to respond or export your songs. You can stop using
          Strack and delete your account at any time.
        </p>
      </Section>

      <Section id="safety" title="11. Hearing and live use">
        <List>
          <li>
            <strong>Protect your hearing.</strong> Code can produce sudden, very loud or harsh
            sounds. Start with your volume low, especially on headphones, and take breaks.
          </li>
          <li>
            <strong>Live performance is at your own risk.</strong> Browsers, devices and networks
            can fail. Strack is designed to keep playing through errors, but we can't guarantee it.
            Have a backup plan for gigs.
          </li>
        </List>
      </Section>

      <Section id="disclaimer" title="12. No warranty">
        <p>
          Strack is provided free of charge, <strong>"as is" and "as available"</strong>, without
          warranties of any kind, express or implied, including fitness for a particular purpose,
          merchantability and non-infringement, to the fullest extent the law allows. We don't
          promise that Strack will be uninterrupted, error-free or secure, or that your songs will
          never be lost.
        </p>
      </Section>

      <Section id="liability" title="13. Limitation of liability">
        <p>
          To the fullest extent the law allows, we are not liable for any indirect, incidental,
          special or consequential loss, or for lost data, songs, profits, revenue or opportunities,
          arising from your use of or inability to use Strack. Our total liability for any claim
          relating to Strack is limited to 50 euros.
        </p>
        <p>
          Nothing in these terms limits liability for intentional harm, gross negligence, death or
          personal injury, or anything else that can't be limited under applicable law, including
          your rights as a consumer.
        </p>
        <p>
          If you break these terms or the law and someone makes a claim against us because of it,
          you're responsible for the resulting costs, to the extent the law allows.
        </p>
      </Section>

      <Section id="changes" title="14. Changes to these terms">
        <p>
          We may update these terms as Strack evolves. We'll change the date at the top and, for
          significant changes, tell signed-in users in the app before the new terms apply. If you
          keep using Strack afterwards, the new terms apply; if you don't agree, you can export your
          songs and delete your account. Earlier versions remain in the{" "}
          <Ext href={`${SOURCE_URL}/commits/main/apps/app/src/routes/terms.tsx`}>
            public source history
          </Ext>
          .
        </p>
      </Section>

      <Section id="law" title="15. Governing law">
        <p>
          These terms are governed by the law of the Republic of {OPERATOR_COUNTRY}, and disputes go
          to its competent courts. If you're a consumer living elsewhere, you also keep the
          protection of the mandatory laws of your country and may bring claims in its courts.
        </p>
        <p>
          If any part of these terms can't be enforced, the rest still applies. If we don't enforce
          a term right away, we haven't waived it.
        </p>
      </Section>

      <Section id="contact" title="16. Contact">
        <p>
          Email <Mail subject="Terms" />, or reach <Ext href={X_URL}>@{X_HANDLE}</Ext> on X.
        </p>
      </Section>
    </LegalPage>
  );
}
