# Knotwork Assistant — spec (draft)

Status: decisions captured 2026-12-03. Provider recommended below, pending a check of the live limits on a real account.

## Goal
Portfolio demo first, then hardened into a real feature for couples. No deadline: build it properly, stage by stage.

## Model
- **Free LLM API only. One provider, no fallback.** If the quota runs out or the provider is down, the assistant shows a clear "resting, try again in X min" message. The rest of the app is unaffected.
- Knotwork's API key lives on the server (`/api/assistant`). The server only relays requests; it never stores the wedding.
- Self-hosting: the assistant is off unless a key is set in env. Document this in `SELF-HOSTING.md`.

### Provider comparison (researched 2026-12-03)
Most figures come from third-party write-ups, not the providers' own pages. Confirm them on the provider's console before building.

| Provider | Free limits (reported) | Uses your data? | Fit |
|---|---|---|---|
| **Groq** | ~30 req/min, ~1,000 req/day per org on larger models; one report says cuts are scheduled for 14 Dec 2026 | Not kept for inference by default; Zero Data Retention can be switched on | **Recommended** |
| Google Gemini | Set per project, shown only in AI Studio; reports range from 20 to 500 req/day for Flash models | **Yes**: free-tier prompts are used to improve products and may be read by human reviewers | Ruled out (privacy) |
| OpenRouter `:free` | 20 req/min, **50 req/day** (1,000 after a $10 credit purchase) | Some free endpoints log and train; there's a setting to block those | Too little for a hosted app |
| Mistral | Not published (community reports ~1 req/s); reports conflict on whether a free API tier still exists | Trains by default unless you opt out | Uncertain |
| Cloudflare Workers AI | 10,000 Neurons/day (official), shared across models; a 70B model gets roughly 160 req/day | Not reported as training | Small models only; weak tool calling |

**Recommendation: Groq**, with Zero Data Retention on, using its strongest free tool-calling model (gpt-oss-120b at the time of writing). It's an OpenAI-compatible HTTP API, so a plain `fetch` from the route works and no SDK dependency is needed.
Risks: the limits are **per organization**, so every user shares one daily pool. That's fine for a demo, but the real-feature stage depends on that pool holding up. Free tiers change often, so the provider sits behind one small module (`lib/assistant/provider.ts`). That isn't a fallback: there is still only one provider at runtime.

## Privacy: keeping personal data out
Two layers. The code layer is the guarantee; the instructions layer is a backstop.
1. **Code filters (the guarantee).** The wedding is reduced before anything leaves the server:
   - An allowlist projection per slice: only the fields the assistant needs are sent. No emails, phone numbers, addresses, helper or supplier tokens, or share links.
   - Guest names are replaced with stable pseudonyms (`G17`); the client maps them back when it shows replies and applies tool calls. The provider never sees a real name.
   - Dietary and medical notes are reduced to categories (`vegetarian`, `allergy`). Free text is never sent.
   - Every outgoing payload is checked against patterns (email, phone, URL, postcode) and the request **fails** if anything matches.
   - Unit tests for each slice's projection, plus a test that runs a fixture wedding full of personal data through it and asserts none of it gets out.
2. **System instructions (the backstop).** The model is told never to ask for or repeat contact details, and to refer to guests only by pseudonym.
- Opt-in consent notice before first use, saying exactly what is sent.

## Access
- Owners and partners who are signed in. Helpers and supplier links never see it.
- Limits per account (Supabase identity + `lib/server/rateLimit.ts`).
- **Live demo wedding:** anonymous visitors can use the assistant on the public sample wedding (fixture data only), with tight limits per IP plus a global daily cap so the demo can't use up the shared quota.

## Powers
- **Full autonomy, with undo.** Writes go through `setSlices`, and each assistant turn is one undo step.
- **Bulk or destructive changes need confirmation**, even in autonomous mode (deletes, and anything touching more than N items; N set during build).
- Write scope for v1: every area. Guests & seating, timeline & delegation, checklist & money, stationery & other tools.
- Every tool's input is validated with the zod schemas in `src/` before it touches the store (model output is untrusted).
- Actions outside the document (share/helper links, exports) need explicit confirmation.
- **Seating engine.** Charis seats guests with one scored, deterministic search (hard rules: capacity, keep-apart, pins; soft: families, groups, sides, zones), steered by answers kept in the `seatingBrief` slice. Design: `docs/superpowers/specs/2026-12-09-auto-seater-design.md`.

## Intelligence
- Explain blockers: use `readiness()` / `overview()` as tools.
- Spot conflicts: feuding guests at one table, a helper booked twice, a diet with no matching meal, overspending.
- Proactive nudges based on the date and what's left to do.
- General planning advice.

## Experience
- Side drawer on every page. It knows the current tool and selection.
- Text and push-to-talk voice at launch (browser SpeechRecognition). **No voice in Firefox**: the mic is hidden when the API is missing.
- After a change: a summary plus one Undo for the whole turn.
- Learned preferences are stored **in the wedding document** as a new `assistant rules` slice. This needs a contract change in `src/`.

## Cloud sync (handle with care)
The assistant writes through the same store as the user, so sync sees normal edits. Before the autonomy stage:
- Read how `syncToCloud`, `pullFromCloud` and `resolveConflict` behave when one assistant turn produces a burst of writes.
- Add a test: an assistant turn during an active sync produces one consistent document and no conflict prompt for the user's own turn.

## Quality
- Unit tests for every tool against fixture weddings.
- An eval set of 20–50 scripted prompts with expected document outcomes.
- A Playwright E2E run that also produces the demo video.
- Usage logging (tool names and failures only, no wedding content) to Sentry/pino.

## Showcase
- A demo video/GIF in the README.
- A live demo wedding (see Access).

## Deferred
- **Document size vs. context window:** measure a large fixture wedding once the provider is wired up. Only switch to fetching slices with tools if it doesn't fit.

## Build stages
1. Provider module + `/api/assistant` route + privacy projection, with its tests. No UI yet.
2. Side drawer, read-only Q&A, `readiness()`/`overview()` as tools.
3. Write tools with autonomy + undo per turn + the confirmation threshold for bulk changes.
4. Voice (not in Firefox), the demo wedding, and its limits.
5. The `assistant rules` slice (contract change), proactive nudges.
6. Eval set, E2E demo video, README.
