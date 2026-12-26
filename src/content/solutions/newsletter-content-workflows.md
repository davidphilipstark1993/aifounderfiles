---
kind: workflow
title: "How to automate a weekly newsletter without losing editorial control"
seoTitle: "Newsletter Automation Workflow: A Real Weekly Example"
description: "A real newsletter automation workflow: how this publication builds, checks and sends its weekly issue, where a person decides, and what can go wrong."
searchIntent: "newsletter automation workflow"
audience: "One-person publishers and small businesses that send a regular email"
useCase:
  text: "This is the workflow behind AI Founder Files itself. A scheduled job builds the issue on Saturday, a fact check decides whether it may go out, and another job sends it on Sunday."
  label: Confirmed
steps:
  - { name: "Write in one place", text: "Each article is a single text file with its title, date, sources and fact-check result at the top. The website page and the email issue are both made from that file, so they start out the same.", check: "If the page changes after the issue is built, somebody has to decide whether to rebuild it." }
  - { name: "Let rules flag bad copy", text: "Before anything is published, automatic checks count the sources, look for a recorded fact check and test every internal link. If one fails, the change is flagged and shouldn’t be merged.", check: "The fact check is a judgement. The rule only confirms that someone recorded one." }
  - { name: "Build the issue early", text: "On Saturday a scheduled job turns the article due on Sunday into a PDF and saves it as the next issue. If there is no passed fact check, it saves a draft and raises an alert instead.", check: "Saturday leaves time to read the issue and stop it." }
  - { name: "Send with a safety catch", text: "On Sunday the sending job looks for an approved issue, confirms that the article page is live and checks that nothing has already gone out that week. Only then does it send.", check: "If the page isn’t live, the job stops and tells us." }
  - { name: "Try again, but never twice", text: "The job has several start times on Sunday in case one is late. A database record of the week’s send stops the later runs from emailing people again.", check: "Check the send record, and not only whether the job finished." }
  - { name: "Respect every opt-out", text: "Unsubscribes, bounces and spam complaints are copied back from the email provider twice a day, so the next send leaves those people out.", check: "Anyone who asks to be deleted is handled by a person." }
limits:
  - "It doesn’t write good articles. It moves finished ones along."
  - "It can’t tell a true claim from a false one. It can only hold an issue back when no check has been recorded."
  - "It depends on three outside services: one that runs the jobs, a database and an email provider. When one is down, the issue is late or doesn’t go out."
  - "It took development work to set up. For a short weekly email with one writer, your newsletter tool’s own scheduler is probably enough."
tools: [beehiiv, kit]
faq:
  - { q: "Can AI write the newsletter for me?", a: "It can draft, but we wouldn’t send a draft without a person checking every claim. The safest things to automate are the steps around the writing: formatting, checking links, building the issue and sending it on time." }
  - { q: "Do I need custom code for this?", a: "No. A newsletter platform can schedule a send and handle unsubscribes. We built our own because we wanted the fact check to be able to hold back the issue. Compare two platforms in our beehiiv vs Kit guide before you build anything." }
  - { q: "What should I automate first?", a: "The step you most often forget. For many publishers that is checking links or cleaning the list, not the writing." }
status: published
publishDate: 2026-12-26
lastVerified: 2026-12-26
factCheck: { verdict: PASS, checkedBy: "a separate AI fact-check pass (Claude Code) against this site’s code and the linked sources", checkedDate: 2026-12-26 }
sources:
  - { title: "GitHub Docs: Events that trigger workflows (schedule)", url: "https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows", accessed: 2026-12-26, type: primary }
  - { title: "Google: Email sender guidelines", url: "https://support.google.com/a/answer/81126?hl=en", accessed: 2026-12-26, type: primary }
  - { title: "ICO: Electronic mail marketing", url: "https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/electronic-and-telephone-marketing/electronic-mail-marketing/", accessed: 2026-12-26, type: primary }
  - { title: "AI Founder Files: Editorial policy", url: "https://aifounderfiles.com/editorial-policy/", accessed: 2026-12-26, type: company }
---

A weekly email is a good candidate for automation because the same dozen small jobs come round every seven days. Most of them need no judgement. A few need a lot, and those are the ones to protect.

We know this one from the inside. The workflow below is how this publication gets from a finished article to an email in your inbox.

## Decide what a person must do

Split the work into two lists before you touch any software.

**Keep for a person:** choosing the subject, judging the facts, stopping an issue that isn’t ready, replying to readers.

In our case a recorded pass on the fact check approves the issue automatically. That makes the fact check the step to protect.

**Hand to software:** building the page, checking the links, making the issue, sending on time, removing people who unsubscribe.

The mistake to avoid is automating the first list because it takes longer. It takes longer because it matters more.

## Plan for the job that doesn’t run

Scheduled jobs are less punctual than they look. GitHub, which runs ours, [warns that scheduled jobs can be delayed](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) when it is busy, that the start of every hour is a busy time, and that some jobs may be dropped.

So a single start time isn’t enough. We use several on Sunday, and the record of what was sent stops a second copy going out. If you use a different scheduler, ask the same two questions: what happens if this doesn’t run, and what happens if it runs twice?

## Get the legal parts right first

In the UK, the regulator says you [must not send marketing emails to individuals without specific consent](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/electronic-and-telephone-marketing/electronic-mail-marketing/), with a limited exception for your own previous customers. Our form has an unticked consent box, and new subscribers confirm by email before they are added.

Large senders have technical duties too. Google’s [sender guidelines](https://support.google.com/a/answer/81126?hl=en) ask bulk senders for a one-click unsubscribe on marketing messages and a spam rate below 0.3%. Automation makes it easy to email people who no longer want to hear from you, so the opt-out step isn’t optional.
