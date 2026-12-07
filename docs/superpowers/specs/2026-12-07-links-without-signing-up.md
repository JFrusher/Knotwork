# Links without signing up

## The problem

A link for the guests, a supplier or a helper has to live on the server, so it
needs an account. Before this change, a couple who only wanted to send one link
was sent to sign in first. Many stopped there.

## What happens now

Where a link would be, the page says "go on without signing up, or sign in".
Choosing "without signing up" does three things:

1. It shows a one-time notice: the wedding goes onto our server, on an account
   with no email, and only this browser can open it.
2. It makes a Supabase anonymous account (`signInAnonymously`) and puts the
   wedding on it (`create_wedding`).
3. It reloads the page. Sync starts and pushes the wedding up, the same way a
   new account does.

From then on it is a normal account. Every rule, and the retention period,
applies unchanged. Settings > Account shows "Keep this wedding": adding an
email (`updateUser({ email })`) confirms the address and keeps the same account
id. The wedding, its links and anyone already invited all stay.

## What a link shows

What each link shows has not changed. The sheets are built field by field and
sealed under the key after the `#`:

| Link | Shows | Never shows |
|---|---|---|
| Guests | Names and table numbers, and the room if the couple chose that | Emails, phones, dietary needs, notes, anyone who declined |
| Supplier | Their call sheet: the wedding's names, date and venue, their own jobs, and the parts of the day tagged for them | Any guest, anything of another supplier's |
| Helper | The running order, their jobs, the boxes, the photos with names, the crew's numbers, and the ticks | Dietary needs, emails, the guest list, seating, money, notes, the checklist |

## Risks, and what holds them

- **A lost browser loses the account.** The notice says so, the Account tab
  keeps asking for an email, and the policy explains it. Retention deletes the
  wedding later.
- **Bots making accounts.** Supabase limits anonymous sign-ins per IP address
  (30 an hour by default). Turn on CAPTCHA in Supabase Auth if abuse shows up.
- **Anonymous users piling up.** Their weddings go with retention, but the
  auth users stay. Clean up old `is_anonymous` users with no wedding if the
  count grows.

## Needs doing by hand

Turn on anonymous sign-ins in the Supabase dashboard: Authentication >
Sign In / Providers > "Allow anonymous sign-ins". Until it is on, the button
shows "Anonymous sign-ins are disabled", and nothing else changes.
