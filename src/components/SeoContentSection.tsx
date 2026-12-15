import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "What time is the PCSO lotto result today announced?",
    a: "The Philippine Charity Sweepstakes Office (PCSO) conducts live draws three times a day: 2:00 PM, 5:00 PM, and 9:00 PM Philippine Standard Time. Swertres 3D and EZ2 2D results are drawn in all three time slots, while major jackpot games (6/58, 6/55, 6/49, 6/45, 6/42), 4D, and 6D are announced during the 9:00 PM draw.",
  },
  {
    q: "What is the weekly draw schedule for 6/58, 6/55, 6/49, 6/45, and 6/42?",
    a: "Ultra Lotto 6/58 is drawn every Tuesday, Friday, and Sunday at 9:00 PM. Grand Lotto 6/55 is drawn Monday, Wednesday, and Saturday. Super Lotto 6/49 is drawn Tuesday, Thursday, and Sunday. Mega Lotto 6/45 is drawn Monday, Wednesday, and Friday, and Lotto 6/42 is drawn Tuesday, Thursday, and Saturday.",
  },
  {
    q: "How much is the prize for Swertres 3D and EZ2 2D?",
    a: "In a standard ₱10 play, matching the exact 3D Swertres winning numbers in exact order wins ₱4,500, while Rambolito pays ₱1,500 or ₱750 depending on digit combinations. For EZ2 2D Lotto, matching the two winning numbers in exact order wins ₱4,000.",
  },
  {
    q: "Where can I claim PCSO lotto prizes and how long are tickets valid?",
    a: "Prizes up to ₱10,000 can be claimed at any authorized PCSO lotto outlet. Prizes from ₱10,000.01 up to ₱300,000 are claimed at PCSO branch offices, while major jackpot prizes must be claimed at the PCSO Main Office in Mandaluyong City. Winning tickets remain valid for one year from the draw date.",
  },
];

export function SeoContentSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <section id="draw-guide" className="mx-auto max-w-6xl px-6 py-12 border-t border-slate-200 space-y-12">
      {/* Yoast-style structured editorial content for organic search & Auto Ads spacing */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <article className="lg:col-span-7 space-y-5">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Today&apos;s PCSO Lotto Results &amp; Winning Numbers Guide
          </h2>
          <p className="text-sm md:text-base text-slate-600 leading-relaxed">
            Welcome to <strong>Lotto Result Today</strong> (lottoresulttoday.pages.dev), your fast and reliable source for checking the official{" "}
            <strong>PCSO lotto result today</strong> across the Philippines. Whether you are searching for the{" "}
            <strong>2pm result today</strong>, <strong>5pm result today</strong>, or the evening{" "}
            <strong>9pm lotto result today</strong>, all winning combinations are organized clearly on one page so you can verify your ticket in seconds.
          </p>
          <p className="text-sm md:text-base text-slate-600 leading-relaxed">
            Players following daily digit games can check the latest{" "}
            <strong>Swertres result today (3D Lotto)</strong> and <strong>EZ2 result today (2D Lotto)</strong> right after each broadcast, alongside past{" "}
            <strong>Swertres result history</strong>, <strong>EZ2 result history</strong>, and{" "}
            <strong>lotto result yesterday</strong> records. Every evening at 9:00 PM, we also update major jackpot games including{" "}
            <strong>Ultra Lotto 6/58</strong>, <strong>Grand Lotto 6/55</strong>,{" "}
            <strong>Super Lotto 6/49</strong>, <strong>Mega Lotto 6/45</strong>,{" "}
            <strong>Lotto 6/42</strong>, <strong>4D Lotto</strong>, and <strong>6D Lotto</strong>.
          </p>

          <h3 className="text-lg font-bold text-slate-900 pt-2">
            How to Claim Your PCSO Lotto Jackpot Prize Today
          </h3>
          <ul className="space-y-2 text-sm text-slate-600 list-disc pl-5">
            <li>
              <strong>Sign the back of your winning ticket</strong> immediately and keep it away from heat or moisture so the barcode remains readable.
            </li>
            <li>
              <strong>Prizes ₱20.00 to ₱10,000.00:</strong> Claimable at any authorized PCSO Lotto outlet nationwide.
            </li>
            <li>
              <strong>Prizes ₱10,000.01 to ₱300,000.00:</strong> Claimable at any PCSO Provincial District Office or Branch Office with two valid government IDs.
            </li>
            <li>
              <strong>Major Jackpot Prizes above ₱300,000.00:</strong> Claimable at the PCSO Main Office, Sun Plaza Building, Mandaluyong City (subject to 20% TRAIN Law tax on winnings above ₱10,000).
            </li>
          </ul>
        </article>

        {/* Draw Schedule Table */}
        <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-[#0038A8] px-5 py-4 text-white">
            <h3 className="text-base font-bold">Official PCSO Weekly Draw Schedule</h3>
            <p className="text-xs text-blue-100 mt-0.5">Philippine Standard Time (PHT)</p>
          </div>
          <div className="divide-y divide-slate-100 text-xs sm:text-sm">
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">3D Swertres &amp; 2D EZ2</span>
              <span className="text-slate-600">Daily · 2PM, 5PM, 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">Ultra Lotto 6/58</span>
              <span className="text-slate-600">Tue · Fri · Sun · 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">Grand Lotto 6/55</span>
              <span className="text-slate-600">Mon · Wed · Sat · 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">Super Lotto 6/49</span>
              <span className="text-slate-600">Tue · Thu · Sun · 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">Mega Lotto 6/45</span>
              <span className="text-slate-600">Mon · Wed · Fri · 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">Lotto 6/42</span>
              <span className="text-slate-600">Tue · Thu · Sat · 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">4D Lotto</span>
              <span className="text-slate-600">Mon · Wed · Fri · 9PM</span>
            </div>
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-bold text-slate-900">6D Lotto</span>
              <span className="text-slate-600">Tue · Thu · Sat · 9PM</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Frequently Asked Questions matching JSON-LD FAQPage */}
      <div className="pt-4">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Frequently Asked Questions About PCSO Lotto Result Today
        </h2>
        <div className="mt-5 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-bold text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
