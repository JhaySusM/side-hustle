"use client";
import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { AppUpdate, AppUpdateAvailability, FlexibleUpdateInstallStatus } from "@capawesome/capacitor-app-update";

// Checks Google Play for a newer version on launch and downloads it in the
// background (Play's "flexible" in-app update flow) so users don't have to
// go to the Play Store themselves. The downloaded update is applied (via an
// app restart) the next time the app comes back to the foreground, matching
// Google's own reference pattern for this flow, instead of interrupting
// whatever the user is doing right now.
export default function AppUpdateChecker() {
  const downloadedRef = useRef(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = AppUpdate.addListener("onFlexibleUpdateStateChange", (state) => {
      if (state.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
        downloadedRef.current = true;
      }
    });

    AppUpdate.getAppUpdateInfo()
      .then((info) => {
        if (info.updateAvailability !== AppUpdateAvailability.UPDATE_AVAILABLE) return;
        if (!info.flexibleUpdateAllowed) return;
        return AppUpdate.startFlexibleUpdate();
      })
      .catch(() => {
        // No update, or Play Store unavailable (e.g. a sideloaded debug build) — ignore.
      });

    function onVisibilityChange() {
      if (document.visibilityState === "visible" && downloadedRef.current) {
        downloadedRef.current = false;
        AppUpdate.completeFlexibleUpdate().catch(() => {});
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      listenerPromise.then((handle) => handle.remove()).catch(() => {});
    };
  }, []);

  return null;
}
