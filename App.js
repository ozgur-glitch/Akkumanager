immmport React, { useState, useEffect, useCallback } from 'react';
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
import * as Battery from 'expo-battery';

const STORAGE_KEYS = {
  THEME: '@akkumanager_theme_dark',
  LOGS: '@akkumanager_history_logs',
  THRESHOLD: '@akkumanager_warn_threshold',
  CYCLES: '@akkumanager_charge_cycles',
};

const LIGHT_THEME = {
  bg: '#F4F6F9',
  card: '#FFFFFF',
  text: '#111827',
  subtext: '#6B7280',
  border: '#E5E7EB',
  primary: '#10B981',
  primarySoft: '#D1FAE5',
  warning: '#F59E0B',
  danger: '#EF4444',
  accent: '#3B82F6',
  modalOverlay: 'rgba(0,0,0,0.45)',
};

const DARK_THEME = {
  bg: '#0F172A',
  card: '#1E293B',
  text: '#F8FAFC',
  subtext: '#94A3B8',
  border: '#334155',
  primary: '#34D399',
  primarySoft: '#064E3B',
  warning: '#FBBF24',
  danger: '#F87171',
  accent: '#60A5FA',
  modalOverlay: 'rgba(0,0,0,0.75)',
};

const TIPS = [
  {
    id: '1',
    icon: '🔋',
    title: 'Die 20–80% Regel',
    desc: 'Halte den Akku im Alltag zwischen 20 % und 80 %, um die chemische Alterung deutlich zu verlangsamen.',
  },
  {
    id: '2',
    icon: '🌡️',
    title: 'Hitze vermeiden',
    desc: 'Lade das Gerät nicht in der prallen Sonne oder unter einem Kissen. Wärme ist der größte Feind von Lithium-Ionen-Akkus.',
  },
  {
    id: '3',
    icon: '📶',
    title: 'Konnektivität steuern',
    desc: 'Deaktiviere Bluetooth, WLAN oder GPS in Bereichen mit schlechtem Empfang, um dauerhafte Suchvorgänge zu stoppen.',
  },
];

function MainApp() {
  const [isDark, setIsDark] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [activeTab, setActiveTab] = useState('settings'); // 'settings' | 'manual' | 'dev'

  const [batteryLevel, setBatteryLevel] = useState(0.75);
  const [batteryState, setBatteryState] = useState(Battery.BatteryState.UNPLUGGED);
  const [lowPowerMode, setLowPowerMode] = useState(false);
  const [isBatterySupported, setIsBatterySupported] = useState(true);

  const [warnThreshold, setWarnThreshold] = useState(20);
  const [cycles, setCycles] = useState(0);
  const [logs, setLogs] = useState([]);

  const theme = isDark ? DARK_THEME : LIGHT_THEME;

  // Daten beim Start aus AsyncStorage laden
  useEffect(() => {
    const loadData = async () => {
      try {
        const [savedTheme, savedLogs, savedThreshold, savedCycles] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.THEME),
          AsyncStorage.getItem(STORAGE_KEYS.LOGS),
          AsyncStorage.getItem(STORAGE_KEYS.THRESHOLD),
          AsyncStorage.getItem(STORAGE_KEYS.CYCLES),
        ]);

        if (savedTheme !== null) setIsDark(JSON.parse(savedTheme));
        if (savedLogs !== null) setLogs(JSON.parse(savedLogs));
        if (savedThreshold !== null) setWarnThreshold(JSON.parse(savedThreshold));
        if (savedCycles !== null) setCycles(JSON.parse(savedCycles));
      } catch (e) {
        console.warn('Fehler beim Laden aus AsyncStorage:', e);
      }
    };
    loadData();
  }, []);

  // Theme speichern
  const toggleTheme = async (value) => {
    setIsDark(value);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.THEME, JSON.stringify(value));
    } catch (e) {
      console.warn('Fehler beim Speichern des Themes:', e);
    }
  };

  // Warnschwelle anpassen & speichern
  const changeThreshold = async (val) => {
    setWarnThreshold(val);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.THRESHOLD, JSON.stringify(val));
    } catch (e) {
      console.warn('Fehler beim Speichern der Warnschwelle:', e);
    }
  };

  // Ereignis im Verlauf speichern
  const addLog = useCallback(async (message, levelPercent, type = 'info') => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
    const newEntry = {
      id: Date.now().toString(),
      time: `${dateStr} • ${timeStr}`,
      message,
      level: levelPercent,
      type,
    };

    setLogs((prev) => {
      const updated = [newEntry, ...prev].slice(0, 25); // Maximal 25 Einträge behalten
      AsyncStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  // Akku-Status live auslesen
  useEffect(() => {
    let levelSub;
    let stateSub;
    let lowPowerSub;

    const initBattery = async () => {
      try {
        const available = await Battery.isAvailableAsync();
        if (!available) {
          setIsBatterySupported(false);
          return;
        }

        const level = await Battery.getBatteryLevelAsync();
        const state = await Battery.getBatteryStateAsync();
        const powerMode = await Battery.isLowPowerModeEnabledAsync();

        if (level >= 0) setBatteryLevel(level);
        setBatteryState(state);
        setLowPowerMode(powerMode);

        levelSub = Battery.addBatteryLevelListener(({ batteryLevel: lvl }) => {
          if (lvl >= 0) setBatteryLevel(lvl);
        });

        stateSub = Battery.addBatteryStateListener(({ batteryState: st }) => {
          setBatteryState(st);
          const pct = Math.round((level >= 0 ? level : 0) * 100);
          if (st === Battery.BatteryState.CHARGING) {
            addLog('Ladevorgang gestartet', pct, 'charging');
          } else if (st === Battery.BatteryState.FULL) {
            addLog('Akku vollständig geladen (100%)', 100, 'full');
          } else if (st === Battery.BatteryState.UNPLUGGED) {
            addLog('Ladegerät getrennt', pct, 'unplugged');
          }
        });

        lowPowerSub = Battery.addLowPowerModeListener(({ lowPowerMode: lpm }) => {
          setLowPowerMode(lpm);
        });
      } catch (e) {
        setIsBatterySupported(false);
      }
    };

    initBattery();

    return () => {
      if (levelSub) levelSub.remove();
      if (stateSub) stateSub.remove();
      if (lowPowerSub) lowPowerSub.remove();
    };
  }, [addLog]);

  const percent = Math.round(batteryLevel * 100);

  const getStatusColor = () => {
    if (batteryState === Battery.BatteryState.CHARGING) return theme.accent;
    if (percent <= warnThreshold) return theme.danger;
    if (percent <= 40) return theme.warning;
    return theme.primary;
  };

  const getStatusLabel = () => {
    if (!isBatterySupported) return 'Demo-Ansicht (Web)';
    switch (batteryState) {
      case Battery.BatteryState.CHARGING:
        return 'Wird geladen ⚡';
      case Battery.BatteryState.FULL:
        return 'Vollständig geladen';
      case Battery.BatteryState.UNPLUGGED:
        return 'Im Akkubetrieb';
      default:
        return 'Status unbekannt';
    }
  };

  const handleManualSnapshot = () => {
    addLog('Manueller Akkustand gespeichert', percent, 'snapshot');
  };

  const handleAddCycle = async () => {
    const next = cycles + 1;
    setCycles(next);
    await AsyncStorage.setItem(STORAGE_KEYS.CYCLES, JSON.stringify(next));
    addLog(`Ladezyklus #${next} erfasst`, percent, 'charging');
  };

  const handleClearLogs = () => {
    Alert.alert(
      'Verlauf löschen?',
      'Alle gespeicherten Akku-Protokolle werden unwiderruflich entfernt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: async () => {
            setLogs([]);
            await AsyncStorage.removeItem(STORAGE_KEYS.LOGS);
          },
        },
      ]
    );
  };

  const statusColor = getStatusColor();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Akkumanager</Text>
          <Text style={[styles.headerSub, { color: theme.subtext }]}>{getStatusLabel()}</Text>
        </View>
        <TouchableOpacity
          style={[styles.gearButton, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => {
            setActiveTab('settings');
            setSettingsVisible(true);
          }}
          accessibilityLabel="Einstellungen öffnen"
        >
          <Text style={styles.gearIcon}>⚙️</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Haupt-Akku-Karte */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.batteryRow}>
            <View>
              <Text style={[styles.cardLabel, { color: theme.subtext }]}>AKTUELLER LADESTAND</Text>
              <Text style={[styles.percentText, { color: statusColor }]}>{percent}%</Text>
            </View>
            <View style={[styles.batteryGraphic, { borderColor: theme.text }]}>
              <View
                style={[
                  styles.batteryFill,
                  { width: `${Math.max(4, Math.min(100, percent))}%`, backgroundColor: statusColor },
                ]}
              />
            </View>
            <View style={[styles.batteryCap, { backgroundColor: theme.text }]} />
          </View>

          {percent <= warnThreshold && (
            <View style={[styles.alertBanner, { backgroundColor: theme.danger + '20' }]}>
              <Text style={[styles.alertText, { color: theme.danger }]}>
                ⚠️ Akkustand unter deiner Warnschwelle ({warnThreshold}%). Bitte zeitnah laden!
              </Text>
            </View>
          )}

          {/* Schnell-Kennzahlen */}
          <View style={[styles.statsRow, { borderTopColor: theme.border }]}>
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: theme.text }]}>{cycles}</Text>
              <Text style={[styles.statLabel, { color: theme.subtext }]}>Zyklen erfasst</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: lowPowerMode ? theme.warning : theme.primary }]}>
                {lowPowerMode ? 'Aktiv' : 'Aus'}
              </Text>
              <Text style={[styles.statLabel, { color: theme.subtext }]}>Stromsparmodus</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: theme.text }]}>{warnThreshold}%</Text>
              <Text style={[styles.statLabel, { color: theme.subtext }]}>Warnschwelle</Text>
            </View>
          </View>
        </View>

        {/* Aktions-Buttons */}
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.primary }]}
            onPress={handleManualSnapshot}
          >
            <Text style={styles.actionBtnText}>📸 Snapshot speichern</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: theme.accent }]}
            onPress={handleAddCycle}
          >
            <Text style={styles.actionBtnText}>➕ Ladezyklus +1</Text>
          </TouchableOpacity>
        </View>

        {/* Akku-Tipps */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Akku-Pflegetipps</Text>
        {TIPS.map((tip) => (
          <View
            key={tip.id}
            style={[styles.tipCard, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Text style={styles.tipIcon}>{tip.icon}</Text>
            <View style={styles.tipTextWrap}>
              <Text style={[styles.tipTitle, { color: theme.text }]}>{tip.title}</Text>
              <Text style={[styles.tipDesc, { color: theme.subtext }]}>{tip.desc}</Text>
            </View>
          </View>
        ))}

        {/* Verlauf */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 12 }]}>
            Ladeverlauf ({logs.length})
          </Text>
          {logs.length > 0 && (
            <TouchableOpacity onPress={handleClearLogs}>
              <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '600', marginTop: 12 }}>
                Leeren
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {logs.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.subtext }]}>
              Noch keine Einträge vorhanden. Nutze „Snapshot speichern“ oder schließe das Ladegerät an.
            </Text>
          ) : (
            logs.map((entry, idx) => (
              <View
                key={entry.id}
                style={[
                  styles.logItem,
                  idx !== logs.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                ]}
              >
                <View>
                  <Text style={[styles.logMsg, { color: theme.text }]}>{entry.message}</Text>
                  <Text style={[styles.logTime, { color: theme.subtext }]}>{entry.time}</Text>
                </View>
                <Text style={[styles.logLevel, { color: theme.primary }]}>{entry.level}%</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Einstellungs-Modal */}
      <Modal
        visible={settingsVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: theme.modalOverlay }]}>
          <View style={[styles.modalContainer, { backgroundColor: theme.card }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>⚙️ Einstellungen</Text>
              <TouchableOpacity onPress={() => setSettingsVisible(false)}>
                <Text style={[styles.closeBtn, { color: theme.accent }]}>Fertig</Text>
              </TouchableOpacity>
            </View>

            {/* Tabs im Modal */}
            <View style={[styles.tabBar, { borderBottomColor: theme.border }]}>
              <TouchableOpacity
                style={[styles.tabItem, activeTab === 'settings' && { borderBottomColor: theme.primary }]}
                onPress={() => setActiveTab('settings')}
              >
                <Text style={[styles.tabText, { color: activeTab === 'settings' ? theme.primary : theme.subtext }]}>
                  Optionen
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabItem, activeTab === 'manual' && { borderBottomColor: theme.primary }]}
                onPress={() => setActiveTab('manual')}
              >
                <Text style={[styles.tabText, { color: activeTab === 'manual' ? theme.primary : theme.subtext }]}>
                  Handbuch
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabItem, activeTab === 'dev' && { borderBottomColor: theme.primary }]}
                onPress={() => setActiveTab('dev')}
              >
                <Text style={[styles.tabText, { color: activeTab === 'dev' ? theme.primary : theme.subtext }]}>
                  Entwickler
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {activeTab === 'settings' && (
                <View>
                  <View style={[styles.settingRow, { borderBottomColor: theme.border }]}>
                    <View>
                      <Text style={[styles.settingTitle, { color: theme.text }]}>Dunkelmodus (Dark Mode)</Text>
                      <Text style={[styles.settingSub, { color: theme.subtext }]}>
                        Standard: Hellmodus
                      </Text>
                    </View>
                    <Switch
                      value={isDark}
                      onValueChange={toggleTheme}
                      trackColor={{ false: '#CBD5E1', true: theme.primary }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={[styles.settingBlock, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.settingTitle, { color: theme.text }]}>
                      Akku-Warnschwelle: {warnThreshold}%
                    </Text>
                    <Text style={[styles.settingSub, { color: theme.subtext, marginBottom: 10 }]}>
                      Zeigt ein rotes Warnsignal unterhalb dieses Wertes.
                    </Text>
                    <View style={styles.thresholdRow}>
                      {[15, 20, 30, 40].map((val) => (
                        <TouchableOpacity
                          key={val}
                          style={[
                            styles.thresholdPill,
                            {
                              backgroundColor: warnThreshold === val ? theme.primary : theme.bg,
                              borderColor: theme.border,
                            },
                          ]}
                          onPress={() => changeThreshold(val)}
                        >
                          <Text
                            style={{
                              color: warnThreshold === val ? '#FFFFFF' : theme.text,
                              fontWeight: '600',
                            }}
                          >
                            {val}%
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>
              )}

              {activeTab === 'manual' && (
                <View style={styles.infoBlock}>
                  <Text style={[styles.infoHeading, { color: theme.text }]}>Benutzerhandbuch</Text>
                  <Text style={[styles.infoParagraph, { color: theme.subtext }]}>
                    1. <Text style={{ fontWeight: 'bold', color: theme.text }}>Live-Anzeige:</Text> Auf Android und iOS
                    liest der Akkumanager deinen echten Ladestand, den Ladestatus sowie den Stromsparmodus automatisch aus.
                  </Text>
                  <Text style={[styles.infoParagraph, { color: theme.subtext }]}>
                    2. <Text style={{ fontWeight: 'bold', color: theme.text }}>Snapshots & Zyklen:</Text> Mit den beiden
                    Buttons kannst du jederzeit den aktuellen Stand protokollieren oder einen vollen Ladezyklus hochzählen.
                    Alle Daten werden dauerhaft lokal via AsyncStorage gespeichert.
                  </Text>
                  <Text style={[styles.infoParagraph, { color: theme.subtext }]}>
                    3. <Text style={{ fontWeight: 'bold', color: theme.text }}>Darstellung & Warnung:</Text> Über den Tab
                    „Optionen“ kannst du den Hell-/Dunkelmodus umschalten und deine individuelle Warnschwelle (15–40 %) festlegen.
                  </Text>
                </View>
              )}

              {activeTab === 'dev' && (
                <View style={styles.infoBlock}>
                  <Text style={[styles.infoHeading, { color: theme.text }]}>Entwicklerinformationen</Text>
                  <View style={[styles.devCard, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                    <Text style={[styles.devLabel, { color: theme.subtext }]}>App-Name</Text>
                    <Text style={[styles.devValue, { color: theme.text }]}>Akkumanager (v1.0.0)</Text>

                    <Text style={[styles.devLabel, { color: theme.subtext, marginTop: 12 }]}>Entwickler</Text>
                    <Text style={[styles.devValue, { color: theme.text }]}>Özgür Cetin</Text>

                    <Text style={[styles.devLabel, { color: theme.subtext, marginTop: 12 }]}>E-Mail</Text>
                    <Text style={[styles.devValue, { color: theme.accent }]}>ozgur.cetin@web.de</Text>

                    <Text style={[styles.devLabel, { color: theme.subtext, marginTop: 12 }]}>Bundle-ID / Package</Text>
                    <Text style={[styles.devValue, { color: theme.text, fontSize: 12 }]}>
                      73a44821-4036-448b-99d0-6d954523178a
                    </Text>
                  </View>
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
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  headerSub: { fontSize: 13, marginTop: 2 },
  gearButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gearIcon: { fontSize: 20 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    marginBottom: 14,
  },
  batteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  percentText: { fontSize: 42, fontWeight: '800', marginTop: 2 },
  batteryGraphic: {
    width: 110,
    height: 44,
    borderWidth: 3,
    borderRadius: 10,
    padding: 3,
    justifyContent: 'center',
    marginLeft: 'auto',
  },
  batteryFill: { height: '100%', borderRadius: 5 },
  batteryCap: { width: 6, height: 18, borderTopRightRadius: 4, borderBottomRightRadius: 4, marginLeft: 2 },
  alertBanner: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
  },
  alertText: { fontSize: 13, fontWeight: '600' },
  statsRow: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    justifyContent: 'space-around',
  },
  statBox: { alignItems: 'center', flex: 1 },
  statValue: { fontSize: 17, fontWeight: '700' },
  statLabel: { fontSize: 11, marginTop: 2 },
  statDivider: { width: 1, height: '100%' },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  tipCard: {
    flexDirection: 'row',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    alignItems: 'center',
  },
  tipIcon: { fontSize: 26, marginRight: 14 },
  tipTextWrap: { flex: 1 },
  tipTitle: { fontSize: 15, fontWeight: '700' },
  tipDesc: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  logItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  logMsg: { fontSize: 14, fontWeight: '600' },
  logTime: { fontSize: 12, marginTop: 2 },
  logLevel: { fontSize: 15, fontWeight: '800' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    paddingBottom: Platform.OS === 'ios' ? 30 : 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  closeBtn: { fontSize: 16, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 14, fontWeight: '700' },
  modalBody: { padding: 18 },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  settingBlock: {
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  settingTitle: { fontSize: 15, fontWeight: '700' },
  settingSub: { fontSize: 12, marginTop: 2 },
  thresholdRow: { flexDirection: 'row', gap: 10 },
  thresholdPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  infoBlock: { paddingVertical: 6 },
  infoHeading: { fontSize: 17, fontWeight: '700', marginBottom: 10 },
  infoParagraph: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  devCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  devLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  devValue: { fontSize: 15, fontWeight: '600', marginTop: 2 },
});
