import { profile } from '@/data/content';

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="shell mt-28 border-t border-line py-10 sm:mt-36">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <p className="text-sm text-ink-muted">
          © {year} {profile.name}. Built with Next.js.
        </p>
        <div className="flex items-center gap-5 text-sm text-ink-muted">
          <a href={profile.github} target="_blank" rel="noreferrer" className="transition-colors hover:text-ink">
            {profile.githubLabel}
          </a>
          <a href={profile.linkedin} target="_blank" rel="noreferrer" className="transition-colors hover:text-ink">
            {profile.linkedinLabel}
          </a>
          <a href="#top" className="transition-colors hover:text-ink">
            Back to top ↑
          </a>
          <a
            href="/guia/"
            aria-label="Private area"
            title="Private"
            className="grid h-7 w-7 place-items-center rounded-full border border-line text-ink-muted transition-colors hover:border-accent hover:text-accent"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </a>
        </div>
      </div>
    </footer>
  );
}
