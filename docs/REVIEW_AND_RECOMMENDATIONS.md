# Review fixes and recommendations — v0.1.1

Reviewed and repaired locally on 26 November 2026. Nothing was deployed. This is an implementation review with regression tests, not an independent security certification.

## Problems found and fixed

| Issue | Effect before the fix | Implemented correction |
|---|---|---|
| Panic/revocation race | A tool could still start when authority changed while progress was being sent | Recheck authority immediately before entering the tool function; tests verify neither case invokes the tool |
| Task timeout swallowed | Expired tasks returned “cancelled” and did not produce a timeout audit record | Propagate cancellation internally; emit exactly one terminal result with a timeout/cancellation audit event |
| Failed revocation acknowledgement | A network error could prevent the local trust record from being removed | Persist revocation before attempting the acknowledgement, then discard the session even if delivery fails |
| Continued disconnected tasks | Pending execution could outlive relay loss or known phone unavailability | Cancel pending tasks/approvals on disconnect or unavailable route; record failed delivery and unknown outcomes |
| Concurrent control requests | Different trusted phones could operate the same desktop simultaneously | Accept one active command per laptop; panic and cancellation remain available out of band |
| Duplicate command IDs | An application retry with a new encrypted envelope could execute the same request again | SQLite request receipts reject recently accepted IDs across restarts; the latest 10,000 receipts are retained |
| Truncated audit JSON | Long arguments could leave invalid JSON and break the audit screen | Preserve valid JSON, keep ordinary large arguments intact, and use a bounded preview plus SHA-256 for exceptionally large entries; recover legacy malformed rows |
| Audit response size | Unicode-heavy audit exports could exceed the relay frame limit | Apply a UTF-8 byte budget to phone audit batches and a separate outbound result guard; local export remains available |
| Case-sensitive secret checks | Windows filename aliases such as `.ENV` could bypass the secret guard | Compare protected path components case-insensitively; reject Windows alternate streams/device/network paths |
| Reveal-folder escape | Revealing an allowed root could open its parent outside the sandbox | Independently validate the parent before opening it |
| Unsafe document resource use | A parser thread could continue after cancellation; compressed DOCX files could expand excessively | Parse in a killable child process, impose a 15-second deadline, limit DOCX to 32 MB expanded / 2,048 entries and bound JSON IPC; Linux additionally enforces 512 MB address-space and 10-second CPU limits |
| Screenshot context leak | A later planner request could include screenshot Base64 retained in conversation history | Remove image/audio payloads from remembered cards; keep bounded text context with complete untrusted-data delimiters |
| Cross-task usage metrics | Concurrent task counts could include another request’s Groq calls | Count API attempts with task-local context, while retaining aggregate counts |
| Relay reconnect selection | Reconnect could return to an old paired device’s relay rather than the explicitly selected relay | Retain the chosen relay, serialize browser identity initialization and bind asynchronous sends to the original connection/session |
| Queued command migration | A queued command could accidentally move to a replacement session | Reject the send if the connection/session changes; never automatically replay a command |
| Late-result UI race | A result for an old request could dismiss the current approval or change its state | Match results, progress and approval requests to the active task; retain matching history updates without affecting another task |
| Stuck pairing controls | Invalid codes or failed approval sends could disable retry controls | Reset failed attempts immediately; only mark approval sent after successful local transmission |
| Approval timer drift | A sleeping/backgrounded phone could show an expired approval as still valid | Use wall-clock deadlines, refresh after visibility changes, and disable duplicate/expired approvals |
| Partial/failed speech recognition | An interim transcript or recognition error could still issue a command | Only final successful recognition results are submitted; errors cancel submission |
| Windows Unicode handling | Hindi config, exports and evaluation data could use a non-UTF-8 system encoding | Explicit UTF-8 file operations; atomic owner-protected configuration/secret replacement |
| Malformed result cards | Invalid search URLs or malformed plugin cards could break the entire phone view and hide controls | Validate external URLs and isolate card-render failures so emergency controls remain available |
| Theme readability | Light-theme labels/navigation/dialogs and one dark activity hint lacked sufficient contrast | Correct theme colors, honor reduced-motion preferences without page fades, and wait for settled rendering in accessibility tests; automated WCAG A/AA scans cover all four main screens, pairing and approval in both themes |
| Vulnerable pinned imaging library | The Pillow `<13` cap held an advisory-affected version | Require Pillow 13+, refresh constraints and verify with pip-audit |
| Older local installer | The workspace’s pip 23.2.1 had known installer advisories | Upgrade the workspace installer, update bootstrap/CI steps and warn about old installers in diagnostics |

The initial dependency audit reported advisories against Pillow 12.3.0 and pip 23.2.1. The count includes overlapping advisory identifiers and does not establish that each advisory was reachable in this application. The updated installed set reports no known advisories at review time. Sources: [Pillow 13 release notes](https://pillow.readthedocs.io/en/stable/releasenotes/13.0.0.html), [pip changelog](https://pip.pypa.io/en/stable/news/), [PyPA pip-audit](https://github.com/pypa/pip-audit). Audit scope and versions are recorded in `docs/dependency-audit.json`.

## Improvements added

- `jarvis doctor` / `jarvis doctor --json`: read-only checks for Python, installer, config, relay mode, local key presence, allowed folders, identity permissions and optional packages. It does not print keys, call Groq, test permissions by activating hardware, or contact a service.
- CI dependency audit job and weekly Dependabot configuration. These are local workflow files; no GitHub job, deployment or pull request was triggered here.
- Regression tests for safety races, persisted deduplication, Unicode, document resource limits, browser reconnects, pairing failures, stale messages, approval expiry and speech failures.
- Updated deployment/bootstrap instructions retain free-tier hosting and keep credentials on the laptop.

## Recommended next steps

1. **Before real use, run the Windows/phone acceptance test.** Use `jarvis doctor`, pair manually, test one read-only command, deny a dangerous action, test panic and revoke. Repeat with phone mobile data and laptop Wi-Fi. This needs actual devices and cannot be proven by loopback tests.
2. **Configure Groq locally and validate quality.** `jarvis init` accepts the key on the laptop. Verify tool selection, citations, Hindi/Hinglish recognition and quota behavior with your own documents. The existing 120-case corpus measures deterministic text routing, not speech or live-model accuracy.
3. **Use narrow folders and app allowlists.** Avoid a drive root or the whole home directory. A normal OS account, phone screen lock and optional `trust_expiry_days: 30` reduce the effect of a lost phone. Keep local plugins disabled unless you have reviewed their Python code.
4. **Keep dependency checks and audit exports.** Review generated update PRs when this repository is placed on GitHub; inspect checks before merging. Export audit records and back up local config/trust securely. Do not upload `.env`, identity keys, or private audit exports.
5. **Stronger isolation remains future hardening.** The document process is resource isolation, not an OS privilege sandbox. Windows/macOS currently have a time limit but no process memory cap. Windows Job Objects or a restricted account/container and filesystem-handle-based access would strengthen memory and file-race protection. Already started OS operations cannot always be interrupted or undone.
6. **Add optional features only when needed.** OCR, routines, Spotify, offline queues, file transfer and interactive login/checkout remain out of scope. Offline execution queues and account automation need additional consent/idempotency design; do not add blind retries to hide connectivity errors.

See `docs/validation.json` for final measured checks. Neither dependency scanners nor accessibility automation replace a full security or usability review.
