// Profile: who's signed in, sign out, and the developer check for the read-card backend function.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ListRow } from '@/components/ui/list-row';
import { ScreenTitle } from '@/components/ui/screen-title';
import { supabase } from '@/lib/supabase';
import { color, space, type } from '@/theme';

export default function ProfileScreen() {
  const [email, setEmail] = useState('');
  const [check, setCheck] = useState('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
  }, []);

  // replays a saved step 2 answer through read-card: free, and logged in api_calls
  async function checkReadCard() {
    setCheck('Checking…');
    const { data, error: e } = await supabase.functions.invoke('read-card', { body: { replay: '02' } });
    if (e) return setCheck(`read-card failed: ${e.message}`);
    const r = data.read;
    const logged = data.logged ? 'logged in api_calls' : `NOT logged: ${(data.log_errors ?? []).join('; ')}`;
    setCheck(`read-card works: ${r.player}, ${r.year} ${r.set} #${r.card_number} (${r.confidence}, replayed, $0, ${logged})`);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={['top']}>
      <ScreenTitle>Profile</ScreenTitle>
      <ScrollView contentContainerStyle={s.body}>
        <View style={s.account}>
          <View style={s.avatar}><Text style={s.initial}>{(email[0] ?? '?').toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={type.headline} numberOfLines={1}>{email || 'Signed in'}</Text>
            <Text style={type.caption}>Signed in</Text>
          </View>
        </View>

        <Text style={[type.section, s.heading]}>Developer</Text>
        <ListRow icon="hammer" title="Check read-card" subtitle="Replays a saved scan. Free, logged in api_calls." onPress={checkReadCard} />
        {!!check && <Text style={[type.caption, s.check]}>{check}</Text>}

        <View style={s.divider} />
        <ListRow icon="rectangle.portrait.and.arrow.right" title="Sign out" destructive onPress={() => supabase.auth.signOut()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.tile, borderRadius: 14, padding: space.lg },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  initial: { color: color.onInk, fontSize: 20, fontWeight: '800' },
  heading: { marginTop: space.xl, marginBottom: space.xs },
  check: { marginLeft: 48, marginBottom: space.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginVertical: space.sm },
});
