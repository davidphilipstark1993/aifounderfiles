// The jobs in the Opportunity Finder (/services/automation-calculator/). Everything here is our own judgement,
// not research: times are example figures, and "setup" is how hard we'd expect it to be.
// Name a tool only if it has a page in src/content/tools, so its prices and sources are one click away.
export type Setup = 'Easy' | 'Medium' | 'Harder';
export type Steps = 'same' | 'mixed' | 'different';
export type Risk = 'low' | 'medium' | 'high';
export type ToolId = 'make' | 'n8n' | 'beehiiv' | 'kit' | 'bolt-new' | 'descript';
export const TOOL_NAMES: Record<ToolId, string> = { make: 'Make', n8n: 'n8n', beehiiv: 'beehiiv', kit: 'Kit', 'bolt-new': 'Bolt.new', descript: 'Descript' };

export interface Job {
  id: string;
  group: string;
  name: string;
  /** Example figures the visitor replaces. */
  times: number;
  minutes: number;
  steps: Steps;
  risk: Risk;
  setup: Setup;
  setupWhy: string;
  workflow: string[];
  /** Software you may already have that could do it, checked before buying anything. */
  checkFirst: string;
  tools: ToolId[];
  person: string;
  firstTest: string;
  more?: { href: string; text: string };
  /** Ticked when the page opens: the five jobs the calculator has always shown. */
  start?: true;
}

export const JOBS: Job[] = [
  {
    id: 'enquiries', group: 'Customers', name: 'Answering customer enquiries', times: 20, minutes: 6, steps: 'mixed', risk: 'medium', start: true,
    setup: 'Medium', setupWhy: 'It has to connect your inbox or form to a list, and needs answers you’ve approved.',
    workflow: ['Every form, email and message goes into one list', 'AI sorts it by type and urgency', 'AI drafts a reply using only answers you’ve approved', 'You check it and press send'],
    checkFirst: 'Your email or booking software may already have saved replies.',
    tools: ['make', 'n8n'], person: 'Complaints, prices, and anything you’d be bound by.',
    firstTest: 'Write your five most common answers. Use AI to draft replies to ten old enquiries and count how many you’d have sent unchanged.',
    more: { href: '/proof/renovation-enquiries/', text: 'How our owner’s renovation firm does this, and what isn’t finished' },
  },
  {
    id: 'booking', group: 'Customers', name: 'Booking and reminding', times: 15, minutes: 4, steps: 'same', risk: 'low', start: true,
    setup: 'Easy', setupWhy: 'Most booking software does it, so there is little to build.',
    workflow: ['The customer picks a free time online', 'The booking goes into your calendar', 'A reminder goes out the day before', 'A reply asking to change it comes to you'],
    checkFirst: 'Your calendar or booking app may already send reminders. This may not need AI at all.',
    tools: ['make'], person: 'Late changes and anyone who can’t book online.',
    firstTest: 'Turn on reminders for one type of booking for two weeks.',
  },
  {
    id: 'missed-calls', group: 'Customers', name: 'Dealing with missed calls', times: 10, minutes: 5, steps: 'same', risk: 'medium',
    setup: 'Medium', setupWhy: 'It depends on what your phone provider allows.',
    workflow: ['A missed call or voicemail is logged', 'The voicemail is turned into text', 'The caller gets a message saying when you’ll ring', 'The call goes on your list, most urgent first'],
    checkFirst: 'Your phone provider may offer voicemail as text, or an automatic message after a missed call.',
    tools: ['make', 'n8n'], person: 'Ringing back. Emergencies need a number that reaches someone.',
    firstTest: 'For one week, note who you missed, when, and whether they still wanted you.',
  },
  {
    id: 'reviews', group: 'Customers', name: 'Asking for reviews', times: 5, minutes: 5, steps: 'same', risk: 'low',
    setup: 'Easy', setupWhy: 'It is one message sent after one event.',
    workflow: ['You mark a job as finished', 'A day or two later the customer gets a thank-you and a review link', 'Unhappy replies come straight to you'],
    checkFirst: 'Your invoicing or booking software may already do this.',
    tools: ['make'], person: 'Replying to reviews. Ask every customer, not only the happy ones.',
    firstTest: 'Send the same message by hand to your next ten customers.',
  },
  {
    id: 'repairs', group: 'Customers', name: 'Taking repair reports', times: 15, minutes: 10, steps: 'mixed', risk: 'high',
    setup: 'Harder', setupWhy: 'A missed emergency could hurt someone, so it needs careful testing.',
    workflow: ['The report comes in by form, with photos', 'Missing details are asked for straight away', 'Signs of an emergency go to a person at once', 'AI writes a summary for you or the contractor'],
    checkFirst: 'Your property software may already have a repair form.',
    tools: ['make', 'n8n'], person: 'Deciding how urgent it is, and anything about safety or the law.',
    firstTest: 'Send every report through one form first, with no AI, and see what’s still missing.',
    more: { href: '/ai-for-letting-agents/', text: 'Repair reports for letting agents' },
  },
  {
    id: 'chasing', group: 'Money', name: 'Chasing quotes and invoices', times: 8, minutes: 8, steps: 'same', risk: 'medium', start: true,
    setup: 'Medium', setupWhy: 'It must know straight away when someone has replied or paid.',
    workflow: ['Each quote or invoice has a date to chase it', 'A polite reminder is drafted', 'It stops as soon as they reply or pay', 'You get a list of anything still open'],
    checkFirst: 'Your accounting software may already send invoice reminders.',
    tools: ['make', 'n8n'], person: 'Disputes, late-payment warnings and customers having a hard time.',
    firstTest: 'Write one reminder for quotes and one for invoices. Send them by hand for two weeks.',
  },
  {
    id: 'quotes', group: 'Money', name: 'Preparing quotes and proposals', times: 5, minutes: 45, steps: 'mixed', risk: 'high',
    setup: 'Harder', setupWhy: 'It needs your real prices and rules, and a mistake costs money.',
    workflow: ['The job details and photos are collected in one place', 'AI puts your notes into your usual layout', 'Prices come from your own price list, never from AI', 'You check it, approve it and send it'],
    checkFirst: 'Your quoting software may have templates you aren’t using.',
    tools: ['n8n', 'bolt-new'], person: 'Every price, and the final check.',
    firstTest: 'Give AI your notes from one finished job with the customer’s details removed. Compare its draft with what you sent.',
  },
  {
    id: 'receipts', group: 'Money', name: 'Entering bills and receipts', times: 20, minutes: 3, steps: 'same', risk: 'medium',
    setup: 'Easy', setupWhy: 'Receipt-reading apps exist, so there is little to build.',
    workflow: ['You photograph or forward the bill', 'The supplier, date and amount are read from it', 'A draft entry appears in your accounts', 'You or your bookkeeper approve it'],
    checkFirst: 'Your accounting software may already read receipts.',
    tools: [], person: 'Tax, and anything that doesn’t match.',
    firstTest: 'Put twenty old receipts through it and count the mistakes.',
  },
  {
    id: 'reports', group: 'Running the business', name: 'Reports and copying data', times: 3, minutes: 40, steps: 'same', risk: 'low', start: true,
    setup: 'Medium', setupWhy: 'It is simple if your software can export its data, and slow if it can’t.',
    workflow: ['Figures are collected from each system on a set day', 'They go into one sheet with the same headings', 'AI writes a short summary of what changed', 'You check the figures against the source'],
    checkFirst: 'Your software may be able to email the report on a schedule.',
    tools: ['make', 'n8n'], person: 'Checking the figures before anyone acts on them.',
    firstTest: 'List every figure in the report. Drop any that nobody has used in the last month.',
    more: { href: '/solutions/business-reporting/', text: 'How we automate our own weekly report' },
  },
  {
    id: 'inbox', group: 'Running the business', name: 'Sorting the inbox', times: 5, minutes: 20, steps: 'mixed', risk: 'medium',
    setup: 'Easy', setupWhy: 'Rules in your email do most of it.',
    workflow: ['Simple rules file receipts and newsletters', 'AI labels what’s left: reply today, this week or no reply', 'You start with one short list'],
    checkFirst: 'Filters in Gmail or Outlook cost nothing extra. Use them before any AI.',
    tools: ['make'], person: 'Anything marked as no reply, until you trust it.',
    firstTest: 'Set up three filters and see how much is left after a week.',
  },
  {
    id: 'meetings', group: 'Running the business', name: 'Writing up meetings and calls', times: 5, minutes: 15, steps: 'same', risk: 'medium',
    setup: 'Easy', setupWhy: 'Many meeting apps can do it.',
    workflow: ['You ask everyone if you can record', 'The recording is turned into text', 'AI lists what was agreed, by whom and by when', 'You correct it and share it'],
    checkFirst: 'Your video call app may already write notes.',
    tools: [], person: 'Getting permission to record, and checking names, dates and amounts.',
    firstTest: 'Try it on one internal meeting and compare it with your own notes.',
  },
  {
    id: 'onboarding', group: 'Running the business', name: 'Setting up new customers', times: 2, minutes: 45, steps: 'same', risk: 'low',
    setup: 'Medium', setupWhy: 'It touches several systems, but the steps rarely change.',
    workflow: ['The customer says yes', 'Their folder, welcome email and form are made from templates', 'Missing details are chased', 'You’re told when everything is in'],
    checkFirst: 'A good checklist and templates may be enough if you take on only a few customers a month.',
    tools: ['make', 'n8n'], person: 'The first conversation, and any contract.',
    firstTest: 'Write the checklist and follow it by hand for your next three customers.',
  },
  {
    id: 'hiring', group: 'Running the business', name: 'Handling job applications', times: 5, minutes: 15, steps: 'different', risk: 'high',
    setup: 'Medium', setupWhy: 'Collecting applications is simple. Judging them fairly isn’t.',
    workflow: ['Applications arrive through one form', 'Everyone gets a reply saying what happens next', 'AI can pull out facts such as licences held', 'A person reads every application and decides'],
    checkFirst: 'The job site you advertise on may have a form and standard replies.',
    tools: ['make'], person: 'Every decision about a person. AI can be unfair in ways you won’t see.',
    firstTest: 'Automate only the “we’ve received your application” message.',
  },
  {
    id: 'content', group: 'Marketing', name: 'Newsletters and social posts', times: 3, minutes: 45, steps: 'mixed', risk: 'low', start: true,
    setup: 'Easy', setupWhy: 'You can begin with an AI assistant and your email tool.',
    workflow: ['You supply one real thing: a job, a story or an answer', 'AI turns it into a newsletter draft and short posts', 'You correct it so it sounds like you', 'It’s scheduled'],
    checkFirst: 'Your email tool may already include AI drafting and scheduling.',
    tools: ['beehiiv', 'kit'], person: 'The idea, the facts and the final read.',
    firstTest: 'Turn one thing you’ve already written into three posts. Time it.',
    more: { href: '/solutions/newsletter-content-workflows/', text: 'How our newsletter workflow runs' },
  },
  {
    id: 'descriptions', group: 'Marketing', name: 'Writing product or service descriptions', times: 5, minutes: 20, steps: 'same', risk: 'low',
    setup: 'Easy', setupWhy: 'One good example and a list of facts is enough to begin.',
    workflow: ['The facts for each item go in a sheet', 'AI writes each one in the style of your best example', 'You check every fact', 'They’re added to your site'],
    checkFirst: 'Your online shop software may have a writing tool built in.',
    tools: ['make'], person: 'Sizes, safety, prices and any claim you’d have to prove.',
    firstTest: 'Do five, then count the facts you had to correct.',
  },
];

export const JOB_GROUPS = [...new Set(JOBS.map((j) => j.group))];

type Kind = Pick<Job, 'id' | 'name' | 'setup' | 'setupWhy' | 'workflow' | 'checkFirst' | 'tools' | 'person' | 'firstTest'>;
/** For a job the visitor adds: a general pattern for each kind of work. */
export const KINDS: Kind[] = [
  { id: 'messages', name: 'Messages to people', setup: 'Medium', setupWhy: 'It has to connect to wherever the messages arrive.', workflow: ['The message or event is logged in one list', 'AI drafts the reply from a template or approved answers', 'You check it and send it'], checkFirst: 'The software you use now may have templates or reminders.', tools: ['make', 'n8n'], person: 'Complaints, promises and prices.', firstTest: 'Write the template and use it by hand for a week.' },
  { id: 'data', name: 'Moving or checking information', setup: 'Medium', setupWhy: 'It is simple if both systems can connect, and slow if they can’t.', workflow: ['New information appears in one place', 'It’s checked for gaps', 'It’s copied to the other place', 'Anything odd comes to you'], checkFirst: 'The two systems may already connect to each other.', tools: ['make', 'n8n'], person: 'Anything that fails a check.', firstTest: 'Write down exactly what moves, from where and to where, for five examples.' },
  { id: 'documents', name: 'Making documents', setup: 'Medium', setupWhy: 'It needs a fixed layout and reliable details.', workflow: ['The details are collected in a form', 'They fill a template', 'AI drafts only the parts that need words', 'You check and approve it'], checkFirst: 'A plain template may save most of the time.', tools: ['make', 'bolt-new'], person: 'Figures, legal wording and approval.', firstTest: 'Build the template and fill it in by hand three times.' },
  { id: 'writing', name: 'Writing or summarising', setup: 'Easy', setupWhy: 'You can begin with any AI assistant.', workflow: ['You give AI the source and one good example', 'It writes a draft', 'You correct it', 'You save the instructions that worked'], checkFirst: 'An AI assistant you already pay for may be enough.', tools: [], person: 'The facts and the final read.', firstTest: 'Do it five times with the same instructions and note what you correct.' },
];
