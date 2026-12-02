import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { CONFIG } from '@/lib/config';
import { getPresetAudios, ensurePresetFile } from '@/lib/audioService';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    // Check if it's a preset
    let targetPath: string | null = null;
    if (id.startsWith('preset_')) {
      const presets = getPresetAudios();
      const preset = presets.find((p) => p.id === id);
      if (preset) {
        await ensurePresetFile(preset);
        targetPath = preset.localPath;
      }
    }

    if (!targetPath) {
      // Check in storage/audio
      const audioDir = CONFIG.AUDIO_DIR;
      if (fs.existsSync(audioDir)) {
        const files = fs.readdirSync(audioDir);
        const match = files.find((f) => f.startsWith(id));
        if (match) {
          targetPath = path.join(audioDir, match);
        }
      }
    }

    if (!targetPath || !fs.existsSync(targetPath)) {
      return new NextResponse('Audio file not found', { status: 404 });
    }

    const stat = fs.statSync(targetPath);
    const fileSize = stat.size;
    const range = req.headers.get('range');

    const ext = path.extname(targetPath).toLowerCase();
    const contentType =
      ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.wav'
        ? 'audio/wav'
        : ext === '.ogg'
        ? 'audio/ogg'
        : ext === '.m4a'
        ? 'audio/mp4'
        : 'audio/mpeg';

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunksize = end - start + 1;
      const fileStream = fs.createReadStream(targetPath, { start, end });

      // Convert Node readable stream to Web ReadableStream
      const webStream = new ReadableStream({
        start(controller) {
          fileStream.on('data', (chunk) => controller.enqueue(chunk));
          fileStream.on('end', () => controller.close());
          fileStream.on('error', (err) => controller.error(err));
        },
      });

      return new NextResponse(webStream, {
        status: 206,
        headers: {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(chunksize),
          'Content-Type': contentType,
        },
      });
    }

    const fileStream = fs.createReadStream(targetPath);
    const webStream = new ReadableStream({
      start(controller) {
        fileStream.on('data', (chunk) => controller.enqueue(chunk));
        fileStream.on('end', () => controller.close());
        fileStream.on('error', (err) => controller.error(err));
      },
    });

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        'Content-Length': String(fileSize),
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
      },
    });
  } catch (err: any) {
    console.error('Failed to stream audio:', err);
    return new NextResponse('Internal error streaming audio', { status: 500 });
  }
}
