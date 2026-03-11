**METICURA**

AI-Driven Project Intelligence Platform

**Product Requirements Document (PRD)**

&

**Technical Requirements Document (TRD)**

  ---------------------------- ------------------------------------------
  **Team**                     METICURA

  **Event**                    LOOP Hackathon

  **Version**                  v1.0 --- March 2025

  **Status**                   Draft --- Active Development
  ---------------------------- ------------------------------------------

**1. Executive Summary**

Meticura is an AI-powered Project Intelligence Platform designed to
transform how software teams monitor, analyze, and act on their
development activity. By ingesting data from GitLab (pull requests,
commits, code changes) and combining it with a trained machine learning
model and a real-time LLM assistant, Meticura surfaces risk, predicts
failures, and automates review prioritization --- all in a single
dashboard.

  -----------------------------------------------------------------------
  **Core Value Proposition**

  → PR-Based Risk Prediction: Identify high-risk pull requests before
  they are merged

  → Smart Review Prioritization: Automatically surface the most critical
  reviews using a priority score

  → Dependency Risk Detection: Flag changes that affect shared
  dependencies across teams

  → Automated Decision Recommendations: AI suggests task reallocations
  and reviewer assignments

  → Knowledge Mapping: Build a living map of who knows what --- per file,
  per technology, per version
  -----------------------------------------------------------------------

**2. Product Goals & Problem Statement**

**2.1 Problem Statement**

Software teams generate enormous amounts of signal --- commits, PRs,
code reviews, dependency changes, test results --- but lack tools to
automatically interpret this signal into actionable intelligence. Teams
face:

-   Delayed detection of high-risk merges that cause production issues

-   Unbalanced reviewer assignment --- the same senior engineers review
    everything

-   No visibility into which developers own which parts of the codebase

-   Dependency changes that break downstream systems without warning

-   Manual sprint retrospectives that miss patterns visible in commit
    data

**2.2 Product Goals**

  ------------------------------------------------------------------------
  **Goal**              **Description**                **Success Metric**
  --------------------- ------------------------------ -------------------
  Risk Visibility       Surface PR and task risk       Risk badge accuracy
                        before damage occurs           \> 85%

  Smart Reviews         Auto-assign best reviewer per  Reviewer match rate
                        PR                             \> 80%

  Knowledge Mapping     Map individual expertise from  Coverage of all
                        code history                   active files

  Dependency Safety     Detect risky dependency        Zero missed
                        updates                        critical deps

  AI Chat               Answer team questions about    Response latency \<
                        project health                 3s
  ------------------------------------------------------------------------

**3. System Flow --- End to End**

The following describes the complete data flow from GitLab event to UI
output, as designed by the team:

**Step 1 --- Knowledge Mapping System (Data Input per Individual)**

For each developer (individual), the system collects the following
signals from their GitLab activity:

-   Pull Requests opened, reviewed, and merged

-   New lines of code added

-   Deleted lines of code

-   Files changed (path, module, service)

-   Dependency updates (package.json, requirements.txt, pom.xml, etc.)

-   Test coverage delta per PR

-   Technologies known (inferred from file extensions and commit
    patterns)

-   Versions known (framework/library versions touched)

-   Full commit history with timestamps

**Step 2 --- Data Received**

Raw GitLab webhook payloads are received at the backend via POST
/webhook/gitlab. Each event is parsed, normalized, and stored in
PostgreSQL for downstream processing.

**Step 3 --- Add Dummy / Seed Data**

Since real historical data is limited during the hackathon, the system
generates statistically representative dummy data based on the structure
of received real data. This ensures the ML model has enough training
signal from day one.

**Step 4 --- Process and Train the Model**

A lightweight ML model (scikit-learn RandomForestClassifier or XGBoost)
is trained on the enriched dataset. Features include:

-   Number of files changed

-   Lines added / deleted ratio

-   Number of dependencies updated

-   Test coverage change

-   Reviewer count

-   Time since last commit to same file

-   Author experience score (derived from commit history)

The model outputs: Risk Score (0-100), Risk Level (LOW / MEDIUM / HIGH),
Predicted Merge Safety (SAFE / RISKY)

**Step 5 --- Push Outcomes to UI**

Model predictions and analytics are pushed to the React frontend via:

-   REST API polling every 30 seconds for dashboard refresh

-   WebSocket broadcast for real-time risk alerts when a new PR event
    arrives

-   Risk badge component updates instantly on WebSocket message

**Step 6 --- What the Model Does & What the UI Shows**

  -----------------------------------------------------------------------
  **PR-Based Risk Prediction**

  Rule Engine: PRs \> 2 AND blocked tasks \> 3 = HIGH \| PRs \> 1 OR
  blocked tasks \> 1 = MEDIUM \| else LOW

  ML Layer: Risk score 0-100 based on 8 features trained on historical +
  dummy data

  Output: Colored badge (GREEN/YELLOW/RED) with score breakdown on the
  dashboard
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------
  **Automatically Recommend the Most Qualified Reviewer (PR Review
  Score)**

  For each open PR, the system ranks all team members by their expertise
  score for the changed files

  Expertise score = weighted sum of: commits to same files, lines changed
  in module, recency factor

  Top-ranked reviewer is highlighted in the PR list as \'Recommended
  Reviewer\'
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------
  **Based on Dependency --- Risk Dependency Detection Engine**

  Scans every PR diff for changes to dependency manifests (package.json,
  requirements.txt, etc.)

  Cross-references changed package names against a known
  vulnerability/breakage registry (or simple rule: major version bump =
  HIGH risk)

  Flags dependency-related PRs with a special DEPENDENCY RISK badge
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------
  **Smart Review Prioritization --- Priority Score**

  Computes a Priority Score for each PR = (Risk Score x 0.4) + (Staleness
  x 0.3) + (Dependency Flag x 0.3)

  PRs are sorted by priority score in the Tracker view

  Mentors / team leads see the highest-priority PR at the top
  automatically
  -----------------------------------------------------------------------

  -----------------------------------------------------------------------
  **Automate Decision Recommendations --- AI Suggestions**

  AI engine analyzes workload imbalances and blocked tasks

  Suggests: task reallocations (e.g., move task X from overloaded dev A
  to available dev B)

  Suggests: review reassignments when a reviewer has too many open
  reviews

  Output shown in the AI Chat Widget as proactive recommendations
  -----------------------------------------------------------------------

**4. Functional Requirements**

**4.1 Frontend Features**

  --------------------------------------------------------------------------------------
  **Feature**   **Component**         **Priority**   **Description**
  ------------- --------------------- -------------- -----------------------------------
  Dashboard     Dashboard.jsx         P0             Main view with risk badge, workload
                                                     table, stats cards

  AI Chat       ChatWidget.jsx        P0             Floating chat, calls LLM, answers
  Widget                                             project questions

  Risk Badge    RiskBadge.jsx         P0             GREEN/YELLOW/RED badge with score,
                                                     updates via WebSocket

  Workload      WorkloadTracker.jsx   P1             Table of members, tasks, blocked
  Tracker                                            tasks, open PRs

  PR List /     PRList.jsx            P1             GitLab events with risk flags and
  Tracker                                            reviewer suggestions

  Sidebar       Sidebar.jsx           P1             Links to all pages with live risk
  Navigation                                         dot indicator

  Knowledge Map KnowledgeMap.jsx      P2             Per-developer expertise heatmap by
                                                     file/module
  --------------------------------------------------------------------------------------

**4.2 Backend API Endpoints**

  ---------------------------------------------------------------------------------------
  **Method**   **Endpoint**                    **Description**                 **Auth**
  ------------ ------------------------------- ------------------------------- ----------
  POST         /webhook/gitlab                 Receive GitLab push/MR events,  Webhook
                                               parse, store, trigger risk      secret
                                               recalc                          

  GET          /api/risk-score                 Return latest risk level,       None
                                               score, breakdown                

  POST         /api/chat                       LLM question answering about    None
                                               project state                   

  GET          /api/workload                   Return all team workload        None
                                               records                         

  POST         /api/workload                   Add/update member workload      None
                                               entry                           

  GET          /api/gitlab-events              Last 20 GitLab events for PR    None
                                               list view                       

  GET          /api/knowledge-map              Per-developer file expertise    None
                                               scores                          

  GET          /api/reviewer-suggest/{pr_id}   Top recommended reviewers for a None
                                               PR                              

  WS           /ws                             WebSocket: broadcast            None
                                               risk_update events to all       
                                               clients                         
  ---------------------------------------------------------------------------------------

**5. Technical Requirements Document (TRD)**

**5.1 Tech Stack**

  ---------------------------------------------------------------------------
  **Layer**     **Technology**   **Version**   **Reason**
  ------------- ---------------- ------------- ------------------------------
  Frontend      React + Vite     18.x          Fast HMR, component-based UI

  Styling       Tailwind CSS     3.x           Utility-first, dark theme
                                               support

  Backend       FastAPI (Python) 0.110+        Async, WebSocket support,
                                               OpenAPI docs

  ML Model      scikit-learn /   Latest        Lightweight, fast training on
                XGBoost                        small datasets

  Database      PostgreSQL       15            ACID compliance, JSON support
                                               for event storage

  AI / LLM      OpenAI           API           Project Q&A, decision
                GPT-3.5-turbo                  recommendations

  Realtime      WebSocket        Built-in      Push risk updates to frontend
                (FastAPI)                      instantly

  Container     Docker +         Latest        One-command local deployment
                docker-compose                 

  GitLab        GitLab Webhooks  v4 API        Receive push, MR, pipeline
  Integration                                  events
  ---------------------------------------------------------------------------

**5.2 Database Schema**

**Table: workload**

  --------------------------------------------------------------------------
  **Column**        **Type**           **Description**
  ----------------- ------------------ -------------------------------------
  id                SERIAL PRIMARY KEY Auto-increment identifier

  member_name       TEXT NOT NULL      Developer name

  task_count        INT DEFAULT 0      Total assigned tasks

  blocked_tasks     INT DEFAULT 0      Tasks currently blocked

  open_prs          INT DEFAULT 0      Open pull requests count

  expertise_score   FLOAT DEFAULT 0.0  Computed expertise score from commit
                                       history

  updated_at        TIMESTAMP DEFAULT  Last updated timestamp
                    NOW()              
  --------------------------------------------------------------------------

**Table: risk_log**

  ------------------------------------------------------------------------
  **Column**      **Type**           **Description**
  --------------- ------------------ -------------------------------------
  id              SERIAL PRIMARY KEY Auto-increment identifier

  pr_count        INT                Number of open PRs at time of
                                     calculation

  blocked_count   INT                Number of blocked tasks

  risk_level      TEXT               HIGH / MEDIUM / LOW

  risk_score      INT                Numeric score 0-100

  ml_score        FLOAT              ML model confidence score

  triggered_by    TEXT               What triggered this risk calc
                                     (webhook/manual/cron)

  created_at      TIMESTAMP DEFAULT  Timestamp of risk calculation
                  NOW()              
  ------------------------------------------------------------------------

**Table: gitlab_events**

  -----------------------------------------------------------------------------
  **Column**             **Type**           **Description**
  ---------------------- ------------------ -----------------------------------
  id                     SERIAL PRIMARY KEY Auto-increment identifier

  event_type             TEXT               push / merge_request / pipeline

  author                 TEXT               GitLab username of event author

  branch                 TEXT               Target branch name

  files_changed          JSONB              Array of changed file paths

  lines_added            INT                Lines of code added

  lines_deleted          INT                Lines of code deleted

  dependencies_changed   BOOLEAN DEFAULT    Whether a dependency manifest was
                         FALSE              modified

  message                TEXT               Commit or MR title

  raw_payload            JSONB              Full raw GitLab webhook payload

  received_at            TIMESTAMP DEFAULT  Ingestion timestamp
                         NOW()              
  -----------------------------------------------------------------------------

**Table: knowledge_map**

  ------------------------------------------------------------------------
  **Column**        **Type**           **Description**
  ----------------- ------------------ -----------------------------------
  id                SERIAL PRIMARY KEY Auto-increment identifier

  developer         TEXT               Developer username

  file_path         TEXT               File or module path

  commit_count      INT DEFAULT 0      Number of commits touching this
                                       file

  lines_owned       INT DEFAULT 0      Lines last authored by this
                                       developer

  tech_stack        TEXT\[\]           Array of technologies detected

  expertise_score   FLOAT DEFAULT 0.0  0.0 to 1.0 expertise score for this
                                       file

  last_commit_at    TIMESTAMP          Last time this developer touched
                                       this file
  ------------------------------------------------------------------------

**5.3 ML Model Architecture**

The Risk Prediction Model is a supervised binary classifier trained on
PR-level features. The system uses a two-stage approach:

**Stage 1 --- Rule Engine (Always Active)**

-   IF open_prs \> 2 AND blocked_tasks \> 3 THEN risk = HIGH

-   ELSE IF open_prs \> 1 OR blocked_tasks \> 1 THEN risk = MEDIUM

-   ELSE risk = LOW

**Stage 2 --- ML Model (Trained on Historical + Dummy Data)**

  -------------------------------------------------------------------------------
  **Feature**               **Type**   **Description**
  ------------------------- ---------- ------------------------------------------
  files_changed_count       Integer    Number of files modified in the PR

  lines_added               Integer    Total lines of code added

  lines_deleted             Integer    Total lines of code removed

  add_delete_ratio          Float      Ratio of additions to deletions

  dependencies_updated      Boolean    Whether any dependency manifest was
                            (0/1)      changed

  test_coverage_delta       Float      Change in test coverage percentage

  reviewer_count            Integer    Number of reviewers assigned

  author_experience_score   Float      Author\'s historical reliability score
  -------------------------------------------------------------------------------

Model: RandomForestClassifier (sklearn) \| Output: risk_score (0.0-1.0)
\| Training: seeded dummy + real data \| Retrain: on every 10 new
webhook events

**5.4 Knowledge Mapping Algorithm**

The Knowledge Mapping System builds per-developer expertise profiles
from GitLab commit history:

-   **Formula** expertise_score = (commit_count \* 0.4) + (lines_owned
    \* 0.3) + (recency_factor \* 0.3)

-   **Recency** recency_factor = 1.0 if last commit \< 30 days, 0.5 if
    \< 90 days, 0.1 otherwise

-   **Tech Detection** tech_stack is inferred from file extensions:
    .py=Python, .js/.jsx=JavaScript/React, .java=Java, etc.

-   **Reviewer Suggest** The reviewer recommendation engine ranks
    developers by their expertise_score for the specific files changed
    in a PR

**5.5 Smart Review Priority Score**

Every open PR receives a Priority Score computed as:

  -----------------------------------------------------------------------
  **Priority Score Formula**

  priority_score = (risk_score \* 0.40) + (staleness_score \* 0.30) +
  (dependency_flag \* 0.30)

  staleness_score = hours since PR was opened, normalized 0-1 (max 72
  hours = 1.0)

  dependency_flag = 1.0 if dependencies_changed = TRUE, else 0.0

  PRs are sorted descending by priority_score in the Tracker view

  Priority badge: \> 0.7 = URGENT (RED), 0.4-0.7 = REVIEW SOON (YELLOW),
  \< 0.4 = NORMAL (GREEN)
  -----------------------------------------------------------------------

**5.6 Automated Decision Recommendations (AI Engine)**

The AI engine uses the LLM (GPT-3.5-turbo) with a structured system
prompt that includes the current state of workload and risk data:

  -----------------------------------------------------------------------
  **AI System Prompt Strategy**

  System: \'You are Meticura AI. Current workload data: {workload_json}.
  Current risk: {risk_level}. Open PRs: {pr_count}.\'

  Trigger 1 (Task Reallocation): If any member has blocked_tasks \> 3, AI
  suggests moving a task to least-loaded member

  Trigger 2 (Review Reassignment): If any member has open_prs \> 3, AI
  suggests redistributing reviews

  Trigger 3 (Dependency Alert): If dependency_flag = TRUE on a PR, AI
  proactively warns in chat

  Output rendered as a \'Proactive Suggestion\' card above the chat input
  in ChatWidget
  -----------------------------------------------------------------------

**6. System Architecture**

**6.1 Component Architecture**

  ---------------------------------------------------------------------------
  **Layer**      **Component**   **Technology**     **Responsibility**
  -------------- --------------- ------------------ -------------------------
  Ingestion      GitLab Webhook  FastAPI POST       Receive & normalize
                 Receiver        /webhook/gitlab    GitLab events

  Storage        PostgreSQL DB   PostgreSQL 15      Persist all events,
                                                    workload, risk logs,
                                                    knowledge map

  Processing     Risk Engine     Python rule        Calculate PR risk score
                                 engine + sklearn   and level

  Processing     ML Trainer      scikit-learn       Train model on
                                 RandomForest       historical + seed data

  Processing     Knowledge       Python service     Build per-dev expertise
                 Mapper                             map from commit data

  Processing     Priority Scorer Python service     Compute PR priority score
                                                    for review queue

  AI             LLM Service     OpenAI             Answer questions,
                                 GPT-3.5-turbo      generate recommendations

  Realtime       WebSocket       FastAPI WebSocket  Broadcast risk updates to
                 Manager                            all clients

  Presentation   React Dashboard React 18 +         Main UI with all plugin
                                 Tailwind           components

  Presentation   ChatWidget      React + WebSocket  AI assistant floating
                                                    chat interface
  ---------------------------------------------------------------------------

**6.2 Data Flow Summary**

1.  GitLab fires a webhook on push / MR / pipeline event

2.  FastAPI receives POST /webhook/gitlab, parses payload, stores in
    gitlab_events table

3.  Risk Engine recalculates risk score using rule engine + ML model

4.  Knowledge Mapper updates expertise scores for affected files

5.  WebSocket Manager broadcasts { type: \'risk_update\', level:
    \'HIGH\', score: 82 } to all connected clients

6.  React frontend receives WebSocket message, updates RiskBadge color
    instantly

7.  Dashboard polls /api/risk-score and /api/workload every 30 seconds
    for full refresh

8.  User asks ChatWidget a question --- POST /api/chat --- LLM answers
    using current project context

**7. Non-Functional Requirements**

  -----------------------------------------------------------------------
  **Requirement**    **Target**     **Notes**
  ------------------ -------------- -------------------------------------
  API Response Time  \< 500ms       All REST endpoints except /api/chat

  LLM Response Time  \< 5 seconds   OpenAI API latency dependent

  WebSocket Latency  \< 200ms       From webhook receipt to frontend
                                    update

  Risk Score         \> 85%         Validated against manually labelled
  Accuracy                          test PRs

  Uptime             \> 99% during  Docker health checks, auto-restart
                     hackathon      

  Concurrent Users   \> 10          WebSocket manager supports N
                     simultaneous   connections

  Data Freshness     \< 30 seconds  Max lag between GitLab event and
                                    dashboard update

  Security           Webhook secret All webhook calls validated via
                     validation     X-Gitlab-Token header
  -----------------------------------------------------------------------

**8. Repository Structure to Push**

  ------------------------------------------------------------------------------------------------
  **Path**                                           **Type**   **Description**
  -------------------------------------------------- ---------- ----------------------------------
  frontend/src/plugins/chat/ChatWidget.jsx           React      Floating AI assistant chat

  frontend/src/plugins/tracker/PRList.jsx            React      PR list with priority scores

  frontend/src/plugins/tracker/WorkloadTracker.jsx   React      Team workload table

  frontend/src/plugins/risk/RiskBadge.jsx            React      Risk level badge with WebSocket

  frontend/src/plugins/dashboard/Dashboard.jsx       React      Main dashboard page

  frontend/src/services/api.js                       JS         All API calls centralized

  frontend/src/services/websocket.js                 JS         WebSocket client with reconnect

  backend/main.py                                    Python     FastAPI app entry point

  backend/routers/webhook.py                         Python     GitLab webhook receiver

  backend/routers/risk.py                            Python     Risk score endpoint

  backend/routers/chat.py                            Python     LLM chat endpoint

  backend/routers/workload.py                        Python     Workload CRUD endpoints

  backend/services/risk_service.py                   Python     Rule engine + ML model scoring

  backend/services/llm_service.py                    Python     OpenAI integration

  backend/services/knowledge_service.py              Python     Expertise map computation

  backend/services/priority_service.py               Python     PR priority score calculation

  backend/ml/train.py                                Python     ML model training script

  backend/ml/seed_data.py                            Python     Dummy data generator

  backend/core/database.py                           Python     DB connection + table creation

  backend/core/websocket_manager.py                  Python     WebSocket broadcast manager

  infra/docker-compose.yml                           YAML       Runs DB + backend + frontend

  README.md                                          Markdown   Required: setup, endpoints,
                                                                architecture

  DEMO.md                                            Markdown   Required: what works, what\'s
                                                                mocked
  ------------------------------------------------------------------------------------------------

**9. Hackathon Risk & Priority**

**9.1 Build Priority**

  ---------------------------------------------------------------------------
  **Priority**   **Feature**           **Estimated     **Demo Value**
                                       Time**          
  -------------- --------------------- --------------- ----------------------
  P0 --- Must    AI Chat Widget +      2 hours         Highest --- live LLM
                 /api/chat                             demo

  P0 --- Must    Risk Badge +          1 hour          High --- visible,
                 /api/risk-score (rule                 colorful
                 engine)                               

  P0 --- Must    Dashboard layout +    1.5 hours       High --- mentor first
                 stats cards                           view

  P1 --- Should  GitLab webhook + DB   1.5 hours       Medium --- proves
                 storage                               integration

  P1 --- Should  WorkloadTracker +     1 hour          Medium --- shows
                 /api/workload                         persistence

  P1 --- Should  WebSocket real-time   1 hour          High --- impressive
                 updates                               live demo

  P2 --- Nice    ML model training +   2 hours         Medium --- shows AI
                 seed data                             depth

  P2 --- Nice    Knowledge Map +       2 hours         High --- unique
                 reviewer suggest                      differentiator

  P2 --- Nice    Priority Score +      1 hour          Medium --- polish
                 smart sort                            

  P3 --- Skip    Dependency risk       3+ hours        Low --- too complex
                 detection engine                      
  ---------------------------------------------------------------------------

**9.2 What to Mock vs. Build Live**

  -----------------------------------------------------------------------
  **Feature**          **Status**     **Notes**
  -------------------- -------------- -----------------------------------
  AI Chat (real LLM)   BUILD LIVE     Required by hackathon --- must be
                                      real

  Risk Badge (rule     BUILD LIVE     Simple rules, fast to build
  engine)                             

  PostgreSQL           BUILD LIVE     Required by Task 4
  persistence                         

  WebSocket updates    BUILD LIVE     High demo impact, FastAPI makes it
                                      easy

  GitLab webhook       MOCK with curl Use curl to simulate push events

  ML model             SEED DATA +    Use dummy data, train on startup
                       TRAIN          

  Dependency engine    MOCK / SKIP    Flag hardcoded test PR as
                                      dependency risk

  Knowledge Map UI     PARTIAL        Show table, skip the visual heatmap
  -----------------------------------------------------------------------

**9.3 Final Submission Checklist**

-   AI Chat Widget answers at least one live question via OpenAI

-   Risk Badge shows GREEN / YELLOW / RED based on real data

-   Workload data persists in PostgreSQL across restarts

-   WebSocket updates the risk badge when data changes

-   GitLab webhook endpoint exists and logs events (curl test is fine)

-   README.md with project description, setup steps, API list

-   DEMO.md with what works, what is mocked, known issues

-   Git tag v0.1 pushed to GitLab repo

**10. Glossary**

  -----------------------------------------------------------------------
  **Term**       **Definition**
  -------------- --------------------------------------------------------
  PR             Pull Request --- a GitLab merge request proposing code
                 changes

  Risk Score     A numeric value 0-100 indicating the danger level of a
                 PR or project state

  Knowledge Map  A data structure mapping developers to files/modules
                 they are expert in

  Priority Score A composite score ranking PRs by urgency of review
                 needed

  Expertise      A developer-level score for a specific file based on
  Score          commit history

  Dependency     A boolean indicator that a PR modifies package
  Flag           dependencies

  WebSocket      A persistent bidirectional connection for real-time
                 browser updates

  LLM            Large Language Model --- AI model used for natural
                 language Q&A (GPT-3.5-turbo)

  Seed Data      Synthetic training data generated to bootstrap the ML
                 model

  Rule Engine    Deterministic if/else logic for risk classification
                 (always active, no training needed)
  -----------------------------------------------------------------------
