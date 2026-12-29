# Is a short lesson still useful a week later?

Nora has 200 hours of woodturning experience. She last used the lathe
180 days ago. One morning she has 15 minutes to work. We check what she
remembers immediately before the job settles, immediately afterward, and
again after one and seven days away from the workshop.

Her first reading is 0.697921 in every run. Both versions give her the
same immediate benefit. On 5.1.3 her refresher leaves her *below* the
control a day later. On 5.2.0 she keeps a small advantage after a week.

| Job | Immediate | Day 1, 5.1.3 | Day 1, 5.2.0 | Day 7, 5.1.3 | Day 7, 5.2.0 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Joinery without transfer | 0.697921 | 0.697465 | 0.697465 | 0.694746 | 0.694746 |
| Joinery with zero transfer | 0.697921 | 0.697323 | 0.697465 | 0.693763 | 0.694746 |
| Joinery with transfer factor 0.2 | 0.698010 | 0.697412 | 0.697553 | 0.693851 | 0.694833 |
| Woodturning | 0.697982 | 0.697384 | 0.697525 | 0.693826 | 0.694807 |

The table shows simulated competence at the lathe. Only the last job adds
15 minutes to Nora’s turning practice. Her joinery starts at 0.52 after
40 hours of practice, so the two tasks offer different opportunities to
learn. A fifth job without any skill demand matches the first row exactly.
These values describe one game character on seed 7.

## What changed?

The [skill model](../../packages/human/src/skills/skills.ts) retains 60% of
the gain above a starting level of 0.05. Nora once reached 0.8. Her
long-term minimum is 0.05 + 0.6 × (0.8 − 0.05) = 0.5. In 5.1.3, a
lesson could reset that calculation using her *current* ability.
After the transfer, the new minimum was 0.438806.

HF 5.2.0 remembers her earlier peak for this calculation. A lesson still
starts from her current ability. If she sets a new personal best, the
minimum rises. A transfer of zero leaves both the level and date alone.

This comparison holds later activity fixed. Both learners rest. It
doesn’t predict which person will learn more during a second course.
Prior practice also affects learning rate.

## Reproduce

Use Node 26.12.0 with built checkouts of HF 5.1.3 and 5.2.0. Run
`pnpm install --frozen-lockfile` then `pnpm -C packages/human run build`
in each. From this directory, set `OLDER` to the path of the 5.1.3
checkout and run the same [driver](practice.mjs) twice.

```sh
node practice.mjs "$OLDER" | cmp - 5.1.3.json
node practice.mjs ../.. | cmp - 5.2.0.json
```

[5.1.3](5.1.3.json) and [5.2.0](5.2.0.json) include the engine build
and schema. The driver uses the learner’s own view, restores a JSON
archive after the job, then checks replay again after a week. It
compares receipts with the learner’s readings when available. The
`read` values follow the four observation times in order. `changed`
is extra practice time in milliseconds.

The driver checks for reversals on 5.2.0. Run
`node practice.mjs "$OLDER" --expect-monotone` to see that check fail
for both positive lessons on 5.1.3. The [skill tests](../../packages/human/test/skills.test.ts)
also cover observation, further disuse and an interruption before work starts.
