/** Busy or broken, so worth asking again. Anything else is an answer that will not change on its own. */
export const isPassing = (status: number): boolean => status === 429 || (status >= 500 && status !== 501);
