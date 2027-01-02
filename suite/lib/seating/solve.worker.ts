import { solveAnnealed, type SolveInput } from "@jfrusher/knotwork/seating";

/** The new engine, off the page's own thread, so the page stays usable while it plans. */
self.onmessage = ({ data }: MessageEvent<{ key: string; input: SolveInput }>) => {
  self.postMessage({ key: data.key, result: solveAnnealed(data.input) });
};
