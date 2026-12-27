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
  updated: "2026-12-27",
  digest: "a7e5c61a9462ed2e",
  intro:
    "Knotwork is a wedding planning tool that keeps your wedding in your own browser. This page says exactly what is stored, where, for how long, and what I can and cannot see.",
  sections: [
    {
      heading: "Who is responsible",
      paragraphs: [
        `This is run by ${CONTROLLER.name}, who can be reached at ${CONTROLLER.email}. It is a personal project, not a company.`,
        "For a wedding you create, you decide what goes into it.",
        "It is kept on a server only if you make an account; asking Charis a question sends the part of it the question needs through one, kept nowhere, as described below, and so does asking to have a supplier's quote read. With an account, I hold your wedding in a database — encrypted at rest, walled off from every other account, but readable by whoever runs the server. That is described below, and it does not happen unless you choose it.",
        "Knotwork is for adults planning a wedding. It is not meant for children.",
      ],
    },
    {
      heading: "Why each thing is held",
      paragraphs: [
        "Your account, and the wedding stored on it, are held to provide the service you asked for: planning on more than one device and sharing it with the people you invite.",
        "Counting visits, receiving error reports and keeping the feedback you send are done on the basis of legitimate interest, as described in their own sections below.",
        "A story for the blog is published only with your consent, which you can withdraw at any time.",
      ],
    },
    {
      heading: "The other people in your wedding",
      paragraphs: [
        "The guests, suppliers and wedding party you add are your information about them. On your own device that is entirely your business. On an account I hold it on your behalf and act only on your instructions: storing it, syncing it between the people you invite, publishing the links you choose, and deleting it as this page describes. I do not use it for anything else, and I will help you answer anyone who asks what you hold about them.",
        "Dietary requirements can reveal someone's health or religion, which the law treats as more sensitive. Write what the kitchen needs — 'no nuts', 'vegetarian' — rather than a diagnosis. They are never put in a guest link. A supplier's link carries them only if you tick it for that supplier, and only as counts by table, never beside a name.",
        "You can keep a postal address for each household, to send invitations. It is kept with the guest list, so everyone on the wedding can see it, including your planner and their assistants, and it is in the files you download. It is never put in a link you publish, and it is not sent to Charis or to a connected app as an address.",
      ],
    },
    {
      heading: "Where it is processed",
      paragraphs: [
        "The database behind accounts is in Ireland, inside the EU, which UK law recognises as giving adequate protection.",
        "Supabase, Vercel, GitHub, Sentry, Groq, Google, Apple and Microsoft are US companies. Vercel runs the server every request passes through, and what any of them handles can be processed in the United States. Those transfers rely on the UK–US data bridge for companies certified under it, and on the UK's approved contract terms for any that are not.",
      ],
    },
    {
      heading: "Where your wedding lives",
      paragraphs: [
        "In your browser. Guests, seating, the running order, the crew and the stationery are all stored on the device you are using, in IndexedDB, and nothing is sent anywhere by default.",
        "You can use the whole application without any of it ever reaching a server. Making an account changes that — to plan on more than one device, with your partner, or with your planner — and so does publishing a link for your guests, your suppliers or your helpers, which needs one, or asking Charis a question or to have a quote read, as described below.",
      ],
    },
    {
      heading: "What an account holds, and who can read it",
      paragraphs: [
        "An account exists so you and your partner can plan on separate devices. Making one stores your email address — there is no password, no profile, and no name field. Signing in with your email sends a six-digit code to that address; entering it is what proves it is you. If you choose Continue with Google instead, Google confirms who you are and tells the app your email address, along with the name on that account, which the sign-in service keeps with your account and the app never reads or shows. Google learns that you signed in here; it never sees your wedding. If you add a passkey, your device keeps its private half and unlocks it with your face, fingerprint or screen lock; the sign-in service keeps only the public half, a name for it such as the password manager that holds it, and when it was added and last used. It also keeps when you last looked at the front page and at Charis, for each wedding, so they can say what has changed since.",
        "If you sign up from the venues page, your account notes that it is a venue's, so no wedding is started for it.",
        "You can also make a link without signing up. That makes an account with no email at all: only the browser that made it holds the key to it. Your wedding is stored on it exactly as below. Clear that browser, or sign out, and nobody can reach the account again, so the wedding on it is deleted with the others nobody uses, as described under how long things are kept. Adding your email in Settings keeps the same account and the wedding with it.",
        "Your wedding is then stored in a database as one document, encrypted at rest, with database rules that make it unreadable to any other account. Inviting your partner or your planner makes a link that works once, for 14 days: whoever accepts it first, signed in, joins the wedding, whatever their email address, so send it only to them. An invite you email goes to the address you name. The invite a planner makes for a couple, emailed from the planner's own app or copied, is sent by them, not by Knotwork, and its link also carries the couple's names, the date and what the planner typed as their name and business after a #, so the page can greet them; a browser never sends that part to Knotwork. Your planner can also add their assistants, who can read and edit the wedding as your planner does, and invite nobody. Either of you can see everyone who has access, and remove your planner or any assistant at any time.",
        "Countdown emails are off until you turn them on in Settings. If you do, you get a short email at 90, 60, 30, 14 and 7 days before your wedding date (if you turn it on partway through, you get the one for the step you are in, once, on the next daily run), saying how many things are left and where to start. It carries counts and the names of the next steps, never a name or a note you wrote. Resend delivers it, so your email address and that message pass through Resend. Every email has a one-click link that stops them, and turning them off in Settings or deleting your account removes your choice.",
        "Being straight about it: this is ordinary, well-guarded storage, not encryption I cannot undo. I do not read your wedding and there is no support tool that would let me browse it, but I administer the database, so I could. If that matters more to you than planning across devices does, use the app without an account — it is the default, and nothing leaves your browser unless you ask Charis a question or to have a quote read.",
        "Earlier versions are kept alongside the current one, so a mistake can be recovered rather than being final: one for every ten minutes each of you spends changing it, and past a month, one for each day it changed.",
        "While more than one of you has the wedding open, each change reaches the others as it is saved. What travels to announce it is a version number, not the wedding; each device then fetches the change the way it fetches everything else. The others with it open see your email address and which page you are on — nobody outside the wedding does.",
        "A planner can also keep a library of their own — card designs, rooms, running orders and checklists — to use again for other weddings. It is theirs alone: no other account can see it, and nothing personal goes into it, so no guests, no dates and no suppliers' names or numbers. It stays until they remove it or delete their account.",
        "A planner can also keep an address book of suppliers to use on other weddings: each one’s name, trade, phone number and email, seen only by the planner’s account and kept until they remove it or delete their account. They can add their own rating, notes and files about a supplier, such as a price list or insurance certificate; these are never put on a wedding, and go when the supplier is removed or the account is deleted. Supplier files are kept as client files are: up to 10 MB each, counted towards the same 100, and opened with a link that lasts an hour. A planner can also make a private link for their own calendar app to subscribe to. Whoever has it, including the service that runs that calendar, sees the names and dates of their weddings and enquiries, which fees are due and when (not how much), and their to-dos. It works until the planner stops it or deletes their account. A planner can also keep their own record of each client, including couples who have only enquired: names, a date, how to reach them, private notes, the planner's fee and supplier commission, the hours they spent, the distance and time to the venue, whether they are tidied away, and a to-do list with the day each was ticked and whether it is the couple’s to do. Only the planner's account can read it, apart from what their own calendar link shows, above; the couple and the planner's assistants cannot. It is kept in the same database as weddings until the planner deletes the record or their account, even if the wedding is deleted. Charis is sent none of it unless the planner asks her about all their weddings, from the list of them. Then their question goes to Groq, or to the service whose key they added, with each wedding as a code and date and what the list shows needs them: suppliers who have not confirmed and other warnings from each wedding, and their own fees and to-dos due within a fortnight or late, with amounts and wording; anything from a part of a wedding turned off for her in Settings is left out. Every word of the couples’ names as recorded, and anything that looks like an email address, phone number, link or postcode, are taken out in the browser first; other names, such as a supplier’s or a nickname, are not. Nothing about that question or answer is kept on a server. A supplier’s email pasted there stays in the browser and is put in Charis’s box in the chosen wedding, for the planner to send or not. A planner can attach files to a record, such as a contract, up to 100 files across their records, 10 MB each. Only the planner's account can list them; the download link made for one works for an hour for whoever has it. They are kept with the record until the planner removes the file, the record or their account. A planner can share one of those files with the couple, which moves it to the wedding’s shared files. On a wedding with a planner, the couple can add files there too. Everyone on that wedding, assistants included, can open and delete shared files, up to 100 of 10 MB each, and a download link works for an hour for whoever has it. They are kept until someone on the wedding deletes them or the wedding itself is deleted. A planner can also make quotes and invoices for a client, holding who they are to, what is charged and any notes; only the planner's account can read them, and each is kept until the planner removes it, the client record or their account. A planner can save their bank details, terms and a payment link, which are copied onto new invoices; only their account can read them, and they are kept until the planner changes them or deletes the account. A planner can also write the jobs they do for every couple, to add to each one’s to-do list; only their account can read them, and they are kept until the planner removes them or deletes the account. Your list of weddings also tells a planner how many guest replies and supplier confirmations have arrived, and which plans someone else changed, since they last marked it as seen; that time is kept in their browser. On a planned wedding, the questions a planner asks the couple and the couple's answers are stored on our servers, seen by everyone on that wedding, and deleted when the planner removes the question or the wedding is deleted. A question may offer choices with prices; an answer the planner copies into the running order or the budget stays there, as part of the wedding. A planner can also save messages of their own to reuse; only their account can read them, and they are kept until the planner removes them or deletes the account.",
        "Where a wedding has a planner, they can ask for your yes to the running order or the seating plan; we keep when they asked, who of you said yes and when, with the name on that account if it has one, and a fingerprint of what you saw, visible to everyone on the wedding and deleted with it. A planner can also give their business name, a phone number or email, a website, a colour and a logo. These are shown to everyone on the weddings they plan, and go with each supplier's and helper's link for those weddings. They stay until the planner removes them or deletes their account; a link already published takes new or removed details the next time it is republished: a helper's after the next change to the wedding, a supplier's after the next change to what that supplier sees, so that new details alone never undo their confirmation.",
      ],
    },
    {
      heading: "Charis, the assistant",
      paragraphs: [
        "Charis answers questions about your wedding. Nothing is sent to her until you ask one. When you do, your question, the last few messages of the conversation and the part of your wedding the question needs go to Groq, a US company whose models write her answers, and the answer comes back to you. This is done to provide what you asked for, when you ask.",
        "Before anything leaves your browser, every person in it — your guests, the wedding party, your crew, your suppliers and the two of you — is swapped for a code such as G12, and the names are put back on your device when the answer arrives. Email addresses, phone numbers, web links and postcodes are never sent: the server refuses a question that contains one. Dietary needs go as a category, such as vegan or nut allergy, never in the words a guest wrote.",
        "What does go, depending on the question: each guest's reply, side, table and group, and who you asked to keep apart or together; your tables; your budget and payments; the running order of the day, its places, its jobs, who or which supplier is doing each and what each is linked to, the boxes and what is packed in them, the group photos, who is in each and which have been ticked as taken, and the order people walk in at the ceremony; the design and the words of your wedding website, though not what you type in its boxes for links and addresses, or who to ask; the colours, lettering and layout of your style; your checklist, with who is doing each task; the venue and the date; and anything you asked her to remember, which is kept with your wedding like the rest of it.",
        "Being straight about it: a code is not anonymity. Groq cannot tell who G12 is, but your wedding can. And words you typed into a label — a table's name, a group, a task — are sent as you wrote them, with any name the app knows swapped for a code; a name that is on none of your lists is sent as typed.",
        "Groq's own terms say it keeps nothing from these requests by default, but may log them for up to 30 days, in the United States, to fix a fault or look into abuse. The server in between keeps nothing: your wedding arrives with the question and is gone with the answer. What it records is how much each question cost to answer, as numbers, not words.",
        "If you add your own AI key in Settings, under Charis, the same question goes to the service you chose instead of Groq — Groq, Anthropic, OpenAI or another you name — under that service's terms, and it bills you. The key is kept only in your browser. It travels with each question to the server, which uses it for that question alone and never writes it down. Removing your wedding from this device removes the key too.",
        "To keep the free demo fair, the questions of someone who is not signed in are counted against their IP address, in the server's memory, for the day. It is not written down anywhere, and it is forgotten when the server restarts.",
        "A venue asking her, on its venue screen or from an account that is a venue's, sends no wedding. What goes is the question, the last few messages and the venue's published page: its name, the most guests it seats, its tables, and the name of each layout with how many tables and seats it has, not its email address or phone number.",
        "Speaking to her uses your browser's own speech recognition, which may send the sound to the browser's maker to turn it into words — Google, in Chrome; Apple, in Safari. Typing avoids that. Her answers are read aloud only by a voice on your own device.",
      ],
    },
      {
      heading: "Reading a supplier's quote",
      paragraphs: [
        "You can paste a supplier's email, or choose a PDF or photos of their quote, and have it filled in as a quote. A PDF is opened on your device and the file is not sent to be read. Before anything goes you are shown exactly what will go, and nothing goes until you press send.",
        "From an email or a typed PDF, email addresses, phone numbers, web links, postcodes, sort codes, account numbers and IBANs are taken out in your browser, and the names on your guest list, crew and suppliers, and your own, are swapped for stand-ins. They are found by how they are usually written, so look before you send. The server refuses text that still holds an email address, phone number, link or postcode. A photo or a scanned page goes as a picture, so nothing written on it can be taken out.",
        "What is left goes to Groq, or to the service whose key you added, on the same terms as a question to Charis, described above; on the shared service it counts towards the same daily allowance. Neither what is sent nor the answer is kept on a server; the quote it fills in is part of your wedding.",
        "With an account, you can keep a supplier's quote file with them. It is stored on our servers, and everyone on the wedding can open and delete it, including your planner and their assistants. It is kept until one of you deletes it or the wedding is deleted: removing the supplier does not delete it. It is not in the files you download.",
      ],
    },
    {
      heading: "Messages you send",
      paragraphs: [
        "To send holds messages written for you — by you, by Charis, or by Claude if you connect it — until you send them. It is kept with your wedding, so both of you see it. A message in it names who it is for by their place in your wedding, never by address: the address is looked up on your device when you press Send. A reminder to guests who have not replied may carry their household’s reply link. Nothing in it is sent until one of you presses Send.",
        "Sending by text, WhatsApp or your phone's own email opens that app with the message filled in; Knotwork sends nothing itself, and those apps' own terms apply.",
        "If you connect Gmail or Outlook, Knotwork asks Google or Microsoft for permission to send email as you, and nothing else: it cannot read your inbox. It keeps your address and a key that lets it send, encrypted, on its own server, until you disconnect or delete your account. When you press Send, the message and the address it goes to pass through the server to Google or Microsoft, who deliver it and keep it in your sent mail. The server keeps no copy. Disconnecting stops Knotwork using the key; to withdraw the permission at Google or Microsoft as well, remove Knotwork in your account's security settings there.",
      ],
    },
    {
      heading: "Claude, if you connect it",
      paragraphs: [
        "You can let Claude, Anthropic's assistant, into your wedding from Claude's own app. You sign in to Knotwork and approve it on a page that says what it may do; you can remove it on your account page at any time, and it stops at once.",
        "Once connected, Claude can read your wedding, change it, and put messages in To send. It cannot send anything: one of you presses Send. It never sees email addresses or phone numbers, in their own fields or written into notes, nor a guest's postal address field, and it cannot change them.",
        "What Claude reads passes from Knotwork to Anthropic, under your agreement with Anthropic, not this policy. A change Claude saves shows in your wedding's history as yours.",
      ],
    },
    {
      heading: "What a guest link contains",
      paragraphs: [
        "Deliberately less than the wedding does. A published link carries names and table numbers, and optionally the shape of the room. If you choose, it also carries your order of service as your printed booklet has it: its parts and music, who leads each, the words you chose to print, the wedding party's names, the times of the parts of the day you picked, and your own notes to the guests. It does not carry email addresses, phone numbers, dietary requirements, notes for whoever runs the day, or anybody who has declined.",
        "It is encrypted under a key that travels in the link's own fragment — the part after the # — which browsers never send to a server. What the server hands out is sealed; without the whole link, it cannot be read.",
        "The key is also kept with your wedding on your account, so whichever of you changes the seating can keep the link current. That makes it exactly as readable to whoever runs the server as the wedding itself — which already holds everything the link does, and more.",
        "There is only ever one live link per wedding, and it updates itself as seats change, so a link you have already given out stays correct. Taking it down deletes it outright.",
        "Once opened, a guest's browser keeps a copy, still sealed, so it works with no signal at the venue. Taking the link down removes that copy the next time it is opened with signal, but cannot reach a phone that stays offline.",
      ],
    },
    {
      heading: "What a supplier's link contains",
      paragraphs: [
        "Each supplier can be given a link to their own call sheet: when to arrive, which of their people are named, their jobs with the times, places and dates, and the parts of the day they are in, with times and places, shown on the page and ready to add to their calendar — with the couple's names, the date and the venue, and your planner's name, contact details and logo if they have added them. It never carries the guest list, and nothing of any other supplier's; but what you type into the running order, a job, a main course or a table's label is shown as you typed it, names included. For each supplier you can also tick extras, all off to begin with: how many guests on your list have not said no, how many of those have yet to reply, how many are ticked as children and how many chose each main course; how many of each diet sit at each table, with no names, though one vegan at a small table may still be recognisable to someone who knows your guests; the floor plan, with its tables, their labels and the labelled areas, never who sits where; and the whole running order, with its times and places.",
        "It is sealed the same way as the guest link, under a key in the link's fragment that is also kept with your wedding, and it updates itself as what it shows changes.",
        "A supplier can ask Charis about their sheet. Nothing is sent until they ask. Then their question and the words on the sheet go to Groq, on the same terms as a question to Charis, with the couple's names, the supplier's and their people's swapped for codes. The planner's details and the floor plan are left out; any other name typed into a job, a table's label or the running order goes as typed. Neither the question nor the answer is kept on a server.",
        "Its Confirm button records something. Pressing it records when, against that link and nothing else, and that date shows on your wedding as the day they confirmed. Taking the link down deletes it outright, and it goes by itself if that supplier is removed from your wedding.",
      ],
    },
    {
      heading: "What a venue's page contains",
      paragraphs: [
        "A venue with an account can publish one page for couples: its name, the most guests it seats, the tables it has and layouts it suggests, each a floor plan with every chair empty. It carries no guest list and nobody is in a chair; the names typed on its tables and areas are published as typed.",
        "A venue may add an email address and phone number to its page. Like the rest of the page, anyone with the link can see them.",
        "It is public to anyone with its link, so it is not sealed: we can read it, as anyone with the link can. Taking it down, or deleting the account, deletes it.",
      ],
    },
    {
      heading: "What a quote's link contains",
      paragraphs: [
        "A planner can send a client a link to one quote. It shows the quote as written, including who it is addressed to, with the planner's name, contact details and logo. It is not sealed: anyone holding the link can read it.",
        "To accept, the client types their name. We keep that name, the time and the quote as it then stood, for the planner, until they remove the quote or their account. It is a simple record of a yes, not a specialist e-signature service. A link nobody has accepted can be withdrawn.",
      ],
    },
    {
      heading: "A planner's public page",
      paragraphs: [
        "A planner can publish a page at an address they choose, showing their name, logo, contact details, what they wrote about themselves and what they offer, reviews they typed in, and photos they added. Anyone can see it while it is switched on.",
        "What a couple types into its enquiry form (names, date, venue, how to reach them and a message) is sent to that planner and stored on our servers until the planner removes it. A planner who adds it to their list keeps it in their own record of that client.",
      ],
    },
    {
      heading: "What a helper's link contains",
      paragraphs: [
        "Each person in your crew can be given a link to their own sheet for the day: the running order with its times and places, their jobs and their team's, including any Checklist tasks you have given to them or their team and anything you have linked a job to, the boxes and what is in each, the group photos with the names of the people in each, and the phone numbers you have entered for your crew — with the couple's names, the date and the venue.",
        "It never contains anyone's dietary needs, which can be medical, nor any guest's email address, nor the guest list, money, notes or any other checklist task. Whatever you attach to one of their jobs goes with it: its name and one line about it, such as a box's contents, a supplier's phone number, or a guest's name and table. If you attach a table, a guest's chair or an area of the room, it also carries the floor plan: the tables, their labels and the labelled areas, and never who sits where beyond the guests you attached. The only other guests' names in it are those in the group photos.",
        "It is sealed the same way as the guest link, under a key in the link's fragment that is also kept with your wedding, and it updates itself as the day changes. If your wedding has a date, the link stops working at the end of the day after it, everywhere in the world; without a date it works until it is taken down. Taking it down deletes it outright, and it goes by itself if that person is removed from your crew.",
        "Where the wedding has a planner who has added their business name, contact details, colour and logo, the sheet carries those too.",
        "Once opened, a copy is kept on the helper's phone so it works without signal at the venue. Taking the link down, or its running out, stops it opening again from the link, but cannot remove a copy already on their phone.",
        "A helper can tick their jobs and the group photos done from the link. A tick is kept on the server, not sealed, but it holds only a random id for the job or photo and which helper's link ticked it: never its name or anything else. Every helper's link and everyone on the wedding see the ticks. They are deleted when the links run out, or with the wedding.",
      ],
    },
    {
      heading: "What an RSVP link contains",
      paragraphs: [
        "An RSVP link lets your guests tell you whether they are coming. You choose what it asks: whether each person is coming (to each part of the day, if you set parts), a dietary need, their postal address if you ask for it (which then becomes the address of their household on your guest list), a note to you, whether they bring a guest, and the answers to any questions you add yourself. If you use a list of names, the link carries the names of the guests it is for, so each can find themselves. It never carries anyone's email address, your notes, or the seating plan.",
        "What a guest sends is sealed in their browser, under the key in the link's fragment, before it leaves their phone. The server keeps it sealed, and what it can see in the open is only when it was sent, whether it was late, when it was added to your guest list, which of your links it came through, and a random-looking code that tells one guest's answers from another's without saying who they are. The key is also kept with your wedding, as for the other links, so your own devices can open the answers: anyone who can read your wedding on the server can read them too. Your own browser opens it and puts it in your guest list when you or your partner next open Knotwork, either straight away or after you have checked it, as you choose. A dietary need can be medical, and is sealed like everything else.",
        "Anyone who has the link can answer for any name on it. There is no sign-in for guests, and no email is sent to a guest or to you. If a guest types their name instead of picking it from a list, a random code is kept in their browser's localStorage so a second answer from the same phone replaces the first; clearing the browser's data removes it. What a guest sent is also kept in their browser's localStorage, so opening the link again shows it and they can change it: anyone using that phone and link can see it, and clearing the browser's data removes it. After a yes, a guest can tap for directions, which opens Google Maps with the venue's name, or save the day to their own calendar. A guest's later answer replaces their earlier one, and the last few are kept so you can see what changed. A link can have a reply-by date, after which it refuses answers or accepts them marked as late, as you choose.",
        "An answer is deleted from the server 30 days after it has been added to your guest list, and in every case 180 days after it was sent, whichever comes first. If someone answers again, their earlier answer is kept with the new one and goes when the new one does. Every link, and every answer still waiting, is also deleted when the link runs out, a little over a day after your wedding date, or with the wedding. Taking a link down stops it at once.",
        "To stop a leaked link being used to flood you, each link accepts a limited number of answers a minute and in all, and answers are counted against the sender's IP address, in the server's memory, for an hour. It is not written down anywhere, and it is forgotten when the server restarts.",
      ],
    },
    {
      heading: "What your wedding website contains",
      paragraphs: [
        "You can publish a website for your guests. Nothing of it can be opened by anyone outside your wedding until you press Publish. It then carries your names, the date and the venue, the parts of the day you marked for your order of the day with their times and places, the words and links you typed into the sections that are showing, a cover photo if you add one, your reply form if you have an RSVP link, and a seat finder if you add Find your seat and have a guest link. If you add Who made our day, the website also carries the name and type of each supplier you tick. Never their phone number or email. Anything you type under Who to ask, such as a phone number, can be read by everyone with the link. It never carries your guests' dietary needs, your notes or your money. The reply form holds what an RSVP link holds, and the seat finder what a guest link holds, both described above: once you add Find your seat and have a guest link, anyone with the website link can look up a name and its table, and see the room plan and order of service if you put them on that link. You can have the seat finder open only on the wedding day: the page then holds it back until that date, which is a courtesy and not a lock. It is not on a website until you add it.",
        "It is sealed the same way as the guest link, under a key in the link's fragment that is also kept with your wedding, and it updates itself as you change it. Only somebody with the whole link can open it, and search engines are asked not to list it. A button on it that goes to a map, a gift list or a hotel is an ordinary link: that site learns of a guest only if they press it.",
        "As with a guest link, a guest's browser keeps a sealed copy of the website and its cover photo once opened, so it works with no signal.",
        "The cover photo is made smaller on your device before it is kept, which also removes the place and time a phone stores inside a picture. It is kept with your wedding's uploaded files, and a sealed copy is published with the website. Taking the photo off, or taking the website down, deletes the published copy; the one with your uploaded files goes with the wedding.",
        "If your wedding has a date, the website closes one month after it and the published copy is deleted, although its reply form stops with the RSVP link, a little over a day after. Without a date it stays until you take it down. Taking it down deletes it outright and stops every copy of the link. To stop the links being guessed, reads are counted against the reader's IP address, in the server's memory, for an hour, and written down nowhere.",
      ],
    },
    {
      heading: "How long it is kept",
      paragraphs: [
        `A wedding on an account that is not written to for ${RETENTION_MONTHS} months is deleted automatically, along with its history, its uploaded files, its guest link, its website and its suppliers', helpers' and RSVP links. That is long enough to cover an engagement, the wedding, and a year of still wanting the seating plan.`,
        "A copy of the account database and uploaded files is taken every night, in case something goes badly wrong. It is made on a GitHub machine that is thrown away afterwards, checked by restoring it there, and encrypted before it is stored, with a key only I hold. Copies are kept privately on GitHub and deleted within 30 days. So whatever this page says is deleted goes from Knotwork then, and is gone from the backups within 30 days of that. If I ever have to restore a copy, anything deleted after it was taken would come back: I will put the date of that copy on this page and email it to everyone who has given an address, so it can be deleted again.",
        "Your account itself — just your email address — is kept until you delete it, because it is what lets you back in. Error reports are deleted by Sentry after 90 days. Visit counts are totals that identify nobody.",
      ],
    },
    {
      heading: "Deleting it yourself",
      paragraphs: [
        "Deleting your account is on the account page — signing in is what proves it is yours. It takes you off every wedding you are on, and deletes each one nobody else is still on, with its history, its files, its guest link, its website and its suppliers', helpers' and RSVP links, immediately. A wedding someone else is on stays with them, because it is their wedding too.",
        "Leaving one wedding works the same way, for that wedding alone. Deleting your account also deletes your library, your client records and their files, if you kept any.",
        "Your own browser keeps its copy unless you choose otherwise, because withdrawing from a server is not the same as wanting to lose your seating plan. Signing out asks whether to remove it from the device; clearing this site's data in your browser removes it too.",
      ],
    },
    {
      heading: "Cookies, tracking and counting visits",
      paragraphs: [
        "No advertising, no tracking pixels, and nothing that follows you from one website to another.",
        "On the hosted site — this one, not a copy somebody runs elsewhere — visits to each page are counted with Vercel Web Analytics, the host's own counter. For each page it records the page's address, the site the visit came from, the country, and the kind of browser, system and device. Before an address is sent, anything in it that is not simply the page is cut out: the token in a guest link, a supplier's, a venue's, a helper's, an RSVP or a website link, or an invitation, the id of a wedding, or of a quote or invoice, and everything after a ? or a #. Nothing from your wedding is in it — no guest, no name, no table.",
        "The hosted site also sends the page's address to Vercel Speed Insights, to measure how quickly pages load. That address is cut the same way first.",
        "It sets no cookie and stores nothing on your device. It tells one visit from another by a code worked out from the request, which changes every day, so a visit cannot be linked to one on another day or on another website. It is done on the basis of legitimate interest: knowing which parts of the site are used.",
        "Cookies are set only once you start to sign in. While a sign-in is under way, a short-lived one proves the request came from this browser; after it, one holds your session, which is what keeps you signed in between visits. Neither is used to track you and there is nothing to opt into, because without signing in no cookie is set at all.",
        "The browser storage that is used holds what you came here to work on: IndexedDB keeps your wedding and the images and fonts you add to it, and localStorage keeps whether you have seen the introductory tour, which group photographs you have ticked off as taken, how much you let Charis do and see, when the feedback box last opened by itself, and whether you have told the front page you are not a wedding planner. When a planner starts a client's wedding from an enquiry, sessionStorage holds the couple's names and date until the wedding is opened, or the tab is closed; a supplier's email pasted there for Charis is held the same way until her box shows it. Nothing about you is stored for any other purpose.",
        "Your wedding also keeps a small tally of how you used Knotwork, to draw your own Wrapped pictures: minutes spent in each tool while you were active, how many edits and undos you made, which days and hours you worked, and how many times a seated guest changed table (against the guest's internal id, never a name). It is part of the wedding, so it is stored, synced and deleted exactly as the wedding is, goes nowhere else, and is left out of a template. It is not kept for the example wedding.",
      ],
    },
    {
      heading: "Error reporting",
      paragraphs: [
        "When something breaks, or a save, a download or a link fails, a diagnostic report may be sent to Sentry, an error-monitoring service, so the fault can be found and fixed. Sentry is one of six services that run the hosted site: Vercel hosts it and counts visits, as above; Supabase holds the database behind accounts and sends the sign-in emails; Groq writes Charis's answers and reads quotes, as above; Resend delivers countdown emails, only if you turn them on; GitHub makes and keeps the encrypted nightly backup, as above; and Sentry receives these reports. If you connect Gmail or Outlook, Google or Microsoft delivers the email you send, as above.",
        "It is configured narrowly and on purpose. No session recording, no personal data, and no console output — the tools log parts of the document while they work, and that is the guest list. A report says which part of Knotwork failed, where in its code and what the error said, and a refused save is reported by the kind of problem only. Before the wording of an error is sent, every word that is not on a fixed list of technical words is cut out of it, along with long numbers, so that names, addresses and keys in links do not go with it. A name that is also one of those words could get through. The labels of the buttons you pressed are left out, because they can hold a guest's name. Web addresses have their fragment removed before anything is sent, so the key in a guest link can never reach it.",
        "This is done on the basis of legitimate interest: keeping the application working. It sets no cookies and reads nothing from your device.",
      ],
    },
    {
      heading: "Staying signed in",
      paragraphs: [
        "Signing in keeps a session in this browser until you sign out, so you are not asked for a link on every visit.",
        "The practical consequence is worth stating: on a shared or borrowed computer, signing out matters. Anyone using that browser afterwards can reach the wedding.",
      ],
    },
    {
      heading: "Feedback you send",
      paragraphs: [
        "The feedback box keeps your star rating, what you say it is about, anything you type, the address of the page you were on and when you sent it, in the database behind accounts. You do not need an account to use it; if you are signed in, what you send is stored with your account. To stop the box being flooded, messages are counted against your IP address, in the server's memory, for an hour.",
        "I read it to fix and improve Knotwork, so please leave your guests out of it. I keep it until I delete it. Deleting your account removes its link to you, but the words stay: write to me if you want them gone.",
      ],
    },
    {
      heading: "Stories for the blog",
      paragraphs: [
        "If you email your wedding story for the blog, it is read by me and kept in my email while we agree what is published. Nothing goes up until you have seen the page and said yes, it carries only the names you choose, and it is changed or taken down whenever you ask. A story that is not published is deleted.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        "Under UK GDPR you have rights of access, correction, erasure, restriction and portability. Most of them are already buttons rather than requests: 'Export backup' gives you the entire wedding as one file, 'Download my wedding' on the account page does the same from the server copy, and the delete buttons above remove it.",
        "You also have the right to object. Where something here is done on the basis of legitimate interest — counting visits, receiving error reports and keeping feedback — you can object to it, and it stops unless there is a compelling reason that outweighs yours.",
        `For anything else, or if you think something here is wrong, write to ${CONTROLLER.email}. You can also complain to the Information Commissioner's Office.`,
      ],
    },
    {
      heading: "Changes",
      paragraphs: [
        "The date at the top of this page is the date these words last changed, and it is kept honest by a test that fails if the text moves without it.",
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
