import { useState } from 'react';
import { crossing, pottery } from './questions.ts';

type Example = 'ferry' | 'kiln';
const names = { ferry: 'The crossing', kiln: 'The kiln' };
function Sketch({ example, high }: { example: Example; high: boolean }) {
  return (
    <svg aria-hidden="true" className="sketch vignette" viewBox="0 0 160 95">
      {example === 'ferry' ? (
        <>
          <path d="M5 57q14-7 36-5t37-6M96 47q21-4 59 5M10 54l20-24 17 19m-9-11 19-22 31 30m19-8 12-13 23 24M51 23l5 6 6-7M21 47l4-5m-1 1-1 7M137 39V9m-5 10 5-11 6 13m-14 5 8-11 8 11m-17 8 10-12 10 13" />
          <path d="M7 63q14-6 37-4m74-7 27 3m-134 19 17-2m99-2 24-2M51 83h15m29-4 25 1m-88-1 12-1m24 10 14-1" />
          <g transform={high ? 'translate(0 -8)' : 'translate(0 0)'}>
            <path d="M41 58q36 10 77-3l-8 13q-23 10-58 2ZM47 64q33 8 66-3M64 60l4-12 8-2 8 11m3 2 2-9 10-3 7 10" />
            <path
              className="accent"
              d="M80 59V13q19 11 29 29l-25 2 1-22m-5-7L56 48l19-2m-35 31q16-4 32 0t39-2m4 2 14-2"
            />
          </g>
          {high && <path className="accent" d="m10 59 16-2m7 12 8-1m80-9 18-1m-82 15 14 2m15-1 13-1" />}
        </>
      ) : (
        <>
          <path d="M24 71c-17-16 0-33 8-37l-4-4q9-9 30-3l-3 6c11 9 22 21 10 37q-16 7-41 1ZM32 34q10 4 23-1M29 29q14 5 28-1M14 76l52 4M90 76h52M28 81l18 2m30-15q-9-31 11-41V14q21-6 39-1v14q21 15 8 42-28 10-58-1Z" />
          <path d="M88 16q19 5 37-1M87 27q16 5 38 0m-46 36q25 10 55-1M92 60l1-19m35 19-1-18M31 64l1-12m-5 9 2-14m101 0-1-7m-4 8-3-9" />
          <path
            className="accent"
            d="M20 48q21 7 46-3m-42-3q23 6 39-3m26-3 11 14 7-12 7 12 9-14M99 20l2 4m7-3v4m9-4-1 3M42 59l4-4 4 4-4 4Z"
          />
        </>
      )}
    </svg>
  );
}

function Crossing() {
  const [high, setHigh] = useState(true),
    [ferry, setFerry] = useState(true),
    [busy, setBusy] = useState(false);
  const result = crossing(high, ferry, busy);
  const first = result.selected?.steps[0]?.id;
  const verdict =
    first === 'boat'
      ? 'I’ll wait for the boat.'
      : first === 'ford'
        ? 'I’ll wade across.'
        : first === 'bridge'
          ? 'I’ll go by the bridge.'
          : 'I’ll stay at the mill.';
  const routeNames: Record<string, string> = { boat: 'Ferry', ford: 'Ford', bridge: 'Bridge' };
  return (
    <>
      <div className="question">
        <Sketch example="ferry" high={high} />
        <p>
          “Ada, can you take this bread across the river?”
          <br />
          She has 90 minutes. The baker pays six coins on delivery.
        </p>
      </div>
      <div className="switches">
        <label>
          <input type="checkbox" checked={high} onChange={(e) => setHigh(e.target.checked)} />
          High water
        </label>
        <label>
          <input type="checkbox" checked={ferry} onChange={(e) => setFerry(e.target.checked)} />
          Ferry ticket
        </label>
        <label>
          <input type="checkbox" checked={busy} onChange={(e) => setBusy(e.target.checked)} />
          Overtime pay at the mill
        </label>
      </div>
      <div role="status" aria-atomic="true">
        <p className="verdict">{verdict}</p>
        <p>
          {first === 'boat'
            ? 'A 45-minute wait and a 15-minute trip still leave her ahead.'
            : first === 'ford'
              ? 'The ford takes 20 minutes. At low water she expects to get through most days.'
              : first === 'bridge'
                ? 'She can make it on foot, with no time to spare.'
                : 'No route earns her as much as the shift she’d give up.'}
        </p>
      </div>
      <details>
        <summary>Compare the routes</summary>
        <p>
          Ada gives up {busy ? 'six coins' : 'one coin'} an hour in wages, including time spent waiting. The
          ford costs half a coin and a failed crossing costs three more. The ferry costs one. The bridge costs
          one and a half.
        </p>
        <table>
          <caption>Estimated gain over staying at the mill</caption>
          <thead>
            <tr>
              <th scope="col">Way</th>
              <th scope="col">Time</th>
              <th scope="col">Delivery</th>
              <th scope="col">Gain</th>
            </tr>
          </thead>
          <tbody>
            {result.alternatives.map((plan) => (
              <tr key={plan.steps[0]?.id}>
                <th scope="row">{routeNames[plan.steps[0]?.id ?? '']}</th>
                <td>{plan.arrive / 60000} min</td>
                <td>{Math.round(plan.chance * 100)}%</td>
                <td>{plan.expectedUtility.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          The host supplies the estimates and wording. HF’s <code>comparePlans</code> ranks the available
          routes, including the option to decline.
        </p>
      </details>
    </>
  );
}

function Kiln() {
  const [blue, setBlue] = useState(true),
    [crack, setCrack] = useState(false);
  const { reading, tests } = pottery(blue ? 'blue' : 'white', crack);
  return (
    <>
      <div className="question">
        <Sketch example="kiln" high={false} />
        <p>
          “Ada, which glaze would you fire today?”
          <br />
          Two blue jars survived the kiln. Two white ones cracked.
        </p>
      </div>
      <div className="switches">
        <label>
          <input type="checkbox" checked={!blue} onChange={(e) => setBlue(!e.target.checked)} />
          Try white glaze
        </label>
        <label>
          <input type="checkbox" checked={crack} onChange={(e) => setCrack(e.target.checked)} />A blue jar
          cracks too
        </label>
      </div>
      <div role="status" aria-atomic="true">
        <p className="verdict">
          {reading.support > 0
            ? 'I’d use blue again.'
            : reading.support < 0
              ? 'I’d avoid white.'
              : 'I can’t tell from the glaze.'}
        </p>
        <p>
          {reading.support === 0
            ? 'The last jar broke the pattern. She needs another clue.'
            : 'The colour predicted the result on all four days. She still doesn’t know why.'}
        </p>
      </div>
      <details>
        <summary>Read her firing notes</summary>
        <ol>
          {tests.map((record) => (
            <li key={record.evidence}>
              {record.cues[0]?.value} glaze · {record.success ? 'intact' : 'cracked'}
            </li>
          ))}
        </ol>
        <p>
          HF’s <code>inferProcedure</code> needs at least two separate observations on each side. A single
          exception here stops it recommending or warning against either glaze.
        </p>
      </details>
    </>
  );
}
export function Try({ initial = 'ferry' }: { initial?: Example }) {
  const [example, change] = useState<Example>(initial);
  return (
    <div className="try">
      <div className="chooser">
        {(['ferry', 'kiln'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={example === k} onClick={() => change(k)}>
            {names[k]}
          </button>
        ))}
      </div>
      <div hidden={example !== 'ferry'}>
        <Crossing />
      </div>
      <div hidden={example !== 'kiln'}>
        <Kiln />
      </div>
    </div>
  );
}
