# Explain a Stripe deposit after you switch

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A bank deposit can represent many charges, fees, refunds and adjustments. A charge list alone loses the explanation.

## Method

For automatic payouts use the itemized [Stripe reconciliation report](https://docs.stripe.com/reports/payout-reconciliation). Set the range around the balance impact, which can differ from the bank arrival date. Retain payout IDs, transaction references, currency and reporting time zone. For ordinary manual payouts use the [balance report](https://docs.stripe.com/reports/balance) and keep the ledger separate from inferred matches.

## Verification

For a simplified USD payout, two charges of 100 and 50, a refund of 20 and fees of 5 produce 125. Reconcile in integer minor units. Keep other currencies, failed payouts and pending entries separate.

## Limits

This verifies a reporting relationship only. It does not move active subscriptions, payment instruments or credentials. Record unmatched amounts for review.
