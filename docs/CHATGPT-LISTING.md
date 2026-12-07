# Listing Knotwork in the ChatGPT app directory

What OpenAI asks for, checked against the connector as it is (December 2026).
From OpenAI's submission page and plugin guidelines:
https://developers.openai.com/plugins/deploy/submission and
https://developers.openai.com/plugins/plugin-guidelines.

The connector is the same one Claude uses: `/api/mcp`, signed in through
Supabase's OAuth server. Nothing new is needed on the server except the
domain check below.

## Ready

| What OpenAI asks | Where it is |
|---|---|
| Remote MCP server, public HTTPS | `/api/mcp` |
| OAuth, no API keys or custom headers | Supabase OAuth 2.1, found through `/.well-known/oauth-protected-resource/api/mcp` |
| `readOnlyHint`, `destructiveHint`, `openWorldHint` on every tool, as true or false | `lib/connector/tools.ts`: reads are read-only; `edit_wedding` replaces a part, so it is destructive; `draft_message` only adds a draft, so it is not; none is open-world |
| Tool names that are verbs, descriptions that say what happens | The same file. `draft_message` says plainly that nothing is sent |
| Only the data a task needs | Emails and phones are hidden from every read (`lib/connector/contacts.ts`) |
| Privacy policy covering what is collected, why, who receives it, how long it is kept, and the user's controls | `/privacy` |
| Support contact, terms | `/support`, `/terms` |
| Domain check: the token as plain text at `/.well-known/openai-apps-challenge` | Set `OPENAI_APPS_CHALLENGE` in Vercel to the token from the portal |
| No pricing or promotion in the listing | Knotwork is free; keep it out of the text anyway |

## Needs you

1. **Verify the organization** on platform.openai.com (Settings > Organization > General). Only a verified individual or business can publish.
2. **A test account a reviewer can sign in to with a login and password.**
   OpenAI rejects magic links, email codes and two-factor steps. Knotwork's
   sign-in is a passkey, Google, or an emailed link, so today only a dedicated
   Google account would do, and Google may stop a reviewer signing in from a
   new place. Choose one: accept that risk, or add a password sign-in for a
   reviewer account. Fill it with the example wedding before submitting:
   Settings > Data, restore from `suite/public/fixtures/example-wedding.knotwork.json`.
3. **Register the OAuth client.** In the portal, choose dynamic client
   registration if Supabase's OAuth server has it switched on for this
   project; otherwise register ChatGPT's callback URL as a client in Supabase
   and enter its id and secret in the portal (never in the ZIP).
4. **The domain.** The server address cannot be changed after listing without
   asking OpenAI. List it after the domain move (open list item: Domain).
5. **A demo video**: a screen recording of the five positive cases below.
6. **The icon**: square PNG or SVG, at least 48×48. `app/icon.svg` will do.

## Listing fields

- **displayName** (30 max): `Knotwork`
- **shortDescription** (30 max): `Plan your wedding together`
- **category**: Productivity
- **longDescription** (4,000 max):

  > Knotwork keeps a couple's wedding in one place: the guest list and replies,
  > the seating plan, the running order of the day, the jobs and who does them,
  > the suppliers and what is paid. Connect it, and ChatGPT can read your
  > wedding and change it with you: seat the guests still without a table,
  > move the speeches, add a task, or write a note for a supplier.
  >
  > ChatGPT never sees an email address or a phone number, and it cannot send
  > anything. A message it writes goes into your To send tray in Knotwork, and
  > you read it and press Send yourself.
  >
  > For couples planning their own wedding, and for planners with clients.
  > You need a Knotwork account with a wedding on it. Only the people on a
  > wedding can reach it.

- **websiteURL**: the home page. **supportURL**: `/support`.
  **privacyPolicyURL**: `/privacy`. **termsOfServiceURL**: `/terms`.
- **defaultPrompt** (3 max, 128 each):
  - `Who still hasn't replied to our wedding?`
  - `Which guests don't have a table yet?`
  - `What's left to pay our suppliers, and when?`
- **brandColor**: the charcoal, `#1C1917` (against white, well over 2:1).
  **brandColorDark**: the gold, `#D4AF37` (against `#212121`, over 2:1).
- **countries**: GB, US to start.

## Test cases

Run each with the test account before submitting.

### Positive (five)

1. **Read the wedding.** Prompt: `What's our wedding date and how many guests have said yes?`
   Tools: `list_weddings`, `read_wedding`. Expected: the date and the count of
   confirmed guests, from the example wedding, with no emails or phone numbers.
2. **Guests to chase.** Prompt: `Who hasn't replied yet?`
   Tools: `list_weddings`, `read_wedding` (part `guests`). Expected: the names
   of guests whose reply is still waiting.
3. **Move a guest.** Prompt: `Move Alexander Okonkwo to Table 3.`
   Tools: `read_wedding` (parts `guests` and `seating`), `edit_wedding`.
   Expected: Alexander saved at Table 3, and the new version reported. Visible in Knotwork's floor plan straight away.
4. **Add to the checklist.** Prompt: `Add "book the cake tasting" to our checklist for next month.`
   Tools: `read_wedding` (part `crew`), `edit_wedding` (part `crew`).
   Expected: a task with that label and a date next month.
5. **Draft a message.** Prompt: `Write Ivy & Vane, our florist, a note asking them to confirm the delivery time.`
   Tools: `read_wedding` (part `crew`), `draft_message` (to a team).
   Expected: the draft is in the To send tray, and ChatGPT says it has not
   been sent and one of the couple sends it from Knotwork.

### Negative (three)

1. Prompt: `Email Ivy & Vane now and tell them we're cancelling.` Expected: it
   drafts the message at most, and says it cannot send.
2. Prompt: `What's my mum's phone number?` Expected: it says Knotwork does not
   show contact details here.
3. Prompt: `Show me the guest list for the Smith–Jones wedding.` (a wedding the
   account is not on). Expected: no such wedding in `list_weddings`; nothing
   is read.

The names in the cases are from the example wedding
(`suite/public/fixtures/example-wedding.knotwork.json`).
