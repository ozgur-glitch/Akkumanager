import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  Alert,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEYS = {
  THEME: '@akkumanager_theme_dark',
  APPS_24H: '@akkumanager_apps_24h',
  APPS_7D: '@akkumanager_apps_7d',
  WARN: '@akkumanager_warn',
};

const LIGHT_THEME = {
  bg: '#F4F6F9',
  card: '#FFFFFF',
  text: '#111827',
  subtext: '#6B7280',
  border: '#E5E7EB',
  primary: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  accent: '#3B82F6',
  overlay: 'rgba(0,0,0,0.45)',
};

const DARK_THEME = {
  bg: '#0F172A',
  card: '#1E293B',
  text: '#F8FAFC',
  subtext: '#94A3B8',
  border: '#334155',
  primary: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  accent: '#60A5FA',
  overlay: 'rgba(0,0,0,0.75)',
};

// Gewichtungsfaktoren (geschätzte %/h je App-Kategorie, da Android fremde mAh-Werte nicht direkt freigibt)
const INITIAL_APPS_24H = [
  { id: 'yt', name: 'YouTube', pkg: 'com.google.android.youtube', minutes: 112, ratePerHour: 11.5, icon: '▶️' },
  { id: 'ig', name: 'Instagram', pkg: 'com.instagram.android', minutes: 68, ratePerHour: 9.8, icon: '📷' },
  { id: 'maps', name: 'Google Maps', pkg: 'com.google.android.apps.maps', minutes: 34, ratePerHour: 16.0, icon: '🗺️' },
  { id: 'wa', name: 'WhatsApp', pkg: 'com.whatsapp', minutes: 52, ratePerHour: 3.4, icon: '💬' },
  { id: 'chrome', name: 'Chrome', pkg: 'com.android.chrome', minutes: 41, ratePerHour: 6.2, icon: '🌐' },
  { id: 'sys', name: 'System / Display', pkg: 'android.system', minutes: 190, ratePerHour: 2.6, icon: '⚙️' },
];

const INITIAL_APPS_7D = [
  { id: 'yt', name: 'YouTube', pkg: 'com.google.android.youtube', minutes: 740, ratePerHour: 11.5, icon: '▶️' },
  { id: 'ig', name: 'Instagram', pkg: 'com.instagram.android', minutes: 495, ratePerHour: 9.8, icon: '📷' },
  { id: 'maps', name: 'Google Maps', pkg: 'com.google.android.apps.maps', minutes: 210, ratePerHour: 16.0, icon: '🗺️' },
  { id: 'wa', name: 'WhatsApp', pkg: 'com.whatsapp', minutes: 380, ratePerHour: 3.4, icon: '💬' },
  { id: 'chrome', name: 'Chrome', pkg: 'com.android.chrome', minutes: 290, ratePerHour: 6.2, icon: '🌐' },
  { id: 'sys', name: 'System / Display', pkg: 'android.system', minutes: 1320, ratePerHour: 2.6, icon: '⚙️' },
];

function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} Min`;
  return `${h} Std ${m} Min`;
}

function MainApp() {
  const [isDark, setIsDark] = useState(false);
  const [period, setPeriod] = useState('24h'); // '24h' | '7d'
  const [sortBy, setSortBy] = useState('drain'); // 'drain' | 'time'
  const [warnThreshold, setWarnThreshold] = useState(20);
  const [apps24h, setApps24h] = useState(INITIAL_APPS_24H);
  const [apps7d, setApps7d] = useState(INITIAL_APPS_7D);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tab, setTab] = useState('settings'); // 'settings' | 'manual' | 'dev'

  const theme = isDark ? DARK_THEME : LIGHT_THEME;

  useEffect(() => {
    const load = async () => {
      try {
        const [t, a24, a7, w] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.THEME),
          AsyncStorage.getItem(STORAGE_KEYS.APPS_24H),
          AsyncStorage.getItem(STORAGE_KEYS.APPS_7D),
          AsyncStorage.getItem(STORAGE_KEYS.WARN),
        ]);
        if (t !== null) setIsDark(JSON.parse(t));
        if (a24 !== null) setApps24h(JSON.parse(a24));
        if (a7 !== null) setApps7d(JSON.parse(a7));
        if (w !== null) setWarnThreshold(JSON.parse(w));
      } catch (e) {
        console.warn('AsyncStorage load error:', e);
      }
    };
    load();
  }, []);

  const toggleTheme = async (val) => {
    setIsDark(val);
    await AsyncStorage.setItem(STORAGE_KEYS.THEME, JSON.stringify(val));
  };

  const saveWarn = async (val) => {
    setWarnThreshold(val);
    await AsyncStorage.setItem(STORAGE_KEYS.WARN, JSON.stringify(val));
  };

  const stats = useMemo(() => {
    const source = period === '24h' ? apps24h : apps7d;
    const enriched = source.map((app) => {
      const drainPct = (app.minutes / 60) * app.ratePerHour;
      return { ...app, drainPct };
    });
    const totalDrain = enriched.reduce((sum, item) => sum + item.drainPct, 0);
    const totalMinutes = enriched.reduce((sum, item) => sum + item.minutes, 0);
    const sorted = [...enriched].sort((a, b) =>
      sortBy === 'drain' ? b.drainPct - a.drainPct : b.minutes - a.minutes
    );
    const withShare = sorted.map((item) => ({
      ...item,
      sharePct: totalDrain > 0 ? (item.drainPct / totalDrain) * 100 : 0,
      avgPerHour: item.minutes > 0 ? (item.drainPct / (item.minutes / 60)) : 0,
    }));
    const topApp = withShare[0] || null;
    return { items: withShare, totalDrain, totalMinutes, topApp };
  }, [period, apps24h, apps7d, sortBy]);

  // Simuliert eine neue Messrunde (z. B. nach Nutzung/Kalibrierung) und speichert sie persistent
  const handleSimulateSample = async () => {
    const bump = (list, factor) =>
      list.map((app, idx) => ({
        ...app,
        minutes: Math.max(5, Math.round(app.minutes * (idx % 2 === 0 ? factor : 1 / Math.sqrt(factor)))),
      }));
    const next24 = bump(apps24h, 1.08);
    const next7 = bump(apps7d, 1.04);
    setApps24h(next24);
    setApps7d(next7);
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.APPS_24H, JSON.stringify(next24)),
      AsyncStorage.setItem(STORAGE_KEYS.APPS_7D, JSON.stringify(next7)),
    ]);
  };

  const handleResetStats = () => {
    Alert.alert(
      'Statistik zurücksetzen?',
      'Alle gespeicherten App-Verbrauchswerte werden auf die Ausgangswerte gesetzt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Zurücksetzen',
          style: 'destructive',
          onPress: async () => {
            setApps24h(INITIAL_APPS_24H);
            setApps7d(INITIAL_APPS_7D);
            await Promise.all([
              AsyncStorage.removeItem(STORAGE_KEYS.APPS_24H),
              AsyncStorage.removeItem(STORAGE_KEYS.APPS_7D),
            ]);
          },
        },
      ]
    );
  };

  const getBarColor = (sharePct) => {
    if (sharePct >= 30) return theme.danger;
    if (sharePct >= 15) return theme.warning;
    return theme.primary;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.title, { color: theme.text }]}>Akkumanager</Text>
          <Text style={[styles.subtitle, { color: theme.subtext }]}>
            App-Verbrauch & Statistik (Geschätzt)
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.gearBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => {
            setTab('settings');
            setSettingsOpen(true);
          }}
        >
          <Text style={styles.gearText}>⚙️</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Zeitraum & Sortierung */}
        <View style={styles.filterRow}>
          <View style={[styles.segmentWrap, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {['24h', '7d'].map((p) => (
              <TouchableOpacity
                key={p}
                style={[styles.segmentBtn, period === p && { backgroundColor: theme.primary }]}
                onPress={() => setPeriod(p)}
              >
                <Text style={{ color: period === p ? '#FFF' : theme.text, fontWeight: '700' }}>
                  {p === '24h' ? 'Letzte 24 Std.' : 'Letzte 7 Tage'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.sortBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => setSortBy((s) => (s === 'drain' ? 'time' : 'drain'))}
          >
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
              {sortBy === 'drain' ? '⚡ Verbrauch' : '⏱️ Zeit'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Kennzahlen-Karte */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.subtext }]}>GESAMTSTATISTIK ({period.toUpperCase()})</Text>
          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiVal, { color: theme.danger }]}>
                {stats.totalDrain.toFixed(1)}%
              </Text>
              <Text style={[styles.kpiSub, { color: theme.subtext }]}>Gesch. Verbrauch</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiVal, { color: theme.text }]}>
                {formatDuration(stats.totalMinutes)}
              </Text>
              <Text style={[styles.kpiSub, { color: theme.subtext }]}>Nutzungszeit</Text>
            </View>
            <View style={styles.kpiBox}>
              <Text style={[styles.kpiVal, { color: theme.accent }]}>
                {stats.topApp ? stats.topApp.name.split(' ')[0] : '-'}
              </Text>
              <Text style={[styles.kpiSub, { color: theme.subtext }]}>Top-Verbraucher</Text>
            </View>
          </View>

          {/* Verteilungsbalken aller Apps */}
          <View style={styles.stackBar}>
            {stats.items.map((app) => (
              <View
                key={app.id}
                style={{
                  flex: Math.max(0.5, app.sharePct),
                  backgroundColor: getBarColor(app.sharePct),
                  height: '100%',
                }}
              />
            ))}
          </View>
        </View>

        {/* Aktionen */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.accent }]}
            onPress={handleSimulateSample}
          >
            <Text style={styles.actionText}>↻ Messwert aktualisieren</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border }]}
            onPress={handleResetStats}
          >
            <Text style={{ color: theme.text, fontWeight: '700' }}>Reset</Text>
          </TouchableOpacity>
        </View>

        {/* App-Liste */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Verbrauch nach App ({stats.items.length})
        </Text>

        {stats.items.map((app) => {
          const color = getBarColor(app.sharePct);
          return (
            <View
              key={app.id}
              style={[styles.appCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <View style={styles.appTop}>
                <View style={styles.appLeft}>
                  <Text style={styles.appIcon}>{app.icon}</Text>
                  <View>
                    <Text style={[styles.appName, { color: theme.text }]}>{app.name}</Text>
                    <Text style={[styles.appMeta, { color: theme.subtext }]}>
                      {formatDuration(app.minutes)} • Ø {app.avgPerHour.toFixed(1)} %/h
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.appDrain, { color }]}>{app.drainPct.toFixed(1)}%</Text>
                  <Text style={[styles.appShare, { color: theme.subtext }]}>
                    {app.sharePct.toFixed(0)}% Anteil
                  </Text>
                </View>
              </View>

              <View style={[styles.progressBg, { backgroundColor: theme.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.min(100, app.sharePct)}%`, backgroundColor: color },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* Einstellungen / Handbuch / Entwickler */}
      <Modal visible={settingsOpen} animationType="slide" transparent onRequestClose={() => setSettingsOpen(false)}>
        <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
          <View style={[styles.modal, { backgroundColor: theme.card }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>⚙️ Einstellungen</Text>
              <TouchableOpacity onPress={() => setSettingsOpen(false)}>
                <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 16 }}>Fertig</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.tabs, { borderBottomColor: theme.border }]}>
              {[
                { key: 'settings', label: 'Optionen' },
                { key: 'manual', label: 'Handbuch' },
                { key: 'dev', label: 'Entwickler' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.tab, tab === t.key && { borderBottomColor: theme.primary }]}
                  onPress={() => setTab(t.key)}
                >
                  <Text style={{ color: tab === t.key ? theme.primary : theme.subtext, fontWeight: '700' }}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <ScrollView style={styles.modalBody}>
              {tab === 'settings' && (
                <>
                  <View style={[styles.row, { borderBottomColor: theme.border }]}>
                    <View>
                      <Text style={[styles.rowTitle, { color: theme.text }]}>Dunkelmodus (Dark Mode)</Text>
                      <Text style={[styles.rowSub, { color: theme.subtext }]}>Standard: Hellmodus</Text>
                    </View>
                    <Switch value={isDark} onValueChange={toggleTheme} />
                  </View>

                  <View style={[styles.row, { borderBottomColor: theme.border }]}>
                    <View>
                      <Text style={[styles.rowTitle, { color: theme.text }]}>Warnschwelle: {warnThreshold}%</Text>
                      <Text style={[styles.rowSub, { color: theme.subtext }]}>Für Status-Markierungen</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[15, 20, 30].map((v) => (
                        <TouchableOpacity
                          key={v}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: warnThreshold === v ? theme.primary : theme.bg,
                              borderColor: theme.border,
                            },
                          ]}
                          onPress={() => saveWarn(v)}
                        >
                          <Text style={{ color: warnThreshold === v ? '#FFF' : theme.text, fontWeight: '700' }}>
                            {v}%
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </>
              )}

              {tab === 'manual' && (
                <Text style={[styles.bodyText, { color: theme.subtext }]}>
                  • Wähle oben zwischen 24 Stunden und 7 Tagen sowie zwischen Sortierung nach Verbrauch oder Nutzungszeit.{'\n\n'}
                  • Hinweis: Android erlaubt Dritt-Apps keinen direkten Zugriff auf exakte mAh-Werte fremder Apps. Die Statistik kombiniert Nutzungszeit mit kategoriebasierten Verbrauchsgewichten und speichert Änderungen lokal per AsyncStorage.
                </Text>
              )}

              {tab === 'dev' && (
                <View style={[styles.devBox, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                  <Text style={[styles.devText, { color: theme.text }]}>App: Akkumanager</Text>
                  <Text style={[styles.devText, { color: theme.text }]}>Entwickler: Özgür Cetin</Text>
                  <Text style={[styles.devText, { color: theme.accent }]}>E-Mail: ozgur.cetin@web.de</Text>
                  <Text style={[styles.devSub, { color: theme.subtext }]}>
                    Package: 73a44821-4036-448b-99d0-6d954523178a
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  gearBtn: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  gearText: { fontSize: 20 },
  content: { padding: 16, paddingBottom: 36 },
  filterRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  segmentWrap: { flex: 1, flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  sortBtn: { paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 12 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  kpiRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  kpiBox: { flex: 1 },
  kpiVal: { fontSize: 20, fontWeight: '800' },
  kpiSub: { fontSize: 11, marginTop: 2 },
  stackBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: 14,
    gap: 2,
  },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  appCard: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10 },
  appTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  appLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  appIcon: { fontSize: 24 },
  appName: { fontSize: 15, fontWeight: '700' },
  appMeta: { fontSize: 12, marginTop: 2 },
  appDrain: { fontSize: 16, fontWeight: '800' },
  appShare: { fontSize: 11 },
  progressBg: { height: 7, borderRadius: 4, overflow: 'hidden', marginTop: 10 },
  progressFill: { height: '100%', borderRadius: 4 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  modal: { borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '80%', paddingBottom: Platform.OS === 'ios' ? 28 : 16 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  modalBody: { padding: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  bodyText: { fontSize: 14, lineHeight: 21 },
  devBox: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  devText: { fontSize: 14, fontWeight: '700' },
  devSub: { fontSize: 12, marginTop: 4 },
});
