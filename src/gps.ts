import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";

export const GPS_TASK = "TRAKSYLA_BACKGROUND_GPS";
const CONFIG_KEY = "traksyla_tracker_config_v1";
const QUEUE_KEY = "traksyla_pending_positions_v1";
const LAST_SEND_KEY = "traksyla_last_send_v1";

export type TrackerConfig = {
  apiUrl: string;
  imei: string;
  token: string;
  fuelLevel?: number;
};

type GpsPoint = {
  imei: string;
  latitude: number;
  longitude: number;
  speed_kmh: number;
  heading?: number;
  fuel_level_pct?: number;
  recorded_at: string;
};

export async function saveConfig(config: TrackerConfig) {
  await SecureStore.setItemAsync(CONFIG_KEY, JSON.stringify(config));
}

export async function loadConfig(): Promise<TrackerConfig | null> {
  const raw = await SecureStore.getItemAsync(CONFIG_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as TrackerConfig; } catch { return null; }
}

async function postPoint(config: TrackerConfig, point: GpsPoint) {
  const response = await fetch(`${config.apiUrl.replace(/\/$/, "")}/api/gps/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.token}`
    },
    body: JSON.stringify(point)
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `GPS API error (${response.status})`);
  }
}

async function queuePoint(point: GpsPoint) {
  const raw = await SecureStore.getItemAsync(QUEUE_KEY);
  let queue: GpsPoint[] = [];
  try { queue = raw ? JSON.parse(raw) as GpsPoint[] : []; } catch { queue = []; }
  queue.push(point);
  await SecureStore.setItemAsync(QUEUE_KEY, JSON.stringify(queue.slice(-300)));
}

async function flushQueue(config: TrackerConfig) {
  const raw = await SecureStore.getItemAsync(QUEUE_KEY);
  if (!raw) return;
  let queue: GpsPoint[] = [];
  try { queue = JSON.parse(raw) as GpsPoint[]; } catch { await SecureStore.deleteItemAsync(QUEUE_KEY); return; }
  let sent = 0;
  for (const point of queue) {
    try { await postPoint(config, point); sent += 1; } catch { break; }
  }
  if (sent) await SecureStore.setItemAsync(QUEUE_KEY, JSON.stringify(queue.slice(sent)));
}

export async function transmitLocation(location: Location.LocationObject) {
  const config = await loadConfig();
  if (!config) return;
  const coords = location.coords;
  const point: GpsPoint = {
    imei: config.imei,
    latitude: coords.latitude,
    longitude: coords.longitude,
    speed_kmh: Math.max(0, (coords.speed ?? 0) * 3.6),
    heading: coords.heading == null || coords.heading < 0 ? undefined : coords.heading,
    fuel_level_pct: config.fuelLevel,
    recorded_at: new Date(location.timestamp).toISOString()
  };
  await flushQueue(config);
  try {
    await postPoint(config, point);
    await SecureStore.setItemAsync(LAST_SEND_KEY, new Date().toISOString());
    return true;
  } catch (error) {
    if (error instanceof TypeError) {
      await queuePoint(point);
      return false;
    }
    throw error;
  }
}

TaskManager.defineTask(GPS_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
  for (const location of locations) {
    try { await transmitLocation(location); } catch { /* retained in secure offline queue */ }
  }
});

export async function startGpsTracking() {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== "granted") throw new Error("Autorisez la localisation pendant l'utilisation.");
  const background = await Location.requestBackgroundPermissionsAsync();
  if (background.status !== "granted") throw new Error("Autorisez la localisation en arrière-plan pour continuer écran éteint.");
  const services = await Location.hasServicesEnabledAsync();
  if (!services) throw new Error("Activez le GPS de votre téléphone.");
  const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(GPS_TASK);
  if (alreadyStarted) await Location.stopLocationUpdatesAsync(GPS_TASK);
  await Location.startLocationUpdatesAsync(GPS_TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 15000,
    distanceInterval: 10,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "TRAKSYLA GPS actif",
      notificationBody: "Votre position véhicule est transmise à TRAKSYLA.",
      notificationColor: "#f97316",
      killServiceOnDestroy: false
    }
  });
}

export async function stopGpsTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(GPS_TASK)) {
    await Location.stopLocationUpdatesAsync(GPS_TASK);
  }
}
