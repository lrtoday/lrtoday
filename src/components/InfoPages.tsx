import { useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { PageView } from "../types/lotto";

interface InfoPagesProps {
  page: Exclude<PageView, "home">;
  onBack: () => void;
  onNavigate: (page: PageView) => void;
}

export function InfoPages({ page, onBack, onNavigate }: InfoPagesProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSubmitted(true);
    setName("");
    setEmail("");
    setMessage("");
  };

  return (
    <section className="mx-auto max-w-4xl px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-bold text-[#0038A8] hover:underline cursor-pointer mb-6"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Lotto Result Today</span>
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 md:p-10 space-y-6">
        {page === "about" && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              About Lotto Result Today
            </h1>
            <p className="text-sm md:text-base text-slate-600 leading-relaxed">
              <strong>Lotto Result Today</strong> (https://lottoresulttoday.pages.dev) is an independent Philippine lottery information portal dedicated to publishing timely, easy-to-read draw summaries for all major PCSO games—including 3D Swertres, 2D EZ2, 4D Lotto, 6D Lotto, Lotto 6/42, Mega Lotto 6/45, Super Lotto 6/49, Grand Lotto 6/55, and Ultra Lotto 6/58.
            </p>
            <h2 className="text-xl font-bold text-slate-900 pt-2">Our Mission</h2>
            <p className="text-sm md:text-base text-slate-600 leading-relaxed">
              We aim to give players across the Philippines fast, mobile-friendly access to the 2:00 PM, 5:00 PM, and 9:00 PM daily draw results, clear jackpot prize updates, historical number archives, and a convenient ticket number checker.
            </p>
            <h2 className="text-xl font-bold text-slate-900 pt-2">Important Notice</h2>
            <p className="text-sm md:text-base text-slate-600 leading-relaxed">
              Lotto Result Today is not affiliated with, endorsed by, or officially connected to the Philippine Charity Sweepstakes Office (PCSO). Always verify winning tickets at an authorized PCSO outlet or official PCSO branch office before discarding any ticket.
            </p>
          </>
        )}

        {page === "contact" && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Contact Us
            </h1>
            <p className="text-sm md:text-base text-slate-600 leading-relaxed">
              Have a question, correction, or feedback regarding Lotto Result Today? Reach out using the form below or email us directly at{" "}
              <a
                href="mailto:lttrph@gmail.com"
                className="font-semibold text-[#0038A8] hover:underline"
              >
                lttrph@gmail.com
              </a>
              .
            </p>

            {submitted ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900 flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Message received</p>
                  <p className="mt-1 text-emerald-800">
                    Thank you for contacting Lotto Result Today. We review inquiries within 1–2 business days.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4 pt-2 max-w-xl">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Your Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Juan Dela Cruz"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-msg" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="contact-msg"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write your question or feedback here..."
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0038A8] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0038A8] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#002B7F] transition-colors cursor-pointer"
                >
                  Send Message
                </button>
              </form>
            )}
          </>
        )}

        {page === "privacy" && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Privacy Policy
            </h1>
            <p className="text-xs text-slate-500">
              Effective Date: December 2026 · Domain: https://lottoresulttoday.pages.dev
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              At Lotto Result Today, accessible from https://lottoresulttoday.pages.dev, visitor privacy is a core priority. This Privacy Policy explains what information is collected and how it is used when you browse our website.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">Log Files &amp; Analytics</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Like most websites, Lotto Result Today uses standard web access logs (such as browser type, referring pages, date/time stamps, and aggregate page views) solely to analyze site performance, prevent abuse, and improve page load speed. None of this information is linked to personally identifiable details.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">Google AdSense &amp; Advertising Cookies</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              We use Google AdSense (including Google Auto Ads) to display advertisements that help keep this service free. Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to this website or other websites on the internet.
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Google&apos;s use of advertising cookies enables it and its partners to serve ads to users based on their visit to https://lottoresulttoday.pages.dev and/or other sites. Users may opt out of personalized advertising by visiting{" "}
              <a
                href="https://www.google.com/settings/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0038A8] hover:underline"
              >
                Google Ads Settings
              </a>
              .
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">Your Consent &amp; Contact</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              By using our website, you consent to this Privacy Policy. If you have any privacy questions, please{" "}
              <button
                type="button"
                onClick={() => onNavigate("contact")}
                className="font-semibold text-[#0038A8] hover:underline cursor-pointer"
              >
                contact us
              </button>
              .
            </p>
          </>
        )}

        {page === "terms" && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Terms of Use &amp; Disclaimer
            </h1>
            <p className="text-xs text-slate-500">
              Last Updated: December 2026 · Lotto Result Today
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">1. Informational Purpose Only</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              All lotto numbers, jackpot amounts, schedules, and draw summaries published on Lotto Result Today (https://lottoresulttoday.pages.dev) are provided strictly for general informational purposes. We do not sell lottery tickets, operate betting pools, or accept wagers of any kind.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">2. No Official PCSO Affiliation</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Lotto Result Today is an independent publication and is not affiliated with the Philippine Charity Sweepstakes Office (PCSO). Game trademarks belong to their respective owners.
            </p>
            <h2 className="text-lg font-bold text-slate-900 pt-2">3. Ticket Verification Responsibility</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              While we strive for complete accuracy during the 2:00 PM, 5:00 PM, and 9:00 PM draws, human or broadcast transmission errors may occasionally occur. Official winning combinations are determined exclusively by PCSO. Always verify your physical ticket at an authorized PCSO terminal before throwing it away.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
