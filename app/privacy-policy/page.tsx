import type { Metadata } from 'next';
import Link from 'next/link';
import { Sparkles, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Privacy Policy | Calm Drift Sanctuary',
  description:
    'Privacy Policy for Calm Drift Sanctuary in Talke, Staffordshire. Learn how Charlotte Dawson collects, uses, and protects your personal data under UK GDPR.',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#FAF9F6] text-[#2C332B] font-sans px-4 py-10 sm:px-8 md:py-16">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-6">
          <Link
            href="/"
            className="px-4 py-2 bg-white border border-[#E5E7EB] rounded-full text-xs font-semibold uppercase tracking-wider text-[#2C332B] hover:bg-gray-50 transition shadow-sm"
          >
            &larr; Back to Sanctuary
          </Link>
          <span className="inline-flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#693F00]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>UK GDPR</span>
          </span>
        </div>

        {/* Page Header */}
        <header className="bg-white p-6 sm:p-10 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-3">
          <span className="inline-flex items-center space-x-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#693F00]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Calm Drift Sanctuary</span>
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#2C332B]">
            Privacy Policy
          </h1>
          <p className="text-xs font-medium uppercase tracking-wider text-[#6B7280]">
            Last updated: December 2026
          </p>
        </header>

        {/* Policy Body */}
        <article className="bg-white p-6 sm:p-10 rounded-2xl border border-[#E5E7EB] shadow-sm space-y-8 text-sm leading-relaxed text-[#2C332B]">
          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              1. Who We Are
            </h2>
            <p className="text-[#4B5563]">
              Calm Drift Sanctuary is operated by Charlotte Dawson trading as Calm
              Drift Sanctuary (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or
              &ldquo;our&rdquo;). We are based in Talke, Staffordshire (full
              studio address is provided upon booking confirmation).
            </p>
            <p className="text-[#4B5563]">
              For the purposes of the UK General Data Protection Regulation (UK
              GDPR) and the Data Protection Act 2018, Charlotte Dawson is the
              Data Controller. If you have any questions about this policy or how
              we handle your data, please contact us at{' '}
              <a
                href="mailto:calmdriftsanctuary@gmail.com"
                className="font-semibold text-[#693F00] underline underline-offset-4 hover:text-[#523100]"
              >
                calmdriftsanctuary@gmail.com
              </a>
              .
            </p>
          </section>

          <hr className="border-[#E5E7EB]" />

          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              2. Information We Collect
            </h2>
            <p className="text-[#4B5563]">
              We collect and process the following personal information when you
              book a treatment, submit an enquiry, purchase a gift voucher, or
              browse our website:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-[#4B5563]">
              <li>
                <strong className="text-[#2C332B]">Identity &amp; Contact Data:</strong>{' '}
                Full name, email address, phone number, and postal address (where
                required for mobile treatments or gift vouchers).
              </li>
              <li>
                <strong className="text-[#2C332B]">Appointment &amp; Transaction Data:</strong>{' '}
                Details of treatments booked, booking history, loyalty card
                stamps, referral details, and payment confirmation records.
              </li>
              <li>
                <strong className="text-[#2C332B]">
                  Health &amp; Consultation Data (Special Category Data):
                </strong>{' '}
                Relevant medical history, allergies, injuries, pregnancy status,
                and lifestyle information collected via our client consultation
                forms to ensure treatments are safe and tailored to you.
              </li>
              <li>
                <strong className="text-[#2C332B]">Technical &amp; Usage Data:</strong>{' '}
                IP address, browser type, device information, and website
                interaction data collected via cookies and tracking technologies.
              </li>
            </ul>
          </section>

          <hr className="border-[#E5E7EB]" />

          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              3. How &amp; Why We Use Your Data (Lawful Bases)
            </h2>
            <p className="text-[#4B5563]">
              Under UK GDPR, we only process your personal data where we have a
              lawful basis to do so:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-[#4B5563]">
              <li>
                <strong className="text-[#2C332B]">Contractual Necessity:</strong>{' '}
                To manage your bookings, deliver your treatments, send
                appointment confirmations and reminders, and administer gift
                vouchers or loyalty rewards.
              </li>
              <li>
                <strong className="text-[#2C332B]">Explicit Consent:</strong>{' '}
                We collect and store your health and consultation form details
                only with your explicit consent, solely to assess treatment
                suitability and ensure your safety. You may withdraw this consent
                at any time, though this may affect our ability to provide
                certain treatments.
              </li>
              <li>
                <strong className="text-[#2C332B]">Legitimate Interests:</strong>{' '}
                To respond to enquiries, manage our cancellation and no-show
                policy, improve our website and services, and measure the
                effectiveness of our marketing.
              </li>
              <li>
                <strong className="text-[#2C332B]">
                  Legal &amp; Insurance Obligations:
                </strong>{' '}
                To maintain accurate treatment and business records for tax,
                accounting, and professional insurance compliance.
              </li>
            </ul>
          </section>

          <hr className="border-[#E5E7EB]" />

          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              4. Cookies, Analytics &amp; Marketing Tools
            </h2>
            <p className="text-[#4B5563]">
              Our website uses cookies and third-party tracking tools to help us
              understand how visitors use our site and to deliver relevant
              advertising:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-[#4B5563]">
              <li>
                <strong className="text-[#2C332B]">Google Analytics 4 (GA4):</strong>{' '}
                Collects anonymised usage data (such as pages visited and time
                spent on site) to help us improve website performance.
              </li>
              <li>
                <strong className="text-[#2C332B]">Meta Pixel:</strong>{' '}
                Helps us measure the effectiveness of our Facebook and Instagram
                advertising and show relevant ads to people interested in our
                services.
              </li>
            </ul>
            <p className="text-[#4B5563]">
              You can manage or disable non-essential cookies at any time through
              your browser settings or our website cookie banner.
            </p>
          </section>

          <hr className="border-[#E5E7EB]" />

          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              5. Who We Share Your Data With
            </h2>
            <p className="text-[#4B5563]">
              We never sell or rent your personal data to third parties. We only
              share your information with trusted service providers where
              necessary to run our business:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-[#4B5563]">
              <li>
                <strong className="text-[#2C332B]">Email &amp; Communications:</strong>{' '}
                We use <strong className="text-[#2C332B]">Resend</strong> and
                Gmail to send booking confirmations, appointment reminders, and
                respond to client enquiries.
              </li>
              <li>
                <strong className="text-[#2C332B]">Analytics &amp; Advertising:</strong>{' '}
                Google (GA4) and Meta Platforms (Meta Pixel) for website
                analytics and ad performance tracking.
              </li>
              <li>
                <strong className="text-[#2C332B]">
                  Legal, Accounting &amp; Insurance Providers:
                </strong>{' '}
                Where required by law or in the event of an insurance claim.
              </li>
            </ul>
            <p className="text-[#4B5563]">
              All third-party providers are required to keep your data secure and
              process it in accordance with UK data protection laws.
            </p>
          </section>

          <hr className="border-[#E5E7EB]" />

          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              6. Data Storage &amp; Retention
            </h2>
            <p className="text-[#4B5563]">
              Your personal data and digital consultation forms are stored
              securely with password protection and restricted access.
            </p>
            <ul className="list-disc pl-6 space-y-2 text-[#4B5563]">
              <li>
                In line with our professional insurance and legal obligations, we
                retain client records and consultation forms for{' '}
                <strong className="text-[#2C332B]">7 years</strong> from the
                date of your last treatment (or until age 25 if a client was
                under 18 at the time of treatment).
              </li>
              <li>
                After this period, your records are securely and permanently
                deleted.
              </li>
            </ul>
          </section>

          <hr className="border-[#E5E7EB]" />

          <section className="space-y-3">
            <h2 className="font-serif text-xl sm:text-2xl text-[#2C332B]">
              7. Your Rights Under UK GDPR
            </h2>
            <p className="text-[#4B5563]">You have the right to:</p>
            <ul className="list-disc pl-6 space-y-2 text-[#4B5563]">
              <li>
                <strong className="text-[#2C332B]">Access</strong> a copy of the
                personal data we hold about you.
              </li>
              <li>
                <strong className="text-[#2C332B]">Rectify</strong> any
                inaccurate or incomplete information.
              </li>
              <li>
                <strong className="text-[#2C332B]">Erase</strong> your personal
                data (where we are not legally or insurance-bound to retain it).
              </li>
              <li>
                <strong className="text-[#2C332B]">Restrict or Object</strong> to
                how we process your data, including opting out of marketing
                communications.
              </li>
              <li>
                <strong className="text-[#2C332B]">Withdraw Consent</strong> at
                any time where processing is based on consent.
              </li>
            </ul>
            <p className="text-[#4B5563]">
              To exercise any of these rights, please email{' '}
              <a
                href="mailto:calmdriftsanctuary@gmail.com"
                className="font-semibold text-[#693F00] underline underline-offset-4 hover:text-[#523100]"
              >
                calmdriftsanctuary@gmail.com
              </a>
              . If you are unhappy with how we handle your data, you also have
              the right to lodge a complaint with the UK Information
              Commissioner&apos;s Office (ICO) at{' '}
              <a
                href="https://ico.org.uk"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#693F00] underline underline-offset-4 hover:text-[#523100]"
              >
                ico.org.uk
              </a>
              .
            </p>
          </section>
        </article>
      </div>
    </main>
  );
}
