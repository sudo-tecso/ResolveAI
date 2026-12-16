export type IncidentSeverity = "Critical" | "High" | "Medium" | "Low";
export type IncidentPriority = "P1" | "P2" | "P3" | "P4";
export type IncidentStatus = "Open" | "Investigating" | "Pending" | "Resolved";
export type IncidentCategory =
  | "Application"
  | "Database"
  | "Authentication"
  | "Network"
  | "Capacity";

export type RecommendationStatus =
  | "Pending review"
  | "Accepted"
  | "Completed"
  | "Rejected";

export type VerificationStatus = "Pending validation" | "Validated" | "Dismissed";

export interface RoleDefinition {
  id: string;
  roleName: string;
  description: string;
  scopeSummary: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  shortName: string;
  initials: string;
  email: string;
  roleId: string;
  roleTitle: string;
  department: string;
  isActive: boolean;
}

export interface ConfigurationItem {
  id: string;
  name: string;
  ciType: string;
  environment: string;
  criticality: "Tier 1 - Mission Critical" | "Tier 2 - High" | "Tier 3 - Standard";
  description: string;
}

export interface TimelineEvent {
  id: string;
  timestampUtc: string;
  title: string;
  detail: string;
  actor: string;
}

export interface InvestigationNote {
  id: string;
  incidentId: string;
  authorName: string;
  authorRole: string;
  timestampUtc: string;
  findings: string;
  actionsTaken: string;
}

export interface ResolutionRecord {
  id: string;
  incidentId: string;
  rootCause: string;
  resolutionDescription: string;
  isWorkaround: boolean;
  permanentFixStatus: "Complete" | "Pending" | "Not Required";
  isVerified: boolean;
  verifiedBy?: string;
  verifiedAtUtc?: string;
  createdAtUtc: string;
}

export interface AIHypothesis {
  id: string;
  title: string;
  relevance: "High Relevance" | "Moderate Relevance" | "Low Relevance";
  evidence: string;
}

export interface AIAnalysisRecord {
  id: string;
  incidentId: string;
  summary: string;
  domain: string;
  failureMode: string;
  suggestedPriority: string;
  potentialCauses: AIHypothesis[];
  supportingIncidentIds: string[];
  modelName: string;
  generatedAtUtc: string;
  limitationsNote: string;
}

export interface AIRecommendationItem {
  id: string;
  incidentId: string;
  priorityOrder: number;
  title: string;
  whySuggested: string;
  expectedFinding: string;
  risksAndCautions: string;
  confidence: "High" | "Moderate" | "Low";
  status: RecommendationStatus;
  supportingIncidentId: string;
}

export interface SimilarIncidentMatch {
  incidentId: string;
  similarityScore: number;
  matchingSymptoms: string;
}

export interface Incident {
  id: string;
  incidentNumber: string;
  title: string;
  description: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  priority: IncidentPriority;
  status: IncidentStatus;
  configurationItemId: string;
  affectedSystemName: string;
  environment: string;
  reportedBy: string;
  assignedTo: string;
  reportedAtUtc: string;
  updatedAtUtc: string;
  resolvedAtUtc?: string;
  isHistoricalOnly?: boolean;
  aiStatus: "Demo Analysis Ready" | "Pending Analysis" | "Historical Reference";
  timeline: TimelineEvent[];
  similarMatches?: SimilarIncidentMatch[];
}

export interface CorrelationCluster {
  id: string;
  code: string;
  timeWindowUtc: string;
  title: string;
  suspectedCommonCause: string;
  sharedSystem: string;
  sharedSymptoms: string;
  evidenceSummary: string;
  verificationStatus: VerificationStatus;
  relatedIncidentIds: string[];
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  timestampUtc: string;
}

export interface DemoNotification {
  id: string;
  title: string;
  severity: "critical" | "info" | "success";
  description: string;
  incidentId?: string;
}
