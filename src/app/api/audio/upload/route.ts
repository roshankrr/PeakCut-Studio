import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { CONFIG } from '@/lib/config';
import { getMediaDuration } from '@/lib/audioService';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('audio') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 });
    }

    if (!fs.existsSync(CONFIG.AUDIO_DIR)) {
      fs.mkdirSync(CONFIG.AUDIO_DIR, { recursive: true });
    }

    const audioId = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const originalName = file.name || 'custom_audio.mp3';
    const ext = path.extname(originalName) || '.mp3';
    const filePath = path.join(CONFIG.AUDIO_DIR, `${audioId}${ext}`);

    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    const duration = await getMediaDuration(filePath);

    return NextResponse.json({
      success: true,
      audio: {
        id: audioId,
        title: originalName.replace(ext, ''),
        duration: duration || 30,
        filePath,
        url: `/api/audio/${audioId}`,
      },
    });
  } catch (err: any) {
    console.error('Audio upload error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to upload audio file' },
      { status: 500 }
    );
  }
}
