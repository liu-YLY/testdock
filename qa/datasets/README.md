# GeoNames postal samples

The three versioned packs contain 2,000 rows each from GeoNames' US, DE and FR postal files. GeoNames is the source, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit: [GeoNames](https://www.geonames.org/).

`geonames-postal-v1/metadata.json` records the approved archive hashes, source retrieval date (not an asserted source snapshot date), source counts, transformed checksums, and processing/sampling versions. See the [attribution and modification notice](../../licenses/THIRD_PARTY_NOTICES).

The sampling process validates the source hashes and groups rows by their original admin1 code/name, orders each group by SHA-256 of the versioned source row, takes one row per region in repeated sorted turns until the 2,000-row limit, then sorts the selected rows. This deliberately provides region coverage; it does not represent population or geographic distribution. Source line numbers become `rowId`. Postal and admin codes remain strings; absent regions remain `null`.

Modifications: retain country/postal/place/admin1 fields, convert blank admin1 fields to null, add original line IDs, sample and sort deterministically, convert to UTF-8 JSON. No geographic values are invented. The runtime separately synthesizes house/street fields. Geographic source relationships do not establish deliverability, source accuracy, or nationwide coverage. Raw archives are not distributed and no runtime GeoNames call is made.
