/**
 * The published policies, as content rather than markup.
 *
 * Kept as data so the effective date can be held to the words it belongs to.
 * A date that says January while the text changed in June is worse than no date
 * at all — it is a claim about when the reader was last told something, and it
 * is false. `lib/legal.test.ts` hashes these sections and fails if the words
 * move without `updated` moving with them.
 *
 * Written to be read. Everything here is a plain statement of what the code in
 * this repository actually does, and where that is inconvenient it says so
 * rather than reaching for a phrase that covers it.
 */

export interface Section {
  heading: string;
  paragraphs: string[];
}

export interface Policy {
  title: string;
  /** ISO date. Bump it whenever `sections` changes — the test insists. */
  updated: string;
  /** SHA-256 of the sections, recorded so a silent edit cannot pass. */
  digest: string;
  intro: string;
  sections: Section[];
}

export const CONTROLLER = {
  name: "Jacob Frusher",
  email: "jacob@frusher.co.uk",
  jurisdiction: "England and Wales",
} as const;

/** Also stated in `lib/documents/retention.ts`. The two must not drift. */
export const RETENTION_MONTHS = 24;

export const PRIVACY: Policy = {
  title: "Privacy",
  updated: "2027-01-02",
  digest: "ed4b418189d7fb6f",
  intro:
    "Knotwork keeps your wedding in your own browser unless you choose otherwise. This page says what is stored, where, for how long, and who can see it.",
  sections: [
    {
      heading: "Who is responsible",
      paragraphs: [
        `${CONTROLLER.name} (${CONTROLLER.email}) runs Knotwork as a personal project, not a company. You decide what goes into a wedding you create. Knotwork is for adults and is not meant for children.`,
      ],
    },
    {
      heading: "Where your wedding lives",
      paragraphs: [
        "In your browser (IndexedDB). Nothing is sent anywhere by default, and you can use the whole app that way. It reaches a server only if you make an account, publish a link, ask Charis a question or have a quote read.",
      ],
    },
    {
      heading: "Accounts",
      paragraphs: [
        "An account lets you plan on more than one device and with other people. It stores your email address: there is no password, profile or name field. You sign in with a code emailed to you. With Continue with Google, Google learns you signed in and gives us your email address and name; the sign-in service keeps the name and the app never reads or shows it. Google never sees your wedding. With a passkey, your device keeps the private half; we keep the public half, its name and when it was added and last used. We also keep when you last looked at the front page and at Charis for each wedding, to show what has changed. We record whether an account is a venue's, a supplier's or a planner's, from how you sign up and what you publish or join.",
        "Signing in, or starting without an account, runs a check by Cloudflare (Turnstile) to keep bots out. It receives your IP address and browser details, not your wedding.",
        "You can make a link without signing up. That makes an account with no email, which only that browser can reach. Clear the browser or sign out and nobody can get back in, so the wedding is deleted with other unused ones. Adding your email in Settings keeps the account.",
        "Your wedding is stored as one document, encrypted at rest and unreadable to other accounts. This is not encryption I cannot undo: I do not read weddings and have no tool for browsing them, but I run the database, so I could. Earlier versions are kept so mistakes can be undone: one for every ten minutes each of you spends changing it and, after a month, one for each day it changed.",
        "An invite link works once, for 14 days. Whoever accepts it first, signed in, joins, whatever their email address, so send it only to the person it is for. An invite you email goes to the address you name. A planner sends a couple's invite themselves; the couple's names, the date and the planner's name and business sit in the part of the link after #, which browsers do not send to us. A planner can add assistants, who can read and edit as the planner does but invite nobody. You can see everyone with access and remove your planner or any assistant. People with the wedding open see each other's email address and current page.",
      ],
    },
    {
      heading: "Your guests and suppliers",
      paragraphs: [
        "What you add about other people is yours to decide. On an account I hold it on your behalf and act only on your instructions: store it, sync it, publish the links you choose and delete it as described here. I do not use it for anything else. I will help you answer anyone who asks what you hold about them.",
        "Dietary needs can reveal health or religion, so write what the kitchen needs ('no nuts') rather than a diagnosis. They are never put in a guest link. A supplier's link carries them only if you tick it, as counts by table, never beside a name.",
        "Household postal addresses are kept with the guest list, so everyone on the wedding can see them, including your planner and their assistants, and they are in your downloads. They are never put in a link you publish or sent to Charis or a connected app as an address.",
      ],
    },
    {
      heading: "About links",
      paragraphs: [
        "Guest, supplier, helper, RSVP and website links are sealed: encrypted with a key in the part of the link after #, which browsers never send to a server. The key is also kept with your wedding on your account so the link can stay up to date, so whoever can read the wedding on the server can read what the link holds. Taking a link down deletes it. A guest's or helper's device keeps a copy so it works without signal. A guest's copy stays sealed, and taking the link down removes it the next time it is opened with signal. A helper's copy cannot be removed once it is on their phone, even after the link stops.",
      ],
    },
    {
      heading: "Guest link",
      paragraphs: [
        "Names and table numbers, plus the room layout if you choose. If you seat a further sitting, such as dinner, also its name, each guest's place in it and, with the room layout, its room. If you choose, also your order of service as printed: parts, music, who leads each, your words, the wedding party's names, the times you picked and your notes to guests. Never email addresses, phone numbers, dietary needs, notes for whoever runs the day, or anyone who declined. There is one live link per wedding and it updates as seats change.",
      ],
    },
    {
      heading: "Supplier link",
      paragraphs: [
        "The supplier's own call sheet: arrival time, their named people, their jobs and parts of the day with times, places and dates, the couple's names, date and venue, any note you write for that supplier, and your planner's name, contacts and logo. Never the guest list or another supplier's details, but anything you type into the running order, a job, a main course or a table label shows as typed, names included.",
        "You can tick extras, all off at first: numbers of guests not declined, yet to reply, marked as children and choosing each main course; diets counted per table without names (one vegan at a small table may still be recognisable); the floor plan without who sits where; and the whole running order. If you tick Table setups, it also shows how your tables are laid, with setup and item names as you typed them.",
        "A supplier can ask Charis about their sheet. Nothing is sent until they ask. Then their question and the words on the sheet go to Groq, on the same terms as a question to Charis, with the couple's names, the supplier's and their people's swapped for codes. The planner's details and the floor plan are left out; any other name typed into a job, a table's label or the running order goes as typed. Neither the question nor the answer is kept on a server.",
        "Pressing Confirm records the date against that link, and your wedding shows it. Removing the supplier deletes the link.",
        "A business you send a link to can keep it in their account. We record which account kept which link, and they can open it until you take the link down.",
        "If you choose to share a supplier's link by their email, we keep that address with the link, and an account signed in with it can open the link until you take it down.",
        "A supplier can publish a card with their business name, work, phone, email, website and needs on the day. Anyone with its link can read it until they remove it or delete their account.",
        "If you press Connect on a venue's page, that venue's account can open the sheet of the numbers you chose to share, until you stop sharing. We record that the two are connected.",
      ],
    },
    {
      heading: "Helper link",
      paragraphs: [
        "A crew member's sheet: the running order, their and their team's jobs and Checklist tasks, anything you linked to a job, boxes and their contents, group photos with names, your crew's phone numbers, the couple's names, date and venue, and your planner's details. Anything attached to a job goes with it, with one line about it, such as a supplier's phone number or a guest's name and table. Attaching a table, chair or area adds the floor plan, without who else sits where. Never dietary needs, guest email addresses, the guest list, money, notes or other checklist tasks.",
        "Ticks are kept on the server unsealed, holding only random ids for the job or photo and the link. Everyone on the wedding and every helper link sees them, and they are deleted when the links run out or with the wedding. The link stops at the end of the day after your wedding date, or when taken down if there is no date. Removing the person deletes it.",
      ],
    },
    {
      heading: "RSVP link",
      paragraphs: [
        "Guests can say whether they are coming (per part of the day if you set parts), give a dietary need or postal address, leave a note, say if they bring a guest and answer your questions. A list of names, if you use one, is in the link. It never carries email addresses, your notes or the seating plan. Anyone with the link can answer for any name on it; there is no guest sign-in and no email.",
        "Answers are sealed on the guest's phone. In the open the server sees only when each was sent, whether it was late, when it was added to your guest list, which link it came through and a random code. The key is kept with your wedding, so whoever can read the wedding on the server can read the answers too, dietary needs included. Your browser opens answers next time you or your partner use Knotwork, adding them at once or after you check, as you choose. An address becomes the household's address.",
        "The guest's browser keeps what they sent (and, if they typed their name, a random code) so they can change it. Anyone using that phone can see it, and clearing browser data removes it. Directions open Google Maps with the venue's name. The last few answers from a guest are kept, and you choose whether the reply-by date refuses late ones or marks them.",
        "An answer is deleted 30 days after it reaches your guest list or 180 days after it was sent, whichever is first; an earlier answer lasts as long as the one replacing it. The link and waiting answers are deleted a little over a day after your wedding date, or with the wedding.",
      ],
    },
    {
      heading: "Wedding website",
      paragraphs: [
        "Nothing is public until you press Publish. It then shows your names, date, venue, the parts of the day you marked, what you typed in the sections showing, a cover photo if added, and your RSVP form if you have one. Who made our day adds the name and type of suppliers you tick, never their phone or email. Anything typed under Who to ask can be read by anyone with the link. It never shows dietary needs, your notes or money.",
        "If you add Find your seat and have a guest link, anyone with the website link can look up a name and table, and see whatever room plan and order of service are on that link. You can hold it back until the wedding day, which is a courtesy, not a lock.",
        "Search engines are asked not to list it. Map, gift list or hotel buttons are ordinary links. The cover photo is shrunk on your device, which removes the place and time stored in it. The published copy goes when you remove the photo or the site; your uploaded original goes with the wedding. The site is deleted a month after your wedding date (the reply form stops with the RSVP link), or stays until you take it down if there is no date.",
      ],
    },
    {
      heading: "Venue pages, quotes and planner pages",
      paragraphs: [
        "These are not sealed: anyone with the address can read them, and so can we. A venue's page shows its name, capacity, tables, empty layouts with labels as typed, any table setups with the names typed on them and their things, and any email and phone it adds. Taking it down or deleting the account deletes it.",
        "A quote link shows the quote, who it is for and the planner's name, contacts and logo. To accept, the client types their name; we keep the name, time and quote as it stood until the planner removes the quote or their account. It is a simple record of a yes, not an e-signature service. A quote nobody has accepted can be withdrawn.",
        "A planner can publish a page with their name, logo, contacts, description, services, photos and reviews they typed in. Enquiries (names, date, venue, contact details and message) go to that planner and are stored until removed, or kept in their client record if they add it.",
      ],
    },
    {
      heading: "Weddings with a planner",
      paragraphs: [
        "A planner's business name, contacts, website, colour and logo show to everyone on their weddings and on those weddings' supplier and helper links, until removed or the account is deleted. A published link picks up changes the next time its own content changes.",
        "A planner's questions and your answers are stored on our servers, seen by everyone on the wedding, and deleted with the question or the wedding. An answer the planner copies into the running order or budget stays there. If a planner asks for your yes to a plan, we keep when they asked, who said yes and when (with the account name if any) and a fingerprint of what you saw, visible to everyone on the wedding and deleted with it.",
        "On a wedding with a planner, the planner can share a file from their records and the couple can add their own: up to 100 of 10 MB each, which everyone on the wedding can open and delete, kept until deleted or the wedding goes. Download links work for an hour for anyone who has them.",
      ],
    },
    {
      heading: "A planner's own records",
      paragraphs: [
        "Only the planner's account can read these: a library of designs, rooms, running orders and checklists (nothing personal goes in it); a supplier address book with contacts, ratings, notes and files (never put on a wedding); client records, including couples who have only enquired, with names, date, contacts, notes, fee, commission, hours, travel and to-dos; quotes and invoices; bank details, terms and a payment link (copied onto new invoices); standard jobs and saved messages. Client files and supplier files share a limit of 100, 10 MB each, with download links that last an hour. Records are kept until the planner removes them or deletes their account, even if a wedding is deleted. Your list of weddings also shows a planner how many guest replies and supplier confirmations have arrived, and which plans someone else changed.",
        "A planner can make a private calendar link. Whoever has it, including their calendar service, sees the names and dates of weddings and enquiries, which fees are due and when (not amounts) and to-dos, until the planner stops it or deletes their account.",
        "Charis gets these records only if the planner asks her about all their weddings. The question then goes to Groq, or the service whose key they added, with each wedding as a code and date, with unconfirmed suppliers and other warnings, and fees and to-dos due within a fortnight or late, with amounts and wording, except anything turned off for her in Settings. The browser first removes every word of the couples' names and anything that looks like an email, phone number, link or postcode; other names are not removed. Nothing is kept on a server. A supplier's email pasted there stays in the browser until the planner sends it from that wedding.",
      ],
    },
    {
      heading: "Charis, the assistant",
      paragraphs: [
        "Nothing is sent until you ask. Then your question, the last few messages and the part of your wedding it needs go to Groq, whose models write the answer. Depending on the question, that can include guests' replies, sides, tables, groups and who to keep apart or together; tables; budget and payments; the running order with places, jobs and who does them; packing boxes; group photos and whether taken; ceremony entrance order; your website's design and words (not the link or address boxes, or Who to ask); your style; checklist and who is doing each task; venue and date; and anything you asked her to remember, which is kept with your wedding.",
        "First, your browser swaps every person (guests, wedding party, crew, suppliers and you two) for a code and puts names back in the answer. The server refuses a question containing an email, phone number, link or postcode. Dietary needs go as categories, never the guest's words. A code is not anonymity: what you typed into labels goes as written, except that names the app knows are swapped for codes; names that are on none of your lists go as typed.",
        "Groq says it keeps nothing by default but may log requests for up to 30 days, in the United States, to fix faults or look into abuse. Our server keeps only what each question cost, as numbers. With your own AI key (Settings), questions go to Groq, Anthropic, OpenAI or another service you name, on its terms and at your cost. The key stays in your browser, passes through our server with each question without being written down, and is removed with your wedding from the device.",
        "A venue asking her, on its venue screen or from an account that is a venue's, sends no wedding. What goes is the question, the last few messages and the venue's published page: its name, the most guests it seats, its tables, and the name of each layout with how many tables and seats it has, not its email address or phone number.",
        "Speaking to her uses your browser's speech recognition, which may send the sound to Google (Chrome) or Apple (Safari). Typing avoids that. Answers are read aloud only by a voice on your device.",
      ],
    },
    {
      heading: "Reading a supplier's quote",
      paragraphs: [
        "You can paste a supplier's email or choose a PDF or photos, and have it filled in as a quote. A PDF is opened on your device and the file itself is not sent. You see exactly what will go, and nothing goes until you press send. From text, your browser removes emails, phone numbers, links, postcodes, sort codes, account numbers and IBANs, and swaps your guests', crew's, suppliers' and your names for stand-ins. It finds them by how they are usually written, so check first. The server refuses text that still holds an email, phone number, link or postcode. Photos and scans go as pictures, with nothing removed.",
        "It goes to Groq, or the service whose key you added, on the same terms as a Charis question, and counts towards the same daily allowance. Our server keeps neither what is sent nor the answer.",
        "With an account you can keep a supplier's quote file. Everyone on the wedding can open and delete it. It stays until deleted or the wedding goes, even if you remove the supplier, and is not in your downloads.",
      ],
    },
    {
      heading: "Messages you send",
      paragraphs: [
        "To send holds messages written by you, Charis or Claude, kept with your wedding and visible to both of you. Nothing goes until one of you presses Send. Recipients are stored by their place in your wedding, not address. A reminder may carry a household's reply link. Text, WhatsApp and email buttons open your own app, on its terms.",
        "If you connect Gmail or Outlook, we can send as you but cannot read your inbox. Your address and an encrypted sending key stay on our server until you disconnect or delete your account. Messages pass through our server to Google or Microsoft, who keep them in your sent mail; we keep no copy. To withdraw permission there too, remove Knotwork in that account's security settings.",
      ],
    },
    {
      heading: "Claude, if you connect it",
      paragraphs: [
        "You can connect Anthropic's Claude from its own app and remove it on your account page at any time, which stops it at once. It can read and change your wedding and draft messages, but not send them. It cannot see or change email addresses, phone numbers or postal address fields, including ones written into notes. What it reads goes to Anthropic under your agreement with them. Its changes show in history as yours.",
      ],
    },
    {
      heading: "Countdown emails, feedback and stories",
      paragraphs: [
        "Countdown emails are off until you turn them on. They go 90, 60, 30, 14 and 7 days before the wedding (turn them on partway and you get the current one once), with counts and next steps, never names or your notes. Resend delivers them, so it handles your address and the message. Every email has a stop link; turning them off or deleting your account removes your choice.",
        "The feedback box keeps your star rating, topic, words, the address of the page and the time, with your account if signed in. Please leave guests out. I keep it until I delete it; deleting your account unlinks it but the words stay, so write to me to remove them.",
        "A blog story you email me stays in my email while we agree it. Nothing is published until you have seen the page and said yes, with only the names you choose. I change or remove it when you ask, and delete unpublished ones.",
      ],
    },
    {
      heading: "Cookies, counting visits and storage",
      paragraphs: [
        "No advertising, tracking pixels or cross-site tracking. The hosted site counts visits with Vercel Web Analytics (page address, referring site, country, browser, system and device) and measures load speed with Vercel Speed Insights. Before an address is sent, link tokens, wedding, quote and invoice ids and everything after ? or # are cut. Nothing from your wedding is in it. No cookie is set for this and nothing is stored on your device; a code that changes daily tells visits apart.",
        "We count how often each venue page and supplier card is opened and used, by day, and nothing about who did.",
        "We also count, by day, how often the app's pages and the example wedding are opened by people not signed in, and whether on a phone; nothing about who.",
        "Cookies are set only when you sign in: a short-lived one during sign-in, then one that keeps you signed in until you sign out. On a shared computer, sign out.",
        "Your browser stores your wedding, images and fonts (IndexedDB) and small settings such as whether you have seen the tour, photo ticks, Charis permissions, front page and feedback prompts, and when a planner last marked their wedding list as seen. Enquiry details and a supplier email waiting for Charis are held in sessionStorage until used or the tab closes. Your wedding also keeps a tally of your own use (time, edits, days and hours, seat moves by internal id) for your Wrapped pictures; it is synced and deleted with the wedding and goes nowhere else.",
        "To limit abuse, your IP address is counted in server memory only, never written down: for Charis questions when signed out (for the day), RSVP answers, website views, feedback, visit counts and postcode lookups (for an hour).",
      ],
    },
    {
      heading: "Error reports",
      paragraphs: [
        "When something breaks, or a save, download or link fails, a report may go to Sentry: which part failed, where in the code and the error's wording. There is no session recording, personal data or console output. Words not on a fixed list of technical words are cut, along with long numbers, button labels and the part of web addresses after #. A name that is also a listed word could get through. It sets no cookies and reads nothing from your device.",
      ],
    },
    {
      heading: "Who handles the data, and where",
      paragraphs: [
        "Vercel hosts the site; Supabase holds the database; 20i (StackMail), a UK email host, delivers sign-in emails; Cloudflare checks that whoever signs in is a person; Groq answers Charis and reads quotes; Resend sends countdown emails; GitHub makes and keeps backups; Sentry receives error reports; Google or Microsoft deliver mail you send if you connect them.",
        "The database is in Ireland, in the EU, which UK law treats as adequate. Apart from 20i, these companies, and Apple for speech, are US companies and may process data in the United States, under the UK–US data bridge or the UK's approved contract terms.",
        "If you look up your venue's postcode, our server sends that postcode to postcodes.io to get its position on the map. Nothing else is sent, and we do not save it.",
      ],
    },
    {
      heading: "How long it is kept, and deleting it",
      paragraphs: [
        `A wedding on an account not written to for ${RETENTION_MONTHS} months is deleted, with its history, files and links. Your email address is kept until you delete your account. Sentry deletes error reports after 90 days. Visit counts are anonymous totals.`,
        "Delete your account, or leave a wedding, on the account page. Weddings nobody else is on are deleted at once with their history, files and links; shared ones stay with the others. Deleting your account also removes your planner records and files. Your browser keeps its copy unless you choose to remove it when signing out, or clear site data.",
        "An encrypted backup of the database and files is made every night on a temporary GitHub machine, test-restored there, encrypted with a key only I hold, kept privately on GitHub and deleted within 30 days. Deleted data is gone from backups within 30 days. If I ever restore one, data deleted since would return: I will put the backup's date here and email everyone who gave an address.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        "Accounts, Charis and quote reading are processed to provide what you asked for. Visit counts, error reports and feedback rest on legitimate interest (knowing what is used, keeping it working and improving it). Blog stories rest on your consent, which you can withdraw.",
        "Under UK GDPR you can access, correct, erase, restrict and move your data, and object to anything based on legitimate interest, which then stops unless there is a compelling reason that outweighs yours. Export backup and the delete buttons (account page) do most of this.",
        `For anything else, write to ${CONTROLLER.email}. You can also complain to the Information Commissioner's Office. The date at the top is when these words last changed.`,
      ],
    },
  ],
};

export const TERMS: Policy = {
  title: "Terms",
  updated: "2026-10-07",
  digest: "b2265ff095a7f41c",
  intro:
    "Short, because there is not much to agree about: this is free software, given as it is, that mostly runs on your own machine.",
  sections: [
    {
      heading: "What this is",
      paragraphs: [
        "A free wedding planning tool, and open source: the application is under the AGPL, and the data format it is built on is under the MIT licence. There is no subscription, no paid tier, and nothing to pay. There never will be — that is the point of it.",
        "An account is optional and also free. It exists to plan on more than one device and to share a wedding with your partner or your planner, not to unlock anything.",
        "It was built for one wedding and then made available to anyone who wants it. It is offered as it is, with no warranty and no promise that it is fit for any particular purpose.",
        "You need to be 18 or over to use it.",
      ],
    },
    {
      heading: "Your guest list is yours",
      paragraphs: [
        "If you put other people's names, dietary requirements or contact details into this tool, you are the one responsible for them. You need your own reason to hold that information, and you should tell those people what you are doing with it if they would not otherwise expect it.",
        "The design helps: it stays on your device unless you choose otherwise, and a guest link deliberately publishes far less than you hold.",
        "When it is on an account, I hold it on your behalf. I act only on your instructions, as these terms and the privacy page set out; keep it confidential and secured as described there; use only the services named there to run it; delete it when you ask or when it expires; and help you answer anyone who asks what you hold about them. If a breach ever affects it, I will tell you without delay.",
      ],
    },
    {
      heading: "What you upload",
      paragraphs: [
        "Fonts and images you add must be yours to use: a font you hold a licence for, a photograph you took or have permission to use.",
        `If you believe something uploaded here infringes your rights, write to ${CONTROLLER.email}. It will be looked at, and taken down if it does.`,
      ],
    },
    {
      heading: "Using the shared backend fairly",
      paragraphs: [
        "Accounts, syncing and guest links run on a small server paid for personally. There are limits — how often a wedding can be created, how large a wedding can get, and how much can be uploaded to one — and they are set generously for planning a wedding and meanly for anything else.",
        "Do not use it as file storage, do not try to work around the limits, and do not attempt to reach a wedding that is not yours — by guessing a guest link, an invite, or anything else.",
      ],
    },
    {
      heading: "It may not always be there",
      paragraphs: [
        "There is no uptime guarantee, no support commitment, and no promise that the hosted service will continue to exist. It may be withdrawn at any time. The source is public and documented for self-hosting precisely so that is survivable.",
        "This is why the export button matters. A backup file is the whole wedding, it opens in any copy of this application, and it does not depend on me at all. Take one.",
      ],
    },
    {
      heading: "Liability",
      paragraphs: [
        "To the extent the law allows, I am not liable for any loss arising from using this — including lost data, a plan that turned out to be wrong, or a service that was unavailable when you needed it.",
        "Nothing here limits liability for death or personal injury caused by negligence, or for fraud, because it cannot.",
      ],
    },
    {
      heading: "Law",
      paragraphs: [
        `These terms are governed by the law of ${CONTROLLER.jurisdiction}, and its courts have exclusive jurisdiction.`,
      ],
    },
  ],
};

export const POLICIES = [PRIVACY, TERMS];

/** The words, in the order they are published. What the digest is taken over. */
export function policyText(policy: Policy): string {
  return [
    policy.title,
    policy.intro,
    ...policy.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
  ].join("\n");
}
