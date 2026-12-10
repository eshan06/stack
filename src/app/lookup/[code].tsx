/**
 * Test and share link: stack://lookup/<barcode> looks the code up as if it had been scanned;
 * stack://lookup/<barcode>?mode=supplement looks it up as a supplement.
 * The app rewrites these links before routing (+native-intent.tsx), so this route is a fallback.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Redirect } from '../../ui/nav';

export default function LookupLink() {
  const { code, mode } = useLocalSearchParams<{ code: string; mode?: string }>();
  const [at] = useState(() => String(Date.now()));
  return <Redirect href={{ pathname: '/scan', params: mode === 'supplement' ? { code, mode, at } : { code, at } }} />;
}
