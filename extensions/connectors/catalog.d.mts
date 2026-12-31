import type { ConnectorInfo } from './index.mjs';

export interface CatalogOperation {
  id: string;
  method: 'GET';
  endpoint: string;
}
export type CatalogProvider = ConnectorInfo & { authentication: string } & (
  | { status: 'catalog_only'; operations: readonly [] }
  | { status: 'documented'; documentation: string; operations: readonly CatalogOperation[] }
);
/** Descriptive metadata. An entry does not imply a live integration. */
export const providerCatalog: readonly CatalogProvider[];
