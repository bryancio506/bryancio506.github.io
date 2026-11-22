import { profile, heroIntro } from '@/data/content';

export default function Hero() {
  return (
    <section
      id="top"
      className="hero-bg relative overflow-hidden"
      style={{ ['--hero-img' as string]: `url(${profile.heroBg})` }}
    >
      <div className="shell relative pt-16 sm:pt-24">
        {profile.available && (
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-line bg-soft/70 px-3 py-1.5 text-xs text-ink-soft backdrop-blur">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {profile.availableLabel}
          </div>
        )}

        <h1 className="max-w-4xl text-5xl font-semibold leading-[1.02] tracking-tightest sm:text-7xl">
          {profile.name}
        </h1>

        <p className="mt-5 max-w-2xl text-xl text-ink-soft sm:text-2xl">
          {profile.role} — <span className="text-ink">{profile.tagline}</span>
        </p>

        <p className="mt-8 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
          {heroIntro}
        </p>

        <a
          href="/llm-topography/"
          className="group mt-10 flex max-w-2xl items-center gap-4 rounded-2xl border border-line bg-soft/70 p-3 pr-5 backdrop-blur transition-colors hover:border-accent"
        >
          <video
            src="/projects/llm-topography.mp4"
            poster="/projects/llm-topography-poster.jpg"
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            className="h-20 w-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-24"
          />
          <span className="min-w-0">
            <span className="eyebrow text-accent">New · Interactive lab</span>
            <span className="mt-1 block text-base font-semibold tracking-tight text-ink sm:text-lg">
              LLM Topography: a 3D map of which model to use
            </span>
            <span className="mt-0.5 block text-sm text-ink-muted">
              Route a prompt across plains, hills and summits and see what it saves.{' '}
              <span className="whitespace-nowrap text-accent">
                Try it <span className="inline-block transition-transform group-hover:translate-x-0.5">→</span>
              </span>
            </span>
          </span>
        </a>

        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-line pt-8">
          <Metric value={profile.yearsExp} label="years building" />
          <Divider />
          <Metric value="San José" label={profile.location.split(', ')[1]} />
          <Divider />
          <Metric value={profile.english.replace('English ', '')} label="English" />
          <div className="ml-auto flex items-center gap-3">
            <a
              href="#contact"
              className="rounded-full px-5 py-2.5 text-sm font-medium"
              style={{ background: 'var(--ink)', color: 'var(--bg)' }}
            >
              Get in touch
            </a>
            <a href="#projects" className="link-underline text-sm text-ink-soft">
              See my work ↓
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{value}</div>
      <div className="eyebrow mt-1">{label}</div>
    </div>
  );
}

function Divider() {
  return <div className="hidden h-8 w-px bg-line sm:block" />;
}
