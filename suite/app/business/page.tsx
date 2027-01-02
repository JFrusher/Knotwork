import Link from "next/link";
import { AuthCard, BIG } from "@/components/auth/AuthCard";
import { SignInFailed } from "@/components/shell/SignInFailed";
import { businessKinds, type BusinessKind } from "@/lib/business/access";

const SCREENS: Record<BusinessKind, [href: string, label: string][]> = {
  venue: [["/your-venue", "Your venue"]],
  supplier: [
    ["/booked", "Your bookings"],
    ["/supplier/card", "Your card"],
  ],
  planner: [["/weddings", "Your clients' weddings"]],
};

export default async function BusinessHome() {
  const kinds = await businessKinds();
  if (!kinds) {
    return (
      <AuthCard eyebrow="Knotwork" title="Business" lede="For venues, suppliers and planners.">
        <SignInFailed />
        <Link href="/business/sign-in" className={BIG.primary}>
          Sign in
        </Link>
      </AuthCard>
    );
  }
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
