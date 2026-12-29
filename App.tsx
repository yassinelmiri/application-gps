import React, { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, StatusBar,
  SafeAreaView, ScrollView, StyleSheet, Switch, Text, TextInput, View
} from "react-native";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import { loadConfig, saveConfig, startGpsTracking, stopGpsTracking, transmitLocation, GPS_TASK, TrackerConfig } from "./src/gps";

const DEFAULT_API = "https://gps-seven-mauve.vercel.app";
const LAST_SEND_KEY = "traksyla_last_send_v1";

function makeVirtualImei() {
  return "86" + Array.from({ length: 13 }, () => Math.floor(Math.random() * 10)).join("");
}

export default function App() {
  const [apiUrl, setApiUrl] = useState(DEFAULT_API);
  const [imei, setImei] = useState("");
  const [token, setToken] = useState("");
  const [fuel, setFuel] = useState("");
  const [tracking, setTracking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastSend, setLastSend] = useState("Aucune transmission");
  const [lastPosition, setLastPosition] = useState<Location.LocationObject | null>(null);
  const [accuracy, setAccuracy] = useState<string>("En attente du GPS");

  useEffect(() => {
    (async () => {
      const saved = await loadConfig();
      if (saved) {
        setApiUrl(saved.apiUrl);
        setImei(saved.imei);
        setToken(saved.token);
        setFuel(saved.fuelLevel == null ? "" : String(saved.fuelLevel));
      }
      setTracking(await Location.hasStartedLocationUpdatesAsync(GPS_TASK));
      const sent = await SecureStore.getItemAsync(LAST_SEND_KEY);
      if (sent) setLastSend(new Date(sent).toLocaleString());
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.granted) {
        const current = await Location.getLastKnownPositionAsync();
        if (current) setLastPosition(current);
      }
    })().catch(() => undefined);
  }, []);

  async function persist(): Promise<TrackerConfig> {
    const normalizedUrl = apiUrl.trim().replace(/\/$/, "");
    const fuelNumber = fuel.trim() === "" ? undefined : Number(fuel);
    if (!/^https:\/\//i.test(normalizedUrl)) throw new Error("L'URL API doit commencer par https://");
    if (!/^\d{8,32}$/.test(imei.trim())) throw new Error("L'identifiant GPS doit contenir 8 à 32 chiffres.");
    if (token.trim().length < 32) throw new Error("Le Device Token doit contenir au moins 32 caractères.");
    if (fuelNumber !== undefined && (!Number.isFinite(fuelNumber) || fuelNumber < 0 || fuelNumber > 100)) throw new Error("Le carburant doit être entre 0 et 100 %.");
    const config: TrackerConfig = { apiUrl: normalizedUrl, imei: imei.trim(), token: token.trim(), fuelLevel: fuelNumber };
    await saveConfig(config);
    return config;
  }

  async function start() {
    setBusy(true);
    try {
      const config = await persist();
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error("Permission GPS refusée.");
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLastPosition(position);
      setAccuracy(position.coords.accuracy == null ? "Précision GPS active" : `±${Math.round(position.coords.accuracy)} m`);
      const sent = await transmitLocation(position);
      await startGpsTracking();
      setTracking(true);
      Alert.alert("TRAKSYLA GPS", sent ? "Suivi démarré. Les positions seront envoyées automatiquement." : "Suivi démarré hors ligne. Les positions seront envoyées dès le retour du réseau.");
    } catch (error) {
      Alert.alert("Impossible de démarrer", error instanceof Error ? error.message : "Erreur inconnue.");
    } finally { setBusy(false); }
  }

  async function stop() {
    setBusy(true);
    try { await stopGpsTracking(); setTracking(false); }
    catch (error) { Alert.alert("Erreur", error instanceof Error ? error.message : "Arrêt impossible."); }
    finally { setBusy(false); }
  }

  async function testConnection() {
    setBusy(true);
    try {
      await persist();
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const sent = await transmitLocation(position);
      if (!sent) throw new Error("Pas de connexion au serveur. La position est conservée et sera renvoyée automatiquement.");
      const stamp = new Date().toISOString();
      await SecureStore.setItemAsync(LAST_SEND_KEY, stamp);
      setLastSend(new Date(stamp).toLocaleString());
      setLastPosition(position);
      setAccuracy(position.coords.accuracy == null ? "GPS actif" : `±${Math.round(position.coords.accuracy)} m`);
      Alert.alert("Connexion réussie", "TRAKSYLA a reçu la position de test.");
    } catch (error) {
      Alert.alert("Échec de connexion", error instanceof Error ? error.message : "Vérifiez l'IMEI et le token.");
    } finally { setBusy(false); }
  }

  useEffect(() => {
    const timer = setInterval(async () => {
      const sent = await SecureStore.getItemAsync(LAST_SEND_KEY);
      if (sent) setLastSend(new Date(sent).toLocaleString());
      if (tracking) {
        const position = await Location.getLastKnownPositionAsync();
        if (position) setLastPosition(position);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [tracking]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.logo}><Text style={styles.logoText}>T</Text></View>
            <View style={styles.headerText}>
              <Text style={styles.brand}>TRAKSYLA <Text style={styles.brandAccent}>GPS</Text></Text>
              <Text style={styles.subtitle}>MOBILE TRACKER · FLEET TELEMATICS</Text>
            </View>
            <View style={[styles.liveDot, tracking && styles.liveDotOn]} />
          </View>

          <View style={styles.hero}>
            <Text style={styles.eyebrow}>SUIVI GPS DU VÉHICULE</Text>
            <Text style={styles.heroTitle}>{tracking ? "Votre véhicule est suivi" : "Transformez ce téléphone en GPS"}</Text>
            <Text style={styles.heroCopy}>Le téléphone transmet sa position à votre espace TRAKSYLA, même lorsque l'écran est éteint.</Text>
            <View style={styles.statusRow}>
              <View style={[styles.statusPill, tracking ? styles.statusActive : styles.statusIdle]}>
                <View style={[styles.smallDot, tracking && styles.smallDotOn]} />
                <Text style={styles.statusText}>{tracking ? "TRANSMISSION ACTIVE" : "SUIVI EN PAUSE"}</Text>
              </View>
              <Text style={styles.statusMeta}>{accuracy}</Text>
            </View>
          </View>

          <View style={styles.stats}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>VITESSE</Text>
              <Text style={styles.statValue}>{lastPosition?.coords.speed != null ? Math.round(lastPosition.coords.speed * 3.6) : "—"} <Text style={styles.statUnit}>km/h</Text></Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>LATITUDE</Text>
              <Text style={styles.statValueSmall}>{lastPosition ? lastPosition.coords.latitude.toFixed(5) : "—"}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>LONGITUDE</Text>
              <Text style={styles.statValueSmall}>{lastPosition ? lastPosition.coords.longitude.toFixed(5) : "—"}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Connexion à TRAKSYLA</Text>
              <Text style={styles.sectionHint}>CONFIGURATION SÉCURISÉE</Text>
            </View>
            <Text style={styles.label}>URL de votre plateforme</Text>
            <TextInput value={apiUrl} onChangeText={setApiUrl} autoCapitalize="none" keyboardType="url" style={styles.input} placeholder="https://gps-seven-mauve.vercel.app" placeholderTextColor="#64748b" />
            <View style={styles.fieldHeading}>
              <Text style={styles.label}>Identifiant GPS (IMEI virtuel)</Text>
              <Pressable onPress={() => setImei(makeVirtualImei())}><Text style={styles.generate}>GÉNÉRER</Text></Pressable>
            </View>
            <TextInput value={imei} onChangeText={setImei} keyboardType="number-pad" style={styles.input} placeholder="15 chiffres" placeholderTextColor="#64748b" />
            <Text style={styles.helper}>Créez d'abord un appareil GPS dans TRAKSYLA, puis utilisez le même identifiant ici. Ce n'est pas l'IMEI matériel du téléphone.</Text>
            <Text style={styles.label}>Device Token</Text>
            <TextInput value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false} secureTextEntry style={styles.input} placeholder="Collez le token généré par TRAKSYLA" placeholderTextColor="#64748b" />
            <Text style={styles.label}>Carburant manuel (facultatif, %)</Text>
            <TextInput value={fuel} onChangeText={setFuel} keyboardType="decimal-pad" style={styles.input} placeholder="Ex. 65" placeholderTextColor="#64748b" />
            <Text style={styles.helper}>Le niveau réel automatique nécessite un capteur ou un boîtier véhicule compatible. Cette valeur manuelle est envoyée avec les positions.</Text>
            <Pressable style={[styles.secondaryButton, busy && styles.disabled]} onPress={testConnection} disabled={busy}>
              {busy ? <ActivityIndicator color="#f97316" /> : <Text style={styles.secondaryButtonText}>TESTER LA CONNEXION</Text>}
            </Pressable>
          </View>

          <View style={styles.trackingPanel}>
            <View style={styles.trackingCopy}>
              <Text style={styles.trackingTitle}>Suivi en arrière-plan</Text>
              <Text style={styles.trackingDesc}>Transmission GPS continue avec notification Android persistante.</Text>
            </View>
            <View style={[styles.toggleTrack, tracking && styles.toggleTrackOn]}>
              <Switch value={tracking} onValueChange={(value) => value ? start() : stop()} trackColor={{ false: "#334155", true: "#9a3412" }} thumbColor={tracking ? "#fb923c" : "#cbd5e1"} disabled={busy} />
            </View>
          </View>

          <Pressable style={[styles.mainButton, tracking && styles.stopButton, busy && styles.disabled]} onPress={tracking ? stop : start} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.mainButtonText}>{tracking ? "ARRÊTER LE SUIVI GPS" : "DÉMARRER LE SUIVI GPS"}</Text>}
          </Pressable>

          <View style={styles.footer}>
            <Text style={styles.footerLabel}>DERNIÈRE POSITION TRANSMISE</Text>
            <Text style={styles.footerValue}>{lastSend}</Text>
            <Text style={styles.footerNote}>Les positions en attente sont conservées localement et renvoyées lorsque le réseau revient.</Text>
            <Text style={styles.version}>TRAKSYLA MOBILE · VERSION 1.0.0</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: "#080d18" },
  container: { padding: 20, paddingTop: 18, paddingBottom: 42, gap: 18 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  logo: { width: 46, height: 46, borderRadius: 15, backgroundColor: "#f97316", alignItems: "center", justifyContent: "center" },
  logoText: { color: "#fff", fontSize: 27, fontWeight: "900" },
  headerText: { flex: 1 },
  brand: { color: "#f8fafc", fontSize: 20, fontWeight: "900", letterSpacing: 1 },
  brandAccent: { color: "#fb923c" },
  subtitle: { color: "#64748b", fontSize: 9, fontWeight: "800", letterSpacing: 1.3, marginTop: 3 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#475569" },
  liveDotOn: { backgroundColor: "#22c55e" },
  hero: { backgroundColor: "#111b2c", borderColor: "#1e293b", borderWidth: 1, borderRadius: 22, padding: 20, gap: 10 },
  eyebrow: { color: "#fb923c", fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  heroTitle: { color: "#f8fafc", fontSize: 23, lineHeight: 29, fontWeight: "900" },
  heroCopy: { color: "#94a3b8", fontSize: 13, lineHeight: 20 },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 5, flexWrap: "wrap", gap: 8 },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 30, paddingVertical: 8, paddingHorizontal: 11 },
  statusActive: { backgroundColor: "#123526" },
  statusIdle: { backgroundColor: "#263244" },
  smallDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#94a3b8" },
  smallDotOn: { backgroundColor: "#4ade80" },
  statusText: { color: "#dbeafe", fontSize: 9, fontWeight: "900", letterSpacing: 0.7 },
  statusMeta: { color: "#94a3b8", fontSize: 11 },
  stats: { flexDirection: "row", gap: 8 },
  statCard: { flex: 1, minHeight: 76, backgroundColor: "#111827", borderColor: "#1e293b", borderWidth: 1, borderRadius: 16, padding: 11, justifyContent: "center" },
  statLabel: { color: "#64748b", fontSize: 9, fontWeight: "900", letterSpacing: 0.8, marginBottom: 8 },
  statValue: { color: "#f8fafc", fontSize: 21, fontWeight: "900" },
  statUnit: { color: "#94a3b8", fontSize: 10, fontWeight: "700" },
  statValueSmall: { color: "#f8fafc", fontSize: 13, fontWeight: "800" },
  section: { backgroundColor: "#111827", borderColor: "#1e293b", borderWidth: 1, borderRadius: 20, padding: 17, gap: 10 },
  sectionHeading: { marginBottom: 5 },
  sectionTitle: { color: "#f8fafc", fontSize: 17, fontWeight: "900" },
  sectionHint: { color: "#64748b", fontSize: 9, fontWeight: "800", letterSpacing: 1, marginTop: 4 },
  label: { color: "#cbd5e1", fontSize: 12, fontWeight: "800", marginTop: 3 },
  fieldHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  generate: { color: "#fb923c", fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  input: { backgroundColor: "#080d18", color: "#f8fafc", borderColor: "#334155", borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 13, fontSize: 13 },
  helper: { color: "#64748b", fontSize: 10, lineHeight: 15, marginTop: -4 },
  secondaryButton: { borderColor: "#9a3412", borderWidth: 1, borderRadius: 12, paddingVertical: 13, alignItems: "center", marginTop: 3 },
  secondaryButtonText: { color: "#fb923c", fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  trackingPanel: { flexDirection: "row", alignItems: "center", backgroundColor: "#111827", borderColor: "#1e293b", borderWidth: 1, borderRadius: 17, padding: 15, gap: 12 },
  trackingCopy: { flex: 1, gap: 5 },
  trackingTitle: { color: "#f8fafc", fontSize: 14, fontWeight: "900" },
  trackingDesc: { color: "#94a3b8", fontSize: 11, lineHeight: 16 },
  toggleTrack: { backgroundColor: "#1e293b", borderRadius: 20, padding: 3 },
  toggleTrackOn: { backgroundColor: "#7c2d12" },
  mainButton: { backgroundColor: "#f97316", borderRadius: 15, alignItems: "center", justifyContent: "center", minHeight: 54, shadowColor: "#f97316", shadowOpacity: 0.18, shadowRadius: 14, elevation: 4 },
  stopButton: { backgroundColor: "#b91c1c", shadowColor: "#b91c1c" },
  mainButtonText: { color: "#fff", fontSize: 12, fontWeight: "900", letterSpacing: 1 },
  disabled: { opacity: 0.6 },
  footer: { alignItems: "center", gap: 6, paddingTop: 8 },
  footerLabel: { color: "#64748b", fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  footerValue: { color: "#e2e8f0", fontSize: 12, fontWeight: "800" },
  footerNote: { color: "#64748b", fontSize: 10, lineHeight: 15, textAlign: "center" },
  version: { color: "#475569", fontSize: 9, fontWeight: "800", letterSpacing: 1, marginTop: 7 }
});