// Email and password sign-in. "Create account" is for the first time only.
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(kind: 'in' | 'up') {
    if (!email || !password) return Alert.alert('Enter your email and a password.');
    setBusy(true);
    const res = kind === 'in'
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (res.error) return Alert.alert(res.error.message);
    if (kind === 'up' && !res.data.session) Alert.alert('Check your email', 'Tap the link Supabase sent you, then come back and sign in.');
  }

  return (
    <SafeAreaView style={s.wrap}>
      <Text style={s.title}>Paperweight</Text>
      <TextInput style={s.input} placeholder="Email" autoCapitalize="none" autoComplete="email"
        keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.input} placeholder="Password" secureTextEntry autoComplete="password"
        value={password} onChangeText={setPassword} />
      {busy ? <ActivityIndicator style={{ marginTop: 16 }} /> : (
        <View style={{ gap: 10, marginTop: 8 }}>
          <Pressable style={s.button} onPress={() => run('in')}><Text style={s.buttonText}>Sign in</Text></Pressable>
          <Pressable onPress={() => run('up')}><Text style={s.link}>First time? Create account</Text></Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 12, backgroundColor: '#fff' },
  title: { fontSize: 32, fontWeight: '700', marginBottom: 16 },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 14, fontSize: 17 },
  button: { backgroundColor: '#111', borderRadius: 10, padding: 15, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  link: { textAlign: 'center', color: '#555', padding: 8 },
});
