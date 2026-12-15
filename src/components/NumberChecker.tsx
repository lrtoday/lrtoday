import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Dices, Search } from "lucide-react";
import { DrawRecord, GameCode, PCSO_GAMES } from "../types/lotto";

interface NumberCheckerProps {
  latestByGame: Record<string, DrawRecord>;
  initialGame?: GameCode;
}

export function NumberChecker({ latestByGame, initialGame }: NumberCheckerProps) {
  const [selectedGame, setSelectedGame] = useState<GameCode>(initialGame ?? "3D");
  const [inputValue, setInputValue] = useState("");
  const [checkedResult, setCheckedResult] = useState<{
    userNumbers: string[];
    winningNumbers: string[];
    matchedCount: number;
    exactOrder: boolean;
    drawDate: string;
    drawTime: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialGame) {
      setSelectedGame(initialGame);
      setInputValue("");
      setCheckedResult(null);
      setErrorMsg(null);
    }
  }, [initialGame]);

  const gameMeta = useMemo(
    () => PCSO_GAMES.find((g) => g.code === selectedGame) ?? PCSO_GAMES[0],
    [selectedGame]
  );

  const latestDraw = latestByGame[selectedGame];

  const handleQuickPick = () => {
    setErrorMsg(null);
    setCheckedResult(null);
    const picked: number[] = [];
    if (gameMeta.ordered) {
      for (let i = 0; i < gameMeta.ballCount; i++) {
        const val =
          Math.floor(Math.random() * (gameMeta.maxNumber - gameMeta.minNumber + 1)) +
          gameMeta.minNumber;
        picked.push(val);
      }
    } else {
      const pool = new Set<number>();
      while (pool.size < gameMeta.ballCount) {
        const val =
          Math.floor(Math.random() * (gameMeta.maxNumber - gameMeta.minNumber + 1)) +
          gameMeta.minNumber;
        pool.add(val);
      }
      picked.push(...Array.from(pool).sort((a, b) => a - b));
    }

    const formatted = picked
      .map((n) => (gameMeta.maxNumber > 9 ? String(n).padStart(2, "0") : String(n)))
      .join("-");
    setInputValue(formatted);
  };

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCheckedResult(null);

    const tokens = inputValue
      .trim()
      .split(/[\s,-]+/)
      .filter(Boolean);

    if (tokens.length !== gameMeta.ballCount) {
      setErrorMsg(
        `Enter exactly ${gameMeta.ballCount} numbers for ${gameMeta.code} separated by dashes or spaces.`
      );
      return;
    }

    const nums = tokens.map((t) => Number(t));
    if (
      nums.some(
        (n) => !Number.isInteger(n) || n < gameMeta.minNumber || n > gameMeta.maxNumber
      )
    ) {
      setErrorMsg(
        `Numbers for ${gameMeta.code} must be between ${gameMeta.minNumber} and ${gameMeta.maxNumber}.`
      );
      return;
    }

    if (!gameMeta.ordered && new Set(nums).size !== gameMeta.ballCount) {
      setErrorMsg(`Duplicate numbers are not allowed for ${gameMeta.code}.`);
      return;
    }

    if (!latestDraw) {
      setErrorMsg(`No draw result is posted yet for ${gameMeta.code}.`);
      return;
    }

    const userFormatted = nums.map((n) =>
      gameMeta.maxNumber > 9 ? String(n).padStart(2, "0") : String(n)
    );
    const winningFormatted = latestDraw.numbers.split("-");

    let matchedCount = 0;
    let exactOrder = false;

    if (gameMeta.ordered) {
      exactOrder = userFormatted.join("-") === winningFormatted.join("-");
      matchedCount = userFormatted.filter((val, idx) => val === winningFormatted[idx]).length;
    } else {
      const winSet = new Set(winningFormatted);
      matchedCount = userFormatted.filter((val) => winSet.has(val)).length;
      exactOrder = matchedCount === gameMeta.ballCount;
    }

    setCheckedResult({
      userNumbers: userFormatted,
      winningNumbers: winningFormatted,
      matchedCount,
      exactOrder,
      drawDate: latestDraw.draw_date,
      drawTime: latestDraw.draw_time,
    });
  };

  return (
    <section id="number-checker" className="mx-auto max-w-6xl px-6 py-10 border-t border-slate-200">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            PCSO Lotto Winning Number Checker
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Compare your Swertres 3D, EZ2 2D, 4D, 6D, or 6/58, 6/55, 6/49, 6/45, and 6/42 ticket combination against today&apos;s winning numbers or generate a quick lucky pick.
          </p>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6">
          <form onSubmit={handleCheck} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="checker-game"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Select Game
                </label>
                <select
                  id="checker-game"
                  value={selectedGame}
                  onChange={(e) => {
                    setSelectedGame(e.target.value as GameCode);
                    setCheckedResult(null);
                    setErrorMsg(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none"
                >
                  {PCSO_GAMES.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.code} · {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="checker-numbers"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Your Ticket Numbers
                </label>
                <input
                  id="checker-numbers"
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={
                    gameMeta.ballCount === 3
                      ? "e.g. 4-8-2"
                      : gameMeta.ballCount === 2
                      ? "e.g. 08-24"
                      : "e.g. 04-12-19-28-35-42"
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0038A8] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0038A8] px-4 py-2 text-xs font-bold text-white hover:bg-[#002B7F] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Check My Numbers</span>
              </button>

              <button
                type="button"
                onClick={handleQuickPick}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Dices className="h-3.5 w-3.5" />
                <span>Lucky Quick Pick</span>
              </button>
            </div>
          </form>

          {errorMsg && (
            <p className="mt-4 text-xs font-medium text-[#CE1126]">{errorMsg}</p>
          )}

          {checkedResult && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {checkedResult.exactOrder
                    ? "Exact Winning Combination Match!"
                    : `${checkedResult.matchedCount} of ${gameMeta.ballCount} Numbers Matched`}
                </span>
                <span className="font-mono tabular-nums">
                  {checkedResult.drawDate} · {checkedResult.drawTime}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {checkedResult.userNumbers.map((num, idx) => {
                  const isMatch = gameMeta.ordered
                    ? num === checkedResult.winningNumbers[idx]
                    : checkedResult.winningNumbers.includes(num);

                  return (
                    <span
                      key={`chk-${idx}-${num}`}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full font-mono text-sm font-extrabold tabular-nums ${
                        isMatch
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {num}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
