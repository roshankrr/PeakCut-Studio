import { NextResponse } from 'next/server';
import { getPresetAudios } from '@/lib/audioService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const presets = getPresetAudios();
    return NextResponse.json({
      success: true,
      presets,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to list trending presets' },
      { status: 500 }
    );
  }
}
