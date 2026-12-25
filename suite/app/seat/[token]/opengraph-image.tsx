import { invitationCard } from "../../invitation-card";

export { contentType, size } from "../../invitation-card";
export const alt = "Find your seat";

export default function Image() {
  return invitationCard("Find your seat", "See your table");
}
