import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  MusicNoteIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  XIcon,
} from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { cleanStyle } from '@/data/music';
import { stepTrack, stopPlayer, usePlayerTrack } from '@/data/player';

function fmt(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Persistent mini player, mounted once in _layout.tsx after <Slot /> so it
// survives navigation across every screen — the tablet counterpart of
// aib_v2's GlobalPlayerUI. Hidden until something is played.
export function GlobalPlayer() {
  const { t } = useTranslation();
  const { track, seq } = usePlayerTrack();
  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);
  const loadedUrlRef = useRef<string | null>(null);
  const barWidthRef = useRef(0);

  useEffect(() => {
    if (!track) {
      loadedUrlRef.current = null;
      player.pause();
      return;
    }
    if (track.audioUrl !== loadedUrlRef.current) {
      loadedUrlRef.current = track.audioUrl;
      player.replace({ uri: track.audioUrl });
      player.play();
    } else if (!player.playing) {
      // Same track requested again (row re-tap, or a 1-song queue looping):
      // restart if it ran to the end, otherwise just resume.
      if (player.duration > 0 && player.currentTime >= player.duration - 0.5) {
        player.seekTo(0);
      }
      player.play();
    }
    // seq re-fires this on repeat requests for the same track; player is a
    // stable hook-managed instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, seq]);

  // Autoplay-next with wrap-around, like aib_v2's queue.
  useEffect(() => {
    if (status.didJustFinish) stepTrack(1);
  }, [status.didJustFinish]);

  if (!track) return null;

  const progress = status.duration > 0 ? (status.currentTime / status.duration) * 100 : 0;

  return (
    <View style={styles.card}>
      <View style={styles.mainRow}>
        {track.imageUrl ? (
          <Image source={{ uri: track.imageUrl }} style={styles.cover} contentFit="cover" />
        ) : (
          <View style={[styles.cover, styles.coverFallback]}>
            <MusicNoteIcon size={18} color={PosColors.textSecondary} />
          </View>
        )}

        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={styles.style} numberOfLines={1}>
            {track.style ? cleanStyle(track.style) : 'MuseGen AI'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.playerPrevious')}
          onPress={() => stepTrack(-1)}
          style={styles.controlButton}>
          <SkipBackIcon size={15} color={PosColors.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.playerPlayPause')}
          onPress={() => (player.playing ? player.pause() : player.play())}
          style={styles.playButton}>
          {status.playing ? (
            <PauseIcon size={14} color={PosColors.text} />
          ) : (
            <PlayIcon size={14} color={PosColors.text} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.playerNext')}
          onPress={() => stepTrack(1)}
          style={styles.controlButton}>
          <SkipForwardIcon size={15} color={PosColors.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.playerClose')}
          onPress={stopPlayer}
          style={styles.controlButton}>
          <XIcon size={14} color={PosColors.textMuted} />
        </Pressable>
      </View>

      <View style={styles.progressRow}>
        <Text style={styles.time}>{fmt(status.currentTime)}</Text>
        <Pressable
          onLayout={(e) => {
            barWidthRef.current = e.nativeEvent.layout.width;
          }}
          onPress={(e) => {
            const width = barWidthRef.current;
            if (width > 0 && status.duration > 0) {
              player.seekTo((e.nativeEvent.locationX / width) * status.duration);
            }
          }}
          style={styles.progressTrack}>
          <View style={styles.progressBackground}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
        </Pressable>
        <Text style={styles.time}>{fmt(status.duration)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    // Clears the 104px category rail on the POS screen; slight indent on
    // full-bleed screens is fine. Bottom-right would cover OrderPanel's
    // send/pay buttons, so the tablet deviates from aib_v2 here.
    left: 120,
    bottom: 16,
    width: 320,
    zIndex: 900, // below the splash overlay's 1000
    borderRadius: 16,
    backgroundColor: 'rgba(18,20,30,0.97)',
    borderWidth: 1,
    borderColor: PosColors.border,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 6,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cover: {
    width: 40,
    height: 40,
    borderRadius: 8,
  },
  coverFallback: {
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 1,
  },
  title: {
    color: PosColors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  style: {
    color: PosColors.textMuted,
    fontSize: 10,
  },
  controlButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  time: {
    color: PosColors.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    flex: 1,
    height: 12, // taller than the visible bar for a comfortable tap target
    justifyContent: 'center',
  },
  progressBackground: {
    height: 4,
    borderRadius: 2,
    backgroundColor: PosColors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: PosColors.purple,
  },
});
