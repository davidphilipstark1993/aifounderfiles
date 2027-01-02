---
kind: workflow
title: "How to automate invoice chasing and stay polite"
seoTitle: "How to Automate Invoice Chasing Without Losing Clients"
description: "A simple, polite invoice chasing routine for small businesses: when to remind, what to say, when to stop, and where a person should step in."
searchIntent: "automate invoice chasing late payments"
audience: "Small businesses that do the work, send the invoice, then forget to ask for the money"
useCase:
  text: "Maarten runs a one-person business in the Netherlands. He used to count up each customer’s invoice by hand at the end of the month. His new system creates them and matches each payment to its invoice by itself. The published interview covers invoicing, not chasing, so we use it here for the matching only."
  label: Company-reported
steps:
  - { name: "Keep one list of what’s owed", text: "You need the customer, the amount, the due date and whether it’s paid. Your accounting software probably has this already. If not, a spreadsheet will do.", check: "Compare the list with your bank account before you send anything." }
  - { name: "Make sure payments are marked as paid", text: "This matters more than the reminders. Connect your bank feed or payment provider, so an invoice closes when the money arrives.", check: "Look at anything that didn’t match, such as a payment with no reference." }
  - { name: "Set the dates and the messages", text: "Use the routine and templates on this page, and change the wording until it sounds like you.", check: "Read each message as if you were the customer." }
  - { name: "Check again just before sending", text: "The workflow should look at the list a second time, straight before each message. If the invoice is paid, disputed or on hold, nothing goes out.", check: "Test it on an invoice to yourself. Mark it paid and make sure the reminders stop." }
  - { name: "Hand the last step to a person", text: "After the third reminder, the workflow stops and tells you. You decide whether to phone, offer more time or take it further.", check: "Ring before you write anything that sounds like a threat." }
limits:
  - "It can’t settle a dispute. If a customer says the work wasn’t right, every reminder makes it worse."
  - "It can’t agree a payment plan or judge whether somebody is struggling."
  - "It can’t make a legal decision for you."
  - "It can’t fix a wrong invoice. A missing order number or the wrong name can hold up a payment."
tools: [make, n8n]
faq:
  - { q: "Will automatic reminders annoy good customers?", a: "They might, if the first one reads like a demand. Keep it short and assume they forgot. You can also leave long-standing customers off the list and ask them yourself." }
  - { q: "Do I need AI to chase invoices?", a: "For the reminders, no. Dates and amounts are simple rules, and ordinary software follows them well. AI can help with the replies, by spotting that “we never got the parts” is a dispute and passing it to you." }
  - { q: "When should I stop chasing by email?", a: "We’d stop after three reminders and pick up the phone. If three emails haven’t worked, a fourth is unlikely to." }
  - { q: "Can I charge interest on a late invoice in the UK?", a: "If the customer is a business, usually yes. The rules are on GOV.UK and we’ve summed them up on this page. They don’t cover invoices to members of the public." }
status: published
publishDate: 2027-01-02
lastVerified: 2027-01-02
factCheck:
  verdict: PASS
  checkedBy: "a separate AI fact-check pass (Claude Code) against the linked sources, or our published files where a source wouldn’t open"
  checkedDate: 2027-01-02
sources:
  - { title: "Late commercial payments: when a payment becomes late, GOV.UK", url: "https://www.gov.uk/late-commercial-payments-interest-debt-recovery", accessed: 2027-01-02, type: primary }
  - { title: "Late commercial payments: interest, GOV.UK", url: "https://www.gov.uk/late-commercial-payments-interest-debt-recovery/charging-interest-commercial-debt", accessed: 2027-01-02, type: primary }
  - { title: "Late commercial payments: claim debt recovery costs, GOV.UK", url: "https://www.gov.uk/late-commercial-payments-interest-debt-recovery/claim-debt-recovery-costs", accessed: 2027-01-02, type: primary }
  - { title: "Largest crackdown on late payments in over 25 years as landmark bill enters Parliament, GOV.UK (19 May 2026)", url: "https://www.gov.uk/government/news/largest-crackdown-on-late-payments-in-over-25-years-as-landmark-bill-enters-parliament", accessed: 2027-01-02, type: primary }
  - { title: "Case Study 01: Maarten, road exemptions, Create With", url: "https://createwith.com/case-studies/01-maarten-road-exemptions", accessed: 2027-01-02, type: primary }
---

**The short answer:** software can send the reminders, keep track of who has paid and stop when the money arrives. Keep disputes, payment plans and legal steps for a person.

Most people don’t chase because it’s awkward. It feels like an accusation, so they put it off, and then it’s six weeks late and really is awkward. A reminder that goes out on the same day every time takes the feeling out of it. Nobody is being singled out. It’s just Tuesday.

## A routine you can copy

These timings are **our suggestion**. They aren’t a rule, and we haven’t measured them against others. Change them to suit your customers.

| When | What goes out | Who sends it |
| --- | --- | --- |
| The day you finish | The invoice, with the due date in bold | Automatic |
| 3 days before it’s due | A friendly note, for larger invoices only | Automatic |
| 1 day after it’s due | Reminder 1: “in case it slipped through” | Automatic |
| 7 days after | Reminder 2: asks if there’s a problem | Automatic |
| 14 days after | Reminder 3: firm, and names a date | Automatic, once you’ve said yes |
| 21 days after | A phone call | You |

The quickest improvement is in the first row. If you send invoices two weeks after the job, you’re late before your customer is.

## Four messages to copy

Put your own words in. Keep the amount, the date and how to pay in every one, so nobody has to search for the invoice.

**Before it’s due**

> Hi [name], a quick note that invoice [number] for [amount] is due on [date]. You can pay here: [link]. If anything on it looks wrong, just reply and I’ll sort it out. Thanks, [you]

**Reminder 1: one day late**

> Hi [name], invoice [number] for [amount] was due yesterday. It may have slipped through, so here it is again: [link]. If you’ve already paid, please ignore this. Thanks, [you]

**Reminder 2: a week late**

> Hi [name], I haven’t seen a payment for invoice [number], which was due on [date]. Is there a problem with it, or something you need from me? If not, could you tell me when to expect it? Thanks, [you]

**Reminder 3: two weeks late**

> Hi [name], invoice [number] for [amount] is now two weeks late. Please pay it by [date]. If you can’t, ring me on [number] before then and we’ll work something out. [you]

Notice what’s missing. None of them mentions court, credit ratings or “final notice”. Don’t let software make a threat, especially one you might not carry out.

## When it has to stop

A reminder that arrives after somebody has paid does more harm than three that never went out. So write the stopping rules first. Nothing more goes out when:

- the invoice is paid, in full or in part
- the customer has replied, whatever they said
- somebody has questioned the work or the amount
- you’ve agreed more time
- you’ve put the customer on hold

Part payments catch people out. If someone owes £900 and sends £450, a message asking for £900 will go down badly. Stop, and look at it yourself.

## Three ways to set it up

**Use what you already pay for.** Many accounting packages can send invoice reminders. Look in the settings before you buy or build anything. For most small firms this is enough.

**Join things up with Make or n8n.** This suits you if your invoices are in one place and your payments in another, or if you want the reminders to come from your own email. The workflow runs each morning, looks for invoices on a reminder day, checks they’re still unpaid and sends the right message. See our notes on [Make](/tools/make/), [n8n](/tools/n8n/) and [how the two compare](/compare/make-vs-n8n/).

**Add AI for the replies.** This comes last, and only if you get a lot of them. It can sort replies into “paid”, “will pay on Friday” and “not happy”, and pass the last group to you at once. Don’t let it argue.

Whichever you choose, start with drafts. For the first month, let the system write each reminder and wait for you to press send. You’ll soon see which customers should never get an automatic message.

## What Maarten’s story shows

Maarten arranges parking exemptions for repair crews. For years he counted each customer’s vehicles at the end of the month and typed the number into his payment software himself. He once charged a customer too much because he’d miscounted. His new system [makes invoices from the live count and matches payments automatically](https://createwith.com/case-studies/01-maarten-road-exemptions). You can read [the full story](/files/maarten-road-exemptions/).

The part we could read doesn’t say what that did for late payments, so we won’t guess. The useful part is that the two halves are joined up: the invoice comes from a live count, and each payment is matched to it. If you chase from a list that’s wrong, you only annoy people faster.

## The UK rules, in brief

**This is general information, not legal advice.** We checked it on GOV.UK on 2 January 2027. It covers invoices from one business to another.

- **When it’s late.** If you haven’t agreed a date, a payment is [late 30 days after](https://www.gov.uk/late-commercial-payments-interest-debt-recovery) the customer gets the invoice, or after you deliver, if that’s later. An agreed date between businesses must usually be within 60 days, though you can agree longer if it’s fair to both sides. For public authorities it’s usually 30.
- **Interest.** You can charge [8% a year plus the Bank of England base rate](https://www.gov.uk/late-commercial-payments-interest-debt-recovery/charging-interest-commercial-debt), unless your contract sets a different rate. If you add interest, send a new invoice.
- **A fixed charge.** You can also claim [£40 on a debt under £1,000, £70 from £1,000 to £9,999.99, and £100 above that](https://www.gov.uk/late-commercial-payments-interest-debt-recovery/claim-debt-recovery-costs), once for each late payment. Suppliers can claim reasonable recovery costs too.
- **It may change.** A [bill introduced in May 2026](https://www.gov.uk/government/news/largest-crackdown-on-late-payments-in-over-25-years-as-landmark-bill-enters-parliament) would tighten these rules. We couldn’t confirm how far it has got, so check GOV.UK before you rely on them.

Being allowed to charge it doesn’t mean you should. With a customer you want to keep, we’d mention it in your terms and use it rarely. If you’re outside the UK, look up your own rules.

## Is it worth doing?

Count first. For one month, note how many invoices went past their date and how long you spent on them. If it’s two invoices and ten minutes, put a reminder in your calendar and leave it there.

If it’s more, compare it with your other jobs in our free [Opportunity Finder](/services/automation-calculator/) before you build. Or tell us about it in a [free AI time audit](/services/ai-time-audit/), and we’ll email you the three jobs we’d automate first.
