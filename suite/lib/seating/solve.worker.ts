import { solveAnnealed, whyNot, type SolveInput } from "@jfrusher/knotwork/seating";

/** The new engine, off the page's own thread, so the page stays usable while it plans. With `why`, asks why that wish was missed. */
self.onmessage = ({ data }: MessageEvent<{ key: string; input: SolveInput; why?: number }>) => {
  self.postMessage({ key: data.key, result: data.why === undefined ? solveAnnealed(data.input) : whyNot(data.input, data.why) });
};
