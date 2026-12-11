import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Globe,
  Zap,
  ShieldCheck,
  Quote,
  Search,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import { DelvoLogo } from '@/components/DelvoLogo';
import { BackgroundPaths } from '@/components/landing/background-paths';
import { ShimmerButton } from '@/components/landing/shimmer-button';

const CHAT_PATH = '/chat';

const features = [
  {
    icon: Globe,
    title: 'Live web grounding',
    body: 'Delvo searches the web in real time when a question needs fresh facts, not just what a model memorised.',
    span: 'md:col-span-2',
  },
  {
    icon: Quote,
    title: 'Every claim cited',
    body: 'Answers arrive with numbered sources you can open and check.',
    span: '',
  },
  {
    icon: Zap,
    title: 'Streams as it thinks',
    body: 'Watch searches and answers appear over a live WebSocket connection.',
    span: '',
  },
  {
    icon: ShieldCheck,
    title: 'Your data stays yours',
    body: 'Hashed passwords, token sessions, and no training on your conversations.',
    span: 'md:col-span-2',
  },
];

const steps = [
  { icon: MessageSquare, title: 'Ask', body: 'Type a question in plain language, as broad or specific as you like.' },
  { icon: Search, title: 'Delvo researches', body: 'It breaks the question down and pulls current sources from the web.' },
  { icon: Sparkles, title: 'Get a cited answer', body: 'A clear, structured answer, with links to where each fact came from.' },
];

function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/5 bg-black/60 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2.5 text-white no-underline" aria-label="Delvo home">
          <DelvoLogo size={28} />
          <span className="text-[17px] font-semibold tracking-tight">Delvo</span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-6">
          <a href="#features" className="hidden text-sm text-white/60 no-underline transition-colors hover:text-white sm:inline">
            Features
          </a>
          <a href="#how" className="hidden text-sm text-white/60 no-underline transition-colors hover:text-white sm:inline">
            How it works
          </a>
          <Link to="/login" className="text-sm text-white/70 no-underline transition-colors hover:text-white">
            Log in
          </Link>
          <Link
            to={CHAT_PATH}
            className="rounded-full bg-white px-4 py-1.5 text-sm font-medium text-black no-underline transition-opacity hover:opacity-85"
          >
            Open chat
          </Link>
        </nav>
      </div>
    </header>
  );
}

function DemoCard() {
  return (
    <div className="landing-rise relative mx-auto mt-16 w-full max-w-2xl" style={{ animationDelay: '450ms' }}>
      <div className="absolute -inset-px rounded-2xl bg-gradient-to-b from-white/20 via-white/5 to-transparent" aria-hidden="true" />
      <div className="relative rounded-2xl border border-white/10 bg-[#0b0b0d]/90 p-5 text-left shadow-2xl backdrop-blur sm:p-6">
        <div className="mb-4 flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="ml-3 text-xs text-white/35">Example conversation</span>
        </div>
        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#0075DE] px-4 py-2.5 text-sm text-white">
          What changed in battery tech this year?
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-white/45">
          <Search className="size-3.5" />
          <span>Searching the web</span>
          <span className="landing-dots" aria-hidden="true">
            <span>.</span><span>.</span><span>.</span>
          </span>
        </div>
        <div className="mt-3 space-y-2 text-sm leading-relaxed text-white/80">
          <p>
            Here is a short overview of the main developments, each with its source
            <sup className="ml-0.5 text-[#3b9bff]">[1]</sup>
            <sup className="ml-0.5 text-[#3b9bff]">[2]</sup>…
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {['Source 1', 'Source 2', 'Source 3'].map((s) => (
              <span key={s} className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-white/55">
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="landing-root min-h-screen bg-black text-white antialiased">
      <Nav />

      {/* Hero */}
      <section className="relative flex min-h-[100svh] items-center overflow-hidden pt-28 pb-20">
        <BackgroundPaths className="text-[#3b9bff]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,#000_90%)]" aria-hidden="true" />
        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 text-center">
          <div
            className="landing-rise mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1 text-xs text-white/70"
          >
            <span className="size-1.5 rounded-full bg-[#1AAE39] shadow-[0_0_8px_#1AAE39]" />
            AI research assistant with live web search
          </div>
          <h1
            className="landing-rise mx-auto mt-6 max-w-4xl text-5xl font-semibold tracking-tight text-balance sm:text-7xl"
            style={{ animationDelay: '100ms' }}
          >
            <span className="bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">Research anything.</span>
            <br />
            <span className="bg-gradient-to-r from-[#3b9bff] via-[#7cc0ff] to-[#3b9bff] bg-clip-text text-transparent">
              Get answers with sources.
            </span>
          </h1>
          <p
            className="landing-rise mx-auto mt-6 max-w-xl text-base text-white/60 text-pretty sm:text-lg"
            style={{ animationDelay: '200ms' }}
          >
            Delvo searches the web, reads what it finds, and writes you a clear answer, with a citation for every claim.
          </p>
          <div
            className="landing-rise mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row"
            style={{ animationDelay: '300ms' }}
          >
            <ShimmerButton to={CHAT_PATH}>
              Start chatting
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </ShimmerButton>
            <Link to="/register" className="text-sm text-white/60 no-underline transition-colors hover:text-white">
              Create a free account →
            </Link>
          </div>
          <DemoCard />
        </div>
      </section>

      {/* Features: bento grid */}
      <section id="features" className="relative border-t border-white/5 py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
            Built for answers you can trust.
          </h2>
          <p className="mt-4 max-w-xl text-white/55">
            Not another chatbot that guesses. Delvo checks the web first, then shows its work.
          </p>
          <div className="mt-14 grid gap-4 md:grid-cols-3">
            {features.map(({ icon: Icon, title, body, span }) => (
              <div
                key={title}
                className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] p-7 transition-colors hover:border-white/20 hover:bg-white/[0.04] ${span}`}
              >
                <div className="pointer-events-none absolute -top-24 -right-24 size-48 rounded-full bg-[#0075DE]/0 blur-3xl transition-colors duration-500 group-hover:bg-[#0075DE]/25" aria-hidden="true" />
                <div className="mb-5 inline-flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                  <Icon className="size-5 text-[#3b9bff]" />
                </div>
                <h3 className="text-lg font-medium">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/55">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-white/5 py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">How it works</h2>
          <ol className="mt-14 grid list-none gap-10 p-0 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="relative">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-white/30">0{i + 1}</span>
                  <span className="h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
                </div>
                <Icon className="mt-6 size-6 text-[#3b9bff]" />
                <h3 className="mt-4 text-lg font-medium">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/55">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden border-t border-white/5 py-28">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] bg-[radial-gradient(ellipse_at_bottom,rgba(0,117,222,0.35),transparent_65%)]" aria-hidden="true" />
        <div className="relative mx-auto max-w-3xl px-6 text-center">
          <h2 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Ask your first question.</h2>
          <p className="mx-auto mt-4 max-w-md text-white/60">It takes a few seconds to sign up and start researching.</p>
          <div className="mt-10 flex justify-center">
            <ShimmerButton to={CHAT_PATH}>
              Open Delvo
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </ShimmerButton>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/5 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-sm text-white/40 sm:flex-row">
          <div className="flex items-center gap-2">
            <DelvoLogo size={20} />
            <span>© {new Date().getFullYear()} Delvo</span>
          </div>
          <div className="flex gap-6">
            <Link to="/terms" className="text-white/40 no-underline hover:text-white">Terms</Link>
            <Link to="/privacy" className="text-white/40 no-underline hover:text-white">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
