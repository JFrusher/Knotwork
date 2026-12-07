import { redirect } from "next/navigation";

/** The account is a tab of Settings now; old links land there. */
export default function Account() {
  redirect("/settings?tab=account");
}
