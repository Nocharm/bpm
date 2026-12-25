"""Administrator manual slide copy (English) for build_deck.py. Point = (lead, one-line description); <b> = UI element pill, <code> = keys/values."""

ENV_TABLE_AUTH = """<table class="tbl"><thead><tr><th>Variable</th><th>Effect</th></tr></thead><tbody>
<tr><td><code>BPM_SYSADMINS</code></td><td>Comma-separated sysadmin login IDs</td></tr>
<tr><td><code>AUTH_MODE</code></td><td><code>keycloak</code> | <code>ldap</code> | <code>dev</code>. The frontend reads it at boot via <code>GET /api/auth/mode</code></td></tr>
<tr><td><code>AUTH_JWT_SECRET</code> / <code>AUTH_JWT_TTL_HOURS</code></td><td>ldap session signing key (rotate = kill switch) · lifetime (default 8 h)</td></tr>
<tr><td><code>DEV_ENFORCE_PERMISSIONS</code></td><td>Enforce RBAC locally even with auth off</td></tr>
<tr><td><code>AI_BASE_URL</code> / <code>AI_MODEL</code></td><td>AI server (OpenAI-compatible) and model id. The in-house GPU uses just <code>glm-5.3-nvfp4</code></td></tr>
<tr><td><code>AI_MAX_TOKENS</code> / <code>AI_TIMEOUT_SECONDS</code></td><td>Response token cap (too low = empty replies) · per-call timeout (120–180 s recommended)</td></tr>
</tbody></table>"""

ENV_TABLE_OPS = """<table class="tbl"><thead><tr><th>Variable</th><th>Effect</th></tr></thead><tbody>
<tr><td><code>N8N_HR_URL</code> / <code>N8N_HR_TOKEN</code></td><td>HR webhook URL &amp; secret. Sync activates only with both</td></tr>
<tr><td><code>N8N_POSITION_URL</code></td><td>EDW head-position webhook. Empty disables collection</td></tr>
<tr><td><code>HR_SYNC_INTERVAL_HOURS</code></td><td>Auto-sync interval (default 24, 0 = off), counted from the last run. Keep 0 for the first migration</td></tr>
<tr><td><code>FORWARDED_ALLOW_IPS</code></td><td>Proxy range trusted for X-Forwarded-For. Check and set the compose subnet after the first deploy</td></tr>
<tr><td><code>HR_SYNC_DELETE_CAP_PCT</code></td><td>Sync deletion cap % (default 20, 0 = off)</td></tr>
<tr><td><code>BACKUP_DIR</code> / <code>BACKUP_RETENTION_DAYS</code></td><td>Backup path (default ./backups, point at a NAS for off-server) · retention days (default 14)</td></tr>
<tr><td><code>MANUAL_URL</code></td><td>Editor-toolbar manual button. Hidden when empty</td></tr>
</tbody></table>"""

DECK = {
    "name": "bpm-manual-admin-en",
    "lang": "en",
    "html_title": "BPM Administrator Manual",
    "label": "Business Process Map · Administrator Manual",
    "date": "2026-12-25",
    "cover": {
        "eyebrow": "Administrator Manual · English edition",
        "h1": "Business Process Map<br>Administrator Manual",
        "sub": "Consoles, operations and governance for system administrators. Everything in the User Manual applies to you too.",
        "meta": ["Company process-map system", "As of 2026-12-25"],
        "hint": "Navigate with <kbd>←</kbd><kbd>→</kbd> or click the screen edges · <kbd>Home</kbd> to restart",
    },
    "toc": {"kicker": "Contents", "sec": "What's inside", "title": "What's inside"},
    "closing": {
        "h1": "Run it steady",
        "sub": "Check the <b>Batch jobs tab</b> each morning, <b>AI prompt overrides</b> after deploys, and <b>Orphaned refs</b> after reorgs.",
    },
    "chapter_word": "Chapter",
    "chapters": [
        {
            "title": "The Sysadmin Role", "short": "Role",
            "desc": "How sysadmin is granted and what it unlocks.",
            "slides": [
                {"title": "How it's granted", "pts": [
                    ("Environment variable", "Not in the DB. <code>BPM_SYSADMINS</code> (comma-separated login IDs), read at startup."),
                    ("Dev default", "With auth off, effectively everyone is sysadmin."),
                    ("Real auth", "With <code>DEV_ENFORCE_PERMISSIONS=true</code> or real auth, listed IDs only."),
                    ("ldap mode", "The Local Accounts Sysadmin toggle can grant it too (effective only there)."),
                    ("Employees tag", "Settings → Directory → Employees tags them Sysadmin. <b>Env-listed users</b> can't be turned off from any screen."),
                ]},
                {"title": "What sysadmin unlocks", "pts": [
                    ("Owner on every map", "Collaborators · approvers · visibility · versions · deletion."),
                    ("Force checkout", "The only role that can take another user's edit lock."),
                    ("Admin consoles", "Every admin-only console under Settings."),
                    ("Moderation", "Group approvals · feedback replies · the global trash · manual publishing."),
                    ("Withdraw is the exception", "Pending / Approved versions only by the submitter. Rejected also by owner / sysadmin."),
                ]},
            ],
        },
        {
            "title": "Admin Console Map", "short": "Consoles",
            "desc": "Every console on the Settings rail, at a glance.",
            "slides": [
                {"title": "The Settings rail", "shot": "manual13/en-admin-rail.jpg", "pts": [
                    ("Content", "Notices · Manual · <b>Knowledge base</b> · AI chat · <b>AI prompts</b> · <b>Runs</b>."),
                    ("Directory", "Employees · Departments · <b>Catalogs</b> · Local Accounts (ldap only)."),
                    ("Framework", "Categories (<b>Manage / Status</b> views) · AI L5 campaigns. Delegated admins see their subtree."),
                    ("Database · Approvals", "Tables · Batch jobs (<b>Back up now</b>) · Approval Queue."),
                    ("More", "Checks (<b>Orphaned refs</b>, everyone) · Groups · Analytics · Trash."),
                ]},
            ],
        },
        {
            "title": "Content Management", "short": "Content",
            "desc": "Notices, the in-app manual, AI knowledge · settings · prompts, and feedback.",
            "slides": [
                {"title": "Notices", "shot": "manual13/en-admin-notice-load.jpg", "pts": [
                    ("Fields", "Title · importance (Important / General) · posting period (<b>open-ended</b> allowed) · Markdown body."),
                    ("Notify all", "Check <b>Notify all users on publish</b> to push to every inbox."),
                    ("Visibility", "Users see active notices only, the admin list shows all. CSV export."),
                    ("Hard delete", "Permanent, no trash. Already-sent bell notifications remain."),
                    ("Load from file", "Fill title and body from a <code>docs/notices</code> draft shipped with the build."),
                ]},
                {"title": "Publishing the manual", "shot": "manual13/en-admin-manual-synced.jpg", "pts": [
                    ("Several documents", "<b>/manual</b>. Format (markdown / HTML) and language (KO / EN). Hand-made docs stay editable."),
                    ("Synced from files", "The six <code>docs/manual</code> files apply on deploy automatically (the file wins)."),
                    ("KO / EN pairing", "Titles come from the first heading. Same order keeps the language toggle on the same document."),
                    ("Locked", "Docs with the <b>Synced from file</b> chip are read-only. Edit the md and redeploy."),
                    ("TOC rule", "<code>##</code> / <code>###</code> headings. Images and raw HTML don't render."),
                ]},
                {"title": "Knowledge base", "shot": "manual13/en-admin-kb.jpg", "pts": [
                    ("Purpose", "Org documents the AI consultant cites in interviews. Upload SOPs and guides."),
                    ("Formats", "pdf · docx · pptx · xlsx · xlsm · csv · txt · md, up to 20 MB per file."),
                    ("Prerequisite", "Works only with both <code>AI_ENABLED</code> and the embedding server <code>EMBED_URL</code> set."),
                ]},
                {"title": "AI chat settings · AI prompts", "shot": "manual13/en-admin-ai-chat.jpg", "pts": [
                    ("AI access switch", "Pauses every AI feature without a redeploy. Availability = <code>AI_ENABLED</code> AND the switch."),
                    ("Chat storage", "Always server-side (user × map, owner-visible). Not a toggle."),
                    ("Retention caps", "20 chats per map · 200 messages per chat · 180 days. Applies immediately."),
                    ("AI prompts", "Override the built-ins. Saves apply instantly, clearing falls back."),
                    ("Re-check", "While overridden, prompt improvements shipped in code are not picked up."),
                ]},
                {"title": "Run settings (Runs)", "shot": "manual13/en-admin-run-settings.jpg", "caption": "Settings › Content › Runs", "pts": [
                    ("Idle · summary", "Idle warning 30 days · auto stop 40 · summary 30 days after the end (defaults)."),
                    ("Caps", "Open: 10 solo per person, 30 shared per map. Keep: 50 shared, 10 solo."),
                    ("When it applies", "Caps on save; day counts from the nightly 03:30 cleanup."),
                    ("Checks", "Days 1 to 3650, caps 1 to 1000. Auto stop must come after the warning."),
                    ("Results", "The <b>Run retention</b> card under Batch jobs."),
                ]},
                {"title": "Feedback administration", "shot": "manual13/en-admin-feedback.jpg", "pts": [
                    ("Status · replies", "Sysadmin only. <b>Done</b> locks further replies."),
                    ("Deliberate notifications", "<b>Send notification</b> (reply, resendable) · <b>Notify status change</b> (once)."),
                    ("Sent log", "The \"Notification sent 〈time〉\" meta row."),
                    ("Notes", "Anyone writes, edits keep history, delete = archive. Purge only via the <code>feedback_notes</code> table."),
                ]},
            ],
        },
        {
            "title": "Directory &amp; Org", "short": "Directory",
            "desc": "HR-webhook sync, the departments basis, heads, and consultant accounts.",
            "slides": [
                {"title": "Employees &amp; sync", "shot": "manual13/en-admin-employees.jpg", "pts": [
                    ("Source", "The n8n HR webhook. A full sync refreshes employees plus departments (AD only enriches titles)."),
                    ("Sync all from AD button", "Employees tab. Ends with a scanned / upserted / deactivated / deleted summary. One per 5 min."),
                    ("Auto sync", "<code>HR_SYNC_INTERVAL_HOURS</code> (24 h) counts from the last run; overdue runs 5 min after boot."),
                    ("Safeguards", "sync-preview, deletion cap <code>HR_SYNC_DELETE_CAP_PCT</code> (20%), mass departures logged per run."),
                    ("Departures", "Not deleted. Marked active=false and excluded from pickers."),
                ]},
                {"title": "Departments &amp; heads", "shot": "manual13/en-admin-depts.jpg", "pts": [
                    ("Org basis", "The departments table is the single source for the org chart and path resolution."),
                    ("Heads", "Determined from EDW position (FRNM) data, tagged Manager on the chain."),
                    ("Exposed positions", "An Employees-tab card picks which EDW titles show (defaults: 그룹장 · 파트장 · 팀장 · 센터장)."),
                    ("Clean-up", "Stale department and departed-person references go to the <b>Orphaned refs</b> tab."),
                    ("Headcount · CSV", "Parent rows show <b>N incl. sub-departments</b>. Both tables export as CSV."),
                ]},
                {"title": "Catalogs (Roles &amp; Systems)", "shot": "manual12/en-catalog-nonstandard.png", "caption": "Settings › Directory › Catalogs › System", "pts": [
                    ("Autocomplete lists", "For node Role and System. <b>Role | System</b> tabs, item list left, <b>alias</b> editor right."),
                    ("Aliases", "Typing one saves the canonical spelling (<code>sap</code> → SAP ERP). One alias belongs to one item."),
                    ("Other", "Reserved in the System list (undeletable, always on top). Editing is sysadmin-only."),
                    ("CSV · scope", "Two-column <code>value,aliases</code> merge. Editor, CSV, AI and campaign registration share the lists."),
                    ("Non-standard values", "Unlisted values are stored as typed and shown under the card (beside it on wide screens)."),
                ]},
                {"title": "Cleaning up non-standard values", "shot": "manual12/en-replace-dialog.png", "caption": "Non-standard values › Replace", "pts": [
                    ("What is listed", "Unlisted values, alias or case variants and the system <code>Other</code>, with node and map counts."),
                    ("Add to list", "Adds it to the card's draft; press <b>Save</b>. Replace stays locked until the card is saved."),
                    ("Replace", "Pick a list value. Draft, published, expired and confirmed versions change at once."),
                    ("Approval · history", "No approval, no new Draft. Logged as <b>Value standardized</b>. Alias on by default."),
                    ("Open editors", "No reload. Next save sets untouched system and role fields to the standard value (toast)."),
                ]},
                {"title": "Orphaned reference audit", "shot": "manual13/en-admin-refs.jpg", "pts": [
                    ("Open to everyone", "Settings → Checks. Each person sees only what they can normally change, sysadmins included."),
                    ("Cards", "One card per vanished name (department or person). Search by name."),
                    ("Replace · remove", "Open a card, pick the new name and preview each place: direct, new draft, approval, notice."),
                    ("Places you can't fix", "One <b>Stale refs fix request</b> per owner or checkout holder, listing the maps."),
                    ("Red dot", "On the name button while you still have places to fix. Map cards get a <b>Stale refs</b> badge."),
                ]},
                {"title": "Local accounts (ldap mode)", "pts": [
                    ("When shown", "Only in ldap auth mode. ID / password logins for external consultants."),
                    ("Sign-in order", "Local accounts first, then AD fallback. 5 attempts per 5 minutes, concurrent ones included."),
                    ("Per account", "Reset password · deactivate / reactivate · delete (permanent). Deactivate first when an engagement ends."),
                    ("Sysadmin toggle", "<b>Local accounts only</b> (directory: <code>BPM_SYSADMINS</code>). Revoked when HR takes the ID over."),
                    ("Tokens", "Lifetime and secret rotation live in docs/deploy/deploy.md §2.1."),
                ]},
            ],
        },
        {
            "title": "Framework Management", "short": "Framework",
            "desc": "Category tree and level delegation, linkage admins, confirmation governance, slot changes, the status board, the registration report, filling an L5 with AI.",
            "slides": [
                {"title": "Category management &amp; level delegation", "shot": "manual13/en-admin-framework.jpg", "pts": [
                    ("Layout", "Manage / Status toggle. Tree left, detail panel right. Single-child chains open through to the fork."),
                    ("Six actions", "Add child · Rename · Managing dept · Linkage admins · Move · Delete. Blocked ones show a reason."),
                    ("Rules", "Max 5 levels, maps on L5 only. Duplicate siblings 409; level-changing moves over maps 422."),
                    ("Managing department", "Empty inherits from the parent. Becomes the canvas's owning department."),
                    ("Delegation", "Admins add / rename / reorder under their own category. Can't move or delete it."),
                ]},
                {"title": "Linkage admins", "shot": "manual13/en-admin-linkage-admins.jpg", "pts": [
                    ("Appoint", "Select a row → <b>Linkage admins</b>. Saved on one confirm; removed admins are notified."),
                    ("Inherit downward", "Appoint at L1–L4 and every L5 canvas below becomes editable."),
                    ("Shown as", "The detail panel's info line (three names, then +N), dual-named per language."),
                    ("Canvases", "Real maps (<code>mode=framework</code>) hidden from the map list and SP library."),
                    ("Major confirm", "Permanently prunes the previous major's intermediate minors (X.0 and the last minor stay)."),
                ]},
                {"title": "Confirmation governance", "shot": "manual13/en-l5-approval.jpg", "pts": [
                    ("confirmed state", "Apart from publishing. Snapshots and the draft can't be deleted. Regular workflows are blocked server-side."),
                    ("Six gates", "All L6 placed · no placeholders · no stale links · all L6 published · no exit-less loops · splits use a decision or a parallel exit."),
                    ("Single source", "The Approval tab's <b>Confirm readiness</b> checklist. One failing gate disables Confirm."),
                    ("Who confirms", "<b>Direct admin</b> or sysadmin holding checkout. Higher admins request; then only deciders check out."),
                    ("Draft visibility", "Admins and sysadmins only. Everyone else lands on the latest confirmed snapshot."),
                ]},
                {"title": "Slot changes", "shot": "manual13/en-home-slot-modal.jpg", "pts": [
                    ("Slot", "Which L5 a map belongs to. Assign · unassign · move · hand off · delete, from the <b>Framework pill</b>."),
                    ("Decider", "That L5's direct admin (sysadmins too). Higher-category admins only request."),
                    ("Move", "Both L5s' direct admins approve. An L5 without admins falls to sysadmin."),
                    ("Request path", "A direct-admin requester uses <b>Apply now</b>. Otherwise an <code>fw_slot</code> request lands in the Inbox and queue."),
                    ("Fallback decider", "Sysadmins decide from the queue. Map approvers cannot decide slot requests."),
                ]},
                {"title": "Status board", "shot": "manual13/en-admin-status.jpg", "pts": [
                    ("One table", "Every L5 in scope. Path / Latest confirmed / Status (Ready · Blocked · No canvas) + <b>Open</b>."),
                    ("Negative pills", "Failing gates: Missing L6 · Placeholders · Stale links · Unpublished L6 · Exit-less loop · Split without a decision or parallel exit."),
                    ("Home link", "The category summary card shows the same verdicts under Subtree confirmation."),
                    ("Delegated scope", "Delegated admins see their own subtree only."),
                ]},
                {"title": "Registration report · format, dry run, governance", "shot": False, "pts": [
                    ("Where", "The <b>Register</b> step of an AI L5 campaign. Validate with Dry run, then Apply. Sysadmin-only."),
                    ("No file upload", "The consultant JSON upload screen and the external AI prompt copy are gone."),
                    ("Format", "0.4 · 0.5 (<code>externalTasks</code>). Old consultant-only items warn and are ignored. Idempotent."),
                    ("Failing documents", "A document that would move a category or map is skipped whole. Move those first."),
                    ("Two-column report", "Left: Summary · Needs attention · External L6 · Governance. Right: files → canvas → maps."),
                    ("Governance changes", "Only an existing map's differing <b>owning department</b>. Keep ↩ / Replace ⇄, Keep by default."),
                    ("Owner assignment", "New maps: the registering sysadmin is interim owner (Owner unconfirmed). Others unchanged."),
                ]},
                {"title": "Registration report · landing rules, placeholders", "pts": [
                    ("Department path", "Exact → leading levels dropped → unique suffix → mirror chain. No match registers the path as-is."),
                    ("Landing", "Activities become nodes, edges connectors. Exclusive → decision, parallel → parallel exit."),
                    ("Auto branches", "Self-loops: \"반복 여부(자동 생성됨)\" (2nd onward numbered). Mixed fan-outs: \"{activity} 결과\"."),
                    ("Redelivery carry-over", "Values carry over by activity name, or by position when only the name changed."),
                    ("Fields and systems", "Conditions, times and systems land as fields. Aliases turn canonical; the rest stay as is."),
                    ("Automatic", "Exact output = input matches link as IO, horizontal auto-layout, a draft right after publish."),
                    ("L5 canvas", "Built or extended from top-level L6 flows (exclusive → decision, parallel → parallel exit). Redelivery only adds nodes."),
                    ("Placeholders", "A taskId missing from the document lands as a placeholder with its code, resolved later."),
                ]},
                {"title": "③ Connections · ④ Register", "shot": "manual13/en-consult-relations.jpg", "pts": [
                    ("AI proposal", "Entering Connections proposes the L6 flow at once. Plan predecessors are the backbone."),
                    ("Full-width canvas", "L5 linkage canvas with a floating feedback chat. Drag, right-click branches, auto-save."),
                    ("One outgoing connector", "A new one marks the old in red dashes and replaces it. <b>Propose again</b> restarts."),
                    ("Register", "<b>Confirm connections</b> → registration report, auto Dry run. Maps publish, canvas stays Draft."),
                ]},
                {"title": "② Questionnaire · settling ambiguity", "shot": "manual13/en-consult-survey.jpg", "pts": [
                    ("Per card", "Decisions · exceptions · branches → activities → basics → I/O. A one-line reason per question."),
                    ("Answer rules", "All choice questions are required. Free text starts blank; <b>[AI suggestion]</b> types it in."),
                    ("Placeholder", "No detail needed yet? <b>Create as placeholder</b>. Draw again with AI before registration."),
                    ("Background drawing", "Submitting draws that card's flow while the next questionnaire is prepared."),
                ]},
                {"title": "① Plan · cards, stages, external L6", "shot": "manual13/en-consult-plan.jpg", "pts": [
                    ("Propose L6 cards", "Brief and attachments → cards. Three columns: purpose | stage rows (one row = parallel) | card details."),
                    ("Stages", "Drag tiles between rows, reorder, open a new stage. Predecessors via tile <b>right-click</b>."),
                    ("External L6", "Tab or right-click an empty spot. Another L5's L6 as an external tile (connections only)."),
                    ("Pending removal", "Removed cards stay as red tiles, restorable. <b>Lock</b> starts questionnaire prep."),
                ]},
                {"title": "Filling an L5 with AI · entry &amp; sessions", "shot": "manual13/en-consult-entry.jpg", "pts": [
                    ("Entry", "Select a row in the category tree → level-specific <b>tile actions</b> in the detail panel. Sysadmin-only."),
                    ("Per level", "L1–L3 Go down · L4 <b>Create L5 and start with AI</b> · L5 <b>Work with AI</b> / Resume."),
                    ("Sessions", "Stored in the DB, kept when you leave. Return via <b>Resume AI session</b> on that L5 row."),
                    ("Four steps", "① Plan → ② Questionnaire → ③ Connections → ④ Register. Registered L6 load first as <b>Existing</b>."),
                ]},
            ],
        },
        {
            "title": "Database &amp; Backups", "short": "Database",
            "desc": "The table viewer, notification purge, batch status, and daily backups.",
            "slides": [
                {"title": "The table viewer", "shot": "manual13/en-admin-tables.jpg", "pts": [
                    ("Read-only", "Server-side paging, sorting, filtering; never writes. <code>password_hash</code> shows [redacted]."),
                    ("CSV export", "All rows with the current sort / filter."),
                    ("Login records", "<code>login_records</code>. One row per user per day, the audit view."),
                    ("Notification purge", "Selecting <code>notifications</code> adds a range purge. Grouped preview, then hard delete."),
                    ("Retention", "Notifications keep the most recent 100 per person."),
                ]},
                {"title": "Batch job status", "shot": "manual13/en-batch-hr-history.jpg", "pts": [
                    ("Per job", "DB backup, HR sync and run retention. Last success and last failure."),
                    ("Signal", "A failure newer than the last success means act."),
                    ("Back up now", "Outside the daily schedule. Production runs <code>pg_dump</code> via the sidecar, local copies sqlite."),
                    ("Backup files", "List of <code>${BACKUP_DIR}</code> with downloads for an off-server copy (sysadmin)."),
                    ("HR sync history", "Per-run counts, names on expand; large departures get <b>Mass departure</b>."),
                ]},
                {"title": "Daily automatic backups (prod)", "pts": [
                    ("db-backup sidecar", "Daily after <b>04:00 KST</b>, plus once on boot if today's dump is missing."),
                    ("Verification", "Kept only after <code>pg_restore --list</code> passes. Outcomes land on the Batch jobs tab."),
                    ("Retention", "<code>${BACKUP_DIR}</code> (default ./backups) · <code>${BACKUP_RETENTION_DAYS}</code> (default 14)."),
                    ("Off-server copies", "Server disk only for now; keep off-server copies regularly."),
                    ("Backup now error", "\"The backup request could not be written\": recreate the sidecar (<code>--force-recreate db-backup</code>)."),
                    ("Restore", "Empty schema, single transaction, never over the live DB. Runbook <code>docs/deploy/backup.md</code>."),
                ]},
            ],
        },
        {
            "title": "Approvals · Groups · Trash", "short": "Moderation",
            "desc": "The global queue, group approvals, restore, and instant purge.",
            "slides": [
                {"title": "The global approval queue", "shot": "manual13/en-admin-queue.jpg", "pts": [
                    ("Everything pending", "Group creation · permission downgrades · visibility · checkout transfers · <b>slot changes</b> (map · action · n/m)."),
                    ("Deciding", "Approve / reject, no rejection reason. Map-scoped items are also decidable by the map's approvers."),
                    ("Slot changes", "Decided by the L5's direct admin. Sysadmins decide here as the fallback."),
                    ("From the Inbox", "Renames, SP registrations and confirm requests. A canvas failing its gates can't be approved."),
                ]},
                {"title": "User group administration", "shot": "manual13/en-admin-groups.jpg", "pts": [
                    ("Request-based", "<b>Active</b> after sysadmin approval."),
                    ("Check", "Name · members (2+) · managers (1+)."),
                    ("See all", "Inactive and deleted groups included."),
                    ("Deletion", "7 days in the trash, then purged."),
                ]},
                {"title": "Trash &amp; instant purge", "shot": "manual13/en-admin-trash.jpg", "pts": [
                    ("Soft delete", "Maps and groups purge after 7 days. <b>Restore</b> until then."),
                    ("Scope", "Owners see their own, sysadmin sees everyone's trash."),
                    ("Instant purge", "Remove without the 7-day wait. Trash-state maps only, <b>no undo</b>."),
                    ("Linkage canvases", "Trashed canvases read \"No canvas\"; a sysadmin restore brings them back (409 if replaced)."),
                    ("Run checks", "Runs of a trashed map hide; a purge deletes them and their notifications."),
                ]},
                {"title": "Version workflow · admin powers", "pts": [
                    ("Force checkout", "Take the lock when the holder is away (unsaved context is lost). Checkouts never expire on their own."),
                    ("Effective owner", "Submit, publish and decide checkouts on any map."),
                    ("Withdraw is the exception", "Submitter-only for Pending / Approved, unless they left or lost access (then a sysadmin)."),
                    ("Approver reassignment", "Recover approver-less maps via the forced-reassign flow."),
                    ("Expiry", "Publishing expires the previous version (terminal). Continue via Republish."),
                ]},
            ],
        },
        {
            "title": "Dashboard", "short": "Analytics",
            "desc": "Live operational metrics and delegated access.",
            "slides": [
                {"title": "The operations dashboard", "shot": "manual13/en-admin-dashboard.jpg", "pts": [
                    ("Operations", "Maps · published · in progress · trash, open comments, unread notifications, transfer requests."),
                    ("Distribution", "Version status and adoption by department (denominator in the Coverage sidebar)."),
                    ("Trends", "Login and activity, cumulative growth. 7d / 1m / 3m / custom period filter."),
                    ("Events · AI", "Recent version events, AI usage (7 / 30-day calls, top maps)."),
                    ("Access", "Delegate viewing to people, departments, groups. Sysadmins always can."),
                ]},
            ],
        },
        {
            "title": "Configuration Reference", "short": "Reference",
            "desc": "backend .env and compose variables. Changes need a backend restart.",
            "slides": [
                {"title": "Env · auth, permissions, AI", "table": ENV_TABLE_AUTH},
                {"title": "Env · HR, backups, misc", "table": ENV_TABLE_OPS,
                 "note": "Env changes need a backend restart (<code>--reload</code> does not re-read .env). All deployment values live in .env, never hardcoded."},
            ],
        },
    ],
}
