import LogbookPlayground from "../pages/LogbookPlayground";
import { LogbookDropdownSettingsProvider } from "../lib/LogbookDropdownSettingsContext";

export default function LogbookPlaygroundRoute() {
  return (
    <LogbookDropdownSettingsProvider>
      <LogbookPlayground />
    </LogbookDropdownSettingsProvider>
  );
}
