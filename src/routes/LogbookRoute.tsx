import LogbookPages from "../pages/LogbookPages";
import { LogbookDataProvider } from "../lib/LogbookDataContext";
import { LogbookDropdownSettingsProvider } from "../lib/LogbookDropdownSettingsContext";

export default function LogbookRoute() {
  return (
    <LogbookDataProvider>
      <LogbookDropdownSettingsProvider>
        <LogbookPages />
      </LogbookDropdownSettingsProvider>
    </LogbookDataProvider>
  );
}
