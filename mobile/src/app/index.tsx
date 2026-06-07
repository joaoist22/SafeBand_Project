/**
 * SafeBand – Expo Go App
 */
import React, { useState, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Modal,
  Animated, StyleSheet, Dimensions, Platform, KeyboardAvoidingView,
  StatusBar, Switch, SafeAreaView, Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker } from 'react-native-maps';
import QRCode from 'react-native-qrcode-svg';
import DateTimePicker from '@react-native-community/datetimepicker';

const { width: W } = Dimensions.get('window');

// ATENÇÃO: Confirma se este é o IP do teu PC na rede!
const BACKEND_URL = 'http://172.20.10.8:3000';

type Screen   = 'login' | 'onboarding' | 'main';
type ObStep   = 1 | 2 | 3;
type Tab      = 'perfil' | 'bilhete' | 'mapa';

interface UserData {
  name: string;
  initials: string;
  bloodType: string;
}

const getInitials = (name: string) =>
  name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
const COMMON_ALLERGIES = ['Pólen', 'Penicilina', 'Ácaros', 'Amendoim', 'Picadas', 'Látex'];

// Dicionário Dinâmico: Alergia -> Medicação Sugerida
const MEDICATION_MAP: Record<string, string[]> = {
  'Pólen': ['Anti-histamínico', 'Corticosteroide Nasal'],
  'Penicilina': ['Eritromicina (Alternativa)'],
  'Ácaros': ['Anti-histamínico'],
  'Amendoim': ['EpiPen (Adrenalina)', 'Anti-histamínico'],
  'Picadas': ['EpiPen (Adrenalina)', 'Pomada Corticoide'],
  'Látex': ['Anti-histamínico', 'EpiPen (Adrenalina)']
};

export default function App() {

  // ── Navigation state ─────────────────────────────────
  const [screen, setScreen] = useState<Screen>('login');
  const [obStep, setObStep] = useState<ObStep>(1);
  const [activeTab, setActiveTab] = useState<Tab>('perfil');

  // ── Login state ───────────────────────────────────────
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // ── User data ─────────────────────────────────────────
  const [userData, setUserData] = useState<UserData>({
    name: 'João Ferreira',
    initials: 'JF',
    bloodType: '',
  });

  // ── Ficha Clínica (Estado Partilhado Onboarding & Modal) ──
  const [blood, setBlood] = useState('');
  const [selectedAllergies, setSelectedAllergies] = useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = useState('');
  const [selectedMeds, setSelectedMeds] = useState<string[]>([]);
  const [customMed, setCustomMed] = useState('');

  // Derivar medicações sugeridas com base nas alergias ativas
  const suggestedMeds = Array.from(new Set(selectedAllergies.flatMap(a => MEDICATION_MAP[a] || [])));

  // ── Outros dados base ─────────────────────────────────
  const [obName, setObName] = useState('');
  const [obDob, setObDob] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editName, setEditName] = useState('');
  const [sosInfo, setSosInfo] = useState('');

  // ── Hardware & Estado ─────────────────────────────────
  const [wristbandPaired, setWristbandPaired] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  // ── Modal visibility ──────────────────────────────────
  const [medicalModal, setMedicalModal] = useState(false);
  const [nfcModal, setNfcModal] = useState(false);
  const [wristbandModal, setWristbandModal] = useState(false);
  const [settingsModal, setSettingsModal] = useState(false);
  const [noWristbandModal, setNoWristbandModal] = useState(false);
  const [sosModal, setSosModal] = useState(false);
  const [sosSuccessModal, setSosSuccessModal] = useState(false);

  // ── Side drawer ───────────────────────────────────────
  const drawerX = useRef(new Animated.Value(-W * 0.8)).current;
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDrawer = () => {
    setDrawerOpen(true);
    Animated.spring(drawerX, { toValue: 0, useNativeDriver: true, tension: 70, friction: 12 }).start();
  };
  const closeDrawer = () => {
    Animated.spring(drawerX, { toValue: -W * 0.8, useNativeDriver: true, tension: 70, friction: 12 }).start(() => setDrawerOpen(false));
  };

  // ── Theme colours ─────────────────────────────────────
  const bg   = darkMode ? '#0f172a' : '#f1f5f9';
  const card = darkMode ? '#1e293b' : '#ffffff';
  const tx   = darkMode ? '#f8fafc' : '#0f172a';
  const sub  = darkMode ? '#94a3b8' : '#64748b';
  const brd  = darkMode ? '#334155' : '#f1f5f9';

  // ── Actions ───────────────────────────────────────────
  const doLogin = () => {
    if (!email || !password) {
      Alert.alert('Aviso', 'Preenche o teu E-mail e Palavra-passe.');
      return;
    }
    setScreen('onboarding');
  };

  const toggleAllergy = (a: string) => {
    setSelectedAllergies(prev => prev.includes(a) ? prev.filter(x => x !== a) : [...prev, a]);
  };
  const toggleMed = (m: string) => {
    setSelectedMeds(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]);
  };

  const hasAnyAllergy = selectedAllergies.length > 0 || customAllergy.trim().length > 0;

  // SIMULAÇÃO APPLE HEALTH / GOOGLE FIT
  const syncHealthData = () => {
    Alert.alert(
      "Sincronização",
      "A conectar ao Apple Health / Google Fit...",
      [{ text: "OK", onPress: () => {
          setBlood('A+'); // Simula a extração de um dado
          setObStep(3);
        }
      }]
    );
  };

  const buildClinicalString = () => {
    const finalAllergies = [...selectedAllergies, customAllergy.trim()].filter(Boolean).join(', ');
    const finalMeds = [...selectedMeds, customMed.trim()].filter(Boolean).join(', ');
    
    let result = finalAllergies || 'Nenhuma';
    if (finalMeds) result += ` | Medicação: ${finalMeds}`;
    return result;
  };

  const finishOnboarding = async () => {
    const finalName = obName.trim() || 'Utilizador';
    const fullMedicalNotes = buildClinicalString();

    setUserData({ name: finalName, initials: getInitials(finalName), bloodType: blood });
    setEditName(finalName);
    setScreen('main');

    try {
      await fetch(`${BACKEND_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name: finalName, bloodType: blood, allergies: fullMedicalNotes })
      });
    } catch (erro) {
      console.log("Erro ao enviar dados Iniciais");
    }
  };

  const saveMedical = async () => {
    setUserData(p => ({ ...p, bloodType: blood }));
    setMedicalModal(false);
    
    try {
      await fetch(`${BACKEND_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name: userData.name, bloodType: blood, allergies: buildClinicalString() })
      });
    } catch (e) {}
  };

  const saveSettings = () => {
    const n = editName.trim() || userData.name;
    setUserData(p => ({ ...p, name: n, initials: getInitials(n) }));
    setSettingsModal(false);
  };

  const startPairing = () => {
    setNfcModal(true); 
    setTimeout(async () => {
      try {
        const response = await fetch(`${BACKEND_URL}/api/pair`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, deviceId: 'PULSEIRA_03' })
        });
        if (response.ok) {
          setNfcModal(false); setWristbandPaired(true);
          Alert.alert("Sucesso", "Pulseira conectada e guardada na nuvem!");
        } else {
          setNfcModal(false); Alert.alert("Erro", "O servidor recusou o emparelhamento.");
        }
      } catch (erro) {
        setNfcModal(false); Alert.alert("Erro de Rede", "Não foi possível contactar o servidor.");
      }
    }, 3000);
  };

  const handleSOS = () => {
    if (!wristbandPaired) setNoWristbandModal(true);
    else { setSosInfo(''); setSosModal(true); }
  };

  const dispatchSOS = async () => {
    const extraInfo = sosInfo.trim() || "Acionado manualmente via App (Telemóvel)";
    const zonaSOS = wristbandPaired ? "ZONA C - Relvado Central" : "GPS Telemóvel";
    const deviceId = wristbandPaired ? "PULSEIRA_03" : "APP_DO_JOAO";

    try {
      const response = await fetch(`${BACKEND_URL}/api/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, zone: zonaSOS, info: extraInfo }),
      });

      if (response.ok) {
        if (wristbandPaired) {
          fetch(`${BACKEND_URL}/api/trigger-wristband`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceId, command: 'ACTIVATE_SOS_LED' }),
          }).catch(e => console.log("Erro no downlink LoRa", e));
        }
        setSosModal(false);
        setSosSuccessModal(true);
      } else Alert.alert("Erro", "O servidor recusou o alerta.");
    } catch (erro) {
      Alert.alert("Erro de Rede", "Verifica se o servidor Node.js está a correr.");
    }
  };

  const hasMedData = !!(userData.bloodType || selectedAllergies.length > 0 || customAllergy);

  // ════════════════════════════════════════════════════════
  // LOGIN
  // ════════════════════════════════════════════════════════
  if (screen === 'login') return (
    <SafeAreaView style={[s.fill, { backgroundColor: '#fff' }]}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
        <ScrollView contentContainerStyle={s.loginWrap} keyboardShouldPersistTaps="handled">
          <View style={s.loginLogo}><Ionicons name="medical" size={40} color="white" /></View>
          <Text style={s.loginTitle}>Bem-vindo à{'\n'}<Text style={{ color: '#dc2626' }}>SafeBand</Text></Text>
          <Text style={s.loginSub}>A tua segurança a um toque de distância.</Text>

          <View style={{ gap: 12, marginBottom: 8 }}>
            <TextInput style={s.input} placeholder="Endereço de E-mail" keyboardType="email-address"
              autoCapitalize="none" placeholderTextColor="#94a3b8" value={email} onChangeText={setEmail} />
            <TextInput style={s.input} placeholder="Palavra-passe" secureTextEntry
              placeholderTextColor="#94a3b8" value={password} onChangeText={setPassword} />
          </View>

          <TouchableOpacity><Text style={s.forgotPw}>Esqueceu-se da palavra-passe?</Text></TouchableOpacity>
          <TouchableOpacity style={s.btnDark} onPress={doLogin} activeOpacity={0.85}>
            <Text style={s.btnDarkTx}>INICIAR SESSÃO</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

  // ════════════════════════════════════════════════════════
  // ONBOARDING
  // ════════════════════════════════════════════════════════
  if (screen === 'onboarding') {
    const pct = obStep === 1 ? '33%' : obStep === 2 ? '66%' : '100%';
    return (
      <SafeAreaView style={[s.fill, { backgroundColor: '#fff' }]}>
        <StatusBar barStyle="dark-content" />
        <View style={s.progTrack}><View style={[s.progFill, { width: pct }]} /></View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
          <ScrollView contentContainerStyle={s.obWrap} keyboardShouldPersistTaps="handled">

            {obStep === 1 && (
              <View style={s.fill}>
                <Text style={s.obTitle}>Qual é o teu{'\n'}<Text style={{ color: '#dc2626' }}>nome?</Text></Text>
                <Text style={s.obSub}>Precisamos de alguns dados básicos para o teu perfil.</Text>

                <Text style={s.lbl}>NOME COMPLETO</Text>
                <TextInput style={s.obInput} value={obName} onChangeText={setObName}
                  placeholder="Ex: João Ferreira" placeholderTextColor="#94a3b8" />

                <Text style={[s.lbl, { marginTop: 20 }]}>DATA DE NASCIMENTO</Text>
                <TouchableOpacity style={[s.obInput, { justifyContent: 'center' }]} 
                  onPress={() => setShowDatePicker(true)} activeOpacity={0.8}>
                  <Text style={{ color: obDob ? '#0f172a' : '#94a3b8', fontSize: 15, fontWeight: '700' }}>
                    {obDob || "Selecionar Data"}
                  </Text>
                </TouchableOpacity>

                {showDatePicker && (
                  <DateTimePicker
                    value={new Date(2000, 0, 1)} mode="date" display="default"
                    maximumDate={new Date()}
                    onChange={(event, selectedDate) => {
                      setShowDatePicker(false);
                      if (selectedDate) setObDob(selectedDate.toISOString().split('T')[0]);
                    }}
                  />
                )}

                <TouchableOpacity style={s.btnRed} onPress={() => setObStep(2)} activeOpacity={0.85}>
                  <Text style={s.btnRedTx}>CONTINUAR</Text>
                </TouchableOpacity>
              </View>
            )}

            {obStep === 2 && (
              <View style={s.fill}>
                <View style={s.healthIcon}><Ionicons name="heart" size={36} color="#3b82f6" /></View>
                <Text style={s.obTitle}>Sincronizar Saúde</Text>
                <Text style={s.obSub}>Conecta a tua App de Saúde para preencher automaticamente os dados vitais.</Text>

                <TouchableOpacity style={[s.btnDark, {backgroundColor: '#1e293b'}]} onPress={syncHealthData} activeOpacity={0.85}>
                  <Text style={s.btnDarkTx}>LIGAR APPLE HEALTH / GOOGLE FIT</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.btnGhost} onPress={() => setObStep(3)} activeOpacity={0.85}>
                  <Text style={s.btnGhostTx}>Ignorar / Preencher Manualmente</Text>
                </TouchableOpacity>
              </View>
            )}

            {obStep === 3 && (
              <View style={s.fill}>
                <Text style={s.obTitle}>Ficha Clínica</Text>

                <Text style={s.lbl}>TIPO SANGUÍNEO</Text>
                <View style={s.chipGrid}>
                  {BLOOD_TYPES.map(bt => (
                    <TouchableOpacity key={bt} onPress={() => setBlood(bt)}
                      style={[s.chip, blood === bt && s.chipActive, { width: '22%' }]}>
                      <Text style={[s.chipTx, blood === bt && { color: '#fff' }]}>{bt}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[s.lbl, { marginTop: 12 }]}>ALERGIAS COMUNS</Text>
                <View style={s.chipGrid}>
                  {COMMON_ALLERGIES.map(a => (
                    <TouchableOpacity key={a} onPress={() => toggleAllergy(a)}
                      style={[s.chip, selectedAllergies.includes(a) && s.chipActive]}>
                      <Text style={[s.chipTx, selectedAllergies.includes(a) && { color: '#fff' }]}>{a}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[s.lbl, { marginTop: 12 }]}>OUTRA ALERGIA (OPCIONAL)</Text>
                <TextInput style={s.obInput} value={customAllergy} onChangeText={setCustomAllergy}
                  placeholder="Escreve aqui..." placeholderTextColor="#94a3b8" />

                {hasAnyAllergy && (
                  <View style={s.medsContainer}>
                    <Text style={s.lbl}>MEDICAÇÃO SUGERIDA</Text>
                    <View style={s.chipGrid}>
                      {suggestedMeds.length === 0 ? <Text style={s.obSub}>Nenhuma sugestão encontrada.</Text> : null}
                      {suggestedMeds.map(m => (
                        <TouchableOpacity key={m} onPress={() => toggleMed(m)}
                          style={[s.chip, { borderColor: '#fca5a5' }, selectedMeds.includes(m) && s.chipActive]}>
                          <Text style={[s.chipTx, selectedMeds.includes(m) && { color: '#fff' }]}>{m}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={[s.lbl, { marginTop: 12 }]}>OUTRA MEDICAÇÃO</Text>
                    <TextInput style={s.obInput} value={customMed} onChangeText={setCustomMed}
                      placeholder="Ex: Ventilan..." placeholderTextColor="#94a3b8" />
                  </View>
                )}

                <TouchableOpacity style={s.btnRed} onPress={finishOnboarding} activeOpacity={0.85}>
                  <Text style={s.btnRedTx}>ENTRAR NA SAFEBAND</Text>
                </TouchableOpacity>
              </View>
            )}

          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ════════════════════════════════════════════════════════
  // MAIN APP
  // ════════════════════════════════════════════════════════
  return (
    <View style={[s.fill, { backgroundColor: bg }]}>
      <StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} />
      <SafeAreaView style={s.fill}>

        <View style={[s.header, { backgroundColor: card, borderBottomColor: brd }]}>
          <TouchableOpacity onPress={openDrawer} style={s.headerBtn}><Ionicons name="menu" size={24} color={tx} /></TouchableOpacity>
          <Text style={[s.headerTitle, { color: tx }]}>SafeBand</Text>
          <View style={[s.headerAvatar, { backgroundColor: '#dc2626' }]}><Text style={s.headerAvatarTx}>{userData.initials}</Text></View>
        </View>

        <View style={[s.tabBar, { backgroundColor: card }]}>
          {(['perfil', 'bilhete', 'mapa'] as Tab[]).map(t => (
            <TouchableOpacity key={t} onPress={() => setActiveTab(t)} style={[s.tabBtn, activeTab === t && s.tabBtnOn]}>
              <Text style={[s.tabTx, activeTab === t && s.tabTxOn]}>{t.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.fill}>
          {activeTab === 'perfil' && (
            <ScrollView contentContainerStyle={s.tabPad}>
              <View style={s.profileHead}>
                <View style={[s.bigAvatar, { backgroundColor: '#dc2626' }]}><Text style={s.bigAvatarTx}>{userData.initials}</Text></View>
                <Text style={[s.profileName, { color: tx }]}>{userData.name}</Text>
                {hasMedData
                  ? <Text style={s.medOk}>{userData.bloodType || 'N/D'} | Dados Salvos</Text>
                  : <Text style={[s.medPending, { color: sub }]}>Dados médicos incompletos</Text>
                }
              </View>

              {!hasMedData && (
                <TouchableOpacity style={s.completeCTA} onPress={() => setMedicalModal(true)}>
                  <Text style={s.completeCTATx}>COMPLETAR DADOS MÉDICOS</Text>
                </TouchableOpacity>
              )}

              <View style={[s.hwCard, { backgroundColor: card, borderColor: brd }]}>
                <View style={s.hwCardHead}>
                  <Text style={[s.lbl, { marginBottom: 0, color: sub }]}>HARDWARE</Text>
                  <Text style={[s.lbl, { marginBottom: 0, color: wristbandPaired ? '#16a34a' : '#dc2626' }]}>
                    {wristbandPaired ? 'ONLINE' : 'DESLIGADA'}
                  </Text>
                </View>
                <TouchableOpacity style={[s.pairBtn, wristbandPaired && s.pairBtnOn]}
                  onPress={() => wristbandPaired ? setWristbandModal(true) : startPairing()}>
                  {wristbandPaired ? (
                    <View>
                      <Text style={[s.pairBtnTx, { color: '#15803d' }]}>Pulseira Associada (#SB-119)</Text>
                      <Text style={s.pairBtnSub}>Bateria: 98% | Sinal: Excelente</Text>
                    </View>
                  ) : (
                    <Text style={s.pairBtnTx}>Sincronizar Pulseira (Bluetooth)</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          {activeTab === 'bilhete' && (
            <ScrollView contentContainerStyle={s.tabPad}>
              <View style={[s.ticket, { backgroundColor: card }]}>
                <Text style={s.ticketEvent}>Arraial Técnico</Text>
                <Text style={s.ticketDate}>15 SETEMBRO • 18:00</Text>
                <View style={[s.qrWrap, { backgroundColor: bg }]}><QRCode value="SafeBand-IST-JF" size={160} /></View>
                <View style={[s.ticketDiv, { borderColor: brd }]} />
                <Text style={[s.lbl, { textAlign: 'center' }]}>LOCALIZAÇÃO</Text>
                <Text style={[s.ticketLoc, { color: tx }]}>Alameda do IST</Text>
              </View>
            </ScrollView>
          )}

          {activeTab === 'mapa' && (
            <View style={s.fill}>
              <MapView style={s.fill}
                initialRegion={{ latitude: 38.7368, longitude: -9.1386, latitudeDelta: 0.003, longitudeDelta: 0.003 }}>
                <Marker coordinate={{ latitude: 38.7360506, longitude: -9.1379303 }} title="Equipa Alpha" pinColor="#dc2626" />
                <Marker coordinate={{ latitude: 38.7368, longitude: -9.1386 }} title="Minha Posição" pinColor="#3b82f6" />
              </MapView>
              <View style={[s.legend, { backgroundColor: card }]}>
                <Text style={[s.lbl, { color: tx }]}>LEGENDA</Text>
                <View style={s.legendRow}>
                  <View style={[s.dot, { backgroundColor: '#dc2626' }]} /><Text style={[s.legendTx, { color: sub }]}>Equipa Médica Alpha</Text>
                </View>
                <View style={s.legendRow}>
                  <View style={[s.dot, { backgroundColor: '#3b82f6' }]} /><Text style={[s.legendTx, { color: sub }]}>Minha Posição</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        <TouchableOpacity style={s.sosFAB} onPress={handleSOS} activeOpacity={0.85}>
          <Text style={s.sosFABTx}>SOS</Text>
        </TouchableOpacity>

      </SafeAreaView>

      {/* ══════════════════════════════════════════════
          DRAWER LATERAL
      ══════════════════════════════════════════════ */}
      {drawerOpen && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <TouchableOpacity style={s.drawerOverlay} onPress={closeDrawer} activeOpacity={1} />
          <Animated.View style={[s.drawer, { transform: [{ translateX: drawerX }] }]}>
            <SafeAreaView style={s.fill}>
              <View style={s.drawerProf}>
                <View style={[s.drawerAv, { backgroundColor: '#dc2626' }]}><Text style={s.drawerAvTx}>{userData.initials}</Text></View>
                <View>
                  <Text style={s.drawerName}>{userData.name}</Text>
                  <Text style={s.drawerSub}>Utilizador SafeBand</Text>
                </View>
              </View>

              <TouchableOpacity style={s.drawerItem} onPress={() => { closeDrawer(); setMedicalModal(true); }}>
                <Ionicons name="document-text-outline" size={20} color="#94a3b8" />
                <Text style={s.drawerItemTx}>Dados Médicos</Text>
              </TouchableOpacity>

              <TouchableOpacity style={s.drawerItem}
                onPress={() => { closeDrawer(); wristbandPaired ? setWristbandModal(true) : startPairing(); }}>
                <Ionicons name="link-outline" size={20} color="#94a3b8" />
                <Text style={s.drawerItemTx}>{wristbandPaired ? 'Dados da Pulseira' : 'Ligar Pulseira'}</Text>
                {wristbandPaired && <View style={s.battBadge}><Text style={s.battBadgeTx}>98%</Text></View>}
              </TouchableOpacity>

              <TouchableOpacity style={s.drawerItem} onPress={() => { closeDrawer(); openSettingsModal(); }}>
                <Ionicons name="settings-outline" size={20} color="#94a3b8" />
                <Text style={s.drawerItemTx}>Definições</Text>
              </TouchableOpacity>
            </SafeAreaView>
          </Animated.View>
        </View>
      )}

      {/* ══════════════════════════════════════════════
          MODAIS
      ══════════════════════════════════════════════ */}
      <Modal visible={medicalModal} transparent animationType="fade" onRequestClose={() => setMedicalModal(false)}>
        <View style={s.overlay}>
          <ScrollView contentContainerStyle={{flexGrow: 1, justifyContent: 'center', paddingVertical: 40}} showsVerticalScrollIndicator={false}>
            <View style={[s.mCard, { backgroundColor: card }]}>
              <Text style={[s.mTitle, { color: tx }]}>Editar Ficha Clínica</Text>
              
              <Text style={s.lbl}>TIPO SANGUÍNEO</Text>
              <View style={s.chipGrid}>
                {BLOOD_TYPES.map(bt => (
                  <TouchableOpacity key={bt} onPress={() => setBlood(bt)}
                    style={[s.chip, blood === bt && s.chipActive, { width: '22%' }]}>
                    <Text style={[s.chipTx, blood === bt && { color: '#fff' }]}>{bt}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[s.lbl, { marginTop: 16 }]}>ALERGIAS</Text>
              <View style={s.chipGrid}>
                {COMMON_ALLERGIES.map(a => (
                  <TouchableOpacity key={a} onPress={() => toggleAllergy(a)}
                    style={[s.chip, selectedAllergies.includes(a) && s.chipActive]}>
                    <Text style={[s.chipTx, selectedAllergies.includes(a) && { color: '#fff' }]}>{a}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput style={[s.obInput, {marginBottom: 16}]} value={customAllergy} onChangeText={setCustomAllergy}
                  placeholder="Outras alergias..." placeholderTextColor="#94a3b8" />

              {hasAnyAllergy && (
                <View style={[s.medsContainer, {backgroundColor: darkMode ? '#450a0a' : '#fef2f2'}]}>
                  <Text style={s.lbl}>MEDICAÇÃO</Text>
                  <View style={s.chipGrid}>
                    {suggestedMeds.map(m => (
                      <TouchableOpacity key={m} onPress={() => toggleMed(m)}
                        style={[s.chip, { borderColor: '#fca5a5' }, selectedMeds.includes(m) && s.chipActive]}>
                        <Text style={[s.chipTx, selectedMeds.includes(m) && { color: '#fff' }]}>{m}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput style={s.obInput} value={customMed} onChangeText={setCustomMed}
                    placeholder="Outros medicamentos..." placeholderTextColor="#94a3b8" />
                </View>
              )}
              
              <TouchableOpacity style={s.btnRed} onPress={saveMedical}>
                <Text style={s.btnRedTx}>GUARDAR ALTERAÇÕES</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.mCancel} onPress={() => setMedicalModal(false)}>
                <Text style={s.mCancelTx}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={nfcModal} transparent animationType="fade">
        <View style={[s.overlay, { backgroundColor: 'rgba(15,23,42,0.95)' }]}>
          <View style={{ alignItems: 'center', paddingHorizontal: 32 }}>
            <View style={[s.nfcRing, { backgroundColor: '#3b82f6' }]}><Ionicons name="bluetooth" size={44} color="white" /></View>
            <Text style={s.nfcTitle}>A PROCURAR...</Text>
            <Text style={s.nfcSub}>Certifica-te que carregaste no botão de emparelhamento da pulseira.</Text>
            <TouchableOpacity onPress={() => setNfcModal(false)} style={{ marginTop: 32 }}><Text style={s.mCancelTx}>Cancelar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={wristbandModal} transparent animationType="slide" onRequestClose={() => setWristbandModal(false)}>
        <View style={s.sheetOverlay}>
          <View style={[s.sheet, { backgroundColor: card }]}>
            <View style={s.sheetHandle} />
            <Text style={[s.mTitle, { color: tx }]}>A minha SafeBand</Text>
            <View style={[s.battCard, { backgroundColor: bg }]}>
              <View style={s.battRow}><Text style={[s.lbl, { marginBottom: 0 }]}>BATERIA</Text><Text style={s.battPct}>98%</Text></View>
              <View style={s.battBar}><View style={[s.battFill, { width: '98%' }]} /></View>
            </View>
            <TouchableOpacity style={s.btnDark} onPress={() => setWristbandModal(false)}><Text style={s.btnDarkTx}>Fechar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={settingsModal} transparent animationType="fade" onRequestClose={() => setSettingsModal(false)}>
        <View style={s.overlay}>
          <View style={[s.mCard, { backgroundColor: card }]}>
            <Text style={[s.mTitle, { color: tx }]}>Definições</Text>
            <Text style={s.lbl}>NOME DE PERFIL</Text>
            <TextInput style={[s.obInput, { marginBottom: 20 }]} value={editName} onChangeText={setEditName} placeholderTextColor="#94a3b8" />
            <View style={s.settingsRow}>
              <Text style={[{ fontWeight: '700', fontSize: 14 }, { color: tx }]}>Modo Escuro</Text>
              <Switch value={darkMode} onValueChange={setDarkMode} trackColor={{ true: '#3b82f6', false: '#e2e8f0' }} thumbColor="white" />
            </View>
            <TouchableOpacity style={s.btnDark} onPress={saveSettings}><Text style={s.btnDarkTx}>SALVAR ALTERAÇÕES</Text></TouchableOpacity>
            <TouchableOpacity style={s.mCancel} onPress={() => setSettingsModal(false)}><Text style={s.mCancelTx}>Fechar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={noWristbandModal} transparent animationType="fade" onRequestClose={() => setNoWristbandModal(false)}>
        <View style={s.overlay}>
          <View style={[s.mCard, { backgroundColor: card }]}>
            <View style={s.warnIcon}><Ionicons name="warning" size={36} color="#d97706" /></View>
            <Text style={[s.mTitle, { color: tx, textAlign: 'center' }]}>Pulseira Não Conectada!</Text>
            <Text style={[s.obSub, { textAlign: 'center', marginBottom: 24 }]}>O pedido utilizará o <Text style={{ fontWeight: '900' }}>GPS do telemóvel</Text>.</Text>
            <TouchableOpacity style={[s.btnRed, { backgroundColor: '#f59e0b', shadowColor: '#f59e0b' }]}
              onPress={() => { setNoWristbandModal(false); setSosInfo(''); setSosModal(true); }}>
              <Text style={s.btnRedTx}>COMPREENDI, PEDIR AJUDA</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.mCancel} onPress={() => setNoWristbandModal(false)}><Text style={s.mCancelTx}>Cancelar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={sosModal} transparent animationType="slide" onRequestClose={() => setSosModal(false)}>
        <View style={s.sheetOverlay}>
          <View style={[s.sheet, { backgroundColor: card }]}>
            <View style={s.sheetHandle} />
            <Text style={s.sosTitle}>Pedir Ajuda (SOS)</Text>
            <Text style={[s.obSub, { marginBottom: 16 }]}>As equipas médicas vão receber a tua posição e ficha clínica.</Text>
            <View style={s.sosInfoBox}>
              <Text style={s.sosInfoLbl}>INFORMAÇÕES ADICIONAIS</Text>
              <TextInput style={s.sosInfoInput} value={sosInfo} onChangeText={setSosInfo} placeholder="Ex: Queda no relvado..." placeholderTextColor="#fca5a5" />
            </View>
            <TouchableOpacity style={[s.btnRed, { backgroundColor: '#2563eb', shadowColor: '#2563eb' }]} onPress={dispatchSOS}>
              <Text style={s.btnRedTx}>CONFIRMAR PEDIDO</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.mCancel} onPress={() => setSosModal(false)}><Text style={[s.mCancelTx, { color: '#dc2626' }]}>Cancelar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={sosSuccessModal} transparent animationType="fade" onRequestClose={() => setSosSuccessModal(false)}>
        <View style={[s.overlay, { backgroundColor: 'rgba(0,0,0,0.85)' }]}>
          <View style={[s.mCard, { backgroundColor: card }]}>
            <View style={s.successIcon}><Ionicons name="checkmark" size={52} color="#16a34a" /></View>
            <Text style={[s.mTitle, { color: tx, textAlign: 'center', fontSize: 26 }]}>SOS Enviado!</Text>
            <Text style={[s.obSub, { textAlign: 'center' }]}>Mantém a calma.</Text>
            <Text style={s.sosSuccessTx}>A equipa médica{'\n'}está a caminho!</Text>
            <TouchableOpacity style={s.btnDark} onPress={() => setSosSuccessModal(false)}><Text style={s.btnDarkTx}>ENTENDIDO</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  loginWrap: { flexGrow: 1, justifyContent: 'center', padding: 32 },
  loginLogo: { width: 80, height: 80, backgroundColor: '#dc2626', borderRadius: 22, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 24, shadowColor: '#dc2626', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.35, shadowRadius: 16, elevation: 8 },
  loginTitle: { fontSize: 32, fontWeight: '900', color: '#0f172a', textAlign: 'center', marginBottom: 8, lineHeight: 40 },
  loginSub: { fontSize: 14, color: '#64748b', textAlign: 'center', marginBottom: 32 },
  forgotPw: { color: '#dc2626', fontSize: 12, fontWeight: '700', textAlign: 'right', marginBottom: 32 },
  loginFt: { textAlign: 'center', color: '#94a3b8', fontSize: 12, fontWeight: '700', marginTop: 24 },
  input: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, padding: 16, fontSize: 14, fontWeight: '600', color: '#0f172a' },
  obInput: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  progTrack: { height: 10, backgroundColor: '#f1f5f9', marginHorizontal: 24, borderRadius: 99, overflow: 'hidden', marginTop: 8 },
  progFill: { height: '100%', backgroundColor: '#dc2626', borderRadius: 99 },
  obWrap: { flexGrow: 1, padding: 32, paddingTop: 20 },
  obTitle: { fontSize: 32, fontWeight: '900', color: '#0f172a', lineHeight: 40, marginTop: 16, marginBottom: 8 },
  obSub: { fontSize: 14, color: '#64748b', lineHeight: 22, marginBottom: 20 },
  healthIcon: { width: 80, height: 80, backgroundColor: '#eff6ff', borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  lbl: { fontSize: 10, fontWeight: '700', color: '#94a3b8', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: '#dc2626', borderColor: '#dc2626' },
  chipTx: { fontWeight: '800', fontSize: 13, color: '#475569' },
  medsContainer: { marginTop: 16, padding: 16, backgroundColor: '#fef2f2', borderRadius: 16, borderWidth: 1, borderColor: '#fecaca' },
  btnRed: { backgroundColor: '#dc2626', borderRadius: 16, padding: 18, alignItems: 'center', marginTop: 16, shadowColor: '#dc2626', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 6 },
  btnRedTx: { color: 'white', fontWeight: '900', letterSpacing: 2, fontSize: 13 },
  btnDark: { backgroundColor: '#0f172a', borderRadius: 16, padding: 17, alignItems: 'center', marginTop: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 6 },
  btnDarkTx: { color: 'white', fontWeight: '900', letterSpacing: 1.5, fontSize: 13 },
  btnGhost: { backgroundColor: '#f1f5f9', borderRadius: 16, padding: 17, alignItems: 'center', marginTop: 10 },
  btnGhostTx: { color: '#64748b', fontWeight: '700', fontSize: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1 },
  headerBtn: { padding: 8, marginLeft: -8 },
  headerTitle: { fontSize: 18, fontWeight: '900', letterSpacing: -0.5 },
  headerAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerAvatarTx: { color: 'white', fontWeight: '800', fontSize: 14 },
  tabBar: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, gap: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 99, alignItems: 'center', backgroundColor: '#f8fafc' },
  tabBtnOn: { backgroundColor: '#dc2626', shadowColor: '#dc2626', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  tabTx: { fontSize: 10, fontWeight: '900', color: '#94a3b8' },
  tabTxOn: { color: 'white' },
  tabPad: { padding: 24, paddingBottom: 120 },
  profileHead: { alignItems: 'center', marginBottom: 24 },
  bigAvatar: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', marginBottom: 14, borderWidth: 4, borderColor: 'white', shadowColor: '#dc2626', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 10 },
  bigAvatarTx: { color: 'white', fontWeight: '900', fontSize: 36 },
  profileName: { fontSize: 24, fontWeight: '900', textAlign: 'center' },
  medPending: { fontSize: 13, fontStyle: 'italic', marginTop: 4 },
  medOk: { fontSize: 13, fontWeight: '700', color: '#16a34a', marginTop: 4 },
  completeCTA: { backgroundColor: '#dc2626', borderRadius: 16, padding: 18, alignItems: 'center', marginBottom: 20, shadowColor: '#dc2626', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  completeCTATx: { color: 'white', fontWeight: '900', letterSpacing: 1.5, fontSize: 11 },
  hwCard: { borderRadius: 20, padding: 20, borderWidth: 1 },
  hwCardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  pairBtn: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 14, padding: 16, alignItems: 'center' },
  pairBtnOn: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  pairBtnTx: { fontWeight: '700', fontSize: 14, color: '#334155' },
  pairBtnSub: { fontSize: 11, color: '#64748b', marginTop: 4 },
  ticket: { borderRadius: 24, padding: 32, borderWidth: 2, borderColor: '#e2e8f0', borderStyle: 'dashed', alignItems: 'center' },
  ticketEvent: { fontSize: 22, fontWeight: '900', color: '#dc2626', fontStyle: 'italic', textTransform: 'uppercase', marginBottom: 4 },
  ticketDate: { fontSize: 11, color: '#64748b', fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 24 },
  qrWrap: { padding: 20, borderRadius: 20, marginBottom: 24 },
  ticketDiv: { height: 1, borderTopWidth: 1, width: '100%', marginBottom: 16 },
  ticketLoc: { fontWeight: '700', fontSize: 16 },
  legend: { position: 'absolute', bottom: 20, left: 16, right: 16, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 4 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  legendTx: { fontSize: 12, fontWeight: '700' },
  sosFAB: { position: 'absolute', bottom: 36, right: 24, width: 64, height: 64, borderRadius: 32, backgroundColor: '#dc2626', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: 'white', shadowColor: '#dc2626', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.7, shadowRadius: 24, elevation: 12 },
  sosFABTx: { color: 'white', fontWeight: '900', fontSize: 16 },
  drawerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  drawer: { position: 'absolute', top: 0, left: 0, bottom: 0, width: W * 0.8, backgroundColor: '#0f172a', padding: 28, paddingTop: 60, shadowColor: '#000', shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 20 },
  drawerProf: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 28, paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  drawerAv: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  drawerAvTx: { color: 'white', fontWeight: '700', fontSize: 18 },
  drawerName: { color: 'white', fontWeight: '700', fontSize: 16 },
  drawerSub: { color: '#64748b', fontSize: 12 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  drawerItemTx: { color: '#cbd5e1', fontWeight: '600', fontSize: 15 },
  battBadge: { marginLeft: 'auto', backgroundColor: 'rgba(34,197,94,0.2)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  battBadgeTx: { color: '#4ade80', fontSize: 11, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  mCard: { width: '100%', borderRadius: 28, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.25, shadowRadius: 32, elevation: 16 },
  mTitle: { fontSize: 20, fontWeight: '900', marginBottom: 20 },
  mCancel: { alignItems: 'center', paddingVertical: 12 },
  mCancelTx: { color: '#94a3b8', fontWeight: '700', fontSize: 14 },
  nfcRing: { width: 96, height: 96, backgroundColor: '#2563eb', borderRadius: 48, alignItems: 'center', justifyContent: 'center', marginBottom: 20, shadowColor: '#2563eb', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 24, elevation: 10 },
  nfcTitle: { color: 'white', fontWeight: '900', fontSize: 20, letterSpacing: 2, marginBottom: 8 },
  nfcSub: { color: '#93c5fd', fontSize: 13, textAlign: 'center' },
  sheetOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 44 },
  sheetHandle: { width: 48, height: 6, backgroundColor: '#cbd5e1', borderRadius: 99, alignSelf: 'center', marginBottom: 22 },
  battCard: { borderRadius: 14, padding: 16, marginBottom: 20 },
  battRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  battPct: { color: '#16a34a', fontWeight: '900', fontSize: 16 },
  battBar: { height: 8, backgroundColor: '#e2e8f0', borderRadius: 99, overflow: 'hidden' },
  battFill: { height: '100%', backgroundColor: '#22c55e', borderRadius: 99 },
  settingsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  warnIcon: { width: 80, height: 80, backgroundColor: '#fef9c3', borderRadius: 40, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 16, borderWidth: 4, borderColor: '#fef08a' },
  successIcon: { width: 96, height: 96, backgroundColor: '#dcfce7', borderRadius: 48, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 20, borderWidth: 4, borderColor: '#bbf7d0' },
  sosTitle: { fontSize: 24, fontWeight: '700', color: '#dc2626', marginBottom: 8 },
  sosInfoBox: { backgroundColor: '#fef2f2', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#fecaca' },
  sosInfoLbl: { fontSize: 10, fontWeight: '700', color: '#991b1b', letterSpacing: 2, marginBottom: 8 },
  sosInfoInput: { borderBottomWidth: 1.5, borderBottomColor: '#fca5a5', paddingVertical: 8, fontSize: 14, color: '#0f172a' },
  sosSuccessTx: { fontSize: 20, fontWeight: '900', color: '#dc2626', textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1, lineHeight: 28, marginVertical: 16 },
});