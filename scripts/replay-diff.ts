/** Local host tool. No telemetry or uploads. Values are omitted by default. */
import { readFile } from 'node:fs/promises';
import { compareChoices, compareRuns } from '../packages/human/src/index.ts';

const args = process.argv.slice(2);
const values = args.includes('--values');
const choices = args.includes('--choices');
const files = args.filter((a) => a !== '--values' && a !== '--choices');
async function main() {
  const [left, right] = files;
  if (!left || !right || files.length !== 2)
    throw new Error('usage: npm run replay:diff -- <left.json> <right.json> [--choices] [--values]');
  const load = async (file: string) => JSON.parse(await readFile(file, 'utf8')) as unknown;
  const first = await load(left),
    second = await load(right);
  if (choices) {
    const choice = compareChoices(first, second);
    if (!choice.ok) {
      console.error(choice.error.code, choice.error.path);
      process.exitCode = 2;
      return;
    }
    const { matched, difference } = choice.value;
    console.log(
      JSON.stringify(values ? choice.value : { matched, difference: difference?.kind ?? null }, null, 2),
    );
    if (difference) process.exitCode = 1;
    return;
  }
  const result = compareRuns(first, second);
  if (!result.ok) {
    console.error(result.error.code, result.error.path);
    process.exitCode = 2;
    return;
  }
  const c = result.value;
  const field = (d: typeof c.input) => (!d || values ? d : { ordinal: d.ordinal, path: d.path });
  console.log(
    JSON.stringify(
      {
        transactions: c.transactions,
        opening: field(c.opening),
        input: field(c.input),
        state: field(c.state),
      },
      null,
      2,
    ),
  );
  if (c.opening || c.input || c.state) process.exitCode = 1;
}
main().catch((e) => {
  console.error(e instanceof SyntaxError ? 'Unreadable JSON.' : e.message);
  process.exitCode = 2;
});
