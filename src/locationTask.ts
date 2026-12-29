import * as TaskManager from "expo-task-manager";
import * as SecureStore from "expo-secure-store";
import type { LocationObject } from "expo-location";

export const LOCATION_TASK = "TRAKSYLA_BACKGROUND_GPS";

type Settings = {
  apiUrl: string;
  imei: string;
  token: string;
  sendIntervalSeconds: number;
  fuelLevelPct?: number;
  fuelLiters?: number;
  odometerKm?: number;
};

TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const locations = (data as { locations?: LocationObject[] }).locations ?? [];
  if (!locations.length) return;

  try {
    const raw = await SecureStore.getItemAsync("traksyla_gps_settings");
    if (!raw) return;
    const settings = JSON.parse(raw) as Settings;
    const latest = locations[locations.length - 1];
    const coords = latest.coords;
    const payload = {
      imei: settings.imei,
      latitude: coords.latitude,
      longitude: coords.longitude,
      speed_kmh: Math.max(0, (coords.speed ?? 0) * 3.6),
      heading: coords.heading == null || coords.heading < 0 ? undefined : coords.heading,
      recorded_at: new Date(latest.timestamp).toISOString(),
      fuel_level_pct: settings.fuelLevelPct,
      fuel_liters: settings.fuelLiters,
      odometer_km: settings.odometerKm
    };

    const response = await fetch(settings.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.token}`
      },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      await SecureStore.setItemAsync("traksyla_gps_last_error", `HTTP ${response.status}: ${body.slice(0, 180)}`);
      return;
    }
    await SecureStore.setItemAsync("traksyla_gps_last_sent", new Date().toISOString());
    await SecureStore.deleteItemAsync("traksyla_gps_last_error");
  } catch (e) {
    await SecureStore.setItemAsync("traksyla_gps_last_error", String(e).slice(0, 180));
  }
});
