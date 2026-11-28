// Shown while a guide is being researched. Every tip is drawn from the guides in this library.
export type Tip = { text: string; href?: string };

export const TIPS: Tip[] = [
  { text: "Ask for the narrowest scopes you can. On Google, gmail.send needs a review of days to weeks; gmail.readonly needs a yearly third-party security assessment." },
  { text: "Slack throttles new unlisted commercial apps to 1 history request a minute. Agents that read messages usually need a Marketplace listing." },
  { text: "Many providers now rotate refresh tokens on every use. Save the new one atomically or your users get signed out." },
  { text: "Start partner applications (Gong, Rippling, LinkedIn) before you write code. Approval, not engineering, is usually the long pole." },
  { text: "HubSpot caps apps that aren't in its Marketplace at 25 installs." },
  { text: "In many Microsoft work tenants, an admin has to consent before users can connect their mail or calendar." },
  { text: "Dropbox freezes new user linking two weeks after you pass 50 users, unless your app has production approval." },
];
