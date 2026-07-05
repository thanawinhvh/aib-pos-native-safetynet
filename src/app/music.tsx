import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { MusicNoteIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import {
  cleanStyle,
  createMusicSong,
  GENERATION_POLL_INTERVAL_MS,
  GENERATION_POLL_TIMEOUT_MS,
  GENERATION_PROGRESS_MS,
  getMusicCredits,
  getMusicHistory,
  MUSIC_MOODS,
  MUSIC_STYLES,
  MusicCredits,
  MusicHistoryItem,
  museGenLogout,
  resolveMusicUrl,
  useMuseGenSession,
} from '@/data/music';

type Mode = 'song' | 'jingle' | 'ad';

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function PlayIcon({ size = 16, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 4.5L19 12L6 19.5V4.5Z" fill={color} />
    </Svg>
  );
}

const MODES: Mode[] = ['song', 'jingle', 'ad'];

type FormState = {
  idea: string;
  title: string;
  style: string;
  mood: string;
  lyrics: string;
  instrumental: boolean;
  shopName: string;
  shopSells: string;
  slogan: string;
  promo: string;
  promoPeriod: string;
  cta: string;
};

const EMPTY_FORM: FormState = {
  idea: '', title: '', style: MUSIC_STYLES[0], mood: MUSIC_MOODS[0], lyrics: '',
  instrumental: false, shopName: '', shopSells: '', slogan: '', promo: '', promoPeriod: '', cta: '',
};

// Composes the freeform prompt aib_v2's generation endpoint expects from
// the guided jingle/ad fields — the API contract itself is just
// idea+lyrics either way, only the client-side prompt engineering differs
// per mode (mirrors aib_v2's composeIdea()/composeLyrics()).
function composeIdea(mode: Mode, form: FormState): string {
  if (mode === 'song') return form.idea.trim();
  if (mode === 'jingle') {
    return `Jingle 8 seconds for a shop called "${form.shopName}"${form.shopSells ? `, which sells ${form.shopSells}` : ''}.`;
  }
  return `30-second radio ad for "${form.shopName}"${form.shopSells ? `, which sells ${form.shopSells}` : ''}. Promotion: ${form.promo}.${form.promoPeriod ? ` Valid ${form.promoPeriod}.` : ''}${form.cta ? ` Call to action: ${form.cta}.` : ''}`;
}

function composeLyrics(mode: Mode, form: FormState): string {
  if (mode === 'song') return form.lyrics.trim();
  if (mode === 'jingle') return form.slogan.trim();
  return '';
}

export default function MusicScreen() {
  const { t } = useTranslation();
  const session = useMuseGenSession();

  const [mode, setMode] = useState<Mode>('song');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [credits, setCredits] = useState<MusicCredits | null>(null);
  const [history, setHistory] = useState<MusicHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);
  const baselineKeysRef = useRef<Set<string>>(new Set());
  const pollTimersRef = useRef<{ progress?: ReturnType<typeof setInterval>; poll?: ReturnType<typeof setInterval>; timeout?: ReturnType<typeof setTimeout> }>({});

  const loadCredits = useCallback(async () => {
    try {
      setCredits(await getMusicCredits());
    } catch {
      // Credits are advisory display only — a failed fetch shouldn't block
      // the rest of the screen, the server still enforces the real gate.
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setHistory(await getMusicHistory({ limit: 30 }));
    } catch {
      // leave existing history in place on a refresh failure
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    loadCredits();
    loadHistory();
  }, [session, loadCredits, loadHistory]);

  useEffect(() => {
    return () => {
      clearInterval(pollTimersRef.current.progress);
      clearInterval(pollTimersRef.current.poll);
      clearTimeout(pollTimersRef.current.timeout);
    };
  }, []);

  const setField = (key: keyof FormState) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const historyKey = (item: MusicHistoryItem) => `${item.title}__${item.created_at}`;

  const stopGeneration = () => {
    clearInterval(pollTimersRef.current.progress);
    clearInterval(pollTimersRef.current.poll);
    clearTimeout(pollTimersRef.current.timeout);
    setGenerating(false);
  };

  const handleGenerate = async () => {
    const idea = composeIdea(mode, form);
    if (!idea) {
      Alert.alert(t('alerts.errorTitle'), t('music.ideaRequired'));
      return;
    }
    if (mode !== 'song' && !form.shopName.trim()) {
      Alert.alert(t('alerts.errorTitle'), t('music.shopNameRequired'));
      return;
    }

    setGenError(null);
    setGenerating(true);
    setProgress(0);
    baselineKeysRef.current = new Set(history.map(historyKey));

    // Fake linear progress to 90% over GENERATION_PROGRESS_MS — the server
    // gives no real percentage, this is purely a "something is happening"
    // indicator, matching aib_v2's own approach.
    const startedAt = Date.now();
    pollTimersRef.current.progress = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setProgress(Math.min(0.9, elapsed / GENERATION_PROGRESS_MS));
    }, 500);

    try {
      const result = await createMusicSong({
        idea,
        title: form.title.trim() || undefined,
        style: form.style,
        mood: form.mood,
        lyrics: composeLyrics(mode, form),
        instrumental: mode === 'song' ? form.instrumental : true,
      });

      if (result.audio_url) {
        // Rare fast path — MuseGen answered inside the 25s create-call
        // window (Suno usually takes 2-5 minutes, see data/music.ts).
        clearInterval(pollTimersRef.current.progress);
        setProgress(1);
        await loadHistory();
        await loadCredits();
        stopGeneration();
        return;
      }

      // Common path: queued. Poll history for a new row with audio_url
      // that wasn't in the pre-submit baseline (no reliable job-id/webhook
      // to match against — see data/music.ts's comment on this).
      pollTimersRef.current.poll = setInterval(async () => {
        try {
          const latest = await getMusicHistory({ limit: 30 });
          const found = latest.find(
            (item) => item.audio_url && !baselineKeysRef.current.has(historyKey(item))
          );
          if (found) {
            setHistory(latest);
            setProgress(1);
            loadCredits();
            stopGeneration();
          }
        } catch {
          // transient poll failure — keep trying until the timeout below
        }
      }, GENERATION_POLL_INTERVAL_MS);

      pollTimersRef.current.timeout = setTimeout(() => {
        setGenError(t('music.generationTimeout'));
        stopGeneration();
      }, GENERATION_POLL_TIMEOUT_MS);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : t('music.generationFailed'));
      stopGeneration();
    }
  };

  const handlePlay = (url: string) => {
    // Placeholder playback: opens the audio URL via the system browser /
    // media player. Swap for expo-audio's useAudioPlayer once that
    // dependency is actually installed (this sandbox has no network
    // access to fetch it) — see AI_MUSIC_BUILD_SPEC.md.
    Linking.openURL(resolveMusicUrl(url));
  };

  const handleLogout = () => {
    museGenLogout();
  };

  const creditsExhausted = credits && !credits.unlimited && credits.total <= 0;

  if (!session) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.iconButton}>
            <BackIcon />
          </Pressable>
          <Text style={styles.title}>{t('music.title')}</Text>
        </View>
        <View style={styles.center}>
          <MusicNoteIcon size={40} color={PosColors.textMuted} />
          <Text style={styles.centerText}>{t('music.loginPrompt')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/music-login')}
            style={styles.loginPromptButton}>
            <Text style={styles.loginPromptButtonText}>{t('music.loginCta')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.iconButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('music.title')}</Text>
        <View style={styles.creditsBadge}>
          {credits?.unlimited ? (
            <Text style={styles.creditsBadgeText}>{t('music.unlimitedCredits')}</Text>
          ) : (
            <Text
              style={[
                styles.creditsBadgeText,
                creditsExhausted && styles.creditsBadgeTextExhausted,
              ]}>
              {t('music.creditsCount', { count: credits?.total ?? 0 })}
            </Text>
          )}
        </View>
        <Pressable accessibilityRole="button" onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutButtonText}>{t('music.logout')}</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <ScrollView style={styles.formPane} contentContainerStyle={styles.formContent}>
          <View style={styles.modeRow}>
            {MODES.map((m) => (
              <Pressable
                key={m}
                accessibilityRole="button"
                onPress={() => setMode(m)}
                style={[styles.modeButton, mode === m && styles.modeButtonActive]}>
                <Text style={[styles.modeButtonText, mode === m && styles.modeButtonTextActive]}>
                  {t(`music.mode.${m}`)}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === 'song' ? (
            <>
              <Text style={styles.fieldLabel}>{t('music.fieldIdea')}</Text>
              <TextInput
                style={[styles.fieldInput, styles.fieldTextarea]}
                value={form.idea}
                onChangeText={setField('idea')}
                multiline
                maxLength={450}
                placeholder={t('music.ideaPlaceholder')}
                placeholderTextColor={PosColors.textMuted}
              />
              <Text style={styles.fieldLabel}>{t('music.fieldTitle')}</Text>
              <TextInput
                style={styles.fieldInput}
                value={form.title}
                onChangeText={setField('title')}
                maxLength={80}
                placeholderTextColor={PosColors.textMuted}
              />
              <View style={styles.switchRow}>
                <Text style={styles.fieldLabel}>{t('music.fieldInstrumental')}</Text>
                <Switch
                  value={form.instrumental}
                  onValueChange={(v) => setForm((f) => ({ ...f, instrumental: v }))}
                />
              </View>
              {!form.instrumental && (
                <>
                  <Text style={styles.fieldLabel}>{t('music.fieldLyrics')}</Text>
                  <TextInput
                    style={[styles.fieldInput, styles.fieldTextarea]}
                    value={form.lyrics}
                    onChangeText={setField('lyrics')}
                    multiline
                    placeholderTextColor={PosColors.textMuted}
                  />
                </>
              )}
            </>
          ) : (
            <>
              <Text style={styles.fieldLabel}>{t('music.fieldShopName')}</Text>
              <TextInput
                style={styles.fieldInput}
                value={form.shopName}
                onChangeText={setField('shopName')}
                placeholderTextColor={PosColors.textMuted}
              />
              <Text style={styles.fieldLabel}>{t('music.fieldShopSells')}</Text>
              <TextInput
                style={styles.fieldInput}
                value={form.shopSells}
                onChangeText={setField('shopSells')}
                placeholderTextColor={PosColors.textMuted}
              />
              {mode === 'jingle' ? (
                <>
                  <Text style={styles.fieldLabel}>{t('music.fieldSlogan')}</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={form.slogan}
                    onChangeText={setField('slogan')}
                    placeholderTextColor={PosColors.textMuted}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>{t('music.fieldPromo')}</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={form.promo}
                    onChangeText={setField('promo')}
                    placeholderTextColor={PosColors.textMuted}
                  />
                  <Text style={styles.fieldLabel}>{t('music.fieldPromoPeriod')}</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={form.promoPeriod}
                    onChangeText={setField('promoPeriod')}
                    placeholderTextColor={PosColors.textMuted}
                  />
                  <Text style={styles.fieldLabel}>{t('music.fieldCta')}</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={form.cta}
                    onChangeText={setField('cta')}
                    placeholderTextColor={PosColors.textMuted}
                  />
                </>
              )}
            </>
          )}

          <View style={styles.fieldRow}>
            <View style={styles.fieldHalf}>
              <Text style={styles.fieldLabel}>{t('music.fieldStyle')}</Text>
              <ScrollView horizontal contentContainerStyle={styles.pickerRow}>
                {MUSIC_STYLES.map((s) => (
                  <Pressable
                    key={s}
                    accessibilityRole="button"
                    onPress={() => setForm((f) => ({ ...f, style: s }))}
                    style={[styles.pickerPill, form.style === s && styles.pickerPillActive]}>
                    <Text style={[styles.pickerPillText, form.style === s && styles.pickerPillTextActive]}>
                      {s}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
          <View style={styles.fieldRow}>
            <View style={styles.fieldHalf}>
              <Text style={styles.fieldLabel}>{t('music.fieldMood')}</Text>
              <ScrollView horizontal contentContainerStyle={styles.pickerRow}>
                {MUSIC_MOODS.map((m) => (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    onPress={() => setForm((f) => ({ ...f, mood: m }))}
                    style={[styles.pickerPill, form.mood === m && styles.pickerPillActive]}>
                    <Text style={[styles.pickerPillText, form.mood === m && styles.pickerPillTextActive]}>
                      {m}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={generating || Boolean(creditsExhausted)}
            onPress={handleGenerate}
            style={[
              styles.generateButton,
              (generating || creditsExhausted) && styles.buttonDisabled,
            ]}>
            <Text style={styles.generateButtonText}>
              {generating ? t('music.generating') : t(`music.generateButton.${mode}`)}
            </Text>
          </Pressable>

          {creditsExhausted && !generating && (
            <Text style={styles.creditsWarning}>{t('music.creditsExhausted')}</Text>
          )}

          {generating && (
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
          )}
          {genError && <Text style={styles.errorText}>{genError}</Text>}
        </ScrollView>

        <View style={styles.historyPane}>
          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>{t('music.history')}</Text>
            <Pressable accessibilityRole="button" onPress={loadHistory} style={styles.historyRefresh}>
              <Text style={styles.historyRefreshText}>{t('music.refresh')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.historyList}>
            {historyLoading ? (
              <Text style={styles.centerText}>{t('music.loading')}</Text>
            ) : history.length === 0 ? (
              <Text style={styles.centerText}>{t('music.historyEmpty')}</Text>
            ) : (
              history.map((item, index) => (
                <View key={`${item.created_at}-${index}`} style={styles.historyRow}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!item.audio_url}
                    onPress={() => item.audio_url && handlePlay(item.audio_url)}
                    style={[styles.playButton, !item.audio_url && styles.buttonDisabled]}>
                    <PlayIcon size={14} />
                  </Pressable>
                  <View style={styles.historyRowInfo}>
                    <Text style={styles.historyRowTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.historyRowStyle} numberOfLines={1}>
                      {cleanStyle(item.style)}
                    </Text>
                  </View>
                  <Text style={styles.historyRowStatus}>
                    {t(`music.status.${item.status}`, { defaultValue: item.status })}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PosColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
  },
  iconButton: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { flex: 1, color: PosColors.text, fontSize: 26, fontWeight: '800' },
  creditsBadge: {
    height: 36, paddingHorizontal: 14, borderRadius: 999,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  creditsBadgeText: { color: PosColors.text, fontSize: 13, fontWeight: '700' },
  creditsBadgeTextExhausted: { color: '#F87171' },
  logoutButton: {
    height: 36, paddingHorizontal: 14, borderRadius: 10,
    borderWidth: 1, borderColor: PosColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  logoutButtonText: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 40 },
  centerText: { color: PosColors.textSecondary, fontSize: 16, textAlign: 'center' },
  loginPromptButton: {
    backgroundColor: PosColors.purple, borderRadius: 999,
    paddingHorizontal: 24, paddingVertical: 12,
  },
  loginPromptButtonText: { color: PosColors.text, fontSize: 15, fontWeight: '800' },
  body: { flex: 1, flexDirection: 'row' },
  formPane: {
    flex: 1.4,
    borderRightWidth: 1, borderRightColor: PosColors.border,
  },
  formContent: { padding: 20, gap: 12 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeButton: {
    flex: 1, height: 44, borderRadius: 12,
    backgroundColor: PosColors.surface, borderWidth: 1, borderColor: PosColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  modeButtonActive: { backgroundColor: PosColors.purple, borderColor: PosColors.purple },
  modeButtonText: { color: PosColors.textSecondary, fontSize: 14, fontWeight: '700' },
  modeButtonTextActive: { color: PosColors.text },
  fieldLabel: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  fieldInput: {
    height: 48, borderRadius: 12, borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surface, paddingHorizontal: 14,
    color: PosColors.text, fontSize: 15,
  },
  fieldTextarea: { height: 90, paddingTop: 12, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40 },
  fieldRow: { flexDirection: 'row', gap: 12 },
  fieldHalf: { flex: 1, gap: 6 },
  pickerRow: { gap: 8, paddingVertical: 2 },
  pickerPill: {
    height: 36, paddingHorizontal: 14, borderRadius: 999,
    backgroundColor: PosColors.surface, borderWidth: 1, borderColor: PosColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  pickerPillActive: { backgroundColor: PosColors.purple, borderColor: PosColors.purple },
  pickerPillText: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '600' },
  pickerPillTextActive: { color: PosColors.text },
  generateButton: {
    height: 52, borderRadius: 14, backgroundColor: PosColors.green,
    alignItems: 'center', justifyContent: 'center', marginTop: 8,
  },
  generateButtonText: { color: PosColors.background, fontSize: 16, fontWeight: '800' },
  buttonDisabled: { opacity: 0.4 },
  creditsWarning: { color: '#F87171', fontSize: 13, textAlign: 'center' },
  progressTrack: {
    height: 8, borderRadius: 4, backgroundColor: PosColors.surfaceElevated, overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: PosColors.purple },
  errorText: { color: '#F87171', fontSize: 13, textAlign: 'center' },
  historyPane: { flex: 1, padding: 20, gap: 12 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historyTitle: { color: PosColors.text, fontSize: 18, fontWeight: '800' },
  historyRefresh: {
    height: 32, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  historyRefreshText: { color: PosColors.textSecondary, fontSize: 12, fontWeight: '700' },
  historyList: { gap: 8, paddingBottom: 20 },
  historyRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: PosColors.surface, borderWidth: 1, borderColor: PosColors.border,
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
  },
  playButton: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: PosColors.purple,
    alignItems: 'center', justifyContent: 'center',
  },
  historyRowInfo: { flex: 1, gap: 2 },
  historyRowTitle: { color: PosColors.text, fontSize: 14, fontWeight: '700' },
  historyRowStyle: { color: PosColors.textMuted, fontSize: 12 },
  historyRowStatus: { color: PosColors.textSecondary, fontSize: 12, fontWeight: '600' },
});
