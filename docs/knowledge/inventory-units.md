# Separate boxes from individual units

## Problem

The warehouse export contains two rows for SKU 000482. One warehouse counts boxes and the other counts individual items.

## Method

Review the [inventory mapping](../../examples/conversion/inventory-map.json). It keys each row by its stock ID, treats the SKU as text and keeps the unit with the quantity. From a checkout after [setup](../../README.md#try-it), preview the mapping.

~~~sh
./dist/cli.js convert examples/conversion/inventory.csv stock.json --profile examples/conversion/inventory-map.json --expect 3 --strict --details
~~~

## Verification

EXA 0.4.0, synthetic [inventory CSV](../../examples/conversion/inventory.csv). Expect three valid records and zero omitted values. Confirm the two rows for SKU 000482 remain separate with 24 boxes in East and 72 individual items in West.

## Limits

The mapping preserves the units verbatim. Converting boxes to individual items requires a separately verified quantity per box.
