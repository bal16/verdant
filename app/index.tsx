import { type Href, Redirect } from "expo-router";
import { useEffect, useMemo } from "react";
import { hasExistingWalletsInDb } from "@/services/onboarding.service";
import { useSettingsStore } from "@/store/useSettingsStore";

export default function Index() {
  const hasHydrated = useSettingsStore((s) => s._hasHydrated);
  const hasCompletedOnboarding = useSettingsStore((s) => s.hasCompletedOnboarding);
  const setHasCompletedOnboarding = useSettingsStore((s) => s.setHasCompletedOnboarding);

  const hasExistingData = useMemo(
    () => (hasHydrated && !hasCompletedOnboarding ? hasExistingWalletsInDb() : false),
    [hasHydrated, hasCompletedOnboarding],
  );

  useEffect(() => {
    if (hasExistingData && !hasCompletedOnboarding) {
      setHasCompletedOnboarding(true);
    }
  }, [hasExistingData, hasCompletedOnboarding, setHasCompletedOnboarding]);

  if (!hasHydrated) {
    return null;
  }

  const target: Href =
    hasCompletedOnboarding || hasExistingData ? "/(tabs)/dashboard" : ("/onboarding" as Href);

  return <Redirect href={target} />;
}
