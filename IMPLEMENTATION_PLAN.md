# RESOLVEAI
## Final Implementation Plan and Antigravity Build Instructions

**Project:** AI-Powered IT Incident Intelligence and Resolution Platform  
**Document Version:** 1.0  
**Development Environment:** Google Antigravity  
**Primary Database:** Supabase  
**Frontend:** Next.js, React, TypeScript  
**Backend:** Python, FastAPI  

---

# 1. PROJECT OVERVIEW

## 1.1 What We Are Building

ResolveAI is an AI-powered IT Incident Intelligence and Resolution Platform designed to help IT support teams and IT operations departments investigate and resolve incidents faster.

The system will use historical incident records, previous troubleshooting activities, root causes and confirmed resolutions to help IT personnel understand and resolve new incidents.

The primary objective is:

**To significantly reduce IT incident resolution time by using artificial intelligence to learn from historical incidents, identify similar problems, recommend evidence-based troubleshooting steps and preserve verified solutions for future use.**

ResolveAI should not simply be another incident ticketing system with a chatbot attached.

Its central function is incident intelligence.

## 1.2 The Problem We Are Solving

IT departments repeatedly encounter problems that have occurred before.

For example:

- A banking application becomes unusually slow.
- Users experience transaction timeouts.
- Database connections become exhausted.
- An application server becomes unavailable.
- Network connectivity becomes unstable.
- Users experience authentication failures.

In many organisations, resolving these problems depends heavily on the experience and memory of individual IT personnel.

An engineer may spend hours investigating an issue that another engineer resolved several months earlier.

Knowledge may also be scattered across:
- Previous incident tickets.
- Emails.
- Investigation notes.
- Excel spreadsheets.
- Internal documentation.
- Individual engineers' experience.

ResolveAI will bring this information together and make it searchable and useful during incident investigations.

## 1.3 Core Capabilities

The completed system should be capable of:

1. Recording and managing IT incidents.
2. Understanding incident descriptions and symptoms.
3. Searching historical incidents for similar problems.
4. Retrieving previously confirmed root causes and resolutions.
5. Generating AI-assisted troubleshooting recommendations.
6. Identifying potentially related incidents.
7. Supporting collaborative investigations.
8. Recording investigation activities and findings.
9. Capturing verified resolutions.
10. Improving future recommendations by continuously updating its knowledge base.
11. Providing incident analytics and operational reporting.

---

# 2. ARCHITECTURE AND TECHNOLOGY STACK

The system should follow a modular, API-driven architecture.

Use the C4 Model as the architecture documentation approach, layered architecture to organise the application, and Retrieval-Augmented Generation (RAG) for the AI intelligence component.

Do not introduce unnecessary architectural complexity.

## 2.1 Technology Stack

| Component | Technology | Responsibility |
|---|---|---|
| Development environment | Google Antigravity | AI-assisted development |
| Frontend | Next.js | Application interface |
| UI framework | React | Interactive user interface |
| Programming language | TypeScript | Frontend development |
| Styling | Tailwind CSS | UI styling |
| Backend | Python | Backend development |
| API framework | FastAPI | Backend API services |
| Primary database | Supabase PostgreSQL | Application data storage |
| Authentication | Supabase Auth | User authentication |
| Vector search | Supabase pgvector | Semantic similarity search |
| AI framework | LangChain | Connecting AI models and retrieval components |
| AI orchestration | LangGraph, if justified | Managing complex AI workflows |
| Local LLM runtime | Ollama | Running locally hosted language models |
| Embeddings | Sentence Transformers | Converting text into numerical representations |
| Containerisation | Docker | Packaging application services |

## 2.2 Important Architectural Decisions

### Supabase is the primary database.

Do not introduce a separate database such as MySQL, MongoDB or another PostgreSQL instance.

Supabase will provide:

- PostgreSQL database.
- Authentication.
- Database security policies.
- File storage where required.
- Vector search through pgvector.

### FastAPI is the backend.

The frontend should not communicate directly with the AI model or contain sensitive business logic.

FastAPI should coordinate application operations and communicate with Supabase and the AI services.

### Use RAG rather than immediately fine-tuning an AI model.

The initial AI implementation should use Retrieval-Augmented Generation.

This means:

1. Historical incident information is stored in Supabase.
2. Embeddings are generated from relevant incident information.
3. When a new incident is submitted, its description is converted into an embedding.
4. Supabase searches for semantically similar historical incidents.
5. Relevant historical information is retrieved.
6. The retrieved information is supplied to the language model.
7. The model generates an evidence-based analysis and recommendations.

The system should not require model retraining every time a new incident is resolved.

Instead, verified resolutions should be added to the searchable knowledge base.

### Start with a straightforward AI workflow.

Do not introduce multi-agent systems or complicated orchestration unnecessarily.

Begin with a well-structured RAG pipeline. Introduce LangGraph or other orchestration capabilities only when the application genuinely requires them.

---

# 3. HIGH-LEVEL SYSTEM ARCHITECTURE

The application should contain five major areas.

## 3.1 Presentation Layer

This is what users interact with.

It includes:
- Login.
- Dashboard.
- Incident management.
- AI analysis.
- Similar incident results.
- AI recommendations.
- Investigation workspace.
- Knowledge base.
- Analytics.
- Administration.

Technology: Next.js, React, TypeScript and Tailwind CSS.

## 3.2 Application and Business Logic Layer

This layer manages the actual operations of ResolveAI.

Examples include:
- Creating incidents.
- Updating incident status.
- Assigning incidents.
- Managing investigations.
- Recording resolutions.
- Managing users and permissions.
- Requesting AI analysis.
- Retrieving historical information.

Technology: Python and FastAPI.

## 3.3 AI Intelligence Layer

This is the intelligence engine of ResolveAI.

It should contain:

- Incident text processing.
- Incident classification.
- Embedding generation.
- Semantic similarity search.
- Historical incident retrieval.
- RAG processing.
- Language model interaction.
- Troubleshooting recommendation generation.
- Incident correlation.

Technology: Python, LangChain, Sentence Transformers, Ollama and Supabase pgvector.

## 3.4 Data Layer

Supabase PostgreSQL will store the application's structured information.

It should contain:
- Users and roles.
- Incidents.
- Configuration items.
- Investigations.
- Resolutions.
- AI analyses.
- AI recommendations.
- Incident relationships.
- Embeddings.
- Audit logs.

## 3.5 Infrastructure Layer

This layer manages the environment in which ResolveAI operates.

It includes:
- Application configuration.
- Environment variables.
- Docker services.
- Database connectivity.
- Logging.
- Error handling.
- Deployment configuration.

---

# 4. IMPLEMENTATION ROADMAP

Development should be completed in controlled phases.

Each phase must be tested and reviewed before proceeding to the next.

## PHASE 0 — PROJECT INSPECTION AND PREPARATION

Before writing application code, Antigravity must inspect the available project files and understand the existing work.

The Stitch AI designs and the Phase 1 UI/UX specification should be treated as the primary visual and functional references.

### Tasks

1. Inspect the existing project directory.
2. Identify available Stitch AI designs and exported assets.
3. Review the Phase 1 UI/UX specification.
4. Identify all 13 required screens.
5. Review the proposed technology stack.
6. Prepare the application folder structure.
7. Identify missing design assets or requirements.
8. Produce a detailed technical implementation plan.

### Expected Output

- Project structure proposal.
- Architecture overview.
- Development milestones.
- Database implementation proposal.
- API implementation proposal.
- AI integration proposal.
- List of dependencies.
- Identified risks and outstanding decisions.

**Do not begin full implementation until the architecture and development plan have been reviewed.**

---

## PHASE 1 — FRONTEND AND USER INTERFACE

The first development phase focuses on building the user-facing application.

The Stitch AI designs should guide the implementation.

### Required Screens

1. Login.
2. Dashboard.
3. All Incidents.
4. Report New Incident.
5. Incident Details.
6. AI Incident Analysis.
7. Similar Historical Incidents.
8. AI Recommendations.
9. Investigation Workspace.
10. Incident Correlation.
11. Knowledge Base.
12. Analytics and Reports.
13. Administration.

### Requirements

- Implement the approved designs as functional Next.js pages.
- Use reusable React components.
- Implement the navigation sidebar.
- Implement the top navigation bar.
- Ensure responsive layouts.
- Implement forms, tables, dialogs, tabs and filters.
- Use consistent synthetic incident data.
- Implement the primary incident workflow.
- Provide loading, empty, error and success states.

### Important

The frontend should initially use mock data.

Do not connect the application to Supabase or the AI services until the frontend structure is stable and reviewed.

The user must be able to navigate through the complete incident workflow using demo data.

### Completion Criteria

- All 13 screens are implemented.
- Navigation works.
- The primary incident workflow works.
- Search and filtering work.
- Forms validate.
- UI components are reusable.
- Designs are consistent.
- No important buttons are non-functional.
- The application works across desktop and smaller screens.

---

## PHASE 2 — SUPABASE DATABASE AND BACKEND

This phase introduces the actual application infrastructure.

### 2.1 Supabase Setup

Create and configure the Supabase project.

Use PostgreSQL as the primary database.

Enable the pgvector extension for future AI functionality.

Configure environment variables securely.

### 2.2 Database Design

Create the following tables.

#### A. profiles

Stores application user information.

Suggested fields:
- id
- full_name
- email
- role_id
- department
- is_active
- created_at

The profile ID should reference the corresponding Supabase Auth user.

Do not store user passwords in this table.

#### B. roles

Stores user roles.

Suggested roles:
- Administrator.
- IT Manager.
- IT Support Engineer.
- Database Administrator.
- Network Engineer.
- Read Only User.

Suggested fields:
- id
- role_name
- description
- created_at

#### C. configuration_items

Stores the IT systems and infrastructure components affected by incidents.

Examples:
- Core Banking Application.
- Internet Banking.
- Database Server.
- Application Server.
- Network Infrastructure.
- Authentication Service.

Suggested fields:
- id
- name
- ci_type
- environment
- criticality
- description
- created_at

#### D. incidents

The central incident management table.

Suggested fields:
- id
- incident_number
- title
- description
- category
- severity
- priority
- status
- configuration_item_id
- reported_by
- assigned_to
- created_at
- updated_at
- resolved_at
- closed_at

#### E. investigations

Stores investigation activities.

Suggested fields:
- id
- incident_id
- investigator_id
- findings
- actions_taken
- created_at

#### F. resolutions

Stores confirmed incident resolutions.

Suggested fields:
- id
- incident_id
- root_cause
- resolution_description
- is_workaround
- permanent_fix_status
- is_verified
- verified_by
- verified_at
- created_at

Only verified resolutions should be treated as trusted resolution knowledge by default.

#### G. ai_analyses

Stores AI analysis results.

Suggested fields:
- id
- incident_id
- summary
- classification
- potential_causes
- supporting_incident_ids
- model_name
- prompt_version
- created_at

#### H. ai_recommendations

Stores recommendations generated during an analysis.

Suggested fields:
- id
- analysis_id
- recommendation
- supporting_evidence
- confidence
- status
- created_at

#### I. incident_embeddings

Stores vector representations of incident information.

Suggested fields:
- id
- incident_id
- embedding
- model_name
- embedding_version
- created_at

The embedding dimension must match the selected embedding model.

#### J. incident_relationships

Stores relationships between potentially related incidents.

Suggested fields:
- id
- incident_id
- related_incident_id
- relationship_type
- similarity_score
- verification_status
- created_at

The relationship should support human verification.

#### K. audit_logs

Stores important user and system activities.

Suggested fields:
- id
- user_id
- action
- entity_type
- entity_id
- created_at

### 2.3 Database Relationships

Implement the following relationships:

- One role can have multiple users.
- One user can report multiple incidents.
- One user can be assigned multiple incidents.
- One configuration item can be associated with multiple incidents.
- One incident can have multiple investigations.
- One incident can have multiple resolutions or resolution attempts.
- One incident can have multiple AI analyses.
- One AI analysis can have multiple recommendations.
- One incident can have one or more embeddings, depending on the embedding versioning strategy.
- Incidents can be related to other incidents.
- Users can generate multiple audit log records.

Use proper foreign keys, indexes and constraints.

### 2.4 Security

Implement:

- Supabase authentication.
- Role-based access control.
- Row Level Security policies.
- Secure server-side database operations.
- Input validation.
- Audit logging.

Do not rely on hiding buttons in the frontend to enforce permissions.

All sensitive permissions must be enforced by the backend and database.

### 2.5 FastAPI Backend

Create a separate Python backend.

The backend should expose API endpoints for:

**Authentication and users**
- User profile retrieval.
- User management.
- Role management.

**Incidents**
- Create incident.
- Retrieve incidents.
- Update incident.
- Assign incident.
- Update incident status.
- Retrieve incident details.

**Investigations**
- Add investigation notes.
- Record findings.
- Retrieve investigation history.

**Resolutions**
- Record resolution.
- Verify resolution.
- Retrieve resolution history.

**AI**
- Request incident analysis.
- Retrieve similar incidents.
- Generate recommendations.
- Retrieve AI analysis history.

**Knowledge Base**
- Search historical incidents.
- Retrieve verified resolutions.
- Search known problems.

**Analytics**
- Retrieve incident metrics.
- Calculate resolution time.
- Retrieve incident trends.

### Completion Criteria

- Supabase is connected.
- Database tables are created.
- Relationships and constraints work.
- Authentication works.
- Permissions are enforced.
- FastAPI communicates with Supabase.
- Frontend communicates with FastAPI.
- The primary incident workflow uses real database records.

---

## PHASE 3 — AI INCIDENT INTELLIGENCE ENGINE

This is the most important phase of ResolveAI.

The objective is to make historical incident information useful when investigating new incidents.

### 3.1 Historical Knowledge Preparation

The system must be able to process historical incident information.

For the initial implementation, use structured incident records entered into ResolveAI or imported from approved CSV files.

Potential historical information includes:

- Incident title.
- Incident description.
- Symptoms.
- Error messages.
- Affected system.
- Category.
- Root cause.
- Troubleshooting activities.
- Resolution.
- Resolution verification status.

The system should distinguish between verified and unverified information.

### 3.2 Embedding Generation

Use a Sentence Transformers embedding model to convert incident information into numerical representations.

These representations allow the system to search for incidents with similar meanings, even when different words are used.

For example:

Historical incident:
"Users cannot complete transactions because database connections are exhausted."

New incident:
"Banking application is timing out when customers attempt transactions."

Although the descriptions are different, the underlying symptoms may be related.

The embedding model should help identify this relationship.

### 3.3 Vector Search

Use Supabase pgvector to store and search the embeddings.

When a new incident is submitted:

1. Extract the relevant incident information.
2. Generate its embedding.
3. Search the historical incident embeddings.
4. Retrieve the most relevant records.
5. Return the matching incidents with similarity scores.

Similarity scores must not be presented as the probability that two incidents share the same root cause.

### 3.4 Retrieval-Augmented Generation

Implement the RAG workflow using LangChain.

The process should be:

1. Receive a new incident.
2. Process its description and symptoms.
3. Generate an embedding.
4. Search Supabase for similar historical incidents.
5. Retrieve relevant incident records.
6. Retrieve their verified root causes and resolutions.
7. Construct a context containing the retrieved information.
8. Send the context and new incident details to the language model.
9. Generate an analysis.
10. Store the analysis and supporting references.

### 3.5 Language Model Integration

Use Ollama to run a suitable locally hosted language model.

The exact model should be selected after evaluating:

- Hardware requirements.
- Response quality.
- Reasoning ability.
- Context window.
- Response speed.
- Compatibility with the application.

Do not hard-code a specific model throughout the application.

Make the model configurable.

### 3.6 AI Analysis Output

For every new incident, the AI should attempt to provide:

**Incident Summary**
A clear explanation of the reported issue.

**Incident Classification**
The likely category and affected area.

**Potential Root Causes**
Possible explanations based on the incident details and historical evidence.

**Similar Historical Incidents**
Previously recorded incidents that resemble the current problem.

**Supporting Evidence**
The historical records supporting the analysis.

**Recommended Troubleshooting Steps**
Practical actions the IT team can investigate.

**Confidence and Limitations**
An indication of how well-supported the analysis is and what information is missing.

The system must distinguish between:
- Confirmed historical facts.
- AI-generated hypotheses.
- Recommended actions.
- Human-verified findings.

Never present an AI-generated hypothesis as a confirmed root cause.

### 3.7 AI Safety

The AI must not autonomously execute database queries, modify production configurations, restart services or perform other operational actions.

It should recommend and guide.

Authorised IT personnel must review and approve operational actions.

AI recommendations should be evidence-based and should identify their supporting historical incidents wherever possible.

### Completion Criteria

- Embeddings can be generated.
- Embeddings are stored in Supabase.
- Similarity search works.
- Historical incidents are retrieved.
- RAG works.
- Ollama is integrated.
- AI analyses are stored.
- Recommendations include supporting evidence.
- The system distinguishes verified knowledge from AI-generated suggestions.

---

## PHASE 4 — INCIDENT CORRELATION AND INVESTIGATION INTELLIGENCE

This phase extends the AI functionality beyond finding individual similar incidents.

The objective is to identify potentially connected incidents that may indicate a broader underlying problem.

### 4.1 Incident Correlation

ResolveAI should analyse incidents using:

- Similar symptoms.
- Shared affected systems.
- Common error messages.
- Similar incident descriptions.
- Timing and recurrence.
- Shared infrastructure dependencies.

For example:

Several employees report that different banking applications are experiencing intermittent failures.

The system may identify that the incidents share a common infrastructure component.

It should highlight this as a possible relationship for investigation.

### 4.2 Correlation Results

Display:

- Related incidents.
- Similarity scores.
- Shared symptoms.
- Common affected systems.
- Possible common causes.
- Supporting evidence.
- Relationship verification status.

The system must not assume that similar incidents necessarily have the same root cause.

### 4.3 Investigation Workspace

Implement a collaborative investigation area where IT personnel can:

- Add investigation notes.
- Record findings.
- Track troubleshooting activities.
- Assign investigation responsibilities.
- Review AI recommendations.
- Record actions taken.
- Update incident status.
- Capture the final resolution.

### 4.4 Resolution Capture

When an incident is resolved, capture:

- Actual root cause.
- Troubleshooting activities.
- Final resolution.
- Whether the fix is temporary or permanent.
- Whether the resolution has been verified.
- Person responsible for verification.

Only verified resolutions should automatically become trusted historical knowledge.

### Completion Criteria

- Related incidents can be identified.
- Correlation results are displayed.
- Investigation notes are stored.
- Investigation activities are tracked.
- Resolutions can be recorded.
- Verified resolutions become available for future retrieval.

---

## PHASE 5 — KNOWLEDGE MANAGEMENT AND CONTINUOUS IMPROVEMENT

The knowledge base is one of the most important long-term components of ResolveAI.

It should become increasingly useful as more incidents are resolved and verified.

### 5.1 Knowledge Base

The knowledge base should provide searchable access to:

- Historical incidents.
- Confirmed root causes.
- Verified resolutions.
- Known problems.
- Temporary workarounds.
- Permanent fixes.
- Troubleshooting procedures.

### 5.2 Knowledge Lifecycle

The expected process is:

1. An incident is reported.
2. AI retrieves historical information.
3. IT personnel investigate.
4. The incident is resolved.
5. The root cause and resolution are recorded.
6. An authorised person verifies the resolution.
7. The incident becomes eligible for trusted knowledge retrieval.
8. Its searchable representation is created or updated.
9. Future incidents can retrieve this information.

### 5.3 Continuous Improvement

The system should improve its usefulness through better historical knowledge.

It should also capture feedback about AI recommendations.

For example:

- Was the recommendation accepted?
- Was it useful?
- Did it lead to the correct resolution?
- Was it irrelevant?
- Was the actual root cause different?

This information can be used to evaluate and improve the system.

Do not automatically treat accepted recommendations as successful resolutions.

### Completion Criteria

- Knowledge can be searched.
- Verified resolutions are retrievable.
- New verified resolutions are indexed.
- Recommendation feedback is recorded.
- Historical knowledge can be corrected and updated.

---

## PHASE 6 — ANALYTICS, SECURITY AND OPERATIONAL READINESS

This phase focuses on making ResolveAI suitable for real IT operations.

### 6.1 Analytics

Implement dashboards showing:

- Total incidents.
- Open incidents.
- Critical incidents.
- Resolved incidents.
- Average resolution time.
- Mean Time to Resolve (MTTR).
- Incident volume by category.
- Recurring incidents.
- Common root causes.
- Incident trends.
- AI recommendation acceptance.
- Resolution success rates.

Metrics must be calculated from actual application records.

Do not use hard-coded sample metrics in the production application.

### 6.2 Security Hardening

Review:

- Authentication.
- Role-based permissions.
- Database security.
- Row Level Security.
- API security.
- Input validation.
- Audit logs.
- Secret management.
- Error handling.
- Data access restrictions.

Use synthetic data during development.

Do not upload real bank incident records, customer information, credentials, production logs or sensitive infrastructure information without formal organisational approval and appropriate security controls.

### 6.3 Testing

Perform:

**Unit Testing**
Test individual application functions.

**Integration Testing**
Test communication between the frontend, backend, Supabase and AI services.

**AI Testing**
Test whether the system retrieves relevant historical incidents and generates evidence-based recommendations.

**Security Testing**
Test authentication, permissions and unauthorised access attempts.

**End-to-End Testing**
Test the complete incident lifecycle.

### 6.4 Operational Readiness

Document:

- Installation.
- Environment configuration.
- Database setup.
- Backup and recovery.
- Logging.
- Troubleshooting.
- Deployment.
- Model configuration.
- Application maintenance.

---

# 5. COMPLETE INCIDENT WORKFLOW

The following is the central workflow that must work when ResolveAI is completed.

### Step 1 — Incident Reporting

An IT staff member reports an incident.

Example:

"Users are experiencing transaction timeouts when accessing the banking application."

The incident is saved in Supabase.

### Step 2 — Incident Understanding

The backend sends the incident information to the AI intelligence service.

The system extracts relevant information, such as:

- Affected application.
- Symptoms.
- Error messages.
- Incident category.
- Potential technical components involved.

### Step 3 — Historical Search

The embedding model converts the incident information into a numerical representation.

Supabase pgvector searches for similar historical incidents.

### Step 4 — Historical Context Retrieval

The system retrieves relevant incidents and their verified resolutions.

### Step 5 — AI Analysis

The retrieved information is passed to the language model through the RAG workflow.

The model generates:

- Incident summary.
- Potential root causes.
- Similar historical incidents.
- Supporting evidence.
- Troubleshooting recommendations.

### Step 6 — IT Investigation

The IT team reviews the AI analysis and investigates the problem.

The team can add notes, findings and actions to the Investigation Workspace.

### Step 7 — Resolution

The IT team resolves the incident and records the actual root cause and resolution.

### Step 8 — Verification

An authorised person verifies the resolution.

### Step 9 — Knowledge Update

The verified resolution is added to the searchable knowledge base.

### Step 10 — Future Improvement

When a similar incident occurs, ResolveAI can retrieve the newly recorded resolution.

This is how the system becomes increasingly useful over time.

---

# 6. APPLICATION STRUCTURE

Antigravity should organise the project into clearly separated frontend, backend and infrastructure components.

A suggested structure is:

```text
resolveai/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── hooks/
│   ├── services/
│   ├── types/
│   └── public/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── repositories/
│   │   └── main.py
│   │
│   ├── tests/
│   └── requirements.txt
│
├── ai_engine/
│   ├── embeddings/
│   ├── retrieval/
│   ├── rag/
│   ├── prompts/
│   ├── models/
│   └── services/
│
├── database/
│   ├── migrations/
│   ├── seed_data/
│   └── schema/
│
├── infrastructure/
│   ├── docker/
│   └── deployment/
│
├── docs/
│   ├── architecture/
│   ├── api/
│   └── setup/
│
├── .env.example
└── README.md
```

This is a proposed structure. Antigravity may recommend improvements, but it must preserve clear separation between the frontend, backend, database and AI functionality.

---

# 7. DEVELOPMENT RULES FOR ANTIGRAVITY

These rules are mandatory throughout the project.

## 7.1 Do Not Build Everything at Once

Implement the project incrementally.

Complete one phase, test it, review it and then proceed.

Do not generate the entire application in one large implementation exercise.

## 7.2 Explain Technical Decisions

The project owner is not a professional software developer.

Whenever an important technical decision is made:

- Explain what is being introduced.
- Explain why it is needed.
- Explain what it does.
- Explain how it connects to the rest of the application.

Avoid unexplained technical jargon.

## 7.3 Do Not Introduce Unnecessary Technologies

Use the agreed technology stack unless there is a compelling technical reason to change it.

If a change is necessary, explain:

1. The original technology.
2. The proposed replacement.
3. Why the replacement is better.
4. What impact it has on the project.

Do not introduce additional services or databases simply because they are popular.

## 7.4 Maintain Documentation

Maintain:

- README.md.
- Architecture documentation.
- Database documentation.
- API documentation.
- Environment setup instructions.
- Development progress notes.

Documentation must be updated when important architectural decisions change.

## 7.5 Use Environment Variables

Never hard-code:

- Supabase credentials.
- API keys.
- Database passwords.
- Model service credentials.
- Secret keys.

Provide an `.env.example` file containing placeholder values.

Never commit real secrets to Git.

## 7.6 Use Synthetic Data

Until the application has been approved for real organisational use, all development and testing must use synthetic incident information.

## 7.7 Preserve Working Functionality

Before changing existing components:

- Understand their purpose.
- Identify dependencies.
- Avoid unnecessary rewrites.
- Test affected functionality after changes.

## 7.8 Ask Before Making Major Architectural Changes

Antigravity must not independently replace the database, backend framework, AI architecture or major application components without explaining the change and obtaining approval.

---

# 8. IMPORTANT DESIGN PRINCIPLES

ResolveAI must follow these principles.

### Evidence Before Recommendations

AI recommendations should be grounded in retrieved historical information and clearly identified as hypotheses where appropriate.

### Human Oversight

The AI assists IT personnel. It does not replace their authority or independently execute operational changes.

### Verified Knowledge

Unverified resolutions must not automatically become trusted knowledge.

### Explainability

Users should understand why a particular incident was considered similar and what evidence supports a recommendation.

### Security

User permissions and sensitive data must be protected at the application, backend and database levels.

### Modularity

The frontend, backend, database and AI engine should be independently organised and maintainable.

### Scalability

The application should be structured so that future capabilities can be added without redesigning the entire system.

---

# 9. FINAL ACCEPTANCE CRITERIA

ResolveAI will be considered functionally complete when the following workflow can be performed:

1. A user logs in.
2. The user reports a new IT incident.
3. The incident is saved in Supabase.
4. ResolveAI analyses the incident.
5. The system searches historical incidents.
6. Similar incidents are retrieved.
7. Their confirmed root causes and resolutions are presented.
8. AI generates evidence-based troubleshooting recommendations.
9. IT personnel investigate the incident.
10. Investigation activities are recorded.
11. The actual root cause and resolution are captured.
12. The resolution is verified.
13. The verified resolution becomes searchable historical knowledge.
14. A future similar incident can retrieve that knowledge.
15. Incident analytics reflect the actual records in the system.

The system must also provide working user management, access control, knowledge management, incident correlation and reporting.

---

# 10. INITIAL INSTRUCTIONS TO ANTIGRAVITY

You are the lead software architect and development agent responsible for implementing ResolveAI.

Before writing application code, read this entire implementation plan and inspect the existing project directory.

Also inspect the Phase 1 UI/UX specification and the Stitch AI designs supplied with the project.

Your first task is NOT to build the application.

Your first task is to:

1. Understand the product and its objectives.
2. Inspect the available designs and project files.
3. Assess the proposed architecture.
4. Identify missing information and technical risks.
5. Produce a detailed implementation plan.
6. Recommend the exact project structure.
7. Identify the dependencies required.
8. Explain how the frontend, FastAPI backend, Supabase database and AI engine will communicate.
9. Identify the implementation sequence and testing strategy.

Present your findings in plain English.

Clearly distinguish between:
- Decisions already established in this document.
- Decisions that still need to be made.
- Recommendations you are proposing.

Do not start implementing the entire system until the project owner has reviewed and approved your initial assessment.

Once approved, proceed one phase at a time.

**The ultimate objective is to build a functional, secure and maintainable AI-powered incident intelligence platform—not merely a visually attractive frontend or a chatbot that answers questions about IT incidents.**
