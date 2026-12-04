import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Sending email from the couple's own Gmail or Outlook, by OAuth. Knotwork
 * asks only for permission to send, never to read the mailbox. The refresh
 * token is kept encrypted, server-side only; each send trades it for a
 * short-lived access token.
 */
export type MailProvider = "google" | "microsoft";

const PROVIDERS = {
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "openid email https://www.googleapis.com/auth/gmail.send",
    // Google gives a refresh token only when asked for offline access, and again only with consent.
    extra: { access_type: "offline", prompt: "consent" } as Record<string, string>,
    client: () => [env().GOOGLE_MAIL_CLIENT_ID, env().GOOGLE_MAIL_CLIENT_SECRET],
  },
  microsoft: {
    authorize: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    token: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scope: "openid email offline_access https://graph.microsoft.com/Mail.Send",
    extra: {} as Record<string, string>,
    client: () => [env().MICROSOFT_MAIL_CLIENT_ID, env().MICROSOFT_MAIL_CLIENT_SECRET],
  },
} as const;

export function isProvider(value: string): value is MailProvider {
  return value === "google" || value === "microsoft";
}

/** The providers this deployment has an OAuth client for. */
export function mailProviders(): MailProvider[] {
  return (Object.keys(PROVIDERS) as MailProvider[]).filter((p) => PROVIDERS[p].client()[0]);
}

function client(provider: MailProvider): { id: string; secret: string } {
  const [id, secret] = PROVIDERS[provider].client();
  if (!id || !secret) throw new Error(`${provider} mail is not set up on this deployment.`);
  return { id, secret };
}

export function authorizeUrl(provider: MailProvider, redirectUri: string, state: string): string {
  const { authorize, scope, extra } = PROVIDERS[provider];
  const url = new URL(authorize);
  url.search = new URLSearchParams({ client_id: client(provider).id, redirect_uri: redirectUri, response_type: "code", scope, state, ...extra }).toString();
  return url.toString();
}

interface TokenReply {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
}

async function tokenRequest(provider: MailProvider, params: Record<string, string>): Promise<TokenReply> {
  const { id, secret } = client(provider);
  const response = await fetch(PROVIDERS[provider].token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${provider} token endpoint answered ${response.status}: ${await response.text()}`);
  return (await response.json()) as TokenReply;
}

/** The code from the provider's redirect, traded for the address and a refresh token. */
export async function exchangeCode(provider: MailProvider, code: string, redirectUri: string): Promise<{ email: string; refreshToken: string }> {
  const reply = await tokenRequest(provider, { grant_type: "authorization_code", code, redirect_uri: redirectUri });
  if (!reply.refresh_token || !reply.id_token) throw new Error(`${provider} gave no refresh token or id token.`);
  // Straight from the token endpoint over TLS, so the id token's claims are the provider's own.
  const claims = JSON.parse(Buffer.from(reply.id_token.split(".")[1]!, "base64url").toString()) as { email?: string };
  if (!claims.email) throw new Error(`${provider} did not say which address this is.`);
  return { email: claims.email, refreshToken: reply.refresh_token };
}

function key(): Buffer {
  const value = env().MAIL_TOKEN_KEY;
  if (!value) throw new Error("MAIL_TOKEN_KEY is not set.");
  return Buffer.from(value, "base64");
}

/** AES-256-GCM: iv, tag and ciphertext, each base64url, joined by dots. */
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function open(sealed: string): string {
  const [iv, tag, body] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv!);
  decipher.setAuthTag(tag!);
  return Buffer.concat([decipher.update(body!), decipher.final()]).toString("utf8");
}

/** The message request got no answer (a timeout, a dropped line): it may have gone. */
export class MailUnclear extends Error {}

export interface Letter {
  from: string;
  to: string;
  subject: string;
  body: string;
}

/** A plain-text message as RFC 5322, every part that could carry a newline encoded. */
export function mime({ from, to, subject, body }: Letter): string {
  const word = (text: string) => `=?UTF-8?B?${Buffer.from(text, "utf8").toString("base64")}?=`;
  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${word(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(body, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n"),
  ].join("\r\n");
}

/**
 * Sends the letter from the connected account. Returns the refresh token to
 * keep: Microsoft hands out a new one with each use.
 */
export async function send(provider: MailProvider, refreshToken: string, letter: Letter): Promise<string> {
  const reply = await tokenRequest(provider, { grant_type: "refresh_token", refresh_token: refreshToken });
  const auth = { authorization: `Bearer ${reply.access_token}`, "content-type": "application/json" };
  const response = await (provider === "google"
      ? fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
          method: "POST",
          headers: auth,
          body: JSON.stringify({ raw: Buffer.from(mime(letter), "utf8").toString("base64url") }),
          signal: AbortSignal.timeout(15_000),
        })
      : fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
          method: "POST",
          headers: auth,
          body: JSON.stringify({
            message: { subject: letter.subject, body: { contentType: "Text", content: letter.body }, toRecipients: [{ emailAddress: { address: letter.to } }] },
            saveToSentItems: true,
          }),
          signal: AbortSignal.timeout(15_000),
        })
  ).catch((error: unknown) => {
    throw new MailUnclear(`${provider} gave no answer: ${String(error)}`);
  });
  if (!response.ok) throw new Error(`${provider} refused the message (${response.status}): ${await response.text()}`);
  return reply.refresh_token ?? refreshToken;
}
