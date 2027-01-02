---
kind: workflow
title: "How to automate customer enquiries without losing the personal touch"
seoTitle: "How to Automate Customer Enquiries: A Real Example"
description: "How a small renovation firm replies to every enquiry, asks for a visit and tracks its quotes with AI: the steps, the checks and what isn’t finished."
searchIntent: "automate customer enquiries small business"
audience: "Small firms that are slow to answer emails or miss calls because they’re busy working"
useCase:
  text: "East Yorkshire Renovation is run by David Stark, who also owns this site. Since December 2026 its enquiries have gone into one system that replies, asks for a visit and helps prepare the quote. It had tracked 14 enquiries by 29 December 2026."
  label: Confirmed
steps:
  - { name: "Ask for the right things at the start", text: "Use one form that asks for the job, the address and photos. The renovation firm’s form asks for photos and job details, so most of the facts arrive with the first message.", check: "Read ten old enquiries. Whatever you had to ask for afterwards belongs on the form." }
  - { name: "Put every enquiry in one list", text: "Calls, emails and forms should all end up in the same place, with a date and a status. You can then see who has been in touch and which quotes are out.", check: "Look at the list once a day for anything nobody has answered." }
  - { name: "Reply straight away", text: "The reply thanks the customer, answers what they asked and suggests a time to visit. Begin with drafts that you send yourself. Let it send on its own only once you’ve stopped changing the drafts.", check: "Read every automatic reply for the first few weeks." }
  - { name: "Tell a person", text: "The system lets the owner know that someone has been in touch. Anything urgent or unhappy should go to a person at once, without an automatic answer.", check: "Send yourself a test complaint and see where it ends up." }
  - { name: "Prepare the quote, but don’t price it", text: "After the visit, the system helps turn the notes into a quote. It goes out only when the owner has approved the price.", check: "A person approves every price, every time." }
limits:
  - "It can’t judge a job it hasn’t seen. Someone still has to visit."
  - "It will sometimes misread a message, so give people an easy way to reach a person."
  - "It won’t fix slow quoting. If quotes take you two weeks, a fast first reply only makes the wait more obvious."
  - "Automatic follow-ups are a separate step. At the renovation firm they’re still in test, and no customer has had one."
tools: [make, n8n]
faq:
  - { q: "Should customers know they’re reading an automatic reply?", a: "We think so. Say that it’s an automatic first reply and that a person will follow. People forgive a robot for being brief. They don’t forgive being misled." }
  - { q: "Can AI answer phone calls too?", a: "Some tools do. Start smaller: make sure every missed call gets onto your list and gets a message back. That alone stops people being forgotten." }
  - { q: "Do I need AI for this at all?", a: "For a simple “thanks, we’ll ring you tomorrow”, no. Your email or form can send that. AI earns its place when the reply has to answer what the person actually asked." }
status: published
publishDate: 2027-01-02
lastVerified: 2027-01-02
factCheck: { verdict: PASS, checkedBy: "a separate AI fact-check pass (Claude Code) against the linked sources and our founder files, with its corrections made", checkedDate: 2027-01-02 }
sources:
  - { title: "How I stopped losing track of enquiries at my renovation firm, AI Founder Files", url: "https://aifounderfiles.com/proof/renovation-enquiries/", accessed: 2027-01-02, type: primary }
  - { title: "Moffatt v. Air Canada, Wikipedia", url: "https://en.wikipedia.org/wiki/Moffatt_v._Air_Canada", accessed: 2027-01-02, type: other }
  - { title: "Data protection and your business, GOV.UK", url: "https://www.gov.uk/data-protection-your-business", accessed: 2027-01-02, type: primary }
---

Plenty of small firms are good at the job and slow to reply, because the person who could reply is up a ladder.

That was the problem at the renovation firm in this guide. [In its owner’s own words](/proof/renovation-enquiries/), he was slow to answer emails and missed phone calls. What follows is what he built, including the part that’s still being tested.

## What it saves, and how sure we are

The owner puts it at about 1 hour on each enquiry, and another 1 to 2 hours on each quote. **Those are his estimates.** Nobody timed the old way, so treat them as a guide.

By 29 December 2026 it had tracked 14 enquiries and sent 5 quotes. Those are enquiries and quotes, not won jobs. It’s too early to say whether it wins more work, and we won’t guess.

To find out what it would save you, time your next ten enquiries from first message to quote. That gives you something to compare with later.

## Your automatic reply can bind you

This is the risk most people miss. In 2024 a Canadian tribunal held Air Canada responsible after the chatbot on its website gave a customer wrong information about a refund. The airline argued that the chatbot was responsible for its own actions. [The tribunal rejected that](https://en.wikipedia.org/wiki/Moffatt_v._Air_Canada).

It was a small claim in one Canadian province, so it doesn’t set the law where you are. The lesson still travels: if your system says it, assume you said it.

So give the AI a short list of answers it may use, such as your hours, the areas you cover and how long a quote takes. For anything else, it should say that a person will reply. Keep these off the list:

- prices, discounts and refunds
- start dates
- anything about safety
- anything a customer might later hold you to

## Look after people’s details

An enquiry holds a name, an address and often photos of someone’s home. In the UK, when you collect that, you [must tell people who you are and how you’ll use it](https://www.gov.uk/data-protection-your-business), including whether you share it with other organisations. Check whether your AI tool counts, and what it does with what you send it. If you’re outside the UK, look up your own rules.

Two habits help. Send the AI only what it needs to write the reply. And decide how long you’ll keep photos, then delete them on time.

## Build it in this order

Don’t start with the clever part. The list comes first, because it helps you even if you never add any AI.

1. **Week one:** one form and one list. Answer everything by hand.
2. **Week two:** use AI to draft replies. You send them. Keep a note of what you change.
3. **After that:** let it send the simplest replies on its own, once you’ve stopped changing them.
4. **Last:** quotes and follow-ups, because mistakes there cost the most.

You can stop at any point and still be better off than when you began.
