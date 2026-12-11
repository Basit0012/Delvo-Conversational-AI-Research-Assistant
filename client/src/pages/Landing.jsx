import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { DelvoLogo } from '@/components/DelvoLogo';
import { InkGarden } from '@/components/landing/ink-garden';

const CHAT_PATH = '/chat';

const principles = [
  {
    term: 'It checks before it answers.',
    body: 'When a question depends on recent facts, Delvo searches the live web first instead of guessing from memory.',
  },
  {
    term: 'It shows where every claim came from.',
    body: 'Each statement carries a numbered citation. Open the source, read it yourself, decide for yourself.',
  },
  {
    term: 'It keeps your questions yours.',
    body: 'Passwords are hashed, sessions are token-based, and your conversations are never used to train models.',
  },
];

function PrimaryLink({ to, children }) {
  return (
    <Link
      to={to}
      className="group inline-flex h-11 items-center gap-2 rounded-md bg-[var(--l-paper)] px-5 text-[15px] font-medium text-[var(--l-ink)] no-underline transition-colors duration-150 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--l-amber)]"
    >
      {children}
      <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

function Nav() {
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6 sm:px-10">
        <Link to="/" className="flex items-center gap-2.5 text-[var(--l-paper)] no-underline" aria-label="Delvo home">
          <DelvoLogo size={24} />
          <span className="text-[16px] font-semibold tracking-tight">Delvo</span>
        </Link>
        <nav className="flex items-center gap-6 text-sm">
          <Link to="/login" className="text-[var(--l-muted)] no-underline transition-colors hover:text-[var(--l-paper)]">
            Log in
          </Link>
          <Link
            to={CHAT_PATH}
            className="rounded-md border border-[var(--l-rule-strong)] px-3.5 py-1.5 text-[var(--l-paper)] no-underline transition-colors hover:border-[var(--l-paper)]"
          >
            Open Delvo
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative isolate flex min-h-[100svh] items-end overflow-hidden pb-20 sm:items-center sm:pb-0">
      <div className="absolute inset-0 -z-10">
        <InkGarden />
        {/* keeps the text column on solid ink */}
        <div className="absolute inset-0 bg-[linear-gradient(to_top,var(--l-ink)_35%,transparent_80%)] sm:bg-[linear-gradient(to_right,var(--l-ink)_32%,transparent_66%)]" />
        <div className="absolute inset-x-0 top-0 h-28 bg-[linear-gradient(to_bottom,var(--l-ink),transparent)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(to_top,var(--l-ink),transparent)]" />
      </div>

      <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-10">
        <div className="max-w-[34rem]">
          <h1 className="landing-rise text-[clamp(2.75rem,6.2vw,5.25rem)] leading-[0.98] font-medium tracking-[-0.035em] text-balance text-[var(--l-paper)]">
            Ask a hard question. Read the sources.
          </h1>
          <p
            className="landing-rise mt-7 max-w-[30rem] text-[17px] leading-relaxed text-[var(--l-muted)] text-pretty"
            style={{ animationDelay: '90ms' }}
          >
            Delvo searches the web, reads what it finds, and writes back a plain answer with a citation on every claim.
          </p>
          <div className="landing-rise mt-10 flex flex-wrap items-center gap-x-7 gap-y-4" style={{ animationDelay: '180ms' }}>
            <PrimaryLink to={CHAT_PATH}>Start a search</PrimaryLink>
            <Link
              to="/register"
              className="text-[15px] text-[var(--l-paper)] underline decoration-[var(--l-rule-strong)] underline-offset-[6px] transition-colors hover:decoration-[var(--l-paper)]"
            >
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function ExampleAnswer() {
  return (
    <section className="border-t border-[var(--l-rule)]">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-24 sm:px-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-20 md:py-32">
        <div>
          <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-medium tracking-[-0.025em] text-[var(--l-paper)]">
            An answer you can check.
          </h2>
          <p className="mt-5 max-w-sm leading-relaxed text-[var(--l-muted)]">
            Delvo doesn't hand you a confident paragraph and hope. Every sentence points back to the page it came from.
          </p>
        </div>

        <figure className="m-0">
          <div className="font-mono text-[13px] text-[var(--l-muted)]">You asked</div>
          <p className="mt-2 text-xl leading-snug text-[var(--l-paper)]">
            Which cities have expanded congestion pricing, and did traffic drop?
          </p>

          <div className="mt-10 font-mono text-[13px] text-[var(--l-muted)]">Delvo answered</div>
          <div className="mt-3 space-y-4 text-[16px] leading-[1.7] text-[var(--l-paper)]/90">
            <p>
              Several cities now charge drivers to enter their busiest districts during peak hours
              <Cite n={1} />. Early reports point to fewer vehicles entering the charged zone and faster bus
              journeys <Cite n={2} />, though researchers caution that seasonal effects make the first months hard to
              read <Cite n={3} />.
            </p>
          </div>

          <ol className="mt-8 list-none space-y-2 border-t border-[var(--l-rule)] p-0 pt-5 font-mono text-[13px] text-[var(--l-muted)]">
            <li><span className="text-[var(--l-amber)]">1</span>&nbsp;&nbsp;transport authority, policy summary</li>
            <li><span className="text-[var(--l-amber)]">2</span>&nbsp;&nbsp;city traffic dashboard, monthly data</li>
            <li><span className="text-[var(--l-amber)]">3</span>&nbsp;&nbsp;university study, preliminary findings</li>
          </ol>
          <figcaption className="mt-6 text-[13px] text-[var(--l-muted)]/70">Illustrative example of the answer format.</figcaption>
        </figure>
      </div>
    </section>
  );
}

function Cite({ n }) {
  return (
    <sup className="ml-0.5 font-mono text-[11px] font-medium text-[var(--l-amber)]">[{n}]</sup>
  );
}

function Principles() {
  return (
    <section className="border-t border-[var(--l-rule)]">
      <div className="mx-auto max-w-[1200px] px-6 py-24 sm:px-10 md:py-32">
        <h2 className="max-w-md text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-medium tracking-[-0.025em] text-[var(--l-paper)]">
          Three things it won't compromise on.
        </h2>
        <dl className="mt-14 m-0">
          {principles.map(({ term, body }) => (
            <div
              key={term}
              className="grid gap-3 border-t border-[var(--l-rule)] py-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-20"
            >
              <dt className="text-lg font-medium text-[var(--l-paper)]">{term}</dt>
              <dd className="m-0 max-w-xl leading-relaxed text-[var(--l-muted)]">{body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ClosingCall() {
  return (
    <section className="relative isolate overflow-hidden border-t border-[var(--l-rule)]">
      <div className="absolute inset-0 -z-10 opacity-70">
        <InkGarden seed={23} blooms={8} />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--l-ink)_30%,transparent_75%)]" />
      </div>
      <div className="mx-auto max-w-[1200px] px-6 py-28 sm:px-10 md:py-36">
        <h2 className="max-w-lg text-[clamp(2rem,4.5vw,3.5rem)] leading-[1.02] font-medium tracking-[-0.03em] text-[var(--l-paper)]">
          Start with one question.
        </h2>
        <p className="mt-5 max-w-sm leading-relaxed text-[var(--l-muted)]">Signing up takes under a minute.</p>
        <div className="mt-10">
          <PrimaryLink to={CHAT_PATH}>Open Delvo</PrimaryLink>
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="landing-root min-h-screen bg-[var(--l-ink)] text-[var(--l-paper)] antialiased selection:bg-[var(--l-amber)] selection:text-[var(--l-ink)]">
      <Nav />
      <main>
        <Hero />
        <ExampleAnswer />
        <Principles />
        <ClosingCall />
      </main>
      <footer className="border-t border-[var(--l-rule)]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-[13px] text-[var(--l-muted)] sm:px-10">
          <span>© {new Date().getFullYear()} Delvo</span>
          <div className="flex gap-6">
            <Link to="/terms" className="text-[var(--l-muted)] no-underline hover:text-[var(--l-paper)]">Terms</Link>
            <Link to="/privacy" className="text-[var(--l-muted)] no-underline hover:text-[var(--l-paper)]">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
