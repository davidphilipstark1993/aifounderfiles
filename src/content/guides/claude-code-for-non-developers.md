---
hub: ai-for-business
title: "Can you use Claude Code if you’re not a developer?"
seoTitle: "Claude Code for Non-Developers: What to Know First"
description: "What Claude Code can build for someone who doesn’t code, what it costs, what one owner did with it, and the safety checks you can’t skip."
searchIntent: "claude code for non developers"
lede: "Yes, and one person running a business alone rebuilt it that way. Here’s what made it work, and what would have sunk it."
answer: "Yes. You describe what you want in plain English and Claude Code writes the software. It comes with a paid Claude plan, from $20 a month. It works best when you know the job inside out and can check the results. For anything holding customers’ details or taking payments, get somebody who knows security to look at it."
next: { href: "/services/automation-calculator/", text: "See what’s worth building", intro: "Before you build software, check whether the job needs any. Our free Opportunity Finder suggests the simplest way to handle each job you repeat." }
related:
  - { href: "/files/maarten-road-exemptions/", text: "The full story: how Maarten rebuilt his business" }
  - { href: "/ai-automation/what-to-automate-first/", text: "What should you automate first?" }
  - { href: "/ai-automation/ai-automation-cost/", text: "What AI automation costs" }
faq:
  - { q: "Do I have to use the black screen with text?", a: "No. Claude Code also runs in a desktop app and in your web browser. The terminal, which is that text screen, is only one way to use it." }
  - { q: "Is the free Claude plan enough?", a: "No. When we checked, the free plan didn’t include Claude Code. You need a paid plan or a pay-as-you-go developer account." }
  - { q: "Can it replace my spreadsheet?", a: "Often, yes. A spreadsheet that everyone edits and nobody trusts is a good first project. Keep the old one running alongside until the new one has been right for a few weeks." }
  - { q: "Should I use Claude Code, or a tool like Make?", a: "If you’re joining up apps you already have, start with Make or n8n. If you need something that doesn’t exist, such as a place for customers to log in, that’s when building makes sense." }
status: published
publishDate: 2027-01-02
lastVerified: 2027-01-02
factCheck: { verdict: PASS, checkedBy: "a separate AI fact-check pass (Claude Code) against the linked sources and our founder files, with its corrections made", checkedDate: 2027-01-02 }
sources:
  - { id: create-with, title: "Case Study 01: Maarten, road exemptions, Create With", url: "https://createwith.com/case-studies/01-maarten-road-exemptions", accessed: 2027-01-02, type: primary }
  - { id: pricing, title: "Claude plans and pricing, Anthropic", url: "https://claude.com/pricing", accessed: 2027-01-02, type: primary }
  - { id: overview, title: "Claude Code overview, Anthropic", url: "https://code.claude.com/docs/en/overview", accessed: 2027-01-02, type: primary }
  - { id: security, title: "Claude Code security, Anthropic", url: "https://code.claude.com/docs/en/security", accessed: 2027-01-02, type: primary }
  - { id: desktop, title: "Claude Code on desktop, Anthropic", url: "https://code.claude.com/docs/en/desktop", accessed: 2027-01-02, type: primary }
  - { id: gov-data, title: "Data protection and your business, GOV.UK", url: "https://www.gov.uk/data-protection-your-business", accessed: 2027-01-02, type: primary }
---

**Claude helps us research and write this site, so we’re not neutral about it.** Prices and features below come from its maker, Anthropic, and were checked on 2 January 2027.

## What it is

Claude Code is an AI tool that writes and changes software. It reads your files, edits them and runs commands on your computer[^overview]. You tell it what you want in ordinary sentences. It does the work, shows you, and you say what’s wrong.

That’s different from asking a chatbot for some code. A chatbot hands you text and leaves you to work out where it goes. Claude Code puts it in place and tests it.

You can use it in a terminal, a desktop app, a web browser or a programmer’s editor[^overview]. If you don’t code, start with the desktop app.

## What it costs

| Plan | Price | Includes Claude Code? |
| --- | --- | --- |
| Free | $0 | No[^pricing] |
| Pro | $20 a month, or $17 if you pay yearly | Yes[^pricing] |
| Max | From $100 a month | Yes[^pricing] |

Start with Pro. You’ll soon find out whether you need more. Maarten, below, is on Max. Hosting, a database and email for whatever you build cost extra.

## What one owner did with it

Maarten handles the paperwork that lets repair crews park where it’s normally banned, in the Netherlands. He isn’t a developer. He’d spent five years running the business on online forms and a spreadsheet, and months stuck on a no-code tool.

Within a week of starting with Claude Code, he had working software[^create-with]. It has customer logins, payments, and checks against official vehicle records. Moving the old data and testing took about six more weeks[^create-with]. It costs about €354 a month to run, plus a Claude Max plan[^create-with:claim]. He thought that sounded high, so treat it as an upper estimate.

He says plainly that it was hard, and not a weekend project[^create-with]. You can read [the whole story, with its loose ends](/files/maarten-road-exemptions/).

## Why it worked for him

Look at what he already had. None of it was coding.

- **He knew the job completely.** After five years by hand, he could describe every step and every way it went wrong.
- **He had paying customers.** He wasn’t guessing what to build.
- **He could check the answers.** If the system got a permit wrong, he’d see it.
- **He knew about security.** He’d worked with a formal security standard for a decade[^create-with].

If you have the first three, you’re in a good position. The fourth is where most people need help.

## Good first projects

Pick something only you will use, where a mistake is annoying but harmless.

1. A page that turns your notes into a tidy quote, for you to check
2. A tool that cleans up a messy customer list
3. A calculator your team keeps asking you to do by hand
4. A weekly summary built from a spreadsheet you export

**Leave these until you have help:** anything that takes card payments, holds health or money details, or lets the public log in.

## A way to start that won’t hurt you

1. **Make a new, empty folder.** Let it work there, away from your real files.
2. **Write one page first.** Who uses this, what goes in, what comes out, and what must never happen.
3. **Ask for a plan before any code.** There’s a plan mode, where it looks and proposes before it starts[^desktop]. Read the plan and argue with it.
4. **Keep approvals on.** In Manual mode, it asks before it changes files or runs commands[^desktop]. In the terminal and VS Code it can start in Auto mode instead[^security], so check, and switch to Manual.
5. **Use made-up data.** Invent ten customers, including awkward ones.
6. **Ask it to save a copy at each stage** that works, so you can go back.
7. **Try to break it.** Leave boxes empty. Type nonsense. Press the button twice.

## Is it safe to run a business on?

It can be, but not by default. Anthropic says you’re responsible for checking the code and commands it proposes[^security]. That’s awkward if you can’t read code, so you need another way to check.

Maarten’s is a weekly routine. He has Claude go back over everything for security problems, and he has a service that tells him when something breaks[^create-with]. That’s sensible. But an AI checking its own work can miss the same thing twice.

So before real customers use it, pay a developer for a few hours to look at three things: who can see what, where passwords are kept, and how backups work. And remember that in the UK, [keeping people’s details secure](https://www.gov.uk/data-protection-your-business) is your legal duty, whoever wrote the code[^gov-data].

Maarten put the risk well: “It’s an easy tool, it easily fools you.”[^create-with]

## When not to build

Don’t build what you can rent. Booking systems, invoicing and email lists already exist, are cheap, and someone else fixes them at 2am. Build only the part that’s peculiar to you. For joining up tools you already have, [Make or n8n](/compare/make-vs-n8n/) is usually quicker.

And ask who’ll look after it. Software you built is software you own, including on the day it stops.
