import { Download, X } from "lucide-react";
import { DrawRecord } from "../types/lotto";

interface CardModalProps {
  draw: DrawRecord | null;
  onClose: () => void;
}

export function CardModal({ draw, onClose }: CardModalProps) {
  if (!draw || !draw.card_key) return null;

  const cardUrl = `/api/cards/${draw.card_key}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${draw.game_code} result card`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {draw.game_code} Lotto Result Today Card
            </h3>
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              {draw.draw_date} · {draw.draw_time} PHT · {draw.numbers}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card preview"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <img
            src={cardUrl}
            alt={`${draw.game_code} lotto result today ${draw.numbers}`}
            referrerPolicy="no-referrer"
            className="w-full h-auto object-contain"
          />
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Lotto Result Today · Shareable Result Card
          </span>
          <a
            href={cardUrl}
            download={`${draw.game_code.replace("/", "_")}_${draw.draw_date}_${draw.draw_time}.png`}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0038A8] px-4 py-2 text-xs font-bold text-white hover:bg-[#002B7F] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PNG</span>
          </a>
        </div>
      </div>
    </div>
  );
}
