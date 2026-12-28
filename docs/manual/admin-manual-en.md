# Business Process Map · Administrator Manual

> This manual is for **system administrators (sysadmin)**. It covers the admin consoles, moderation duties, and the extra powers a sysadmin holds across every map. Read the **User Manual** (Editing Maps · Getting Around) first. Everything there applies to you too.

---

## 1. The Sysadmin Role

### How sysadmin is granted

Sysadmin is **not** stored per user in the database. It is controlled by the **`BPM_SYSADMINS`** environment variable, a comma-separated list of login IDs read by the backend at startup.

```
# backend .env
BPM_SYSADMINS=admin.sys,jane.doe
```

- With authentication **off** (development default), every user is effectively sysadmin.
- With `DEV_ENFORCE_PERMISSIONS=true` or real Keycloak auth, only IDs listed in `BPM_SYSADMINS` are sysadmin.
- The **Settings → Directory → Employees** table shows a **Sysadmin** tag on such users, with an *env-managed* tooltip. You cannot toggle it from the UI.
- When the server runs in **ldap auth mode**, sysadmin can also be granted per account with the **Sysadmin toggle** on the Local Accounts screen (section 7). That grant only takes effect in ldap mode. Users listed in the env show as "Set by environment" and cannot be turned off from the UI.

### What sysadmin unlocks

- You are treated as **Owner on every map**. Manage collaborators, approvers, visibility, versions, and deletion anywhere.
- **Force checkout**: only a sysadmin can take an active editing lock from another user.
- Admin-only consoles under **Settings**: Notices, Employees & Departments, Framework, Database, Approval Queue.
- Moderation authority: user-group approval, feedback replies and status, global trash, manual publishing.

---

## 2. Admin Console Map

All admin surfaces live under **Settings**. The left rail shows extra categories when you are sysadmin:

| Console | Location | What it does |
| --- | --- | --- |
| **Notices** | Settings → Content | Create, edit, and delete announcements |
| **Manual** | Settings → Content | Edit and publish the in-app manual (see section 11) |
| **Knowledge base** | Settings → Content | Upload org documents the AI consultant cites in interviews (see section 12) |
| **AI chat** | Settings → Content | Retention-cap settings, chat loading-tips management (see section 12) |
| **AI prompts** | Settings → Content | Manage overrides of the built-in AI prompts (see section 12) |
| **Runs** | Settings → Content | Idle and summary day counts and caps for run checks (see section 8, "Run Cleanup") |
| **Employees** | Settings → Directory | Org directory table: HR-webhook full sync, sysadmin tags, CSV export |
| **Departments** | Settings → Directory | Org-basis department table, department heads and exposed positions, CSV export |
| **Orphaned refs** | Settings → Checks | Open to everyone (each person sees only what they can normally change); card-based replace/remove with a per-place preview; notifications to whoever can fix the rest (see section 7) |
| **Map cleanup** | Settings → Checks | Pick maps made as tests, notify their owners, and move the ones nobody touches during the grace period to the trash (see section 9) |
| **Catalogs** | Settings → Directory | Manages the autocomplete lists for node **Role** and **System** (canonical spelling + aliases), CSV import. Editing is sysadmin-only (see section 7) |
| **Local Accounts** | Settings → Directory | ldap auth mode only. Local login accounts for external consultants (see section 7) |
| **Framework** | Settings → Framework | Work-framework category management (Manage / Status views), admin appointment, AI L5 campaigns. Pilot stage (see section 13). Delegated category admins get the same screen scoped to their subtree |
| **Tables** | Settings → Database | Read-only DB browser (incl. login records), server-side CSV export |
| **Batch jobs** | Settings → Database | Latest run status (success/failure) of DB backups, HR sync, run retention, and map cleanup, **Backup now** and backup-file download, HR sync run history (who changed) |
| **Approval Queue** | Settings → Approvals | Cross-map pending requests |
| **Dashboard** | Settings → Analytics | Operational metrics from the live database. Access can be delegated to others (see section 8) |
| **Groups** | Settings → Groups | Approve group requests, see all groups |
| **Scheduled deletion** | Settings → Trash | All soft-deleted maps and groups |

---

## 3. Notices Management

Create and manage announcements shown on every user's **Notices** tab.

1. Go to **Settings → Content → Notices**.
2. **New notice**: title, importance (**Important** / General), posted period (start–end, or **No end date**), and a **Markdown** body. With no end date you still pick the start date on the calendar. If you press **Publish** with dates missing, a window asks whether to publish from today, and you can change the dates there and publish right away.
3. Check **Notify all users on publish** to push a notification to everyone's Inbox.

- **Load from file**: the button to the right of the body (in both the new and the edit window) lists the notice drafts shipped with the deployment (`docs/notices/*.md` in the repository, newest first). Picking one fills the title and body. The first `#` heading becomes the title, and `<!-- -->` comments kept as publishing notes are dropped. Press **Publish** to make it live. Bodies are limited to 20,000 characters.
- Users only see notices whose posting period is currently active; the admin list shows all of them.
- The admin notice list can be downloaded in full with the **Export CSV** button, with the same columns as the screen, Excel-compatible (BOM), and a formula-injection guard.
- Editing a notice takes effect immediately. **Deleting is a hard delete**. It is permanently removed on the spot, with no trash and no recovery (unlike the 7-day trash for maps and groups). However, if "Notify all users on publish" was checked, the bell notifications already sent stay in place even after the notice is deleted.

> **Tip:** Notice bodies render with the same Markdown viewer as this manual. Headings, tables, code blocks, and `#tag` pills all work.

---

## 4. Feedback Administration

User feedback (Bug / Suggestion / Question / Other) arrives on the **Feedback** page with the sender's screen and open map attached.

- Only a sysadmin can **change status** and **reply** to feedback.
- Move items through their lifecycle; setting a feedback item to **done** stamps its completion time and **locks further replies**.
- Users see status changes and replies on the Feedback page right away, but **no notification is sent automatically**. You send it deliberately with the buttons below.

### Notifying the author

The detail dialog (click a row) carries two notifications that **an admin sends by hand**. Each opens a confirm dialog first and reports back with a toast.

- **Send notification** (bottom right of the reply area): after saving a reply, this tells the author a reply has landed. It can be **sent again** after editing the reply, and it stays available on feedback already marked done.
- **Notify status change** (next to the status segment in the footer): after changing the status, this sends the new status. It is limited to **once per feedback**; afterwards the button locks and shows a check.
- What you sent is recorded in the meta rows as **"Notification sent 〈time〉"**, so you can tell at a glance whether it already went out.
- A **greyed-out** button explains itself in a tooltip: you wrote the feedback yourself (nobody to notify), no reply saved yet, or the status notification was already sent.

### Notes (working memo)

- The note button at the end of each row opens the panel; **anyone** can add notes (no role restriction), and they build up as a time-ordered log.
- **Editing** is limited to the note's author. The previous text is **kept as history**, reachable from the "edited" badge.
- **Deleting archives** the note (author or admin). It only disappears from the default list; "Show archived" brings it back.
- **Permanent deletion** lives in **Settings → Database → Tables → `feedback_notes`** behind the **Delete archived notes** button. It removes the notes and their edit history for good.

---

## 5. User Group Administration

Group creation is request-based: any user can file a group request, but it only becomes **Active** after a sysadmin approves it.

- Pending requests appear in the **Approval Queue** (and the groups pending list). Review the name, members (min 2), and managers (min 1), then approve or reject.
- A sysadmin sees **all groups**, including inactive and deleted ones, while regular users only see groups they belong to.
- Deleted groups sit in the trash for **7 days** before being purged; restore them from **Settings → Trash**.

---

## 6. Global Approval Queue

**Settings → Approvals → Approval Queue** aggregates pending requests across all maps:

- **Group creation** requests.
- **Permission downgrade** requests (removing or demoting an editor).
- **Visibility change** requests (Public ↔ Private).
- **Checkout transfer** requests (taking over another user's active editing lock).
- **Slot change** (`fw_slot`) requests - shows the map name, the action, the target, and how many sides have approved (n/m).

Each entry shows the requester and context; decide with Approve / Reject (this queue does not take a rejection reason). Map-scoped requests can also be decided by that map's approvers. The queue is your catch-all view. **Slot changes are the exception** - the decider is a direct admin of the relevant L5 (or a sysadmin), not the map's approvers; a sysadmin decides here as the fallback (section 13, "Slot changes").

> Separately, **map renames** and **subprocess registration requests** are decided by the **map owner**. Since sysadmins hold owner rights on every map, you can handle those cards for any map from the Inbox (Approvals). For subprocess registration, **saving the designation form is the approval**, and a map with no published version cannot be designated yet. Framework **confirm requests** (an admin of a higher category asking for an L5 linkage canvas to be confirmed) also reach sysadmins as fallback deciders. Approving performs the confirmation on the spot, so a canvas that fails a gate cannot be approved (section 13).

---

## 7. Directory and Employees

**Settings → Directory → Employees** shows the org directory the app uses for assignees, collaborators, and approver pickers.

- The source for people and the org chart is the **n8n HR webhook** (replacing the old AD sync). A full sync refreshes both employees and the **departments table**, while AD (LDAP) has been reduced to a **title-enrichment-only** pass.
- The table includes organization levels, employment status (active/inactive), and each user's sysadmin tag.
- **Full sync**: run it manually with the sync button on the Employees tab (still labeled **Sync all from AD**). While running, the button shows a spinner with **Syncing…** and stays disabled until the sync and the follow-up list reload finish. On completion a scanned · upserted · deactivated · deleted · skipped summary is shown. Consecutive runs are throttled to one per 5 minutes.
- **Automatic sync**: a built-in scheduler repeats the full sync every `HR_SYNC_INTERVAL_HOURS` (default 24 hours, 0 = off). The interval counts from the last sync run, so a redeploy does not push it back; if the interval has already passed, it runs 5 minutes after startup (a fresh install with no run history waits one interval). Independently, each user is single-synced once per day on login.
- **Departures**: people reported inactive by HR are not deleted; they are marked **active=false** (status: inactive) and automatically excluded from pickers and the directory.
- **Sync safeguards**: ① **Dry-run preview**: `POST /api/employees/sync-preview` (sysadmin API) returns the would-be upsert/deactivate/delete counts and sample lists without touching the DB. Check it before the first migration or a large reorg. ② **Deletion-ratio cap**: if a single sync would delete more than `HR_SYNC_DELETE_CAP_PCT` (default 20%) of the managed rows, the whole sync aborts. ③ **A mass departure is recorded, not blocked**: when deactivations (deletions included) reach 5% of the managed people and at least 10, the sync still finishes and the run is flagged **Mass departure** in the Batch jobs history, where you can see exactly who was deactivated.
- **Feed rules**: status is case-insensitive (`Active` still means active). A row without `orgLevels` keeps the person's existing org and department. When a loginId appears twice, the active row wins and the ID is listed under duplicate IDs in the run history.
- Korean names and Korean departments are now filled directly by the HR webhook, so the old import tools (Korean name import, department info import) have been removed. The email field was also removed from the model. The directory stores no email addresses.
- Assignee pickers in the editor resolve against this directory. A stale directory means missing people in pickers.
- **CSV export**: the **Export CSV** button on the Employees and Departments tables downloads all rows with the same columns as the screen. Files are Excel-compatible (BOM included) with a formula-injection guard.

### Departments and Department Heads

**Settings → Directory → Departments** shows the **departments table**, the org basis (the old dept_info is gone). The org chart and department-path resolution are both based on this table.

- Review the department list (name, Korean department, headcount) and export it as CSV. Rows with sub-departments also show **N incl. sub-departments** next to their direct headcount.
- **Department-head determination**: heads are determined from EDW position (FRNM) data collected via webhook and shown with a **Manager** tag on the department-head chain. The position pass only runs when both the EDW webhook (`N8N_POSITION_URL`) and AD (employee-number mapping) are configured.
- **Exposed positions**: a card on the Employees tab lets you check which collected EDW titles are shown as a person's position across the app (defaults: 그룹장·파트장·팀장·센터장). This is an app setting saved from the screen, not an env variable.

### Orphaned reference audit (Settings → Checks → Orphaned refs)

Finds and cleans up, in one place, every reference to a **department, assignee, or user that is no longer in the org chart** after a reorg or departure. The tab is open to **everyone**, and each person sees only the places they can normally change. Sysadmins use the same tab under the same rules, with no bypass.

- **Scope and the red dot**: the **red dot** on the name button, the Settings menu row, and the tab is on while the viewer can still fix something directly. Places that only need a notification, are locked, or wait for a publish do not turn it on. There is no read state, and the dot goes out when nothing fixable is left.
- **Cards**: one card per vanished name (department cards, person cards). Hover a case icon in the top illustration (owner, approver, collaborators, owning department, node, SP designation, group, category) to see who can fix it and whether replace and remove apply. A department can only be replaced, and owners, owning departments, and SP departments cannot be removed. When there are many cards, each section pages them three rows at a time, and the search box above a section finds a name (a login too for people, Korean initial consonants work).
- **Replace / remove with a preview**: open a card and pick the target to see the result for every place (applies now, check out and apply, new draft, approval request, notify, locked, awaiting publish). Places are grouped into one box per map, group, or category, and hovering **Nodes N** on a node line shows the titles of those nodes (up to 20, the rest as a count). Uncheck the places you want to skip, then apply. The result is decided again at write time, so a place that changed in the meantime is skipped.
- **Same rules as the everyday screens**: an approver cannot be changed while the version is in approval, sysadmins included. Removing an editor who is not the owner raises the usual permission-downgrade **approval request**. Another person's checkout is never taken over, and that person is notified instead. A published version is never edited directly. The fix goes into a new draft named **Reference cleanup** and takes effect after it is published.
- **Notifications**: places the viewer cannot fix are bundled into one **Stale refs fix request** notification per recipient (owner or checkout holder), with the map list attached. Sending again is not blocked. Replacing a departed owner sends an **Owner assigned** notification.
- On the user side the affected map cards get a **Stale refs badge**, the home **Issues** filter collects them, and the department/assignee icons on editor nodes turn the warning color.

### Catalogs: Role and System lists (Settings → Directory → Catalogs)

Manages the autocomplete lists shown in the node **Role** and **System** fields. Every signed-in user can read the lists; **editing and saving is sysadmin-only**.

- **Layout**: **Role | System** tabs at the top (with item counts), the item list on the left (filter, **Add** input, save), and the **alias** editor for the selected item on the right. **Other** in the System list is reserved: it cannot be deleted and always stays at the top (aliases may still be attached).
- **Aliases**: attach several aliases to one item (e.g. `SAP ERP` ← `sap`, `ERP`) and a user who types an alias gets the canonical spelling saved. An alias belongs to exactly one item, so an alias that collides with another item's value or alias is dropped on save with a notice.
- **Non-standard values**: under each tab's card, stored values that are not spelled as in the list (values outside the list, values that differ only by alias or letter case, and the system value `Other`) are listed with their node and map counts (across every version of every map).
  - **Add to list**: puts the value into the card's draft as a new item. Press the card's **Save** to keep it.
  - **Replace**: pick the list value to use (a value that matches by alias or case is preselected) and apply. Nodes and subprocess designations holding that value change at once in Drafts, published, expired and confirmed versions alike. No approval and no new Draft; each changed version gets a **Value standardized** entry in its history. With **Register this spelling as an alias** (on by default), typing the same spelling later saves the list value. If the card has unsaved changes, save them first.
  - Anyone who has that version open in the editor does not need to reload. On their next save the editor fetches the new values, applies the standard value to any system or role they have not touched, keeps their other edits and saves (the old value is not written back, and a toast says so).
- **CSV import**: upload a two-column `value,aliases` CSV (aliases separated by `|`, header optional) to merge into the list (preview of added and duplicate counts).
- **Where it applies**: the editor (inspector, node edit dialog, designation dialog, group bulk edit), CSV import, the AI assistant and consultant interview, and AI L5 campaign registration all normalize values against the same lists. A system or role not in the list is stored as typed. After saving, user screens pick the change up on the next fetch without a reload.

### Local Accounts (ldap mode only)

The **Settings → Directory → Local Accounts** tab appears **only while the server's auth mode is `ldap`**. It issues ID/password logins to **external consultants** who have no directory (HR) account.

- **Create account**: login ID, name, department code (optional), and password.
- **Login order**: a sign-in checks local accounts first, then falls back to AD (company account) authentication. Attempts are throttled to **5 per 5 minutes** per login and client IP, and pressing sign-in many times at once cannot exceed that (a successful sign-in resets the count).
- **Management**: per account, **Reset password**, **Deactivate / Reactivate**, and **Delete** (permanent, no undo). When a consultant's engagement ends, deactivate the account first before deleting.
- **Sysadmin toggle**: grants sysadmin to local accounts only (AD/HR directory accounts are designated via `BPM_SYSADMINS` alone, see section 1; effective in ldap mode only). When the HR sync takes over a local account with the same login, this grant is removed automatically.
- Token lifetime, secret rotation (invalidates every session), and other operational contracts live in `docs/deploy/deploy.md` §2.1.

---

## 8. Database Viewer & Operations Dashboard

**Settings → Database → Tables** is a read-only browser over the backend database with server-side paging, sorting, and filtering.

- Use it for spot checks. It never writes. The `password_hash` column of local accounts shows as `[redacted]` on screen and in CSV, and search skips it.
- **CSV export** (sysadmin only): the **Export CSV** button in the header downloads **all rows** with the current sort and filter applied, streamed from the server (no paging). Excel compatibility (BOM) and the formula-injection guard match the admin-table exports.
- **Login records** live in the `login_records` table: one row per user per day, written on first authentication of the day. This is the audit view for "who used the app when".
- **Notification retention**: `notifications` keeps only the **most recent 100 rows per person**, a fixed policy (not adjustable). Overflow is auto-deleted oldest-first, regardless of read state, whenever a new notification arrives.

### Purging Notifications by Date Range

Selecting `notifications` in **Tables** adds a from–to date range and a **Delete in range** button to the header.

1. Pick the range to delete and click **Delete in range**.
2. A **preview dialog** groups that range's notifications by content (type + message), showing recipient counts and the date span (everything is **selected by default**).
3. Uncheck any groups you want to keep, then confirm. Every recipient row in the selected groups, within the range, is **hard-deleted**. **There is no undo**, so use with care.

### Batch Job Status (Settings → Database → Batch jobs)

Shows the latest attempts of the **DB backup**, the **HR (people) sync**, **Run retention**, and **Map cleanup**, per job. The last **success** and the last **failure** each keep their time and summary, so you can tell at a glance in the morning whether the overnight batches ran clean. A failure row newer than the last success is your signal to act.

- **Backup now (on demand)**: the **Backup now** button on the DB backup card makes a backup outside the daily schedule. In production (postgres) the backend drops a request file that the sidecar picks up within seconds to run `pg_dump`, so after the "Backup requested" notice, re-check the list a moment later; local sqlite copies immediately. If it says "The backup request could not be written", the sidecar has not restarted with the new script yet: run `docker compose up -d --force-recreate db-backup` once on the server.
- **Backup files and download**: the same card lists the backup files in `${BACKUP_DIR}`, and each can be **downloaded** for an off-server copy (sysadmin only).
- **HR sync history**: below the HR card, every full sync run is listed newest first (latest 30 shown, 200 kept). Each run shows how many people were scanned and how many were new, left, rejoined, removed or duplicated; expand a run to see each person's name, ID and department. Mass-departure runs carry a **Mass departure** badge. People deactivated by a feed accident come back on the next good sync, but approvals cancelled and checkouts released in between do not, so use this list to find who needs follow-up.

### Run Cleanup (Settings → Content → Runs)

Run checks (Getting Around manual, section 7) are records that pile up separately from maps, so old runs are cleaned up every night. The **Run retention** job runs daily at 03:30 KST and leaves its result on the Batch jobs card above.

- **Idle and summary**: counted from the last day anyone touched the run (a status change, comment, switch to shared, stop, or reopen). After **Days idle until a warning** (default 30) the participants get an idle notice, and after **Days idle until auto stop** (default 40) the run is stopped. A finished or stopped run is stripped of its step records and comments once **Days after finishing until only a summary stays** (default 30) have passed, leaving a one-line summary (runs that are kept with **Keep** are excluded).
- **Caps**: **Solo run cap (open per person)** (default 10) · **Shared run cap (open per map)** (default 30) · **Shared keep cap (per map)** (default 50) · **Solo keep cap (per person)** (default 10). Caps apply to new runs and keeps as soon as you save; day counts apply from the next cleanup run.
- The input range is 1 to 3650 for days and 1 to 1000 for caps, and auto stop must come after the warning for the form to save.
- Runs of a map in the trash are not cleaned up but hidden, and permanently deleting the map deletes its runs and run notifications with it (section 9).

### Daily Automatic DB Backup (production server)

The server compose stack includes a **`db-backup` sidecar**:

- It runs `pg_dump` once a day after **04:00 KST**, plus once right after the container starts when today's dump doesn't exist yet (deploy baseline).
- A dump is **kept only after it passes `pg_restore --list` verification**, and the outcome is recorded on the Batch jobs tab.
- Dumps land on the host at `${BACKUP_DIR}` (default `./backups`); retention is `${BACKUP_RETENTION_DAYS}` (default **14 days**). Older dumps are pruned automatically.
- For now backups live **only on the server disk**. That leaves disk failure uncovered, so periodic off-server copies are recommended. **Recovery procedures (overwrite restore, fresh server) follow the `docs/deploy/backup.md` runbook.**

### Dashboard (Settings → Analytics)

Live operational metrics from the database, at a glance:

- **Operations**: counts of all maps, published, in-progress, and trash; open comments; unread notifications (yours); and checkout transfer requests.
- **Version status**: the distribution of versions across draft, in-review, approved, published, and expired.
- **Adoption by department**: the share of departments that own a map. The denominator (which departments count) is picked by the admin in the **Coverage** sidebar.
- **Login & activity** and **Cumulative growth** (running total of maps and versions created in the selected period): a period filter (**7 days** / **1 month** / **3 months** / **Custom**) adjusts the time series. Snapshot metrics ignore the period filter.
- **Recent version events** and **AI usage** (7-day / 30-day call counts, top maps).

**Dashboard access** can be delegated by a sysadmin. Grant it from the **Access** sidebar on the right of the dashboard to people, departments, or user groups, and a non-admin with a grant can open the dashboard (sysadmins always can). With no grants, only sysadmins see it.

---

## 9. Trash and Recovery

Deleting a map or group is a **soft delete**. It moves to the trash and is permanently purged after **7 days**.

- Owners see their own deleted maps in **Settings → Scheduled deletion**; a sysadmin sees **everyone's**.
- **Restore** brings a map back intact (versions, nodes, permissions).
- After the 7-day window the purge is permanent. There is no undo beyond that point.
- **Instant purge (sysadmin only)**: the instant-delete button on a trash row removes a map immediately without waiting out the 7 days. It only works on maps already in the trash (soft-deleted), and **cannot be undone**, so use with care.
- While a map is in the trash, its run check does not open, and its run notifications carry a **Map in trash** chip. Restoring the map brings everything back as it was, and a permanent delete (instant or 7-day expiry) deletes the run records and run notifications with it.

### Map cleanup (Settings → Checks → Map cleanup)

Collects maps that were made as a test and forgotten, notifies their owners, and moves only the maps nobody touches during the grace period to the trash. Notices go out only when an admin sends them.

- **Candidates**: maps that match at least one reason below, longest untouched first. Narrow the list with the reason pills and sort by column header. Maps matching the first two reasons are preselected, and you pick the rest yourself.
  - **2 nodes or fewer**: only Start and End, or not even those
  - **1 step or fewer**: at most one node besides Start and End
  - **No connections**
  - **Test-like name**: test, dummy, and similar
  - **No edits for over 90 days**
- **The line under the map name** shows the status and name of the newest version. The **Subprocesses used** column lists the other maps this map uses. Hover it to see the full list.
- **Maps left out**: edited within the last 14 days (you can change this on the screen), published or in approval, connected to the framework or an L5 canvas, designated as a subprocess or used by another map, with run records or a pending request, or imported by a consultant.
- **Sending notices**: select maps, set the **grace period** (14 days by default, 1 to 90), and send. The owner and directly added editors or above receive **one notification per person** that lists their maps. People who can edit only through a department or group are not notified. Maps with nobody to notify (a departed owner, for example) are not preselected, so check them before picking.
- **What keeps a map**: editing it or answering **Keep using** within the grace period takes it off the list. Changing the map settings, collaborators, or approvers, commenting, and AI chats also count as edits. Just opening a map does not. Maps someone chose to keep or restored from the trash still show up as candidates later, but are not preselected.
- **Scheduled**: maps with a notice and the date they move. **Cancel notice** takes one back.
- **The move**: a job at 03:30 KST on the due date moves the maps and leaves its result on the Batch jobs card. The same people get one notification listing the moved maps, and owners can restore them from the trash for 7 days.

---

## 10. Version Workflow · Admin Powers

Everything in the user manual's workflow section applies, plus:

- **Force checkout**: take an active editing lock when the holder is unavailable. Use it sparingly; the previous holder loses unsaved work context. Checkouts never expire on their own (they change only by transfer, an approved request, or force checkout), so this is how you reclaim an absent holder's lock.
- **Decide anywhere**: as effective owner you can submit and publish on any map, and decide checkout requests and transfers. **Withdraw** is the exception: Pending and Approved versions can be withdrawn only by the **submitter**; only a Rejected version can be withdrawn by the map owner or a sysadmin. One exception: when the submitter has left the company or lost edit access to the map, a sysadmin can publish or withdraw that Pending or Approved version instead (the Publish and Withdraw buttons appear in the approval panel).
- **Approver reassignment**: when a map has no active approver (e.g. the only approver left the company), use the forced-reassign flow in Map Settings → Approvers to appoint new ones.
- Remember the publish rule: publishing a version marks the previously published one #Expired, a terminal state that cannot re-enter approval. Use **Republish** to start a new cycle from it.

---

## 11. Publishing This Manual

**/manual** can hold multiple documents (like notices). Manage them from **Settings → Content → Manual**:

1. In the **document list**, click an existing document to edit it or use **New document** to add one. Delete with the trash button on each row.
2. Pick the format (**Markdown**/**HTML**, HTML is sanitized before rendering) and the **language (Korean/English)**. The viewer lists only documents matching the current KO/EN toggle.
3. Write in the editor, **Upload .md** to load a file, or **Load bundled** to start from the copy shipped with the build.
4. **Preview** renders exactly what users will see; **Publish** makes it live at /manual immediately.

- **Automatic sync from deployed files**: the six manuals in the repository's `docs/manual` (getting around, editing maps, administrator, each in Korean and English) ship with the deployment. When the backend starts, and whenever the manual list is opened, changed files are applied to the documents automatically (the files are the source). These documents carry a **Synced from file** chip in the list and open read-only with a note (no editing, upload, publish or delete). To change one, edit the md file and redeploy. On the first sync, a hand-uploaded document with the same language and title is taken over by the file document, and a document whose file is removed is deleted too. Other hand-made documents stay editable as before. The production compose mounts `./docs/manual` and `./docs/notices` read-only into the backend.
- The list title is **auto-extracted from the first heading** on save.
- Upload KO/EN documents as pairs in the same order. Switching languages in the viewer opens the document at the same position.
- With no documents registered, the viewer shows the default manual shipped with the build.
- **Bundled fallback**: if nothing was ever published, the app serves `backend/app/manual.md` shipped with the build, and the viewer shows a **Bundled with build** badge instead of an update time.
- The same publish is available as a sysadmin API call:

```
PUT /api/manual
{ "format": "markdown", "content": "<the full markdown>" }
```

The viewer builds its table of contents from `##` and `###` headings, so structure documents accordingly. The renderer supports headings, flat lists, tables, fenced code blocks (hover to copy), inline code (click to copy), blockquotes, links, bold/italic, and `#word` pills. Images and raw HTML are not rendered.

---

## 12. AI Chat Settings

**Settings → Content → AI chat** (sysadmin only). Changes apply immediately (no redeploy).

- **Chat storage**: AI chat conversations are always stored on the server (scoped to user + map; only the owner can view them). This is not a toggle. They live in the `ai_chat_sessions` (chats) and `ai_chat_messages` (messages) tables, browsable in the table viewer.
- **Retention caps**: admins tune the number of chats per map, messages per chat, and days kept since last activity. Overflow is pruned oldest-first.

| Key | Default | Range |
| --- | --- | --- |
| `ai_chat_max_sessions_per_map` | 20 | 1–200 |
| `ai_chat_max_messages_per_session` | 200 | 10–2000 |
| `ai_chat_retention_days` | 180 | 7–3650 |

- **Chat loading tips**: manage the feature tips shown while earlier messages load in chat. One tip per line (200 chars each, up to 50). **Save an empty list to restore the 20 defaults.**
- **AI access switch**: the toggle at the top of the panel suspends every AI feature (chat, interviews, …) without a redeploy. AI is effectively available only when `AI_ENABLED` is on and this switch is on.

### Knowledge Base (Settings → Content → Knowledge base)

A library of **organization documents the AI consultant can cite during interviews**. Upload SOPs and guides to ground its answers. Supported formats are pdf, docx, pptx, xlsx, xlsm, csv, txt, and md (max 20 MB per file); add files with **Upload** and reload the list with **Refresh**. The knowledge base works only when both `AI_ENABLED` and the embedding server `EMBED_URL` (section 14) are set.

### AI Prompts (Settings → Content → AI prompts)

**Override the built-in prompts** used by the AI features (chat, interviewer, drafter, …) from the screen. Saving applies immediately without a redeploy, and clearing an override falls back to the prompt shipped with the build. **While an override is in place, prompt improvements shipped in code are not picked up**, so re-check after deployments whether each override is still needed.

---

## 13. Framework Management

> The work framework is still at a **pilot stage**. Its screens and data may change.

**Settings → Framework** manages the work-framework category tree. The toggle at the top switches between the **Manage** view (tree, admins, AI L5 campaigns) and the **Status** view (linkage-canvas confirmation board). A sysadmin sees the whole tree; a **user delegated as a category admin** gets the same screen in Settings, scoped to **their own subtree**.

### Category management and level delegation

- **Layout** · the Manage view is two columns: the **category tree** on the left and the **detail panel** on the right. Clicking a row's name selects it (and expands it when it has children; a chain of single children keeps opening until it forks); the panel header then shows the level pill, name, and code, and the info line below shows **Maps · L5 · Managing dept · Admins · Canvas** (plus an **Open** link when an L5 has a linkage map). The selected row is tinted in the tree. Typing in the search box above the tree and clicking a hit expands the ancestor branch and selects that row right away.
- **Category management** · add child, rename, managing department, linkage admins, move, and delete all sit as **buttons in the right detail panel** (tree rows no longer carry action icons). Actions you cannot run are disabled rather than hidden, so hovering a button tells you why (nothing selected, max depth, outside your delegated scope). Max 5 levels, and a category cannot move under its own subtree. A move that changes levels is refused when the moved categories hold maps (trash included) or linkage canvases (422, move them to a parent at the same level), and a move or rename is refused when the new parent already has a child with that name (409). Deletion is refused when the subtree has linked maps or when a placeholder on another canvas points at it (409, remove the placeholder first); otherwise the whole subtree is deleted. **Maps can be assigned only to leaf categories (L5).** Renaming a category renames its linkage-canvas map along with it, and **a category (subtree) that has a canvas cannot be deleted until the canvas is cleaned up** (409, a canvas in the trash counts until it is purged). A canvas in the trash reads as "no canvas" on the home, summaries and dashboard, and returns to its L5 when a sysadmin restores it. If the L5 made a new canvas in the meantime, the old one cannot be restored (409). Two categories with the **same name** cannot exist under one parent (409). A **managing department** left empty is inherited from the parent category, and the category's linkage canvas takes that value as its owning department, which is where it appears in the **L5 canvases** group of the home org tree.
- **Delegation scope**: a category admin can add children, rename, and reorder inside their own category (including the delegated category itself). **Move and delete** are refused on the delegated category itself and allowed only on categories below it, and a move's new parent must stay inside their scope. **Appointing admins** is allowed only on levels below their own (a higher admin may also replace an L5 admin with themselves; whoever is removed gets an **Admin role removed** notification). **Admins appointed on an L5 only** can edit and confirm the canvas but every structural change is refused. **Creating top-level categories and running AI L5 campaigns (registration included) stay sysadmin-only.**

### Linkage admins

- Select a row in the tree, then use the **Linkage admins** button in the detail panel to appoint the **linkage-canvas editors** (users/groups). In the dialog, additions and removals are **buffered and saved with one Confirm click**; Cancel, `Esc`, or clicking outside discards them.
- The grant **inherits downward**. Appointing at a higher level (L1–L4) covers every L5 canvas underneath ("Admins granted here also manage every category below it").
- Admins are listed in the **Admins item of the detail info line**, not on tree rows: only the ones **directly appointed** on the selected category, up to three, with the rest behind a **+N** hover tooltip. Names use the language-based "primary (secondary)" dual display.

### Confirmation governance

- A linkage canvas exists as a real map (`mode=framework`) but never appears in the regular map list or the subprocess library. Confirmed snapshots carry the **confirmed** status, separate from publishing, and cannot be deleted; neither can the live draft. Regular map workflows (submit, publish, approvers, collaborators, rename requests, subprocess registration) are **blocked on the server** for canvases.
- **Six confirm gates**: all linked L6 placed · no placeholders · no stale links · all linked L6 published · no exit-less loops · splits use a decision or a parallel exit (one next step per end on subprocesses; parallel exits take two or more; decision and start nodes are exempt). The **Confirm readiness** checklist on the editor's Approval tab is the single source, and the confirm button stays disabled while any gate fails.
- **Who confirms**: only the draft's checkout holder confirms directly, and only when they are a **direct admin of that L5** or a sysadmin. Admins of a higher category send a **confirm request** (their checkout is released automatically on send); recipients are the direct L5 admins plus sysadmins (fallback deciders). A direct admin or sysadmin who tries to request is told to confirm directly (409). The requester can withdraw until it is decided (the checkout does not come back), and the outcome goes out as a confirm approved/rejected notification.
- **Draft visibility**: the live draft before confirmation is visible only to admins of that category or a parent and to sysadmins. Everyone else lands on the latest confirmed snapshot, with an empty-state notice when none exists.
- A category admin's **major confirmation** permanently prunes the previous major's intermediate minor snapshots (X.0 and the last minor are kept). The confirm dialog previews what goes.

### Slot changes

- Which L5 category a map belongs to is managed as a **slot** (assign, unassign, move, hand off, delete - from the Framework pill on the home card), and the decider is the **direct admin of that L5** (sysadmins too) - admins of a higher category (L1–L4) can edit the canvas but cannot decide a slot change directly, only request one. A move between two L5s needs approval from **both L5s' direct admins** (one admin covering both counts as a single approval).
- When the requester is themselves a direct admin of the affected L5 (or a sysadmin), the change **applies immediately** with a notice dialog; otherwise a request (`fw_slot`) is created and appears in the L5 admins' Inbox, the map's Approval tab, and **Settings → Approvals → Approval Queue** (section 6).

### Status board

The **Status** view lists every L5 in scope in one table: **Path / Latest confirmed / Status** (Ready · Blocked · No canvas) with an **Open** button. Blocked canvases carry their failing gates as negative pills (Missing L6 · Placeholders · Stale links · Unpublished L6 · Exit-less loop · Split without a decision or parallel exit). The **category summary card** in the home Framework view shows the same verdicts under "Subtree confirmation".

### Registration report (Interview import)

The **Register** step of an AI L5 campaign ("Fill an L5 with AI" below) applies the assembled interview JSON 0.5 document through this import engine. Validate with **Dry run**, then **Apply** (sysadmin only). The screen for uploading consultant JSON files and the external AI prompt copy were removed (2026-12-14).

- **Format**: interview JSON **0.4** (with the `relations` flow graph) and **0.5** (adds external L6 references, `externalTasks`) are accepted. Old consultant-only items that the campaign assembler does not produce (owner, approvers, category admins, To-Be, screen, quoted remarks, and so on) are ignored with an "unknown key" warning. A document with errors is skipped as a whole, and the import is idempotent, so re-running the same document is safe. A file that would move an existing category under another parent, or that carries the taskId of a map belonging to another L5, is also skipped as an error. Move categories in the framework screen and maps through slot approval first. When only a category name differs, the file's name is applied with a warning. Contract: `docs/samples/interview-json-0.5.md`.
- **External L6 references (0.5 `externalTasks`)**: when a flow edge points at an **L6 in another L5**, it is referenced by "owning L5 code + L6 name" only, without a taskId. If that L5 has not been delivered yet, only the L5 lineage is created and the canvas gets a placeholder titled **`(L6 unspecified) <L5 name>`**; when exactly one normalized name matches inside that L5 it is connected automatically (two or more matches keep the placeholder with a warning). When a later delivery resolves it, the L5 admins get an **External L6 connected** notification and a version event is recorded.
- **Dry-run report**: a **two-column layout**. The left column holds the **Summary** (six cells: files, maps, canvases, warnings, ...), the **Needs attention** digest (repeated warnings collapsed to one line per kind with affected maps and counts), **External L6** (connected, placeholder, ambiguous, no source), and **Governance changes**; the right column holds **file cards → L5 linkage canvas → map list** (capped at four rows; expanding a row shows a **map preview**, an L5 canvas a **canvas preview**). Clicking an item moves focus to the related card, the status pills filter the list, and file-level issues collect in a separate digest. Messages are bilingual (English + Korean), and raw keys such as taskId show only behind the # icon tooltip. Pressing Dry run opens the report area first with a spinner ring, and the result fills the same spot; the report body stays within the viewport height with the **left and right columns scrolling independently** (scrolling the right side keeps the summary in view). A sticky toolbar at the top of the right column carries the count, a search box, and sort options (**Order / Name / Issues / Maps**), and cards load ten at a time as you scroll (an item picked on the left that is not yet visible is revealed and scrolled to). The applying, re-validating, and applied notices appear as a translucent layer centered on the report body.
- **Governance changes (re-import)**: when an existing map's **owning department** differs from the delivery, it is listed as a row in the "Governance changes" section. Each row is decided with a **Keep ↩ / Replace ⇄** dropdown (Keep by default); **only checked (Replace) rows are replaced on apply** and the rest keep their current value. Apply from the sticky bar at the bottom of the report ("N maps · M governance changes checked").
- **Owner assignment**: a campaign document carries no owner, so for a new map the registering sysadmin holds the owner seat temporarily and the card shows an **Owner unconfirmed** pill. Hand it over with Map Settings → Danger Zone → **Transfer Ownership** and the pill clears. Re-registration never touches the owner or approvers of an existing map.
- **Department path resolution**: the delivery's `department` (a slash path from the root) is matched to the org department tree in four steps: exact match → match with leading levels dropped → unique suffix match → department mirror chain alignment. When none matches, the **delivered path is registered as is** as the owning department and appears under that name in the home department tree. Remap it on Settings → Directory → Departments.
- **Landing rules**: activities (L7) become nodes (input/output/system/parallel exit, with a Rule line in the description) and flow edges (seq/branch/loop/bypass) become connectors. An exclusive branch promotes its source node to a decision, a parallel branch turns on the source node's **Parallel exit**, and a loop back to the same node synthesizes a branch node titled **"반복 여부(자동 생성됨)"** (fixed Korean title: "repeat? - auto-generated"; from the second one in a map it gets a number, such as "반복 여부(자동 생성됨) 2", so CSV round-trips never see duplicate names). When an activity has two or more outgoing connections that are not all parallel (a loop back plus the next step, or several sequential edges), a branch node is inserted right after it to split them (the repeat title when a loop is mixed in, otherwise "{activity} 결과", with a warning row in the report), so splits always go through a decision or a parallel exit. End nodes are created untitled and show as **End** in the editor, and an end title someone added is kept on redelivery. Start/end conditions, total time, touch time, and system land as map fields. **Annual volume and FTE** land both as the map's subprocess designation reference values and as the L5 canvas node values. Outputs and inputs that match exactly are auto-linked as IO links, nodes are auto-laid-out horizontally, and an editable draft is created right after publishing (an untouched draft is reused by the next delivery). When one activity lists the same item as both input and output, the values still land but the report carries a warning row (handoff activities are exempt).
- **Role and system normalization**: the delivery's `ownerRole` lands as the map's subprocess designation **Role** (the `Owner role:` line in the map description is kept as is, and it is not propagated to activity nodes). System values on the map and on activity nodes are checked against the **catalog (Settings → Directory → Catalogs)**: aliases become the canonical spelling and values not in the list are stored as delivered; a value changed to the canonical spelling leaves one "system 'x' normalized to 'y'" row per map in the report. The normalized result is also what re-delivery comparison uses, so registering the same document again is not flagged as a "change".
- **L5 linkage canvas**: created or augmented from the flow between top-level L6s (exclusive branches insert a decision node, parallel branches turn on the source L6 node's parallel exit, loops are laid out as return edges). Re-deliveries **only add** nodes and never move them, and skip the canvas while someone else holds its checkout.
- **External taskId placeholders** - when a flow edge points at a taskId absent from this delivery, it lands as a **placeholder node titled with that code** (uncategorized). A later delivery that includes the taskId resolves it automatically (edges are kept) - the confirm checklist's **No placeholders** gate catches it until then. If a map for that taskId already exists (delivered earlier by another L5), it is placed as a real external-L6 node instead of a placeholder. A slot assignment or move that brings a map into an L5 also fills any matching placeholder elsewhere on a linkage canvas, the same way a later delivery does.
- **GMP and inherited values**: classify GMP (GMP Direct / Indirect / Non-GMP) and settle conditions/times on the tiles in **Map Settings → Subprocess** (editable before designation too); the GMP you select survives redeliveries. When an AI campaign answer clearly says GMP direct, indirect, or non-GMP, it fills the map's GMP **only if it is empty**. An answer such as "GMP applies" that does not tell direct from indirect is left blank, and a value that differs from the one already set is not applied and shows as a warning row in the report. Node values the delivery does not carry (role, link, per-run metrics (except annual count and FTE on link nodes: an L6 map's linked nodes take the delivered values, and an L5 canvas's L6 nodes only fill empty cells), conditions, input required/optional marks, node width, groups, a link node's version-follow setting, and, while the inputs and outputs are unchanged, IO links and data forms set by users, plus an activity's department and assignee and a node color that is not the exception mark) are also inherited from the same node of the last published version, so values people refined are not wiped by a redelivery. Activities are matched by name first, and an activity whose name alone changed is matched by position. An activity whose name and position both changed counts as new and inherits nothing. A map's subprocess cost, which the delivery has no field for, is left as it is when it arrives empty.

### Fill an L5 with AI

Fill an L5 through a conversation with AI instead of a document (sysadmin only). You start by **picking the target row in the category management tree**: click a row on the left, or find it through the search box, and the right detail panel shows the **tile actions** that fit that level.

- **Tiles in the admin panel also drill down.** At levels 1 through 3, the **Go deeper** block of the detail panel lists child categories as two-column tiles; clicking one moves the selection there (a tile shows an **n in progress** badge when sessions exist under it, and a long list folds into "+n more in the tree"). Level 4 shows a name field with a **Create L5 and start with AI** tile, and level 5 shows a **Work with AI** tile (**Resume AI session** when a session is already in progress) in the same spot.
- **Fill an existing L5** · select a level-5 row and press the **Work with AI** tile to open a campaign session for it. When that L5 already has a session in progress the tile reads **Resume AI session** and takes you into the same session.
- **Create an L5 and start** · select a level-4 row, type the new L5 name in the name field of the detail panel, and press **Create L5 and start with AI**; the category is created under that L4 and the session opens right away.
- On an L4 row the create tile stays disabled while the name is empty, and **an L5 with the same name under that L4** is refused with "An L5 with this name already exists here". There is no separate session list: to return to a session, pick the L5 row and press **Resume AI session**.

- **Four steps.** (1) **Plan**: given an optional brief and attachments, AI proposes a list of L6 task cards to register under that L5. The screen has three columns: the brief and attachments on the left, stage rows in the middle (top to bottom is the order, one row is in parallel; stages are computed from each card's preceding cards), and the selected card's details on the right (name, summary, role, department picked from the registered department list, preceding cards read-only, remove). Drag a tile onto another row to move only that card (its preceding cards become the whole previous row; other cards stay put), within a row to reorder, or onto the dashed bottom row to open a new stage (Alt+arrows on a selected tile do the same). When a row empties, the rows below pull up one stage a moment later. To pick preceding cards, **right-click** a tile and check cards from the previous row (several allowed). Dashed curves connect a card to its preceding cards, and hovering a tile highlights the tiles linked above and below it. Branches and conditions are not set here; they come in the connections step. The **External L6** tab at the top of the left column opens the same Framework L6 panel as the linkage canvas: drag an L6 from another L5 onto a stage row, or press "Add as tile" in its preview, to create an **external reference tile** (colored per origin L5, with the origin L5 badge; the keep and revise chips on plan tiles read gray and amber); "Reference an L5 only" below it adds a tile for an L5 whose L6 is not known yet. Even when that tab is out of view, right-click an empty spot on the board and choose **Add external L6...** to open it, or right-click an unnamed new card (made with +) and choose **Browse external L6...** to pick one in the framework picker modal; that tile then turns into an external tile in place (stage and preceding cards kept). Existing L6 cards and tiles that are already external are not eligible. External tiles skip the questionnaire and drawing, take part only in preceding cards and the connection canvas, and on registration link to the map of the same name in that L5 or stand as a placeholder. A removed card does not vanish at once: it stays as **pending removal** (red tile, strikethrough) and can be restored from the details column or the right-click menu; it drops out only on save or lock. Edit, add, or remove cards, then press **Lock**; the list is fixed and questionnaire prep starts in the background for each card. (2) **Questionnaire**: answer an AI-generated, mostly multiple-choice questionnaire for each L6 card. The questions focus on settling what is ambiguous in the procedure (who decides, branch conditions, where a rejection goes back to, parallel or sequential, exception paths, where the L6 starts and ends) rather than filling fields; anything already readable from the brief, attachments, or existing maps is not asked but pre-filled as the suggestion, and each question carries a one-line reason underneath. Sections run decisions and exceptions, activities, basics, inputs and outputs. Every choice question must be answered before you can submit (a blank free-text answer stays **unanswered**; the suggestion is not applied for you), a card that does not need detail yet can be skipped with **Create as placeholder** above the questionnaire (both questionnaire and drawing are skipped; "Draw again with AI" restores it before registration), a single-choice question can take **more than one answer** via the icon in its corner, and each question accepts a one-line **comment** plus a **submission comment** on the review screen (the AI reads them with the answers). Submitting immediately draws that card's flow in the background while the next questionnaire is prepared. A submitted card cannot be reopened. (3) **Connections**: entering the step, AI proposes the flow between L6s right away (an overlay ring holds for at least 1.5 seconds while it works). The preceding-card structure from the plan is the backbone: every preceding pair becomes an edge, the entry point is a first-stage card, and an edge that runs against the plan order is drawn as a loop. The editable **L5 linkage canvas** fills the screen and the feedback chat floats above it as a window (drag it, resize it, or minimize it into the same draggable sparkle chip as the editor's AI assistant and click it in place to restore; the board on the left already lists the L6 cards). The L6 nodes on the canvas are the same node component as the L5 map, so they show each card's role, department, and summary; the rolled-up parameters stay empty until registration creates the linked maps. On the canvas you can drag nodes to reposition them, right-click a node for a menu to insert or remove a branch (decision) after it; click a connector to select it (Delete or Backspace removes it), double-click it to type its label (a condition), or right-click it for an edit-label / delete menu; every edit auto-saves with a 300ms debounce. A card that is not a branch node has one outgoing connector, so dragging a new one from a card that already has one marks the old connector in red dashes and replaces it after confirmation. Instead of editing by hand, send a plain-language request in the chat (for example, "swap the order of the first two steps") and AI redraws the canvas to match. Plain-language changes all go through the chat: the current nodes and layout stay and only the requested part changes (say "start over" to get a fresh flow). The **Propose again** button at the top is different. It discards the canvas, including your manual edits, and proposes from the cards again; it asks for confirmation first and leaves a "Proposed again from scratch" line in the chat history. Clicking a board row opens that card's flow preview and feedback chat (the tile at the bottom of the board brings you back to the connections step), **Revise** (asks the questions again and redraws only that card) still works the same way, and pressing **Confirm connections** finishes the step. (4) **Register**: the assembled document goes through the "Registration report" screen above. Entering this step **runs the Dry run automatically** so the report appears right away, and **Back to connections** returns you to the previous step at any time before Apply. Once registered, a translucent layer with a completion card (open the L5 canvas, download the JSON) appears over the report.
- **Any board row is clickable, whatever its status.** Clicking a row on the left board opens that card's panel on the right: a pending row shows a preparing indicator, a row being answered opens the questionnaire, a just-submitted row shows the answers with a drawing indicator, and a finished (drawn) card shows the flow **preview** together with the **feedback chat** so you can ask for changes to that card alone in plain language (this keeps working after you reach the register step, too). Closing the panel returns to the automatic flow (the card currently in progress).
- **Existing L6 maps are loaded first.** Starting a session reads the L6 maps already registered under that L5 and feeds them into the plan, the questionnaires, and the drawing. The plan screen shows a "n existing L6 maps were loaded" note, and each loaded map arrives as a card with an **Existing** chip at the top of the list. An existing card defaults to **Keep**, meaning this round leaves it alone (it shows as a dashed, dimmed tile and cannot be dragged); select the card and switch the **Keep / Revise** toggle in the details column to Revise and only that card goes through a questionnaire again. A revise questionnaire and its drawing start **from what is registered today**, asking what to change and leaving anything you do not answer at its current value. Existing cards cannot be deleted (removing one brings it back on save). On Lock, kept cards land on the board as **Drawn** without a questionnaire and only revise cards queue up. The board and the connections screen carry the same **Existing / Revise** chips, and a kept card's **Revise** button switches it after the lock. In the register Dry run a kept L6 reads **Unchanged** and a revised one reads **Updated**. Registration does not rewrite a kept L6 at all, so whatever its owner adjusted stays. Asking for a change in a kept card's feedback chat turns that card into a **Revise** card, and the edited row is registered. If the owner published that L6 again after the campaign started, **Confirm connections** blocks that revise card; reopening the card redraws it from the latest published version.
- **Brief and attachments are kept apart.** "Purpose and scope" on the left of the plan screen is text you write; attached documents are listed below it, one entry per file. Attaching alone generates nothing. Once the brief and attachments are in place, press **Propose L6 cards** and the AI reads both. A wrong file is removed with the delete button on its row, then propose again (nothing accumulates).
- **Free-text answers start blank.** A free-text question on the questionnaire screen opens with an empty box; press **[AI suggestion]** and, after a short ring, the suggested value types itself in (leaving the box commits that value). Hover a committed answer to reopen it with the pencil icon. Submitting the box blank leaves it unanswered; **Fill all with suggestions** at the top fills free-text questions too.
- **Cards that fail on the AI side.** When the AI reply does not match the expected format, the request is repeated up to three times with the validation errors fed back; if it still fails, the card stops as "Failed". Use **Retry** on the board, or **Skip with placeholder** to register that L6 as a one-activity placeholder and keep the session moving (draw it in the editor after registration; the card keeps a "Placeholder" tag). On a revise card the same buttons (including **Create as placeholder** above the questionnaire) read **Keep as is** and leave the existing L6 unchanged.
- **Pause, resume, and returning to a session.** The pause button at the top of the board stops background generation (questionnaire prep, flow drawing); resume continues it. A session is stored in the database, so leaving the page does not lose it. Pick that L5 row again in the management tree and the **Resume AI session** tile takes you back into the same session; the child tiles of higher categories carry an **n in progress** badge so you can see where sessions are.
- **Registration follows the "Registration report" rules above.** Pressing Apply publishes the maps right away, and the L5 linkage canvas stays a draft until it is confirmed (same rule as Chapter 13, Confirmation governance). From the completion screen you can open the linkage canvas or download the assembled JSON.

---

## 14. Configuration Reference

| Variable | Where | Effect |
| --- | --- | --- |
| `BPM_SYSADMINS` | backend `.env` | Comma-separated login IDs granted sysadmin |
| `AUTH_MODE` | backend `.env` | Auth mode: `keycloak` \| `ldap` \| `dev`. Empty falls back to legacy `AUTH_ENABLED` (`true`→keycloak, `false`→dev). The frontend has no build-time equivalent. It reads the resolved mode at boot from `GET /api/auth/mode` |
| `AUTH_ENABLED` | backend `.env` | Legacy on/off switch, superseded by `AUTH_MODE`. Kept for backward compatibility |
| `AUTH_JWT_SECRET` | backend `.env` | Signing key for ldap-mode session tokens (**required in ldap mode**). Rotating it invalidates every issued session immediately (kill switch) |
| `AUTH_JWT_TTL_HOURS` | backend `.env` | ldap-mode session token lifetime in hours. Default 8 |
| `DEV_ENFORCE_PERMISSIONS` | backend `.env` | Enforce RBAC locally even with auth off |
| `MANUAL_URL` | `.env` (compose) | Manual-site button on the editor toolbar (hidden when empty) |
| `N8N_HR_URL` | backend `.env` | n8n HR webhook URL (single source for people and org chart). Sync activates only with the token set too |
| `N8N_HR_TOKEN` | backend `.env` | HR webhook X-API-Key secret (shared with the EDW position webhook) |
| `N8N_POSITION_URL` | backend `.env` | EDW department-head position webhook (empty disables position collection) |
| `HR_SYNC_INTERVAL_HOURS` | backend `.env` | Built-in HR sync scheduler interval (hours). Default 24, 0 = off. Keep it at 0 for the first migration and raise it after the preview and a manual sync check out |
| `HR_SYNC_DELETE_CAP_PCT` | backend `.env` | Full-sync deletion cap (% of managed rows). Default 20, 0 = guard off |
| `FORWARDED_ALLOW_IPS` | `.env` (compose) | Proxy range whose X-Forwarded-For the backend trusts. Set it to the compose network subnet, which Docker assigns: read it after the first deploy (`docs/deploy/gitlab-runner.md` 5); the deploy job warns when it does not match. If empty or wrong, login records and login throttling see the nginx address |
| `AI_BASE_URL` | backend `.env` | AI server URL (OpenAI-compatible). e.g. `https://<ai-host>/v1` (the in-house GPU address lives only in the server `.env`) |
| `AI_MODEL` | backend `.env` | Default model id. The in-house GPU serves **just `glm-5.3-nvfp4`** (replaced GLM-5.2 on 2026-10-21). The app sets the thinking level per call, not through the model name |
| `AI_MAX_TOKENS` | backend `.env` | Response token cap, thinking tokens included. Default 8000. **Too low and replies come back empty** |
| `AI_TIMEOUT_SECONDS` | backend `.env` | Per-call timeout in seconds. Default 60. Max-thinking calls are slow; 120–180 is recommended |
| `EMBED_URL` | backend `.env` | bge-m3 embedding server for the knowledge base (OpenAI-compatible `/embeddings`). Empty disables the knowledge base entirely |
| `BACKUP_DIR` | `.env` (compose) | Host path for db-backup sidecar dumps. Default `./backups`. Point it at a NAS mount to get off-server copies |
| `BACKUP_RETENTION_DAYS` | `.env` (compose) | Backup retention in days. Default 14 |

- Environment changes require a backend restart (`--reload` does not re-read `.env`).
- Keycloak endpoints and all deployment-specific values come from `.env` (never hardcoded).
- The **Exposed positions** list is not an env variable. It is saved from the card on **Settings → Directory → Employees** (see section 7).

---

*Business Process Map · Administrator Manual · updated 2026-11-05*
