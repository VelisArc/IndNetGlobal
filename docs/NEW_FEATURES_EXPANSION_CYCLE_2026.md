# INDNETGLOBAL ECOSYSTEM EXPANSION CYCLE 2026-12

## Executive Summary

This document details the comprehensive ecosystem expansion implemented for the IndNetGlobal B2B procurement platform. The expansion includes critical security, governance, compliance, and advanced identity management features.

---

## NEW MODULES ADDED

### 1. Security Audit Module (`security-audit`)

Comprehensive security event logging and monitoring system.

**Entity: `security_audit_logs`**
- Full audit trail of security events
- Severity levels: low, medium, high, critical
- Investigation workflow with status tracking
- Evidence collection and resolution tracking

### 2. Organization Role Request Module (`organization-role-request`)

Multi-level approval workflow for role assignments within organizations.

**Entity: `iam_organization_role_requests`**
- Support for hierarchical approval chains
- Role-based escalation
- Expiration for temporary role assignments
- Audit trail for all role changes

### 3. Organization Security Settings Module (`organization-security-settings`)

Per-organization configurable security policies.

**Entity: `iam_organization_security_settings`**
- Password policy configuration
- 2FA requirements and methods
- Session security controls
- API key security settings
- Compliance controls (GDPR, ISO27001, SOC2)
- Risk-based authentication
- Custom security policies

---

## NEW API ENDPOINTS

### Organization Security Settings

#### `GET /api/v1/private/iam/organizations/:id/security-settings`
Retrieve security settings for an organization.

**Auth Required:** `org_admin`, `super_admin`, `owner`

**Response:**
```json
{
  "organization_id": "uuid",
  "password_min_length": 8,
  "password_require_uppercase": true,
  "password_require_lowercase": true,
  "password_require_digit": true,
  "password_require_special": true,
  "password_max_age_days": 90,
  "require_2fa_for_all": false,
  "enforce_2fa_for_roles": "admin_only",
  "session_duration_hours": 8,
  "max_concurrent_sessions": 5,
  "account_lockout_enabled": true,
  "max_failed_login_attempts": 5,
  "lockout_duration_minutes": 15,
  "anomaly_detection_enabled": true,
  "risk_based_auth_mode": "adaptive",
  "log_all_access_events": true,
  "...": "additional settings"
}
```

#### `PUT /api/v1/private/iam/organizations/:id/security-settings`
Update security settings for an organization.

**Auth Required:** `org_admin`, `super_admin`, `owner`

**Request Body:** Partial security settings object (all fields optional)

---

### Role Request Management

#### `POST /api/v1/private/iam/role-requests`
Create a role request for a user.

**Auth Required:** `org_admin`, `org_admin`, `super_admin`, `owner`, `procurement_manager`, `approver`

**Request Body:**
```json
{
  "target_user_id": "uuid",
  "requested_role": "org_admin",
  "reason": "Team lead promotion",
  "expiration_hours": 168,
  "requires_2fa_confirmation": true
}
```

**Response:**
```json
{
  "id": "uuid",
  "organization_id": "uuid",
  "requester_id": "uuid",
  "target_user_id": "uuid",
  "requested_role": "org_admin",
  "status": "pending",
  "approval_chain": [...],
  "expires_at": "timestamp",
  "requires_2fa_confirmation": true,
  "created_at": "timestamp"
}
```

#### `GET /api/v1/private/iam/role-requests`
List role requests with filtering.

**Auth Required:** User must be in organization

**Query Parameters:**
- `status`: `pending` | `approved` | `rejected` | `cancelled` | `expired`
- `targetUserId`: Filter by target user
- `page`: Page number (default: 1)
- `limit`: Results per page (default: 20)

#### `GET /api/v1/private/iam/role-requests/my`
Get role requests created by the current user.

**Auth Required:** Any authenticated user

#### `GET /api/v1/private/iam/role-requests/:id`
Get details of a specific role request.

**Auth Required:** Organization member

#### `PUT /api/v1/private/iam/role-requests/:id/approve`
Approve a pending role request.

**Auth Required:** `org_admin`, `super_admin`, `owner`

#### `PUT /api/v1/private/iam/role-requests/:id/reject`
Reject a pending role request.

**Auth Required:** `org_admin`, `super_admin`, `owner`

**Request Body:**
```json
{
  "reason": "Insufficient justification provided"
}
```

#### `DELETE /api/v1/private/iam/role-requests/:id`
Cancel a pending role request.

**Auth Required:** `org_admin`, `super_admin`, `owner`, requester

---

### Security Audit Logging

#### `GET /api/v1/private/admin/security-audit/logs`
List security audit events with filtering.

**Auth Required:** `super_admin`, `org_admin`

**Query Parameters:**
- `severity`: `low` | `medium` | `high` | `critical`
- `eventType`: Filter by event type
- `status`: `open` | `investigating` | `resolved` | `escalated`
- `userId`: Filter by user ID
- `dateFrom`: ISO date string
- `dateTo`: ISO date string
- `page`: Page number (default: 1)
- `limit`: Results per page (default: 50)

#### `GET /api/v1/private/admin/security-audit/logs/:id`
Get details of a specific security event.

**Auth Required:** `super_admin`, `org_admin`

#### `PUT /api/v1/private/admin/security-audit/logs/:id/status`
Update status of a security event.

**Auth Required:** `super_admin`, `org_admin`

**Request Body:**
```json
{
  "status": "resolved",
  "notes": "Further investigation completed",
  "evidence": {
    "source": "login_logs",
    "details": "..."
  }
}
```

#### `GET /api/v1/private/admin/security-audit/summary`
Get security event summary statistics.

**Auth Required:** `super_admin`, `org_admin`

**Response:**
```json
{
  "totalEvents": 1250,
  "bySeverity": {
    "low": 800,
    "medium": 350,
    "high": 80,
    "critical": 20
  },
  "byType": {
    "login.failure": 450,
    "permission.denied": 200,
    "...": "..."
  },
  "openInvestigations": 12,
  "criticalEvents": 20
}
```

#### `GET /api/v1/private/admin/security-audit/search?q=...`
Search security events.

**Auth Required:** `super_admin`, `org_admin`

#### `POST /api/v1/private/admin/security-audit/logs/:id/flag`
Flag an event for investigation.

**Auth Required:** `super_admin`, `org_admin`

**Request Body:**
```json
{
  "reason": "Suspicious IP address detected"
}
```

---

## DATABASE MIGRATIONS REQUIRED

### New Tables

1. **`security_audit_logs`**
   - Primary key: `id` (UUID)
   - Indexes: `organization_id`, `event_type`, `user_id`, `ip_address`, `severity`, `created_at`

2. **`iam_organization_role_requests`**
   - Primary key: `id` (UUID)
   - Indexes: `organization_id`, `status`, `requester_id`, `target_user_id`

3. **`iam_organization_security_settings`**
   - Primary key: `id` (UUID)
   - Unique index: `organization_id`

---

## INTEGRATION NOTES

### Frontend Integration Points

The new modules expose the following capabilities that should be integrated into the frontend:

1. **Security Settings Panel** (`/workspace/settings/security`)
   - Password policy configuration
   - 2FA management
   - Session controls
   - API key security

2. **Role Management** (`/workspace/roles`)
   - Role request creation
   - Approval workflow
   - Status tracking

3. **Security Center** (`/workspace/security-center`)
   - Security event timeline
   - Investigation dashboard
   - Summary statistics

---

## BACKWARD COMPATIBILITY

All new features are additive and do not modify existing functionality. The API uses standard NestJS patterns with JWT and API key authentication already established.

---

## NEXT PHASE EXPANSION OPPORTUNITIES

1. **Advanced Threat Detection**
   - Machine learning-based anomaly detection
   - Behavioral analysis

2. **Compliance Reporting**
   - GDPR data export automation
   - SOC2 audit trail generation

3. **Identity Governance**
   - Access certification campaigns
   - Segregation of duties enforcement

---

*Document Version: 2026.12.01
*Expansion Cycle: MASSIVE ECOSYSTEM EXPANSION CYCLE 2026-12*