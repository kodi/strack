import { createFileRoute, Link } from "@tanstack/react-router";
import { Code, LegalPage, List, Mail, Section } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/copyright")({
  component: CopyrightPage,
});

function CopyrightPage() {
  return (
    <LegalPage
      title="Copyright & Takedowns"
      summary={
        <ul>
          <li>
            Think a song shared on Strack copies your work without permission? Email{" "}
            <Mail subject="Copyright notice" /> with the details below.
          </li>
          <li>
            We act on valid notices quickly, tell the person who shared it, and give them a chance
            to respond.
          </li>
        </ul>
      }
    >
      <Section id="scope" title="1. What we can act on">
        <p>
          We can only remove what we host: songs that people have saved to the Strack cloud, usually
          reached through a short link like <Code>strack.fm/p/AbCdE12345</Code>.
        </p>
        <List>
          <li>
            Songs kept only in someone's browser, or shared as a long link containing the whole
            song, are never stored on our servers, so we can't remove them.
          </li>
          <li>
            Sample libraries and soundfonts are hosted on GitHub by their authors (see{" "}
            <Link
              to="/credits"
              className="text-led-cyan underline decoration-led-cyan/40 underline-offset-2 hover:decoration-led-cyan"
            >
              Credits
            </Link>
            ). For those, contact the repository owner or GitHub.
          </li>
        </List>
      </Section>

      <Section id="notice" title="2. Sending a notice">
        <p>
          Email <Mail subject="Copyright notice" /> and include:
        </p>
        <List>
          <li>your name and contact details (and who you represent, if you act for someone);</li>
          <li>the work you believe is infringed (a link or description);</li>
          <li>
            the Strack link(s) of the material you want removed, for example{" "}
            <Code>strack.fm/p/…</Code>;
          </li>
          <li>
            a statement that you believe in good faith that the use isn't authorized by the owner,
            its agent or the law;
          </li>
          <li>
            a statement that the information in your notice is accurate and that you're the owner or
            authorized to act for the owner;
          </li>
          <li>your physical or electronic signature (typing your full name is fine).</li>
        </List>
        <p>
          This follows the form of a notice under the US Digital Millennium Copyright Act and the EU
          Digital Services Act, so a notice prepared for either works.
        </p>
      </Section>

      <Section id="what-happens" title="3. What happens next">
        <List>
          <li>We confirm we've received your notice and review it, usually within a few days.</li>
          <li>
            If it's complete and the claim is plausible, we disable the link and tell the person who
            shared it, with a copy of the notice (we may leave out your personal contact details if
            you ask).
          </li>
          <li>If something is missing or unclear, we'll ask you for it.</li>
        </List>
      </Section>

      <Section id="counter-notice" title="4. If your song was taken down">
        <p>
          If you believe your song was removed by mistake, or that you have the right to use the
          material (for example, it's your own work, licensed, or fair use or quotation), reply to
          our email or write to <Mail subject="Copyright counter-notice" /> explaining why. Include
          the link of the removed song and your contact details, a statement that you believe in
          good faith that it was removed by mistake, and your signature.
        </p>
        <p>
          We'll pass your response on to the person who complained. Unless they tell us they've
          started legal action, we may restore the song. Your song also stays in your own browser
          the whole time, and you can keep using it there.
        </p>
      </Section>

      <Section id="repeat" title="5. Repeat infringement and misuse">
        <p>
          We close the accounts of people who repeatedly share infringing material. Please don't
          send notices you know to be false: misrepresenting infringement can make you liable for
          the harm it causes, and we may ignore notices from people who abuse this process.
        </p>
      </Section>
    </LegalPage>
  );
}
