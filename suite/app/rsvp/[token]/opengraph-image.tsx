import { invitationCard } from "../../invitation-card";

export { contentType, size } from "../../invitation-card";
export const alt = "Kindly reply";

export default function Image() {
  return invitationCard("Kindly reply", "Will you be there?");
}
