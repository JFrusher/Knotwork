"use client";

import { motion, useReducedMotion } from "framer-motion";

const BITS = 12;

/** A small burst of gold for something finished. Nothing moves for someone who asked for less motion. */
export function Burst() {
  if (useReducedMotion()) return null;
  return (
    <div aria-hidden className="relative h-0">
      {Array.from({ length: BITS }, (_, i) => {
        const a = (i / BITS) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className={`absolute top-3 left-1/2 size-1.5 rounded-full ${i % 2 ? "bg-gold" : "bg-ok"}`}
            initial={{ x: 0, y: 0, opacity: 1 }}
            animate={{ x: Math.cos(a) * 70, y: Math.sin(a) * 28, opacity: 0 }}
            transition={{ duration: 0.9, ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}
