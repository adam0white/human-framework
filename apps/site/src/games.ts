/**
 * The list of Human Framework games on the home page of human.adamwhite.work. The games themselves and the game
 * lab live in https://github.com/adam0white/games.
 * Keep entries in rank order. Fields:
 *   id        short key; also picks a sketch in shared/sketches.tsx (an open notebook if none)
 *   rank      owner’s order, starting at 1
 *   status    active or frozen; frozen experiments stay playable
 *   name      title as shown
 *   href      the game's page as a full https URL; every game is marked as another site
 *   line      one-line pitch
 *   faculties HF faculties it shows, named as in FACULTIES below
 *   listed    false takes an archived game off the public list; its id and rank stay
 */
export type Game = {
  id: string;
  rank: number;
  status: 'active' | 'frozen';
  name: string;
  href: string;
  line: string;
  faculties: string[];
  /** false: archived. Off the home page; its id and rank stay. */
  listed?: false;
  /** A note shown on the public game list. Lab-only status stays in labNote. */
  publicNote?: string;
  labNote?: string;
  tryThis?: string;
};

/** Names of the HF faculties, with one line each. Games cite these names. */
export const FACULTIES: [string, string][] = [
  ['Body', 'hunger, sleep, injury, illness, tiredness that builds over days'],
  ['Forecast', '“I can do it, but I’ll be spent for the descent”'],
  ['Needs and feelings', 'safety, belonging, rest, meaning, and moods'],
  ['Memory and belief', 'episodes that fade, beliefs with a source'],
  ['Habits and character', 'routines, skills, traits and values that change slowly'],
  ['Will', 'yes, not now, cannot, will not, each with a reason'],
  ['Conscience', 'a person’s own understanding of each norm'],
  ['Inner life', 'a nudge toward good or ill, and looking back on the day'],
  ['Relationships', 'trust, favours, gossip, marriage, grief'],
  ['Narration', 'clear accounts of what a person did and why, with reviewed wording that can vary'],
  [
    'Portable roles',
    'a person can enter another game with remembered experience; each game checks what it can carry over',
  ],
  ['A whole life', 'birth, upbringing, aging, natural death'],
];

export const GAMES: Game[] = [
  {
    id: 'murmur',
    tryThis: 'Try giving the same advice twice. Listen for what Dilan remembers that evening.',
    rank: 1,
    status: 'active',
    name: 'The Two Voices',
    href: 'https://pocketpicnic.party/murmur/',
    line: 'You spend a week as one of two voices in Dilan’s head. Each evening, she reflects on her choices.',
    faculties: ['Inner life', 'Will', 'Forecast'],
  },
  {
    id: 'stairwell',
    tryThis: 'Tell one neighbour something you heard upstairs. Who else hears it by tomorrow?',
    rank: 2,
    status: 'active',
    name: 'The Stairwell',
    href: 'https://pocketpicnic.party/stairwell/',
    line: 'You are the building’s caretaker in a seven-flat Istanbul building. Deliver bread, empty bins and decide what to share about the residents.',
    faculties: ['Memory and belief', 'Relationships', 'Conscience'],
  },
  {
    id: 'pass',
    tryThis: 'Give the same job to two cooks. Compare their reasons for taking it or refusing.',
    rank: 3,
    status: 'active',
    name: 'The Pass',
    href: 'https://pocketpicnic.party/pass/',
    line: 'Run a small kitchen for four weeks. The people working with you can disagree with your instructions.',
    faculties: ['Will', 'Memory and belief', 'Relationships'],
  },
  {
    id: 'glance',
    rank: 4,
    status: 'active',
    name: 'The Glance',
    href: 'https://pocketpicnic.party/glance/',
    line: 'You run the night desk at a dam during a stormy week. Your tired keepers read the gauges.',
    faculties: ['Body', 'Forecast', 'Relationships'],
  },
  {
    id: 'watch',
    rank: 5,
    status: 'active',
    name: 'The Night Watch',
    href: 'https://pocketpicnic.party/watch/',
    line: 'Guide the watch in a walled village through many winters. The people grow older and raise new generations.',
    faculties: ['A whole life', 'Relationships', 'Memory and belief'],
  },
  {
    id: 'hearsay',
    listed: false,
    rank: 6,
    status: 'active',
    name: 'Hearsay',
    href: 'https://pocketpicnic.party/hearsay/',
    line: 'You run a tea garden by a fountain for two weeks. The news you share can change as people repeat it.',
    faculties: ['Memory and belief', 'Relationships', 'Conscience'],
    labNote:
      'Archived 2026-11-23: same street, cast and subject as The Stairwell; its code is kept for reuse.',
  },
  {
    id: 'goodhands',
    listed: false,
    rank: 7,
    status: 'active',
    name: 'Good Hands',
    href: 'https://pocketpicnic.party/goodhands/',
    line: 'You run a small placement agency in Izmir during November. Applicants may leave important things out in their interviews.',
    faculties: ['Memory and belief', 'Relationships', 'Habits and character'],
    labNote:
      'Archived 2026-11-23: the largest game to maintain and it opens on tabs and notes; the owner sees potential, so its code is kept for reuse.',
  },
  {
    id: 'valley',
    listed: false,
    rank: 8,
    status: 'active',
    name: 'The Valley',
    href: 'https://pocketpicnic.party/valley/',
    publicNote: 'A complete opening episode, from 07:00 to 13:00.',
    line: 'You hold an absent landlord’s seal. Hear household requests and decide how to answer.',
    faculties: ['Will', 'Memory and belief', 'Relationships'],
    labNote:
      'Archived 2026-11-23: one morning of a larger design, and the heading prints over the map on a phone.',
  },
  {
    id: 'voice',
    rank: 9,
    status: 'active',
    name: 'The Day You Say Nothing',
    href: 'https://human.adamwhite.work/voice/',
    line: 'You are a voice in Halil’s head during his first Ramadan, the fasting month, as a widower. He hears your advice and decides what to do.',
    faculties: ['Habits and character', 'Inner life', 'Relationships'],
  },
  {
    id: 'well',
    rank: 10,
    status: 'active',
    name: 'Twice at the Well',
    href: 'https://human.adamwhite.work/colony/',
    line: 'You guide two versions of the same village for two days. One follows your orders. The other has people who decide for themselves.',
    faculties: ['Will', 'Needs and feelings', 'Conscience'],
  },
  {
    id: 'warren',
    rank: 11,
    status: 'active',
    name: 'The Warren',
    href: 'https://pocketpicnic.party/warren/',
    line: 'A village builds a refuge in soft stone. You mark where to dig and ring the bell. The villagers decide when to work.',
    faculties: ['Will', 'Habits and character', 'Body'],
  },
  {
    id: 'repair',
    listed: false,
    rank: 12,
    status: 'active',
    name: 'Small Works',
    href: 'https://pocketpicnic.party/smallworks/',
    line: 'You run a repair workshop. Your neighbours can watch, learn and choose whether to help.',
    faculties: ['Habits and character', 'Memory and belief', 'Will'],
    labNote:
      'Archived 2026-11-23: frozen since 2026-10-20 with no owner verdict; testers found weak pressure.',
  },
  {
    id: 'neighbours',
    listed: false,
    rank: 13,
    status: 'active',
    name: 'Neighbours',
    href: 'https://pocketpicnic.party/neighbours/',
    line: 'Help six residents of a riverside town reopen their flooded community hall.',
    faculties: ['Relationships', 'Memory and belief', 'Needs and feelings'],
    labNote:
      'Archived 2026-11-23: frozen since 2026-10-20; a study more than a game, and the first visit downloads about 15 MB.',
  },
  {
    id: 'rope',
    rank: 14,
    status: 'active',
    name: 'The Rope',
    href: 'https://pocketpicnic.party/rope/',
    line: 'Lead five people up a mountain and back. Every one of them can say no.',
    faculties: ['Body', 'Forecast', 'Will'],
  },
  {
    id: 'commonstead',
    listed: false,
    labNote:
      'Archived 2026-11-23: a new game failed to start in the iPhone browser profile (Playwright WebKit); no owner verdict.',
    rank: 15,
    status: 'active',
    name: 'Commonstead',
    href: 'https://pocketpicnic.party/commonstead/',
    line: 'Eight people prepare a shared workshop before a storm. You help them arrange meals, guest cabins and supplies.',
    faculties: ['Body', 'Will', 'Memory and belief'],
  },
  {
    id: 'smoke',
    listed: false,
    rank: 16,
    status: 'active',
    name: 'Smoke on the Stairs',
    href: 'https://pocketpicnic.party/smoke/',
    line: 'Lead four neighbours down a smoke-filled stairwell. They can refuse you, find a route, or help each other.',
    faculties: ['Will', 'Relationships', 'Body'],
    labNote: 'Archived 2026-11-23: an outside tester answered "Drop"; its code is kept for reuse.',
  },
  {
    id: 'word',
    labNote: 'Owner acceptance pending.',
    rank: 17,
    status: 'active',
    name: 'His Word',
    href: 'https://pocketpicnic.party/word/',
    line: 'A tailor left conflicting promises. Ask what each person needs, then agree on work, storage and rent before time runs out.',
    faculties: ['Memory and belief', 'Relationships'],
  },
  {
    id: 'child',
    listed: false,
    rank: 18,
    status: 'active',
    name: 'What the Child Saw',
    href: 'https://pocketpicnic.party/child/',
    line: 'Guide Elif through five childhood episodes, with narrated years between them. Show her work, then let her decide what to do alone.',
    faculties: ['A whole life', 'Memory and belief', 'Will'],
    labNote:
      'Archived 2026-11-23: reads as a worksheet, with the same three choices each afternoon; no owner verdict.',
  },
  {
    id: 'days',
    listed: false,
    rank: 19,
    status: 'active',
    name: 'Three Days',
    href: 'https://pocketpicnic.party/days/',
    line: 'A daughter has three days of leave, an uncertain account and a promised visit. Choose what to check, what to share and when to ask for help.',
    faculties: ['Relationships', 'Body', 'Memory and belief'],
    labNote: 'Archived 2026-11-23: choice text is hard to read over the picture; no owner verdict.',
  },
  {
    id: 'lefthand',
    labNote: 'Owner acceptance pending.',
    rank: 20,
    status: 'active',
    name: 'The Left Hand',
    href: 'https://pocketpicnic.party/lefthand/',
    line: 'Carry help through a snowy village over three nights. Reach a family before dawn and decide what to say when a neighbour sees you.',
    faculties: ['Memory and belief', 'Relationships', 'Will'],
  },
];

/** What the public pages list: every game that is not archived. */
export const PUBLIC_GAMES: Game[] = GAMES.filter((g) => g.listed !== false);

export const isExternal = (g: Game): boolean => /^https?:\/\//.test(g.href);
