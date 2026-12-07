/** The tabs of Settings. A plain module: the server page checks `?tab=` against it. */
export const TABS = [
  { id: "wedding", title: "Wedding" },
  { id: "tools", title: "Tools & seating" },
  { id: "account", title: "Account, sharing & data" },
] as const;
export type TabId = (typeof TABS)[number]["id"];
