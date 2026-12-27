import { emailIn, phoneIn, type Message } from "@/lib/planner/couples";

const LINK = "rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold";

/** Call or text the number in a client's record. */
export function Reach({ contact, name }: { contact: string; name: string }) {
  const phone = phoneIn(contact);
  if (!phone) return null;
  return (
    <span className="flex gap-2">
      <a href={`tel:${phone}`} aria-label={`Call ${name}`} className={LINK}>
        Call
      </a>
      <a href={`sms:${phone}`} aria-label={`Text ${name}`} className={LINK}>
        Text
      </a>
    </span>
  );
}

/** A saved message, ready to send from the planner's own apps. */
export function WriteLinks({ contact, joined, message }: { contact: string; /** Who to email when `contact` gives no address. */ joined: string; message: Message }) {
  const phone = phoneIn(contact);
  return (
    <span className="flex gap-2">
      <a href={`mailto:${emailIn(contact) || joined}?subject=${encodeURIComponent(message.title)}&body=${encodeURIComponent(message.text.replace(/\r?\n/g, "\r\n"))}`} className={LINK}>
        Email it
      </a>
      {phone ? (
        <a href={`sms:${phone}?body=${encodeURIComponent(message.text)}`} className={LINK}>
          Text it
        </a>
      ) : null}
    </span>
  );
}
