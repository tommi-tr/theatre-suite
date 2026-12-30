# Launcher — how it is built

| Where | What |
|---|---|
| `crates/launcher-core` | All the logic, no window code, tested. |
| `apps/launcher/src-tauri` | The Tauri shell: commands for the interface, window, single instance, NSIS hook. |
| `apps/launcher/src` | The interface (React + zustand). `lib/api.ts` calls the commands; in a browser `lib/demo.ts` answers with sample data (`/?demo`, options listed in that file). |

## `launcher-core`

| Module | What |
|---|---|
| `apps` | The known apps (id, name, extension). |
| `recent` | Reads the recent files the apps keep in their `settings.json` (read only). |
| `sources` | `SITE_URL`, the GitHub repository, how both lists are read, which addresses are accepted (`is_our_file`). |
| `net` | https only, manual redirects (GitHub hosts only), size limits, error codes `OFFLINE` `NOT_FOUND` `SERVER` `BAD_LIST`. |
| `update_check` | Weekly check, site first then GitHub, list kept in `updates-cache.json`. |
| `install` | Verified download, installers kept in `<data>/installers/<app>/<version>/`. |
| `versions`, `view` | Comparison, status of each app, what the interface receives. |
| `settings` | `settings.json`; fields of older or newer launchers are kept untouched. |
| `platform` | What depends on the system: find, start, show in folder, install, uninstall, update the launcher. `windows.rs` and `macos.rs` have the same functions, plus their `Target` in `sources`; `other.rs` (Linux, for development) answers "not on this system". |

## Installing on Windows

- Apps are found in the registry (`Uninstall\<Name>`, HKCU then HKLM), then in `%LOCALAPPDATA%\<Name>`.
- Apps install with `/S` (per user, silent); the launcher updates itself with `/P /UPDATE /R` and closes, the installer opens it again.
- Uninstall runs the app's own `uninstall.exe /S`: the app's data stays.
- `installer-hooks.nsh` removes the `.theatre` association registered by launchers up to 0.4 (never the files).

## Interface

One screen (`screens/Apps.tsx`), one dialog at a time (`dialogs/`). `lib/view.ts` holds the pure decisions (headline, which updates to propose), `state/store.ts` the actions; one installation at a time.
Errors arrive as English sentences or codes: `lib/text.ts` turns them into something the person can act on, and a test checks that every sentence of the Rust side has its Italian.
