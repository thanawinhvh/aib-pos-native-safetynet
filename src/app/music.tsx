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

import { MinusIcon, MusicNoteIcon, PlusIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import {
  addSongToPlaylist,
  cleanStyle,
  createMusicSong,
  createPlaylist,
  deletePlaylist,
  GENERATION_POLL_INTERVAL_MS,
  GENERATION_POLL_TIMEOUT_MS,
  GENERATION_PROGRESS_MS,
  getMusicCredits,
  getMusicHistory,
  getPlaylistSongs,
  historyItemSongId,
  listPlaylists,
  MUSIC_MOODS,
  MUSIC_STYLES,
  MusicCredits,
  MusicHistoryItem,
  museGenLogout,
  MUSEGEN_TOPUP_URL,
  PlaylistInfo,
  PlaylistSong,
  removeSongFromPlaylist,
  resolveMusicUrl,
  useMuseGenSession,
} from '@/data/music';
import { PlayerTrack, playTrack } from '@/data/player';

type Mode = 'song' | 'jingle' | 'ad';
type RightTab = 'history' | 'playlists';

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
const HISTORY_PAGE_SIZE = 30;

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
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyHasMore, setHistoryHasMore] = useState(true);

  const [rightTab, setRightTab] = useState<RightTab>('history');
  const [playlists, setPlaylists] = useState<PlaylistInfo[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [playlistSongs, setPlaylistSongs] = useState<PlaylistSong[]>([]);
  const [playlistSongsLoading, setPlaylistSongsLoading] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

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
      const page = await getMusicHistory({ limit: HISTORY_PAGE_SIZE });
      setHistory(page);
      setHistoryHasMore(page.length === HISTORY_PAGE_SIZE);
    } catch {
      // leave existing history in place on a refresh failure
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // "Add to playlist" needs to reach every past song, not just the newest
  // page — loads further pages on top of what's already shown instead of
  // replacing it.
  const loadMoreHistory = async () => {
    if (historyLoadingMore || !historyHasMore) return;
    setHistoryLoadingMore(true);
    try {
      const page = await getMusicHistory({ limit: HISTORY_PAGE_SIZE, offset: history.length });
      setHistory((prev) => [...prev, ...page]);
      setHistoryHasMore(page.length === HISTORY_PAGE_SIZE);
    } catch {
      // leave what's already loaded in place — user can retry the button
    } finally {
      setHistoryLoadingMore(false);
    }
  };

  const loadPlaylists = useCallback(async () => {
    try {
      const rows = await listPlaylists();
      setPlaylists(rows);
      setSelectedPlaylistId((current) => {
        if (current && rows.some((p) => p.id === current)) return current;
        return rows.find((p) => p.is_default)?.id ?? rows[0]?.id ?? null;
      });
    } catch {
      // leave existing playlists in place on a refresh failure
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    loadCredits();
    loadHistory();
    loadPlaylists();
  }, [session, loadCredits, loadHistory, loadPlaylists]);

  useEffect(() => {
    if (!selectedPlaylistId) {
      setPlaylistSongs([]);
      return;
    }
    setPlaylistSongsLoading(true);
    getPlaylistSongs(selectedPlaylistId)
      .then(setPlaylistSongs)
      .catch(() => setPlaylistSongs([]))
      .finally(() => setPlaylistSongsLoading(false));
  }, [selectedPlaylistId]);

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
          const latest = await getMusicHistory({ limit: HISTORY_PAGE_SIZE });
          const found = latest.find(
            (item) => item.audio_url && !baselineKeysRef.current.has(historyKey(item))
          );
          if (found) {
            // Prepend only the genuinely-new rows rather than replacing the
            // whole list — a wholesale replace would drop any older pages
            // the user had already pulled in via "Load more."
            setHistory((prev) => {
              const prevKeys = new Set(prev.map(historyKey));
              const freshItems = latest.filter((item) => !prevKeys.has(historyKey(item)));
              return [...freshItems, ...prev];
            });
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

  // History objects are replaced wholesale on refetch, so tracks are keyed by
  // historyItemSongId / playlist row id — never by object identity or index.
  const historyTrack = (item: MusicHistoryItem): PlayerTrack => ({
    id: historyItemSongId(item),
    title: item.title,
    style: item.style || null,
    audioUrl: resolveMusicUrl(item.audio_url),
    imageUrl: item.image_url ? resolveMusicUrl(item.image_url) : null,
  });

  const playlistTrack = (song: PlaylistSong): PlayerTrack => ({
    id: song.id,
    title: song.title,
    style: song.style,
    audioUrl: resolveMusicUrl(song.audio_url),
    imageUrl: song.image_url ? resolveMusicUrl(song.image_url) : null,
  });

  // The visible list becomes the player queue (aib_v2 behavior), so
  // next/prev/autoplay walk what's on screen.
  const handlePlayHistory = (item: MusicHistoryItem) => {
    playTrack(historyTrack(item), history.filter((h) => h.audio_url).map(historyTrack));
  };

  const handlePlayPlaylistSong = (song: PlaylistSong) => {
    playTrack(playlistTrack(song), playlistSongs.filter((s) => s.audio_url).map(playlistTrack));
  };

  const handleLogout = () => {
    museGenLogout();
  };

  const handleCreatePlaylist = async () => {
    const name = newPlaylistName.trim();
    if (!name) {
      Alert.alert(t('alerts.errorTitle'), t('music.playlist.nameRequired'));
      return;
    }
    try {
      await createPlaylist(name);
      setNewPlaylistName('');
      await loadPlaylists();
    } catch (err) {
      Alert.alert(t('alerts.errorTitle'), err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeletePlaylist = (playlist: PlaylistInfo) => {
    if (playlist.is_default) return;
    Alert.alert(
      t('music.playlist.deleteConfirmTitle'),
      t('music.playlist.deleteConfirmBody', { name: playlist.name }),
      [
        { text: t('music.playlist.cancel'), style: 'cancel' },
        {
          text: t('music.playlist.deleteConfirmButton'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePlaylist(playlist.id);
              if (selectedPlaylistId === playlist.id) setSelectedPlaylistId(null);
              await loadPlaylists();
            } catch (err) {
              Alert.alert(t('alerts.errorTitle'), err instanceof Error ? err.message : String(err));
            }
          },
        },
      ]
    );
  };

  // Targets whichever playlist is currently selected (defaults to the
  // tenant's default playlist on load) rather than a hardcoded playlist —
  // lets the shop keep multiple playlists (e.g. "Lunch", "Holiday") and
  // pick one as the active save target from the Playlists tab.
  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null;

  const handleAddToPlaylist = async (item: MusicHistoryItem) => {
    if (!selectedPlaylistId) return;
    try {
      await addSongToPlaylist(selectedPlaylistId, {
        musegen_song_id: historyItemSongId(item),
        title: item.title,
        style: cleanStyle(item.style),
        audio_url: item.audio_url,
        image_url: item.image_url,
      });
      Alert.alert(t('music.playlist.added', { name: activePlaylist?.name ?? '' }));
      await loadPlaylists();
      setPlaylistSongs(await getPlaylistSongs(selectedPlaylistId));
    } catch (err) {
      Alert.alert(t('alerts.errorTitle'), err instanceof Error ? err.message : String(err));
    }
  };

  const handleRemoveSongFromPlaylist = (song: PlaylistSong) => {
    if (!selectedPlaylistId) return;
    Alert.alert(
      t('music.playlist.removeSongConfirmTitle'),
      t('music.playlist.removeSongConfirmBody', { title: song.title }),
      [
        { text: t('music.playlist.cancel'), style: 'cancel' },
        {
          text: t('music.playlist.removeButton'),
          style: 'destructive',
          onPress: async () => {
            try {
              await removeSongFromPlaylist(selectedPlaylistId, song.id);
              setPlaylistSongs((prev) => prev.filter((s) => s.id !== song.id));
              setPlaylists((prev) =>
                prev.map((p) =>
                  p.id === selectedPlaylistId ? { ...p, item_count: Math.max(0, p.item_count - 1) } : p
                )
              );
            } catch (err) {
              Alert.alert(t('alerts.errorTitle'), err instanceof Error ? err.message : String(err));
            }
          },
        },
      ]
    );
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
        {credits?.unlimited ? (
          <View style={styles.creditsBadge}>
            <Text style={styles.creditsBadgeText}>{t('music.unlimitedCredits')}</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('music.topUpCta')}
            onPress={() => Linking.openURL(MUSEGEN_TOPUP_URL)}
            style={styles.creditsBadge}>
            <Text
              style={[
                styles.creditsBadgeText,
                creditsExhausted && styles.creditsBadgeTextExhausted,
              ]}>
              {t('music.creditsCount', { count: credits?.total ?? 0 })}
            </Text>
            {credits && (
              <Text style={styles.creditsBadgeSubtext}>
                {t('music.creditsBreakdown', { monthly: credits.monthly, bonus: credits.bonus })}
              </Text>
            )}
            {credits && (
              <Text style={styles.creditsBadgeSubtext}>
                {t('music.ggBalance', { balance: credits.gg_balance.toLocaleString() })}
              </Text>
            )}
          </Pressable>
        )}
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
            <>
              <Text style={styles.creditsWarning}>{t('music.creditsExhausted')}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => Linking.openURL(MUSEGEN_TOPUP_URL)}
                style={styles.topUpButton}>
                <Text style={styles.topUpButtonText}>{t('music.topUpCta')}</Text>
              </Pressable>
            </>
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
            <View style={styles.rightTabRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setRightTab('history')}
                style={[styles.rightTabButton, rightTab === 'history' && styles.rightTabButtonActive]}>
                <Text style={[styles.rightTabButtonText, rightTab === 'history' && styles.rightTabButtonTextActive]}>
                  {t('music.historyTab')}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setRightTab('playlists')}
                style={[styles.rightTabButton, rightTab === 'playlists' && styles.rightTabButtonActive]}>
                <Text style={[styles.rightTabButtonText, rightTab === 'playlists' && styles.rightTabButtonTextActive]}>
                  {t('music.playlistsTab')}
                </Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={rightTab === 'history' ? loadHistory : loadPlaylists}
              style={styles.historyRefresh}>
              <Text style={styles.historyRefreshText}>{t('music.refresh')}</Text>
            </Pressable>
          </View>

          {rightTab === 'history' ? (
            <>
              {activePlaylist && (
                <Text style={styles.activePlaylistNote} numberOfLines={1}>
                  {t('music.playlist.addTarget', { name: activePlaylist.name })}
                </Text>
              )}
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
                        onPress={() => item.audio_url && handlePlayHistory(item)}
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
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('music.playlist.addButton')}
                        disabled={!item.audio_url || !selectedPlaylistId}
                        onPress={() => handleAddToPlaylist(item)}
                        style={[
                          styles.addToPlaylistButton,
                          (!item.audio_url || !selectedPlaylistId) && styles.buttonDisabled,
                        ]}>
                        <PlusIcon size={14} />
                      </Pressable>
                    </View>
                  ))
                )}
                {!historyLoading && history.length > 0 && historyHasMore && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={historyLoadingMore}
                    onPress={loadMoreHistory}
                    style={[styles.loadMoreButton, historyLoadingMore && styles.buttonDisabled]}>
                    <Text style={styles.loadMoreButtonText}>
                      {historyLoadingMore ? t('music.loading') : t('music.loadMore')}
                    </Text>
                  </Pressable>
                )}
              </ScrollView>
            </>
          ) : (
            <>
              <View style={styles.createPlaylistRow}>
                <TextInput
                  style={[styles.fieldInput, styles.createPlaylistInput]}
                  value={newPlaylistName}
                  onChangeText={setNewPlaylistName}
                  placeholder={t('music.playlist.createPlaceholder')}
                  placeholderTextColor={PosColors.textMuted}
                  maxLength={60}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={handleCreatePlaylist}
                  style={styles.createPlaylistButton}>
                  <Text style={styles.createPlaylistButtonText}>{t('music.playlist.createButton')}</Text>
                </Pressable>
              </View>
              <ScrollView horizontal style={styles.playlistChipsRow} contentContainerStyle={styles.pickerRow}>
                {playlists.map((p) => (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    onPress={() => setSelectedPlaylistId(p.id)}
                    onLongPress={() => handleDeletePlaylist(p)}
                    style={[styles.pickerPill, p.id === selectedPlaylistId && styles.pickerPillActive]}>
                    <Text
                      style={[styles.pickerPillText, p.id === selectedPlaylistId && styles.pickerPillTextActive]}>
                      {p.name} ({p.item_count})
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView contentContainerStyle={styles.historyList}>
                {playlistSongsLoading ? (
                  <Text style={styles.centerText}>{t('music.loading')}</Text>
                ) : playlistSongs.length === 0 ? (
                  <Text style={styles.centerText}>{t('music.playlist.empty')}</Text>
                ) : (
                  playlistSongs.map((song) => (
                    <View key={song.id} style={styles.historyRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handlePlayPlaylistSong(song)}
                        style={styles.playButton}>
                        <PlayIcon size={14} />
                      </Pressable>
                      <View style={styles.historyRowInfo}>
                        <Text style={styles.historyRowTitle} numberOfLines={1}>
                          {song.title}
                        </Text>
                        <Text style={styles.historyRowStyle} numberOfLines={1}>
                          {song.style ? cleanStyle(song.style) : ''}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('music.playlist.removeButton')}
                        onPress={() => handleRemoveSongFromPlaylist(song)}
                        style={styles.removeFromPlaylistButton}>
                        <MinusIcon size={14} />
                      </Pressable>
                    </View>
                  ))
                )}
              </ScrollView>
            </>
          )}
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
    minHeight: 36, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  creditsBadgeText: { color: PosColors.text, fontSize: 13, fontWeight: '700' },
  creditsBadgeTextExhausted: { color: '#F87171' },
  creditsBadgeSubtext: { color: PosColors.textMuted, fontSize: 10, marginTop: 1 },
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
  topUpButton: {
    height: 44, borderRadius: 12, backgroundColor: PosColors.purple,
    alignItems: 'center', justifyContent: 'center',
  },
  topUpButtonText: { color: PosColors.text, fontSize: 14, fontWeight: '800' },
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
  loadMoreButton: {
    height: 40, borderRadius: 10, marginTop: 4,
    backgroundColor: PosColors.surfaceElevated, borderWidth: 1, borderColor: PosColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  loadMoreButtonText: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  addToPlaylistButton: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  removeFromPlaylistButton: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center', justifyContent: 'center',
  },
  rightTabRow: { flexDirection: 'row', gap: 8 },
  rightTabButton: {
    height: 32, paddingHorizontal: 14, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  rightTabButtonActive: { backgroundColor: PosColors.purple },
  rightTabButtonText: { color: PosColors.textSecondary, fontSize: 14, fontWeight: '700' },
  rightTabButtonTextActive: { color: PosColors.text },
  activePlaylistNote: { color: PosColors.textMuted, fontSize: 12, marginTop: -4 },
  createPlaylistRow: { flexDirection: 'row', gap: 8 },
  createPlaylistInput: { flex: 1 },
  createPlaylistButton: {
    height: 48, paddingHorizontal: 16, borderRadius: 12,
    backgroundColor: PosColors.purple,
    alignItems: 'center', justifyContent: 'center',
  },
  createPlaylistButtonText: { color: PosColors.text, fontSize: 13, fontWeight: '700' },
  // Explicit height, not just flexGrow:0 — on web this horizontal ScrollView
  // was collapsing/failing to reserve its own space in the flex column,
  // letting the song list below render on top of it instead of after it.
  playlistChipsRow: { flexGrow: 0, height: 44 },
});
