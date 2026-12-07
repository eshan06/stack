/**
 * Test and share link: stack://lookup/<barcode> looks the code up as if it had been scanned;
 * stack://lookup/<barcode>?mode=supplement looks it up as a supplement.
 */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function LookupLink() {
  const { code, mode } = useLocalSearchParams<{ code: string; mode?: string }>();
  return <Redirect href={{ pathname: '/', params: mode === 'supplement' ? { code, mode } : { code } }} />;
}
