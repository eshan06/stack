/** Test and share link: stack://lookup/<barcode> looks the code up as if it had been scanned. */
import { Redirect, useLocalSearchParams } from 'expo-router';

export default function LookupLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={{ pathname: '/', params: { code } }} />;
}
