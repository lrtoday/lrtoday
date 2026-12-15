import { GameCode, PageView } from "./lotto";

export interface SeoRouteMeta {
  path: string;
  page: PageView;
  gameCode?: GameCode;
  shortLabel: string;
  title: string;
  h1: string;
  description: string;
  eyebrow: string;
  intro: string;
  prizeBreakdown: Array<{ match: string; prize: string }>;
  faqs: Array<{ q: string; a: string }>;
}

export const GAME_SEO_ROUTES: SeoRouteMeta[] = [
  {
    path: "/swertres-result-today",
    page: "game",
    gameCode: "3D",
    shortLabel: "Swertres 3D",
    title: "Swertres Result Today – PCSO 3D Lotto 2PM, 5PM & 9PM Results",
    h1: "Swertres 3D Result Today – 2PM, 5PM & 9PM",
    description:
      "Check the latest Swertres result today (3D Lotto) in the Philippines for 2:00 PM, 5:00 PM, and 9:00 PM PCSO draws plus winning history and Rambolito prize guide.",
    eyebrow: "Daily 3-Digit Game · 2:00 PM · 5:00 PM · 9:00 PM",
    intro:
      "Follow live PCSO Swertres 3D lotto winning numbers updated after every 2PM, 5PM, and 9PM draw, compare tickets with the 3D checker, and browse past Swertres history.",
    prizeBreakdown: [
      { match: "Exact Order (Standard ₱10 play)", prize: "₱4,500.00" },
      { match: "Rambolito 3 (2 identical digits)", prize: "₱1,500.00" },
      { match: "Rambolito 6 (3 unique digits)", prize: "₱750.00" },
    ],
    faqs: [
      {
        q: "What time is Swertres 3D drawn today?",
        a: "PCSO draws 3D Lotto (Swertres) every day at 2:00 PM, 5:00 PM, and 9:00 PM Philippine Standard Time.",
      },
      {
        q: "How much does Swertres 3D Rambolito pay?",
        a: "For a standard ₱10 ticket, Rambolito 6 (3 different digits in any order) wins ₱750, while Rambolito 3 (two identical digits) wins ₱1,500.",
      },
    ],
  },
  {
    path: "/ez2-result-today",
    page: "game",
    gameCode: "2D",
    shortLabel: "EZ2 2D",
    title: "EZ2 Result Today – PCSO 2D Lotto 2PM, 5PM & 9PM Results",
    h1: "EZ2 2D Result Today – 2PM, 5PM & 9PM",
    description:
      "View today's PCSO EZ2 result (2D Lotto) for 2:00 PM, 5:00 PM, and 9:00 PM draws, including winning combinations, ticket checker, and past 2D draw history.",
    eyebrow: "Daily 2-Ball Game (01–31) · 2:00 PM · 5:00 PM · 9:00 PM",
    intro:
      "Get the latest PCSO 2D EZ2 winning combinations right after each daily broadcast, verify your numbers instantly, and review previous EZ2 results.",
    prizeBreakdown: [
      { match: "Exact Order (Standard ₱10 play)", prize: "₱4,000.00" },
      { match: "Rambolito (Any order, 2 unique numbers)", prize: "₱2,000.00" },
    ],
    faqs: [
      {
        q: "What numbers can be drawn in EZ2 2D Lotto?",
        a: "EZ2 draws two numbers from 01 to 31. Because numbers are drawn from separate chambers, the same number can appear twice.",
      },
      {
        q: "What is the 2D EZ2 prize for Rambolito?",
        a: "A winning ₱10 Rambolito ticket with two different numbers in reverse order pays ₱2,000.00.",
      },
    ],
  },
  {
    path: "/6-58-lotto-result",
    page: "game",
    gameCode: "6/58",
    shortLabel: "Ultra 6/58",
    title: "6/58 Lotto Result Today – Ultra Lotto 6/58 PCSO 9PM Draw",
    h1: "Ultra Lotto 6/58 Result Today – 9PM Draw",
    description:
      "Check the latest Ultra Lotto 6/58 result today, current jackpot prize, past 6/58 winning combinations, and Tuesday, Friday & Sunday 9PM draw updates.",
    eyebrow: "Major Jackpot · Tue · Fri · Sun · 9:00 PM",
    intro:
      "See the newest PCSO Ultra Lotto 6/58 six-number combination and estimated jackpot prize announced at 9:00 PM every Tuesday, Friday, and Sunday.",
    prizeBreakdown: [
      { match: "6 of 6 Winning Numbers", prize: "Jackpot (₱49.5M+)" },
      { match: "5 of 6 Winning Numbers", prize: "Up to ₱120,000.00" },
      { match: "4 of 6 Winning Numbers", prize: "Up to ₱2,000.00" },
      { match: "3 of 6 Winning Numbers", prize: "₱100.00" },
    ],
    faqs: [
      {
        q: "When is Ultra Lotto 6/58 drawn?",
        a: "Ultra Lotto 6/58 is drawn every Tuesday, Friday, and Sunday at 9:00 PM PHT.",
      },
      {
        q: "What is the minimum jackpot for 6/58?",
        a: "The starting guaranteed jackpot for Ultra Lotto 6/58 is ₱49,500,000.00.",
      },
    ],
  },
  {
    path: "/6-55-lotto-result",
    page: "game",
    gameCode: "6/55",
    shortLabel: "Grand 6/55",
    title: "6/55 Lotto Result Today – Grand Lotto 6/55 PCSO 9PM Draw",
    h1: "Grand Lotto 6/55 Result Today – 9PM Draw",
    description:
      "Latest PCSO Grand Lotto 6/55 result today for Monday, Wednesday & Saturday 9:00 PM draws, plus jackpot amount, 6/55 history, and number checker.",
    eyebrow: "Major Jackpot · Mon · Wed · Sat · 9:00 PM",
    intro:
      "Check the official Grand Lotto 6/55 winning combination and latest jackpot prize drawn every Monday, Wednesday, and Saturday evening at 9:00 PM.",
    prizeBreakdown: [
      { match: "6 of 6 Winning Numbers", prize: "Jackpot (₱29.7M+)" },
      { match: "5 of 6 Winning Numbers", prize: "Up to ₱100,000.00" },
      { match: "4 of 6 Winning Numbers", prize: "Up to ₱1,500.00" },
      { match: "3 of 6 Winning Numbers", prize: "₱60.00" },
    ],
    faqs: [
      {
        q: "Which days is Grand Lotto 6/55 drawn?",
        a: "Grand Lotto 6/55 is drawn every Monday, Wednesday, and Saturday at 9:00 PM.",
      },
      {
        q: "How much is the starting 6/55 jackpot?",
        a: "Grand Lotto 6/55 begins at a minimum jackpot of ₱29,700,000.00.",
      },
    ],
  },
  {
    path: "/6-49-lotto-result",
    page: "game",
    gameCode: "6/49",
    shortLabel: "Super 6/49",
    title: "6/49 Lotto Result Today – Super Lotto 6/49 PCSO 9PM Draw",
    h1: "Super Lotto 6/49 Result Today – 9PM Draw",
    description:
      "Check the newest Super Lotto 6/49 winning numbers, jackpot prize, and past 6/49 draw history for Tuesday, Thursday & Sunday 9PM PCSO draws.",
    eyebrow: "Major Jackpot · Tue · Thu · Sun · 9:00 PM",
    intro:
      "Get the latest Super Lotto 6/49 winning numbers, live jackpot update, and searchable draw archive for Tuesday, Thursday, and Sunday nights.",
    prizeBreakdown: [
      { match: "6 of 6 Winning Numbers", prize: "Jackpot (₱15.84M+)" },
      { match: "5 of 6 Winning Numbers", prize: "Up to ₱50,000.00" },
      { match: "4 of 6 Winning Numbers", prize: "Up to ₱1,200.00" },
      { match: "3 of 6 Winning Numbers", prize: "₱50.00" },
    ],
    faqs: [
      {
        q: "What days is Super Lotto 6/49 held?",
        a: "Super Lotto 6/49 draws take place every Tuesday, Thursday, and Sunday at 9:00 PM.",
      },
      {
        q: "What is the minimum jackpot for Super Lotto 6/49?",
        a: "Super Lotto 6/49 starts at ₱15,840,000.00.",
      },
    ],
  },
  {
    path: "/6-45-lotto-result",
    page: "game",
    gameCode: "6/45",
    shortLabel: "Mega 6/45",
    title: "6/45 Lotto Result Today – Mega Lotto 6/45 PCSO 9PM Draw",
    h1: "Mega Lotto 6/45 Result Today – 9PM Draw",
    description:
      "View today's Mega Lotto 6/45 result and jackpot prize for Monday, Wednesday & Friday 9:00 PM PCSO draws, complete with number checker and archive.",
    eyebrow: "Major Jackpot · Mon · Wed · Fri · 9:00 PM",
    intro:
      "Check the Mega Lotto 6/45 winning combination and latest jackpot amount announced every Monday, Wednesday, and Friday at 9:00 PM.",
    prizeBreakdown: [
      { match: "6 of 6 Winning Numbers", prize: "Jackpot (₱8.91M+)" },
      { match: "5 of 6 Winning Numbers", prize: "Up to ₱32,000.00" },
      { match: "4 of 6 Winning Numbers", prize: "Up to ₱1,000.00" },
      { match: "3 of 6 Winning Numbers", prize: "₱30.00" },
    ],
    faqs: [
      {
        q: "When does Mega Lotto 6/45 draw?",
        a: "Mega Lotto 6/45 is drawn every Monday, Wednesday, and Friday at 9:00 PM.",
      },
      {
        q: "What is the starting jackpot for 6/45?",
        a: "The initial jackpot prize for Mega Lotto 6/45 is ₱8,910,000.00.",
      },
    ],
  },
  {
    path: "/6-42-lotto-result",
    page: "game",
    gameCode: "6/42",
    shortLabel: "Lotto 6/42",
    title: "6/42 Lotto Result Today – PCSO Lotto 6/42 9PM Draw Results",
    h1: "Lotto 6/42 Result Today – 9PM Draw",
    description:
      "Check the latest PCSO Lotto 6/42 result today for Tuesday, Thursday & Saturday 9:00 PM draws, plus jackpot prize, ticket checker, and past 6/42 results.",
    eyebrow: "Classic 6-Ball Jackpot · Tue · Thu · Sat · 9:00 PM",
    intro:
      "View the newest PCSO Lotto 6/42 six-number draw and jackpot update released every Tuesday, Thursday, and Saturday at 9:00 PM.",
    prizeBreakdown: [
      { match: "6 of 6 Winning Numbers", prize: "Jackpot (₱5.94M+)" },
      { match: "5 of 6 Winning Numbers", prize: "Up to ₱24,000.00" },
      { match: "4 of 6 Winning Numbers", prize: "Up to ₱800.00" },
      { match: "3 of 6 Winning Numbers", prize: "₱20.00" },
    ],
    faqs: [
      {
        q: "What schedule is Lotto 6/42 drawn?",
        a: "Lotto 6/42 is drawn every Tuesday, Thursday, and Saturday at 9:00 PM.",
      },
      {
        q: "What is the starting jackpot for Lotto 6/42?",
        a: "Lotto 6/42 carries a starting guaranteed jackpot of ₱5,940,000.00.",
      },
    ],
  },
  {
    path: "/4d-lotto-result-today",
    page: "game",
    gameCode: "4D",
    shortLabel: "4D Lotto",
    title: "4D Lotto Result Today – PCSO 4-Digit 9PM Draw Results",
    h1: "4D Lotto Result Today – 9PM Draw",
    description:
      "Check the latest PCSO 4D Lotto result today for Monday, Wednesday & Friday 9:00 PM draws, including 4D winning digits, prize tiers, and history.",
    eyebrow: "4-Digit Game · Mon · Wed · Fri · 9:00 PM",
    intro:
      "Follow the official PCSO 4D Lotto winning digits announced every Monday, Wednesday, and Friday night at 9:00 PM.",
    prizeBreakdown: [
      { match: "First Prize (All 4 digits exact)", prize: "₱10,000.00+ Pool" },
      { match: "Second Prize (Last 3 digits exact)", prize: "₱800.00" },
      { match: "Third Prize (Last 2 digits exact)", prize: "₱100.00" },
    ],
    faqs: [
      {
        q: "When is 4D Lotto drawn?",
        a: "PCSO draws 4D Lotto every Monday, Wednesday, and Friday at 9:00 PM.",
      },
    ],
  },
  {
    path: "/6d-lotto-result-today",
    page: "game",
    gameCode: "6D",
    shortLabel: "6D Lotto",
    title: "6D Lotto Result Today – PCSO 6-Digit 9PM Draw Results",
    h1: "6D Lotto Result Today – 9PM Draw",
    description:
      "Latest PCSO 6D Lotto result today for Tuesday, Thursday & Saturday 9:00 PM draws, including 6D winning combinations, prize tiers, and draw history.",
    eyebrow: "6-Digit Game · Tue · Thu · Sat · 9:00 PM",
    intro:
      "Check the official PCSO 6D Lotto six-digit result announced every Tuesday, Thursday, and Saturday at 9:00 PM.",
    prizeBreakdown: [
      { match: "First Prize (All 6 digits exact)", prize: "₱150,000.00+ Pool" },
      { match: "Second Prize (First/Last 5 digits)", prize: "₱40,000.00" },
      { match: "Third Prize (First/Last 4 digits)", prize: "₱4,000.00" },
    ],
    faqs: [
      {
        q: "When is 6D Lotto drawn?",
        a: "PCSO draws 6D Lotto every Tuesday, Thursday, and Saturday at 9:00 PM.",
      },
    ],
  },
];

export const YESTERDAY_SEO_ROUTE: SeoRouteMeta = {
  path: "/lotto-result-yesterday",
  page: "yesterday",
  shortLabel: "Yesterday",
  title: "Lotto Result Yesterday – Complete PCSO 2PM, 5PM & 9PM Results",
  h1: "PCSO Lotto Result Yesterday – All 2PM, 5PM & 9PM Draws",
  description:
    "Missed yesterday's draw? Check the complete PCSO lotto result yesterday for Swertres 3D, EZ2 2D, 4D, 6D, 6/58, 6/55, 6/49, 6/45, and 6/42.",
  eyebrow: "Previous Draw Recap · 2:00 PM · 5:00 PM · 9:00 PM",
  intro:
    "Review every winning combination from yesterday's Philippine Charity Sweepstakes Office (PCSO) broadcasts across all afternoon and evening draws.",
  prizeBreakdown: [],
  faqs: [
    {
      q: "How long can I claim a winning ticket from yesterday's draw?",
      a: "Official PCSO winning tickets remain valid for 1 year (365 days) from the draw date.",
    },
  ],
};

export const ALL_DEDICATED_ROUTES: SeoRouteMeta[] = [
  ...GAME_SEO_ROUTES,
  YESTERDAY_SEO_ROUTE,
];

export function findSeoRouteByPath(pathname: string): SeoRouteMeta | undefined {
  const clean = pathname.replace(/\/+$/, "").toLowerCase() || "/";
  return ALL_DEDICATED_ROUTES.find((r) => r.path === clean);
}

export function getSeoPathForGame(code: string): string {
  return GAME_SEO_ROUTES.find((r) => r.gameCode === code)?.path ?? "/";
}
