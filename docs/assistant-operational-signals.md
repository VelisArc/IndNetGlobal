# Assistant operational signals

The workspace assistant derives attention items from live, tenant-scoped data.
Inventory signals count positive-quantity lots with an expiry before the current
UTC day or within the next seven days including today. The receiving signals
count open supplier returns past their expected resolution date and pending
credit claims. Each attention item describes its source and condition.

Invoice signals are limited to workspace owners, administrators and finance
viewers. They count standard and recurring invoices with an outstanding balance,
an active collection status and a due date before the current UTC day. Credit
and debit notes are excluded. These counts are operational prompts and do not
automatically change inventory, returns or invoices.
