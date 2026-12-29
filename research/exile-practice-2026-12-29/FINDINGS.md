# What Exile can verify from a private learning receipt

In Exile 2.2.0, five bakes earned two Craft receipts. The baker bought grain three times and baked four times at tick 0. After a reload at tick 169, the baker made one more batch of flatbread. The three purchases earned one Trade receipt. HF 5.2.0 returned one private practice row per settled work span. HF 5.1.3 returned no rows. Practice time, the minutes shown to each player and the Artisan practice requirement matched between engines.

| Traveller and skill | First 30 min (ms) | Next 30 min (ms) | Last 30 min (ms) | Total (ms) |
| --- | ---: | ---: | ---: | ---: |
| Baker, Craft | 1,281,599 | 1,310,398 | 0 | 2,591,997 |
| Baker, Trade | 518,398 | 0 | 0 | 518,398 |
| Second seat, Care | 935,999 | 0 | 0 | 935,999 |
| Third seat, Walking | 647,999 | 0 | 0 | 647,999 |
| Seats four through six, each | 0 | 0 | 0 | 0 |

The baker earned the same amounts solo and in a six-seat world. The second seat fed a horse, then disconnected for 44 ticks. The third walked for 45 ticks. Three remained online and idle. The first seat saw 21 Craft minutes at tick 125 and 43 at tick 250, enough for the 36-minute Artisan requirement. Exile reserves one or two milliseconds at span boundaries. The table uses the exact HF durations.

For each successful step, the host matched person, skill, work evidence ID, completion time, status and duration to the accepted outcome. Summed deltas equaled changes in inspected practice time on all nine skills per traveller. A returning learner needs fresh inspection for current competence. The first Craft receipt ended at 0.1872850623. The next started at 0.1872805918 after retention loss. Historical gains alone cannot reconstruct that value.

The shared world advanced 375 ticks. The disconnected seat counted 331 ticks including unfinished time. Each engine reopened only its own save. The resumed and uninterrupted final archives matched byte for byte within each of the four runs. The final 30 minutes had no new inputs or practice. Other seats could not see the learner’s training, and no seat view included private learning rows.

This is a deterministic host simulation for one seed and difficulty. It does not test live clients, throughput, older-save migration or guided learning.
