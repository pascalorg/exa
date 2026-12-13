# Recover a custom field in a CRM export

## Problem

The two contacts in the sample have a custom tier. The default HubSpot mapping keeps the company links but skips the tiers. Checking the row count alone misses this.

## Method

In an EXA source checkout after [setup](../../README.md#try-it), compare two previews of the same synthetic file. Review the [custom profile](../../examples/conversion/custom.json) before using it.

~~~sh
./dist/cli.js convert examples/conversion/crm.json team.json --profile hubspot-contacts --strict --details
~~~

The first command exits with status 2. Look for two unmapped values under custom_tier. The second mapping copies the properties object and also extracts the tier.

~~~sh
./dist/cli.js convert examples/conversion/crm.json team.json --profile examples/conversion/custom.json --strict --expect 2 --details
~~~

## Verification

EXA 0.4.0, bundled synthetic [contact response](../../examples/conversion/crm.json). The second preview reports two valid contacts and zero omissions. No destination file is written.

## Limits

The second mapping changes the result structure. Check whether the destination expects nested contact properties. Neither preview proves coverage of a live CRM account.
