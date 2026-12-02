import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { CONFIG } from '@/lib/config';
import { getJob } from '@/lib/storage';
import { publishReelToInstagram } from '@/lib/instagram';
import { mixAudioToVideo, getPresetAudios, ensurePresetFile } from '@/lib/audioService';
import { Clip } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let tempVideoPathToClean: string | null = null;

  try {
    const body = await req.json();
    const { clipId, jobId, caption, shareToFeed, audioSettings } = body;

    if (!clipId) {
      return NextResponse.json({ error: 'Missing clipId' }, { status: 400 });
    }

    // Locate the video file on disk
    let videoPath: string | null = null;

    // Check direct CLIPS_DIR
    const directPath = path.join(CONFIG.CLIPS_DIR, `${clipId}.mp4`);
    if (fs.existsSync(directPath)) {
      videoPath = directPath;
    }

    // Check inside jobs.json if not found
    if (!videoPath && jobId) {
      const job = getJob(jobId);
      const clip = job?.clips?.find((c: Clip) => c.id === clipId);
      if (clip && clip.videoPath && fs.existsSync(clip.videoPath)) {
        videoPath = clip.videoPath;
      }
    }

    if (!videoPath || !fs.existsSync(videoPath)) {
      return NextResponse.json(
        { error: `Rendered clip MP4 file not found on disk for ${clipId}` },
        { status: 404 }
      );
    }

    let finalVideoPath = videoPath;

    // If audio settings provided and user altered volume or attached a song
    if (
      audioSettings &&
      (audioSettings.audioId ||
        audioSettings.videoVolume !== 100 ||
        audioSettings.muteVideo)
    ) {
      const tempMixedPath = path.join(
        CONFIG.CLIPS_DIR,
        `temp_reel_audio_${Date.now()}_${clipId}.mp4`
      );

      let songPath: string | undefined = undefined;
      if (audioSettings.audioId) {
        if (audioSettings.audioId.startsWith('preset_')) {
          const presets = getPresetAudios();
          const preset = presets.find((p) => p.id === audioSettings.audioId);
          if (preset) {
            await ensurePresetFile(preset);
            songPath = preset.localPath;
          }
        } else {
          const audioDir = CONFIG.AUDIO_DIR;
          if (fs.existsSync(audioDir)) {
            const files = fs.readdirSync(audioDir);
            const match = files.find((f) => f.startsWith(audioSettings.audioId));
            if (match) {
              songPath = path.join(audioDir, match);
            }
          }
        }
      }

      const videoVol = audioSettings.muteVideo
        ? 0
        : typeof audioSettings.videoVolume === 'number'
        ? audioSettings.videoVolume
        : 100;

      await mixAudioToVideo({
        videoPath,
        audioPath: songPath,
        startTime: audioSettings.startTime || 0,
        videoVolume: videoVol,
        musicVolume: typeof audioSettings.musicVolume === 'number' ? audioSettings.musicVolume : 35,
        outputPath: tempMixedPath,
      });

      if (fs.existsSync(tempMixedPath)) {
        finalVideoPath = tempMixedPath;
        tempVideoPathToClean = tempMixedPath;
      }
    }

    const result = await publishReelToInstagram({
      videoPath: finalVideoPath,
      caption: caption || '',
      shareToFeed: shareToFeed ?? true,
    });

    return NextResponse.json({
      success: true,
      mediaId: result.mediaId,
      permalink: result.permalink,
    });
  } catch (err: any) {
    console.error('Failed to publish Reel to Instagram:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to publish Reel to Instagram' },
      { status: 500 }
    );
  } finally {
    // Clean up temporary mixed file if created
    if (tempVideoPathToClean && fs.existsSync(tempVideoPathToClean)) {
      try {
        fs.unlinkSync(tempVideoPathToClean);
      } catch (e) {
        console.warn('Failed to delete temp mixed video file:', e);
      }
    }
  }
}
