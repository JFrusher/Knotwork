"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Charis speaking her answer, when she was spoken to.
 *
 * Only a voice that runs on this device: some browsers' voices send the text
 * to a server to be spoken, and her answers have names in them by then. With no
 * voice on the device she stays quiet, and the answer is there to read.
 */
export function useSpeech() {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const pick = () => {
      const local = speechSynthesis.getVoices().filter((v) => v.localService);
      const language = navigator.language.split("-")[0]!;
      setVoice(local.find((v) => v.lang === navigator.language) ?? local.find((v) => v.lang.startsWith(language)) ?? null);
    };
    pick();
    speechSynthesis.addEventListener("voiceschanged", pick);
    return () => speechSynthesis.removeEventListener("voiceschanged", pick);
  }, []);

  /** Says it, then `after` once she has finished, as when she listens again for the reply. */
  const say = useCallback(
    (text: string, after?: () => void) => {
      if (!voice) return;
      speechSynthesis.cancel();
      // Read as it is meant, not as it is marked up.
      const plain = text.replace(/\*\*/g, "").replace(/^\s*- /gm, "").trim();
      const utterance = new SpeechSynthesisUtterance(plain);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      if (after) utterance.onend = after;
      speechSynthesis.speak(utterance);
    },
    [voice],
  );
  const hush = useCallback(() => {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }, []);

  return { say, hush };
}
