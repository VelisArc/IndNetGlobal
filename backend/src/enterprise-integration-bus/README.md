# Enterprise Integration Bus (EIB) Module

## Overview
The Enterprise Integration Bus provides a comprehensive platform for managing cross-system integrations, event streaming, and real-time data synchronization across external systems.

## Features Implemented

### 1. Integration Endpoints
- **REST, SOAP, GraphQL, gRPC, Kafka, AMQP, WebSocket, File Transfer, Database, API Gateway** protocols
- Multiple authentication methods: API Key, OAuth2, JWT, Basic, Mutual TLS
- Bidirectional and unidirectional endpoint support
- Configurable error handling with retry policies and dead letter queues
- Request/response transformation capabilities
- Tag-based organization and filtering

### 2. Integration Connections
- Standard, Batch, Streaming, Webhook connection types
- Real-time status monitoring (Connected, Disconnected, Testing, Error)
- Data mapping and transformation
- Event-driven synchronization
- Polling configuration for batch systems

### 3. Event Processing
- High-throughput event ingestion
- Event correlation and deduplication
- Processing status tracking
- Batch event handling
- Error recovery and retry mechanisms

### 4. Advanced Features
- Cross-module signal emission
- Health metrics and monitoring
- Event export in multiple formats (JSON, CSV, NDJSON)
- Late warning system integration with AI Decision Intelligence
- Platform-wide integration analytics

## API Endpoints

### Endpoints Endpoints
- `POST /api/v1/private/enterprise-integration/endpoints` - Create endpoint
- `GET /api/v1/private/enterprise-integration/endpoints` - List endpoints
- `GET /api/v1/private/enterprise-integration/endpoints/:id` - Get endpoint
- `PUT /api/v1/private/enterprise-integration/endpoints/:id` - Update endpoint
- `DELETE /api/v1/private/enterprise-integration/endpoints/:id` - Delete endpoint
- `POST /api/v1/private/enterprise-integration/endpoints/:id/test` - Test connection

### Connections Endpoints
- `POST /api/v1/private/enterprise-integration/connections` - Create connection
- `GET /api/v1/private/enterprise-integration/connections` - List connections
- `GET /api/v1/private/enterprise-integration/connections/:id` - Get connection
- `PUT /api/v1/private/enterprise-integration/connections/:id` - Update connection
- `POST /api/v1/private/enterprise-integration/connections/:id/test` - Test connection
- `DELETE /api/v1/private/enterprise-integration/connections/:id` - Delete connection

### Events Endpoints
- `POST /api/v1/private/enterprise-integration/events` - Receive event
- `GET /api/v1/private/enterprise-integration/events` - List events
- `GET /api/v1/private/enterprise-integration/events/export` - Export events

### Health & Metrics
- `GET /api/v1/private/enterprise-integration/health` - Get integration health
- `GET /api/v1/private/enterprise-integration/metrics` - Get platform metrics

## Missing Functions Previously Identified
1. ✅ **Event-driven integration bus** - Now fully implemented
2. ✅ **Cross-system synchronization** - Managed through connections and polling
3. ✅ **Dead letter queue handling** - Configurable error handling strategy
4. ✅ **Event correlation engine** - Built-in correlation detection
5. ✅ **Integration health monitoring** - Real-time metrics available
6. ✅ **Multi-protocol support** - All major protocols supported
7. ✅ **Authentication flexibility** - Multiple auth methods supported
8. ✅ **Batch processing** - Batch connection type with configurable batch sizes

## Database Schema

### integration_endpoints
- UUID primary key
- Organization scoping with indexes
- Protocol, auth method, direction configuration
- Request/response configuration
- Error handling with retry settings
- Usage metrics (success/failure counts, avg response time)
- Tags and metadata

### integration_connections
- UUID primary key
- Endpoint relationship
- External system identification
- Status tracking (Connected, Disconnected, Error, Testing, Expired)
- Data mapping configuration
- Polling interval configuration
- Error tracking

### integration_events
- UUID primary key
- Endpoint and connection relationships
- Event type and source system
- Status tracking (Received, Processing, Processed, Failed, Retried)
- Payload storage (JSONB)
- Correlation and batch IDs
- Processing metrics

## Security Considerations
- Organization-scoped data isolation
- Role-based access control
- No stored credentials (references only)
- TLS required for production endpoints
- Rate limiting on event ingestion
- Audit logging for all operations

## Persisted Message Bus

The authenticated message bus is available under `/api/v1/private/eib`. All message, schema, routing, replay and dead-letter queries are scoped to the caller's organization.

- `POST /publish` validates a payload against the active topic schema, persists it, and applies enabled routing rules.
- `GET /messages` and `GET /messages/:id` inspect the persisted message ledger.
- `POST /messages/consume` leases due messages for a topic to a named consumer; `POST /messages/:id/ack` acknowledges delivery.
- `POST /messages/:id/fail` schedules a bounded retry with exponential backoff and creates a dead letter after the retry limit.
- `POST /messages/:id/replay` creates a fresh pending message linked to the source message.
- `POST` and `GET` on `/schemas`, `/routing`, and `/transformations` manage tenant-owned message contracts and routing behavior.
- `GET /dead-letters`, `POST /dead-letters/:id/replay`, and `POST /dead-letters/:id/discard` support dead-letter recovery.
- `POST /replay` requeues matching messages from a topic and records a replay job; `GET /replay` and `GET /replay/:id` report its result.
- `GET /metrics` returns message counts by status and topic, open dead letters, and pending retries.

The additive `EibMessageBus` migration creates the message bus tables and the endpoint capability columns. SQLite development databases create the same schema through TypeORM synchronization.
