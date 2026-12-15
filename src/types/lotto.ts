export type DrawTime = "2PM" | "5PM" | "9PM";

export type GameCode =
  | "3D"
  | "2D"
  | "4D"
  | "6D"
  | "6/42"
  | "6/45"
  | "6/49"
  | "6/55"
  | "6/58";

export type PageView =
  | "home"
  | "yesterday"
  | "game"
  | "about"
  | "contact"
  | "privacy"
  | "terms";

export interface DrawRecord {
  id?: number;
  game_code: GameCode | string;
  draw_date: string;
  draw_time: DrawTime;
  numbers: string;
  jackpot: string | null;
  source: string;
  card_key: string | null;
  published_at: string;
}

export interface SnapshotPayload {
  generated_at: string;
  total_cached_draws: number;
  latest_by_game: Record<string, DrawRecord>;
  recent_draws: DrawRecord[];
}

export interface GameMeta {
  code: GameCode;
  name: string;
  seoSubtitle: string;
  category: "digit" | "jackpot";
  schedule: string;
  minJackpotOrPrize: string;
  ballCount: number;
  minNumber: number;
  maxNumber: number;
  ordered: boolean;
  headerBg: string;
  ballBg: string;
  ballText: string;
}

export const PCSO_GAMES: GameMeta[] = [
  {
    code: "3D",
    name: "3D Lotto (Swertres)",
    seoSubtitle: "3D Swertres Result Today · 2PM, 5PM & 9PM",
    category: "digit",
    schedule: "Daily · 2:00 PM, 5:00 PM & 9:00 PM",
    minJackpotOrPrize: "₱4,500 Straight Prize",
    ballCount: 3,
    minNumber: 0,
    maxNumber: 9,
    ordered: true,
    headerBg: "bg-[#CE1126]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
  {
    code: "2D",
    name: "2D Lotto (EZ2)",
    seoSubtitle: "2D EZ2 Result Today · 2PM, 5PM & 9PM",
    category: "digit",
    schedule: "Daily · 2:00 PM, 5:00 PM & 9:00 PM",
    minJackpotOrPrize: "₱4,000 Straight Prize",
    ballCount: 2,
    minNumber: 1,
    maxNumber: 31,
    ordered: true,
    headerBg: "bg-[#0038A8]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
  {
    code: "6/58",
    name: "Ultra Lotto 6/58",
    seoSubtitle: "6/58 Lotto Result Today · 9PM Draw",
    category: "jackpot",
    schedule: "Tue · Fri · Sun · 9:00 PM",
    minJackpotOrPrize: "₱49.5M Minimum Jackpot",
    ballCount: 6,
    minNumber: 1,
    maxNumber: 58,
    ordered: false,
    headerBg: "bg-[#002B7F]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#D97706]",
    ballText: "text-slate-950",
  },
  {
    code: "6/55",
    name: "Grand Lotto 6/55",
    seoSubtitle: "6/55 Lotto Result Today · 9PM Draw",
    category: "jackpot",
    schedule: "Mon · Wed · Sat · 9:00 PM",
    minJackpotOrPrize: "₱29.7M Minimum Jackpot",
    ballCount: 6,
    minNumber: 1,
    maxNumber: 55,
    ordered: false,
    headerBg: "bg-[#B91C1C]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
  {
    code: "6/49",
    name: "Super Lotto 6/49",
    seoSubtitle: "6/49 Lotto Result Today · 9PM Draw",
    category: "jackpot",
    schedule: "Tue · Thu · Sun · 9:00 PM",
    minJackpotOrPrize: "₱15.84M Minimum Jackpot",
    ballCount: 6,
    minNumber: 1,
    maxNumber: 49,
    ordered: false,
    headerBg: "bg-[#047857]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
  {
    code: "6/45",
    name: "Mega Lotto 6/45",
    seoSubtitle: "6/45 Lotto Result Today · 9PM Draw",
    category: "jackpot",
    schedule: "Mon · Wed · Fri · 9:00 PM",
    minJackpotOrPrize: "₱8.91M Minimum Jackpot",
    ballCount: 6,
    minNumber: 1,
    maxNumber: 45,
    ordered: false,
    headerBg: "bg-[#1D4ED8]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
  {
    code: "6/42",
    name: "Lotto 6/42",
    seoSubtitle: "6/42 Lotto Result Today · 9PM Draw",
    category: "jackpot",
    schedule: "Tue · Thu · Sat · 9:00 PM",
    minJackpotOrPrize: "₱5.94M Minimum Jackpot",
    ballCount: 6,
    minNumber: 1,
    maxNumber: 42,
    ordered: false,
    headerBg: "bg-[#B45309]",
    ballBg: "bg-gradient-to-br from-[#0038A8] to-[#002366]",
    ballText: "text-white",
  },
  {
    code: "4D",
    name: "4D Lotto",
    seoSubtitle: "4D Lotto Result Today · 9PM Draw",
    category: "digit",
    schedule: "Mon · Wed · Fri · 9:00 PM",
    minJackpotOrPrize: "₱10,000 Minimum Prize",
    ballCount: 4,
    minNumber: 0,
    maxNumber: 9,
    ordered: true,
    headerBg: "bg-[#0F766E]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
  {
    code: "6D",
    name: "6D Lotto",
    seoSubtitle: "6D Lotto Result Today · 9PM Draw",
    category: "digit",
    schedule: "Tue · Thu · Sat · 9:00 PM",
    minJackpotOrPrize: "₱150,000 Minimum Prize",
    ballCount: 6,
    minNumber: 0,
    maxNumber: 9,
    ordered: true,
    headerBg: "bg-[#3730A3]",
    ballBg: "bg-gradient-to-br from-[#FCD116] to-[#EAB308]",
    ballText: "text-slate-950",
  },
];
