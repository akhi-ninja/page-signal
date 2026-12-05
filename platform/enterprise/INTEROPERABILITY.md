# Interoperability developer preview

`./edi-x12` reads a single bare ST/SE transaction and checks control number and segment count. Retail 850/810/856 adapters extract only header references. No ISA/GS envelope support, full transaction validation, line mapping or licensed implementation guide conformance. TypeScript declarations cover the new adapter and events subpaths. The integration event JSON Schema is a portable metadata contract; runtime validation remains authoritative. No HTTP endpoints are provided.
