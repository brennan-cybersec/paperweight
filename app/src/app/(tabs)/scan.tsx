// The Scan tab's button opens the full-screen scanner (scan-card.tsx) instead of this tab.
// This file only exists because the tab bar needs a route for it; reaching it opens the scanner.
import { Redirect } from 'expo-router';

export default function ScanTab() {
  return <Redirect href="/scan-card" />;
}
