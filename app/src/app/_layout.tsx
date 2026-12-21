// Signed out: the sign-in screen. Signed in: the app.
import type { Session } from '@supabase/supabase-js';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { SignIn } from '@/components/sign-in';
import { supabase } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session !== undefined) SplashScreen.hideAsync();
  }, [session]);

  if (session === undefined) return null;
  return (
    <>
      <StatusBar style="dark" />
      {session ? (
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="scan-card" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="card/[id]" />
          <Stack.Screen name="my-card/[id]" />
          <Stack.Screen name="add-card" options={{ presentation: 'modal' }} />
          <Stack.Screen name="card-3d" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        </Stack>
      ) : <SignIn />}
    </>
  );
}
