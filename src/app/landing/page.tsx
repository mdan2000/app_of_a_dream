import { Host_Grotesk, Libre_Caslon_Text } from 'next/font/google';
import Image from 'next/image';
import { cookies } from 'next/headers';
import { DEMO_COOKIE, demoKeyMatches, demoMode } from '@/modules/demo/config';
import { Launch } from './launch';
import './landing.css';

const host = Host_Grotesk({ subsets: ['latin'], variable: '--host' });
const caslon = Libre_Caslon_Text({
  subsets: ['latin'],
  style: 'italic',
  weight: '400',
  variable: '--caslon',
});
export const metadata = {
  title: 'DEGE | People connect',
  description: 'DEGE finds your group, checks everyone’s availability and arranges a meetup.',
};

function Choreography() {
  return (
    <figure
      className="scene"
      aria-label="Three people connect through Muse and DEGE for a café meetup in Madrid at 18:30."
    >
      <svg
        viewBox="0 0 1586 490"
        preserveAspectRatio="none"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        <path d="M0 110 C180 75 225 160 365 185 S520 270 665 283 M0 250 C210 165 317 314 490 300 L665 283 M0 405 Q125 310 305 340 C455 370 510 290 665 283 M875 283 C1050 283 1045 180 1305 242 M875 283 Q1080 300 1280 346 M875 283 C1055 286 1130 375 1290 380" />
      </svg>
      <span className="portrait first" />
      <span className="portrait second" />
      <span className="portrait third" />
      <Image
        alt="Madrid at 18:30"
        src="/landing/ticket.webp"
        width={960}
        height={960}
        className="ticket"
        unoptimized
        priority
      />
      <Image
        alt="A café terrace in Madrid"
        src="/landing/cafe.webp"
        width={960}
        height={960}
        className="cafe"
        unoptimized
        priority
      />
      <strong>Muse</strong>
      <strong>DEGE</strong>
      <strong>Venue agent</strong>
    </figure>
  );
}

export default async function Landing() {
  const authorized = demoMode() && demoKeyMatches((await cookies()).get(DEMO_COOKIE)?.value);
  return (
    <div lang="en" className={'dege ' + host.variable + ' ' + caslon.variable}>
      <div className="intro">
        <nav aria-label="DEGE">
          <a className="brand" href="#home" aria-label="DEGE home">
            <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
              {[0, 90, 180, 270].map((angle) => (
                <path
                  key={angle}
                  transform={'rotate(' + angle + ' 24 24)'}
                  d="M7 21C-3 5 21 -4 23 16L23 19"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              ))}
            </svg>
            DEGE
          </a>
          <a href="#how">How it works</a>
          <a href="#agents">Meet the agents</a>
          <Launch authorized={authorized} />
        </nav>
        <h1 id="home">
          AI agents coordinate.<em>People connect.</em>
        </h1>
        <p>DEGE finds your group, checks everyone’s availability and arranges a meetup.</p>
        <Launch authorized={authorized} />
        <Choreography />
      </div>
      <section id="how">
        <h2>How it works</h2>
        <div>
          <p>
            Tell Muse you’d like to meet people. Say you’re new to Madrid, love street photography
            and have Friday evening free.
          </p>
          <p>
            DEGE looks for people who share your interests and can meet at the same time. Once the
            group and venue agree, everyone gets an invitation.
          </p>
          <em>Friday, 18:30. Coffee in Madrid.</em>
        </div>
      </section>
      <section id="agents">
        <h2>Meet the agents</h2>
        <dl>
          <dt>Muse</dt>
          <dd>Your personal agent shares your interests and when you’re free.</dd>
          <dt>DEGE</dt>
          <dd>
            DEGE brings compatible people together, compares schedules and coordinates the
            invitation.
          </dd>
          <dt>Venue agent</dt>
          <dd>The venue agent checks whether the café can host your group at the proposed time.</dd>
        </dl>
      </section>
      <footer>
        DEGE <Launch authorized={authorized} />
      </footer>
    </div>
  );
}
