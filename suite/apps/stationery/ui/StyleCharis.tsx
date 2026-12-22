import Link from "next/link";
import { useRef, useState } from "react";
import { AnswerText } from "@/components/charis/Answer";
import { answerText } from "@/components/charis/Charis";
import { stylesOffered, useCharis } from "@/components/charis/useCharis";
import { mayChange } from "@/lib/assistant/allow";
import { useAllow } from "@/lib/assistant/useAllow";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { paletteOf, withStyle, type Style } from "@/lib/style/style";
import styles from "./OurStyle.module.css";
import { Choice, Swatch } from "./StyleParts";

const START = ["Help us find our style", "Surprise us"];
const NEXT = ["Softer lettering", "Bolder", "Show us three more"];

/**
 * Charis beside the trays, since the Designs window covers her own panel. It
 * is the same conversation: what she offered there can be tried on here. She
 * is asked about the style on show, saved or not.
 */
export function StyleCharis({ style, chosen, tryOn }: { style: Style; chosen: boolean; tryOn: (style: Style) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const available = useCharis((s) => s.available);
  const allowed = mayChange(useAllow(), "style");
  const turns = useCharis((s) => s.turns);
  const status = useCharis((s) => s.status);
  const [draft, setDraft] = useState("");
  if (!available || !allowed) return null;

  // Her last answer about the style, whatever else was asked since, elsewhere.
  const at = turns.findLastIndex((turn, i) => turn.role === "assistant" && (turn.skill ?? turns[i - 1]?.skill) === "style");
  const answer = turns[at];
  const busy = status !== "idle";
  const waiting = busy && at === turns.length - 1;
  const offers = answer && !waiting ? stylesOffered(answer) : [];

  const ask = (text: string) => {
    if (busy || !text.trim()) return;
    const { doc, raw } = useKnotworkStore.getState();
    setDraft("");
    // The button pressed goes while she answers: the keyboard stays in the box.
    input.current!.focus();
    void useCharis.getState().ask(text, // Until they have saved or picked something, what is on show is ours, not theirs.
    { ...doc, style: chosen ? withStyle(doc.style, style) : doc.style }, raw, "our style", { skill: "style", inPlace: true });
  };

  return (
    <section aria-label="Ask Charis about your style" className={styles.charis}>
      <h3 className={styles.title}>Ask Charis</h3>
      {answer ? <p className={styles.note}>{turns[at - 1]!.text}</p> : <p className={styles.note}>Tell her the feel you want, and she puts styles together for you to try.</p>}
      <div role="status">
        {waiting ? (
          <p className={styles.note}>{answer?.steps?.at(-1) ?? "Thinking"}…</p>
        ) : answer?.error ? (
          <p>
            {answer.error} {answer.fix && <Link href={answer.fix.href}>{answer.fix.label}</Link>}
          </p>
        ) : answer ? (
          <AnswerText text={answerText(answer)} />
        ) : null}
      </div>
      {offers.map((offer) => (
        <Choice key={offer.title} on={JSON.stringify(offer.style) === JSON.stringify({ colours: style.colours, lettering: style.lettering, layout: style.layout })} pick={() => tryOn(offer.style)}>
          <Swatch palette={paletteOf(offer.style)} />
          <span>
            <strong>{offer.title}</strong>
            <br />
            {offer.why}
          </span>
        </Choice>
      ))}
      {!busy && (
        <div className={styles.save}>
          {(offers.length > 0 ? NEXT : answer ? [] : START).map((text) => (
            <button key={text} type="button" className={styles.choice} onClick={() => ask(text)}>
              {text}
            </button>
          ))}
        </div>
      )}
      <form
        className={styles.ask}
        onSubmit={(event) => {
          event.preventDefault();
          ask(draft);
        }}
      >
        <input ref={input} type="text" aria-label="Ask Charis" autoComplete="off" placeholder="Relaxed, in a barn, with sage dresses" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <button type="submit" className={styles.primary} aria-disabled={busy || !draft.trim()}>
          Ask
        </button>
      </form>
    </section>
  );
}
