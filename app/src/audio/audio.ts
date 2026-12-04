// BGM (looping, one track at a time) and sound effects, played from downloaded files.
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { resolveAsset } from '../assets/localAssets';

let bgm: AudioPlayer | null = null;
let bgmKey: string | null = null;
let se: AudioPlayer | null = null;
let configured = false;

async function configure() {
  if (configured) return;
  configured = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
  } catch {
    // older/newer API shapes — audio still plays without it
  }
}

export function playBgm(key: string | null, volume: number) {
  configure();
  if (key === bgmKey) {
    if (bgm) bgm.volume = volume;
    return;
  }
  bgmKey = key;
  const uri = resolveAsset('bgm', key);
  if (!uri) {
    bgm?.pause();
    return;
  }
  if (!bgm) bgm = createAudioPlayer({ uri });
  else bgm.replace({ uri });
  bgm.loop = true;
  bgm.volume = volume;
  bgm.play();
}

export function setBgmVolume(volume: number) {
  if (bgm) bgm.volume = volume;
}

export function stopBgm() {
  bgmKey = null;
  bgm?.pause();
}

export function playSe(key: string, volume: number) {
  configure();
  const uri = resolveAsset('se', key);
  if (!uri || volume <= 0) return;
  if (!se) se = createAudioPlayer({ uri });
  else se.replace({ uri });
  se.volume = volume;
  se.seekTo(0).catch(() => {});
  se.play();
}
