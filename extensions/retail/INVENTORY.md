# inventory

Pure warehouse and lot records, integer packaging conversion, ordered in-memory stock movement replay, and proposed FEFO allocation. Caller supplies one SKU/warehouse's eligible lots; expiration on as-of date is conservatively excluded. No persistence, reservation, concurrency, transfers, valuation, fractional quantities or food safety certification.

Run `node --test extensions/retail/*.test.mjs`.
