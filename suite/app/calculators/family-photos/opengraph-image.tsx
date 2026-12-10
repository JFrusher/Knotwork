import { calculatorCard } from "@/lib/seo/shareCard";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function CalculatorImage() {
  return calculatorCard("/calculators/family-photos");
}
