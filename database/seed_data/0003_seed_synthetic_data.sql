-- =============================================================================
-- ResolveAI — Synthetic Banking IT Seed Data (Phase 2)
-- =============================================================================

insert into public.roles (role_name, description) values
  ('Administrator', 'Platform configuration, user provisioning, and audit governance'),
  ('IT Manager', 'Operational oversight, resolution verification, and analytics'),
  ('IT Support Engineer', 'Incident triage, investigation notes, and recommendation review'),
  ('Specialist', 'Domain specialist investigation and resolution capture'),
  ('Database Administrator', 'Database cluster investigation, query tuning, and resolution capture'),
  ('Network Engineer', 'Switch, gateway, and connectivity diagnostics'),
  ('Read Only User', 'View-only access to incidents, analytics, and verified knowledge')
on conflict (role_name) do nothing;

insert into public.configuration_items (name, ci_type, environment, criticality, description) values
  ('Core Settlement API', 'Application Service', 'PROD-EU-WEST', 'Tier 1 - Mission Critical', 'Handles SWIFT MT103 and interbank clearing settlement orchestration.'),
  ('PostgreSQL Ledger Cluster', 'Database Cluster', 'PROD-EU-WEST', 'Tier 1 - Mission Critical', 'Primary transactional ledger database with synchronous and read replicas.'),
  ('Identity Gateway (ADFS)', 'Authentication Service', 'PROD-GLOBAL', 'Tier 1 - Mission Critical', 'Enterprise SAML/OIDC token issuer for branch tellers and internal portals.'),
  ('Retail Card Switch', 'Network & Switch', 'PROD-EU-WEST', 'Tier 1 - Mission Critical', 'ISO-8583 authorization switch for ATM and POS card networks.'),
  ('Treasury Reporting Portal', 'Application Service', 'PROD-EU-CENTRAL', 'Tier 2 - High', 'End-of-day liquidity reporting and regulatory export portal.'),
  ('Internet Banking Gateway', 'Application Service', 'PROD-GLOBAL', 'Tier 1 - Mission Critical', 'Customer-facing web and mobile banking API edge layer.')
on conflict (name) do nothing;

-- Synthetic banking incidents (aligned with Phase 1 demo dataset)
insert into public.incidents (incident_number, title, description, category, severity, priority, status, configuration_item_id)
select
  v.incident_number,
  v.title,
  v.description,
  v.category,
  v.severity,
  v.priority,
  v.status,
  ci.id
from (values
  ('INC-0042', 'SWIFT Payment Gateway Latency Spike', 'Outbound SWIFT MT103 settlement requests experiencing p99 latency > 2,400ms during peak morning clearing with intermittent HTTP 504 timeouts.', 'Application', 'Critical', 'P1', 'Investigating', 'Core Settlement API'),
  ('INC-0041', 'Core Ledger Read Replica Lag', 'WAL replay lag on read-replica-02 exceeded 1,800ms, holding API worker connections open past timeout limits.', 'Database', 'Critical', 'P1', 'Investigating', 'PostgreSQL Ledger Cluster'),
  ('INC-0040', 'Enterprise SSO Token Refresh Timeout', 'Branch teller applications report intermittent SAML/OIDC token refresh failures after overnight key rotation.', 'Authentication', 'High', 'P2', 'Open', 'Identity Gateway (ADFS)'),
  ('INC-0039', 'ATM Switch ISO-8583 Queue Saturation', 'Retail ATM authorization latency climbed to 1,900ms due to stale keepalive sockets on backup switch uplink.', 'Network', 'Medium', 'P3', 'Resolved', 'Retail Card Switch'),
  ('INC-0018', 'Settlement API Connection Pool Exhaustion', 'Core Settlement API returned HTTP 504 timeouts during morning clearing burst (>800 req/s).', 'Application', 'Critical', 'P1', 'Resolved', 'Core Settlement API')
) as v(incident_number, title, description, category, severity, priority, status, ci_name)
join public.configuration_items ci on ci.name = v.ci_name
on conflict (incident_number) do nothing;

insert into public.resolutions (incident_id, root_cause, resolution_description, is_workaround, permanent_fix_status, is_verified, verified_at)
select
  i.id,
  'HikariCP maxPoolSize=32 saturated under concurrent MT103 batch retries (>800 req/s).',
  'Increased HikariCP maxPoolSize to 64 and enabled exponential circuit-breaker backoff on MT103 retry queue.',
  false,
  'Complete',
  true,
  now()
from public.incidents i
where i.incident_number = 'INC-0018'
and not exists (select 1 from public.resolutions r where r.incident_id = i.id);
