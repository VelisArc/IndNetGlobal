import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Find Companies | IndNetGlobal",
  description:
    "Discover and compare business partners by location, category, company size, ratings and verification.",
  alternates: { canonical: "/find" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
