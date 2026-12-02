// Canonical vendor invoice alias.
//
// Accounts payable models vendor invoices as `ApInvoice`. Other modules
// (advanced spend intelligence, three-way matching) import the shorter
// `Invoice` name from this path, so expose the same entity class here.
export { ApInvoice as Invoice } from './index';
export type { InvoiceStatus } from './index';
