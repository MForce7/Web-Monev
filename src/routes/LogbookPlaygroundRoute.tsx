import LogbookPlayground from "../pages/dropdownPlayGround";
import { LogbookDropdownSettingsProvider } from "../lib/LogbookDropdownSettingsContext";

export default function LogbookPlaygroundRoute() {
  return (
    <LogbookDropdownSettingsProvider>
      <LogbookPlayground />
    </LogbookDropdownSettingsProvider>
  );
}
