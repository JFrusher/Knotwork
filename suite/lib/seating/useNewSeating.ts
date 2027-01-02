import { create } from "zustand";

/**
 * Whether this wedding has the new seating (the `seating` switch). Off until
 * the server has said it is on, so a page that cannot ask keeps today's.
 */
export const useNewSeating = create<{ on: boolean }>(() => ({ on: false }));
