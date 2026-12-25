import { invitationCard } from "../../invitation-card";

export { contentType, size } from "../../invitation-card";
export const alt = "You’re invited";

export default function Image() {
  return invitationCard("You're invited", "Our wedding");
}
