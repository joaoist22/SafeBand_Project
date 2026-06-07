import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';

// ATENÇÃO: Substitui pelo teu IP do Windows (ipconfig)
const BACKEND_URL = 'http://194.210.230.233:3000'; 

export default function App() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);

  const handleRegister = async () => {
    if (!name || !email || !password) {
      Alert.alert('Erro', 'Por favor, preenche todos os campos.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${BACKEND_URL}/api/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, email, password }),
      });

      if (response.ok) {
        const data = await response.json();
        Alert.alert('Sucesso!', `Bem-vindo à SafeBand, ${data.name}!`);
        setIsRegistered(true);
      } else {
        Alert.alert('Erro', 'Não foi possível registar. Tenta novamente.');
      }
    } catch (error) {
      Alert.alert('Erro de Ligação', 'Não foi possível contactar o servidor.');
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  // Se já registou, mostra um ecrã de sucesso (mais tarde será o Mapa/Perfil)
  if (isRegistered) {
    return (
      <View style={styles.container}>
        <View style={styles.successCircle}>
          <Text style={styles.successIcon}>✓</Text>
        </View>
        <Text style={styles.title}>Tudo Pronto!</Text>
        <Text style={styles.subtitle}>O teu perfil clínico está guardado na nuvem.</Text>
      </View>
    );
  }

  // Ecrã de Registo
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Bem-vindo à{"\n"}<Text style={styles.brand}>SafeBand</Text></Text>
      <Text style={styles.subtitle}>A tua segurança a um toque de distância.</Text>

      <View style={styles.form}>
        <TextInput
          style={styles.input}
          placeholder="Nome Completo"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
        />
        <TextInput
          style={styles.input}
          placeholder="E-mail do IST"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextInput
          style={styles.input}
          placeholder="Palavra-passe"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity 
          style={styles.button} 
          onPress={handleRegister}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>CRIAR CONTA</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    justifyContent: 'center',
    padding: 30,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 8,
    textAlign: 'center',
  },
  brand: {
    color: '#dc2626', // red-600 do Tailwind
  },
  subtitle: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 40,
    fontWeight: '600',
  },
  form: {
    gap: 16, // Espaçamento entre os inputs
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    fontWeight: '600',
    color: '#334155',
  },
  button: {
    backgroundColor: '#0f172a',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5, // Sombra para Android
  },
  buttonText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 1,
  },
  successCircle: {
    width: 80,
    height: 80,
    backgroundColor: '#dcfce7',
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },
  successIcon: {
    fontSize: 40,
    color: '#16a34a',
    fontWeight: 'bold',
  }
});