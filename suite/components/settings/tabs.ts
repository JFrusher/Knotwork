/** The tabs of Settings. A plain module: the server page checks `?tab=` against it. */
export const TABS = [
  { id: "wedding", title: "Wedding" },
  { id: "tools", title: "Tools & seating" },
  { id: "account", title: "Account, sharing & data" },
  { id: "links", title: "Links" },
  { id: "charis", title: "Charis" },
] as const;
export type TabId = (typeof TABS)[number]["id"];
