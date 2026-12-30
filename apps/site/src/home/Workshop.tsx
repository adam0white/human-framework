import { useState } from 'react';

// Exile 2.3, scripts/exile-forge.test.mjs. Three selected pairs, not a sample for estimating odds.
const worlds = [
  { seed: 1, alone: 17, taught: 20 },
  { seed: 3, alone: 17, taught: 17 },
  { seed: 11, alone: 20, taught: 20 },
] as const;

const drawings = {
  Hammer:
    'M9 14l10-9 5 1 20 22-11 10-4-1Z M12 13l19 20 9-9M18 11l5-4m0 6 2-2M26 33 9 52q-1 3 5 4l18-19M16 47l3 2m-5 0 3 3',
  Axe: 'M11 53Q29 32 38 8l5 2q-9 21-27 46ZM37 12l-5-3-5 9 5 4m9-7q9 6 17 3 2 12-10 21c-1-7-7-10-12-12m18-8q1 10-7 15m-5-14-2 4M16 48l4 2m-6 0 4 3',
  Knife: 'M26 34 56 5Q54 23 32 39ZM31 35l16-16M22 31l13 12m-10-7L9 51l4 5 17-16M21 40l1 7m-5-3 1 7m-5-3 1 6',
};

function Tool({ name }: { name: keyof typeof drawings }) {
  return (
    <svg className="tool" viewBox="0 0 64 60" aria-hidden="true">
      <path d={drawings[name]} />
    </svg>
  );
}

export function Workshop() {
  const [world, setWorld] = useState<(typeof worlds)[number]>(worlds[0]);
  return (
    <details className="workshop">
      <summary>What did Tam’s lesson change?</summary>
      <p>
        In Exile 2.3, Rowan forged a hammer alone in one run and with Tam in the other. Once Craft updated,
        Rowan made the axe and knife alone in both runs.
      </p>
      <div aria-live="polite" aria-atomic="true">
        <table aria-label={`Weapon damage in world ${world.seed}`}>
          <thead>
            <tr>
              <th scope="col">Damage</th>
              <th scope="col">Alone</th>
              <th scope="col">With Tam</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                <Tool name="Hammer" />
                Hammer
              </th>
              <td>42</td>
              <td>42</td>
            </tr>
            <tr>
              <th scope="row">
                <Tool name="Axe" />
                Axe
              </th>
              <td>25</td>
              <td>25</td>
            </tr>
            <tr>
              <th scope="row">
                <Tool name="Knife" />
                Knife
              </th>
              <td className={world.alone === 20 ? 'fine' : undefined}>{world.alone}</td>
              <td className={world.taught === 20 ? 'fine' : undefined}>{world.taught}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <fieldset className="chooser" aria-label="Recorded world">
        <span>World</span>
        {worlds.map((w) => (
          <button type="button" key={w.seed} aria-pressed={world === w} onClick={() => setWorld(w)}>
            {w.seed}
          </button>
        ))}
      </fieldset>
      <p className="footnote">
        Both hammers took nine game minutes and the same materials. Tam’s lesson counted immediately. Solo
        practice counted 21 game minutes later. The lesson raised the chance of a fine knife (20 damage) from
        about 5% to 9%.
      </p>
    </details>
  );
}
