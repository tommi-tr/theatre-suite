import { useStore } from "../state/store";
import { FeedbackDialog } from "./FeedbackDialog";
import { InstallAllDialog, InstallDialog } from "./InstallDialog";
import { SettingsDialog } from "./SettingsDialog";
import { UninstallDialog } from "./UninstallDialog";
import { VersionsDialog } from "./VersionsDialog";

/** The one open window, if any. */
export function Dialogs() {
  const d = useStore((s) => s.dialog);
  switch (d?.kind) {
    case "settings": return <SettingsDialog />;
    case "feedback": return <FeedbackDialog />;
    case "versions": return <VersionsDialog app={d.app} />;
    case "install": return <InstallDialog app={d.app} version={d.version} />;
    case "installAll": return <InstallAllDialog items={d.items} />;
    case "uninstall": return <UninstallDialog app={d.app} />;
    default: return null;
  }
}
