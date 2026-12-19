import type { Metadata } from "next";
import { publicPage } from "@/lib/metadata";
import Link from "next/link";
import { EntityDetails, LegalEmail, LegalPage, type LegalSection } from "@/components/legal/legal-page";
import { isConfirmed, LEGAL_LAST_UPDATED, legalEntity, legalTerms } from "@/lib/legal/entity";

export const metadata: Metadata = publicPage({ title: "Terms of Use", description: "The terms for using the Studio Anju platform as an interior design studio, a member of a studio's team, or a studio's client.", path: "/terms" });

const name = legalEntity.tradingName;

const summary = [
  <>{name} is a platform that interior design studios use to run client projects. These terms apply to studios, their teams and their clients.</>,
  <>If you are a client, your design services come from your studio under your agreement with it. We provide the software.</>,
  <>You own what you put in. We host it and process it only to run the Platform for you.</>,
  <>Artificial intelligence output is a draft for a person to check. Renders are indicative and are not exact for size, colour or finish. Do not rely on either for structural, legal or financial decisions.</>,
  <>Fees are as agreed with each studio. Clients do not pay us to use the Platform.</>,
  <>We give at least {legalTerms.changeNoticeDays} days notice of changes that matter. A studio can leave and take a copy of its data.</>,
  <>Nothing in these terms takes away rights you have under the Australian Consumer Law.</>,
];

const sections: LegalSection[] = [
  {
    title: "About These Terms",
    body: (
      <>
        <p>
          {name} (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) operates the {name} platform, including the studio workspace, the client portal, one time presentation links and online signing pages (together, the &quot;Platform&quot;).
        </p>
        <EntityDetails />
        <p>These terms are an agreement between you and us. You accept them when you first sign in, open a one time link, sign a document online, or otherwise use the Platform. If you do not agree, please do not use the Platform.</p>
        <p>If you use the Platform for a business, you confirm you are allowed to accept these terms for that business.</p>
        <p>
          A studio may also have a separate written agreement with us, for example an order or a proposal that sets out fees. If that agreement and these terms say different things, the separate agreement applies to that studio.
        </p>
      </>
    ),
  },
  {
    title: "Who Is Who",
    body: (
      <>
        <ul>
          <li>
            A <strong>Studio</strong> is an interior design business that uses the Platform to run its projects.
          </li>
          <li>
            A <strong>Studio User</strong> is a person the Studio has invited to its team, such as an admin or a designer.
          </li>
          <li>
            A <strong>Client</strong> is a customer of a Studio who is invited to view, comment on, approve, sign or pay for work through the Platform.
          </li>
        </ul>
        <p>
          The Studio is responsible for its Studio Users, for what it puts in the Platform, and for its dealings with its Clients, suppliers and trades. The Studio decides who is on its team and what each person can do.
        </p>
        <p>
          If you are a Client, your design services, products, prices, deposits, delivery and any refunds are matters between you and your Studio, under your agreement with the Studio. We are not a party to that agreement. We provide the software the Studio uses.
          Questions about your project should go to your Studio.
        </p>
      </>
    ),
  },
  {
    title: "Accounts and Security",
    body: (
      <>
        <ul>
          <li>Accounts are by invitation. You must be at least 18 to have an account.</li>
          <li>Give accurate details and keep them up to date.</li>
          <li>You sign in with a one time code sent to your email, or with a passkey. Keep your email account and your devices secure. Do not share codes, links or passkeys.</li>
          <li>One account is for one person. Do not share an account.</li>
          <li>A one time presentation link is for the person it was sent to. Do not forward it.</li>
          <li>Tell your Studio or us straight away if you think someone else has used your account.</li>
        </ul>
        <p>You are responsible for what is done through your account, except to the extent it results from our failure to take reasonable care of the Platform&apos;s security.</p>
        <p>We keep a history of sign-ins, including the device and an approximate location, to help keep accounts secure. A Studio&apos;s admins can see this history for their team and can sign a person out.</p>
      </>
    ),
  },
  {
    title: "Acceptable Use",
    body: (
      <>
        <p>You must not:</p>
        <ul>
          <li>access, or try to access, a project, a Studio or information that is not yours to see</li>
          <li>interfere with the Platform, test it for weaknesses without our written permission, or get around its security or limits</li>
          <li>upload anything unlawful, defamatory, harassing or obscene, or anything that contains malicious code</li>
          <li>upload content you do not have the right to use, or that infringes someone else&apos;s rights</li>
          <li>record a person, or upload a recording of a person, without the notice or consent the law requires</li>
          <li>use the Platform to send unsolicited marketing or messages that break the Spam Act 2003 (Cth)</li>
          <li>copy, resell or reverse engineer the Platform, or use it to build a competing service, except where the law gives you a right to do so</li>
          <li>use automated tools to extract data from the Platform, other than features we provide for that purpose</li>
          <li>use the Platform in a way that breaks any law.</li>
        </ul>
        <p>If you find a security problem, please tell us and give us reasonable time to fix it before telling anyone else.</p>
      </>
    ),
  },
  {
    title: "Your Content",
    body: (
      <>
        <p>
          &quot;Your Content&quot; is everything you or your Studio put into the Platform. It includes briefs, site addresses, plans, photos, documents, recordings, messages, product selections, supplier and price details, and the designs and presentations a Studio prepares.
        </p>
        <h3>You Keep Ownership</h3>
        <p>
          We do not claim ownership of Your Content. As between a Studio and us, the Studio owns its content. As between a Studio and its Client, ownership of designs and documents is decided by their own agreement. Unless that agreement says otherwise, a Client keeps
          ownership of the photos, plans and documents the Client supplies, and may use the Studio&apos;s designs for the Client&apos;s own project.
        </p>
        <h3>Permission You Give Us</h3>
        <p>
          You give us a non exclusive, royalty free licence to host, copy, store, transmit, display, back up and process Your Content, and to pass it to our service providers, only as needed to provide, secure and support the Platform for you and your Studio. This
          licence ends when Your Content is deleted from the Platform, apart from backup copies that are overwritten in the normal cycle.
        </p>
        <p>We do not sell Your Content. We do not use Your Content to train artificial intelligence models of our own.</p>
        <h3>Your Responsibilities</h3>
        <ul>
          <li>You are responsible for Your Content and for having the rights and permissions needed to put it in the Platform.</li>
          <li>A Studio is responsible for telling its Clients, suppliers and trades how their personal information is handled, and for getting any consent the law requires. This includes consent before recording a meeting, a call or a site visit.</li>
          <li>A Studio is responsible for having permission to use the supplier trade logins, price lists and catalogue material it adds, and for following its suppliers&apos; terms.</li>
          <li>The Platform is a working tool, not an archive. A Studio should keep its own copies of documents it must keep by law.</li>
        </ul>
        <p>We may remove or restrict content that breaks these terms or the law. Where we reasonably can, we will tell the Studio first and say why.</p>
      </>
    ),
  },
  {
    title: "Artificial Intelligence Features",
    body: (
      <>
        <p>
          The Platform includes features that use artificial intelligence (&quot;AI&quot;). Examples are reading documents and plans, drafting briefs, proposals and room schemes, suggesting products, describing photos, making concept images and renders, transcribing
          recordings, drafting visit and meeting notes, and answering questions in the assistant.
        </p>
        <ul>
          <li>
            <strong>AI output is a draft.</strong> It can be wrong, incomplete or out of date. It can misread a document, mishear a recording, or state something that is not true. A person must check it before it is relied on, sent to a supplier or shown to a Client.
          </li>
          <li>
            <strong>The Studio stays responsible.</strong> The Studio is responsible for the briefs, selections, quantities, prices, documents and advice it gives its Clients, whether or not AI helped prepare them.
          </li>
          <li>
            <strong>Do not rely on AI output for structural, legal or financial decisions.</strong> It is not engineering, building, legal, tax, accounting or financial advice. Measurements and plans read by AI must be checked on site before anything is ordered or built.
          </li>
          <li>
            <strong>Transcripts and notes are aids.</strong> They are not a complete or official record of what was said.
          </li>
          <li>
            <strong>Similar output.</strong> AI can produce similar results for different people. We do not promise that AI output is unique, or that copyright exists in it.
          </li>
        </ul>
        <p>
          To run an AI feature, the content needed for that task is sent to the AI service that performs it. These services are overseas. A Studio should only use AI features on content it is permitted to share in this way. Our{" "}
          <Link href="/privacy">Privacy Policy</Link> explains more.
        </p>
      </>
    ),
  },
  {
    title: "Renders, Plans and Product Information",
    body: (
      <>
        <ul>
          <li>
            <strong>Renders and visualisations are indicative.</strong> They show the look and feel of a room. They are not dimensionally exact, and they do not show exact sizes, proportions, colours, textures, finishes or lighting. Products in a render may differ from the
            real item.
          </li>
          <li>
            <strong>Plans and 3D views are for design discussion.</strong> They are not survey, construction or engineering drawings. Check all measurements on site.
          </li>
          <li>
            <strong>Product details come from suppliers.</strong> Descriptions, images, sizes, prices, stock and lead times are gathered from suppliers and their websites and can change or be wrong. An item is confirmed only when the supplier confirms the order.
          </li>
          <li>
            <strong>Colours on screen vary.</strong> Always check a physical sample where colour or finish matters.
          </li>
        </ul>
        <p>Clients should check product details, sizes and prices with their Studio before approving them.</p>
      </>
    ),
  },
  {
    title: "Signing Documents Online",
    body: (
      <>
        <p>The Platform lets a Studio ask a Client to sign a document online, such as a proposal or a final selection.</p>
        <ul>
          <li>
            By signing online you agree to use an electronic signature and to receive the document electronically. You agree that typing your name, ticking the box to agree and, if you choose, drawing a signature is your signature and shows your intention to be bound, as
            provided for by the Electronic Transactions Act 1999 (Cth) and the Electronic Transactions (Queensland) Act 2001 (Qld), or the equivalent law where you are.
          </li>
          <li>
            We record evidence of each signature: the signer&apos;s name and email, the name typed, any drawing, the exact words agreed to, the time, the network address and device, and a fingerprint of the document.
          </li>
          <li>If you would prefer to sign on paper, ask your Studio before you sign.</li>
          <li>
            Some documents cannot lawfully be signed this way, or need a witness. Examples can include deeds, wills, powers of attorney and some dealings with land. The Studio is responsible for deciding whether online signing suits a document. Do not use the Platform
            for documents that need a witness.
          </li>
          <li>The signed document is an agreement between the people who sign it. We are not a party to it and we do not check its contents.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Third Party Services",
    body: (
      <>
        <p>The Platform works with services run by others. Examples are a Studio&apos;s accounting system, the card payment provider, email and text message delivery, AI services, supplier websites and public inspiration boards.</p>
        <ul>
          <li>A Studio chooses whether to connect its accounting system or turn on card payments. When it does, it authorises us to send and receive the information needed for that service.</li>
          <li>Your use of another provider&apos;s service, such as an accounting system or a payment page, is also covered by that provider&apos;s own terms and privacy policy.</li>
          <li>We do not control third party services. They can change, be unavailable or return wrong information. We will take reasonable care in how we connect to them, but we are not responsible for a third party service itself.</li>
          <li>A Studio should check that invoices, bills and payments appear correctly in its accounting system. The accounting system remains the Studio&apos;s financial record.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Messages",
    body: (
      <>
        <p>
          The Platform sends service messages by email and, where a mobile number is held, by text message. Examples are sign-in codes, security notices, a notice that a presentation is ready, signing requests and project messages. These are part of the service. Our{" "}
          <Link href="/privacy">Privacy Policy</Link> explains how to stop text messages.
        </p>
        <p>Messages a Studio sends to its Clients and suppliers through the Platform are sent for that Studio and carry its name. The Studio is responsible for their content and for having any consent the Spam Act 2003 (Cth) requires.</p>
        <p>Email and text messages can be delayed or not arrive. Do not rely on them alone for anything urgent.</p>
      </>
    ),
  },
  {
    title: "Fees, GST and Payments",
    body: (
      <>
        <h3>Studios</h3>
        <ul>
          <li>The fees for the Platform, what they cover, and when they are due are as agreed in writing with each Studio.</li>
          <li>Unless we say otherwise, fees are in Australian dollars and do not include GST. If GST applies, the Studio pays it as well, and we will give a tax invoice.</li>
          <li>We will give at least {legalTerms.changeNoticeDays} days written notice before any fee increase. A fee increase does not apply during a fixed term that has already been agreed. A Studio that does not accept an increase may end its use of the Platform before the increase takes effect.</li>
          <li>
            If an amount that is not genuinely disputed is overdue, we will send a reminder. If it is still unpaid {legalTerms.overdueGraceDays} days after the reminder, we may suspend the Studio&apos;s access until it is paid.
          </li>
          <li>Refunds are available where these terms say so and where the Australian Consumer Law requires.</li>
        </ul>
        <h3>Clients</h3>
        <ul>
          <li>Clients do not pay us to use the Platform.</li>
          <li>Invoices a Client sees in the Platform are issued by the Studio. The amounts, GST and payment terms are set by the Studio.</li>
          <li>
            Where card payment is offered, it is optional. The card is entered on the payment provider&apos;s own secure page and the payment is handled by that provider under its terms. We do not see or store card numbers. A question about a charge, or a request for a
            refund, should go to the Studio.
          </li>
        </ul>
      </>
    ),
  },
  {
    title: "Availability and Support",
    body: (
      <>
        <ul>
          <li>We will provide the Platform with due care and skill.</li>
          <li>We aim to keep the Platform available at all times, but we do not promise it will be uninterrupted or free of errors. It may be unavailable during maintenance, or because of faults at a provider we rely on or events outside our reasonable control.</li>
          <li>Where we can, we will carry out planned maintenance outside Brisbane business hours and give notice of any long interruption.</li>
          <li>
            Signed in users can ask for help through <Link href="/help/support">Contact Support</Link>. We will respond within a reasonable time. Any agreed response times are set out in the Studio&apos;s agreement with us.
          </li>
          <li>We may improve, change or remove features. If we plan to remove a feature a Studio relies on, or make a change that materially reduces the Platform, we will give notice as set out in Changes to the Platform and to These Terms.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Our Intellectual Property",
    body: (
      <>
        <p>We, or our licensors, own the Platform, including its software, design, text, help content and the {name} name and logo. These terms do not transfer any of that to you.</p>
        <p>While you are allowed to use the Platform, we give you a non exclusive, non transferable right to use it for its intended purpose: for a Studio, to run its own business, and for a Client, to take part in the Client&apos;s own project.</p>
        <p>If you send us feedback or ideas about the Platform, we may use them freely and without payment. We will not identify you without your permission.</p>
        <p>We may use information about how the Platform is used, in a form that does not identify any person, Studio or Client, to run and improve the Platform.</p>
      </>
    ),
  },
  {
    title: "Confidentiality",
    body: (
      <>
        <p>
          Each of us may see information of the other that is confidential. For a Studio, this includes its client information, trade prices, supplier discounts and margins. For us, it includes how the Platform works that is not public, and any fees agreed with a Studio.
        </p>
        <p>Each of us agrees to:</p>
        <ul>
          <li>keep the other&apos;s confidential information confidential</li>
          <li>use it only for the purposes of these terms</li>
          <li>share it only with staff, advisers and service providers who need it and who are under a duty to keep it confidential.</li>
        </ul>
        <p>This does not apply to information that is public other than through a breach, that the receiver already lawfully had, or that the law requires to be disclosed. If the law requires disclosure, the party required to disclose will tell the other first where it lawfully can.</p>
        <p>The Platform is built so that Clients never see a Studio&apos;s trade costs, supplier discounts or margins.</p>
      </>
    ),
  },
  {
    title: "Privacy",
    body: (
      <>
        <p>
          Our <Link href="/privacy">Privacy Policy</Link> explains how we handle personal information. It forms part of how we provide the Platform.
        </p>
        <p>
          For personal information a Studio puts into the Platform about its Clients, suppliers and trades, the Studio decides what is collected and why, and we handle it to provide the Platform to the Studio. Each of us will comply with the privacy laws that apply to
          us. If we become aware of a data breach affecting a Studio&apos;s information, we will tell the Studio without delay and give it the information it reasonably needs.
        </p>
      </>
    ),
  },
  {
    title: "Suspension and Ending Access",
    body: (
      <>
        <h3>Ending by You</h3>
        <ul>
          <li>A Studio may stop using the Platform at any time by telling us in writing. Any minimum term or notice period is as agreed in the Studio&apos;s agreement with us.</li>
          <li>A Studio User or Client may stop using the Platform at any time. A Studio can remove a person from its team or from a project at any time.</li>
        </ul>
        <h3>Suspension by Us</h3>
        <p>We may suspend an account, or a Studio&apos;s access, only to the extent and for the time reasonably needed, if:</p>
        <ul>
          <li>we reasonably believe the account has been compromised or is being used to harm the Platform or other people</li>
          <li>there is a serious breach of these terms, or a breach that is not fixed within a reasonable time after we ask</li>
          <li>an undisputed amount remains unpaid as described in Fees, GST and Payments</li>
          <li>the law requires us to.</li>
        </ul>
        <p>We will tell the Studio beforehand where we reasonably can, and otherwise as soon as possible afterwards. We will say why, and we will restore access promptly once the reason has been dealt with.</p>
        <h3>Ending by Us</h3>
        <ul>
          <li>We may end a Studio&apos;s access if the Studio has seriously breached these terms and has not fixed the breach within 14 days of our written notice, or the breach cannot be fixed.</li>
          <li>We may end a Studio&apos;s access for any other reason by giving at least {legalTerms.terminationNoticeDays} days written notice, but not before the end of any fixed term we have agreed, unless the Studio agrees.</li>
          <li>If we end a Studio&apos;s access other than for the Studio&apos;s breach, we will refund any fees paid in advance for the period after access ends.</li>
        </ul>
        <p>Ending access does not affect rights that arose before it ended. Sections that by their nature should continue, such as those about confidentiality, liability and disputes, continue to apply.</p>
      </>
    ),
  },
  {
    title: "Your Data When Access Ends",
    body: (
      <>
        <ul>
          <li>
            For {legalTerms.exportWindowDays} days after a Studio&apos;s access ends, the Studio may ask us for a copy of its content. We will provide it in a commonly used electronic format within a reasonable time. There is no charge for a standard export. If a Studio
            asks for a special format or extra work, we may charge a reasonable fee that we agree with the Studio first.
          </li>
          <li>A Studio may also ask for an export at any time while it uses the Platform.</li>
          <li>
            After the export period, we will delete or de-identify the Studio&apos;s content within a further {legalTerms.deletionDays} days, unless the law requires us to keep it. Backup copies are overwritten in the normal cycle.
          </li>
          <li>Clients who need a copy of their project documents after a Studio stops using the Platform should ask the Studio.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Your Consumer Rights",
    body: (
      <>
        <p>
          Our services come with guarantees that cannot be excluded under the Australian Consumer Law (Schedule 2 to the Competition and Consumer Act 2010 (Cth)). These include guarantees that services will be provided with due care and skill, will be reasonably fit for
          a purpose you have made known, and will be supplied within a reasonable time.
        </p>
        <p>
          <strong>Nothing in these terms excludes, restricts or modifies any guarantee, right or remedy you have under the Australian Consumer Law or any other law that cannot lawfully be excluded, restricted or modified.</strong> Everything else in these terms is to be
          read subject to this section.
        </p>
        <p>For a major failure with a service, you may be entitled to cancel your contract with us and to a refund for the unused part, or to compensation for its reduced value. You may also be entitled to compensation for other reasonably foreseeable loss or damage. If a failure is not a major failure, you are entitled to have it fixed in a reasonable time.</p>
        <p>
          Where the law allows us to limit our liability for a failure to comply with a consumer guarantee, and the services are not of a kind ordinarily acquired for personal, domestic or household use, our liability for that failure is limited, at our choice, to
          supplying the services again or paying the cost of having the services supplied again. This limit does not apply where it would not be fair or reasonable for us to rely on it.
        </p>
      </>
    ),
  },
  {
    title: "Our Liability",
    body: (
      <>
        <p>This section is subject to Your Consumer Rights above. It applies to the extent the law allows.</p>
        <ul>
          <li>
            <strong>Things we are not responsible for.</strong> We are not liable for loss to the extent it is caused by: Your Content; a decision made in reliance on AI output, a render, a plan or supplier product information without the checks these terms ask for; a third
            party service; a Studio&apos;s dealings with its Clients, suppliers or trades; or your breach of these terms.
          </li>
          <li>
            <strong>Indirect loss.</strong> Neither of us is liable to the other for loss of profit, revenue, business or opportunity, or for loss that was not a reasonably foreseeable result of the breach.
          </li>
          <li>
            <strong>Limit for Studios.</strong> Our total liability to a Studio for all claims arising in any 12 month period is limited to the fees the Studio paid or owed us for the Platform for that period.
          </li>
          <li>
            <strong>Shared responsibility.</strong> Each party&apos;s liability is reduced to the extent the other party, or someone it is responsible for, caused or contributed to the loss. Each party must take reasonable steps to reduce its loss.
          </li>
        </ul>
        <p>The limits in this section do not apply to liability for fraud or wilful misconduct, for death or personal injury caused by negligence, to an indemnity in the next section, or to any liability that cannot lawfully be limited.</p>
      </>
    ),
  },
  {
    title: "Indemnities",
    body: (
      <>
        <h3>By a Studio</h3>
        <p>A Studio will compensate us for reasonable loss and cost we incur from a claim made against us by someone else, to the extent the claim arises from:</p>
        <ul>
          <li>the Studio&apos;s content infringing another person&apos;s rights, or</li>
          <li>the Studio&apos;s breach of the law in its use of the Platform, including privacy, recording and spam laws.</li>
        </ul>
        <h3>By Us</h3>
        <p>
          We will compensate a Studio for reasonable loss and cost it incurs from a claim made against it by someone else, to the extent the claim is that the Platform itself, used as these terms allow, infringes that person&apos;s intellectual property rights in Australia.
          This does not cover Your Content, third party services or content, or AI output.
        </p>
        <h3>Conditions for Both</h3>
        <ul>
          <li>The party seeking compensation must tell the other promptly, give reasonable help, and take reasonable steps to reduce the loss.</li>
          <li>The party paying may take over the defence of the claim, acting reasonably, and must not settle it in a way that admits fault for the other without consent.</li>
          <li>The amount is reduced to the extent the party seeking compensation caused or contributed to the loss.</li>
        </ul>
        <p>These indemnities are given by Studios and by us. Clients using the Platform for their own project do not give an indemnity under these terms.</p>
      </>
    ),
  },
  {
    title: "Changes to the Platform and to These Terms",
    body: (
      <>
        <p>We may change these terms, for example when we add features, when the law changes, or to make them clearer.</p>
        <ul>
          <li>The date at the top shows when these terms were last updated.</li>
          <li>
            If a change is likely to matter to you, we will give at least {legalTerms.changeNoticeDays} days notice before it takes effect, by email or by a notice in the Platform. The notice will say what is changing.
          </li>
          <li>We may make a change sooner only where the law or an urgent security reason requires it, or where the change is clearly in your favour or does not affect your rights. We will still tell you.</li>
          <li>
            If you do not accept a change, you may stop using the Platform before it takes effect. A Studio that ends its use for this reason will receive a refund of any fees paid in advance for the period after it stops, and the change will not apply to it in the
            meantime.
          </li>
          <li>If you keep using the Platform after a change takes effect, the changed terms apply from that date.</li>
        </ul>
      </>
    ),
  },
  {
    title: "Disputes and Governing Law",
    body: (
      <>
        <p>
          If you have a concern, please contact us first so we can try to resolve it. Each of us will try in good faith to resolve a dispute by discussion before starting court or tribunal proceedings. This does not stop either of us seeking urgent relief, and it does
          not stop you going to a regulator, a tribunal or a court at any time.
        </p>
        <p>
          These terms are governed by the laws of Queensland, Australia. Each of us submits to the non exclusive jurisdiction of the courts and tribunals of Queensland, and of the courts that hear appeals from them. You are not required to use arbitration.
        </p>
      </>
    ),
  },
  {
    title: "General",
    body: (
      <>
        <ul>
          <li>
            <strong>Events outside our control.</strong> Neither of us is liable for a delay or failure caused by something outside that party&apos;s reasonable control, for as long as it lasts. This does not excuse a payment that is due. If such an event stops us providing
            the Platform for more than 30 days, the Studio may end its use and receive a refund of fees paid in advance for the period not provided.
          </li>
          <li>
            <strong>Transfer.</strong> We may transfer our rights and obligations under these terms to a business that takes over the Platform, if it agrees to honour these terms. We will give notice, and a Studio that objects may end its use. You may transfer your rights
            with our written consent, which we will not unreasonably withhold.
          </li>
          <li>
            <strong>Notices.</strong> We will send notices to the email address on your account or show them in the Platform. Send notices to us at the address in the Contact section.
          </li>
          <li>
            <strong>If part of these terms cannot be enforced.</strong> That part is read down or removed to the extent needed, and the rest continues to apply.
          </li>
          <li>
            <strong>No waiver.</strong> If either of us does not enforce a right straight away, it can still enforce it later.
          </li>
          <li>
            <strong>Whole agreement.</strong> These terms, the Privacy Policy and any separate written agreement with a Studio are the whole agreement about the Platform. This does not limit liability for a misleading statement or any right under the Australian Consumer
            Law.
          </li>
          <li>
            <strong>Relationship.</strong> We are an independent supplier of software. We are not a partner, agent or employee of any Studio, and we do not provide design services to Clients.
          </li>
        </ul>
      </>
    ),
  },
  {
    title: "Contact",
    body: (
      <>
        <p>Questions about these terms, and legal notices:</p>
        <ul>
          <li>
            Email: <LegalEmail value={legalEntity.contactEmail} />
          </li>
          {isConfirmed(legalEntity.registeredAddress) ? (
            <li>Post: {name}, {legalEntity.registeredAddress}</li>
          ) : null}
          <li>
            In the Platform: <Link href="/help/support">Contact Support</Link>, once signed in
          </li>
        </ul>
        <p>If you are a Client with a question about your project, please contact your Studio.</p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      updated={LEGAL_LAST_UPDATED}
      intro="The terms for using the Studio Anju platform as an interior design studio, a member of a studio's team, or a studio's client."
      summary={summary}
      sections={sections}
    />
  );
}
