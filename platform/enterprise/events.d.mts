export interface IntegrationEventInput {id:string;type:string;source:string;subject:string;occurredAt:string;correlationId:string}
export interface IntegrationEvent extends IntegrationEventInput {schemaVersion:'1.0'}
export function createIntegrationEvent(input:IntegrationEventInput):IntegrationEvent;
