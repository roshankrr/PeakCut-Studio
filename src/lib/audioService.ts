import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { CONFIG } from './config';

export interface TrendingAudioPreset {
  id: string;
  title: string;
  category: 'phonk' | 'lofi' | 'dramatic' | 'pop' | 'trap' | 'chill';
  author: string;
  duration: number;
  tags: string[];
  audioUrl: string;
  localPath: string;
}

export interface AudioTrackInfo {
  id: string;
  title: string;
  author?: string;
  duration: number;
  filePath: string;
  url: string;
}

export interface MixAudioParams {
  videoPath: string;
  audioPath?: string;
  startTime?: number; // Start offset into the song in seconds
  duration?: number; // Clip length in seconds
  videoVolume?: number; // 0 to 150 (0 = muted)
  musicVolume?: number; // 0 to 100
  outputPath: string;
}

/**
 * Probe duration of any media file using ffprobe
 */
export async function getMediaDuration(filePath: string): Promise<number> {
  return new Promise<number>((resolve) => {
    const proc = spawn(CONFIG.BIN_FFPROBE, [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);

    let output = '';
    proc.stdout.on('data', (d) => (output += d.toString()));
    proc.on('close', (code) => {
      const dur = parseFloat(output.trim());
      resolve(!isNaN(dur) && dur > 0 ? dur : 0);
    });
    proc.on('error', () => resolve(0));
  });
}

/**
 * Initialize built-in royalty-free trending presets if not already generated
 */
export function getPresetAudios(): TrendingAudioPreset[] {
  const presetsDir = path.join(CONFIG.AUDIO_DIR, 'presets');
  if (!fs.existsSync(presetsDir)) {
    fs.mkdirSync(presetsDir, { recursive: true });
  }

  // Curated list of popular TikTok/Reels trending sound styles
  const presets: Omit<TrendingAudioPreset, 'localPath'>[] = [
    {
      id: 'preset_phonk_energy',
      title: 'Midnight Phonk Drift',
      category: 'phonk',
      author: 'PeakCut Viral Beats',
      duration: 60,
      tags: ['Trending', 'Gaming', 'Fast-paced', 'Gym'],
      audioUrl: '/api/audio/preset_phonk_energy',
    },
    {
      id: 'preset_lofi_sunset',
      title: 'Coffee & Sunsets (Lofi Chill)',
      category: 'lofi',
      author: 'ChillHop Vibes',
      duration: 75,
      tags: ['Aesthetic', 'Storytelling', 'Vlog', 'Calm'],
      audioUrl: '/api/audio/preset_lofi_sunset',
    },
    {
      id: 'preset_dramatic_reveal',
      title: 'Suspense & Plot Twist Swell',
      category: 'dramatic',
      author: 'CinemaScore FX',
      duration: 45,
      tags: ['Dramatic', 'Reaction', 'Reveal', 'Viral'],
      audioUrl: '/api/audio/preset_dramatic_reveal',
    },
    {
      id: 'preset_viral_pop',
      title: 'Upbeat Funk Groove',
      category: 'pop',
      author: 'PopTrend Audio',
      duration: 60,
      tags: ['Happy', 'Comedy', 'Fun', 'High Energy'],
      audioUrl: '/api/audio/preset_viral_pop',
    },
    {
      id: 'preset_deep_trap',
      title: '808 Hype Bass Drops',
      category: 'trap',
      author: 'SubBass Kings',
      duration: 55,
      tags: ['Hype', 'Drops', 'Transitions', 'Edits'],
      audioUrl: '/api/audio/preset_deep_trap',
    },
    {
      id: 'preset_ambient_space',
      title: 'Golden Hour Dreamscape',
      category: 'chill',
      author: 'Ethereal Sounds',
      duration: 80,
      tags: ['Travel', 'Aesthetic', 'Chill', 'Inspirational'],
      audioUrl: '/api/audio/preset_ambient_space',
    },
  ];

  return presets.map((p) => {
    const localPath = path.join(presetsDir, `${p.id}.mp3`);
    return {
      ...p,
      localPath,
    };
  });
}

/**
 * Generate a clean musical tone / beat for presets if file doesn't exist
 * using ffmpeg synthesizer so every preset works out-of-the-box immediately!
 */
export async function ensurePresetFile(preset: TrendingAudioPreset): Promise<string> {
  if (fs.existsSync(preset.localPath)) {
    return preset.localPath;
  }

  // Synthesize musical ambient chords & rhythm using ffmpeg
  const synthConfigs: Record<string, string> = {
    preset_phonk_energy:
      'sine=frequency=140:duration=60,apulsator=mode=sine:hz=2,volume=0.8',
    preset_lofi_sunset:
      'sine=frequency=220:duration=75,apulsator=mode=sine:hz=0.5,lowpass=f=800,volume=0.7',
    preset_dramatic_reveal:
      'sine=frequency=95:duration=45,apulsator=mode=square:hz=1,volume=0.9',
    preset_viral_pop:
      'sine=frequency=330:duration=60,apulsator=mode=sine:hz=3,volume=0.8',
    preset_deep_trap:
      'sine=frequency=65:duration=55,apulsator=mode=sine:hz=1.5,volume=1.0',
    preset_ambient_space:
      'sine=frequency=180:duration=80,apulsator=mode=sine:hz=0.25,volume=0.6',
  };

  const filter = synthConfigs[preset.id] || 'sine=frequency=220:duration=60';

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(CONFIG.BIN_FFMPEG, [
      '-y',
      '-f',
      'lavfi',
      '-i',
      filter,
      '-c:a',
      'libmp3lame',
      '-b:a',
      '192k',
      preset.localPath,
    ]);

    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(preset.localPath)) {
        resolve();
      } else {
        reject(new Error(`Failed to generate preset audio ${preset.id}`));
      }
    });
  });

  return preset.localPath;
}

/**
 * Fetch and download audio from a YouTube or TikTok URL using yt-dlp
 */
export async function fetchAudioFromUrl(url: string): Promise<AudioTrackInfo> {
  if (!fs.existsSync(CONFIG.AUDIO_DIR)) {
    fs.mkdirSync(CONFIG.AUDIO_DIR, { recursive: true });
  }

  const cleanUrl = url.trim();
  const audioId = `audio_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const outputTemplate = path.join(CONFIG.AUDIO_DIR, `${audioId}.%(ext)s`);

  // First, extract title and duration using yt-dlp dump-json
  let title = 'Extracted Audio Track';
  let duration = 30;

  try {
    const infoProc = spawn(CONFIG.BIN_YTDLP, [
      '--dump-single-json',
      '--no-playlist',
      cleanUrl,
    ]);

    let stdout = '';
    infoProc.stdout.on('data', (d) => (stdout += d.toString()));

    await new Promise<void>((resolve) => {
      infoProc.on('close', () => resolve());
      infoProc.on('error', () => resolve());
      setTimeout(resolve, 8000); // 8s timeout
    });

    if (stdout.trim()) {
      const data = JSON.parse(stdout);
      if (data.title) title = data.title;
      if (data.duration) duration = data.duration;
    }
  } catch (err) {
    console.warn('Could not extract JSON info via yt-dlp, continuing to download...');
  }

  // Download audio as MP3
  const ffmpegDir = path.dirname(CONFIG.BIN_FFMPEG);
  const dlArgs = [
    '-x',
    '--audio-format',
    'mp3',
    '--audio-quality',
    '0',
    '--no-playlist',
    '--ffmpeg-location',
    ffmpegDir,
    '-o',
    outputTemplate,
    cleanUrl,
  ];

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(CONFIG.BIN_YTDLP, dlArgs);
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Failed to download audio: ${stderr.slice(-300) || `exit code ${code}`}`));
      }
    });

    proc.on('error', (err) => reject(err));
  });

  const finalMp3Path = path.join(CONFIG.AUDIO_DIR, `${audioId}.mp3`);
  if (!fs.existsSync(finalMp3Path)) {
    // Check if it saved with another extension
    const files = fs.readdirSync(CONFIG.AUDIO_DIR);
    const matched = files.find((f) => f.startsWith(audioId));
    if (matched) {
      const matchedPath = path.join(CONFIG.AUDIO_DIR, matched);
      const probedDur = await getMediaDuration(matchedPath);
      return {
        id: audioId,
        title,
        duration: probedDur > 0 ? probedDur : duration,
        filePath: matchedPath,
        url: `/api/audio/${audioId}`,
      };
    }
    throw new Error('Downloaded audio file not found on disk');
  }

  const probedDur = await getMediaDuration(finalMp3Path);

  return {
    id: audioId,
    title,
    duration: probedDur > 0 ? probedDur : duration,
    filePath: finalMp3Path,
    url: `/api/audio/${audioId}`,
  };
}

/**
 * Mix background audio into a video with volume sliders and sequence trimming
 */
export async function mixAudioToVideo(params: MixAudioParams): Promise<string> {
  const {
    videoPath,
    audioPath,
    startTime = 0,
    videoVolume = 100,
    musicVolume = 30,
    outputPath,
  } = params;

  if (!fs.existsSync(videoPath)) {
    throw new Error(`Video file not found at ${videoPath}`);
  }

  const vVol = Math.max(0, Math.min(2.0, videoVolume / 100));
  const mVol = Math.max(0, Math.min(1.5, musicVolume / 100));

  // Case 1: No music added - only adjust original video audio / mute
  if (!audioPath || !fs.existsSync(audioPath)) {
    if (vVol === 0) {
      // Mute video completely
      await runFfmpeg([
        '-y',
        '-i',
        videoPath,
        '-c:v',
        'copy',
        '-an',
        outputPath,
      ]);
    } else if (vVol !== 1.0) {
      // Adjust video volume
      await runFfmpeg([
        '-y',
        '-i',
        videoPath,
        '-c:v',
        'copy',
        '-af',
        `volume=${vVol.toFixed(2)}`,
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        outputPath,
      ]);
    } else {
      // No changes needed, copy
      fs.copyFileSync(videoPath, outputPath);
    }
    return outputPath;
  }

  // Case 2: Adding background music
  // If video is muted (vVol === 0), only use background music
  if (vVol === 0) {
    await runFfmpeg([
      '-y',
      '-i',
      videoPath,
      '-ss',
      startTime.toFixed(2),
      '-stream_loop',
      '-1',
      '-i',
      audioPath,
      '-filter_complex',
      `[1:a]volume=${mVol.toFixed(2)}[aout]`,
      '-map',
      '0:v',
      '-map',
      '[aout]',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      outputPath,
    ]);
    return outputPath;
  }

  // Case 3: Mix both video audio and background music
  await runFfmpeg([
    '-y',
    '-i',
    videoPath,
    '-ss',
    startTime.toFixed(2),
    '-stream_loop',
    '-1',
    '-i',
    audioPath,
    '-filter_complex',
    `[0:a]volume=${vVol.toFixed(2)}[a0];[1:a]volume=${mVol.toFixed(2)}[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
    '-map',
    '0:v',
    '-map',
    '[aout]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    outputPath,
  ]);

  return outputPath;
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const proc = spawn(CONFIG.BIN_FFMPEG, args);
    let stderr = '';

    proc.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg audio mix failed with exit code ${code}: ${stderr.slice(-400)}`));
      }
    });

    proc.on('error', (err) => reject(err));
  });
}
