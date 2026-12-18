// The templates every studio starts with. They are copied into the studio's own list the first time templates
// are used, can be edited there, and can be reset to the wording below. The signature is added when sending,
// so each one ends with a sign off and no name.

export type TemplateCategory = "client" | "supplier" | "trade" | "internal";

export const categoryLabels: Record<TemplateCategory, string> = { client: "Client", supplier: "Supplier", trade: "Trade", internal: "Internal" };

export type BuiltInTemplate = { key: string; name: string; category: TemplateCategory; subject: string; body: string };

export const builtInTemplates: BuiltInTemplate[] = [
  {
    key: "client-welcome",
    name: "Welcome to Your Project",
    category: "client",
    subject: "Welcome to {project.name}",
    body: "Hi {client.firstName},\n\nThank you for choosing {studio.name}. We are looking forward to working with you on {project.name}.\n\nOver the next week we will put together your brief and a first round of ideas. If anything comes to mind in the meantime, simply reply to this email and it will reach the whole team.\n\nKind regards,",
  },
  {
    key: "client-presentation",
    name: "Your Presentation Is Ready",
    category: "client",
    subject: "{presentation.title} is ready for you",
    body: "Hi {client.firstName},\n\nYour presentation, {presentation.title}, is ready to view:\n{presentation.link}\n\nTake your time looking through it. You can leave a comment on anything and approve each room as you go. We are happy to walk you through it on a call if that is easier.\n\nKind regards,",
  },
  {
    key: "client-invoice-reminder",
    name: "Friendly Invoice Reminder",
    category: "client",
    subject: "Invoice {invoice.number} for {project.name}",
    body: "Hi {client.firstName},\n\nA quick reminder that invoice {invoice.number} for {invoice.amount} was due on {invoice.dueDate}. You can view and pay it here:\n{invoice.link}\n\nIf it is already on its way, thank you, and please ignore this note.\n\nKind regards,",
  },
  {
    key: "client-delivery",
    name: "Delivery Update",
    category: "client",
    subject: "Delivery update for {project.name}",
    body: "Hi {client.firstName},\n\nA quick update on your furniture for {project.name}. The supplier now expects delivery on {delivery.date}.\n\nWe will confirm the exact time with you as soon as it is locked in.\n\nKind regards,",
  },
  {
    key: "client-check-in",
    name: "Checking In",
    category: "client",
    subject: "Checking in on {project.name}",
    body: "Hi {client.firstName},\n\nJust checking in to see how you are feeling about {project.name} so far. Is there anything you would like us to look at again, or any questions we can help with?\n\nKind regards,",
  },
  {
    key: "supplier-quote",
    name: "Quote Request",
    category: "supplier",
    subject: "Quote request for {project.name}",
    body: "Hi {recipient.firstName},\n\nCould you please send us a quote for the items below, including trade pricing, GST, lead times and delivery to {project.address}?\n\n\n\nThank you,",
  },
  {
    key: "supplier-order-follow-up",
    name: "Order Follow Up",
    category: "supplier",
    subject: "Following up on order {order.number}",
    body: "Hi {recipient.firstName},\n\nCould you please confirm the status of order {order.number}, and the expected delivery date for each item?\n\nThank you,",
  },
  {
    key: "supplier-delivery-booking",
    name: "Delivery Booking",
    category: "supplier",
    subject: "Delivery booking for order {order.number}",
    body: "Hi {recipient.firstName},\n\nWe would like to book delivery for order {order.number} to {project.address}. Could you let us know your available days, and whether the delivery includes placement and removal of packaging?\n\nThank you,",
  },
  {
    key: "trade-quote",
    name: "Quote Request for Works",
    category: "trade",
    subject: "Quote request for {project.name}",
    body: "Hi {recipient.firstName},\n\nWe have some work coming up at {project.address} and would love a quote from {trade.company}. The scope is below, and plans are attached.\n\n\n\nCould you let us know your availability over the next few weeks and when you could come out to measure up?\n\nThank you,",
  },
  {
    key: "trade-site-access",
    name: "Site Access Details",
    category: "trade",
    subject: "Site access for {project.name}",
    body: "Hi {recipient.firstName},\n\nHere are the access details for {project.address}:\n\nArrival time: \nParking: \nKeys or access code: \nOn site contact: {designer.name}\n\nPlease let us know if anything changes on your side.\n\nThank you,",
  },
  {
    key: "trade-schedule",
    name: "Schedule Confirmation",
    category: "trade",
    subject: "Confirming your booking for {project.name}",
    body: "Hi {recipient.firstName},\n\nThank you for fitting us in. Just confirming you are booked for {project.address} on {booking.date}. Please reply to let us know that still suits.\n\nThank you,",
  },
  {
    key: "internal-handover",
    name: "Handover Note",
    category: "internal",
    subject: "Handover: {project.name}",
    body: "Hi team,\n\nA quick handover for {project.name} ({project.code}).\n\nWhere it is up to: \nWaiting on: \nNext steps: \n\nThanks,",
  },
];

export function builtInTemplate(key: string | null | undefined): BuiltInTemplate | undefined {
  return builtInTemplates.find((t) => t.key === key);
}
