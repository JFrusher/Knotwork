"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Push-to-talk: the browser's own speech recognition for the words, and the
 * microphone's loudness for the animation.
 *
 * Firefox has no speech recognition, so there `supported` is false and no mic
 * is offered — by design, not a fallback.
 */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useVoice(onFinal: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [level, setLevel] = useState(0);
  const recognition = useRef<Recognition | null>(null);
  const said = useRef("");
  const audio = useRef<{ stream: MediaStream; context: AudioContext; frame: number } | null>(null);
  const finish = useRef(onFinal);
  finish.current = onFinal;

  useEffect(() => setSupported(recognitionCtor() !== null), []);

  const stopAudio = () => {
    if (!audio.current) return;
    cancelAnimationFrame(audio.current.frame);
    audio.current.stream.getTracks().forEach((track) => track.stop());
    void audio.current.context.close();
    audio.current = null;
    setLevel(0);
  };

  const start = useCallback(async () => {
    const Ctor = recognitionCtor();
    if (!Ctor || recognition.current) return;
    said.current = "";
    setTranscript("");

    const rec = new Ctor();
    rec.lang = navigator.language || "en-GB";
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (event) => {
      said.current = Array.from(event.results, (result) => result[0]?.transcript ?? "").join("");
      setTranscript(said.current);
    };
    rec.onerror = () => undefined;
    rec.onend = () => {
      recognition.current = null;
      setListening(false);
      stopAudio();
      if (said.current.trim()) finish.current(said.current.trim());
    };
    recognition.current = rec;
    rec.start();
    setListening(true);

    // Loudness for the glow and the seats. Without permission the words still work.
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Listening may have ended while permission was asked: then nothing would ever stop this mic.
      if (recognition.current !== rec) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      let smooth = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        const rms = Math.min(1, Math.sqrt(sum / samples.length) * 4);
        smooth = smooth * 0.7 + rms * 0.3;
        setLevel(smooth);
        audio.current!.frame = requestAnimationFrame(tick);
      };
      audio.current = { stream, context, frame: requestAnimationFrame(tick) };
    } catch {
      // No microphone level, only words: the seats stay still.
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close();
    }
  }, []);

  const stop = useCallback(() => recognition.current?.stop(), []);

  /** Closes the mic and sends nothing. */
  const cancel = useCallback(() => {
    said.current = "";
    recognition.current?.abort();
  }, []);

  useEffect(
    () => () => {
      recognition.current?.stop();
      stopAudio();
    },
    [],
  );

  return { supported, listening, transcript, level, start, stop, cancel };
}
