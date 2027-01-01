# Interview kit

Everything needed to interview a founder for a file. Nobody has been contacted. Fill in the parts in [square brackets] before sending.

This repo is public. Keep signed consent notes, emails and recordings somewhere private, never in here.

## Who to ask first

1. **Founders already covered** (files 4 to 14). They can correct what we wrote, and their answers can be added to a live file.
2. **Small-business owners who use AI day to day.** They fit our readers best.

Don't interview anyone who has paid us in the last 12 months. They can only appear in a Client story.

## 1. Outreach email

**Subject:** Ten questions about how you built [business]

> Hi [first name],
>
> I run AI Founder Files, a free weekly publication for people who want to start a business with AI. Each week we look at one founder: what they built, what it cost and what a beginner could copy.
>
> [Choose one:]
> - We've published a file about you: [link]. It was written from public sources. I'd like to check it with you and add your own answers.
> - I'd like to write one about you.
>
> It's ten questions. You can answer by email or on a 30-minute call, whichever is easier. Skip any you like. It's free, and there's nothing to buy. We don't take payment for coverage.
>
> Before we publish, I'll send you your quotes and the facts about you to check. You can correct mistakes, but the conclusions stay ours.
>
> Would that work for you?
>
> [Your name]
> aifounderfiles.com

Send one follow-up after a week. If there's no reply, leave it.

## 2. Ten questions

1. What did you build, and who pays for it?
2. What were you doing before, and what made you start?
3. What did you do in the first week, step by step?
4. What did it cost to get going, in money and hours?
5. Which AI tools do you use, and for which job? Which did you drop?
6. How did you get your first paying customer, and how long did it take?
7. What does the business earn and spend in a normal month? Can you show us something that supports that, such as a dashboard screenshot? We won't publish it without asking.
8. What did AI get wrong, and what do you still do yourself?
9. What would you do differently if you started again today with £500?
10. What's one thing a beginner could copy this week?

For a founder we've already covered, add: **Is anything in our file wrong or out of date?**

## 3. Consent note

Send this with the questions. Wait for a clear "yes, I agree" in writing before publishing anything.

> By replying "I agree", you confirm that:
>
> - AI Founder Files can publish your answers, with your name and business name, on aifounderfiles.com, in the newsletter and in the PDF issue.
> - We can shorten your answers for length, as long as the meaning stays the same.
> - You'll see your quotes and the facts about you before we publish, and have [5] working days to correct them.
> - We may use AI tools to transcribe the call and help draft the file.
> - [If there's a call] We can record the call for our notes. We won't publish the recording.
> - You can say "off the record" before telling us something, and we won't publish it.
> - You haven't paid us, and we haven't paid you.
> - You can withdraw before publication. After that, you can ask for a correction at any time.
>
> Anything you'd rather keep private: [space for the founder to answer]
>
> Name, date:

Ask separately, and get a separate yes, before using a photo or a screenshot.

## 4. Right to correct

**Before publishing**

1. Send the founder their quotes and a list of the facts about them, not the whole file.
2. Give them the number of working days in the consent note.
3. Fix factual mistakes. If they dispute a figure that another source supports, print both and say who says what.
4. Don't change a conclusion because they don't like it.
5. No reply by the deadline: publish only what they agreed to in writing.

**After publishing**

1. Requests go to info@aifounderfiles.com with the file number, the sentence and, if possible, a source.
2. Reply within [3] working days to say it's being looked at.
3. Check it against the source. If we're wrong, fix it the same day.
4. Add a dated note at the end of the file saying what changed, and update the "Updated" date.
5. If we're not wrong, tell them why. Offer to add their comment.

## 5. Putting the answers in a file

1. Add the interview to `sources` with its own id, for example:
   `- { id: our-interview, title: "Interview with [name], AI Founder Files ([date])", url: "[the file's own address]" }`
2. Cite their answers with `[^our-interview:claim]`. What a founder tells us is still a founder's claim. Use `checked` only for something we saw in an original record.
3. Add the label. It shows "We spoke to the founder" on the file and its card:

   ```yaml
   spokeToFounder:
     date: 2027-02-01
     how: "By email"
   ```

4. Remove "We haven't spoken to them" from the closing note. The editorial check fails if both are there.

Never add `spokeToFounder` to a file written only from public sources.
