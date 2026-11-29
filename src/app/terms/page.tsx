import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, List, Mail, type LegalSection } from "@/components/legal/legal-page";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for using OAuth Pilot: the guides are information, not legal advice; acceptable use; accounts and credits; AI output; no warranty; governing law.",
  alternates: { canonical: "/terms" },
  robots: { index: true, follow: true },
};

const EFFECTIVE = { iso: "2026-11-29", label: "29 November 2026" };

const link = "underline decoration-line-2 underline-offset-4 hover:text-ink";

const SECTIONS: LegalSection[] = [
  {
    id: "the-service",
    title: "The service",
    body: (
      <p>
        {SITE_NAME} is run by Hrudvi Bandla, an individual based in India (“we”, “us”). It publishes guides on getting an OAuth app approved by a provider, an AI assistant that answers from those guides, and a research agent that writes new guides
        on request. It is also available in Slack and to AI assistants over MCP. By using any part of it you agree to these terms. If you do not agree, please do not use it.
      </p>
    ),
  },
  {
    id: "information-not-advice",
    title: "Information, not advice",
    body: (
      <>
        <p>
          The guides are general information to help you plan. They are not legal, security or compliance advice, and they do not replace a provider’s own requirements. Nothing here guarantees that a provider will approve your app or how long it
          will take.
        </p>
        <p>
          Providers change their rules, review processes, prices and timelines without notice. Always check the provider’s current documentation before you rely on a guide, and follow the provider’s terms, not ours, where they differ.
        </p>
      </>
    ),
  },
  {
    id: "ai-output",
    title: "AI output may be wrong",
    body: (
      <p>
        Some guides, every assistant answer and every draft are produced by AI models. They can be incomplete, out of date or wrong, even when they cite sources. Review anything you use, especially text you submit to a provider such as a privacy
        policy or a permission justification. You are responsible for what you submit.
      </p>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>Please use {SITE_NAME} for its purpose. You must not:</p>
        <List>
          <li>abuse the assistant or research agent, for example by trying to get around its limits, running it automatically at volume, or using it to make it attack, probe or overload other sites;</li>
          <li>scrape or crawl the site in a way that harms it or other people’s use of it;</li>
          <li>try to break, bypass or test the security of the service without our written permission;</li>
          <li>enter other people’s personal information, secrets or keys into the assistant or research box;</li>
          <li>use the service for anything illegal, or to infringe anyone’s rights.</li>
        </List>
        <p>Reading guides, linking to them and quoting them with a link back is welcome.</p>
      </>
    ),
  },
  {
    id: "accounts-and-credits",
    title: "Accounts and credits",
    body: (
      <>
        <p>You can sign in with Google, GitHub or a one-time email code. Keep access to your email and sign-in accounts secure; you are responsible for what is done with your account. You must be at least 18 to create one.</p>
        <p>
          Where we offer agent credits, they are a free allowance for using the research agent. They have no cash value, cannot be sold, transferred or refunded, and we may change how many you get, what they cover, or stop offering them.
        </p>
        <p>
          If we let you use your own AI provider key, you are responsible for that provider’s bills, limits and terms, and for keeping the key secret.
        </p>
      </>
    ),
  },
  {
    id: "your-content",
    title: "What you send us",
    body: (
      <p>
        You keep any rights you have in what you type. You let us use it to provide the service: to send it to our AI providers for an answer and, for research requests, to publish the resulting guide, which includes the app name you entered,
        for everyone. Our <Link href="/privacy" className={link}>privacy policy</Link> explains how we handle personal data.
      </p>
    ),
  },
  {
    id: "no-warranty",
    title: "No warranty",
    body: (
      <p>
        {SITE_NAME} is free and provided “as is” and “as available”. To the extent the law allows, we make no promises that it is accurate, complete, available, uninterrupted or fit for any particular purpose, and we may change or remove any
        feature or guide at any time.
      </p>
    ),
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of liability",
    body: (
      <p>
        To the extent the law allows, we are not liable for any indirect or consequential loss, or for lost profits, revenue, data or opportunity, including a rejected or delayed app review, arising from your use of {SITE_NAME}. Our total
        liability for any claim about the service is limited to the amount you paid us to use it in the 12 months before the claim, which for a free service is nothing. Nothing in these terms limits liability that cannot be limited by law.
      </p>
    ),
  },
  {
    id: "termination",
    title: "Ending your use",
    body: (
      <p>
        You can stop using {SITE_NAME} at any time and ask us to delete your account by emailing <Mail />. We may suspend or close an account, or block access, if it breaks these terms or puts the service or others at risk, or if we stop running
        the service.
      </p>
    ),
  },
  {
    id: "governing-law",
    title: "Governing law",
    body: <p>These terms are governed by the laws of India. Courts in India have jurisdiction over any dispute, without taking away any protection you have under the consumer laws of the country where you live.</p>,
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: <p>We may update these terms. We will change the effective date at the top, and email signed-in users about material changes before they take effect. Continuing to use the service after that means you accept the new terms.</p>,
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Questions about these terms: <Mail />. Hrudvi Bandla, India.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      effective={EFFECTIVE}
      related={{ href: "/privacy", label: "privacy policy" }}
      intro={<p>These terms are short on purpose. They cover what {SITE_NAME} is, what you can rely on it for, and what we ask of you in return.</p>}
      sections={SECTIONS}
    />
  );
}
