# Changelog

What changed for couples, newest first. One plain-English line per change, written like a commit message ("Clocks nobody set stay unset, everywhere").

Versions are for the suite (`suite/package.json`, shown in the footer): patch for a fix, minor for something new a couple can use. The contract in `src/` has its own npm version.

## Unreleased

- With Tables added, a supplier or venue link can show how your tables are laid. Tick it per supplier; it is off until you do.
- Seating someone at a table with numbered chairs no longer moves everyone else to other chairs.
- With Tables added, a setup taken from a venue says when the venue has changed theirs, and you choose whether to take it.
- A venue page can show how the venue lays its tables and who brings what, and a couple with Tables can take a setup as their own.
- A tab left open on an older version no longer overwrites something newer that another device added.
- With Tables added, name cards, menus and table cards are drawn at the size Stationery prints them, and a menu can be put at each place.
- With Tables added, tablecloths and napkins start in your colours from Our style, and you can choose a tablecloth colour.
- With Tables added, a job can point at a table setup, so a helper’s page says how each table is laid, and Delegation offers a “Set the tables” job.
- Lunch and dinner can be seated separately: "Add a sitting" in Seating copies the room, and the guest finder draws each room, and cards, seating boards and supplier sheets can show each sitting.
- With Tables added, Boxes can make a box of what you are bringing to the tables, counted across every table.
- Couples and planners can write a note for one supplier, shown on that supplier's sheet only.
- The Privacy page now says we record whether an account is a venue's, a supplier's or a planner's.
- Dragging a table, or changing its seats per side, no longer leaves a guest holding an old seat number that stopped the next change saving.
- A turned table keeps its chairs on the right sides when you drag another table past it.
- The app no longer stays on loading in a browser that had a last change waiting to be saved.
- A venue page now shows the doors and openings drawn in Seating, and Seating adds a dance floor, bar or DJ booth in one press.
- Every venue page now has a way to make your own, and a room drawn in Seating goes on your venue page in one press.
- Seating can write the email asking your venue for their tables, and a shared supplier sheet tells a venue it can make its own page.
- Signing out with no connection now removes nothing and says you are still signed in.
- A font or picture your account does not take while syncing is now shown as "Not synced", and sent again.
- A save or a guest or supplier link that does not get through is sent again a minute later, without waiting for your next change.

## 0.93.0

- Type your venue's UK postcode in Timeline and it fills in the latitude and longitude for sunset and golden hour.

## 0.92.2

- "Explore the example wedding" is now on your empty pages too, not only the front page, and keeps a copy of anything it replaces.

## 0.92.1

- A wedding website still opens for a guest whose browser holds an older copy of the page than the couple's, leaving out only a section it cannot draw.

## 0.92.0

- A print-shop PDF now carries the card's background and colour bands past the cut, so a slightly off trim does not leave a white edge round them, and you can copy an order note to send with it.

## 0.91.0

- Importing a guest list now shows the first rows before anything changes, reads more column names (Bridebook, Party, Table, Child), seats people from a Table column and flags names that appear twice.

## 0.90.0

- Free seating plan templates to print: a round table plan, a table by table list and a guest list.

## 0.89.0

- When a page you use is redesigned, a note on it says so and asks what you think.

## 0.88.2

- Guests is a short list: tap a name for everything about them, find who has not replied or has no table with one button, and choose your own columns.

## 0.88.1

- Planners see their weddings sooner: the six settings are under Your settings, Ask Charis opens when wanted, and an empty library says what to do first.

## 0.88.0

- A partner can have more than one mum or dad: name each in Who's who, for group shots and the ceremony.

## 0.87.1

- Boxes and Group shots open on the first box or shot, so the page starts with something to do.

## 0.87.0

- Choose your own currency in Settings; Money, the Bar and Charis follow it. Pounds until you do.

## 0.86.4

- On a phone Delegation shows the parts of the day that have jobs, with a button for the whole day.

## 0.86.3

- The Checklist is one line a task; open one to change its date, who is on it, or what and where.

## 0.86.2

- A guest who names more than one food need now has every one counted and shown, not only the first.

## 0.86.1

- On a phone the Timeline and Seating are short lists: open a moment or a table to change it.

## 0.86.0

- The example wedding links to a made-up venue, planner and caterer, so you can see what each of them shows and is sent.
- Invite people to the evening only: tick who is asked to what on each guest, or many at once. Chairs and meal counts leave out anyone who is not eating.
- A guest seat link that could not be read when the app opened is tried again after your next change, and says what went wrong.
- On a phone the Charis button shows the whole mark instead of cutting off its right and bottom edges.
- Inside the tools, the footer is one short row, so a phone screen ends where your work does.
- The front page shows where things stand straight after your next step, two across on a phone; invites, style and links sit under Set up and share.
- On a phone the Bar starts with what to buy; the figures open with Change, and each drink opens for its price.
- On a phone, Money shows each supplier on one line with what is owed and when; open it to change it or mark it paid.

## 0.85.0

- A supplier link you take down stays down, even if your partner’s device was just updating it.
- Venues and suppliers can see how often their page or card was opened and used in the last 30 days, never by whom.
- A couple can press Connect on a venue's page, and the venue has their wedding under its bookings, with no link to send.
- Knotwork has a new address, knotwork.frusher.co.uk. Old links take you there; if your browser holds a wedding, the old address stays and helps you bring it across.
- The Privacy Policy now names the email host that delivers sign-in codes.
- Suppliers can make a card with their details and what they need on the day, and couples add it to their wedding in one tap.
- A couple can name a supplier's email, and the wedding is waiting under Your bookings when the supplier signs in with it.
- With two of your weddings open in several tabs, an older tab can no longer put back a wedding you left, or save over newer changes.
- Settings has one button to save your whole wedding as a file, “Export backup”, next to the one that restores it.
- A supplier's name and phone number are set once, on their card in Delegation. The Timeline and its printed sheets show what the card says.
- For planners, the button that opens a client's private notes, fee and to-dos is called “Client record” everywhere on Your weddings.
- After you sign out and remove your wedding from a shared computer, the page being left can no longer save it there again.
- On a slow phone, a change made just before you reload or close Knotwork is there when you come back.
- “Export backup” and “Export as a template” wait until your wedding has opened, so a quick press can no longer save an empty file.
- Using a venue’s layout or checking your plan against it says whose wedding it is for, so a planner cannot change the wrong one unknowingly.
- When something you typed is refused, such as an enquiry with no phone or email, the message no longer starts with a word from our code.
- Using a venue’s layout can fill in your venue’s name too, so you do not have to type it.
- The front page asks you to invite your partner once, not twice, and “Not now” puts it away.
- The link that lets guests find their seat is made in Settings under Links, beside the list of all your links.
- With your wedding open in two tabs, changing one guest just as the other tab saves another keeps both.
- If your copy of a wedding you left can't be removed from this device, you can try again there and then.
- Charis knows she is helping a venue: she reads your venue page and no longer talks to you as if you were getting married.
- Suppliers can ask Charis about the sheet they were sent, such as what time to arrive.
- A supplier can keep the wedding you sent them in an account of their own, and find it under Your bookings.

## 0.84.0

- The Privacy Policy says the same things in about half the words.
- If Charis cannot do something or gets it wrong, tell us from under her answer.
- Signing in, or starting without an account, can check that you are a person, to keep bots out. The Privacy Policy says so.
- A supplier's arrival time is set on their card in Delegation, next to their name, phone and link. It works for suppliers you added yourself too, and the Timeline shows it.
- Venues can print a small card for show-rounds that opens their page.

## 0.83.0

- Venues have a screen of their own, “Your venue”, moved out of the Library.
- A venue can put an email and phone number on its page.
- A venue that has not published yet is no longer given a wedding when it signs in again.
- A planner's own things, such as suppliers, messages and their page, are together at the top of Your weddings.

## 0.82.0

- Thank your suppliers by name on your wedding website: tick who to list under Who made our day.

## 0.81.2

- A guest you delete by mistake can be got back from Saved versions, even if you deleted them moments after another change.
- A planner you remove while they have your wedding open is taken off it straight away, and no longer sees who else is there.
- Removing your planner also removes the assistants they brought in.
- With two of your weddings open in two tabs, one can no longer be saved over the other.

## 0.81.1

- A planner or assistant you remove no longer has your guest list on their screen, even if yours was their only wedding.
- A change made just before you close Knotwork, or as soon as you open it, now reaches your suppliers' and helpers' links. So does removing someone.
- When a supplier confirms, it counts for the plan they were looking at. If it has changed since, they are shown the new one first.
- “Use this layout” waits until your wedding has opened, so you always see how many guests it unseats.
- Seating on a phone shows when your plan needs more than your venue has.
- A venue page with only a guest limit lets a couple check their numbers.
- A venue sees when a layout uses more tables than it says it has, and which box is wrong when a page can't be published.
- A venue publishing from an old window is told the page has changed, instead of undoing the change.
- Couples see the pillars a venue has drawn, and an old link to a layout never offers a different one.
- A planner's weekly update and thank-you go to the couple's own address when they have joined.
- Your planner page keeps what you type while it opens, and a long link in an enquiry no longer stretches the page.
- The planners' page no longer says visits from your link are counted as yours. They never were.
- Changes that had not reached your account come back if someone else signs in on your device and you then sign in again.
- If you delete your account, the wedding on your device stays yours to open.
- Opening Knotwork with a poor signal never takes down a supplier's or helper's link your partner has just made.
- A supplier keeps their sheet on the screen when the latest version can't be fetched.
- Something you add while your wedding is still opening is added to it, instead of asking you to choose between two weddings.

## 0.81.0

- Venues and planners can download Knotwork badges and buttons for their own website.

## 0.80.0

- A venue signing up is no longer asked for a couple's names, and can find its page again from the menu.
- A venue can hide its page and show it again on the same link.
- On a venue's page, “Check my plan” now comes before the layouts, and is offered even when there are layouts.

## 0.79.0

- Keep a supplier's quote file with them: add it from their quote, and open or delete it on the Money page.

## 0.78.0

- Photograph a supplier's quote, or add a scanned PDF, and it fills in the quote for you to check.

## 0.77.1

- If the couple change a priced choice after it went into the budget, the planner is told the old one is still a supplier.
- Answering a question the planner has removed now says so, and takes it off the page.
- Removing a supplier or helper who has been sent a link asks first, because the link stops working.
- Seating warns when more people are coming than the venue seats. Use the venue's page again to switch this on for a wedding that already did.
- When two people change a guest's food needs, you see one line to choose between, not two.

## 0.77.0

- New pages for couples, venues and suppliers, showing what Knotwork does for each of them.
- The faint labels in Charis's panel, such as “Ask” and the privacy line, are easier to read.

## 0.76.1

- "Use this quote" fits a phone screen when the supplier has a long name.

## 0.76.0

- Paste a supplier's email, or add a typed PDF, and it fills in the quote for you to check. You see exactly what is sent first.

## 0.75.0

- "Use this quote" puts a quote's cost, deposit and balance date into Money, with a Checklist job and a supplier note if you want them.

## 0.74.0

- Type a supplier's quote into Money to see what you would really pay, and set quotes side by side.

## 0.73.2

- If a save on your device fails, closing the tab now asks before the change is lost.

## 0.73.1

- Changing something in Delegation no longer wipes your budget split or unticks errands on the Checklist.

## 0.73.0

- You can tick a guest as a child, and a supplier who gets your guest numbers sees how many are coming.

## 0.72.1

- A new client's wedding no longer sometimes opens without what you picked from your library.

## 0.72.0

- A venue's link can put its layout into your wedding, and Seating warns you if your plan needs more tables than the venue has.

## 0.71.0

- A venue can publish a page of its tables and suggested layouts, and send couples the link. It is made from the Library page.

## 0.70.0

- A supplier's link can also show how many of each diet sit at each table, and the room plan. Neither names a guest, and both start off.

## 0.69.0

- A supplier's link can also show how many guests are coming and their main courses, and the whole running order. You tick it for each supplier; both start off.

## 0.68.0

- Your reply link can ask guests for their postal address. Turn it on where you set the link up, and each answer fills in that household's address.

## 0.67.0

- Postal addresses now show beside thank-yous, can be searched for by street or postcode, and What is left says which households still need one.

## 0.66.1

- When Claude or ChatGPT marks a guest as not coming, their seat is now freed.

## 0.66.0

- Stationery prints address labels for your invitations: one for each household with an address, on common Avery sheets, starting part way down a used one.

## 0.65.0

- You can keep a postal address for each household on the Guests page, bring addresses in from a spreadsheet, and take them out in the download.

## 0.64.2

- The "Not synced" warning now clears itself once your account can be reached again.

## 0.64.1

- "Sign out and remove it" now says when changes haven't reached your account, and offers a backup first.
- "Restore from file" now asks before replacing your wedding, and keeps a copy of the one it replaced.

## 0.64.0

- Removing someone from a wedding now offers to make new private links, so the ones they saw stop working.
- Opening an invite link while signed in now asks before you join.
- Once one of you has joined, your planner no longer invites the other: you do.
- Before you let an app use your account, you now see the web address it will send you to.

## 0.63.4

- A shared link to any Knotwork page now shows that page's own name and description, and the planner's own screens and invitations are kept out of search results.
- The front page and the planner page have new titles in search results, naming the seating chart and software for planners.
- The footer links to the seating chart maker, and the table, timeline and family photo calculators link to their guides.

## 0.63.3

- Guests using a screen reader now hear when their name or table is found and when their answer or confirmation is in, and replying no longer loses their place.
- Name boxes can be filled in by the phone, and a few small links and labels are easier to tap.
- The pages guests, helpers and suppliers open have larger text, bigger buttons and clearer edges on boxes.

## 0.63.2

- When someone leaves or is removed from a wedding, the invite links they made stop working.
- A wedding's uploaded files are only cleared by someone who is on it.

## 0.63.1

- Losing signal while there is a change to choose between no longer picks your side for you and overwrites your partner's.
- A server hiccup no longer turns syncing off while the app says "Saved".
- A helper's page keeps its copy when the server is having trouble, and no longer says the link is dead.
- Putting back a saved version, the supplier page and the account page now say when something did not work.

## 0.63.0

- The wedding pack has a new page for the kitchen: how many guests have each dietary need, and who they are, table by table.

## 0.62.4

- Planners can no longer ask a couple to approve a running order or seating plan that is still blank.
- A wedding saved to an account now opens on its own front page even before anything is in it, so invited planners no longer see the welcome page.
- Planners: the question form on a wedding's front page stays folded until you want it.
- Shared files now reads correctly for planners as well as couples.

## 0.62.3

- Planners: the page about planner mode has a new look, with pictures of a real room, place cards and your list of weddings.

## 0.62.2

- Planners: your page can no longer be saved as public while it shows nothing; it asks for your business name first.

## 0.62.1

- Links you send guests now preview as a proper wedding card, with its own words for the reply, website and seat links.
- Sharing Knotwork's own address now shows a set table with a place card.

## 0.62.0

- Planners: ask Charis about all your weddings at once, or take a supplier's email straight to the wedding it is about.

## 0.61.0

- Planners: publish your own page with photos, offers and reviews; enquiries from it arrive in your list.

## 0.60.0

- Planners: send a client a link to accept a quote by typing their name, with a deposit shown.

## 0.59.0

- Planners: offer the couple two or three priced choices; add their pick to the budget with one tap.

## 0.58.0

- Planners: ask the couple short questions; add an answer to the running order with one tap.

## 0.57.0

- Planners: see guest replies, supplier confirmations and other people's changes across all couples since you last looked.

## 0.56.0

- Planners: after the wedding, send a thank-you asking for a review, and tidy the couple off their lists.

## 0.55.0

- Planners: paste meeting notes to add one to-do a line, and mark which are for the couple; the weekly update asks them for those.

## 0.54.0

- Planners: email a couple their week in one tap, with what is done, what is coming and what is owed.

## 0.53.0

- Planners: write your usual jobs once and add them to any couple, each dated from their wedding day.

## 0.52.0

- Planners: rate suppliers, keep notes on them, and file their price lists and insurance.

## 0.51.0

- Planners: search your couples, see how near each wedding is, and be warned when two share a date.
- Planners: call or text a couple from your list, save messages to reuse, and note the travel to each venue.

## 0.50.0

- Planners: see your year's fees, what is paid and what is late, month by month, and download your invoices as a spreadsheet.
- Planners: note the hours spent on a client, and see what the fee works out to an hour.

## 0.49.0

- Planners: save your bank details, terms and payment link once, and every new invoice carries them.
- Planners: make an invoice from a quote in one tap, and chase a late one by email.

## 0.48.1

- Planners: a couple's yes shows their name, not their email address.
- "Set the date" and "Add the venue" put you in the right box.
- Planners: Ctrl+K asks before leaving an unsaved quote or invoice.
- Planners: two quotes, or two invoices, can no longer share a number.

## 0.48.0

- Planners: write a quote or invoice for a client, with your name and logo, and print it or save it as a PDF.

## 0.47.0

- Planners: keep contracts and other files with each client. Only you see them, until you share one with the couple.
- A wedding with a planner has shared files on its front page: you both can add and open them.

## 0.46.3

- Planners: on a slow connection, starting a client's wedding no longer asks which of "two different weddings" to keep.

## 0.46.2

- Not a wedding planner? Say so on the front page and the question goes away. A small link brings it back.

## 0.46.1

- Starting a wedding from an enquiry keeps the couple's names and date.
- "Your name and logo" no longer drops what you typed on Escape or a click outside.
- Couples are asked to confirm before approving, and told their planner can see and change the plan.
- A used invite link offers the way into your plan.
- Signed in already, "Start your first client" no longer asks you to sign in again.
- The Charis button no longer covers Export on the timeline.

## 0.46.0

- Planners: email a couple from your list of weddings, in your own email app.

## 0.45.0

- Planners can subscribe to their wedding dates, enquiries, fees due and to-dos in their own calendar app.

## 0.44.0

- Planners: an address book of suppliers, filled from one wedding and used on the next, in Delegation.

## 0.43.0

- On the day, the Binder can move everything still to come 10 minutes later, and ticks off which suppliers have arrived.

## 0.42.1

- Invite and reply links stay out of error reports when you ask for a sign-in email.

## 0.42.0

- Planners can ask the couple for a yes to the running order or seating plan, see who agreed, and see when it has changed since.

## 0.41.0

- Planners: invite a couple with a message written for you, sent from your own email. Their link greets them by name before they sign in.
- Invite links are now left out of error reports.

## 0.40.0

- Planners: say you are one on the front page, and see what Knotwork does for you on a page of your own.

## 0.39.0

- The privacy policy now describes a nightly encrypted backup, kept for 30 days.
- Planners: add your business name, contact details, colour and logo. Couples see “Planned by” you, and so do suppliers and helpers on their links. A supplier's link sent before this shows your details after the next change to what that supplier sees.

## 0.38.0

- Planners: start a new client’s wedding from the running order, checklist, room and other things kept in your library.

## 0.37.0

- Planners: “Needs you now” at the top of your weddings lists suppliers who haven’t confirmed, money and tasks coming due, and your own to-dos across every client.
- Planners: on a phone, wedding names and dates are no longer squeezed by the buttons beside them.

## 0.36.0

- Food on place cards: the ready-made designs now print the dietary icons, a main course can go on a card with {{Main course}}, and you can change it on the Guests page.

## 0.35.0

- Planners: keep track of enquiries as well as booked couples, with private notes, your fee, commission and to-dos for each, and finished weddings in their own list.

## 0.34.0

- Planners: Charis now speaks to you as your assistant, a new client’s wedding asks about the couple, and weddings already past sit at the bottom of your list.

## 0.33.3

- If a couple removes their planner, the planner’s device no longer offers to copy that wedding over another client’s.

## 0.33.2

- Pressing your names at the top of the page opens Overview straight away.

## 0.33.1

- Joining your partner when you had already given a date now offers to delete your empty wedding, as it was meant to.

## 0.33.0

- Inviting your partner is one tap from the front page, and they can join even if they already started an empty wedding of their own.
- Find your seat and the wedding website open with no signal, once a guest has opened them before.
- On a phone, links and reminders now have a Send button that opens your share sheet.
- When your partner has changed something since you last looked, the front page says what.
- "Waiting for you" now says which printed pieces have changed since you printed them.
- "Waiting for you" now names a supplier whose sheet has changed since they confirmed it.

## 0.32.0

- Ask Charis "What's next?" for one thing to do. Her tips now live with her, not on the front page, she mentions group photos when the day is close, and finishing a list gets a little burst.
- Charis can show your next tasks (tick them off there), who has not replied, a whole household, one job on the day and your group photos, and can walk you round a page. Reminders now go one to a household, with their own reply link.

## 0.30.0

- Adding the usual tasks no longer starts any of them late: a date already gone becomes two weeks from today, and the budget, venue and registrar are ticked if your wedding already has them.
- The front page counts what you have done (replies, seats, tasks) instead of a percentage that dropped whenever you added guests.
- Under the front page's next step you can now say who will do it and by when, which puts it on your checklist.

## 0.29.1

- Charis's daily count is no longer lost when the server goes to sleep after answering, and a save the browser stops no longer says it failed because of "null".

## 0.29.0

- Households and groups are now separate: a household is who shares an invitation, a group is how you know someone, and changing one leaves the other alone. Three short questions introduce them as your list grows. Plus-ones move with their guest, and households with the same name can be told apart.

## 0.28.0

- Once you have saved your own style, Card designs shows each card in it beside the other looks.
- Two new layouts (Banded and Corners), four new colour sets, three new lettering pairs, and ready-made styles to start from.

## 0.27.1

- The privacy policy now says what the feedback box keeps.

## 0.27.0

- A new page says who makes Knotwork, why it is free and how to take your wedding with you, linked from the front page and every footer.

## 0.26.0

- Phones have Undo on Seating, Timeline and Ceremony.
- Ticking guests keeps the actions on screen, and a guest can be taken off the list from their name box.
- Guest cards on a phone say what each box is, and can be sorted.
- Publish and share is at the top of the Website page, and guests get a Reply button at the top of your website.
- The header no longer cuts tool names in half, and its buttons stay in one place on a phone.
- Small buttons are bigger, and buttons that did nothing for you are gone.

## 0.25.1

- A supplier's link shows the parts of the day they are in, not only in the calendar file.
- Group shots shows which photos a helper has ticked done.
- Charis's final-details message gives dietary needs to the caterer, not to every supplier.

## 0.25.0

- Attach anything relevant to a job or task: boxes and things in them, tables, chairs, guests, helpers, suppliers, parts of the day or ceremony, group photos, a web address or your own words. All optional.
- A helper's link shows this, and "Show me where" marks the table or chair on the room plan.
- A box and a table list the jobs that point at them.
- A household can reply for everyone on one screen.
- Guests who come back to their reply see what they sent.
- After saying yes, guests can add the day to their calendar and get directions.
- See who hasn't replied, and copy a reminder for each.
- A link sent to guests now previews as an invitation, not as an advert for Knotwork.

## 0.24.0

- On the Website page you can try your site as a guest, before or after publishing. Nothing you do there is sent.
- Find your seat on your website can be set to open only on the wedding day.
- The guest link's QR code on your stationery now takes guests straight to Find your seat on your website, when your website has it.

## 0.23.4

- Typing while your wedding is still saving no longer loses the newest words, or asks you to choose between your own edits.
- Deleting a guest's reply works.
- American browsers no longer load a page twice over its American spellings.

## 0.23.3

- While you and your partner have an unanswered clash about the crew, their helper and supplier links are no longer taken down.

## 0.23.2

- A phone or laptop left open now keeps helper and supplier links up to date too.

## 0.23.1

- A phone or laptop left open now keeps your seat and reply links up to date, even when they were published from another device after it was opened.
- Setup shows your wedding, and keeps what you have typed when you tap away, even right after the app has loaded.

## 0.23.0

- A Checklist task can be given to a person or a team on the Checklist itself. Delegation now shows only the jobs on the day.
- The Checklist says when a helper has ticked a task done from their link.
- The printed job list no longer includes every Checklist task, and a task on someone's own sheet no longer says its part of the day was deleted.
- The Privacy Policy now says a helper's link shows the tasks you have given that helper.

## 0.22.0

- Your wedding website can now tell guests where they sit, so one link does everything. Add "Find your seat" to it, and guests look up their table there, using your seat link. Links and printed codes you have already sent keep working.

## 0.21.0

- The front page has one "Waiting for you" list: changes you and your partner need to choose between, replies to accept, and the next tasks.
- Settings has a new Links tab showing all your private links, who each is for and whether it is on.

## 0.20.1

- Setup keeps what you have entered when you tap away and come back.
- Saving setup no longer removes guests your partner added while it was open.
- Taking a reply link down now says why it stays up when a reply is still waiting, instead of doing nothing.
- The front page no longer tells signed-in couples that this browser holds their only copy.
- Undo takes back only your own change. It no longer removes what your partner added since.
- Seating the same guest on two devices no longer puts them at two tables.
- Deleting a guest while your partner seats them no longer stops the wedding saving to your account.
- On a phone, "Needs you" now shows in words when your wedding stops saving, not as a small dot.
- Setting up a reply link no longer says four steps when there are seven.

## 0.20.0

- Money keeps pence, shows pounds, says when a deposit is more than the cost, and no longer turns a minus into 0 without telling you.
- On a phone there is now undo, one list naming every tool, a guest list that reads as cards, and fields that do not zoom when tapped.
- A guest's name and email can be corrected on the Guests page.
- A new wedding is asked for its date and venue first, then offered a checklist. The sample seating plan is marked as an example, and setup asks before building on one.
- Guests who said No are left off the printed shot list and the walking order.
- Ctrl+Z works outside the three planning tools, a notice shows when the signal goes, and many smaller words, targets and layouts are clearer.

## 0.19.0

- Send your style to your florist, caterer or printer. In Designs, once you have saved your style, download one page with your colours and their codes, your fonts and a sample invitation. No guest's name is on it.
- The front page now has a button to make or change your style.

## 0.18.0

- Charis can help you find your style. Ask her in Designs, beside the colours and lettering, or in her own panel: tell her the feel you want and she offers styles to try on your cards. Nothing changes until you keep one.
- To change your website's design, use the buttons on the Website page. Charis no longer switches it for you.

## 0.17.0

- Your cards can wear your style. Each card in Stationery has two choices, Current look and Our style, and those in Our style change together whenever you change the style. Go back to Current look and its own colours, lettering and layout return, with any words you changed since.
- If you change your style after printing, Stationery says the new print will not match the cards you already have.

## 0.16.0

- Make a style of your own. In Stationery, open Designs and press Our style: pick colours, or bring your own two, then lettering and a layout, and see them on an invitation, a table setting and a welcome banner with your names on.
- Your website can wear it: choose Our style as its design, and it follows every change you make to the style.

## 0.15.1

- Two of you can work on the wedding at the same time without Knotwork stopping to ask which "tally" to keep. That was its own count of your time for Wedding Wrapped, and nothing saved until you chose.
- "Export as a template" now takes out the phone numbers and notes kept against suppliers in Timeline, old copies of your own names, your thank-you message, and anything retyped on one guest's card. Supplier names in Delegation, and notes you typed on moments, jobs and boxes, still go with it. Export again before sharing one made earlier.

## 0.15.0

- Stationery has two new fonts for names and headings: Cormorant Garamond, light and elegant, and Playfair Display, bold and formal.
- A font you upload yourself no longer loses letters in the PDF. Some fonts printed with gaps in names.

## 0.14.1

- Importing a guest list keeps first names when the file has a Family column, reads a Reply column, and puts Food under dietary needs. Families, groups and tags in the file come in too.
- The guest list you download imports back without doubling anyone, and now has each guest's email, side, known-as name, main course and notes.
- When a guest says No, their chair is free straight away, whether you set the reply, import it or it comes from your reply link. Undo puts them back.
- The Guests page no longer lets you put more people at a table than it has chairs.
- A wedding with no date says "No date yet" instead of showing a date nobody picked.
- Changes made on a phone or laptop that was already open when your partner published your wedding website now reach your guests too, without reloading the page.

## 0.14.0

- Guests has a "Groups and families" view: everyone as cards of names, so you can drag a name to where it belongs, or tick a few and press "Put here". Drag a whole family into a group, and make groups, subgroups and families as you go.
- You can now edit a group, subgroup or family from Guests: rename it, change its colour, move it with everyone in it, join it to another, or remove it. Removing one never takes anybody off the list, and removing a group or subgroup keeps the families in it.

## 0.13.1

- Under your wedding website, guests now see one small line about Knotwork instead of the whole footer.

## 0.13.0

- Your wedding can have a website: one private link for your guests, made from what you have already planned. Pick one of three designs, add a cover photo and your own words, and guests reply on the same page. Add Website from the toolbox to start.
- Charis can fill your website in and change it from any page. She shows you each change before anything is saved, and only uses facts you have given her.

## 0.12.0

- Place cards, save the dates and both invitations, for each guest or each household, now come in two more looks, Modern and Script, to match the order of service. Restyle swaps one for another.

## 0.11.1

- An order of service saved to your library stays a folded booklet when you use it in another wedding. One saved before today needs saving again.

## 0.11.0

- Designs in Stationery shows bigger previews, in the order you need them, from save the dates to the caterers' dockets. Pick one to see it large before you add it, and the ones you already have are marked.
- Restyle is only offered for another look at the same thing, so your place cards can no longer turn into a floor plan by mistake.

## 0.10.1

- Knotwork works out for itself whether you are in the example wedding: change the couple's names and it is yours, so the "This is my wedding" button is gone.

## 0.10.0

- Stationery has a second invitation, one for each household instead of one for each guest. Its QR code opens your reply link on just that household's names, and you choose whether it names everyone, uses the family name, or both.
- "Ask guests to reply" shows each household's QR code beside its link, to download.

## 0.9.2

- Changing one guest no longer counts as changing every guest, so a wedding open on two devices stops asking you about each guest on the list.
- When there are several things to choose between in "Sync & history", you can keep all of yours or use all of theirs at once.

## 0.9.1

- Stationery centres cards on the sheet instead of starting them in the top-left corner, and the Invitation is now 5 × 7 in, so two print on each sheet of A4.

## 0.9.0

- Families, groups and subgroups now live on the Guests page too. Every guest's row says which they are in and lets you change it, you can make a new one there for one guest or everyone ticked, filter to one, or gather the whole list by family or by group. The Add guest box can put a run of guests in a family, or make it as you go.
- The rest of Knotwork knows them as well: Ctrl+K finds a family or group, Seating's guest panel on the right can move someone into a subgroup or family without dragging, Charis can pin a subgroup and names a table after one, the phone seating list shows them, thank-yous can be ticked off for a whole family, and a card can print a guest's group, subgroup or family, or be one card for each.

## 0.8.0

- Download your reply link's QR code as a picture to print, with the Knotwork logo in the middle or without it.

## 0.7.3

- When a page stops, a save is refused, or a download or link fails, Knotwork is now told which part broke so it can be fixed. Guests' names are never in the report, and the Privacy Policy says what is.

## 0.7.2

- "Ask guests to reply" says so when your wedding date has passed, or your wedding is not saving to your account, instead of making a reply link that nobody can open.

## 0.7.1

- Pressing Start in "Ask guests to reply" opens the first question instead of stopping the page.
- The Add guest box takes the rest of a guest's fields under More: known as, main course, tags and notes. Tags carry on to the next guest you add.

## 0.7.0

- Guests can reply to a link you send them. You set it up from Guests in a few steps: who it is for, what to ask (food, a message, plus-ones, your own questions, parts of the day), a reply-by date, and whether you check answers first. Replies are sealed on the guest's phone, land in Guests, and need no email. You can make one link for everyone, one for a side or a group, and a personal link for each household.
- Setting up your wedding now offers "Ask guests to reply" beside importing and pasting names, and opens the reply link once your setup is saved. The invitation card prints a code that opens your reply link on that guest's own name (or their household, on a card for several people), and Seating shows what a guest answered online.
- Guests has an Add guest button: a box for a name, email, reply, side, food and table that stays open so you can add a whole run of people one after another.
- The front page's "Set up your wedding" is now a button beside the other two, not a line of small text.
- Stationery has a Save the date card and a classic Invitation, filled in with your names, date, time and venue.

## 0.6.0

- The wedding Wrapped now has personal figures: hours in your favourite tool, days spent planning, how many times a guest changed table, seating versions saved, night owl or early bird, undos, and things ticked off. Knotwork now keeps a small tally of your own use in the wedding file for this (minutes, edits and undos; never a name), counted from now on. The Privacy Policy says so.
- The wedding Wrapped page now has one picture with every figure on it, in story, portrait or square shape, and suggests tagging @Jacobfrusher on Instagram.

## 0.5.0

- After the day, the front page offers "See your wedding, wrapped": a few story-sized pictures of the wedding in big numbers (guests who said yes, seats, moments in the day, photos, helpers, thank-yous) to save or share. Drawn on the device from your own wedding, counts only; your names and date go on only if you tick the box.

## 0.4.1

- The Overview clips now lead with the features people miss: naming a place card by clicking the chair, the link guests use to find their seat, helper pages and supplier pages with their Confirm button. Adding a suggested tool no longer brings a clip up in the same spot the same day.

## 0.4.0

- Overview now shows a short looping clip of one feature at work, a day at a time: seating to place cards, the timeline following a moved moment, and finding anything with Ctrl+K (the tips card still comes first when there is a tool worth adding). "Try it" opens it, "Not interested" skips that one for good, and with reduced motion on it is a still with a play button.

## 0.3.1

- The footer now has a "What's new" link to this list.

## 0.3.0

- If signing in is slow (over 10 seconds), is refused three times, or your wedding keeps failing to save, Knotwork now opens the feedback box to ask what happened. It asks at most once every 30 days, and "Something went wrong" is now a topic in the feedback box.

## 0.2.0

- Overview now suggests, at most once a day, a tool you have not added when your wedding is at the point it would help (for example Ceremony once the day has a shape). Add it in one tap, or say Not for me and this browser never offers it again.

## 0.1.0

- Everything up to 2026-12-21: the guest list, Seating, Stationery, Timeline, Delegation, Group shots, Ceremony, Boxes, Bar, Binder, Charis, guest and helper links, and the feedback box.
