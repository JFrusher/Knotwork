import Link from "next/link";
import { AuthCard, BIG } from "@/components/auth/AuthCard";
import { SignInPrompt } from "@/components/business/SignInPrompt";
import { businessKinds, type BusinessKind } from "@/lib/business/access";

const SCREENS: Record<BusinessKind, [href: string, label: string][]> = {
  venue: [
    ["/business/venue", "Venue bookings"],
    ["/business/venue/page", "Your venue page"],
  ],
  supplier: [
    ["/business/supplier", "Your bookings"],
    ["/supplier/card", "Your card"],
  ],
  planner: [["/weddings", "Your clients' weddings"]],
};

export default async function BusinessHome() {
  const kinds = await businessKinds();
  if (!kinds) return <SignInPrompt />;
  return (
    <AuthCard eyebrow="Knotwork" title="Your business">
      <ul className="space-y-3">
        {kinds.flatMap((kind) => SCREENS[kind]).map(([href, label]) => (
          <li key={href}>
            <Link href={href} className={BIG.quiet}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </AuthCard>
  );
}
