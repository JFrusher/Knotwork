import { solve, type SolveInput } from "@jfrusher/knotwork/seating";

/** The engine off the page's own thread, so the page stays usable while it plans. */
self.onmessage = ({ data }: MessageEvent<{ key: string; input: SolveInput }>) => {
  self.postMessage({ key: data.key, result: solve(data.input) });
};
