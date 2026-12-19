import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { publicPage } from "@/lib/metadata";

export const metadata: Metadata = publicPage({ title: "Privacy Policy", description: "How Studio Anju collects, uses, stores and protects personal information, under the Australian Privacy Principles.", path: "/privacy" });

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="19 December 2026" intro="How Studio Anju collects, uses, stores and protects personal information, under the Australian Privacy Principles.">
      <h2>Who We Are</h2>
      <p>Studio Anju is an interior design studio in Brisbane, Australia. This policy covers the Studio Anju platform, which our team and our clients use to run design projects.</p>

      <h2>What We Collect</h2>
      <ul>
        <li>Account details: your name, email address and, if you give it, a mobile number for text messages.</li>
        <li>Project information: briefs, budgets, room details, plans, photos and voice notes from site visits, inspiration images, comments and approvals.</li>
        <li>Records of what happens on a project, such as who approved an item and when, so decisions are clear later.</li>
        <li>Basic technical information, such as your browser and the pages you visit, to keep the platform secure and working well.</li>
        <li>
          Sign-in records, kept for account security: when you signed in or entered a wrong code, whether you used a code or a passkey, your device and browser, your network (IP) address, and an approximate
          location worked out from that network, such as the city and country. Your studio&apos;s admins can see these records for people in their studio, and you can see your own under Settings, Security.
        </li>
        <li>When you sign a document online: your name, email address, the name you type and any signature you draw, the exact words you agreed to, the time, your internet address and the device and browser you used, with a fingerprint of the document. This is kept as evidence of the signature.</li>
        <li>When you pay an invoice by card: the amount, the time and the payment provider&apos;s reference. Card payments are processed by a payment provider on its own secure page. We never see or store card numbers.</li>
      </ul>

      <h2>How We Use It</h2>
      <ul>
        <li>To run your project: design, sourcing, presentations, ordering and invoicing.</li>
        <li>To sign you in with a one time code or a passkey, and to keep your account secure.</li>
        <li>To send you messages about your project, such as a presentation that is ready to view.</li>
      </ul>
      <p>We do not sell personal information, and we do not use it for advertising.</p>

      <h2>Where It Is Stored</h2>
      <p>Project data and files are stored on servers in Sydney, Australia. Some features use artificial intelligence services, such as reading a plan or making a render. The content needed for that task is sent to those services, which may process it outside Australia. Email and text messages are delivered by specialist providers.</p>
      <p>Photos and voice notes our designers take on site during a visit to your home are stored privately with your project and are not shared outside our studio. To turn a visit into project notes, voice notes are transcribed and photos are described by artificial intelligence services, which receive only the recordings and photos needed for that task.</p>
      <p>With the agreement of everyone taking part, our designers may record a meeting or call with you, or write notes of it. A recording and its transcript are stored privately with your project and are not shared outside our studio. To write up the meeting, the audio is sent to an artificial intelligence service that turns speech into text, and the transcript and notes are sent to one that drafts a summary. Those services receive only what is needed for that task. A recording or transcript can be deleted from your project on request.</p>

      <h2>How Long We Keep It</h2>
      <p>Sign-in records are kept for 12 months and then deleted.</p>
      <p>A record of each email and text message sent to you, with whether it was delivered, is kept for 12 months and then deleted. Sign in codes and private links are never kept in that record.</p>

      <h2>Cookies</h2>
      <p>We use cookies to keep you signed in and to remember choices such as light or dark mode. We use privacy friendly analytics to understand how the platform is used. We do not use advertising cookies.</p>

      <h2>Keeping It Safe</h2>
      <p>Access is by invitation only. Clients see only their own projects, and never see trade costs or studio margins. Sensitive credentials are encrypted.</p>

      <h2>Your Choices</h2>
      <p>
        You can ask to see or correct the personal information we hold about you, or ask us to delete it, unless we need to keep it by law. Send a request through{" "}
        <Link href="/help/support">Contact Support</Link> once signed in, or contact the studio directly.
      </p>
    </LegalPage>
  );
}
