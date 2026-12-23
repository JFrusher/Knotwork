// @vitest-environment jsdom
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { useSay } from "./useWords";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const Line = () => <p>{useSay()("The order of service")}</p>;

test("an American browser takes over the server's page first, then speaks American", async () => {
  // The server has no browser to ask, so it writes the page in UK English.
  const container = document.createElement("div");
  vi.stubGlobal("navigator", undefined);
  container.innerHTML = renderToString(<Line />);
  vi.unstubAllGlobals();

  vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone: "America/New_York" } as Intl.ResolvedDateTimeFormatOptions);
  const mismatched = vi.fn();
  await act(async () => {
    hydrateRoot(container, <Line />, { onRecoverableError: mismatched });
  });

  expect(mismatched).not.toHaveBeenCalled();
  expect(container.textContent).toBe("The program");
});
