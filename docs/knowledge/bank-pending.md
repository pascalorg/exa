# Recognize a pending payment that posts under a new ID

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A restaurant authorization and its final amount can look like two purchases if you append each page independently.

## Method

With an authorized Plaid integration, preserve [transaction state changes](https://plaid.com/docs/transactions/transactions-data/) across the entire sync update. A pending ID can be removed and a posted ID added on another page. Use the posted record’s pending_transaction_id when present. Keep the old observation in history and remove it from active pending totals.

Apply the update only after all pages are present. Store a durable checkpoint with the reconciled state.

## Verification

In an invented update, remove pending P7 for 40 on page one and add posted T9 for 48 referencing P7 on page two. Expect one posted purchase for 48, no active P7 and both observations in history.

## Limits

Some institutions omit pending records or links. A similar merchant and date are hints only. Leave an uncertain pair for review.
