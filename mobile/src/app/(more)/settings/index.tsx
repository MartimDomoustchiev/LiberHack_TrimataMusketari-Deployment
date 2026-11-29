import { Redirect } from 'expo-router';

/** Settings are the Profile tab now; old links land there. */
export default function SettingsRedirect() {
  return <Redirect href="/profile" />;
}
