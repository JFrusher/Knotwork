"use client";

import { useSyncExternalStore } from "react";

/**
 * Where the person put Charis and how big they made her: floating, a box they
 * moved and sized; docked, the column's width. Kept in this browser only, and
 * fitted to the screen as it is now, so a smaller window never loses her.
 */
export type Box = { x: number; y: number; w: number; h: number };
export type Frame = { float: Box | null; dock: number };
type Screen = { width: number; height: number };

const KEY = "knotwork.charis.frame";
export const DOCK_WIDTH = 416; // 26rem, the column she had before it could be sized.
const MIN_W = 360;
const MIN_H = 320;
const MIN_DOCK = 320;
const EDGE = 8;

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));

/** The box, pulled back onto the screen and no smaller than the panel can be used at. */
export function fitBox(box: Box, screen: Screen): Box {
  const w = clamp(box.w, MIN_W, screen.width - 2 * EDGE);
  const h = clamp(box.h, MIN_H, screen.height - 2 * EDGE);
  return { w, h, x: clamp(box.x, EDGE, screen.width - w - EDGE), y: clamp(box.y, EDGE, screen.height - h - EDGE) };
}

/** The docked column: never under 320px, never more than half the screen. */
export const fitDock = (width: number, screen: Screen) => clamp(width, MIN_DOCK, screen.width / 2);

type Snapshot = { frame: Frame; screen: Screen };
let cached: Snapshot | undefined;
const listeners = new Set<() => void>();

function read(): Frame {
  const saved = localStorage.getItem(KEY);
  return saved ? (JSON.parse(saved) as Frame) : { float: null, dock: DOCK_WIDTH };
}

function snapshot(): Snapshot {
  cached ??= { frame: read(), screen: { width: window.innerWidth, height: window.innerHeight } };
  return cached;
}

const SERVER: Snapshot = { frame: { float: null, dock: DOCK_WIDTH }, screen: { width: 1280, height: 800 } };

function notify(next: Snapshot) {
  cached = next;
  for (const listener of listeners) listener();
}

export function setFrame(change: Partial<Frame>): void {
  const frame = { ...snapshot().frame, ...change };
  localStorage.setItem(KEY, JSON.stringify(frame));
  notify({ ...snapshot(), frame });
}

function onResize() {
  notify({ ...snapshot(), screen: { width: window.innerWidth, height: window.innerHeight } });
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("resize", onResize);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("resize", onResize);
  };
}

/** The frame as stored, fitted to the screen now. */
export function usePanelFrame(): { float: Box | null; dock: number; screen: Screen } {
  const { frame, screen } = useSyncExternalStore(subscribe, snapshot, () => SERVER);
  return { float: frame.float && fitBox(frame.float, screen), dock: fitDock(frame.dock, screen), screen };
}

/** Follow one pointer from where it went down; `move` gets how far it has gone. */
export function track(event: React.PointerEvent<HTMLElement>, move: (dx: number, dy: number) => void): void {
  event.preventDefault();
  const target = event.currentTarget;
  const { clientX, clientY, pointerId } = event;
  target.setPointerCapture(pointerId);
  const onMove = (e: PointerEvent) => move(e.clientX - clientX, e.clientY - clientY);
  const onEnd = () => {
    target.removeEventListener("pointermove", onMove);
    target.removeEventListener("pointerup", onEnd);
    target.removeEventListener("pointercancel", onEnd);
  };
  target.addEventListener("pointermove", onMove);
  target.addEventListener("pointerup", onEnd);
  target.addEventListener("pointercancel", onEnd);
}

/** The spring every Charis surface opens and moves with. */
export const SPRING = { type: "spring", stiffness: 380, damping: 34, mass: 0.9 } as const;
