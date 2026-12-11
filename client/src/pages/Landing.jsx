import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUp } from 'lucide-react';
import { DelvoLogo } from '@/components/DelvoLogo';
import { InkGarden } from '@/components/landing/ink-garden';

const CHAT_PATH = '/chat';

const steps = [
  {
    title: 'Breaks the question down',
    body: 'A broad question becomes a few specific ones Delvo can actually look up',
  },
  {
    title: 'Reads current sources',
    body: 'It searches the live web when the answer depends on recent facts, then reads the pages it finds',
  },
  {
    title: 'Writes it up with citations',
    body: 'You get a plain answer where every claim is numbered and linked to the page it came from',
  },
];

const principles = [
  {
    term: 'It checks before it answers',
    body: 'When a question depends on recent facts, Delvo searches the web first instead of guessing from memory',
  },
  {
    term: 'It shows where every claim came from',
    body: 'Open any numbered source and read it yourself, so you never have to take the answer on trust',
  },
  {
    term: 'It keeps your questions yours',
    body: 'Passwords are hashed, sessions use signed tokens, and your conversations are never used to train models',
  },
];

const sources = [
  { domain: 'nasa.gov', title: 'How the solar wind reaches Earth' },
  { domain: 'swpc.noaa.gov', title: 'Aurora, a space weather explainer' },
  { domain: 'britannica.com', title: 'Aurora, atmospheric phenomenon' },
];

// Signature detail: the bracketed citation marker
function Cite({ n, className = '' }) {
  return <sup className={`l-cite ${className}`}>[{n}]</sup>;
}

function Nav() {
  return (
    <header className="absolute inset-x-0 top-0 z-30">
      <div className="l-container flex h-16 items-center justify-between">
        <Link to="/" className="flex items-center gap-2 text-[var(--l-text)] no-underline" aria-label="Delvo home">
          <DelvoLogo size={24} />
          <span className="text-[17px] font-medium">Delvo</span>
        </Link>
        <nav className="flex items-center gap-6 text-[14px]">
          <Link to="/login" className="l-link-quiet">
            Log in
          </Link>
          <Link to={CHAT_PATH} className="l-btn l-btn-secondary h-9 px-4">
            Open Delvo
          </Link>
        </nav>
      </div>
    </header>
  );
}

function AnswerWindow() {
  return (
    <div className="l-window" role="img" aria-label="Example of a Delvo answer about the northern lights, with three numbered sources">
      <div className="flex h-11 items-center justify-between border-b border-[var(--l-line)] px-4">
        <span className="text-[13px] text-[var(--l-text-2)]">Northern lights</span>
        <span className="font-mono text-[12px] text-[var(--l-text-3)]">3 sources read</span>
      </div>

      <div className="grid gap-6 p-6 md:grid-cols-[minmax(0,1fr)_240px] md:gap-8 md:p-8">
        <div>
          <p className="ml-auto w-fit max-w-[90%] rounded-[10px] bg-[var(--l-raised)] px-4 py-2 text-[15px] text-[var(--l-text)]">
            What causes the northern lights, and why are they mostly green?
          </p>
          <div className="mt-6 space-y-4 text-[15px] leading-[26px] text-[var(--l-text)]">
            <p>
              Charged particles from the Sun travel outward on the solar wind, and Earth's magnetic field funnels
              some of them toward the poles
              <Cite n={1} />. There they collide with gases in the upper atmosphere and give off light
              <Cite n={2} />.
            </p>
            <p className="hidden sm:block">
              The usual green comes from oxygen roughly 100 to 300 km up. Rarer red light comes from oxygen higher
              still, and blue or purple from nitrogen
              <Cite n={3} />.
            </p>
          </div>
          <div className="mt-6 flex h-11 items-center gap-3 rounded-[10px] border border-[var(--l-line)] bg-[var(--l-page)] pr-1.5 pl-4">
            <span className="flex-1 truncate text-[14px] text-[var(--l-text-3)]">Ask a follow-up</span>
            <span className="flex size-8 items-center justify-center rounded-[6px] bg-[var(--l-text)] text-[var(--l-deep)]">
              <ArrowUp className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </span>
          </div>
        </div>

        <ol className="m-0 hidden list-none space-y-2 p-0 md:block">
          {sources.map((s, i) => (
            <li key={s.domain} className="rounded-[10px] border border-[var(--l-line)] p-3">
              <div className="flex items-center gap-2 font-mono text-[12px]">
                <span className="text-[var(--l-accent)]">[{i + 1}]</span>
                <span className="text-[var(--l-text-3)]">{s.domain}</span>
              </div>
              <div className="mt-1 text-[13px] leading-5 text-[var(--l-text-2)]">{s.title}</div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative isolate bg-[var(--l-deep)]">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <InkGarden />
        <div className="l-hero-veil absolute inset-0" />
      </div>

      <div className="l-container pt-40 md:pt-48">
        <div className="max-w-[560px]">
          <h1 className="l-rise l-display text-[44px] leading-[1.04] md:text-[72px]">
            Ask a hard question. Read the sources
            <Cite n={1} className="l-cite-lg" />
          </h1>
          <p className="l-rise mt-6 max-w-[34rem] text-[18px] leading-[28px] text-[var(--l-text-2)] md:text-[20px] md:leading-[30px]" style={{ '--d': '60ms' }}>
            Delvo searches the live web, reads what it finds and writes back a plain answer with a citation on every
            claim
          </p>
          <div className="l-rise mt-10 flex flex-wrap items-center gap-x-6 gap-y-4" style={{ '--d': '120ms' }}>
            <Link to={CHAT_PATH} className="l-btn l-btn-primary group h-12 px-5">
              Start a search
              <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.5} aria-hidden="true" />
            </Link>
            <Link to="/register" className="l-link-underline text-[15px]">
              Create an account
            </Link>
          </div>
        </div>

        {/* the product rises from the bottom edge of the scene and runs past it */}
        <div className="l-rise relative mt-20 -mb-32 md:mt-28 md:-mb-40" style={{ '--d': '180ms' }}>
          <div className="mx-auto max-w-[920px]">
            <AnswerWindow />
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="bg-[var(--l-page)] pt-48 pb-24 md:pt-64 md:pb-32">
      <div className="l-container grid gap-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-20">
        <div>
          <h2 className="l-display text-[32px] leading-[1.15] md:text-[40px]">An answer you can check</h2>
          <p className="mt-4 max-w-sm text-[16px] leading-[26px] text-[var(--l-text-2)]">
            Delvo doesn't hand you a confident paragraph and hope. Every sentence points back to the page it came
            from.
          </p>
        </div>
        <ol className="m-0 list-none p-0">
          {steps.map(({ title, body }, i) => (
            <li key={title} className="grid grid-cols-[48px_minmax(0,1fr)] border-t border-[var(--l-line)] py-6">
              <span className="pt-0.5 font-mono text-[13px] text-[var(--l-accent)]">[{i + 1}]</span>
              <div>
                <h3 className="m-0 text-[17px] leading-6 font-medium text-[var(--l-text)]">{title}</h3>
                <p className="mt-2 mb-0 text-[15px] leading-6 text-[var(--l-text-2)]">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Principles() {
  return (
    <section className="border-t border-[var(--l-line)] bg-[var(--l-page)] py-24 md:py-32">
      <div className="l-container">
        <h2 className="l-display max-w-md text-[32px] leading-[1.15] md:text-[40px]">What it won't compromise on</h2>
        <dl className="m-0 mt-12">
          {principles.map(({ term, body }) => (
            <div
              key={term}
              className="grid gap-2 border-t border-[var(--l-line)] py-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-20"
            >
              <dt className="text-[17px] leading-6 font-medium text-[var(--l-text)]">{term}</dt>
              <dd className="m-0 max-w-xl text-[15px] leading-6 text-[var(--l-text-2)]">{body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ClosingCall() {
  return (
    <section className="border-t border-[var(--l-line)] bg-[var(--l-page)] py-24 md:py-32">
      <div className="l-container flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
        <div>
          <h2 className="l-display text-[40px] leading-[1.05] md:text-[56px]">Start with one question</h2>
          <p className="mt-4 mb-0 text-[16px] leading-[26px] text-[var(--l-text-2)]">Signing up takes under a minute</p>
        </div>
        <Link to={CHAT_PATH} className="l-btn l-btn-primary group h-12 px-5">
          Open Delvo
          <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.5} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="landing-root min-h-screen bg-[var(--l-page)] text-[var(--l-text)] antialiased">
      <Nav />
      <main>
        <Hero />
        <HowItWorks />
        <Principles />
        <ClosingCall />
      </main>
      <footer className="border-t border-[var(--l-line)] bg-[var(--l-page)]">
        <div className="l-container flex flex-wrap items-center justify-between gap-4 py-8 text-[13px] text-[var(--l-text-3)]">
          <span>© {new Date().getFullYear()} Delvo</span>
          <div className="flex gap-6">
            <Link to="/terms" className="l-link-quiet">Terms</Link>
            <Link to="/privacy" className="l-link-quiet">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
