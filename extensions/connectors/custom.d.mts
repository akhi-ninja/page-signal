import type { ConnectorField } from './index.mjs';

export interface CustomConnectorConfig {
  id: string;
  name: string;
  method: 'GET' | 'POST';
  /** HTTPS URL without credentials, query or fragment. */
  endpoint: string;
  mappings: readonly { key: string; path: string }[];
}
export interface CustomConnector extends CustomConnectorConfig { synthetic: true }
export type SimulatedField =
  | (ConnectorField & { status: 'candidate' })
  | { key: string; status: 'missing' };
export function defineCustomConnector(config: CustomConnectorConfig): CustomConnector;
/** Only the supplied response is inspected. No endpoint is called. */
export function simulateCustomConnector(config: CustomConnectorConfig, response: object): {
  synthetic: true;
  connectorId: string;
  fields: SimulatedField[];
};
