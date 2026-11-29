import { Redirect } from 'expo-router';

/** The achievement log lives in the CV tab now (like the website's CV section); old links land there. */
export default function LogRedirect() {
  return <Redirect href="/cv/log" />;
}
