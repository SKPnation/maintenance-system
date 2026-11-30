# Firebase setup and feature implementation

This source package is configured for Firebase project `maintenance-system-7ab2f` using its public web configuration. **No live deployment or end-to-end Firebase test was performed.**

## 1. Create Firebase project
- Firebase project already selected: `maintenance-system-7ab2f`.
- Enable Authentication > Email/Password.
- Create a Firestore database.
- Web App config has already been populated in `.env` (public Firebase web identifiers).
- Install Firebase CLI (`npm install -g firebase-tools`) and sign in (`firebase login`).
- The `.firebaserc` already selects `maintenance-system-7ab2f`. Verify your Firebase CLI account has access before deploying.

## 2. Install and deploy
```bash
npm install
cd functions && npm install && cd ..
firebase deploy --only firestore:rules,functions
npm run dev
```
Optional hosting: `npm run build && firebase deploy --only hosting`.

## 3. Provision the first admin
Use a secure local environment with Google Application Default Credentials (`gcloud auth application-default login`) and your Firebase project selected. Never put admin credentials in the frontend or commit them to source control.
```bash
cd functions
FIREBASE_PROJECT_ID=maintenance-system-7ab2f ADMIN_EMAIL=admin@example.edu ADMIN_NAME='Initial Admin' ADMIN_PASSWORD='a-strong-temporary-password' node bootstrap-admin.js
```
Change the temporary password immediately. For production use, switch to an invitation/password reset flow rather than distributing temporary passwords.

## Implemented backend operations
- PB-12: Administrator-only create/edit/activate/deactivate users with Firebase Auth + Firestore; role validation, unique Auth email, active-state enforcement, protected reads and writes.
- PB-05: Category Manager assigns/reassigns an active Technician to an approved work order; My Tasks queries assigned work orders.
- PB-08: Assigned Technician transitions `Assigned` → `In Progress` → `Completed`, validated transactionally.
- PB-17: Category Manager approves a pending request, creating exactly one linked work order transactionally; assignment is a separate action.
- PB-24: Administrator creates/edits/deletes buildings, prevents duplicate names and deletion when referenced; active buildings appear in Requester new-request form.
- PB-06: Category Manager schedules/reschedules an assigned work order (`scheduleWorkOrder`) with service date, start time, time zone and estimated duration. The server rejects missing/invalid/past values, unauthorized users and any overlap with the technician's other open work across the full duration (checked inside the transaction). Every change is logged in `workOrders/{id}/scheduleHistory` with the previous and new schedule (`listScheduleHistory`). Schedules show on Manager **Calendar**, **Work Orders** and Technician **My Tasks**. Approval no longer saves a schedule.
- PB-08: `updateWorkOrderStatus` - only the assigned technician can move `Assigned` → `In Progress` → `Completed`; saves `status` and `statusUpdatedAt`. The request's own status is left unchanged; progress is mirrored to `requests.workOrderStatus`.
- PB-09: `addWorkOrderNote` / `listWorkOrderNotes` - non-empty progress or completion notes stored in `workOrders/{id}/notes` with author and server timestamp, listed oldest first. Only the assigned technician can add; the assigned technician and the category's manager can read. Firestore rules deny all client reads of these subcollections, so requesters cannot see them.
- PB-10: Requesters read only their own `requests` (Firestore rules). Each request carries requester-safe fields kept in sync by the backend: `assignedCategory`, `workOrderStatus`, `workOrderStatusUpdatedAt`, `serviceScheduledAt`, `serviceDurationHours` and a `history` of submitted/approved/rejected/scheduled/rescheduled/work-status events. Internal notes are never copied onto the request.

- Priority levels: stored in `priorityLevels` (admin-only `importPriorityLevels`, `savePriorityLevel`, `deletePriorityLevel`; all active users can read). Until an admin clicks **Save to database** on Priority Levels, the built-in Critical/High/Medium/Low set is used. Active levels, with their descriptions and targets, are given to the AI, offered in manager forms and enforced by the server. A level already used by requests or work orders can't be renamed or deleted (mark it inactive), and at least one level must stay active.

- PB-13 Categories and routing: admins open **Categories** or **Routing Rules** and click **Save categories and routing** once. That saves the agreed defaults (Appliance/Equipment → Appliance Manager, Electrical and HVAC → Electrical Category Manager, Information Technology → IT Manager, General Maintenance fallback) to `categories`, creates `settings/routing`, and gives every existing request (`routedManagerId`) and work order (`managerId`) an owning manager. After that, the AI and manager corrections route with the shared lookup in `maintenance-functions/routing.js`: unknown, inactive or unmapped categories go to General Maintenance, and if General Maintenance has no manager the request waits for an administrator. Until setup, managers keep seeing records by the `category` on their account. Only admins can change categories (`importRouting`, `saveCategory`).
- PB-04 Review corrections: `updateRequest` accepts `category`, `priority`, `trade`, `safety` and an optional `note`. Category changes reroute through the PB-13 lookup. Each save is logged in `requests/{id}/reviewHistory` (from/to values, who, when, note); the original `ai` recommendation is never changed. `listReviewHistory` is limited to the owning manager and admins; clients can't read the subcollection.
- PB-11 Dashboard: Manager Dashboard and Work Orders read only work orders the manager owns (Firestore query + rules) and filter by category, priority, status, technician and scheduled date.
- PB-20 Assets: `assets/{TAG}` (the tag is the document ID, so tags are unique). Admin-only `createAsset` / `updateAsset` validate required fields, dates, building/room and document links. Staff can read assets; requesters can't.
- Asset tags: leave the tag blank and `createAsset` generates one from the equipment type (`HVAC-0001`, `ELEC-0001`, `PLMB-0001`, …) using a counter in `assetTagCounters/{PREFIX}` (server-only). Numbers already taken by hand-entered tags are skipped. Admins can still type an existing tag (e.g. a barcode label). Each asset records `tagSource: generated | manual`.
- Asset labels: **Print Label** on an asset prints only a 2 × 2 in label (QR code with the tag underneath). The QR links to `/a/<TAG>`, which opens that asset for signed-in admins, managers and technicians (after sign-in if needed); requesters go to their home page. Set `VITE_PUBLIC_APP_URL` to the live site (e.g. `https://maintenance-system-7ab2f.web.app`) so labels printed from `localhost` point to the live app. Hosting already rewrites all paths to `index.html`.
- PB-19 asset history: work orders carry `assetId`/`assetTag`/`assetName`, set when approving a request, from the manager's Work Orders **Details**, or by the assigned technician (`linkWorkOrderAsset`). `listAssetHistory` returns an asset's work orders, completion notes and parts to admins, managers and technicians.
- PB-31 View on Map: add a street address to the building on Locations; View on Map opens it in Google Maps.
- PB-21 checklists: managers add steps when approving or from Work Orders **Details** (`saveChecklist`); the assigned technician ticks them off (`setChecklistItem`). Required steps must be done before **Mark as Complete**, unless System Settings turns that rule off (`settings/system.requireChecklist`).
- PB-22 parts: admins keep the list on **Parts** (`parts` collection, `savePart`); technicians record part + quantity on their work order (`addWorkOrderPart` / `removeWorkOrderPart`). Stock levels aren't adjusted yet.
- PB-25 audit log: every successful change through `maintenanceApi` writes an `auditLogs` entry (who, role, action, record, a few non-sensitive values; never passwords). Admins read it on **Audit Logs** (latest 1,000, CSV export). Entries can't be edited from the app.
- PB-28 Google sign-in: enable **Google** under Firebase Console → Authentication → Sign-in method, and add your hosting domain under Authorized domains. Only emails with an admin-created, active account get in; any other Google account is removed and signed out. New accounts are created with `emailVerified: true` so Google links to them. Existing users whose email isn't verified should sign in with their password and use **Settings → Connect Google**.
- PB-32 Reports: managers see their own categories, admins see everything (admins load all requests and work orders when the page opens). CSV export of the work orders in the selected period.
- PB-33 System Settings: organization name, default job length (pre-fills scheduling) and the checklist rule are stored in `settings/system` (`saveSystemSettings`).
- PB-36 Inventory: parts can have `quantityOnHand`, `reorderLevel` and `storageLocation` (admin-edited on Parts; blank quantity = not tracked). Recording a tracked part on a work order takes it out of stock in the same transaction; removing the entry puts it back. Stock may go below zero when a technician records more than the count shows; the admin corrects the count. Technicians see on-hand, Low/Out of stock and where it's stored.
- PB-37 Preventive maintenance: `maintenancePlans` (managers for their categories' assets, admins for all; `saveMaintenancePlan`). The scheduled function `generatePreventiveWorkOrders` runs daily at 05:30 (`SCHEDULE_TIME_ZONE`, default America/Chicago) and creates an Unassigned work order (`source: "preventive"`, `planId`, `dueDate`, the plan's checklist) once today reaches the due date minus the lead days, then moves the plan to its next due date (missed occurrences are skipped). **Create work order now** does the same on demand (`generatePlanWorkOrder`). Scheduled functions need the Blaze plan; the first deploy enables Cloud Scheduler.
- PB-38 Queue export: My Queue → Export CSV downloads the requests shown (or the ticked ones) with ID, submitted, requester, location, description, category, priority, AI priority, trade, safety flag, status and work order. Only the manager's own queue; internal review notes are not included.
- PB-34 Settings: everyone can edit their own name and phone (`updateMyProfile`), change their password and connect/disconnect Google. Role, category, trade and active status stay admin-only. Open it from the account menu or the Settings link (managers, technicians).
- PB-35 Help and emergency contact: admins set the facilities contact on **System Settings** (`settings/support`). Requester pages show the number only when it is marked verified; otherwise they show the guidance without any number or call link.
- PB-39 Priority definitions: blocked deletes now offer **Deactivate instead**. A request or work order can keep a priority that has been deactivated; only new choices must be active.

- Trades: stored in `trades` (admin-only `importTrades`, `saveTrade`; all active users can read). Until an admin clicks **Save to database** on Trades, the built-in list (HVAC Technician, Electrician, Plumber, General Maintenance) is used. The AI is told the active trades and its answer is mapped to one ("HVAC" → "HVAC Technician"). New technician trades, manager trade corrections and new work-order trades must be active; existing records can keep a deactivated trade. Trades used by technicians or work orders can't be renamed.
- Additional trades: technicians have one primary `trade` and an optional `additionalTrades` array (up to 10, set by admins on Users & Roles). Assignment accepts a technician whose primary or additional trade matches the work order. New additional trades must be active; ones already on the account are kept if deactivated. A trade listed as anyone's additional trade can't be renamed.

### Tests
`cd maintenance-functions && npm test` runs the scheduling/status/note, routing, review, asset and support rules and the callable handlers against an in-memory Firestore stand-in (access control, conflicts, history, ordering). Re-run against the Firebase Emulator Suite before production.

## Important implementation boundaries
- Existing mockup pages for assets, notifications, priority configuration and some other features remain **demo-only**, not persisted in Firestore. Do not treat them as production-ready.
- Request submission uses a **simple keyword-based placeholder classification**, not a hosted LLM. AI triage is outside these four stories; replace before production use.
- New request photo uploads are not implemented (the form's images are not persisted). Firebase Storage integration is separate.
- Email/password is implemented. SSO is not enabled; add a provider and organization enrollment policy if required.
- Schedule times are entered in the manager's browser time zone, which is sent with the request and stored on the work order. If none is sent the server uses `SCHEDULE_TIME_ZONE` (default `America/Chicago`).
- Two codebases (`functions/` and `maintenance-functions/`) both export `maintenanceApi`. The frontend's request, scheduling, status and note calls target `maintenance-functions` (which also runs the automatic AI analysis trigger). Only the old manager Triage page still calls `analyzeRequest`/`reviewRecommendation`, which exist only in the legacy codebase. Deploy it with `firebase deploy --only functions:maintenance-backend`, and remove the legacy `functions/` codebase from `firebase.json` once you've confirmed it is no longer deployed.
- Client UI access is backed by Firestore read rules; privileged mutations are implemented in Cloud Functions. Test against Firebase Emulator Suite and verify role isolation before production deployment.
- Category Manager routing is based on a `category` field on their account. Ensure it matches the request's category exactly.
- Users deactivated while signed in may retain an already-issued Firebase ID token briefly, but server-side operations and Firestore rules check active state; new sign-ins are blocked by disabled Firebase Auth accounts.
