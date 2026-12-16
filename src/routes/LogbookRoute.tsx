import LogbookPage from "../pages/LogbookPage";
import { LogbookDataProvider } from "../lib/LogbookDataContext";
import { LogbookDropdownSettingsProvider } from "../lib/LogbookDropdownSettingsContext";

export default function LogbookRoute() {
  return (
    <LogbookDataProvider>
      <LogbookDropdownSettingsProvider>
        <LogbookPage />
      </LogbookDropdownSettingsProvider>
    </LogbookDataProvider>
  );
}
