import { Platform } from "react-native";
import { API_URL } from "./apiRequest";
import { allowFacilityProbeReview } from "../config/facilityProbeReview";

// Staging build only. An origin match never grants authority to save a reading.
export function facilityProbeStage() {
  try {
    if (allowFacilityProbeReview !== true || Platform.OS !== "web" ||
        typeof window === "undefined" || !window ||
        window.location.origin !== "https://growpath-web-staging.onrender.com" ||
        API_URL !== "https://growpath-api-staging.onrender.com") return null;
    return window;
  } catch {
    return null;
  }
}
