# AI Agent Design

The AI layer is not just a chatbot; it acts as a suite of specialized "Business Operators" that assist users in complex B2B workflows.

## AI Architecture

* **Infrastructure:** Python-based microservices (FastAPI) running asynchronous job queues (Celery/Redis).
* **Models:** Integration with LLMs (e.g., OpenAI GPT-4, Anthropic Claude) for reasoning, combined with specialized embedding models for semantic search and specialized OCR/vision models for document parsing.
* **Data Access:** Read-only access to necessary contextual data, strictly adhering to the same RBAC and isolation rules as the human user requesting the action.

## Agent Types & Responsibilities

### 1. Procurement Agent

* **Supplier Matching:** Recommends the best suppliers for a given BOM item based on specs, past performance, rating, and location.
* **RFQ Drafting:** Automatically generates professional RFQ text based on internal component specs.
* **Price Anomaly Detection:** Flags quotes that are significantly higher or lower than market average or historical data.

### 2. Product Engineer Agent

* **Spec Normalization:** Takes messy unstructured specs (e.g., "12v batt, 4000mah") and normalizes them into standard structured taxonomy attributes (Voltage: 12V, Capacity: 4000mAh).
* **BOM Analysis:** Reviews a BOM graph to identify missing dependencies or recommend alternate components based on availability.

### 3. Document Parser Agent

* **Quote Extraction:** Ingests PDF quotations from suppliers and automatically extracts line items, prices, and lead times to populate the Quote Comparison UI.
* **Compliance Checklist Generation:** Analyzes uploaded certs to ensure they meet required standards.

### 4. Verification & Risk Agent

* **Fraud Detection:** Analyzes signup patterns, IP addresses, and document meta-data to flag potentially fraudulent accounts.
* **Duplicate Listing Detection:** Identifies if the same product or land parcel is listed multiple times by different brokers.

### 5. Sales & Negotiation Assistant

* **Multilingual Chat Translation:** Real-time translation in buyer-supplier chat rooms.
* **Negotiation Summarizer:** Reads a long RFQ discussion thread and provides a 3-bullet summary of the current negotiation state.
