import Link from "next/link";
import { AuthCard, BIG } from "@/components/auth/AuthCard";
import { SignInFailed } from "@/components/shell/SignInFailed";

/** What a business screen shows to nobody signed in. */
export function SignInPrompt() {
  return (
    <AuthCard eyebrow="Knotwork" title="Business" lede="For venues, suppliers and planners.">
      <SignInFailed />
      <Link href="/business/sign-in" className={BIG.primary}>
        Sign in
      </Link>
    </AuthCard>
  );
}
