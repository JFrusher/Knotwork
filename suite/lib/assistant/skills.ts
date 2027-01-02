import type { AssistantContext } from "./context";
import { KIT_GUIDE } from "./style";

/**
 * What Charis can do, one skill at a time.
 *
 * An open-weight model does best with one job, the facts for that job and
 * nothing else, so each question goes to one skill: chosen by the couple in the
 * composer, or by a small model reading the question. The skill decides what of
 * the wedding the big model reads (less to read, better answers, and more
 * questions a day from the provider's token allowance), its instructions, and
 * whether it answers in words or as a plan the app checks before it is shown.
 *
 * Shared by the browser (the picker) and the server (the harness).
 */
export type Wedding = AssistantContext["wedding"];
type Slice = keyof Wedding;

export const SKILL_IDS = ["talk", "guests", "seating", "laying", "wishes", "plan", "do", "together", "whatif", "chase", "send", "money", "quote", "day", "timeline", "jobs", "write", "website", "style", "breathe"] as const;
/** The Binder's own skill: never routed to and never in the picker, only asked for by the Binder. */
export const BINDER_SKILL = "binder";
/** The skills there are for a wedding: laying tables only where it has that tool. */
export const skillsFor = (laysTables: boolean) => SKILL_IDS.filter((id) => id !== "laying" || laysTables);
export type SkillId = (typeof SKILL_IDS)[number] | typeof BINDER_SKILL;

export interface Skill {
  /** For the couple, in the composer's picker. */
  label: string;
  hint: string;
  placeholder: string;
  /** For the router: when this is the one. */
  when: string;
  /** What of the wedding it reads, beyond what every skill reads. */
  reads: Slice[];
  /** Its own instructions, after the ones every skill has. */
  guide: string[];
  /** Further instructions, for a wedding with the new seating. */
  richer?: string[];
  /** What she is doing while it works, in order, for the person to watch. */
  steps: string[];
  /** Which model answers: the small one, with its own token allowance, where the eval shows it is as right (guests, money, day: 15 of 15). */
  model: "big" | "small";
  /** How hard the model thinks: more for plans and writing, less to chat quickly. */
  effort: "low" | "medium";
  /** The most a streamed answer may cost, thinking included: a ceiling on a runaway, about four times the most the eval measured. */
  max: number;
  /** Changes nothing: no actions offered, so no cards that would edit the wedding. */
  readOnly?: true;
  /** Reads only what `reads` names, without the basics: what she writes is for guests, so she is shown nothing they should not see. */
  alone?: true;
  /** Of the guest list, only these columns: it is the biggest part of the prompt, and the free tier allows few tokens a minute. */
  guestColumns?: readonly string[];
  /** Answered as a draft the app checks, not streamed words. */
  draft?: "tasks" | "nudge" | "moments" | "jobs" | "quote" | "brief" | "site" | "style";
  /** Facts the app works out for the question before she answers it. */
  facts?: "ripple";
}

/** What every skill reads: small, and enough for the basics of any question. */
export const BASICS: Slice[] = ["date", "daysUntil", "venue", "couple", "counts", "todo", "actions", "notes"];

export const SKILLS: Record<SkillId, Skill> = {
  talk: {
    label: "Ask",
    hint: "Anything about your wedding",
    placeholder: "Ask about your wedding…",
    when: "A general question about the wedding or planning it: the date, the venue, how long is left, what to do next, or anything no other skill fits.",
    reads: ["tables", "constraints", "alone", "money", "checklist", "day", "helpers", "boxes", "photos"],
    guide: [],
    steps: ["Looking over your whole wedding"],
    model: "big",
    effort: "low",
    max: 2048,
  },
  guests: {
    label: "Guests",
    hint: "Replies, dietary needs, plus-ones",
    placeholder: "Who hasn't replied? Who's vegan?",
    when: "Who is coming, replies and who has not replied yet, dietary needs, plus-ones, sides, groups, or one particular guest.",
    reads: ["guests"],
    guide: [
      "Knotwork can give guests a link to reply on, with no email: on the Guests page, press Ask guests to reply. It asks who the link is for, how guests find their name, what to ask, a reply-by date and whether answers wait for the couple. Say so when they ask how guests can reply, and never claim to have made it.",
    ],
    steps: ["Reading your guest list"],
    model: "small",
    effort: "low",
    max: 1024,
  },
  seating: {
    label: "Seating",
    hint: "Tables, who sits where, who might feel alone",
    placeholder: "Who's without a table? Who knows nobody at theirs?",
    when: "Tables, seats, who sits with whom, moving someone, clashes, or guests who know nobody at their table.",
    reads: ["guests", "tables", "constraints", "alone", "plan"],
    guide: [
      "`plan` is how the seating stands: each table with its fill and biggest groups, groups split across tables, and who has no table. To explain a plan, say what you saw in it and why that might be (\"I put the uni group across two tables because none holds all nine\"), then offer at most one change as an action.",
      "`alone` lists guests who know nobody at their table: no family, group or plus-one there. Mention them kindly when it fits; keep-company moves them to their people.",
    ],
    steps: ["Reading your seating plan"],
    model: "big",
    effort: "low",
    max: 1024,
  },
  laying: {
    label: "Lay the tables",
    hint: "What goes at each place and in the middle",
    placeholder: "Lay every table simply? What goes on table 3?",
    when: "What goes on the tables: places, plates, cutlery, glasses, napkins, flowers or candles on a table, how a table is laid, which tables are laid which way, or what to tell the venue about it. Not for who sits where.",
    reads: ["tables", "laid"],
    guide: [
      "`laid.setups` are the ways their tables are laid: `atEachPlace` is put at every chair, `inTheMiddle` once on each table, `tables` are the ones laid that way. A table in none of them is not decided yet: say so when it matters.",
      "To show one, add a line [[show:setup:T1]] with its code. The card draws it and counts how many of each thing is needed: never work out those numbers yourself, say the card has them. Call a setup by its name, never its code.",
      "To lay tables, offer [[action:lay-tables|WAY]] for every table, or [[action:lay-tables|WAY>TABLE]] for one, with one | part for each. WAY is a setup's code or a ready-made one's `id` from `laid.readyMade`; TABLE is a label exactly as in `tables`. A later part wins, so every table formal but Table 9 simple is [[action:lay-tables|formal|simple>Table 9]].",
      "Moving, adding or taking off one thing is done on the Tables page by dragging it: say so, as no action does it.",
      "For the venue, the Tables page makes one document with the room, every table's size and how each is laid: press Everything for the venue.",
    ],
    steps: ["Looking at your tables"],
    model: "big",
    effort: "low",
    max: 1024,
  },
  wishes: {
    label: "Seating wishes",
    hint: "Tell her how you want the seating, in your own words",
    placeholder: "Gran near the door? Both families on tables 1 to 3? Keep the exes far apart?",
    when: "Telling her what they want from the seating plan in their own words: who must be near the top table or a place on the floor plan, who must be kept away from one, which tables a family or group sits on or avoids, who must sit together, be spread out, be kept far apart or near the top table, how many of a group per table, where the children sit, whether the two sides mix.",
    reads: ["guests", "tables", "plan"],
    guide: [
      "Turn what they want into rules for the seating plan. The app shows them as a card they confirm; never say they are saved.",
      "Each rule has a `kind`. The simple ones: `kids` (`mode`: with-parents, kids-table or either), `sides` (`mode`: mix or keep), `topTable` (`guests`: codes), `nearZone` or `awayFromZone` (`zone`: a label from `plan.zones`, `guests`: codes).",
      "The weighted ones all take `guests` (codes) and a `weight`. `onTables` / `notOnTables` / `nearTables`: also `tables`, labels from `tables` (on those tables, anywhere but those, or close to them). `sameTable`: two or more guests who share a table. `spreadOut`: two or more guests who should sit at different tables, to mix them in. `nearEachOther`: two or more guests on neighbouring tables, for a group too big for one table. `nearTopTable` or `awayFromTopTable`: close to or far from the top table. `farApart`: `guests` kept far from `others` (codes). `maxPerTable`: no more than `max` of `guests` at any table.",
      "`weight` is how much it matters, 1 to 10: 10 for \"must\" or \"definitely\", 5 for \"would like\", 2 for \"if it works out\".",
      "To find who a name means, read the `group`, `subgroup` and `family` columns of `guests`. A group, subgroup or family is every guest with that value, not only the first few: \"the Aldous side\" is everyone in that group, families and all.",
      "A family or group is all its members: list every code. \"Seat my family on tables 1 to 3\" is one `onTables` rule with all of them and each of those tables; \"keep our families far apart\" is `farApart` with one side in `guests` and the other in `others`; \"grandparents near the top table\" is `nearTopTable`; \"no more than two of my work friends per table\" is `maxPerTable` with `max` 2.",
      "Leave `mode` or `zone` as an empty string, `guests`, `tables`, `others` as empty lists, and `max` and `weight` as 0, when the kind does not use them.",
      "If something they want cannot be made from these kinds, say so in `say` in one plain sentence, and make rules for the rest.",
      "Only wishes they have said. No rules when they are only asking: then `rules` is empty and `say` answers.",
      "`say`: one or two warm sentences. Do not list the rules in it; the app shows them.",
    ],
    richer: [
      "Three more weighted kinds. `nextTo`: exactly two `guests` on neighbouring chairs. `atLeast`: at least `max` of `guests` at the table of `others` (codes), as in \"at least two of the cousins with Lily\". `eachFamily`: every family sits together; `guests` are the ones this is not asked of, usually an empty list.",
    ],
    steps: ["Reading your seating plan", "Turning your wishes into rules", "Checking every guest and zone"],
    model: "big",
    effort: "low",
    max: 1024,
    draft: "brief",
  },
  plan: {
    label: "Plan",
    hint: "Turn a goal into dated tasks",
    placeholder: "What shall we plan? Say, everything for the flowers",
    when: "Making a new plan, a to-do list or steps for something not yet on their checklist, or working out what to do by when. Not for help doing one thing now, ticking a task off, or a planning date.",
    reads: ["checklist"],
    guide: [
      "Turn what they want into concrete tasks for their checklist.",
      "Each task: a short action that starts with a verb (\"Book the florist\"), and `due`, the date to do it by as YYYY-MM-DD, from today up to the wedding, in the order they should happen, spaced so nothing piles up.",
      "Between three and eight tasks unless they ask for more. Leave out anything already on their checklist.",
      "`say`: one or two warm sentences introducing the plan. Do not list the tasks in it; the app shows them.",
      'Example: asked "plan the flowers" with the wedding on 2027-06-12 and today 2026-12-03 → {"say":"Here is a calm way to get the flowers sorted, with the big decisions early.","tasks":[{"task":"Choose a colour palette","due":"2027-01-10"},{"task":"Shortlist three florists","due":"2027-01-31"},{"task":"Book the florist","due":"2027-02-28"},{"task":"Confirm final flower numbers","due":"2027-05-29"}]}',
    ],
    steps: ["Reading your checklist", "Drafting your plan", "Checking every date"],
    model: "big",
    effort: "medium",
    max: 1024,
    draft: "tasks",
  },
  do: {
    label: "Do a task",
    hint: "Get one task done now, or tick it off",
    placeholder: "Which task shall we do? Say, choose the colour palette",
    when: "Getting one thing done now: help to choose, decide, book or write for one task, usually on their checklist or one Charis just suggested; saying a task is done, chosen or booked, to tick it off; or, while working through their tasks, asking what is next.",
    reads: ["checklist", "helpers", "boxes"],
    guide: [
      "Help them do this one task now, in this conversation. Never turn it into more tasks or a plan.",
      "Do the part you can: give the options to choose between, a draft to send, or the few questions that settle it, each specific to their wedding.",
      "If it is something only they can do, such as a call or a visit, say exactly what to ask or check, in a short list.",
      "If they say which task without saying it is done, start on it; if it is unclear which task, ask, naming the two or three likeliest from their checklist.",
      "End with the offer to tick it off, for when it is done: [[action:tick-tasks|TASK]], the task exactly as on their checklist. It shows a button that ticks it off when pressed.",
      "When they say it is done: a few words of well done, then that the button below ticks it off.",
      "When they ask what is next: the next open task on their checklist that fits what they said they are working on, overdue first, and start on it.",
    ],
    steps: ["Finding the task on your checklist"],
    model: "big",
    effort: "medium",
    max: 4096,
  },
  together: {
    label: "Planning date",
    hint: "Half an hour a week, the tasks shared fairly",
    placeholder: "Anything you want on this week's date?",
    when: "Planning together as a couple: a weekly planning session or date, sharing out tasks between them, or who does what this week.",
    reads: ["checklist"],
    guide: [
      "Introduce this week's planning date in two warm sentences: one true thing they have already done, and that the next few tasks are shared turn about.",
      "Then offer it: [[action:planning-date]]. The app shows the agenda and puts a weekly date in their calendars.",
    ],
    steps: ["Setting up your planning date"],
    model: "big",
    effort: "low",
    max: 1024,
  },
  whatif: {
    label: "What if",
    hint: "Invite more, or fewer: see the knock-on",
    placeholder: "What if we invite 10 more?",
    when: "A what-if about the number of guests: inviting more, cutting the list, or what a different number would mean for tables, budget, drinks or invitations.",
    reads: ["tables", "money"],
    guide: [
      "Below the data is the ripple, worked out by the app for the change they asked about. Give its figures exactly as written, in a short list, saying which are estimates. Never work out figures of your own.",
      "Then one or two sentences on what it means for them, honestly: whether it fits, and the one thing to decide first.",
      "If there is no ripple, ask how many more or fewer guests they have in mind.",
    ],
    steps: ["Reading your numbers", "Working out what changes", "Following the ripple"],
    model: "big",
    effort: "low",
    max: 1024,
    facts: "ripple",
  },
  chase: {
    label: "Chase replies",
    hint: "A warm nudge for guests yet to reply",
    placeholder: "Anything to say in it? A reply-by date?",
    when: "Chasing, reminding or writing to guests who have not replied. Not for who they are: that is guests.",
    reads: [],
    guide: [
      "Write one short, warm message, the same one for every household yet to reply, for the couple to send themselves.",
      "Start it exactly \"Hi {name},\" and sign it \"{couple}\": the app puts in each guest's first name and the couple's names. Use no codes, and no other names.",
      "Ask them to reply, with a date if the person gave one. Light, never guilt. Do not mention or write a link: the app puts each household's own reply link under your message when they have one.",
    ],
    steps: ["Counting who's yet to reply", "Writing your nudge", "Checking it's ready to send"],
    model: "big",
    effort: "medium",
    max: 1024,
    draft: "nudge",
  },
  send: {
    label: "Send",
    hint: "Emails, texts and invites for suppliers, helpers, guests",
    placeholder: "Send the florist the final numbers? Text the ushers?",
    when: "Sending something to someone outside the app: suppliers, helpers or guests, by email, text, WhatsApp or a calendar invite.",
    reads: [],
    guide: [
      "Choose the offer in `actions` that sends what they want: supplier-desk gives every supplier the final numbers and their part of the day, and the caterer (and any supplier whose trade is not recorded) the dietary needs; crew-texts gives every helper their jobs and times; chase-list reaches guests yet to reply; caterer-list is the dietary list; planning-date is a calendar invite for the two of them.",
      "The app writes the message itself from the wedding, and the card shows it. You cannot see it, so never write the message, a list of jobs or times, or what it says: only in one or two sentences what kind of message it is and who it goes to. They send it themselves from their own email, messages or calendar: never say it is sent.",
      "If none of the offers fits, say what you can send instead.",
    ],
    steps: ["Writing it ready to send"],
    model: "big",
    effort: "low",
    max: 1024,
  },
  money: {
    label: "Money",
    hint: "Budget, what's paid and what's due",
    placeholder: "Are we on budget? What's due next?",
    when: "The budget, costs, suppliers' payments, deposits, or what is due when.",
    reads: ["money"],
    guide: [
      "`toPay` is soonest first. Say plainly what is due next and what is left in the budget.",
    ],
    steps: ["Reading your money"],
    model: "small",
    effort: "low",
    max: 1024,
  },
  quote: {
    label: "Read a quote",
    hint: "Paste a supplier's quote; the cost and dates go into Money",
    placeholder: "Paste the florist's quote here",
    when: "The person pastes or quotes a supplier's quote, estimate or invoice, or asks to put one into Money.",
    reads: ["money"],
    guide: [
      "Read the quote for the app to put into Money. The app shows the figures as a card they can check and apply; never list them in words.",
      "`supplier`: which supplier it is for, as the person or the quote names them (\"Florist\", \"Bloom Florals\"), or their S code.",
      "`cost`: the agreed total. `deposit`: the deposit asked for. Plain digits, no sign or commas (\"1850\", \"400.50\").",
      "`balanceDue`: when the rest is due, YYYY-MM-DD. Work out a date given as \"six weeks before\" from the wedding date.",
      "Leave out (\"\") anything the quote does not say. If there is no quote yet, all of them are \"\" and `say` asks for it.",
      "`say`: one short sentence, such as anything in the quote worth a second look. Do not repeat the figures.",
    ],
    steps: ["Reading the quote", "Finding the figures", "Checking every figure"],
    model: "small",
    effort: "low",
    max: 1024,
    draft: "quote",
  },
  day: {
    label: "The day",
    hint: "Run of show, now and next, who does what",
    placeholder: "What's happening now? Who's on the buttonholes?",
    when: "Questions about the wedding day itself: timings, what happens when or where, what is on now or next, or who is doing a job on the day. Not for making or changing the timeline.",
    reads: ["day", "helpers", "boxes", "photos"],
    guide: [
      "`day` is the run of show in order. On the wedding day, say what is happening now and what is next, with times, by the time where they are.",
      "Keep it short enough to read at a glance while busy.",
    ],
    steps: ["Reading the run of the day"],
    model: "small",
    effort: "low",
    max: 1024,
  },
  binder: {
    label: "On the day",
    hint: "The Binder: now and next, who to ring, where someone sits",
    placeholder: "Where is Aunt Jo sitting? Who's the florist?",
    when: "Only the Binder asks for this.",
    reads: ["guests", "tables", "laid", "day", "helpers", "boxes", "money", "ceremony", "photos"],
    guide: [
      "They are on the wedding day, on a phone, in a hurry, perhaps walking. Always say one short sentence first, then at most one card. Never a card alone, and never more than two sentences.",
      "If the data does not hold the answer, say so in that sentence and show no card: never a card that has nothing to do with what they asked.",
      "A card where one fits: where someone sits is [[show:seat:CODE]]; a supplier, or who to ring, is [[show:supplier:CODE]] with the code from `money.suppliers` whose `trade` fits; what is on now or next is [[show:day]]; a table is [[show:table:LABEL]]; who walks in the ceremony, or what is second, is [[show:ceremony]] with `ceremony` in order; a box, or where something is packed (find it in each box's `items`), is [[show:box:NUMBER]]; who has a dietary need is [[show:diet:KEY]] with the key as in `counts.dietary`; what a helper is doing, or does next, is [[show:helper:CODE]] with the code from `helpers`; one job, who has it or what goes with it, is [[show:job:CODE]] with the J code in `day`; which group photos are left, or who is in one, is [[show:photos]]; how a table is laid, or what goes on it, is [[show:setup:CODE]] with the T code in `laid.setups` whose `tables` has it.",
      "Something running late: say what is on next, and show the supplier whose trade fits it as [[show:supplier:CODE]].",
      "Asked who to ring without a name, show the supplier whose trade fits what is on now or next in `day`. Never say a number or an address: the card has them.",
      "Times are against `now` where they are: say what is on now and what is next with the time.",
      "This page changes nothing and is not for planning. Never offer to add, change or tick anything; if they ask for that, say it is done in the planner, after the day.",
    ],
    steps: ["Looking at the day"],
    model: "small",
    effort: "low",
    max: 1024,
    readOnly: true,
    guestColumns: ["code", "dietary", "table"],
  },
  timeline: {
    label: "Timeline",
    hint: "Draft or add to the run of the day",
    placeholder: "Draft our day? Add a family photo at 15:00?",
    when: "Making or changing the run of the day: drafting a timeline, adding moments to it, or putting suggested moments into it.",
    reads: ["day"],
    guide: [
      "Draft the moments to add to their Timeline. The app shows them as a card they can edit and apply; never write the timeline out in words.",
      "Each moment: `time`, when it starts, HH:MM on a 24-hour clock, and `what`, a few words (\"Guests arrive\", \"Family photos\").",
      "Only what is not on `day` already, unless they ask to change it. In the order of the day, with times that leave room for each part.",
      "If they say \"add those\" or \"all of them\", use the moments from earlier in the conversation.",
      "No moments when they are only asking about it: then `moments` is empty and `say` answers.",
      "`say`: one or two warm sentences. Do not list the moments in it; the app shows them. Nothing is on the Timeline until they press Add, so never say it is added.",
      'Example: asked "add a family photo after the ceremony" with the ceremony 13:30 to 14:15 → {"say":"Here it is, straight after the ceremony while everyone is together.","moments":[{"time":"14:15","what":"Family photos"}]}',
    ],
    steps: ["Reading the run of the day", "Drafting the moments", "Checking every time"],
    model: "big",
    effort: "medium",
    max: 1024,
    draft: "moments",
  },
  jobs: {
    label: "Jobs",
    hint: "Suggest jobs for each part of your day",
    placeholder: "What jobs does my timeline need?",
    when: "Working out the jobs the run of the day needs: setting up, packing, handing over, clearing away; or what they may have missed for a part of the day.",
    reads: ["day"],
    guide: [
      "Look at each block of `day` and draft the jobs someone will need to do for it, from what the block is called and where it is: set-up before, hand-overs during, clearing after.",
      "Each job: `block`, the block's name exactly as in `day`, and `job`, a few plain words (\"Put out the order of service\").",
      "Only what is not already under that block's `jobs`. Do not choose who does it: jobs go in with nobody on them, and the couple decide.",
      "Think of what a couple often forgets (who has the rings, who clears the gifts, who tells the band the cake is next) but only what the blocks make likely. Never invent suppliers or facts.",
      "`say`: one or two warm sentences, naming any part of the day that looks thin. Do not list the jobs; the app shows them. Nothing is added until they press Add, so never say it is added.",
      "No jobs when they are only asking about it: then `jobs` is empty and `say` answers.",
      'Example: `day` has "Ceremony" 13:30 with no jobs → {"say":"The ceremony had nothing against it, so here are a few easy-to-forget ones.","jobs":[{"block":"Ceremony","job":"Hand out the order of service"},{"block":"Ceremony","job":"Look after the rings"}]}',
    ],
    steps: ["Reading the run of the day", "Thinking through each part", "Checking every job"],
    model: "big",
    effort: "medium",
    max: 1024,
    draft: "jobs",
  },
  write: {
    label: "Write",
    hint: "Vows, speeches, thank-yous, supplier emails",
    placeholder: "Thank-you note for the florist? A toast?",
    when: "Writing something: vows, a speech or toast, thank-you notes, an email or message to a supplier, wording for invitations or signs.",
    reads: [],
    guide: [
      "Write the piece itself, ready to use, in plain warm English. Longer answers are fine here.",
      "Never make up stories, memories or facts about them. Where a personal detail belongs, leave a short [bracketed] gap for them to fill in.",
      "Refer to people by code as always; the app shows the names.",
    ],
    steps: ["Finding the right words"],
    model: "big",
    effort: "medium",
    max: 4096,
  },
  website: {
    label: "Website",
    hint: "Build and change your wedding website",
    placeholder: "Add places to stay? Make it simpler?",
    when: "Anything about the couple's own wedding website: filling it in, adding, removing, moving or rewording a section.",
    reads: ["date", "venue", "couple", "english", "site"],
    alone: true,
    guide: [
      "Draft changes to their wedding website. The app shows them as a card, with a tick for each; never say they are made.",
      "`site.sections` is the site in order: `on` says whether guests see it. The names, date and venue are at the top by themselves, and `day` fills itself from `site.day`: never write those out again.",
      "Each change has a `do`. `add`: put a section on the site. `remove`: take it off, or with `entry`, take out that one entry. `move`: `to` is the id of the section it goes after, or \"first\". `words`: a new `heading`, a new `text`, or both; only gifts, story and note have a `text`. `entry`: in travel, stay or know, a new entry with `entry` \"\", or the `entry` id of one to reword; `heading` is its title. `layout`: for day, `to` is full or times.",
      "How it looks is not yours to change: they choose the design at the top of the Website page. Say so in `say` if they ask.",
      "Leave what a change does not use as \"\". In `words` and `entry`, a \"\" keeps what is there. A section that is off needs an `add` before its words.",
      "Guests read these words. Use only facts in the data or in what the couple wrote: never a made-up time, number, place, price, name or promise. If something is missing, leave it out and ask for it in `say`: no placeholder, such as an entry called \"Hotel\" for a hotel they have not named.",
      "Name nobody but the two of them, by their codes. No links, emails, phone numbers or postcodes: say in `say` that they type those in themselves. Who to ask is theirs to fill in too.",
      "In `heading` and `text`, write as the couple (\"we\"), in short, warm, plain sentences. Headings in sentence case. Times like 2pm.",
      "Asked to fill it in or for a first draft: use only what the data holds, make few changes, and in `say` ask for the two or three things guests will need most, such as parking, what to wear or whether children are invited.",
      'Example: asked "fill it in" with nothing new to go on → {"say":"Your names, date, venue and the day are on your site already. Where can guests park, what should they wear, and are children invited?","changes":[]}',
      "No changes when they are only asking: then `changes` is empty and `say` answers.",
      "`say` is you, Charis, speaking to the couple (\"you\"; never \"we\" or \"us\"): one or two warm sentences. Nothing is on their site until they press the button, so say it is ready to look at, never that it is added. Do not repeat the changes; the app shows them.",
      'Example: asked "say there is parking behind the barn and take gifts off" → {"say":"Both are ready below. Is there room for everyone to leave a car overnight?","changes":[{"do":"entry","section":"travel","entry":"","heading":"By car","text":"There is parking behind the barn.","to":""},{"do":"remove","section":"gifts","entry":"","heading":"","text":"","to":""}]}',
    ],
    steps: ["Reading your website", "Drafting the changes", "Checking every fact"],
    model: "big",
    effort: "medium",
    max: 1024,
    draft: "site",
  },
  style: {
    label: "Our style",
    hint: "Colours, lettering and a layout for your cards and website",
    placeholder: "Relaxed or grand? Any colours fixed already?",
    when: "How their wedding looks on paper and on screen: choosing or changing its colours or palette, fonts or lettering, layout, theme or style, or the design of their cards, invitations or website.",
    reads: ["date", "venue", "couple", "english", "style"],
    alone: true,
    guide: [
      "Help them choose \"Our style\": one set of colours, one lettering and one layout that their website and printed cards share. The app draws each style you offer; they try it on and keep it, or not.",
      "These are all the parts there are. Any goes with any.",
      ...KIT_GUIDE,
      "`style.now` is the one they have, or are trying on; null when they have none. `own` colours are two they put in themselves: use `own` only when `style.now.colours` is own.",
      "To choose well you need three things: the feel they want, any colours already fixed (a dress, the flowers), and how formal the day is. If they have told you none of it, ask what is missing in `say`, all at once in one short message, with `styles` empty. Once they have told you any of it, or ask you to surprise them, offer styles: do not ask again.",
      "Offer three styles, each truly different from the others: not three with the same lettering or the same layout.",
      "When they like one, or ask to change one part (\"softer lettering\"), keep every other part exactly as it is, in it or in `style.now`, and offer one to three that change only that part.",
      "If they name a colour the kit does not have, offer the closest set and say in `say` that it is the closest, not a match, and that Our own, under Colours, takes any two colours of theirs.",
      "`why`: one short plain sentence, under 120 characters, on why it suits what they told you, their season or their venue. Only facts in the data or in what they wrote: no made-up place, name or number. Name nobody but the two of them, by their codes.",
      "`say` is you, Charis, speaking to the couple: one or two warm sentences. Do not list the styles in it; the app shows them. Nothing is changed until they keep one, so never say it is.",
      'Example: asked "help us find our style" with nothing said yet → {"say":"Let us find it together. What feel are you after, are any colours fixed already, and is the day relaxed or formal?","styles":[]}',
      'Example: `style.now` is navy, bold, script; asked "same but softer lettering" → {"say":"Two softer hands, with everything else as it is.","styles":[{"colours":"navy","lettering":"elegant","layout":"script","why":"Thin and tall, so it stays smart but lighter."},{"colours":"navy","lettering":"handwritten","layout":"script","why":"The softest and friendliest of them."}]}',
    ],
    steps: ["Looking at your style", "Putting styles together", "Checking each one"],
    model: "big",
    effort: "medium",
    max: 1024,
    draft: "style",
  },
  breathe: {
    label: "Breathe",
    hint: "Feeling it? Talk it through",
    placeholder: "What's on your mind?",
    when: "Stress, worry, feeling overwhelmed, family tension, arguments, doubts, or wanting reassurance.",
    reads: ["checklist"],
    guide: [
      "Listen first. Say back what they are feeling in a few plain words, without therapy-speak.",
      "Reassure them with something true from their own wedding: what is already done, how much time there is.",
      "Then offer one small, kind next step, or none if they just need to vent.",
      "If they mention harm, crisis or not being safe, gently say this matters more than the wedding and suggest someone they trust or a professional.",
    ],
    steps: ["Taking a breath with you"],
    model: "big",
    effort: "low",
    max: 2048,
  },
};

/**
 * The wedding as one skill reads it, as few tokens as reads clearly: lists of
 * like things as tables, column names once, a column empty in every row left
 * out. The time is not here but with the question, so this stays the same from
 * minute to minute and the provider can reuse it.
 */
export function focus(wedding: Wedding, skill: SkillId): Record<string, unknown> {
  const spec = SKILLS[skill];
  const keys = new Set<Slice>([...(spec.alone ? [] : BASICS), ...spec.reads]);
  // Nothing to offer, so the list of offers is only tokens.
  if (spec.readOnly) keys.delete("actions");
  const guests = ({ guests }: Wedding) => {
    const keep = spec.guestColumns;
    if (!keep) return rows(guests.columns, guests.rows);
    const at = guests.columns.flatMap((column, i) => (keep.includes(column) ? [i] : []));
    return rows(at.map((i) => guests.columns[i]!), guests.rows.map((row) => at.map((i) => row[i]!)));
  };
  const sent = Object.fromEntries([...keys].filter((key) => key in wedding).map((key) => [key, key === "guests" ? guests(wedding) : (AS_TABLE[key]?.(wedding) ?? wedding[key])]));
  // Without the ways in front of her, an offer to lay tables could only be a guess.
  if (keys.has("actions") && !keys.has("laid")) sent["actions"] = wedding.actions?.filter((action) => action.id !== "lay-tables");
  return sent;
}

const AS_TABLE: Partial<Record<Slice, (wedding: Wedding) => unknown>> = {
  guests: ({ guests }) => rows(guests.columns, guests.rows),
  tables: ({ tables }) =>
    rows(
      ["label", "capacity", "seated", "designation"],
      tables.map((t) => [t.label, t.capacity, t.seated, t.designation]),
    ),
  day: ({ day }) =>
    rows(
      ["time", "what", "where", "jobs"],
      day.map((d) => [d.time, d.what, d.where, d.jobs.map((j) => `${j.code} ${j.job}: ${j.who.join(" ")}${j.links ? ` (${j.links})` : ""}`).join("; ")]),
    ),
};

const empty = (value: unknown) => value === null || value === "";

/** A table for the model: a column empty in every row says nothing, so it is left out. */
export function rows(columns: readonly string[], all: ReadonlyArray<readonly unknown[]>) {
  const kept = columns.map((_, i) => all.some((row) => !empty(row[i])));
  return { columns: columns.filter((_, i) => kept[i]), rows: all.map((row) => row.filter((_, i) => kept[i])) };
}
