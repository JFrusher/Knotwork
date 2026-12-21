const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 3 + (i % 4),
  fall: 9 + (i % 7) * 1.5,
  delay: -((i * 1.3) % 12),
}));

/** Snow behind the content in winter only; CSS hides it otherwise and for anyone who asked for less motion. */
export function Snowfall() {
  return (
    <div aria-hidden className="snowfall pointer-events-none absolute inset-0 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="flake"
          style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.fall}s`, animationDelay: `${f.delay}s` }}
        />
      ))}
    </div>
  );
}
