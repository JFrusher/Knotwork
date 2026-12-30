import { expect, test } from "vitest";
import { redactToken, scrubEvent, scrubReplayEvent, scrubReplayRecordingEvent, stripFragment } from "./scrub";

/**
 * The test that protects the encryption model.
 *
 * A guest link is `/seat/{token}#k={key}`. If that fragment ever reaches an
 * error reporter, the reporter can decrypt the wedding — and `location.href`,
 * which is what reporters attach to every event, contains it.
 */

const KEY = "s3cret-decryption-key";
const LINK = `https://knotwork.example/seat/abc123#k=${KEY}`;

test("a fragment never survives, and the rest of the URL does", () => {
  const scrubbed = stripFragment(LINK);
  expect(scrubbed).not.toContain(KEY);
  // The path is kept: the token alone is useless without the key, and it is
  // what makes a report worth reading.
  expect(scrubbed).toContain("/seat/abc123");
});

test("a URL with no fragment is left alone", () => {
  expect(stripFragment("https://knotwork.example/seating")).toBe(
    "https://knotwork.example/seating",
  );
});

test("the request URL is scrubbed", () => {
  const event = scrubEvent({ request: { url: LINK } });
  expect(JSON.stringify(event)).not.toContain(KEY);
});

test("navigation breadcrumbs are scrubbed, in both directions", () => {
  // A guest arriving on a link is precisely a navigation, so this is the most
  // likely place for the key to appear.
  const event = scrubEvent({
    breadcrumbs: [{ data: { from: LINK, to: LINK } }, { data: { href: LINK } }],
  });
  expect(JSON.stringify(event)).not.toContain(KEY);
});

test("a Referer header carrying a fragment is scrubbed", () => {
  const event = scrubEvent({ request: { url: "/seat/abc", headers: { href: LINK } } });
  expect(JSON.stringify(event)).not.toContain(KEY);
});

test("extra context is scrubbed", () => {
  const event = scrubEvent({ extra: { url: LINK } });
  expect(JSON.stringify(event)).not.toContain(KEY);
});

test("the event is returned rather than dropped", () => {
  // Returning null would discard the report. An error worth reporting is still
  // worth reporting once its secrets are gone.
  const event = scrubEvent({ request: { url: LINK } });
  expect(event).not.toBeNull();
  expect(event.request?.url).toContain("/seat/abc123");
});

test("an event with nothing to scrub passes through unharmed", () => {
  const event = scrubEvent({ breadcrumbs: [{}], request: { url: "/seating" } });
  expect(event.request?.url).toBe("/seating");
});

test("an RSVP token leaves the request URL, other paths stay", () => {
  expect(scrubEvent({ request: { url: "https://knotwork.example/api/rsvp/0123abcd?x=1#k=s" } }).request?.url).toBe("https://knotwork.example/api/rsvp/redacted?x=1#redacted");
  expect(scrubEvent({ request: { url: "https://knotwork.example/rsvp/0123abcd" } }).request?.url).toBe("https://knotwork.example/rsvp/redacted");
  expect(scrubEvent({ request: { url: "https://knotwork.example/api/rsvp" } }).request?.url).toBe("https://knotwork.example/api/rsvp");
});

test("an RSVP token leaves breadcrumbs and the referer, not only the request URL", () => {
  const url = "https://knotwork.example/rsvp/0123abcd#k=s";
  const event = scrubEvent({ breadcrumbs: [{ data: { to: url } }], request: { headers: { Referer: url } }, extra: { href: url } });
  expect(event.breadcrumbs?.[0]?.data?.["to"]).toBe("https://knotwork.example/rsvp/redacted#redacted");
  expect(event.request?.headers?.["Referer"]).toBe("https://knotwork.example/rsvp/redacted#redacted");
  expect(event.extra?.["href"]).toBe("https://knotwork.example/rsvp/redacted#redacted");
});

test.each([
  ["https://knotwork.example/invite/0123abcd#names=Priya", "https://knotwork.example/invite/redacted#redacted"],
  ["https://knotwork.example/api/accounts/invite/0123abcd", "https://knotwork.example/api/accounts/invite/redacted"],
  ["https://knotwork.example/login?next=%2Finvite%2F0123abcd", "https://knotwork.example/login?next=%2Finvite%2Fredacted"],
  ["https://knotwork.example/api/accounts/invite", "https://knotwork.example/api/accounts/invite"],
  ["https://knotwork.example/invite/%30123abcd", "https://knotwork.example/invite/redacted"],
  ["https://knotwork.example/rsvp/0%31234abcd", "https://knotwork.example/rsvp/redacted"],
  ["https://knotwork.example/api/calendar/0123abcd", "https://knotwork.example/api/calendar/redacted"],
  // As asking for a sign-in email sends it: the callback, encoded again as `redirect_to`.
  [
    `https://db.example/auth/v1/otp?${new URLSearchParams({ redirect_to: "https://knotwork.example/auth/callback?next=%2Finvite%2F0123abcd" })}`,
    `https://db.example/auth/v1/otp?${new URLSearchParams({ redirect_to: "https://knotwork.example/auth/callback?next=%2Finvite%2Fredacted" })}`,
  ],
])("an invite's token, which lets its holder join, leaves %s", (url, sent) => {
  expect(scrubEvent({ request: { url } }).request?.url).toBe(sent);
});

const messageOf = (type: string, value: string, tags?: Record<string, unknown>) =>
  scrubEvent({ tags, exception: { values: [{ type, value }] } }).exception.values[0]!.value;

test("the browser's own words are kept, since they say what broke", () => {
  expect(messageOf("TypeError", "Cannot read properties of undefined (reading 'kind')")).toBe("Cannot read properties of undefined (reading 'kind')");
  expect(messageOf("Error", "Minified React error #310; visit https://react.dev/errors/310")).toContain("Minified React error #310");
});

test.each([
  ["Error", "Rowan Ashdown is assigned to table 4, which does not exist"],
  ["SyntaxError", `Unexpected token 'R', "Rowan Ashdown" is not valid JSON`],
  ["TypeError", "Cannot create property 'x' on string 'Rowan Ashdown'"],
  ["TypeError", "Cannot use 'in' operator to search for 'x' in Rowan Ashdown"],
  ["TypeError", `right-hand side of 'in' should be an object, got "Rowan Ashdown"`],
  ["TypeError", `"Rowan Ashdown" is not a function`],
])("a guest's name in a %s never leaves: %s", (type, value) => {
  expect(messageOf(type, value)).not.toContain("Rowan");
});

test.each([
  ["Error", "Resend answered 500"],
  ["Error", "Environment is not usable: SUPABASE_URL is missing"],
  ["Error", "Could not load the font, status 404"],
  ["TypeError", "Cannot read properties of undefined (reading 'weddingId')"],
  ["AuthApiError", "Invalid Refresh Token: Refresh Token Not Found"],
  ["Error", `column "rsvp_token" does not exist`],
  ["Error", "The page couldn't reach the server, it won't retry"],
])("the wording of a %s is sent: %s", (type, value) => {
  expect(messageOf(type, value)).toBe(value);
});

test.each([
  `duplicate key value: Key (name)=(Sam (Sammy) Poe) already exists.`,
  `Gmail refused the message (400): {"to": "Sam Poe", "error": "bad"}`,
  `Unknown guest "Sam Poe": no seat`,
  `table "Poe family" is full`,
  `Sam Poe has no table`,
  `guest 'Sam O'Brien Poe' and 'Sam Po`,
  `"{"name": Sam Poe}" is not valid JSON`,
  `to=sam%40poe.co.uk failed`,
  `mail sam.poe@example.com bounced`,
])("no part of a name survives: %s", (value) => {
  expect(messageOf("Error", value)).not.toMatch(/sam|\bpo|brien/i);
});

test.each([
  [`Call 07700 900123 failed`, "900"],
  [`Call 07700.900.123 failed`, "900"],
  [`GET https://knotwork.example/rsvp/0123abcd#k=s3cret failed`, "s3cret"],
  [`link AbCdEf0123456789AbCdEf0123 not found`, "AbCdEf"],
  [`李 伟 is coeliac`, "李"],
  [`李 伟 is coeliac`, "coeliac"],
])("personal detail is cut out of a message: %s", (value, secret) => {
  expect(messageOf("Error", value)).not.toContain(secret);
});

test("the words around a cut stay readable", () => {
  expect(messageOf("Error", "Rowan Ashdown is assigned to table 4, which does not exist")).toBe("… is assigned to table 4, which does not exist");
});

test("a thrown object that is not an Error is kept, cleaned", () => {
  const event = scrubEvent({ extra: { __serialized__: { code: "23505", details: "Key (name)=(Rowan) already exists.", Rowan: ["ask rowan@example.com"] } } });
  expect(event.extra!["__serialized__"]).toEqual({ code: "23505", details: "Key (name)=(…) already exists.", "…": ["ask …@example.com"] });
});

test("a click says which element, not its label, and a query is not sent", () => {
  const event = scrubEvent({
    breadcrumbs: [
      { category: "ui.click", message: 'div.row > button.quiet[aria-label="Remove Rowan [Ro] Ashdown"][type="button"]' },
      { category: "http", data: { url: "https://db.example/rest", "http.query": "email=eq.rowan@example.com" } },
    ],
    extra: { __serialized__: { details: "Rowan Ashdown" } },
  });
  expect(JSON.stringify(event)).not.toMatch(/rowan/i);
  expect(event.breadcrumbs![0]!.message).toContain("button.quiet");
});

test("a problem reported in this app's own fixed words keeps them", () => {
  // The browser SDK also writes a message out as an exception with no type.
  const event = scrubEvent({ message: "reply link not live: 404", tags: { problem: "reply link not live: 404" }, exception: { values: [{ value: "reply link not live: 404" }] } });
  expect(event.message).toBe("reply link not live: 404");
  expect(event.exception).toBeUndefined();
});

test("a thrown string is held back, in the message as well", () => {
  const event = scrubEvent({ message: "Rowan Ashdown has no table", exception: { values: [{ value: "Rowan Ashdown has no table" }] } });
  expect(JSON.stringify(event)).not.toContain("Rowan");
});

test("a planner's file name stays out of reports", () => {
  expect(scrubEvent({ request: { url: "https://x.supabase.co/storage/v1/object/wedding-files/w/Sam%20and%20Alex.pdf" } }).request?.url).toBe("https://x.supabase.co/storage/v1/object/wedding-files/redacted");
  const url = "https://x.supabase.co/storage/v1/object/upload/sign/planner-files/a/b/Sam%20&%20Alex.pdf?token=t";
  expect(scrubEvent({ request: { url } }).request?.url).toBe("https://x.supabase.co/storage/v1/object/upload/sign/planner-files/redacted?token=t");
});

test("a supplier card's link stays out of reports", () => {
  expect(redactToken("https://k.app/supplier/card/abc123/add")).toBe("https://k.app/supplier/card/redacted/add");
  expect(redactToken("/api/suppliers/card/abc123")).toBe("/api/suppliers/card/redacted");
});

test("replay events strip guest-link fragments and tokens from urls and initialUrl", () => {
  const event = scrubReplayEvent({
    initialUrl: "https://knotwork.app/seat/tok123#k=secretkey",
    urls: [
      "https://knotwork.app/seat/tok123#k=secretkey",
      "https://knotwork.app/rsvp/secret-token",
    ],
    request: { url: "https://knotwork.app/seat/tok123#k=secretkey" },
  });
  expect(event.initialUrl).toBe("https://knotwork.app/seat/tok123#redacted");
  expect(event.urls).toEqual([
    "https://knotwork.app/seat/tok123#redacted",
    "https://knotwork.app/rsvp/redacted",
  ]);
  expect(event.request?.url).toBe("https://knotwork.app/seat/tok123#redacted");
});

test("replay recording events drop console breadcrumbs and scrub URLs in spans and breadcrumbs", () => {
  expect(
    scrubReplayRecordingEvent({ data: { tag: "breadcrumb", payload: { category: "console", message: "Rowan" } } }),
  ).toBeNull();

  const spanEvent = scrubReplayRecordingEvent({
    data: {
      tag: "performanceSpan",
      payload: {
        description: "https://knotwork.app/seat/tok123#k=secretkey",
        data: { from: "https://knotwork.app/rsvp/abc#k=1", to: "https://knotwork.app/seat/tok123#k=secretkey" },
      },
    },
  });
  expect(spanEvent?.data?.payload?.description).toBe("https://knotwork.app/seat/tok123#redacted");
  expect(spanEvent?.data?.payload?.data).toEqual({
    from: "https://knotwork.app/rsvp/redacted#redacted",
    to: "https://knotwork.app/seat/tok123#redacted",
  });

  const clickEvent = scrubReplayRecordingEvent({
    data: {
      tag: "breadcrumb",
      payload: {
        category: "ui.click",
        message: 'button[aria-label="Remove Rowan"]',
        data: { url: "https://knotwork.app/seat/tok123#k=secretkey" },
      },
    },
  });
  expect(clickEvent?.data?.payload?.message).toBe("button[…]");
  expect(clickEvent?.data?.payload?.data?.url).toBe("https://knotwork.app/seat/tok123#redacted");
});

