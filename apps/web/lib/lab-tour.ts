import type { LeftTab, MobilePane } from '../components/workspace/types';

/** One stop of a guide: the control that is lit up, and what it does. */
export interface TourStep {
  /** The `data-tour` value of the control. Several elements with the same value are lit together. */
  id: string;
  /** Finds a control that has no `data-tour` of its own. */
  selector?: string;
  part: string;
  title: string;
  text: string;
  /** Workspace only: what must be on screen before the control exists. */
  pane?: MobilePane;
  tab?: LeftTab;
}

const START = 'The lab page';
const LINK = 'Your lab link';
const HELP = 'When you are stuck';

export const LAB_LINK_TOUR: readonly TourStep[] = [
  {
    id: 'lab-link',
    part: LINK,
    title: 'Open lab in new tab',
    text: 'Your own copy of the lab. The link works in any browser, with no sign-in.',
  },
  {
    id: 'copy-url',
    part: LINK,
    title: 'Copy URL',
    text: 'Copies the link, so you can paste it into another browser or one that runs through a proxy. Anyone with the link can use your lab, so keep it to yourself.',
  },
  {
    id: 'extend',
    part: LINK,
    title: 'Session time and Extend session',
    text: 'The clock shows how long the link keeps working. Extend session starts the time again, and lab tabs you already have open keep working.',
  },
];

export const LAB_TOUR: readonly TourStep[] = [
  {
    id: 'brief',
    part: START,
    title: 'Your goal',
    text: 'What the lab is about, what you have to do, and an account to sign in with if you need one. Read this first.',
  },
  {
    id: 'jump-in',
    part: START,
    title: 'Access the lab',
    text: 'Opens the lab here with all the tools beside it. If this is your first lab, start with this button.',
  },
  {
    id: 'open-tab',
    part: START,
    title: 'Open in New Tab',
    text: 'Opens only the lab, in its own tab. Use it when you prefer your own tools, such as Burp Suite.',
  },
  {
    id: 'reset',
    part: START,
    title: 'Reset',
    text: 'Puts the lab back to how it was at the start. Use it when you broke something. Your solved labs and notes stay.',
  },
  ...LAB_LINK_TOUR,
  {
    id: 'flag',
    part: START,
    title: 'Submit flag',
    text: 'Solving a lab reveals a code that looks like FLAG{...}. Paste it here and press Submit flag. The lab is then marked solved.',
  },
  {
    id: 'theory',
    part: HELP,
    title: 'Background theory',
    text: 'A short explanation of the topic. It never gives the answer away.',
  },
  {
    id: 'hints',
    part: HELP,
    title: 'Progressive hints',
    text: 'Three hints, each clearer than the one before. Each says what you need to do to unlock it.',
  },
  {
    id: 'solution',
    part: HELP,
    title: 'Solution',
    text: 'The full walkthrough. It opens when you solve the lab, or 7 days after you first opened it.',
  },
  {
    id: 'report',
    part: HELP,
    title: 'Report lab issue',
    text: 'Tell us when something in the lab looks broken or unclear.',
  },
  {
    id: 'guide',
    part: HELP,
    title: 'Show guide',
    text: 'Plays this guide again whenever you want.',
  },
];

/** First visits introduce the goal and the next action; the full guide remains available on demand. */
export const LAB_INTRO_TOUR = LAB_TOUR.filter((step) =>
  ['brief', 'jump-in', 'hints'].includes(step.id),
).map((step) =>
  step.id === 'hints' ? { ...step, text: `${step.text} Use Show guide for the full tour.` } : step,
);

const TOP = 'Top bar';
const TARGET = 'The target app';

function tool(tab: LeftTab, part: string, steps: Omit<TourStep, 'part' | 'tab' | 'pane'>[]) {
  return steps.map((s): TourStep => ({
    ...s,
    part,
    tab,
    pane: tab === 'brief' ? 'brief' : 'tools',
  }));
}

/** The guide of the workspace. Below 1100px it shows one pane at a time and has no top bar buttons. */
export function workspaceTour(isMobile: boolean): TourStep[] {
  const flag = {
    title: 'Submit the flag',
    text: 'Paste the FLAG{...} you found and press Submit flag to solve the lab.',
  };
  return [
    {
      id: 'ws-back',
      part: TOP,
      title: 'Back to the lab page',
      text: 'Returns to the description, hints and solution.',
    },
    ...(isMobile
      ? [
          {
            id: 'ws-panes',
            part: TOP,
            title: 'Switch between the three screens',
            text: 'Target App is the site you test. HTTP Tools holds the tools. Brief & Flag has the goal, the hints and the place to submit your flag.',
          },
        ]
      : [
          {
            id: 'ws-layout',
            part: TOP,
            title: 'Screen layout',
            text: 'Split puts tools and target side by side. Bottom puts the target under the tools. Tools and App each fill the screen.',
          },
          {
            id: 'ws-reset',
            part: TOP,
            title: 'Reset',
            text: 'Puts the lab back to how it was at the start. It also clears the recorded traffic and the cookies in Forge.',
          },
          {
            id: 'ws-newtab',
            part: TOP,
            title: 'Open in a new tab',
            text: 'Opens the target app on its own, outside the workspace.',
          },
          { id: 'ws-flag', part: TOP, ...flag },
        ]),
    {
      id: 'ws-views',
      part: TARGET,
      pane: 'target',
      title: 'Target, Mail, Sandbox, Webhooks',
      text: 'Target is the site you test. Mail shows email the site sends you. Sandbox hosts a page you write. Webhooks shows requests that reach you from the lab.',
    },
    {
      id: 'ws-address',
      part: TARGET,
      pane: 'target',
      title: 'Address and Go',
      text: 'Type a path such as /account and press Go to open that page of the target.',
    },
    {
      id: 'ws-to-forge',
      part: TARGET,
      pane: 'target',
      title: '→ Forge',
      text: 'Copies the request of the current page into Forge, where you can change it and send it again.',
    },
    {
      id: 'ws-reload',
      part: TARGET,
      pane: 'target',
      title: 'Reload',
      text: 'Loads the current page of the target again.',
    },
    ...tool('history', 'Traffic', [
      {
        id: 'tab-history',
        title: 'Traffic',
        text: 'Records every request the target app makes while you use it.',
      },
      {
        id: 'traffic-filter',
        title: 'Filter',
        text: 'Search the list, or show only requests from the target or only those you sent from Forge.',
      },
      {
        id: 'traffic-control',
        title: 'Pause and Clear',
        text: 'Pause stops recording for a while. Clear empties the list.',
      },
      {
        id: 'traffic-list',
        title: 'The requests',
        text: 'Click a row to read the request and its answer. The ↗ button on a row sends that request to Forge.',
      },
    ]),
    ...tool('gate', 'Gate', [
      {
        id: 'tab-gate',
        title: 'Gate',
        text: 'Stops requests before they reach the server, so you can change them on the way.',
      },
      {
        id: 'gate-switch',
        selector: '[data-tour="gate-panel"] button[aria-pressed]',
        title: 'Open or close the Gate',
        text: 'Closed: requests from the target wait here until you press Forward or Drop. Open it again when you are done, or the site will seem stuck.',
      },
    ]),
    ...tool('repeater', 'Forge', [
      {
        id: 'tab-repeater',
        title: 'Forge',
        text: 'Edit one request by hand and send it as many times as you like. You will use this tool the most.',
      },
      {
        id: 'forge-mode',
        title: 'Raw HTTP or Form + Headers',
        text: 'Two ways to edit the same request: as plain text, or as separate fields.',
      },
      {
        id: 'forge-volley',
        title: '→ Volley',
        text: 'Opens Volley, to send this request many times with different values.',
      },
      {
        id: 'forge-flip',
        title: 'GET ⇄ POST',
        text: 'Turns a GET request into a form POST, or the other way round.',
      },
      {
        id: 'forge-send',
        title: 'Send',
        text: 'Sends the request. The answer appears in the box below.',
      },
      {
        id: 'forge-fresh',
        title: 'Fresh Session',
        text: 'Clears the cookies in Forge and sends the request as a new visitor.',
      },
      {
        id: 'forge-presets',
        title: 'Header presets',
        text: 'Adds a common header to the request with one click.',
      },
      {
        id: 'forge-cookies',
        title: 'Sync Cookies',
        text: 'Copies the latest cookies from the target app. Press it after you sign in there, so Forge is signed in too.',
      },
    ]),
    ...tool('volley', 'Volley', [
      {
        id: 'tab-volley',
        title: 'Volley',
        text: 'Sends one request many times and changes a value each time, for example to try a list of passwords.',
      },
      {
        id: 'volley-marks',
        title: 'Load from Forge, Mark selection, Clear marks',
        text: 'Load the request, select the text that should change, then press Mark selection. Clear marks starts over.',
      },
      {
        id: 'volley-launch',
        title: 'Launch',
        text: 'Sends all the requests and lists the answers. This button needs the Pro plan.',
      },
    ]),
    ...tool('echo', 'Echo', [
      {
        id: 'tab-echo',
        title: 'Echo',
        text: 'Shows when the lab server contacts an address of yours. Use it when the page itself shows no result.',
      },
      {
        id: 'echo-actions',
        title: 'Copy and Listen now',
        text: 'Copy your address and use it in your test. Listen now checks at once whether the lab contacted it.',
      },
    ]),
    ...tool('radar', 'Radar', [
      {
        id: 'tab-radar',
        title: 'Radar',
        text: 'Looks for weak spots for you.',
      },
      {
        id: 'radar-sweep',
        title: 'Sweep and Stop',
        text: 'Sweep sends a few test values into each field of the request in Forge and lists what looks weak. Stop ends it early.',
      },
      {
        id: 'radar-notes',
        title: 'Noticed in traffic',
        text: 'Things worth a look in the pages you already opened.',
      },
      {
        id: 'radar-trace',
        title: 'Trace the DOM',
        text: 'Runs a page in a simulated browser and lists the risky places your input reaches.',
      },
    ]),
    ...tool('decoder', 'Cipher', [
      {
        id: 'tab-decoder',
        title: 'Cipher',
        text: 'Turns coded text into readable text, and back.',
      },
      {
        id: 'cipher-actions',
        title: 'Encode and Decode',
        text: 'Paste text in the input box above, then press the format you need. The result appears in the output box.',
      },
      {
        id: 'cipher-jwt',
        title: 'JWT Visual Inspector',
        text: 'Paste a JWT sign-in token to read what is inside it.',
      },
    ]),
    ...tool('brief', 'Brief & Hints', [
      {
        id: 'tab-brief',
        title: isMobile ? 'Brief & Flag' : 'Brief & Hints',
        text: 'The goal of the lab and a checklist of what to do.',
      },
      ...(isMobile ? [{ id: 'brief-flag', ...flag }] : []),
      {
        id: 'brief-hints',
        title: 'Hints',
        text: 'The hints are in the list below. Each says what it needs. Press Unlock when you are ready for the next one.',
      },
      {
        id: 'brief-notes',
        title: 'Save to Journal',
        text: 'Write down what you tried in the box below, then save it to your account. Three lines or more also count towards hint L3.',
      },
    ]),
    {
      id: 'ws-guide',
      part: 'Done',
      title: 'Guide',
      text: 'Plays this guide again whenever you want. Now try the lab. Good luck!',
    },
  ];
}

export function workspaceIntroTour(isMobile: boolean): TourStep[] {
  const ids = isMobile
    ? ['tab-brief', 'ws-views', 'tab-history', 'ws-panes', 'ws-guide']
    : ['tab-brief', 'ws-views', 'tab-history', 'ws-flag', 'ws-guide'];
  const full = workspaceTour(isMobile);
  return ids.flatMap((id) => full.filter((step) => step.id === id));
}
