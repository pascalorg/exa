# Keep two transactions that look identical

## Problem

Two purchases at the same café have the same date and amount. Deduplicating those columns erases a legitimate transaction.

## Method

From an EXA checkout after [setup](../../README.md#try-it), run the sample and compare the two café rows with the [original CSV](../../examples/conversion/bank.csv).

~~~sh
./dist/cli.js demo bank-statement
~~~

## Verification

EXA 0.4.0, synthetic USD statement. There are four records. The café rows both show -1234 cents and keep distinct IDs 00002 and 00003.

## Limits

Check that identifiers are stable within the source account. An export without reliable IDs needs a separate reconciliation rule. Keep the original and review possible duplicates before merging.
