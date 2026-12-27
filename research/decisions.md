# Decisions on contested points

Recorded 2026-10-04 on the user's direction: aim roughly for a post-sectarian, united understanding; where schools differ, take the most common position overall; decide pragmatically for a game framework and move on. No scholarly review is expected. These are engineering choices about which understanding the framework models by default, not rulings. Hosts may configure a person's understanding differently.

| Point | Decision (framework default) | Basis | Source notes |
|---|---|---|---|
| <a id="schedule-sunrise"></a>End of Fajr | Sunrise | Agreed across schools | [prayer-times-sources.md](prayer-times-sources.md) §1 |
| <a id="schedule-afternoon"></a>Start of Asr | Shadow equal to the object's length (plus the noon shadow) | Majority (Maliki, Shafi'i, Hanbali, and Abu Yusuf and Muhammad among Hanafis); also Diyanet's calendar | prayer-times-sources.md §1, §4 |
| <a id="schedule-twilight"></a>End of Maghrib / start of Isha | Disappearance of the red twilight (shafaq ahmar) | Majority (Maliki, Shafi'i, Hanbali, and the two Hanafi companions); Abu Hanifa's white twilight is the minority | prayer-times-sources.md §2 |
| <a id="schedule-dawn"></a>End of Isha | Preferred until midnight; still valid until true dawn | Common ground across schools (preferred time differs: a third or half the night) | prayer-times-sources.md §1 |
| <a id="schedule-begin"></a>A prayer begun in its time | Counts as prayed in time (ada') when finished after the window's end. Framework default: an act begun inside the window keeps it, and a firmly convinced person does not abandon it once the window has ended (the will's omission rule, engine 1.9.0). Not modelled: the Hanafi view that sunrise during Fajr invalidates it, and that delaying on purpose until part of the prayer falls outside its time is blameworthy though it counts | Bukhari 579, Muslim 608 (one rak'ah of Fajr before sunrise, or of Asr before sunset, catches the prayer). Schools differ only on how much must fall inside: one rak'ah (Maliki, Shafi'i) or the opening takbir (Hanafi, Hanbali). "Begun inside the window" is an engineering simplification covering both | [prayer-times-sources.md](prayer-times-sources.md) §6 |
| <a id="schedule-intervals"></a>Makruh times | Sunrise until about 20 minutes after, solar zenith, the last minutes before sunset; the day's own Asr may still be prayed before sunset | Common core across schools; the length after sunrise is a labelled simplification (Diyanet gives 40–50 minutes) | prayer-times-sources.md §3 |
| Smoking while fasting | Breaks the fast; the day is made up | Diyanet and Hanafi texts; widely held. Expiation (kaffara) is not modelled: disputed | [fasting-sources.md](fasting-sources.md) §1 |
| <a id="schedule-eid"></a>Eid al-Fitr prayer | Offered on Eid morning from shortly after sunrise until before midday, as a strongly emphasised prayer (wajib for Hanafis, sunnah mu'akkada for most others); in congregation; no individual make-up | Schools differ on status; all hold it strongly emphasised | [eid-and-mourning-sources.md](eid-and-mourning-sources.md) A |
| <a id="schedule-missed"></a>Missed prayers | A missed prayer leaves a make-up debt (qada). Sleep, forgetting and unconsciousness lift blame, not the debt; after loss of reason or unconsciousness lasting beyond five prayers, the debt for that stretch drops. A mental break with reason intact is accountable | Majority positions; the five-prayer threshold is Hanafi, kept as the framework default | [capacity-and-excuse-sources.md](capacity-and-excuse-sources.md) |
| Zakat al-fitr | Not modelled yet | Liability depends on debts and nisab; deferred until a game needs it | eid-and-mourning-sources.md B |
| Grave visits, first-Eid mourning | Custom, not obligation; may appear as personal practice | Custom | eid-and-mourning-sources.md 1, 3 |
| Games | By default, prayer and fasting stay quiet parts of a life. Since 2026-10-26 any game may make faith a theme, a goal or a stake, and let the player fail it. History: the 2026-10-04 direction said faith was quiet background texture, never the theme, goal or central mechanic | Owner directions, 2026-10-04 and 2026-10-26 | AGENTS.md, Faith |
| Consent to marriage | Both spouses' own consent is required; a guardian cannot compel (ijbar is not modelled) | Bukhari 5136 and 5138 and every contemporary source fetched point to required consent; classical schools differ on a father compelling a virgin, so the framework takes the position that also matches the hadith and modern practice | [marriage-sources.md](marriage-sources.md) §1 |
| Guardian (wali) for the bride | Default Islamic understanding: the bride's guardian consents (three of four schools; Hanafi is the named exception). A guardian who refuses unjustly does not block | Majority by school count; 2:232 and Bukhari 5130 on unjust blocking. Held only by people a host gives `MARRIAGE_NORMS`; the generic custom has no guardian requirement | marriage-sources.md §2 |
| A man's parents | A matter of obedience and good relations (birr), obligatory in some cases and not others; it does not affect validity. In the framework: a weighed voice, not a validity condition | No source treats the groom's parents' approval as a validity condition. Direction rests on contemporary fatwas only (islamqa.info 98768, 26852, quoting Ibn Taymiyya that refusing a spouse the parents choose is not disobedience), not classical school texts; the wali rules concern the bride | marriage-sources.md §2 |
| Prohibited degrees | Blood, foster and in-law degrees of 4:22–23; cousins allowed; fosterage is not modelled (no foster relation in the framework) | Qur'an 4:22–24 | marriage-sources.md §5 |
| Courtship | No seclusion (khalwa): courting is chaperoned or in company; looking at a prospective spouse is permitted | Bukhari 5233, Muslim 1341 (consensus per Nawawi); Tirmidhi 1087 | marriage-sources.md §6 |
| Marriage age | Host-supplied; default 18 | Turkish Civil Code full capacity at 18; Diyanet press report that 18 fits Islamic principles; an engineering default, not a ruling | marriage-sources.md §10 |
| Widowhood | A widow waits four months and ten days before remarrying (130 days, an engineering rounding of the lunar count); a widower has no waiting period | Qur'an 2:234, Bukhari 1280; SeekersGuidance | marriage-sources.md §8 |
| Mahr, witnesses, announcement | Host ceremony, not modelled | Agreed elements, but they add nothing to a person's decision in the framework | marriage-sources.md §3–4 |
| Divorce | Not modelled yet (deferred) | Permitted with a procedure (2:229, 65:1); deferred until a game needs it | marriage-sources.md §9 |
| Polygyny | Not modelled; `maxSpouses` 1 by default | Engineering scope choice, not a statement about the norm | — |
| Qalb, nafs, fitra, ʿaql as state (2026-10-18) | Upheld: no stored scalar. They appear as read-only lenses over existing state, and a person's held reading of their own inner events is stored with provenance | Owner: "interpretations people hold, not the truth itself"; islamic-foundations §2; inventory §8 | [reconciliation.md](reconciliation.md) §2 |
| Nafs vocabulary | Only the three Qurʾanic descriptions (12:53, 75:2, 89:27), as descriptions of one self's patterns; no ladder, no three agents; later stations not modelled | Qurʾan text; common ground; owner accepted the mapping 2026-10-18 ("Nafs looks good") | reconciliation.md §3 |
| Inner suggestion (khatir, waswas) | Not a deed and not a breach until assented in act or speech; only assent reaches the conscience record | Bukhari 5269 (already the HF spine); majority understanding | reconciliation.md §3, §6 |
| Response to an inner suggestion | Turning away (seeking refuge, redirecting) as a practised response, not arguing or suppressing | Bukhari 3276 / Muslim 134; convergent with suppression-rebound evidence | reconciliation.md §5–6 |
| Held reading of inner suggestions | Per person: whisper, inclination, intrusion, or the scrupulous `fault` reading; the first three share mechanics; `fault` differs only in appraisal (guilt at the thought, from the person's own understanding); a recurrence term is an off-by-default assumption | Engineering choice from tradition and empirical evidence; hosts configure | reconciliation.md §4–5 |
| ʿAql | Sourced from Qurʾanic usage of reasoning verbs only; hadith praising ʿaql are not used (many are weak) | Caution on grading | reconciliation.md §3 |
| Dhikr, shukr, sabr | Modelled only for attentional and regulatory effects; no reward, increase or answered-prayer mechanic; absence of a number is not a denial | AGENTS.md rules; islamic-foundations §5 | reconciliation.md §3–4 |
| Reward for a resisted bad intention (Bukhari 6491) | Acknowledged as a held belief; never computed | No divine accounting by rule | reconciliation.md §6.1 |

<a id="GDI-162"></a>

## Zakat al-fitr opt-in contract (GDI-162, 2026-10-25)

This section supersedes the older “not modelled yet” row for opt-in hosts only.

- **Transmitted sources:** Bukhari 1503 and 1509 describe a food amount and payment before the Eid prayer. The source record used substitute sites; it did not directly verify sunnah.com or the Arabic. No Qur'an verse is presented here as specifying this amount. See [eid-and-mourning-sources.md](eid-and-mourning-sources.md) §2 and its verification limits.
- **Interpretation:** the person may hold zakat al-fitr as obligatory. The source record distinguishes the Hanafi nisab/net-needs-and-debts test from the Shafi'i provisions test. Neither is inferred from generic Person state. Hosts supply the person's eligibility assessment. Food quantities and cash equivalents differ by interpretation; the recorded Diyanet 240 TL figure applies only to its stated 2026–2027 period. There is no universal cash amount. Diyanet says missed payment remains owed at the first opportunity.
- **Engineering (fix1):** the explicit opt-in helper requires a held norm, host-assessed eligibility, a positive amount in host resource units, an opening minute and a preferred before-prayer deadline. It returns two separate commitments: `commitment` is a norm-free appointment reminder ending at the preferred deadline; `payment` is a duty linked to the held norm, open from the supplied opening through `MAX_MINUTE`, the framework's finite timestamp horizon, not a religious deadline. Both explicitly use `completion: 'end'`: only a confirmed full-payment outcome whose completion minute is inside the window can keep it. Beginning a transfer is not a receipt. Hosts adopt both with `promise` and list both adopted ids in the full-payment affordance's `fulfills`, so an early full receipt keeps both in one composite `finish`. A late full receipt keeps only payment; it cannot rewrite a missed reminder. Partial transfers use a different action and never publish full-payment completion. Hosts retain the plan and cumulative confirmed receipts; the pure reading reports the outstanding amount and elapsed preferred time. The payment duty continues to offer ordinary agenda utility after the preferred time, including after partial payment. It has no new first-opportunity detection, immediate omission veto, or religious lateness severity. Its finite horizon is a representation limit; hosts must not treat it as a discharge date. Missing the reminder retains ordinary personal-plan memory, distress and esteem cost, with no linked-norm breach. No generic missed-cost rule is suppressed. No automatic calendar date, currency conversion, recipient ruling, dependent assessment, receipt store or new Person slice is introduced. The general completion-time option is explicit; absent it, duty/prayer overlap, underway protection and will paths remain unchanged. Native Person save/restore and replay retain it. Portable calendar-persona transport is unchanged; its strict field whitelist rejects this new option, so no cross-game transport support is claimed.
- **Scope:** this represents a person's held understanding. It computes no divine acceptance, reward, purification or ruh quantity. Before/after timing is a calendar fact, not a religious verdict. Hosts keep faith gentle; no game adoption or Eid-cost change belongs to this candidate. Existing calls and the default norm catalog remain exact.


## Community death facts and attended knowledge (2026-10-25)

For the explicit community/attended mode, widowhood is a factual bond change at the declared death minute.
The waiting interval already fixed by the marriage custom starts there, even when notice is dropped or arrives later.
This follows the held interpretation in [marriage-sources.md §8](marriage-sources.md#8-widowhood): Qur'an 2:234 and Bukhari 1280 support the interval; the cited contemporary explanation places its start at death.
The interval remains 130 days as an engineering rounding, not a new ruling.
Only attended news marks a social tie as deceased and produces grief. Knowledge does not determine whether the marriage has ended.
The scheduler knows only its discovery clock; it does not infer a biological death minute within a tick.
Omitted `tellDeath` options retain the previous receipt-time behavior for exact continuation.

### HF 3.2 repair boundaries (candidate, 2026-10-26)

`warmth-through-25` uses the existing family responsiveness expression at zero warmth: 0.3 × normalized carer mood. When all warmth weights vanish, living carers count equally for attachment only. F10/F11 support responsiveness as a modeling direction; neither establishes this boundary, its coefficients or its rate. No living carers supplies no exposure. Values, norms and voice trust still receive zero warmth influence. The omitted model retains its original arithmetic.

`widowhoodMortality` reads factual widowhood status and `endedAt`, independently of heard news or grief. F20 records aggregate widowhood associations, not the effect before a spouse learns of the death. The current status-based multiplier is an engineering assumption. Whether knowledge should gate any mortality effect remains a source/model question for the later body batch (review 2026-11-15); no source here justifies changing the gate in this repair. Factual bond timing and attended grief provenance remain separate.

## Funeral and condolence source decisions (2026-10-26)

These adopt the proposed rows in [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §9 as held-understanding defaults for the proposed slice. No runtime norm or API is added by this record. Access limits, conflicting reports and every unsourced item in that record still apply. Hosts may configure a person's understanding differently. No reward, divine acceptance, spiritual state of the dead or worship score is computed. Whether a game makes faith a theme, goal or stake follows the Games row above (AGENTS.md, Faith).

| Point | Decision (framework default) | Basis | Source notes |
|---|---|---|---|
| Funeral prayer standing (2026-10-26) | Group-held duty (fard kifaya), discharged for all when at least one person performs it; congregation preferred, not required | Agreed across schools (consensus reported); one performer valid per Shafi'i and Turkish Hanafi pages | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §1a |
| Funeral prayer attendance count (2026-10-26) | No sourced quorum. Any host `quorum` is labelled an engineering assumption; 40, 100 and three rows are read as intercession counts | Muslim 947, 948; Abu Dawud 3166; Al-Kafi #1693 | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §1b |
| Who leads the funeral prayer (2026-10-26) | The family or the deceased's nominee first, then the ruler or mosque imam; delegable. Hanafi order (authority, then mosque imam) kept as a held alternative | Shafi'i, Maliki, Hanbali vs Hanafi (Mathabah); conflicting Fiqh al-Sunnah report recorded | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §1c |
| Women at the funeral (2026-10-26) | May pray the funeral prayer; following the bier disliked, not forbidden | Bukhari 1278 read as dislike by the majority; Malik more permissive | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §1d |
| Condolence window (2026-10-26) | Within three days counted from the death, once; repeat disliked; travellers and late learners exempt | Hanafi, Shafi'i, Egypt; minority (Ibn Baz, some Hanbalis) sets no limit | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §4a |
| Food at the condolence house (2026-10-26) | Neighbours and relatives bring food (sunnah); the family hosting a meal is disliked; plain refreshments not covered | Ja'far hadith (Abu Dawud 3132, Tirmidhi 998, Ibn Majah 1610); Hanafi, Hanbali, Maliki (Ibn al-Hajj); Jarir report grading disputed | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §4c |
| Sitting to receive condolence (2026-10-26) | Disputed custom, no default norm. Majority dislike (Shafi'i, Hanbali, Maliki); Hanafi Ibn Nujaym permits three days | islamqa.info 215016 with classical citations | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §4d |
| Recitation and gifting reward to the dead (2026-10-26) | Majority view held by default: recitation and gifted reward may benefit the dead; supplication and charity agreed. Never computed | Dar al-Ifta 6494 (Shafi'i, Hanafi, Hanbali majority; later Malikis); classical Shafi'i view recorded | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §4d |
| 3rd, 7th, 40th, 52nd-day observances (2026-10-26) | Custom with no religious basis; held by a person as custom only | Diyanet Kurul 372; Deoband; Egypt permissive on anniversaries (snippet) | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §4d; eid-and-mourning §5 |
| Debts of the deceased (2026-10-26) | Funeral costs, then debts, then bequests (≤ a third), then heirs; heirs not bound beyond the estate; volunteers may settle | Qur'an 4:11–12; Diyanet 1071; Jordan 228887 | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §6 |
| Missed fasts of the dead (2026-10-26) | Feeding per missed day from a bequest (≤ a third) or volunteered; nothing owed if the excuse lasted until death; wali's fasting held as the alternative | Dar al-Ifta 2554: Hanafi, Maliki, later Shafi'i, preponderant Hanbali; Bukhari 1952 basis of the alternative | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §7 |
| Missed prayers of the dead (2026-10-26) | Nobody prays them on the dead's behalf; prayer-iskat and devir are customs with no basis per Diyanet | Diyanet Kurul pages | [janazah-and-taziyah-sources.md](janazah-and-taziyah-sources.md) §7 |

## Fiction and lying source decisions (2026-10-26)

These record a pragmatic held-understanding default for a proposed opt-in slice, not a ruling or a qualified scholarly verdict. This limited source set does not establish a numerical majority. Source positions, interpretation and engineering extensions remain distinct in [fiction-and-lying-sources.md](fiction-and-lying-sources.md). No runtime behavior is added by these rows.

| Point | Decision (framework default) | Basis | Source notes |
|---|---|---|---|
| Fiction in a shared frame | Proposed held understanding: an invented line whose subject and content the intended audience understands as fictional is not itself a false factual report. Interactive pretending, role-play and improvisation are explicitly engineering extensions | Raghib cited via TDV on instructive fiction; Q&A 224977 on educational dialogue, expressly distinct from acting; Egypt's separate conditional acting permission. Chosen pragmatically, not established as a majority | [fiction-and-lying-sources.md](fiction-and-lying-sources.md) §1–3 |
| Audience knowledge | Host records frame, speaker, intended audience and provenance that the intended audience understands each line's subject and content as fictional. Shared knowledge of staging or a tag alone is insufficient. Unknown or mixed assertion scope gets no automatic fiction exception or automatic lying breach; the ordinary held norm decides. Real-world factual assertions inside agreed fiction retain that norm and foreseeable real-world consequences | Engineering safeguard for the proposed interpretation, not a sourced universal rule | fiction-and-lying-sources.md §3 |
| False attribution to a real person | Inventing words or deeds and falsely attributing them to an identifiable real person, whether named or not, remains a breach under this conservative understanding, including inside fiction | Q&A 224977 explicitly prohibits invented attribution in educational dialogues; extending the safeguard across fiction is a modeling decision, not a claim of universal agreement | fiction-and-lying-sources.md §1–3 |
| Jest | A true jest adds no falsehood. A knowingly misleading false factual report receives no jest exception. Treating a joke everyone concerned knows is invented like shared fiction is an engineering assumption, not a sourced permission | The quoted Ibn Uthaymin warning about lying for laughs cuts against a broad permission; no separate jest ruling is established here | fiction-and-lying-sources.md §1–3 |
| Stricter acting reading | A person may hold “acting is lying”; in-role falsehood remains a breach for that person even within shared fiction | Ibn Baz 3179 broadly prohibits acting as falsehood. Per-person selection is engineering; no numerical minority claim | fiction-and-lying-sources.md §1, §3 |
| Real-world norms and law scope | Fiction creates no automatic exception to real-world norms or applicable law. Real conduct during rehearsal retains its ordinary duties, consent, harm and promise constraints | Engineering scope boundary; permitted fiction content and actual conduct must remain distinct | fiction-and-lying-sources.md §3 |
| Three permitted untruths | Not modeled here; no generic exception follows | The draft's Muslim 2605a three-case list is Ibn Shihab's statement, not attributed here to the Prophet; no separate marfu passage verified in this record | fiction-and-lying-sources.md §2 |

No acceptance, ruh quantity, faith score or worship score is computed. These decisions represent a person's understanding. Actual reviewed research integration, the normal prose lane, a signed commit and exact green CI remain prerequisites to gateC.

## Concealed charity source decision (2026-10-26)

This is a source decision for _The Left Hand_, not a new runtime rule or a ruling.

| Point | Decision (held-understanding default) | Basis | Source notes |
|---|---|---|---|
| Concealing voluntary charity | Yusuf holds that concealment is generally preferable. Open giving is also praised and may have a stronger benefit. Visibility alone never proves ostentation or sincerity | Qur'an 2:271 and 2:274; Bukhari 1423 and Muslim 1031a; majority interpretation of voluntary charity reported by al-Shawkani via Islamweb, not independently surveyed | [concealed-charity-sources.md](concealed-charity-sources.md) §1–3. Model Yusuf's understanding, not a ruling. Never compute divine acceptance, reward, expiation, shade or ruh |

### HF 5 simulation decisions · 2026-12-27

Adam settled the two decision-gated roadmap rows in the HF and Exile session on 27 December.
These decisions specify behaviour for simulations. The sources for held interpretations remain
[the recorded guardian discussion](marriage-sources.md) and [the Eid source notes](eid-and-mourning-sources.md).

- **Q33.** A custom can require a guardian. Confirmed absence leaves eligibility open pending a
  host-recognized substitute. Missing evidence leaves the question open pending evidence. A named
  substitute needs a recognition record and a separate stance. This does not authorize either
  spouse to stand in for a guardian. Keep the existing unjust-refusal exception. A custom without
  the requirement remains available for other situations. Both partners must always consent for
  themselves. Adam left open additional context-specific flexibility. No additional exception is inferred.
- **Eid.** Retain the person's ordinary disappointment at missing a personally important plan.
  The recommended gathering creates neither a religious breach nor an individual make-up debt.

See `packages/human/test/partnering.test.ts` for transaction, refusal, recovery and replay evidence.
The calendar tests in the same directory check the independent standing and debt rules.
