import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

// Haptics and the "clink" sound. Both follow the user's settings.
// The clink respects the silent switch (playsInSilentMode: false).
let settings = { sound: true, haptics: true };
let player: AudioPlayer | null = null;
let modeSet = false;

export function setFeelSettings(next: { sound: boolean; haptics: boolean }) {
  settings = next;
}

export function tapHaptic() {
  if (settings.haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function selectHaptic() {
  if (settings.haptics) Haptics.selectionAsync().catch(() => {});
}

export function successHaptic() {
  if (settings.haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function warnHaptic() {
  if (settings.haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

export async function clink() {
  if (!settings.sound) return;
  try {
    if (!modeSet) {
      await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
      modeSet = true;
    }
    if (!player) player = createAudioPlayer(require('../../assets/sounds/clink.wav'));
    await player.seekTo(0);
    player.play();
  } catch {
    // Sound is a nice-to-have. Never block the add.
  }
}

/** Light haptic plus clink: used when a bottle is added. */
export function bottleAddedFeel() {
  tapHaptic();
  void clink();
}
