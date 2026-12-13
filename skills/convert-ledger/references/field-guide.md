# Ledger field guide

## Bank CSV

Use one account per input. The `bank-statement` fixture has a header row with `id,posted,amount,currency,description`. Preserve IDs as strings, including leading zeros. Keep the posting date as a calendar date in `YYYY-MM-DD`. A posting date by itself supplies no timezone or instant.

Check the meaning of the sign against a known deposit and withdrawal. A card account can have a different convention. Some files split debits and credits into two columns. Require an explicit source mapping for those, and flag rows with both sides populated. [Intuit’s bank CSV guide](https://quickbooks.intuit.com/learn-support/en-us/help-article/bank-transactions/format-csv-files-excel-bank-transactions-quickbooks/L4BjLWckq_US_en_US) illustrates both layouts. If the export lacks stable transaction IDs, seek a richer export. Two legitimate transactions can share a date, amount and description.

Use signed decimal strings in major units, with a period for the decimal separator and no grouping. Confirm locale before adapting a different format. Check minor units with exact decimal or integer arithmetic. Reject excess precision instead of rounding silently. Reconcile the count and sum **per account and currency**. When statement balances cover the same posted rows and period, compare opening balance plus signed movement with the closing balance. Keep pending transactions separate.

Synthetic check for `bank.csv` — four USD IDs, one credit of 100000 cents, three debits totaling 99999 cents and a signed movement of +1 cent. Keep both café purchases. Their stable IDs differ. The fixture contains no independent closing balance.

## OFX and unfamiliar formats

The CSV profile consumes a prepared table. Preserve the original OFX and use a trusted, version-aware reader in isolation or request an equivalent native CSV. Never rename OFX to CSV or flatten markup with regular expressions. If no trustworthy reader is available, report the format and missing adapter.

- Namespace `FITID` by financial institution and account. Carry corrections, reversals and links to previous records into a separate review if the destination cannot represent them. A correction indicating deletion never authorizes deleting source history.
- Retain the original posted timestamp and offset before extracting the agreed local posting date. Preserve the signed statement amount and currency. Retain any original-currency amount or rate separately.
- Compare requested intervals with returned intervals. OFX uses inclusive `DTSTART` and exclusive `DTEND`. A returned start later than requested can indicate a gap. Reconcile overlaps by scoped ID and compare values for changed records. Do not infer coverage from the first and last rows.

See the Financial Data Exchange [OFX Banking 2.3 specification, sections 3.2.3 and 3.2.7](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-Banking-Specification-v2.3.pdf#page=86) and [statement corrections in OFX 2.2](https://financialdataexchange.org/common/Uploaded%20files/OFX%20files/OFX%202.2.pdf#page=225).

## Stripe Charges

The `stripe-charges` input is a flat JSON array of Charge objects. For an authorized [charge listing](https://docs.stripe.com/api/charges/list), the host must collect each page’s `data` array under the same account, mode and filters. Follow [Stripe’s pagination contract](https://docs.stripe.com/api/pagination) through the terminal page. A single local conversion does not fetch subsequent pages. Preserve evidence of page coverage separately.

- Check the [Charge object](https://docs.stripe.com/api/charges/object) type, ID and status. Interpret `created` as Unix seconds and normalize to UTC. Keep charge, refund, balance transaction and payment intent IDs distinct.
- Treat `amount` as the intended amount. Compare `amount_captured` and `amount_refunded` separately. A false `refunded` flag can coexist with a partial refund. The aggregate alone cannot reconstruct individual [refund events](https://docs.stripe.com/api/refunds/object).
- Compare totals separately by account, mode, currency and status. A Charge cannot establish fees, payout timing or settlement net. Reconcile those against the provider’s [balance transactions](https://docs.stripe.com/api/balance_transactions/object). Keep the source for unmapped metadata and related objects.

## Currency checks

Use the profile’s explicit currency set. USD, EUR, GBP, CAD and AUD use two decimal places here. JPY uses zero. Uppercase labels consistently. Decimal rescaling keeps the currency unchanged. Never infer an exchange rate. For additional currencies verify the provider, operation and historical rules first. For example, Stripe documents special handling for ISK charges and HUF payouts in its [currency guide](https://docs.stripe.com/currencies).

Synthetic check for `stripe.json` — two test-mode charges each carry the integer 1299. One represents JPY 1299 at `2026-01-31T23:59:59Z`. The other represents USD 12.99 at `2026-01-30T13:45:10Z`, with USD 3.00 refunded. Compare these independently. Summing the raw integers across currencies produces a meaningless total.
