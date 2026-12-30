import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FACULTIES, PUBLIC_GAMES } from '../games.ts';
import { Decoration } from '../shared/Decoration.tsx';
import { GameList } from '../shared/GameList.tsx';
import { Try } from './Try.tsx';
import { Workshop } from './Workshop.tsx';
import './home.css';

declare const __HF_LIBRARY_VERSION__: string;
declare const __HF_PACKAGE_VERSION__: string;

const ACTIVE_GAMES = PUBLIC_GAMES.filter((g) => g.status === 'active');
const EXILE = 'https://pocketpicnic.party/exile/';

const REPO = 'https://github.com/adam0white/human-framework';
// The shape of packages/human/examples/minimal.ts, the complete host that the package tests run.
const SNIPPET = `const run = need(createRun(spec));        // need() unwraps { ok, value }
need(createPerson(run, aylin));             // authored state: body, character, norms...
let result = need(step(run, { until, inputs: [offers] }));
while (result.boundary.type === 'world-required') {
  // Aylin chose. Your world decides what happened and says so.
  result = need(step(run, { until, inputs: resolve(result.boundary.requests) }));
}
inspect(run, { perspective: { kind: 'person', observer: 'aylin' }, people: ['aylin'],
  select: ['summary', 'events'] });       // what she did, and why`;
const INSTALL = 'npm install @adam0white/human-framework';

function Home() {
  return (
    <div className="page">
      <header className="top">
        <a className="mark" href="/">
          <Decoration kind="diamond" /> human framework
        </a>
        <a className="top-link" href={REPO}>
          GitHub
        </a>
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title">Simulated people who decide for themselves.</h1>
          <p className="lede">
            Human Framework is a TypeScript library for game characters. Change what Ada knows and see how she
            weighs a decision.
          </p>
          <Try />
          <article className="valley" aria-labelledby="exile-title">
            <img
              loading="lazy"
              src="/exile.webp"
              width="320"
              height="400"
              alt="Riding to a broken bridge in Alder Valley"
            />
            <div>
              <h2 id="exile-title">Exile 2.4</h2>
              <span className="valley-meta">Alder Valley · 1–6 players · New worlds use HF 5.3.1</span>
            </div>
            <p>
              Ride to Lambing Hill and back. Open <strong>Skills → Practice</strong> to see what you learned.
              At Cinder Mine, look for Tam at the forge.
            </p>
            <div className="ctas">
              <a className="cta" href={EXILE}>
                Play Exile
              </a>
              <a href={`${EXILE}?renderer=three`}>Three.js version</a>
              <a href={`${EXILE}?lesson=barley`}>Try the trade</a>
            </div>
            <Workshop />
          </article>
        </section>

        <section id="play" aria-labelledby="play-title">
          <h2 id="play-title">More story games</h2>
          <GameList games={ACTIVE_GAMES.slice(0, 3)} />
          <p className="note">
            <a className="ranking-link" href="https://pocketpicnic.party/?who=story">
              All story games
            </a>
          </p>
        </section>

        <section aria-labelledby="does-title">
          <h2 id="does-title">What a person has</h2>
          <dl className="faculties">
            {FACULTIES.map(([name, body]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{body}</dd>
              </div>
            ))}
          </dl>
          <p className="note">
            With the same initial state, inputs, host logic and engine version, decisions repeat. Records
            retain scored terms for top considered options; history is bounded. Person state is plain JSON. A
            full replay also needs host state and inputs.
          </p>
        </section>

        <section aria-labelledby="use-title">
          <h2 id="use-title">Use it</h2>
          <p>Requires TypeScript 7 or later and Node 24 or later.</p>
          <pre className="install">
            <code>{INSTALL}</code>
          </pre>
          <pre className="install">
            <code>{SNIPPET}</code>
          </pre>
          <ol className="steps">
            <li>Create a run from a seed and add a person with authored state.</li>
            <li>Step time forward with what your world offers right now.</li>
            <li>Tell the run what happened. Inspect the reasons for each choice.</li>
          </ol>
          <p>
            <a href={`${REPO}/blob/main/docs/api.md`}>Read the API</a> ·{' '}
            <a href={`${REPO}/blob/main/packages/human/examples/minimal.ts`}>full example</a> ·{' '}
            <a href="https://github.com/adam0white/games/blob/main/experiments/exile/hf/KERNEL.md#traveller-practice">
              How HF models residents and players
            </a>{' '}
            · <a href="https://www.npmjs.com/package/@adam0white/human-framework">npm</a>
          </p>
        </section>

        <section className="faith" aria-labelledby="faith-title">
          <h2 id="faith-title">Faith and science</h2>
          <p>
            HF is guided by Islamic teaching about the human being, read alongside current science. It models
            how a person understands a norm. HF never computes divine acceptance or assigns quantities to the
            ruh.
          </p>
          <p>
            <a href={`${REPO}/blob/main/research/reconciliation.md`}>How the two are reconciled</a>
          </p>
          <p className="margin">Prayer and fasting can affect a character’s choices in the games.</p>
        </section>
      </main>

      <footer className="foot">
        <span>
          <Decoration kind="diamond" /> human framework v{__HF_LIBRARY_VERSION__} · earlier games v
          {__HF_PACKAGE_VERSION__}
        </span>
        <span>
          code MIT · docs CC BY 4.0 · <a href={REPO}>source</a>
        </span>
      </footer>
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Home />
    </StrictMode>,
  );
}
