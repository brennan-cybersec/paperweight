// Email and password sign-in. New sign-ups are turned off in Supabase (step 3), so there is no
// "Create account" here any more: this app has one account, mine.
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { supabase } from '@/lib/supabase';
import { color, radius, space, type } from '@/theme';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn() {
    if (!email || !password) return Alert.alert('Enter your email and a password.');
    setBusy(true);
    const res = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (res.error) Alert.alert("Couldn't sign in", res.error.message);
  }

  return (
    <SafeAreaView style={s.wrap}>
      <View style={s.mark}><Icon name="viewfinder" size={30} tint={color.onAccent} weight="semibold" /></View>
      <Text style={type.largeTitle}>Paperweight</Text>
      <Text style={[type.callout, s.tagline]}>Your basketball and football cards.</Text>
      <TextInput style={s.input} placeholder="Email" placeholderTextColor={color.textMuted} autoCapitalize="none"
        autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.input} placeholder="Password" placeholderTextColor={color.textMuted} secureTextEntry
        autoComplete="password" value={password} onChangeText={setPassword} onSubmitEditing={signIn} returnKeyType="go" />
      <View style={s.button}><Button title="Sign in" onPress={signIn} busy={busy} /></View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: space.xl, justifyContent: 'center', gap: space.md, backgroundColor: color.bg },
  mark: { width: 60, height: 60, borderRadius: 30, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  tagline: { marginTop: -space.xs, marginBottom: space.lg },
  input: { backgroundColor: color.tile, borderRadius: radius.md, paddingHorizontal: space.lg, height: 52, fontSize: 17, color: color.text },
  button: { marginTop: space.sm },
});
