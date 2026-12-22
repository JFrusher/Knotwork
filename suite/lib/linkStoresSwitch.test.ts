import { expect, test } from "vitest";
import { useGuestLink } from "@/lib/share/guestLink";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useSupplierLinks } from "@/lib/suppliers/links";

test("switching wedding forgets the last wedding's seat finder and supplier links", () => {
  useKnotworkStore.setState({ weddingId: "a" });
  useGuestLink.setState({ weddingId: "a", link: {} as never });
  useSupplierLinks.setState({ weddingId: "a", links: [{}] as never });
  useKnotworkStore.setState({ weddingId: "b" });
  expect(useGuestLink.getState()).toMatchObject({ weddingId: null, link: undefined, problem: null });
  expect(useSupplierLinks.getState()).toMatchObject({ weddingId: null, links: undefined, problem: null });
});
