/**
 * End-to-end sessions in development builds.
 *
 * The Maestro flows launch the app with the launch argument `-stackE2E 1` (`.maestro`, every
 * `launchApp`). In a development build, the first warning of a session makes React Native's
 * LogBox show a notification over the bottom of the screen, and a flow's tap there opens the
 * debugger instead of the button under it. For those sessions only, LogBox notifications are
 * turned off; warnings still print to the Metro console. Ordinary development sessions keep the
 * notifications, and release builds never call this.
 */
export const END_TO_END_ARGUMENT = 'stackE2E';

type LogBoxLike = { ignoreAllLogs: (value?: boolean) => void };

/** Returns whether this is an end-to-end session; if it is, turns LogBox notifications off. */
export function quietLogBoxForEndToEnd(dev: boolean, readArgument: (key: string) => unknown, logBox: LogBoxLike): boolean {
  if (!dev) return false;
  if (String(readArgument(END_TO_END_ARGUMENT) ?? '') !== '1') return false;
  logBox.ignoreAllLogs(true);
  return true;
}
