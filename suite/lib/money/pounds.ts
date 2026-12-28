import type { Event } from "@jfrusher/knotwork";

type Money = Pick<Event, "currency">;

/** A formatter for the couple's own money: whole units, with pence or cents only where there are some. */
export function cashIn({ currency }: Money): (amount: number) => string {
  const code = currency ?? "GBP";
  return (amount) => {
    const places = Math.round(amount * 100) % 100 === 0 ? 0 : 2;
    return amount.toLocaleString("en-GB", { style: "currency", currency: code, currencyDisplay: "narrowSymbol", minimumFractionDigits: places, maximumFractionDigits: places });
  };
}

/** "£", "$" or "€", for a field's label. */
export const symbolOf = (event: Money): string => cashIn(event)(0).replace(/[\d.,\s]/g, "");

/** The planner's own books, which are not any one couple's money. */
export const pounds = cashIn({ currency: "GBP" });
