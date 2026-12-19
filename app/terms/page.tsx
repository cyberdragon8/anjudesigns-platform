import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { publicPage } from "@/lib/metadata";

export const metadata: Metadata = publicPage({ title: "Terms of Use", description: "The terms for using the Studio Anju platform as a member of our team or as one of our clients.", path: "/terms" });

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="18 December 2026" intro="The terms for using the Studio Anju platform as a member of our team or as one of our clients.">
      <h2>Using the Platform</h2>
      <p>Accounts are by invitation. Keep your sign in details to yourself and let us know straight away if you think someone else has used your account.</p>

      <h2>Designs and Renders</h2>
      <p>Renders and visualisations are indicative. They show the look and feel of a room, not exact sizes, colours or finishes. Always check product details before you approve them.</p>

      <h2>Prices and Availability</h2>
      <p>Prices and stock come from our suppliers and can change. An item is confirmed only once the supplier confirms the order. We will tell you if anything you approved changes.</p>

      <h2>Your Content</h2>
      <p>You keep ownership of the photos, plans and documents you share with us. You give us permission to use them to deliver your project.</p>

      <h2>Our Content</h2>
      <p>Designs, presentations and documents prepared by Studio Anju remain our work. You may use them for your project.</p>

      <h2>Fair Use</h2>
      <p>Do not try to access projects that are not yours, interfere with the platform, or use it for anything unlawful.</p>

      <h2>Contact</h2>
      <p>Questions about these terms can be sent to the studio through the platform or directly.</p>
    </LegalPage>
  );
}
