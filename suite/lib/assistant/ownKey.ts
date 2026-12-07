import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { z } from "zod";
import type { Key } from "./provider";

/** A key someone brought, as it arrives with a question. Used for that one question and kept nowhere. */
export const ownKeySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("groq"), key: z.string().min(1).max(500) }),
  z.object({ kind: z.literal("openai"), key: z.string().min(1).max(500), base: z.url({ protocol: /^https$/ }).max(300), model: z.string().min(1).max(200) }),
  z.object({ kind: z.literal("anthropic"), key: z.string().min(1).max(500), model: z.string().min(1).max(200) }),
]);

/** Addresses this server must never be pointed at: its own network, and the cloud's. */
const PRIVATE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]] as const)
  PRIVATE.addSubnet(net, bits, "ipv4");
// IPv4 written as IPv6 (::ffff:127.0.0.1) is checked against the IPv4 rules by BlockList itself.
for (const [net, bits] of [["::", 127], ["fc00::", 7], ["fe80::", 10]] as const) PRIVATE.addSubnet(net, bits, "ipv6");

const isPrivate = (address: string) => PRIVATE.check(address, isIP(address) === 6 ? "ipv6" : "ipv4");

/**
 * The key, its address trimmed and checked to be on the public internet, or why not.
 * The server fetches `base` itself, so a private one would let a caller reach inside.
 */
export async function ownKey(raw: z.infer<typeof ownKeySchema>): Promise<{ ok: true; key: Key } | { ok: false; error: string }> {
  if (raw.kind !== "openai") return { ok: true, key: raw };
  const url = new URL(raw.base);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // shortcut: checks the name as it resolves now; a name that resolves differently a moment later (DNS rebinding) is not caught. Pin the address in the fetch if that matters.
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((found) => found.address);
  if (addresses.length === 0) return { ok: false, error: "That address for your AI service could not be found." };
  if (addresses.some(isPrivate)) return { ok: false, error: "That address for your AI service is not on the public internet." };
  return { ok: true, key: { ...raw, base: `${url.origin}${url.pathname}`.replace(/\/+$/, "") } };
}
