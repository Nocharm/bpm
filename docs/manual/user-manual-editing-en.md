# Business Process Map · Editing Maps

> This manual covers how to **draw and edit process maps** in Business Process Map (BPM): nodes, connections, groups, per-run metrics, subprocesses, saving, import/export, and the AI assistant. For everything outside editing (signing in, the map list, version approval, settings), see the companion **Getting Around** manual.

---

## 1. Editor at a Glance

Open a map to enter the editor. The top bar holds the version selector, **New version**, **Compare**, **Undo** / **Redo**, **Save**, the process library, **Import CSV**, the **AI assistant**, and **Run** (the run check that walks a published version through one real piece of work; see the Getting Around manual, section 7). Edit the selected node's properties in the right inspector; the left sidebar holds the outline tree and a keyboard-shortcut card. The icon at the far right of the inspector's tab bar **collapses or expands every section** of the current tab at once (if any section is open it collapses all; if all are closed it expands all). On maps registered in the business **Framework**, a **Framework chip** at the **top left** of the canvas shows the classification path (the map title and save checklist sit at the top right). Expand the chip and click a category row to see the other maps in that category, and click one to jump to it (a confirmation guards unsaved changes). The L5 row also opens the **linkage canvas** (section 11), and the **Search other frameworks** footer opens the full framework browse modal. Opening a **new, empty map** (only Start and End nodes) shows a **"Start with the AI consultant"** bubble. **Start** takes you to the interview screen (section 10), **Not now** dismisses it.

### Moving around the canvas

| Input | Action |
| --- | --- |
| Mouse wheel | Pan vertically (`Shift` + wheel pans horizontally) |
| `Ctrl` + wheel | Zoom in / out |
| Hold `Space` + drag | Pan |
| Drag on empty canvas | Box-select nodes |
| Right-click | Context menu (node, edge, or canvas) |

### The right inspector: Map / Approval tabs

Selecting a node shows that node's properties in the inspector; with nothing selected, two tabs appear: **Map** and **Approval**. While nothing is selected, the properties area shows an **Ownership & approvers section** (owning department, owner, and approvers; display-only, with names and departments following your language setting) and a **map summary accordion** (collapsed by default; while collapsed, icon+number pairs in its header stand in for the summary).

- **Map tab**: the version row at the top holds the **version pill** (current version and status, click to switch versions) and manage icons (the leftmost opens **version compare**, disabled until a version is published). Below it sit collapsed sections: **Node display** (what each node shows; the same card also opens from the **eye icon** next to the zoom pill in the bottom-right corner of the canvas, and all three places stay in sync, the card closing on an outside click; grouped into **Attributes / Metrics / I/O & Conditions** steps, and any part of a row toggles it; the same section also appears in the Properties tab's empty state under the map summary), **Edge style**, the **Subprocess** designation card (section 5), and **Source notes**. Edge style applies a line style to **all connections at once** (a confirm dialog summarizes what will change), and that choice also becomes the default for newly drawn connections. Individual edges can still be styled one by one from the edge's inspector panel or right-click menu. **Source notes** lists the five originals a consultant interview import leaves behind (GMP, annual volume, duration, touch time, system) as rows. Hover a row and its leading icon turns into a note icon; click it to open the wording popover. The editor who **holds the checkout** can edit or add the wording there (`Ctrl`/`⌘+Enter` saves, `Esc` cancels); everyone else reads it. The collaborator list clamps to about 3.3 rows when individual collaborators exceed 4, with a **Show all (n)** / **Collapse** toggle (adding collaborators and changing roles is covered in the Getting Around manual).
- **Approval tab** (top to bottom): **Pending Approvals** (this map's pending requests, count badge, collapsed by default) → a draft CTA (**Switch to draft for approval** when a draft exists, **Create draft for approval** otherwise) → the **Approval workflow** section (collapsible, with a status badge in its header even while collapsed) → the **Subprocess** designation card → the version card list. See section 7 and the Getting Around manual for running an approval.

---

## 2. Nodes and Connections

### Creating nodes

Right-click the canvas and choose a shape, or use **Add node** in the inspector.

| Type | Shape | Use for |
| --- | --- | --- |
| **Start** | pill | The single entry point (only one start node is allowed; parallel by default, so it can lead straight into several activities) |
| **Process** | rectangle | A regular step or task |
| **Decision** | diamond | A branching question (only one path is followed; several connections are normal) |
| **End** | pill | An exit point (exactly one **primary end** per process) |
| **Subprocess** | framed box | A step that references another map, with one exit per end of the linked map (see section 5) |

Renaming a Start or End node shows a **Start / End type pill** next to the title on the node, so the type stays visible. Start/End descriptions (notes) never render on the canvas; they show only in the inspector and the node edit dialog.

### Node properties

Select a node and edit in the right inspector:

- **Title** and **Description**: double-click the node **title** (or press `F2`) to rename in place. Double-clicking the node body outside the title, or choosing **Edit info** in the right-click menu, opens the **node edit dialog** (see below). In the inspector the description is **read-only**. Hover it for an edit icon, or double-click the text, to open the node edit dialog with the description focused.
- **Node edit dialog**: below the title and description the fields sit as **tiles** (the same design as the subprocess designation dialog, 512 px wide): type and color tiles, **attributes** (department and assignee as row tiles spanning both columns, where the department shows its leaf as a pill that opens the org info modal and each assignee is a person pill whose hover or click opens the person card with name, id, leaf department, and org path; plus system, link, GMP), the seven **per-run metrics** (cost is a single tile; pick the unit with the ₩/$ tabs at the front of the popover, the chosen unit shows as a pill on the tile, and the other currency is cleared on save), and **I/O & conditions** (input and output show only their item count and are edited item by item in the popover - data forms are per item too - plus the start/end conditions). Clicking a tile opens an **input popover right where you clicked**: `Enter` applies (`Ctrl`/`⌘+Enter` in multi-line editors), `Esc` cancels, and clicking outside applies only when something changed. The popover's bottom button is a lone **Cancel** while nothing changed; once something did it turns into **Save** with a ▾ menu (Save / Save and close / Close without saving). The department list puts **your own department chain first** with a **My Dept** pill on your own row (the same pill as the owning-department picker on the new-map dialog), and changing the department shows a notice that the assignees will be cleared. Values applied in popovers and title/description typing are **written to the node right away** and show up in the inspector on the right at once; edits made in the inspector likewise flow into the open dialog's tiles and popovers - the bottom of the dialog is just **Done** (`Esc`), and `Ctrl+Z` undoes. Hovering the system tile turns the tile white with an emphasized border and cross-fades its icon into the **interview note** icon (with a one-time accent flash) so you can read, edit, and apply the note; a tile that has a note shows a **small dot** on the icon corner even before you hover (the dot fades while hovered so the swapped icon stands out). The system popover carries a note field too (the subprocess designation dialog's duration, touch time, system, and annual volume tiles have the same hover note icon and dot). The **+** button in the input/output popover footer opens a two-item menu, **Add new** / **Import from node…** (the same import window as the inspector card; locked while the popover has unapplied changes). The **previous / next connected nodes** float outside the dialog as small cards on the left and right of the canvas (color dot and label on the first line, the type on the second); hovering one widens it toward the dialog and makes it a little taller (a real size change, not a scale transform, so text stays crisp) and the cards above and below spread apart. Clicking one plays a swap: the clicked card grows into the center while the center card shrinks toward the opposite dock, then the dialog switches to that node. The inspector's BPM attribute rows now use the same icon + label form as the other cards (the system row's icon swaps to the interview note icon on hover), and on a subprocess node the annual volume / FTE rows put the reference icon after the label and the inputs flush right at equal width. Read-only (viewer, locked, published) shows only filled tiles statically; only the input/output tiles stay clickable to view their lists. A subprocess node's dialog shows the attributes, four per-run metrics, and I/O & conditions inherited from the linked map as read-only tiles and edits only **annual volume and FTE** (the popover notes the designated reference). While typing a name, `Enter` commits and **`Shift+Enter` (or `Alt+Enter`) inserts a line break**. The same rule holds in the canvas, the inspector, and the node edit dialog, and the break shows on the canvas too.
- **Color**: preset swatches or a custom hex color (`#RRGGBB`).
- **BPM attributes**: **Assignee** (picked from the org directory), **Role**, **Department** (auto-set from the assignee), **System**, and the **per-run metrics** (see section 3).
- **Role**: independent of the assignee's real name, one **role name** that performs the step ("Purchasing officer", "QA reviewer"). Enter it in the inspector's Role row, in the tile next to the assignee in the node edit dialog and the subprocess designation dialog (assignee 2 : role 1 ratio; when filled, only the chip shows without a label), or in the Role mode of group bulk edit; the admin-managed **role list** appears as autocomplete. Typing one of its aliases converts to the canonical spelling, and a value not in the list is saved as typed. Canvas nodes normally show the **role** and switch to the **assignee name chip** (monochrome) about a second after hover or selection; the role also appears in the library, the preview peek, the home map detail, and Excel. Unlike the assignee, a role is not checked against the org directory, so it never raises an orphan warning.
- **System and managed lists**: the System field is also checked against the admin-managed **system list**: typing an alias (e.g. `sap`) saves the canonical spelling (`SAP ERP`), and a value not in the list is classified as **Other** while the typed text is kept as a **source note** (system note). If a different note already exists you choose **Replace / Append / Cancel**. On the canvas the system line shows the source note squeezed to one line when the value is Other; the full text is in the node edit dialog.
- **Orphaned department/assignee warning**: on a node whose department or assignee is no longer in the org chart (active-employee directory), the department/assignee icons on the attribute line turn the **warning color** and a badge at the node's bottom right shows the count. Hovering the badge breaks down the reason: **Not listed** (missing from the directory), **No view access** (a person who cannot view this map), **Department changed** (differs from the assignee's current department). The inspector's department/assignee pills, the node edit dialog, and the home map detail show the same verdict, and anyone who can fix them cleans up stale references in bulk at Settings → Checks → **Orphaned refs** (a red dot on your name button points the way, and a published map is fixed in a new draft that takes effect after you publish it; the Role field is not checked).
- **GMP classification**: classify a node as **GMP Direct / GMP Indirect / Non-GMP**. The classification shows as a **pill tag** at the node's top left (toggle its visibility with the GMP row in the Map tab's Node display), and clicking the pill in edit mode opens the classification picker in place. Picking a classification **locks the node color to the classification color** (Direct = red, Indirect = amber, Non-GMP = green); the notice dialog offers **Undo classification / Restore color only**. On unclassified nodes the pill takes no space and appears only on hover. Subprocess nodes inherit the linked map's GMP designation read-only.
- **I/O & Conditions**: **Input** and **Output** hold multiple items (one per row). Each row is laid out as **number / data-form pill / item name (+ required/optional flag)** columns, and long names are truncated with an ellipsis (the same in the inspector and the tile popover). Click the dashed placeholder in the form column to set that item's **data form**: an autocomplete list matches by extension, English program name, or Korean (`.xlsx` / `Excel` / `엑셀` all find the same entry), navigated with ↑/↓ and picked with Enter or Space. A value outside the list is added via the **Add "…"** row at the bottom. A set form shows as a small pill (catalog entries carry their icon); click the pill to change it, ✕ to remove. **Start / End conditions** are free text. On the canvas, conditions sit **outside every node as a one-line caption**: the start condition above the node, the end condition below it (long text is truncated; hover to see it in full). Regular nodes show their I/O boxes inside the node (the input box has its top-left corner cut on a slant and the output box its bottom-right corner, so the shape alone tells them apart; PNG output keeps the same shape), while a **decision node** sums up its I/O as an **icon + count pill** below the diamond (`checked/total` when some items are checked; the number briefly grows and settles back when the checked count changes). Hovering the pill or selecting the node unfolds it in place into the input and output lists, and it shrinks back to the pill when you move away (clicking inside the list only toggles the check and does not select the node). What shows is picked in the Map tab's Node display.
- **Import from another node**: the **Import from node…** row in the Input/Output list **pulls in an item another node in the connected flow already has**. Input offers upstream nodes' outputs, Output offers downstream nodes' inputs. An imported item stays **Linked** to its origin: edit the origin and every linked copy follows, while on the mirror side you **Disconnect** to turn it into an editable copy instead of editing in place. If the flow path back to the origin breaks, the item shows a warning.
- **Link markers and highlight**: items linked to another node (origin or mirror) carry a **link icon**, with a direction tooltip showing which side is the origin. Hover a linked row and **the peer node and the flow path between them light up on the canvas**, the same from the inspector list and from the I/O rows inside a canvas node. Input items can carry a **Required / Optional** flag, told apart by hover color (required = red tint) and a tooltip. An I/O box with a **single item** renders as one header-less row, with the input/output icon standing in the checkbox slot.
- **Handover dots on connectors**: where linked items pass along the flow, the middle of the connector (to the right of its label, if any) carries a violet number dot with **how many items are handed over**. Hover the dot for a card listing the items on that line and their source (a node-name pill after **From**; items the previous node received and simply pass along are tagged **passed on**), headed "{count} handed over on this line". Subprocesses inherit their I/O from the linked map, so inputs and outputs with **the same name** count as connected. The dots hide when you zoom out below 50%, and the compare screen shows the same dots.
- **Link (URL)**: attach an external document or system link to a node; a badge appears on the canvas, and you can click it to preview or open in a new tab. You can also give it a display label.

### Connecting nodes

- Drag from a node's handle onto another node to connect them. Drop it right on another node's handle and the connection keeps **the sides you grabbed and dropped** (every node type).
- No need to aim for the handle. **Drop the line anywhere on a node's body** and it connects to the default handle. While hovering the body, a preview snaps to where the connection will land.
- To split one node into several paths, use a **Decision** node (only one path runs) or a **Parallel exit** (all paths run at once). A subprocess takes one next step per end, and the start node is parallel by default, so it can lead straight into several activities (to pick only one path from the start, put a Decision right after it). A Decision's outgoing edges get branch labels (**Yes** / **No** / **Other**).
- When all branches run **at the same time**, right-click the node and turn on **Parallel exit** (the start node has no such toggle; it is always parallel). A parallel exit needs **two or more** connections, and extra branches are added without the insert prompt. Hovering the node shows a **N in parallel** badge, and a node with a parallel exit turned on shows a faint second line just inside its border, even before it is connected. Turning it off clears every parallel mark on that exit, including marks left by an import. One parallel exit cannot connect to the same node twice.
- Connections show a flow pulse. Parallel branches (including those leaving the start node) carry a faint dot that first moves **the same short distance at the same pace on every branch**, then speeds up to suit each branch's length so all dots reach about three quarters of the way **at the same moment** (fast in the middle, slow at both ends). On decision branches the dots **leave together**, stop shortly after and blink one by one (while one branch blinks, the dots on the other branches vanish and come back), then **only one branch** moves on while the others fade (the branch that moves on changes from round to round). Selecting a node makes the dots leaving it more vivid and a little faster, and selecting just one branch stops the other branches' dots after the current round. On the dark background of an L5 linkage canvas the dots turn light with a thin light outline (hidden when the OS reduce-motion setting is on).
- **Subprocess nodes**: incoming connections can land on any of the four sides, and the incoming handles appear only while you drag a connection in (you cannot start a connection from the left, top, or bottom). Outgoing connections start from **one exit point on the right**; when the linked map has several ends, dropping the line asks **which end continues here**. Each end takes one connection, and per-end parallel is set by ticking end names in the right-click **Parallel exit** submenu or by clicking the **leading icon** in the list (flag = single, staggered arrows = parallel; the list stays open). Hovering an end in the list highlights the connections already leaving it on the canvas. Picking a single end that is already connected opens the **Insert / Replace** prompt.
- A subprocess with two or more ends shows an **exits used/ends** badge after its title (for example `2/3`). If an end gets too many connections the same badge turns into a red **+N**, and hovering shows the usage (for example `4/3`). On such a subprocess, an unlabeled exit connector shows the **end name as a dashed pill** (it is not a saved label; a label you add yourself replaces it).
- Edge labels (branch conditions etc.) are edited via the edge context menu or `F2`. Labels take line breaks the same way: `Enter` commits, **`Shift+Enter` / `Alt+Enter`** breaks the line.
- **Line style is per edge**: Curved, Stepped, or Straight. Select an edge and pick it in the inspector's **Line style** row, or from the edge's right-click menu. The choice is saved with the map, so everyone sees the same shape.
- **Moving an edge end**: a selected edge shows a grab point at each end. Drag an end onto another node (or one of its handles) to move the connection there with its label and line style kept; dropping on empty canvas cancels. The same rules as a new connection apply (no two-way pairs, one connection per exit, subprocess end picker). Moving the start onto a Decision asks for a branch label, and moving it off a Decision clears the branch label.
- **Re-pick connection sides**: when a moved node leaves an edge looping back in, right-click the node or the edge → **Re-pick connection sides** to choose entry and exit sides that fit the current positions (for a node, all its edges; `Ctrl+Z` undoes).
- To change them all at once, use the inspector's **Map tab → Edge style**: a confirm dialog summarizes how many connections will change, and the style you confirm also becomes the default for newly drawn connections.
- Dragging a node close to another reveals **drop zones** (**Before** / **After** / **Swap** / **Group**) to insert it into the flow in one motion, or swap the two nodes' places. When both nodes have outputs and one has two or more, a **Swap outputs** window lets you pair which outputs trade places (unpaired outputs stay on their node, and nothing happens until you confirm).
- Dropping an edge onto a node that already has connections asks whether to **Insert between** or **Keep** the existing link; dropping onto a **Decision** node offers **Branch** (a new outgoing edge) or **Intercept** (splice into an existing outgoing edge; a picker follows when there are several).

### Copying and duplicating nodes

- **Copy/paste**: select nodes and press `Ctrl+C` / `Ctrl+V`. Edges inside the selection come along, and duplicate names get a `(2)`-style suffix.
- You can paste into **another tab or another map**. The copied content is kept in the browser across tabs.
- **`Ctrl`+drag to duplicate**: drag a node while holding `Ctrl`; a ghost with a `+` badge follows, and a duplicate lands where you drop.
- Both paste and duplicate **preserve edge handle directions** (connection points), and the added nodes are selected right away so you can keep editing.
- A parallel exit stays on the copy **only when two or more of its branches are copied along**; pasting the node alone turns it off.

---

## 3. Per-run Metrics

Each node records the cost and effort of running the process **once**, across seven metrics. Edit them in the inspector's Metrics section (collapsed by default). Edits in the **Metrics** and **I/O & Conditions** sections are buffered. Press the **Save** button in the section header (it lights up when there are changes) to apply them. **Start** and **End** nodes have no metrics.

| Metric | Label | Input format | Canvas display |
| --- | --- | --- | --- |
| **Duration** | Duration / run (h) | `h.mm` (fractional part is **minutes**) | `1h30m` |
| **Touch time** | Touch time / run (h) | `h.mm` (same rule as duration) | `1h30m` |
| **Cost (KRW)** | Cost / run (KRW) | number | `₩1,250,000` |
| **Cost (USD)** | Cost / run (USD) | number | `$1,200` |
| **Headcount** | Headcount / run | number | as entered |
| **Annual volume** | Annual volume | number | as entered |
| **FTE** | FTE | number | as entered |

### Duration notation (h.mm)

Write duration as **hours and minutes**. The fractional part is **minutes, not a decimal**.

- `2` → 2 hours, `0.30` → 30 minutes, `1.30` → 1 hour 30 minutes.
- Minutes past 60 carry into hours (`0.90` → 1 hour 30 minutes).
- While editing, it appears as you typed it (`1.30`); everywhere else it shows as `1h30m` (CSV exports keep the typed form `1.30`, fraction = minutes; Excel stores an hours:minutes time value such as `1:30`).

### One currency only

**KRW (₩) and USD ($) cannot both be entered.** Cost appears as a single row with a **₩ / $ toggle**. Switch it to change currency. If the current currency already has a value, a notice tells you it will be cleared on save, with an **Undo** to cancel the switch. Thousands separators are added to costs automatically, and you can paste values that already contain commas (like `1,250,000`).

### Metrics on subprocess nodes

A subprocess node takes only **Annual volume** and **FTE** directly. The other five (duration, touch time, cost, headcount) are **inherited read-only from the linked map's designated values** and cannot be changed in the parent map (see section 5). If the linked map's designation left **reference values** for annual volume and FTE, hover the ⓘ next to those inputs to see "Designated reference: …" (a hint only; this node keeps its own value).

### Sum preview (Σ)

When you designate a map as a subprocess (see Map Settings in the Getting Around manual), the designation form proposes a **preview by summing** that map's published metrics. Duration, touch time, and cost are **summed**, while headcount is the **average** across plain nodes that have a value.

---

## 4. Organizing Your Map

### Groups

- Select **two or more nodes** and press `Ctrl+G` (or right-click → **Create group**) to bundle them.
- Double-click the group title to rename it; drag the title bar to move the whole group; **Ungroup** disbands it.
- **Group bulk edit** puts its fields behind a one-row category bar: **Attributes** (people, system) · **Metrics** (all seven per-run metrics) · **I/O & Conditions** (input, output, start/end conditions). Click a category to unfold its field buttons right below (clicking another category swaps the panel), pick a field, and set or clear it across all members at once, with Append / Replace / Skip conflict handling and a before/after summary. For input/output, **Append adds new item lines** under what's there, while **Replace overwrites the items and clears their per-item data forms** (the line-by-line pairing no longer holds). The one-currency rule and subprocess-node restrictions (annual volume · FTE only; IO/conditions are inherited, so subprocess nodes are excluded) apply here too.

### Alignment and layout

- **Auto layout** arranges the whole flow automatically: horizontal (`Shift+L`, left→right) or vertical (`Shift+K`, top→bottom). The longest Start→primary-end flow (on a tie, the Yes/approve branch) snaps to one straight line, branches sit beside it, shortcuts that skip over that line (rejects and the like) loop below it (to the right in vertical layout), and edge connection points follow the direction. Long branch labels get extra spacing, group members stay together, and the view fits the whole map afterwards. With two or more nodes selected only those are arranged, and overlapping neighbours are pushed aside.
- **`Shift`+drag (axis-locked move)**: drag a node (single, multi, or group) while holding `Shift` to move it along one axis only (horizontal or vertical) for easy line-ups.
- With 2+ nodes selected: **Align left** `Alt+W`, **Center** `Alt+C`, **Align top** `Alt+T`, **Middle** `Alt+X`.
- With 3+ nodes selected: **Distribute horizontally** `Alt+R`, **Distribute vertically** `Alt+V`.
- **Automatic spacing**: when a node grows vertically (I/O boxes, condition captions and the like), only the nodes below it **in overlapping columns** shift down on screen so nothing overlaps. The growth is absorbed by the saved gap first; only when that runs out do the nodes move, keeping a minimum gap (the saved gap or 16 px, whichever is smaller). Nodes in other columns stay put. This is a **display-only** adjustment: saved coordinates never change, and everything returns once the node shrinks back. Stepped connectors that would now cut through a grown node route around it with a right-angled detour automatically.

### A4 guide (maps going into a Word document)

If you plan to paste the map into a Word document as a picture, fit its width while you draw. Turn on **A4 guide** at the top of the **eye icon** card at the canvas's bottom right and vertical boundary lines appear on the canvas.

- **Left solid line** (labelled **A4 portrait text width** or **A4 landscape text width**): the left edge of the map. PNG export crops the picture at the same spot.
- **9pt solid line** (labelled, for example, **9pt · 15.9cm**): if the map fits inside this line, node titles print at **9pt or larger** when the picture fills the A4 text width (the band between the two lines is lightly shaded).
- **7pt minimum** dotted line: wider than this, node text drops below 7pt and is hard to read on paper.

Pick **A4 portrait** or **A4 landscape** on the card (with Word's default 2.54 cm margins the text width is 15.9 cm portrait, 24.6 cm landscape). The lines follow as you move nodes, and the labels stay the same size at any zoom. The guide is on screen only, so it is never saved or exported; whether it is on and the paper choice are remembered in this browser. For a wide map, switching to **vertical auto layout (`Shift+K`)** shrinks the width a lot.

---

## 5. Subprocesses (linking maps)

A **Subprocess** node embeds another process as a single step. It is a reference, not a copy.

- Subprocess nodes are created from the **process library** (library button in the top bar, or right-click the canvas and press `S`): drag a map onto the canvas, or press **Add to map** in its preview peek. The top-bar **map-name dropdown** also offers **Add as link node** for an existing map. New links **follow the latest published version by default**; you can pin a specific version instead. When a newer published version appears, the node offers **Update to latest**.
- The subprocess list also opens from the right-click menu (press **`S`** while it is open; the same keys close it), and search supports Korean chosung matching. **A map already linked in this map cannot be added twice.**
- By default only maps **designated as subprocesses** appear in the library picker. The map's owner designates it in **Map Settings → Subprocess designation** with representative attributes (department required; assignee, **Role**, system, link, the seven per-run metrics, and input/output optional; click a tile to edit it in a popover right there; assignee and role share one 2:1 row; see section 5 of the Getting Around manual), and these show live on every node linking the map. There is no separate description; the **map description** is used as is.
- With the published version open, the owner or an admin can also manage designation from the editor inspector's **Subprocess** card (same card on the Map and Approval tabs, body collapsed by default, with an ⓘ hover note in the header). The **Designate as subprocess** button shares its row with contextual buttons on the right: **Go to published version** while you're viewing a non-published version, and **Request registration** (ask the owner) when you're not the owner.
- A link node pointing to an **undesignated** map shows a warning badge and is locked until the map is designated.
- **Preview peek**: **click a map row in the library (or hover it for 2.5 s)** to open a **preview peek of its published version**. The header shows the map name, owner, and published version on the left and the **framework path** on the right (click it for the framework tree flyout and "Search other frameworks"). The flow preview on the left (same type colors as the canvas) **zooms with the wheel** (100–300%, anchored at the cursor) and pans by dragging, with **Add to map** (accent) and **Open this map** buttons floating over it. The right side has two tabs, **Node / Details**. The **Node tab** is a live mock-up of the node you'd add (key attributes, metric chips, GMP, conditions, and the I/O checklist; hovering switches it to the current map's display settings), and you can **drag the mock-up straight onto the canvas**. The **Details tab** lists the designated attributes (including the **Role** next to the assignee), subprocess metrics, conditions / I/O / GMP, the published version (v-number), publish time, and the framework path (empty values are toned-down dashes). Library rows show the designated role as well. Maps you can't view show a lock notice but can still be added. Hovering a **department chip** in the list opens an org-info card next to the cursor.
- **Open linked map**: right-click a subprocess node and the last item of the menu (below the divider) is **Open linked map**. It is disabled when there is no link or you lack access, and leaving the editor goes through a confirmation (unsaved changes are protected).
- **Expand in place (inline)**: right-click a subprocess node and choose **Expand subprocess**, or press the same button on the action bar under the selected node (while the node is designated and unlocked), to embed the child map's published version **read-only in a tinted region** on the current canvas. The region's header shows the map name with an open icon and, when the linked map belongs to the framework, the **full five-level classification path label** (click it to open the classification peek). Hovering the region highlights it gently, and right-clicking inside offers **Open linked map** (with a confirmation gate) and **Collapse**. With nested expansions the menu targets the **innermost map**, its first line shows that map's name, and clicking the name in a region header collapses it and then opens the menu. `Tab`/`Shift+Tab` traversal includes the expanded child nodes in flow order and crosses region boundaries (focus never leaves the canvas while a node is selected), and child GMP pills render read-only.
- **Double-click:** double-clicking a subprocess node opens the **node edit dialog**, as on any other node. The stacked deep-view overlay is gone, and the child map's content is viewed only through the inline expansion above (expanded children are **read-only**).
- **Node width**: hover a subprocess node and a **grip** appears on its right edge. Drag it to resize the node (from the default 180 px up to 120%); the width is saved with the map, so it persists across reloads and for everyone.
- **Framework pill**: when the linked map is registered in the business **Framework**, a folder-shaped pill sits next to the node's name. Click it (or hover 3 s) to open the classification-path peek, and its **"Search other frameworks"** footer leads to the full framework browse modal. The peek forgives brief mouse departures, closing only after a 0.4 s grace period.
- If you lack permission on the linked map, the node shows **No access**.
- **Inspector Subprocess tab**: opening a map that is designated as a subprocess adds a **Subprocess tab** to the inspector: **Designation** (version, designated at, by) → **Linked from** (reverse references) → **Designation values** (the designation dialog's tiles stacked in **one column** for the narrow inspector: department (leaf pill, click for the org info modal), assignee, and role, system, link, per-run metrics, input/output item counts; the tiles are static, and the input/output tiles open a view-only list). Unset values stay as grey **Not set** tiles so you can see what is missing, and a field that only has an interview note shows the note as a provisional value (dashed border, italic, tagged **from interview note**). Parameters that carry an interview note (duration, touch time, system, annual volume) show a small dot on the icon corner, swap their icon for a note icon on hover, and open the original wording on click. With the published version open, the owner or an admin gets an **Edit** button in the section header that opens the designation dialog. With any other version open (a draft, say) a **Not the published version** watermark sits over the values and a **Go to published map** button (accent outline) takes the Edit button's place, since designation values belong to the published version. The map's own **Subprocess designation card** also carries a **Linked from** accordion (reverse references, the maps linking this one), so a designated map shows where it is used right on the card.

### Linking maps that are not registered yet (placeholders)

You can link a map that is **not yet designated** as a placeholder first, and sort out registration later.

- In the **process library panel** (library button in the top bar), the **Filter** button opens a popover with an **"Unregistered maps"** switch on top (click anywhere on the row), **Department** rows (the check in front of the name appears when you hover the row), and **Role** pills (Owner / Editor / Viewer; the icon turns into a check when selected; no selection means all roles). Turning on "Unregistered maps" makes unregistered maps appear with a **"Not registered"** badge. Active filters show as removable pills next to the Filter button, **"Clear filters"** resets them all, and the choice **persists per browser**.
- **Department filter**: the org tree runs to hundreds of departments, so the popover lists only **your own department chain** (root → your department, indented, with a **"My dept"** mark on your own row) plus any department you already picked. **"All departments…"** opens a flyout beside the popover with the **whole org tree**: expand and collapse branches with the chevron or by double-clicking a row (a single click toggles the check; a branch with a single child keeps drilling in on its own), **search** by department name (English or Korean; rows show the name in your UI language), right-click a row for **Select / Expand / Department info**, and press **"Find my department"** to clear the search, open your ancestors one level at a time and scroll to your department. Picking a department also covers **every department under it**.
- Unregistered maps are **dragged onto the canvas just like any other map**. A lock warning confirms on drop, then it asks whether to **send a registration request**: **Send request** links and asks the owner; **Link only** just links.
- The request lands in the target map **owner's Inbox (Approvals)**. Once the owner completes the designation, the link's warning clears and the requester is notified (see the Getting Around manual for the owner-side flow).
- To request later or check status, select the unregistered link node. The inspector shows a **Request registration** button (after requesting, a **Registration requested** badge with a **Withdraw** button for your own request).
- **Create a new map and link it immediately**: typing in the library panel search reveals a **Create map "query"** button at the bottom; it opens the creation dialog with the name prefilled (owning department, approvers, and other requirements are unchanged). After creation you **stay in the current map and the new map is linked automatically**. The new map clears its warning once it is published and designated.
- In the top-bar **map-name dropdown**, subprocess-designated maps show a **purple subprocess icon**, and maps **in use (linked) in this map are highlighted with a purple row background**. Clicking an in-use map expands its menu and **auto-focuses the canvas** on that node. The current map is excluded from the list, and the dropdown closes when you click outside it.

---

## 6. Finding Nodes and Following Flows

- **Node search**: press `/` and type; Korean chosung (initial consonants) matching is supported. Matches jump to and highlight the node.
- **Outline**: the left rail shows the whole process as a tree; click an entry to focus that node.
- **Flow highlight**: select a node, then press `]` to grow the highlighted path forward and `[` to shrink it (or extend backward).
- **Connector highlight**: a selected connector turns violet, and in flow highlight incoming connectors read teal and outgoing ones orange; the **label pill on the connector takes the same color** (Yes/No labels included).
- **Walk the flow**: `Tab` / `Shift+Tab` move focus to the next / previous node along the flow and re-center the view.
- **Comments**: each node has a comment thread; `Ctrl+Enter` sends. Read-only users can still leave comments.

---

## 7. Saving and Validation

- The editor **autosaves** about 2 seconds after you stop editing; the **Save** button shows Saving… / Saved / Save failed.
- Going to another screen in the app while edits are still unsaved opens a dialog: **Save and leave**, **Leave without saving** or **Stay**. The browser back button cannot ask, so it saves right away; closing or reloading the tab shows the browser warning.
- Saving is blocked until the **save checklist** passes:
  - exactly **one** start node
  - **one** primary end: with a single End node, saving makes it primary automatically. With two or more, turn on **Primary end** for one of them yourself (turning one on turns the others off). If you delete or turn off the primary end, the server no longer picks another one, so a parent map that uses this map as a subprocess cannot have its default exit silently moved to a different end (such as a rejection). Clicking the item takes you to the End nodes.
  - **no duplicate** end names
  - **Splits use a decision or a parallel exit**: a node that splits without either fails (one next step per end on subprocesses, two or more on parallel exits, Decision and Start nodes exempt). Inserting may leave two for a moment; click the item to jump to the node. Autosave is not blocked; **Save** and submitting for approval are (Map settings submit and self-publish check the same list, and the server checks again on submit).
- Editing is possible only while the version is a draft (#Draft / #Rejected) and you hold the **checkout**. If someone else is editing or an approval is in progress, the canvas locks read-only (see the Getting Around manual for versions and approval).
- The checkout request/transfer UI lives in the **Checkout** card of the Approval tab's **Approval workflow** panel and is interactive **only on a draft**. A rejected version shows no checkout UI. **Withdraw** returns it to draft and hands the checkout back to you automatically.
- While a change that lowers your own permission is pending approval, checkout and submitting for approval are refused ("Your permission change is still pending approval."). Once the request is decided, refresh or switch versions to continue.

### Running an approval from the Approval tab

The approval process itself (who approves, publish and expiry rules) is covered in the Getting Around manual. What you see in the editor inspector, in short:

- **Approval workflow panel**: each approver gets an **Approved / Pending / Rejected** tag pill; hovering a pill opens a tooltip with the decision time and comment. Hover or click an approver's name to open their person card. The panel also shows a progress pill (**n/m approved**), a **Waiting on** pill, the rejection reason line, and a bundled visibility pill ("Visibility change bundled → …"). Submission context (submitter, time, comment) appears only behind a hover icon ("Submitted by …"). The stepper at the top (**Submit → Review → Publish**) uses the same tag-pill style for its step labels.
- **Comments on transitions**: the submit, approve, publish, and withdraw dialogs take an optional comment ("Add a comment (optional)"), and the reject dialog takes a reason (**Reason**). Approve and reject dialogs show the requester's submit comment (**Requester comment**) banner, and the submit dialog shows the latest rejection (**Previous rejection**) banner when there is one.
- **Comment history**: the speech-bubble count button on a version card (hidden at zero) opens that version's comment history modal. **Right-click** a version card for **Go to this version** (goes through the switch-confirmation dialog while you're editing) and **View comments**.
- **Rejection banner**: opening a rejected version shows an error-tinted banner at the top of the editor: a **Rejected** chip, the rejecter's pill, and the reason.
- **Change summary**: below the approvers, the Approval tab shows a **summary of changes against the published version**. It rests as a single line with count pills; expanded, it lists per-node changes and the edge delta (+N / −N / ~N), for checking what differs from the published version before and after submitting.
- **Approver landing and Compare with published**: if a pending version is waiting for your decision, opening the map lands on it (an explicit `?version=` wins); on any other version the top banner shows an **Awaiting your approval: {version}** link and the approval-workflow section is covered by an **Awaiting your approval / Open that version** overlay (the decision queue and designation card stay usable). On a pending version, the **Compare with published** button between the approval workflow and the change summary opens the compare screen for latest published ↔ this version (Getting Around manual, sections 3–4).

---

## 8. Import (CSV · AI)

You can fill a map by pasting in a process that's already organized as a table or document.

### CSV import

- Open it with **Import CSV** in the top bar. Use **Download template** to get a blank form, fill it, and upload.
- The CSV uses **25 columns**: `name` (required), `description`, `assignee`, `role`, `department`, `system`, `duration`, `touch_time`, `cost_krw`, `cost_usd`, `headcount`, `annual_count`, `fte`, `input`, `input_flags` (per-item required/optional flags), `input_forms` (per-item data forms of the inputs), `output`, `output_forms` (per-item data forms of the outputs), `start_condition`, `end_condition`, `gmp` (`direct` / `indirect` / `non_gmp`), `url`, `url_label`, `parallel` (`Y` makes a row with two or more `next` targets a parallel exit instead of a decision; blank keeps the current setting), `next` (the successor to connect to). A column outside this list, such as the `data_form` column in older files, is rejected with an "Unknown column" error, so remove it before uploading (data forms go per item in the `input_forms`/`output_forms` columns). Older files with fewer columns still import (columns match by name, case-insensitively). Data rows are capped at **500**. Put multiple `input`/`output` items on separate lines inside the cell.
- Import **merges by name**. An existing node with the same title keeps its color, comments, and group, updating only its values, and **blank cells keep the existing value**. New titles not already in the map are added as nodes. Connections that stay keep their exit (the end, on subprocesses), incoming side, and line style, and connections the CSV drops are listed in the preview.
- **Assignee** written as a name is matched against the org directory. **Role (`role`)** becomes the canonical spelling when it is an alias in the role list and is stored as typed otherwise. **System (`system`)** is checked against the system list: aliases become the canonical spelling, and a value not in the list is stored as **Other + source note** (if a different note already exists, the existing note is kept and a warning is raised). **Cost is one currency only** (KRW or USD), and **duration follows the h.mm rule** (section 3). Fields a subprocess node inherits (the five per-run metrics plus input/output/conditions/data form/GMP) are ignored with a warning even if supplied in the CSV. Per-item data forms (`input_forms`/`output_forms`) pair line by line with the item lines, and when left blank the existing ones are kept as long as the item lines are unchanged. `gmp` is stored as a value only; unlike picking a class in the editor, it does not change the node color.
- Review the **Added / Matched / Removed** summary and warnings in the preview tab before applying.

> **Make a CSV with an external AI:** In the import window, **Ask another AI** copies a prompt you can paste, along with your document, into an external AI (ChatGPT, etc.); paste the CSV it returns back here. The prompt asks the AI to leave the assignee (`assignee`) column blank and fill the role (`role`).

### Create a new map from CSV

On the map list (home), pick **Create from CSV** from the dropdown next to **New map** to drop in a CSV and create a new map straight away (see the map list in the Getting Around manual). Attributes the table does not carry (node color, groups, width, subprocess links, IO links, connector sides and line style) start at their defaults, rows that were subprocesses become process or decision nodes, and their connections leave from the main exit.

### AI proposal merge

Flowchart proposals from the AI assistant merge the same way, **by name**, preserving ids (see section 10).

---

## 9. Export (PNG · Excel · CSV)

Save the current map to a file from the export button in the right inspector (or the right-click menu). Excel and CSV let you pick the columns to include with **column** checkboxes before downloading. Columns are grouped into cards with icons (**Flow, General, Attributes, Metrics, I/O & Conditions**), and the checkbox on a group header selects or clears that whole group (it shows a dash when only some are selected). All columns start selected, and columns you untick are remembered in this browser. Some columns cannot be unticked: in CSV, `Name`, `Parallel` and `Next`, which re-importing needs, and in Excel, `No`, `Name`, `Type`, `Parallel` and `Next`, the minimum needed to redraw the map (branch labels ride in the Next cell and in the `[branch no:label]` note on the Name cell). Excel's Parallel column marks `Y` not only on nodes with a parallel exit turned on but on any node whose branches really leave together, such as the start node.

| Format | Contents |
| --- | --- |
| **PNG** | The current canvas as an image. Before the download the **Export PNG** dialog opens, where you choose **Canvas** or **Word document** and the node details to include (see "Export PNG dialog" below). Screen state such as the selection ring and flow highlight is left out of the capture (the selection is restored afterwards). `Ctrl+Shift+E`. |
| **Excel** | **Choose one of two formats**: ① **Process Map** (structured): a node table (assignee, role, department, system, per-run metrics, inputs, outputs, start/end conditions, GMP, parallel exit) with branch conditions folded into `[branchNo:label]` annotations ② **WBS**: a work-breakdown sheet that expands subprocesses into level columns (same column set). A format picker opens on export (it remembers the last format), with **column** selection below it. The preview shows the info rows and the selected columns as the file will have them. The file is ready to print: info rows at the top (map name, owning dept, owner, version, published date, framework, export time; empty ones are left out), A4 landscape fitted to one page wide with the header row repeated on every page, plus a frozen header row and name column and a filter on the header. Costs are saved in per-currency columns with number formatting, and duration and touch time are Excel time values formatted `[h]:mm` (for example `1.30` becomes `1:30`), so SUM adds them correctly as hours and minutes. Input and output cells list one `item [optional] · data form` per line. The **Next** cell points at each target by its row number (for example `3. Review [Yes]; 5. Reject [No]`, labels in square brackets), so two steps with the same title stay separate and titles containing `:` or `;` still read cleanly. Targets that have no row in the sheet (the default end, and in WBS the start, ends and expanded subprocesses) show their name without a number. An unlabeled connection leaving a subprocess shows the end name in the label spot, as on the canvas. |
| **CSV** | The same 25-column table as import (Role, GMP, per-item data form, and Parallel columns included; parallel exits export Parallel=Y), limited to **the columns you pick**. You can round-trip by editing an exported CSV and importing it again, and columns you left out are not in the file, so re-importing keeps their existing values. The **Name, Parallel and Next** columns that re-importing needs cannot be unticked (without Next the connections are lost, without Parallel the parallel exits are), and picking Input also keeps Input_Flags and Input_Forms, and picking Output keeps Output_Forms, so lines you edit in the file keep their marks. On nodes whose system is **Other**, the System cell carries the source note, so re-importing brings back the same Other + note. |

> CSV export warns about, and skips, structure a table can't represent: end nodes other than the primary end, edges into an End node, and titles or labels containing `;` / `:`. It also warns about duplicate step titles (surrounding spaces ignored) and steps with no name; such a file fails to re-import, so rename them first. It also warns where a re-import will differ: a decision with fewer than two branches is inferred as a process node, Start connections are kept when re-importing into the same map but are recomputed from the steps with no incoming connection when you create a new map from the CSV, and connections leaving a **subprocess end other than the primary end** keep their end when re-imported into the same map but merge into the primary end when you create a new map from the CSV. **Per-end parallel** settings on subprocesses are not carried by the CSV (the Parallel column covers the main exit only; re-importing into the same map keeps the existing setting). Node color, groups, width, subprocess links, IO links, and connector sides and line style are kept only when re-importing into the same map by title. Excel is cut at a 2,000-row cap and marked as truncated.

### Export PNG dialog

The PNG button, the right-click menu, and `Ctrl+Shift+E` all go through this dialog. The **Preview (sample)** at the top is a sample that shows how the output looks, not your actual map; when you change an option, the affected element shimmers in or out. Pick the format at the top right of the dialog.

- **Canvas**: the canvas tone, dot grid, and node colors as they are, at 2× resolution. Connectors render as solid black lines and flow dots as a still frame, with a **map info card** at the bottom (map name, owning department, owner, version, published date, framework path).
- **Word document**: a white-background flowchart that pastes well into company documents. The font is **Arial + Malgun Gothic** (Latin letters and digits in Arial, Korean in Malgun Gothic; on a PC without Malgun Gothic another Korean font stands in), and node colors are unified into the chosen **style** instead of the colors set on nodes: **Mono** (black and white), **Gray**, **Gray + Navy**. Node, label and I/O box corners turn square and connector bends get a small radius (start and end keep their pill shape, as flowchart convention has it, and start/end chips show text without an icon), Yes/No branch label colors become a single document tone, and editing marks (comment, warning and link badges, subprocess status banners, connector handover dots, I/O link markers) are left out. The warning icon on a department or assignee that does not match the org chart turns back into the field's own icon, an external L6's home L5 color on a linkage canvas (tab, icon, origin chip) turns into the style color, and condition captions print without the on-screen glow. Chips turn these on and off:
  - **Parallel marks**: two short vertical bars right after each parallel exit, with a **Parallel** legend below the figure (in place of the on-screen flow dots).
  - **Map info header**: the map name, a meta line (owning department, owner, version, published date, framework), and an accent rule above the figure. The header and the legend have a **fixed print size** whatever the map's size (title 11pt, meta and legend 7.5pt), so they do not shrink with a long map.
  - **Fan out connectors**: connectors leaving or entering the same handle spread out in arcs as on the canvas (on by default). Turned off, they leave from one point on top of each other and part at the bend.
  - **Line crossings**: where connectors cross, choose **None / Jump** (the horizontal line hops over in a half circle) **/ Gap** (the vertical line is broken). Only crossings between stepped connectors are marked, and a line that ends by joining another is not treated as a crossing.
- **Node details** (both formats): chips for **Assignee, Department, System, URL, GMP, Metrics, Input, Output, Conditions** pick what the nodes carry. The dialog opens with the canvas's current node display, and your picks apply to the canvas **only for the moment of export**, then revert (the canvas setting does not change). When node details or the Word font change node sizes from the canvas, **the alignment you set on the canvas carries into the image**: a node aligned to others by center, right or bottom is moved in the output only so that edge stays in place (saved positions do not change). Turning on Input or Output reveals an **Expand inputs/outputs** chip; with it on, the I/O lists are included in full with no line limit, and decision nodes print their I/O as the unfolded list instead of the pill (the list hangs below the diamond and can cover nearby labels).
- **Print size panel** (unfolds on the right of the dialog when you pick Word document): pick **A4 portrait / A4 landscape** and the page preview places body text lines and the figure at true proportions. The **Figure width** slider (30 to 100% of the text width, shown in cm) sets the size, and below it you see **Size** (cm), **Resolution** (px and dpi; 300 dpi or more is **Print quality**, below that **Fair** or **Low**), and **Node text** (the printed pt size: **Readable** at 9pt or more, **Small**, or **Hard to read** below 7pt). The output scale rises automatically to get close to 300 dpi at the chosen size, and the PNG carries its DPI so Word inserts the image at the chosen width ("Word inserts the image at this width."). If the text comes out small, switch to landscape and 100% width, use **Split**, or narrow the map with the **A4 guide** (section 4). A figure taller than one page gets its own notice.
  - **Split**: **One image** (default) or **Readable pieces**. Readable pieces **cuts the map vertically in the gaps between nodes** so node text prints at 7pt or more, makes one PNG per piece, and downloads them all as **one ZIP file** (numbered like `map_version_time_1-5.png`). Every piece shares the same scale, so the text size stays even when you insert them into Word in order. Each cut connector gets a **connector mark with the same letter (A, B…)** on both pieces, each piece carries a number such as `1/5` at the top right, the first piece carries the map info header, and the last carries the legend (including **Same letters connect**). The panel shows the approximate piece count and the size of the largest piece (the export measures again with the chosen node details and the document font, so the count can differ by one). A map that fits in one piece downloads as one image.
- The format, style, chips, paper, width and split choice are remembered in this browser (node details always start from the canvas values).
- After you press Download, the canvas ignores the mouse until the export finishes (so the hover look of the node under the cursor does not end up in the image).

---

## 10. AI Assistant

Open the **AI assistant** from the editor top bar (it appears only when AI is enabled on the server).

- **Generate** a flowchart from a plain-language description: nodes, edges, groups, and BPM attributes (role, department, system, per-run metrics) are filled in. **The AI never assigns real people, and real names are never sent to it**. Person-related values are filled as a **Role** only (the admin-managed role list's spelling takes precedence, role names outside the list are allowed), and you pick assignees yourself in the editor's assignee picker. Systems are matched to the system list's canonical spelling; values not in the list land as Other + source note.
- **Edit incrementally**: ask for changes and the existing layout, colors, assignees, and groups are preserved (asking for a real name, such as "set the assignee to Jane Doe", only returns a pointer to the picker). Supports adding/removing nodes, connecting/disconnecting, inserting between two nodes, branch-label changes, and setting node descriptions, role, department, system, per-run metrics (annual count and FTE only on subprocesses), inputs/outputs, start/end conditions, color, links (URL), and parallel exits. Review the preview, then **Add to map (Apply)** or Discard.
- You can also ask for **parallel work** ("after A, do B and C at the same time"). The AI turns on the **Parallel exit** of the node the branches leave from and connects them. Per-end parallel on subprocesses is set only from the editor's right-click menu.
- **Analyze** ("Find issues"), **summarize**, **walk through** the flow step by step (prev / next / autoplay), and **suggest improvements**. Analysis names nodes that break the split rule (splitting without a decision or parallel exit, a parallel exit with only one connection, and so on), with the reason.
- Ask **how-to questions**: answers are grounded in this manual; anything outside the manual it reports it doesn't know.
- **Multiple chats**: Chats are stored on the server and follow you across devices. Open past chats from the list in the chat bar, or start a new one with the **+** icon in the window header. Titles are derived from the first question, and you can delete chats from the list.
- **Chats from other maps**: The "Chats from other maps" section in the list opens conversations from other maps read-only; use "Open this map" to go there and continue.
- **Storage & time**: Chats are stored per map with a timestamp on every message. Retention follows admin-configured caps (default: 20 chats per map, 200 messages per chat, 180 days since last activity); overflow is pruned oldest-first. Long chats load recent-first. Scroll to the top to load earlier history (feature tips show while loading).
- **Input limit**: one question holds up to 2,000 characters. The **ring** above-right of the input shows what's left (caution at 75%, warning at 90%).
- **Text size**: adjust chat text with **− T +** in the chat bar.
- `Ctrl+Enter` sends. Generate and edit need edit permission; analysis, walkthrough, and how-to are available to read-only users too.

### AI consultant interview

A dedicated screen that fills an empty map through an **interview**. Enter it from the **headset icon** (AI consultant) in the top bar or from the "Start with the AI consultant" bubble on a new empty map; it needs AI enabled on the server and an **editable draft**.

- **Layout**: the left side is the **working-map preview** that draws itself as the interview progresses; the right side is the chat panel (drag the divider to resize). Click a node in the preview to mention it in chat (**Ask about this**). Preview nodes show the **role, department, system, and per-run metric chips** collected in the interview plus I/O and start/end conditions, values only (option-card thumbnails show the same), and `Tab` / `Shift+Tab` moves focus to the next/previous node along the flow with the camera following (not while typing in the chat box).
- **Interview**: the AI asks stage by stage, and items with candidates (activities, branches) come as **option buttons**. The **Roles & Systems** stage fills each activity's **role** (candidates from the admin-managed role list plus free input), department (from the candidate list), and system, and **never asks for assignees' real names** (pick those in the editor's assignee picker). Items you can't answer can be skipped with **Mark unanswered items as TBD and move on**. The conversation is stored on the server, so you can come back and continue.
- **Attach documents (fast track)**: attach SOPs or process documents with the clip button (several files or a whole folder at once); the AI reads them and can draw the draft right away instead of interviewing (confirm with **Draw now**). Attached documents can be removed from the list in the chat panel.
- **Checkpoints**: every interview stage leaves a checkpoint of the working map, and you can go back to an earlier one. Going back folds the later stages into history.
- **Apply**: when the interview finishes, run **Review and apply collected parameters** and **merge into the draft**. The working map merges into the draft version, and existing nodes the interview loaded stay the same node even when renamed, so their link, GMP, assignee, color, and data forms remain. The confirm dialog lists the nodes that are not in the interview result and will be removed. If the draft the interview started on has been published meanwhile, the result merges into the map's current draft. **Check out the draft in the editor first**. **Start over** discards the conversation, collected facts, attachments, and the working map (the draft version itself is untouched).

---

## 11. Framework Linkage Canvas (L5)

Every leaf category (L5) of the business **Framework** can open a **linkage canvas**, a special canvas where all the processes (L6) in that category sit as **subprocess nodes**, and the work linkage between them is drawn with connectors. It has no Start/End nodes (decision and end nodes are allowed as helpers) and does not appear in the regular map list. To set it apart from regular maps, the canvas defaults to a **charcoal (dark) stage**; the button next to the **L5 map** tag at the top right switches to a light background (remembered in your browser). A brand watermark and a status stamp (**Draft / Confirmed / Superseded**) sit over the canvas.

### Viewing and editing

- **Open it**: from the **linkage-canvas button** on an L5 row of the home Framework tree, or from the L5 row of the editor's Framework chip.
- **Edit rights**: only **category admins**, appointed by a system administrator, can edit. Admins on a higher category (L1–L4) can edit every L5 canvas underneath (downward inheritance). Everyone else opens it read-only.
- **Draft visibility**: the **live draft** before confirmation is visible only to admins of that category (or a parent) and sysadmins. Everyone else lands on the **latest confirmed** snapshot, and a "No confirmed snapshot yet" notice shows when there is none. A status banner sits at the top: **Draft** (amber: live working copy, visible to admins only, published to viewers on confirm), **Confirmed** (latest confirmed snapshot, read-only), **Superseded** (an older confirmed snapshot, with the latest label named). The banner can be dismissed and returns when you re-enter the map or switch versions.
- **Checkout**: editing the draft follows the same single-writer checkout rule as regular maps. When new L6 maps join the category, entering edit **auto-reconciles** them in with an "N new L6 added (unplaced)" toast. If a slot change re-anchors the canvas on the server while you're still holding an earlier checkout, saving is blocked with **"Canvas changed on the server - reload the page"**. Reload and edit again.
- **Contained L6 locked**: L6 nodes belonging to this category **cannot be deleted** from the canvas (the classification is the source). Nodes brought in from other categories can be removed.
- **No regular-map workflow**: submit, publish, approvers, collaborators, rename requests, and subprocess designation do not exist on a canvas (hidden in the UI and blocked on the server). Confirmed snapshots and the live draft cannot be deleted. In Map Settings the Collaborators tab is replaced by a read-only **Who can edit** tab that lists the linked category path, the managing department and the chain admins (change rights under Settings → Framework).

### Confirm and versions

- **Confirm readiness (gates)**: all six checks on the Approval tab must pass before confirming. The six are **all linked L6 placed · no placeholders · no stale links · all linked L6 published · no exit-less loops · splits use a decision or a parallel exit** (one next step per end on subprocesses; parallel exits take two or more; decision and start nodes are exempt). **Locate** on a failing item jumps to the offending node, and the confirm button stays disabled while any item fails.
- **Who confirms**: the person who **holds the draft checkout** confirms directly when they are a **direct admin of that L5** (or a sysadmin). Admins of a higher category (L1–L4) can edit but send a **Request confirm** instead (optional note). It goes to the direct L5 admins and sysadmins, and **your checkout is released automatically** the moment you send it, so the decider can edit and confirm. While the request is waiting, **only direct L5 admins and sysadmins can check out**, and your editor turns read-only with a **Confirm requested** notice. You can **withdraw** the request until it is decided (you can edit again right away), and the outcome arrives as a **Confirm approved / Confirm rejected** notification. Direct admins and sysadmins are told to confirm directly instead of requesting.
- **Confirm changes**: freezes the current state as a **Confirmed** snapshot (a status separate from publishing). Numbers run v1.0 → v1.1 …; checking **Major version** bumps the major (v2.0) and **prunes (permanently deletes) the previous major's minor snapshots**. A dialog lists what is kept and what is deleted before you confirm.
- With only layout moves and no substantive change, confirming is blocked ("no changes since this version"). The confirm section shows a **change summary** (node and edge deltas) since the last confirmation.
- Confirmed snapshots open read-only from the version dropdown and can be compared against each other on the **Compare** screen. On the version timeline, snapshots of the same major fold into a group, and the newest carries a **Latest confirmed** label.

### Bringing in processes from other categories

- Open the **Framework L6 picker** (library button in the top bar, **Add L6 process** in the canvas right-click menu, or `S` while that menu is open), expand another category, and **drag an L6 card onto the canvas** to add an external L6 node (the **L5 explorer** tree at the top left is for travelling to other L5 canvases). It renders with a neutral body, a **colored left tab, and an origin badge** (its home L5 color). Clicking the origin badge opens that L5's **drill-in peek**.
- The drill-in peek's **"Search other frameworks"** button opens the full **browse modal**. Explore sibling categories in a tree opened to the current path, search categories and maps by name, and click a map to travel there (leaving the editor goes through a confirmation gate).

### Placeholders and link replacement

- **Placeholders** - the slot for an L6 that is not registered in the system yet shows as a **dashed error-toned node**. The **Connect** banner opens a connect dialog: browse the framework tree (auto-expanded to the guided L5), click a map to open its preview flyout on the right, then press **Connect**. Picking a map outside the guided L5 asks for confirmation, and maps already on the canvas are shown as placed. Editors can also create a slot for an L6 that doesn't exist yet with **Create placeholder** at the bottom of the L6 picker.
- **Replacing stale links**: when a linked map is **unassigned** from the framework, the node switches to a dashed error look with a **"Removed from the framework - replace"** banner; when its slot is **handed over** to another map, the banner reads **"Handed over to (map name) - replace"**; when it's **deleted** with no successor, it reads **"Deleted - replace"**. The confirm checklist's **stale links** item catches this state. A node that references another L5's L6 also counts as a stale link, with a **"Designation revoked"** banner, once that map's subprocess registration is revoked (L6 maps of this canvas's own L5 do not need a registration). Clicking the banner opens the connect dialog with the **successor map pinned as a recommendation card**, so you can swap it in with one click.
- A node that just took over a slot carries a **"Recently handed over"** badge for **14 days**. Hovering any L6 node shows its slot history at the top right of the canvas (where the L5 map tag sits) - when it was handed over, when the map was last updated, and other slot events (assigned / moved / unassigned / deleted).

---

## 12. Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `/` | Node search (chosung supported) |
| Right-click, then `S` | Open or close the subprocess list (chosung search) |
| `Ctrl+C` / `Ctrl+V` | Copy / paste nodes (works across tabs and maps) |
| `Ctrl`+drag | Duplicate node |
| `Shift`+drag | Axis-locked move (horizontal/vertical) |
| `Ctrl+Z` / `Ctrl+Shift+Z` (or `Ctrl+Y`) | Undo / Redo |
| `F2` | Rename node / edit edge label |
| `Shift+Enter` (or `Alt+Enter`) | Line break while editing a name or label (`Enter` commits) |
| `Delete` | Delete selection |
| `Esc` | Cancel action, close modal or popover |
| `Space` (hold) | Pan the canvas |
| `Ctrl` + wheel | Zoom |
| `Shift+L` / `Shift+K` | Auto layout: horizontal / vertical |
| `Ctrl+G` | Create group from selection |
| `Alt+W` / `Alt+C` / `Alt+T` / `Alt+X` | Align left / center / top / middle |
| `Alt+R` / `Alt+V` | Distribute horizontally / vertically |
| `Alt+←` / `Alt+→` | Collapse/expand the left sidebar (outline) / the inspector |
| `]` / `[` | Grow / shrink flow highlight |
| `Tab` / `Shift+Tab` | Next / previous node along the flow |
| `Ctrl+Shift+E` | Export PNG (options dialog) |
| `Ctrl+Enter` | Send (comments, AI chat) |

> **Tip:** In the editor, open **More shortcuts** at the bottom of the Outline keys card (left sidebar) to see this list in context.

> The keys on the **run check screen** (arrow keys, `N`, and `Enter` to reach the button row) are in the Getting Around manual, section 7 "Keyboard", and in the **Run legend** at the upper right of the run screen.

---

*Business Process Map · Editing Maps · Updated 2026-11-05*
