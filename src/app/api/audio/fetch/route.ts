import { NextRequest, NextResponse } from 'next/server';
import { fetchAudioFromUrl, getPresetAudios, ensurePresetFile, getMediaDuration } from '@/lib/audioService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, presetId } = body;

    if (presetId) {
      const presets = getPresetAudios();
      const preset = presets.find((p) => p.id === presetId);
      if (!preset) {
        return NextResponse.json({ error: `Preset ${presetId} not found` }, { status: 404 });
      }

      await ensurePresetFile(preset);
      const duration = await getMediaDuration(preset.localPath);

      return NextResponse.json({
        success: true,
        audio: {
          id: preset.id,
          title: preset.title,
          author: preset.author,
          duration: duration || preset.duration,
          filePath: preset.localPath,
          url: `/api/audio/${preset.id}`,
        },
      });
    }

    if (!url || typeof url !== 'string' || !url.trim()) {
      return NextResponse.json({ error: 'Missing YouTube or TikTok URL' }, { status: 400 });
    }

    const audioInfo = await fetchAudioFromUrl(url.trim());

    return NextResponse.json({
      success: true,
      audio: audioInfo,
    });
  } catch (err: any) {
    console.error('Failed to fetch audio:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to download audio from URL' },
      { status: 500 }
    );
  }
}
