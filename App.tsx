import React, { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Switch, Text, TextInput, TouchableOpacity, View
} from "react-native";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { LOCATION_TASK } from "./src/locationTask";

const DEFAULT_API = "https://gps-seven-mauve.vercel.app/api/gps/ingest";
type Settings = { apiUrl: string; imei: string; token: string; sendIntervalSeconds: number; fuelLevelPct?: number; fuelLiters?: number; odometerKm?: number };

export default function App() {
  const [apiUrl, setApiUrl] = useState(DEFAULT_API);
  const [imei, setImei] = useState("");
  const [token, setToken] = useState("");
  const [interval, setInterval] = useState("15");
  const [fuelPct, setFuelPct] = useState("");
  const [fuelLiters, setFuelLiters] = useState("");
  const [odometer, setOdometer] = useState("");
  const [tracking, setTracking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [permission, setPermission] = useState("Vérification…");

  useEffect(() => {
    (async () => {
      try {
        const raw = await SecureStore.getItemAsync("traksyla_gps_settings");
        if (raw) {
          const saved = JSON.parse(raw) as Partial<Settings>;
          setApiUrl(typeof saved.apiUrl === "string" ? saved.apiUrl : DEFAULT_API);
          setImei(typeof saved.imei === "string" ? saved.imei : "");
          setToken(typeof saved.token === "string" ? saved.token : "");
          setInterval(String(saved.sendIntervalSeconds ?? 15));
          setFuelPct(saved.fuelLevelPct == null ? "" : String(saved.fuelLevelPct));
          setFuelLiters(saved.fuelLiters == null ? "" : String(saved.fuelLiters));
          setOdometer(saved.odometerKm == null ? "" : String(saved.odometerKm));
        }
        setTracking(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK));
        setLastSent(await SecureStore.getItemAsync("traksyla_gps_last_sent"));
        setLastError(await SecureStore.getItemAsync("traksyla_gps_last_error"));
        const fg = await Location.getForegroundPermissionsAsync();
        setPermission(fg.granted ? "Autorisation accordée" : "Autorisation requise");
      } catch (e) {
        setLastError(e instanceof Error ? e.message : "Erreur de lecture de la configuration.");
        setPermission("Vérifiez les autorisations GPS");
      }
    })();
  }, []);

  const saveSettings = async () => {
    const seconds = Math.max(5, Math.min(300, Number(interval) || 15));
    const cleanUrl = apiUrl.trim().replace(/\/$/, "");
    if (!/^https:\/\//i.test(cleanUrl)) {
      Alert.alert("URL invalide", "L'URL du serveur doit commencer par https://");
      return false;
    }
    if (!/^\d{8,32}$/.test(imei.trim())) {
      Alert.alert("IMEI invalide", "Saisissez l'IMEI numérique du GPS enregistré dans TRAKSYLA (8 à 32 chiffres).");
      return false;
    }
    if (token.trim().length < 32) {
      Alert.alert("Token invalide", "Collez le token d'ingestion généré dans Gestion des appareils GPS.");
      return false;
    }
    const settings: Settings = { apiUrl: cleanUrl, imei: imei.trim(), token: token.trim(), sendIntervalSeconds: seconds, fuelLevelPct: fuelPct.trim() === "" ? undefined : Number(fuelPct), fuelLiters: fuelLiters.trim() === "" ? undefined : Number(fuelLiters), odometerKm: odometer.trim() === "" ? undefined : Number(odometer) };
    if ((settings.fuelLevelPct !== undefined && (settings.fuelLevelPct < 0 || settings.fuelLevelPct > 100)) || (settings.fuelLiters !== undefined && (settings.fuelLiters < 0 || settings.fuelLiters > 10000)) || (settings.odometerKm !== undefined && (settings.odometerKm < 0 || settings.odometerKm > 10000000))) { Alert.alert("Valeur invalide", "Vérifiez le carburant et le kilométrage."); return false; }
    await SecureStore.setItemAsync("traksyla_gps_settings", JSON.stringify(settings));
    setInterval(String(seconds));
    return true;
  };

  const start = async () => {
    setBusy(true);
    try {
      if (!(await saveSettings())) return;
      let fg = await Location.requestForegroundPermissionsAsync();
      if (!fg.granted) {
        setPermission("Autorisation refusée");
        Alert.alert("Permission requise", "Autorisez l'accès à la localisation pour démarrer le GPS.");
        return;
      }
      let bg = await Location.requestBackgroundPermissionsAsync();
      if (!bg.granted) {
        Alert.alert("Localisation en arrière-plan", "Pour continuer écran éteint, autorisez « Tout le temps » dans les paramètres Android.");
        return;
      }
      const seconds = Math.max(5, Math.min(300, Number(interval) || 15));
      await Location.startLocationUpdatesAsync(LOCATION_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: seconds * 1000,
        distanceInterval: 10,
        pausesUpdatesAutomatically: false,
        foregroundService: {
          notificationTitle: "TRAKSYLA GPS actif",
          notificationBody: "Transmission sécurisée de la position du véhicule.",
          notificationColor: "#f97316"
        },
        showsBackgroundLocationIndicator: true
      });
      setTracking(true);
      setPermission("Autorisation accordée");
      Alert.alert("GPS activé", "La transmission de position est démarrée.");
    } catch (e) {
      Alert.alert("Erreur GPS", e instanceof Error ? e.message : "Impossible de démarrer le suivi.");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      }
      setTracking(false);
    } catch (e) {
      Alert.alert("Erreur", e instanceof Error ? e.message : "Impossible d'arrêter le GPS.");
    } finally { setBusy(false); }
  };

  const refreshStatus = async () => {
    setLastSent(await SecureStore.getItemAsync("traksyla_gps_last_sent"));
    setLastError(await SecureStore.getItemAsync("traksyla_gps_last_error"));
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="light" />
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.logo}><View style={styles.logoPin}><View style={styles.logoPinCore} /></View><Text style={styles.logoText}>T</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brand}>TRAKSYLA <Text style={styles.orange}>GPS</Text></Text>
            <Text style={styles.subtitle}>Mobile GPS Tracker</Text>
          </View>
          <View style={[styles.pill, tracking ? styles.pillOn : styles.pillOff]}>
            <View style={[styles.dot, tracking && styles.dotOn]} />
            <Text style={styles.pillText}>{tracking ? "ACTIF" : "ARRÊTÉ"}</Text>
          </View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>SUIVI EN TEMPS RÉEL</Text>
          <Text style={styles.heroTitle}>{tracking ? "Votre véhicule est suivi" : "Transformez ce téléphone en GPS"}</Text>
          <Text style={styles.heroText}>Position GPS envoyée de manière sécurisée vers votre espace TRAKSYLA, même en arrière-plan lorsque les permissions Android sont accordées.</Text>
          <View style={styles.statusRow}><View style={[styles.dot, tracking && styles.dotOn]} /><Text style={styles.statusText}>{permission}</Text></View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Configuration du traceur</Text>
          <Text style={styles.label}>URL API TRAKSYLA</Text>
          <TextInput value={apiUrl} onChangeText={setApiUrl} autoCapitalize="none" keyboardType="url" style={styles.input} placeholder="https://votre-domaine/api/gps/ingest" placeholderTextColor="#64748b" />
          <Text style={styles.label}>IMEI du GPS / téléphone</Text>
          <TextInput value={imei} onChangeText={setImei} keyboardType="numeric" style={styles.input} placeholder="Ex. 123456789012345" placeholderTextColor="#64748b" />
          <Text style={styles.label}>Token d'ingestion (secret)</Text>
          <TextInput value={token} onChangeText={setToken} secureTextEntry autoCapitalize="none" style={styles.input} placeholder="Coller le token généré dans TRAKSYLA" placeholderTextColor="#64748b" />
          <Text style={styles.label}>Intervalle d'envoi (secondes)</Text>
          <TextInput value={interval} onChangeText={setInterval} keyboardType="number-pad" style={styles.input} />
          <Text style={styles.label}>Carburant (optionnel, saisie manuelle %)</Text>
          <TextInput value={fuelPct} onChangeText={setFuelPct} keyboardType="decimal-pad" style={styles.input} placeholder="Ex. 65" placeholderTextColor="#64748b" />
          <Text style={styles.label}>Carburant (litres, optionnel)</Text>
          <TextInput value={fuelLiters} onChangeText={setFuelLiters} keyboardType="decimal-pad" style={styles.input} placeholder="Ex. 42" placeholderTextColor="#64748b" />
          <Text style={styles.label}>Kilométrage compteur (optionnel)</Text>
          <TextInput value={odometer} onChangeText={setOdometer} keyboardType="decimal-pad" style={styles.input} placeholder="Ex. 125400" placeholderTextColor="#64748b" />
          <Text style={styles.hint}>Minimum 5 secondes. Les valeurs carburant et compteur saisies ici sont envoyées avec chaque position jusqu’à modification.</Text>
          <TouchableOpacity style={styles.saveButton} onPress={async () => { if (await saveSettings()) Alert.alert("Enregistré", "Configuration sécurisée sur ce téléphone."); }}>
            <Text style={styles.saveText}>Enregistrer la configuration</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Transmission GPS</Text>
          <Text style={styles.info}>Le téléphone envoie latitude, longitude, vitesse et heure GPS. Le carburant et le kilométrage peuvent être saisis manuellement ici. Pour une lecture automatique du carburant, du régime moteur et des données OBD, un boîtier compatible est nécessaire.</Text>
          <TouchableOpacity disabled={busy} style={[styles.mainButton, tracking && styles.stopButton, busy && { opacity: 0.6 }]} onPress={tracking ? stop : start}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.mainButtonText}>{tracking ? "Arrêter le suivi GPS" : "Démarrer le suivi GPS"}</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={refreshStatus}><Text style={styles.secondaryText}>Actualiser l'état de transmission</Text></TouchableOpacity>
          <View style={styles.stat}><Text style={styles.statLabel}>Dernière position envoyée</Text><Text style={styles.statValue}>{lastSent ? new Date(lastSent).toLocaleString() : "Aucune transmission confirmée"}</Text></View>
          {!!lastError && <View style={styles.errorBox}><Text style={styles.errorText}>{lastError}</Text></View>}
        </View>

        <Text style={styles.footer}>TRAKSYLA GPS • Transmission HTTPS sécurisée</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#090d16" },
  container: { padding: 20, paddingTop: 30, paddingBottom: 40, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 50, height: 50, borderRadius: 16, backgroundColor: "#10213d", borderWidth: 1, borderColor: "#28466f", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  logoPin: { position: "absolute", width: 19, height: 23, borderRadius: 12, backgroundColor: "#f97316", top: 5, right: 5, alignItems: "center", justifyContent: "center", transform: [{ rotate: "12deg" }] },
  logoPinCore: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#fff" },
  logoText: { color: "#fff", fontSize: 29, fontWeight: "900", marginTop: 4, marginRight: 8 },
  brand: { color: "#f8fafc", fontSize: 19, fontWeight: "900", letterSpacing: 1 },
  orange: { color: "#fb923c" },
  subtitle: { color: "#94a3b8", fontSize: 12, marginTop: 2 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 30, paddingHorizontal: 10, paddingVertical: 7 },
  pillOn: { backgroundColor: "#123c2c" }, pillOff: { backgroundColor: "#273244" },
  pillText: { color: "#e2e8f0", fontSize: 10, fontWeight: "800" },
  dot: { width: 7, height: 7, borderRadius: 8, backgroundColor: "#64748b" },
  dotOn: { backgroundColor: "#22c55e" },
  hero: { padding: 20, borderRadius: 20, backgroundColor: "#111c2d", borderWidth: 1, borderColor: "#23334b", gap: 10 },
  heroEyebrow: { color: "#fb923c", fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  heroTitle: { color: "#f8fafc", fontSize: 23, fontWeight: "800", lineHeight: 29 },
  heroText: { color: "#a8b6c9", fontSize: 13, lineHeight: 20 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  statusText: { color: "#cbd5e1", fontSize: 12 },
  card: { backgroundColor: "#111827", borderColor: "#263449", borderWidth: 1, borderRadius: 18, padding: 18, gap: 10 },
  sectionTitle: { color: "#f8fafc", fontSize: 17, fontWeight: "800", marginBottom: 4 },
  label: { color: "#cbd5e1", fontSize: 12, fontWeight: "700", marginTop: 5 },
  input: { color: "#f8fafc", backgroundColor: "#0b1220", borderWidth: 1, borderColor: "#334155", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14 },
  hint: { color: "#8190a5", fontSize: 11, lineHeight: 16 },
  saveButton: { alignItems: "center", padding: 13, borderRadius: 10, backgroundColor: "#26364d", marginTop: 4 },
  saveText: { color: "#e2e8f0", fontWeight: "700", fontSize: 13 },
  info: { color: "#9aa9bd", fontSize: 12, lineHeight: 18 },
  mainButton: { backgroundColor: "#f97316", borderRadius: 12, padding: 16, alignItems: "center", marginTop: 5 },
  stopButton: { backgroundColor: "#dc2626" },
  mainButtonText: { color: "#fff", fontWeight: "900", fontSize: 15 },
  secondaryButton: { alignItems: "center", padding: 10 },
  secondaryText: { color: "#fb923c", fontSize: 12, fontWeight: "700" },
  stat: { borderTopWidth: 1, borderTopColor: "#263449", paddingTop: 12, gap: 4 },
  statLabel: { color: "#8190a5", fontSize: 11 },
  statValue: { color: "#e2e8f0", fontSize: 12 },
  errorBox: { backgroundColor: "#3b1720", padding: 10, borderRadius: 8 },
  errorText: { color: "#fecaca", fontSize: 11 },
  footer: { color: "#64748b", textAlign: "center", fontSize: 10, marginTop: 5 }
});
