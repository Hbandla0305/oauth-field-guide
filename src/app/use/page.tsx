import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { PageTour } from "@/components/page-tour";
import { TextReveal } from "@/components/ui/text-reveal";
import { CopyButton } from "@/components/ui/copy-button";
import { ClientSwitcher, type ClientPanel } from "@/components/use/client-switcher";
import { Code, Command, Machine, Panel, Steps, link } from "@/components/use/parts";
import { TOURS } from "@/lib/tours";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Use it in your editor",
  description: "Connect OAuth Pilot to Claude, Claude Code, Cursor, VS Code or any MCP client, or install it in Slack. Setup steps, commands and prompts ready to copy.",
  alternates: { canonical: "/use" },
};

const SITE = SITE_URL;
const MCP_URL = `${SITE}/api/mcp`;
// The same name the MCP server reports (serverInfo.name) and the home page uses.
const NAME = "oauth-pilot";

const CLAUDE_CODE = `claude mcp add --transport http ${NAME} ${MCP_URL}`;
const CURSOR = JSON.stringify({ mcpServers: { [NAME]: { url: MCP_URL } } }, null, 2);
const VSCODE = JSON.stringify({ servers: { [NAME]: { type: "http", url: MCP_URL } } }, null, 2);

// Paste into Slack's "Create an app, From a manifest".
const SLACK_MANIFEST = {
  display_information: {
    name: "OAuth Pilot",
    description: "How long until your users can connect? OAuth app setup and approval guides.",
    background_color: "#142033",
  },
  features: {
    bot_user: { display_name: "OAuth Pilot", always_online: true },
    slash_commands: [
      {
        command: "/oauth-guide",
        url: `${SITE}/api/slack/commands`,
        description: "OAuth app setup and approval guide for any app",
        usage_hint: "gmail | gmail permissions | research loom | help",
        should_escape: false,
      },
    ],
  },
  oauth_config: { scopes: { bot: ["app_mentions:read", "chat:write", "commands"] } },
  settings: {
    event_subscriptions: { request_url: `${SITE}/api/slack/events`, bot_events: ["app_mention"] },
    org_deploy_enabled: false,
    socket_mode_enabled: false,
    token_rotation_enabled: false,
  },
};

const SLACK_EXAMPLES = [
  "/oauth-guide gmail",
  "/oauth-guide slack permissions",
  "/oauth-guide hubspot troubleshoot",
  "/oauth-guide research loom",
  "@OAuth Pilot what blocks a Slack app from reading messages?",
  "@OAuth Pilot do I need admin consent for Microsoft Outlook?",
];

// The three tools the MCP server lists (src/app/api/mcp/route.ts).
const TOOLS: [name: string, does: string][] = [
  ["search_guides", "Finds guides by app name or category, with the difficulty and both timelines."],
  ["get_guide", "Returns one app's guide, or just the section you need."],
  ["generate_guide", "Researches an app that isn't in the library. The guide is ready in about 1-3 minutes."],
];

const PROMPTS: { title: string; prompt: string }[] = [
  { title: "Compare apps before you commit", prompt: "Using OAuth Pilot, compare Gmail, Slack and HubSpot: which will take longest before any user can connect my agent, what are we waiting on for each, and what does it cost?" },
  { title: "Choose the right permissions", prompt: "Using OAuth Pilot, my agent needs to read and draft emails in Gmail. Which scopes do I need, which review tier does each trigger, and is there a lower tier that still works?" },
  { title: "Fix an error you're stuck on", prompt: "Using OAuth Pilot, I'm getting \"Error 403: access_denied. The app is currently being tested\" from Google. What's the cause and how do I fix it?" },
  { title: "Get the checklist, split by who does what", prompt: "Using OAuth Pilot, give me the step-by-step setup for a Slack app that reads channel messages. Mark which steps you can do for me and which need me." },
  { title: "Have the AI do the AI steps", prompt: "Using OAuth Pilot's Google guide, draft the scope justification text and a privacy policy section for an agent that sends email with gmail.send. Flag anything I must confirm in the Google console." },
  { title: "Research an app that isn't in the library", prompt: "Using OAuth Pilot, research Loom: is there an OAuth app review, how long until any user can connect, and what will block me? If it's not in the library, generate the guide and check back." },
  { title: "Plan a launch", prompt: "Using OAuth Pilot, I'm launching an agent in 6 weeks that connects to Salesforce, Zoom and Microsoft Outlook. Which applications or reviews do I need to start this week to make that date?" },
];

const B = ({ children }: { children: ReactNode }) => <strong className="font-medium text-ink">{children}</strong>;

const WEB_STEPS = [
  <>
    Search for an app on the{" "}
    <Link href="/" className={link}>
      home page
    </Link>
    , or filter by difficulty. The list starts with the most popular apps.
  </>,
  <>Open a guide. The top card answers the two questions that matter: how long until it works for you, and how long until any user can connect. Hover or tap the question mark to see how each estimate was made.</>,
  <>
    Work through the steps and tick them off as you go. On steps marked <span className="rounded-[4px] bg-cool-soft px-1.5 py-0.5 text-sm font-medium text-cool">AI can help</span>, use <B>Copy prompt</B> and paste it into your AI assistant.
  </>,
  <>
    Stuck? Paste the error into <B>Troubleshoot</B>, or use <B>Ask about this guide</B>. Chat answers only from that guide and cites its sources.
  </>,
  <>
    App not in the library? Type its name or website and press <B>Get the guide</B>. An agent researches it live in about two minutes and saves it for everyone.
  </>,
  <>
    Share it with <B>Copy link</B>, <B>Copy as Markdown</B> for a ticket or doc, or <B>Download .md</B>.
  </>,
];

// Old section links (/use#claude, /use#editors) still open the matching client.
const ALIASES: Record<string, string> = { editors: "cursor", "claude-desktop": "claude", "vs-code": "vscode", mcp: "other" };

const CLIENTS: ClientPanel[] = [
  {
    id: "claude-code",
    label: "Claude Code",
    panel: (
      <Panel
        title="Claude Code"
        intro="Add the server once, and Claude Code can check OAuth requirements while it writes your integration."
        steps={
          <Steps
            items={[
              <>
                Run the command in your terminal. Add <Code>--scope user</Code> to make it available in every project.
              </>,
              <>
                Start Claude Code and run <Code>/mcp</Code> to confirm <Code>{NAME}</Code> is connected.
              </>,
              <>Ask while you build: &ldquo;Before we add the Slack integration, check OAuth Pilot for what blocks an app that reads messages.&rdquo;</>,
            ]}
          />
        }
        aside={<Command label="In your terminal" text={CLAUDE_CODE} />}
      />
    ),
  },
  {
    id: "cursor",
    label: "Cursor",
    panel: (
      <Panel
        title="Cursor"
        intro="Cursor reads MCP servers from a JSON file, for all your projects or just one."
        steps={
          <Steps
            items={[
              <>
                Open <Code>~/.cursor/mcp.json</Code> for all projects, or <Code>.cursor/mcp.json</Code> for one project.
              </>,
              <>Add the config and save. Then ask while you build; the prompts below are a good start.</>,
            ]}
          />
        }
        aside={<Command label="mcp.json" text={CURSOR} />}
      />
    ),
  },
  {
    id: "vscode",
    label: "VS Code",
    panel: (
      <Panel
        title="VS Code"
        intro="VS Code reads MCP servers from a JSON file in your project."
        steps={
          <Steps
            items={[
              <>
                Open <Code>.vscode/mcp.json</Code> in your project.
              </>,
              <>Add the config and save. Then ask while you build; the prompts below are a good start.</>,
            ]}
          />
        }
        aside={<Command label=".vscode/mcp.json" text={VSCODE} />}
      />
    ),
  },
  {
    id: "claude",
    label: "Claude",
    panel: (
      <Panel
        title="Claude on the web and desktop"
        intro="Add OAuth Pilot as a custom connector. Claude can then look up guides, pull just the section you need, and research new apps while you chat."
        steps={
          <Steps
            items={[
              <>
                In Claude, open <B>Settings</B>, then <B>Connectors</B>, and choose <B>Add custom connector</B>.
              </>,
              <>Name it OAuth Pilot and paste the URL. No sign-in is needed.</>,
              <>In a new chat, enable the connector from the tools menu, then ask a question that names it, for example: &ldquo;Using OAuth Pilot, how long until users can connect Gmail?&rdquo;</>,
            ]}
          />
        }
        aside={
          <>
            <Command label="Connector URL" text={MCP_URL} copyLabel="Copy URL" />
            <Machine>
              Claude asks permission the first time it calls a tool. The three tools are <Code>search_guides</Code>, <Code>get_guide</Code> and <Code>generate_guide</Code>.
            </Machine>
            <p className="text-sm text-muted">Custom connectors depend on your Claude plan and your organisation&rsquo;s settings. If you don&rsquo;t see the option, ask your workspace admin.</p>
          </>
        }
      />
    ),
  },
  {
    id: "other",
    label: "Other clients",
    panel: (
      <Panel
        title="Any other MCP client"
        intro="Any assistant that supports remote MCP servers over HTTP works with the same URL, including ChatGPT (as a custom connector), Windsurf and Zed."
        steps={
          <Steps
            items={[
              <>Add a remote server with the URL and the Streamable HTTP transport.</>,
              <>Ask a question that names OAuth Pilot, so the assistant picks the right tool.</>,
            ]}
          />
        }
        aside={
          <>
            <Command label="Server URL" text={MCP_URL} copyLabel="Copy URL" />
            <Machine>The server is stateless, needs no authentication, and returns plain JSON-RPC responses.</Machine>
          </>
        }
      />
    ),
  },
  {
    id: "slack",
    label: "Slack",
    panel: (
      <Panel
        title="Slack"
        intro={
          <div className="flex flex-col gap-4">
            <p>
              Ask from any channel: <Code>/oauth-guide gmail</Code> posts a card with the difficulty, both timelines, what you&rsquo;re waiting on and the cost. Mention the bot with a question and it answers in a thread from the matching guide, with sources.
            </p>
            <p className="text-sm text-muted">
              The Slack app is built and tested with Slack-signed requests (signature checks, slash commands, the verdict card), but isn&rsquo;t installed in a public workspace yet. Install it in your own workspace with these steps, about 5 minutes once per workspace. It runs on
              this deployment once the two Slack secrets are set.
            </p>
          </div>
        }
        steps={
          <Steps
            items={[
              <>
                Go to{" "}
                <a href="https://api.slack.com/apps?new_app=1" className={`measured ${link}`} target="_blank" rel="noreferrer">
                  api.slack.com/apps
                </a>
                , choose <B>Create New App</B>, then <B>From a manifest</B>, and pick your workspace.
              </>,
              <>Choose JSON, paste the manifest, and create the app. It asks for three permissions: read mentions, post messages, and add a slash command.</>,
              <>
                Under <B>Install App</B>, install it to your workspace and copy the <B>Bot User OAuth Token</B> (starts with <Code>xoxb-</Code>).
              </>,
              <>
                Under <B>Basic Information</B>, copy the <B>Signing Secret</B>.
              </>,
              <>
                Whoever runs this deployment adds both in Vercel (<B>Settings</B>, then <B>Environment Variables</B>, Production) as <Code>SLACK_BOT_TOKEN</Code> and <Code>SLACK_SIGNING_SECRET</Code>,
                then redeploys.
              </>,
              <>
                Back in Slack, under <B>Event Subscriptions</B>, check that the Request URL shows Verified. Invite the bot to a channel with <Code>/invite @OAuth Pilot</Code>.
              </>,
            ]}
          />
        }
        aside={
          <>
            <Command label="App manifest (JSON)" text={JSON.stringify(SLACK_MANIFEST, null, 2)} copyLabel="Copy manifest" tall />
            <div className="flex flex-col gap-2">
              <p className="text-[0.9375rem] text-muted">Try these in a channel</p>
              <ul className="divide-y divide-line rounded-[var(--radius-pill)] border border-line bg-paper">
                {SLACK_EXAMPLES.map((e) => (
                  <li key={e} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 pr-1.5 pl-5">
                    <span className="measured min-w-0 text-sm">{e}</span>
                    <CopyButton text={e} className="shrink-0" />
                  </li>
                ))}
              </ul>
            </div>
            <Machine>
              Library apps answer instantly. Researching a new app posts the guide in the channel when it&rsquo;s ready, about 1-3 minutes later.
            </Machine>
            <p className="text-sm text-muted">
              This is an internal app for one workspace, so it isn&rsquo;t affected by the rate limits Slack applies to Marketplace-unlisted commercial apps. Our{" "}
              <Link href="/guides/slack" className={link}>
                Slack guide
              </Link>{" "}
              explains them.
            </p>
          </>
        }
      />
    ),
  },
];

export default function UsePage() {
  return (
    <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
      <PageTour id="use" steps={TOURS.use} />

      <section className="grid items-center gap-12 pt-14 pb-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:pt-20">
        <div className="flex flex-col gap-6">
          <TextReveal as="h1" text="Ask while you build" className="max-w-[12ch] text-[clamp(2.75rem,5.4vw,4.75rem)] leading-[1.03]" />
          <p className="max-w-[44ch] text-xl leading-normal text-ink-2">
            One URL connects the guides to Claude, Claude Code, Cursor, VS Code and any assistant that supports MCP. Slack works too.
          </p>
          <div className="mt-1 flex flex-wrap gap-3">
            <a href="#setup" className="btn btn-primary">
              Set up your client
            </a>
            <a href="#prompts" className="btn">
              See prompts to try
            </a>
          </div>
          <p className="text-sm text-muted">Same guides, same evidence labels, and the same agent for apps that aren&rsquo;t in the library yet.</p>
        </div>

        <div className="panels" aria-label="The MCP server">
          <div className="flex flex-col gap-3 px-6 pt-6 pb-5">
            <p className="text-[0.9375rem] text-muted">Server URL</p>
            <div className="flex flex-col items-start gap-2 sm:flex-row">
              <p className="measured w-full min-w-0 flex-1 rounded-[var(--radius-pill)] border border-line bg-paper px-5 py-3 text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere]">{MCP_URL}</p>
              <CopyButton text={MCP_URL} label="Copy URL" className="shrink-0" />
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 px-6 py-5 text-[0.9375rem]">
            <div>
              <dt className="text-muted">Transport</dt>
              <dd className="mt-1 text-ink-2">Streamable HTTP</dd>
            </div>
            <div>
              <dt className="text-muted">Sign-in</dt>
              <dd className="mt-1 text-ink-2">None needed</dd>
            </div>
            <div>
              <dt className="text-muted">Reading guides</dt>
              <dd className="mt-1 text-ink-2">Free, unlimited</dd>
            </div>
          </dl>
          <div className="px-6 py-5">
            <p className="text-[0.9375rem] text-muted">Tools your assistant can call</p>
            <ul className="mt-3 flex flex-col gap-3">
              {TOOLS.map(([name, does]) => (
                <li key={name} className="grid gap-1 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
                  <span className="measured text-cool">{name}</span>
                  <span className="text-ink-2">{does}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="setup" aria-labelledby="setup-title" className="scroll-mt-6 pb-32">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="setup-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            Set up where you work
          </h2>
          <p className="max-w-[60ch] text-muted">Pick your client. Every one uses the same server, so you can add it to several.</p>
        </div>
        <div className="mt-10">
          <ClientSwitcher clients={CLIENTS} aliases={ALIASES} sectionId="setup" />
        </div>
      </section>

      <section id="prompts" aria-labelledby="prompts-title" className="scroll-mt-6 pb-32">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="prompts-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            Prompts to try
          </h2>
          <p className="max-w-[60ch] text-muted">
            Work in Claude, Claude Code, Cursor or any connected assistant. Naming OAuth Pilot helps the assistant pick the right tool. In Slack, put the question after <Code>@OAuth Pilot</Code>.
          </p>
        </div>
        <ul className="panels mt-10">
          {PROMPTS.map((p) => (
            <li key={p.title} className="grid gap-4 px-6 py-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_auto] md:items-start md:gap-8">
              <p className="font-medium">{p.title}</p>
              <p className="max-w-[72ch] leading-relaxed text-ink-2">{p.prompt}</p>
              <CopyButton text={p.prompt} className="self-start" />
            </li>
          ))}
        </ul>
      </section>

      <section id="web" aria-labelledby="web-title" className="scroll-mt-6 pb-32">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="web-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            Or use the website
          </h2>
          <p className="max-w-[60ch] text-muted">Everything above also works here, no setup needed.</p>
        </div>
        <ol className="panels mt-10 sm:grid-cols-2 lg:grid-cols-3">
          {WEB_STEPS.map((s, i) => (
            <li key={i} className="flex flex-col gap-3 p-6">
              <span className="measured text-muted">{i + 1}</span>
              <span className="leading-relaxed text-ink-2">{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section id="limits" aria-labelledby="limits-title" className="grid scroll-mt-6 gap-8 border-t border-line pt-16 pb-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <h2 id="limits-title" className="text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.06]">
          Limits
        </h2>
        <ul className="flex flex-col gap-3 text-ink-2">
          <li>Looking up and reading guides is free and unlimited.</li>
          <li>Researching a new app is limited to a few per hour per network and a daily cap, because it calls paid AI and search services.</li>
          <li>New guides are agent-written and labelled that way. Check the evidence labels before relying on a claim.</li>
        </ul>
      </section>
    </main>
  );
}
