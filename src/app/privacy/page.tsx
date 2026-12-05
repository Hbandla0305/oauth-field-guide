import type { Metadata } from "next";
import Link from "next/link";
import { DataTable, Ext, H3, LegalPage, List, Mail, type DataRow, type LegalSection } from "@/components/legal/legal-page";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What OAuth Pilot collects, why, where it is stored, who processes it, how long it is kept, and how to delete it. Includes the Google API Services User Data Policy statement.",
  alternates: { canonical: "/privacy" },
  robots: { index: true, follow: true },
};

const EFFECTIVE = { iso: "2026-11-29", label: "29 November 2026" };

const LINKS = {
  googleUserData: "https://developers.google.com/terms/api-services-user-data-policy",
  vercel: "https://vercel.com/legal/privacy-policy",
  neon: "https://neon.com/privacy-policy",
  openai: "https://openai.com/policies/privacy-policy/",
  openaiData: "https://platform.openai.com/docs/guides/your-data",
  groq: "https://groq.com/privacy-policy",
  anthropic: "https://www.anthropic.com/legal/privacy",
  groqData: "https://console.groq.com/docs/your-data",
  firecrawl: "https://www.firecrawl.dev/privacy-policy",
  resend: "https://resend.com/legal/privacy-policy",
  google: "https://policies.google.com/privacy",
  github: "https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement",
  slack: "https://slack.com/trust/privacy/privacy-policy",
};

const UNTIL_DELETED = "Until you delete your account.";

const ROWS: DataRow[] = [
  {
    data: "Account details",
    why: "To create your account and show who is signed in.",
    where: "Our database (Neon).",
    kept: UNTIL_DELETED,
  },
  {
    data: "Linked sign-in accounts",
    why: "To connect your Google or GitHub identity to your account so you can sign in again.",
    where: "Our database. Tokens are stored encrypted.",
    kept: UNTIL_DELETED,
  },
  {
    data: "Sessions",
    why: "To keep you signed in and to help spot misuse of your account.",
    where: "Our database, plus a session cookie in your browser.",
    kept: "Deleted when you sign out. Otherwise a session expires 7 days after it was last renewed. An expired record can stay in the database until it is cleaned up or your account is deleted.",
  },
  {
    data: "One-time email codes and sign-in checks",
    why: "To sign you in by email, and to protect the Google and GitHub sign-in flow.",
    where: "Our database. Codes are stored hashed, never in plain text.",
    kept: "A code works once and expires after 10 minutes. Other sign-in checks last minutes. Used and expired values are removed in normal operation.",
  },
  {
    data: "Sign-in rate-limit counters",
    why: "To stop people flooding the sign-in and email code endpoints.",
    where: "Our database.",
    kept: "Removed automatically once their window has passed (at most 10 minutes), the next time the limiter runs.",
  },
  {
    data: "Credit records",
    why: "To track your credit balance, and to prevent abuse of the free sign-up credits: we give them once per network per day.",
    where: "Our database. The sign-up credit record holds a hashed network identifier, never your IP address.",
    kept: "As long as the credit records, which is until you delete your account.",
  },
  {
    data: "Your API keys",
    why: "To run the AI requests you trigger on your own provider account, if you choose to add a key.",
    where: "Our database, encrypted with AES-256-GCM. Only the last 4 characters are shown back to you.",
    kept: "Deleted when you remove the key or delete your account.",
  },
  {
    data: "Waitlist sign-ups",
    why: "To record which paid plan or credit pack you asked to join the waitlist for, before checkout opens.",
    where: "Our database: your account id, the plan and the date you joined.",
    kept: "Until that plan launches or you delete your account.",
  },
  {
    data: "Questions to the assistant and product details",
    why: "To answer your question, draft text for you, or build a review pack.",
    where: "Sent to OpenAI or Groq (or Anthropic, if you add your own Claude key) to produce the answer. We keep a short usage record (see the next row), not the conversation.",
    kept: "The conversation is not stored by us. It stays in the open page until you close or reload it.",
  },
  {
    data: "Usage records",
    why: "To enforce spending limits and per-person request limits, and to find abuse.",
    where: "Our database.",
    kept: "Currently kept with no automatic deletion. These records are not linked to your account.",
  },
  {
    data: "Data kept only in your browser",
    why: "Convenience: your checklist progress, colour mode, product details for the assistant, which tips you have seen, and the research run you started in this tab.",
    where: "Your browser (local storage and session storage). We never receive it except when you send product details with a question.",
    kept: "Until you clear it, or until you close the tab for the research run.",
  },
];

const SECTIONS: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <>
        <p>
          {SITE_NAME} ({SITE_URL.replace("https://", "")}) is a free reference for developers who need to get their own OAuth app approved by a provider. It is run by Hrudvi Bandla, an individual based in India, who is responsible for your personal data under this policy. In this policy
          “we” and “us” mean the operator of {SITE_NAME}.
        </p>
        <p>
          Contact for anything in this policy, including privacy requests and complaints: <Mail />.
        </p>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: (
      <>
        <p>You can read every guide without an account and without giving us anything. We collect the following only when you use the parts of the service that need it.</p>
        <DataTable caption="Personal data we collect, why, where it is stored and how long it is kept" rows={ROWS} />
        <H3>The details behind each row</H3>
        <List>
          <li>
            <strong className="font-medium text-ink">Account details.</strong> Your name, email address, whether the email is verified, and the web address of your profile picture, as Google or GitHub share them when you sign in. If you sign in by email
            instead, we store only the email address you type. We never store a password.
          </li>
          <li>
            <strong className="font-medium text-ink">Linked sign-in accounts.</strong> Which provider you used, your account id at that provider, the permissions you granted, and the access, refresh and ID tokens the provider returned, with their expiry
            times. Tokens are encrypted before they are saved and are used only to complete sign-in. We do not use them to read or change anything in your Google or GitHub account.
          </li>
          <li>
            <strong className="font-medium text-ink">Sessions.</strong> A random session token, its expiry, and the IP address and browser user agent of the device that signed in, as our sign-in library (Better Auth) records them.
          </li>
          <li>
            <strong className="font-medium text-ink">One-time email codes.</strong> Your email address and a hashed copy of the 6-digit code, with its expiry. After 5 wrong guesses a code stops working.
          </li>
          <li>
            <strong className="font-medium text-ink">Rate-limit counters.</strong> Your IP address together with the sign-in address you called, a request count, and the time of the last request.
          </li>
          <li>
            <strong className="font-medium text-ink">Questions to the assistant.</strong> When you use the chat panel on a guide, your messages in that panel, any product details you entered (product name, website, redirect URL and a description of
            what it does), and the text of the guide are sent to an AI provider to produce the answer.
          </li>
          <li>
            <strong className="font-medium text-ink">Credit records.</strong> Each credit grant, hold, charge and refund on your account, with the action it was for (for example, the guide a question was about) and the time. Every
            account gets its sign-up credits once, and only one account per network per day: the sign-up credit record stores the same hashed network identifier described under usage records, so we can check this without keeping your IP
            address.
          </li>
          <li>
            <strong className="font-medium text-ink">Your API keys.</strong> If you add an OpenAI, Anthropic, Gemini, OpenRouter or Groq key on your account page, we test it once with a read-only request to that provider, then store it
            encrypted with AES-256-GCM, along with its last 4 characters, whether the test passed, and when. The key is decrypted only on our server, only to make the AI requests you trigger, and is never sent back to your browser or written to
            logs.
          </li>
          <li>
            <strong className="font-medium text-ink">Usage records.</strong> For each question and each research request we save: the first 200 characters of your latest question (or the app name or website you asked us to research), the guide it
            was about, the cost, the status, the time, and a hashed network identifier. The hashed identifier is a salted SHA-256 hash of your IP address (for IPv6, of its /64 network), shortened to 32 characters. We do not store your raw IP
            address in these records, and the hash cannot be turned back into it without a secret that only the server holds.
          </li>
          <li>
            <strong className="font-medium text-ink">Research requests.</strong> When you ask the research agent to investigate an app that is not in the library, the guide it writes is published for everyone, and we keep the app name or website
            you typed alongside it. Please do not type personal information into that box.
          </li>
          <li>
            <strong className="font-medium text-ink">Slack and AI assistants.</strong> If you use the {SITE_NAME} Slack app, we receive your command or message, and we use a hashed copy of your Slack workspace id in place of an IP address for limits. If
            you connect {SITE_NAME} to an AI assistant over MCP, your requests are handled like those on the website.
          </li>
          <li>
            <strong className="font-medium text-ink">Server logs.</strong> Our host, Vercel, records standard request logs (such as IP address, page address, time and user agent) and our error messages. We do not write email addresses or
            sign-in codes to logs. These logs are kept for a short period set by Vercel.
          </li>
        </List>
        <H3>Cookies</H3>
        <p>
          We use only the cookies needed for sign-in: a session cookie that keeps you signed in, and short-lived cookies that protect the sign-in flow. We do not use advertising, tracking or analytics cookies, and no analytics or tracking scripts
          are installed on this site.
        </p>
        <p>
          Your profile picture, if you have one, is loaded by your browser directly from Google or GitHub, without telling them which page you are on.
        </p>
      </>
    ),
  },
  {
    id: "how-we-use-it",
    title: "How we use it",
    body: (
      <>
        <p>We use personal data only to:</p>
        <List>
          <li>sign you in and keep you signed in;</li>
          <li>keep your credit balance, and give the free sign-up credits only once per network per day;</li>
          <li>answer your questions and run the research you ask for;</li>
          <li>send you sign-in codes by email, and tell you about material changes to this policy;</li>
          <li>keep the service safe and within budget, using rate limits and spending limits;</li>
          <li>meet legal obligations.</li>
        </List>
        <p>
          For people in the European Union or United Kingdom, the legal bases are: performing our agreement with you (your account and the features you use), our legitimate interest in keeping the service secure and affordable (sessions, rate
          limits, usage records, logs), and legal obligation where it applies.
        </p>
      </>
    ),
  },
  {
    id: "what-we-do-not-do",
    title: "What we do not do",
    body: (
      <List>
        <li>We do not sell or rent your personal data, and we do not share it for advertising.</li>
        <li>We do not show ads, and we do not build advertising profiles.</li>
        <li>We do not use your data to train AI models.</li>
        <li>
          We do not access your Gmail, Google Drive, calendar, contacts, repositories or any other account content. Google sign-in requests only <code className="measured text-[0.875rem]">openid email profile</code>, and GitHub sign-in requests
          only <code className="measured text-[0.875rem]">read:user user:email</code>.
        </li>
        <li>We do not store passwords.</li>
      </List>
    ),
  },
  {
    id: "google-user-data",
    title: "Google user data",
    body: (
      <>
        <p>
          When you sign in with Google, we receive only your basic profile (name and profile picture address) and your email address, with whether it is verified. We use them only to create your account and sign you in. We do not request access
          to any other Google service.
        </p>
        <p>
          {SITE_NAME}’s use and transfer to any other app of information received from Google APIs will adhere to the <Ext href={LINKS.googleUserData}>Google API Services User Data Policy</Ext>, including the Limited Use requirements.
        </p>
        <p>
          We do not transfer Google user data to anyone except the service providers listed below who host and run {SITE_NAME} for us, we do not use it for advertising, and we do not sell it. No person reads it, except where needed for
          security (for example, investigating abuse), to comply with the law, or with your explicit consent.
        </p>
      </>
    ),
  },
  {
    id: "ai-providers",
    title: "AI providers",
    body: (
      <>
        <p>
          The assistant and the research agent run on AI models from OpenAI and Groq, or on Anthropic (Claude) when you add your own Claude key. Quick answers go to Groq first; drafts and review packs go to OpenAI first; either can fall back to the other if the first fails. Only what you send in the
          assistant, plus public guide text, is included. Your account details are not.
        </p>
        <p>
          We send requests to OpenAI with response storage turned off. Under <Ext href={LINKS.openaiData}>OpenAI’s API data policy</Ext>, data sent through its API is not used to train its models by default, and OpenAI may keep it for a limited
          time to monitor for abuse.
        </p>
        <p>
          Groq processes the prompt to return an answer, under <Ext href={LINKS.groqData}>Groq’s API data terms</Ext> and <Ext href={LINKS.groq}>privacy policy</Ext>.
        </p>
        <p>
          If you add your own OpenAI, Anthropic (Claude) or Groq key, the AI requests you trigger are sent to that provider on your key instead of ours, under your own agreement with that provider. Keys for Gemini and OpenRouter are stored and tested
          but not used for requests yet.
        </p>
        <p>The research agent also reads public documentation through Firecrawl. It sends Firecrawl search terms built from the app name you entered, not your personal details.</p>
      </>
    ),
  },
  {
    id: "service-providers",
    title: "Service providers",
    body: (
      <>
        <p>These companies process personal data for us, only to provide the service, under their own terms and privacy policies:</p>
        <List>
          <li>
            <strong className="font-medium text-ink">Vercel</strong>, hosting and request logs. <Ext href={LINKS.vercel}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Neon</strong>, our database. <Ext href={LINKS.neon}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">OpenAI</strong>, AI answers and research. <Ext href={LINKS.openai}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Groq</strong>, AI answers and research. <Ext href={LINKS.groq}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Anthropic</strong>, AI answers and research, only when you add your own Claude key. <Ext href={LINKS.anthropic}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Firecrawl</strong>, reading public documentation for the research agent. <Ext href={LINKS.firecrawl}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Resend</strong>, sending sign-in code emails. It receives your email address and the message. <Ext href={LINKS.resend}>Privacy policy</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Google</strong> and <strong className="font-medium text-ink">GitHub</strong>, sign-in, if you choose them. <Ext href={LINKS.google}>Google privacy policy</Ext>,{" "}
            <Ext href={LINKS.github}>GitHub privacy statement</Ext>
          </li>
          <li>
            <strong className="font-medium text-ink">Slack</strong>, only if you use the {SITE_NAME} Slack app. <Ext href={LINKS.slack}>Privacy policy</Ext>
          </li>
        </List>
        <p>We may also disclose data if the law requires it, or to protect the safety of people or the service.</p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <>
        <p>What we actually do to protect your data:</p>
        <List>
          <li>All traffic to the site and between our servers and providers is encrypted in transit (HTTPS).</li>
          <li>Tokens from Google and GitHub are encrypted before they are stored.</li>
          <li>API keys you add are encrypted with AES-256-GCM before they are stored, each with its own random IV and bound to your account, and are never returned to the browser.</li>
          <li>Email sign-in codes are stored only as hashes, work once, expire after 10 minutes, and allow at most 5 guesses.</li>
          <li>IP addresses in usage records are stored only as salted hashes.</li>
          <li>The running app connects to the database with a restricted role that can reach only the tables it needs, with no permission to drop or alter them.</li>
          <li>Sign-in, email codes, questions and research requests are rate limited.</li>
          <li>Keys and secrets are kept in our host’s environment settings, not in the source code.</li>
        </List>
        <p>We hold no security certifications. No system is perfectly secure; if we learn of a breach that affects your personal data, we will tell you and the relevant authorities as the law requires.</p>
      </>
    ),
  },
  {
    id: "retention-and-deletion",
    title: "Retention and deletion",
    body: (
      <>
        <p>
          To delete your account, sign in, open your account page and choose <strong className="font-medium text-ink">Delete my account</strong>. It is deleted straight away. You can also email <Mail /> from the address on your account and
          ask us to delete it; we may ask you to confirm before we act, and we will complete the deletion within 30 days and tell you when it is done.
        </p>
        <p>Deleting your account removes your account details, your linked Google or GitHub accounts and their tokens, your sessions, your credit records, and any API keys you saved. Pending email codes expire within 10 minutes.</p>
        <p>What may remain:</p>
        <List>
          <li>
            Usage records are not linked to your account, so we cannot tell which ones are yours and they are not removed with it. They hold a hashed network identifier and at most the first 200 characters of a question or the app name you entered,
            and they are currently kept without an automatic deletion date.
          </li>
          <li>Guides the research agent wrote at your request stay published, with the app name or website you typed. They contain no account details.</li>
          <li>
            Our database provider keeps a short history of recent changes so the database can be restored after a mistake. Deleted data stays in that history only until it ages out, which is limited by our plan’s restore window. We do not make
            separate backups of account data.
          </li>
          <li>Our email and hosting providers keep their own delivery records and logs for the periods set out in their policies.</li>
        </List>
      </>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights",
    body: (
      <>
        <p>You can ask us, by emailing <Mail />, to:</p>
        <List>
          <li>tell you what personal data we hold about you and give you a copy;</li>
          <li>correct data that is wrong or out of date;</li>
          <li>delete your data;</li>
          <li>withdraw your consent, for example by deleting your account, which does not affect what was done before;</li>
          <li>handle a complaint about how we use your data.</li>
        </List>
        <p>
          We answer within 30 days. If you are in India, these rights come from the Digital Personal Data Protection Act, 2023, which also lets you nominate another person to exercise them, and lets you complain to the Data Protection Board of
          India if we do not resolve your complaint. Please contact us first so we can fix the problem.
        </p>
        <p>
          If you are in the European Union or United Kingdom, you also have rights under the GDPR or UK GDPR: to restrict or object to our use of your data, and to receive your data in a portable format. You can complain to your local data
          protection authority.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: <p>{SITE_NAME} is for developers and is not meant for anyone under 18. Please do not create an account if you are under 18. If we learn that we hold data about someone under 18, we will delete it.</p>,
  },
  {
    id: "international-transfers",
    title: "International transfers",
    body: (
      <p>
        We are based in India, and most of our service providers process data in the United States. Using {SITE_NAME} means your data is transferred to and processed in those countries, under each provider’s terms and the safeguards they offer
        for international transfers.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        If we change this policy, we will update the effective date at the top. If a change is material, for example a new use of your data or a new kind of data collected, we will also email signed-in users before it takes effect. Earlier
        versions are available on request.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        Questions, requests and complaints about privacy: <Mail />. Hrudvi Bandla, India. You can also read our <Link href="/terms" className="underline decoration-line-2 underline-offset-4 hover:text-ink">terms of use</Link>.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      effective={EFFECTIVE}
      related={{ href: "/terms", label: "terms of use" }}
      intro={
        <p>
          This policy explains what {SITE_NAME} collects, why, where it is stored, who processes it, how long it is kept, and how you can have it deleted. It describes what the code running this site actually does. The short version: guides are
          free to read with no account; if you sign in we keep your name, email and sign-in records; we never sell your data, show ads or use your data to train AI models.
        </p>
      }
      sections={SECTIONS}
    />
  );
}
