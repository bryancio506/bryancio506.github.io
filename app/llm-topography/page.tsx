import type { Metadata } from 'next';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import LLMTopographyPlanner from '@/components/LLMTopographyPlanner';

export const metadata: Metadata = {
  title: 'LLM Topography — Multi-Altitude Routing Planner',
  description:
    'An interactive 3D map of LLM routing: altitude is cognitive effort, and each workflow is a route that only climbs to a reasoning model where it has to.',
};

const zones = [
  { name: 'Plains', color: '#10b981', tasks: 'Greetings, classification, simple extraction', model: 'Flash-Lite · Haiku · Mini', params: 'No reasoning, temp 0.2, under 200 ms' },
  { name: 'Hills', color: '#eab308', tasks: 'Brainstorming, emails, short summaries', model: 'Flash · Sonnet · GPT-4o', params: 'No reasoning, temp 0.8–1.0 for creativity' },
  { name: 'Mountain', color: '#f97316', tasks: 'Excel formulas, JSON extraction, refactors', model: 'Gemini Pro · Claude Opus', params: 'Moderate reasoning, temp 0.1 for exact syntax' },
  { name: 'Summit', color: '#ef4444', tasks: 'QA, hard bugs, race conditions, architecture', model: 'Thinking · o3 · DeepSeek-R1', params: 'High reasoning-token budget' },
];

export default function LLMTopographyPage() {
  return (
    <>
      <Nav />
      <main className="shell pb-16 pt-12 sm:pt-16">
        <p className="eyebrow text-accent">Lab · Semantic routing</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          A topographic map of which model to use
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-ink-soft">
          Altitude is cognitive effort. Sending every request to one large model is climbing Everest to say
          “hello”. Real workflows are routes, not points: intake and replies stay on the cheap plains, and only
          the step that needs deep reasoning climbs to the summit. Pick a workflow or type a prompt and watch
          the route.
        </p>

        <div className="mt-10">
          <LLMTopographyPlanner />
        </div>

        <section className="mt-16">
          <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">The altitude matrix</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-soft text-ink-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Zone</th>
                  <th className="px-4 py-3 font-medium">Typical tasks</th>
                  <th className="px-4 py-3 font-medium">Model tier</th>
                  <th className="px-4 py-3 font-medium">Parameters</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.name} className="border-t border-line">
                    <td className="px-4 py-3 font-medium text-ink">
                      <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: z.color }} />
                      {z.name}
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{z.tasks}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">{z.model}</td>
                    <td className="px-4 py-3 text-ink-soft">{z.params}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-6 max-w-3xl space-y-2 text-sm leading-relaxed text-ink-soft">
            <li>
              <strong className="text-ink">Deterministic filter first.</strong> A regex catches “hi” before any
              embedding or token is spent.
            </li>
            <li>
              <strong className="text-ink">Escalate when unsure.</strong> Low router confidence moves a request one
              altitude up, never down.
            </li>
            <li>
              <strong className="text-ink">Semantic cache.</strong> Repeated questions never leave the plains.
            </li>
          </ul>
          <p className="mt-6 max-w-3xl text-xs leading-relaxed text-ink-muted">
            Costs are an illustrative model in USD per 1,000 runs, meant to compare shapes of routes, not vendor
            pricing. The free-text router here is keyword-based so the demo runs entirely in your browser; in
            production the same slot is filled by an embedding router (e.g. all-MiniLM-L6-v2) with a confidence
            threshold.
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
