import { useCallback } from 'react';
import {
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { File, Paths } from 'expo-file-system';

import { apiPostBinary, apiPostMultipart } from '@/api/client';

let audioModeReady: Promise<void> | null = null;
function ensureAudioMode(): Promise<void> {
  if (!audioModeReady) {
    audioModeReady = setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
  }
  return audioModeReady;
}

export type TranscribeResult = { transcript: string; language: string };

// POST /api/ai/voice/transcribe (multipart) — Azure STT → OpenAI Whisper
// fallback server-side, same endpoint aib_v2's own voice UI used before its
// 2026-07-06 removal pass. No backend change needed.
export function transcribeAudio(fileUri: string): Promise<TranscribeResult> {
  const formData = new FormData();
  // React Native's fetch/FormData accepts this {uri, name, type} shape
  // directly — it isn't a real Blob, but RN's FormData polyfill knows how
  // to read a local file URI from it.
  formData.append('file', { uri: fileUri, name: 'recording.m4a', type: 'audio/m4a' } as unknown as Blob);
  return apiPostMultipart<TranscribeResult>('/api/ai/voice/transcribe', formData);
}

// POST /api/ai/tts — Botnoi → Azure → OpenAI fallback chain, respects the
// tenant's configured AI Waitress voice/gender (Settings → AI). Writes the
// returned MP3 to a cache file since expo-audio's player wants a uri, not
// raw bytes.
export async function speak(text: string, gender?: 'male' | 'female'): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;
  const bytes = await apiPostBinary('/api/ai/tts', { text: trimmed, gender });
  const file = new File(Paths.cache, `tts-${Date.now()}.mp3`);
  file.create();
  file.write(new Uint8Array(bytes));
  const player = createAudioPlayer({ uri: file.uri });
  player.play();
}

// Tap-to-talk recorder — request permission fresh each call (a no-op prompt
// once already granted, so no real UX cost) rather than caching a stale
// granted/denied flag across the component's lifetime.
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const start = useCallback(async () => {
    const status = await requestRecordingPermissionsAsync();
    if (!status.granted) throw new Error('ไม่ได้รับสิทธิ์ใช้ไมโครโฟน');
    await ensureAudioMode();
    await recorder.prepareToRecordAsync();
    recorder.record();
  }, [recorder]);

  const stopAndTranscribe = useCallback(async (): Promise<string> => {
    await recorder.stop();
    const uri = recorder.uri;
    if (!uri) throw new Error('ไม่มีไฟล์เสียงที่บันทึกไว้');
    const result = await transcribeAudio(uri);
    return result.transcript;
  }, [recorder]);

  return { start, stopAndTranscribe };
}
