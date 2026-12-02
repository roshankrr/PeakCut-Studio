'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Upload,
  Link as LinkIcon,
  Sparkles,
  Flame,
  Check,
  X,
  Loader2,
  Sliders,
  Scissors,
  RotateCcw,
} from 'lucide-react';

export interface SelectedAudioSettings {
  audioId?: string;
  audioTitle?: string;
  audioUrl?: string;
  totalDuration: number;
  startTime: number;
  selectionDuration: number;
  videoVolume: number; // 0 to 150
  musicVolume: number; // 0 to 100
  muteVideo: boolean;
}

interface AudioPreset {
  id: string;
  title: string;
  category: string;
  author: string;
  duration: number;
  tags: string[];
  audioUrl: string;
}

interface AudioSelectorTrimmerProps {
  clipDuration: number;
  value: SelectedAudioSettings;
  onChange: (settings: SelectedAudioSettings) => void;
}

export function AudioSelectorTrimmer({
  clipDuration,
  value,
  onChange,
}: AudioSelectorTrimmerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'trending' | 'youtube' | 'upload'>('trending');

  // Trending presets state
  const [presets, setPresets] = useState<AudioPreset[]>([]);
  const [loadingPresets, setLoadingPresets] = useState(false);

  // URL input states
  const [inputUrl, setInputUrl] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Upload state
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Preview audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentPlayTime, setCurrentPlayTime] = useState(0);

  // Load presets on mount
  useEffect(() => {
    async function loadPresets() {
      setLoadingPresets(true);
      try {
        const res = await fetch('/api/audio/trending');
        const data = await res.json();
        if (data.presets) {
          setPresets(data.presets);
        }
      } catch (err) {
        console.warn('Failed to load presets:', err);
      } finally {
        setLoadingPresets(false);
      }
    }
    loadPresets();
  }, []);

  // Sync audio element time loop
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentPlayTime(audio.currentTime);
      const selEnd = value.startTime + (value.selectionDuration || clipDuration);
      if (audio.currentTime >= selEnd) {
        audio.currentTime = value.startTime;
      }
    };

    const handleEnded = () => {
      audio.currentTime = value.startTime;
      audio.play().catch(() => {});
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [value.startTime, value.selectionDuration, clipDuration]);

  // Handle play/pause
  const togglePlay = () => {
    if (!audioRef.current || !value.audioUrl) return;

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.currentTime = value.startTime;
      audioRef.current.volume = value.musicVolume / 100;
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((e) => console.error('Audio play error:', e));
    }
  };

  // Stop playback when track changes
  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  };

  // Select a preset
  const handleSelectPreset = async (preset: AudioPreset) => {
    stopPlayback();
    setFetchError(null);
    setFetchingUrl(true);

    try {
      const res = await fetch('/api/audio/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetId: preset.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to select preset');
      }

      const totalDur = data.audio.duration || preset.duration;
      onChange({
        ...value,
        audioId: data.audio.id,
        audioTitle: data.audio.title,
        audioUrl: data.audio.url,
        totalDuration: totalDur,
        startTime: 0,
        selectionDuration: Math.min(clipDuration, totalDur),
      });
    } catch (err: any) {
      setFetchError(err.message || 'Failed to load audio preset');
    } finally {
      setFetchingUrl(false);
    }
  };

  // Fetch from YouTube or TikTok URL
  const handleFetchUrl = async () => {
    if (!inputUrl.trim()) return;
    stopPlayback();
    setFetchError(null);
    setFetchingUrl(true);

    try {
      const res = await fetch('/api/audio/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: inputUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch audio from URL');
      }

      const totalDur = data.audio.duration || 60;
      onChange({
        ...value,
        audioId: data.audio.id,
        audioTitle: data.audio.title,
        audioUrl: data.audio.url,
        totalDuration: totalDur,
        startTime: 0,
        selectionDuration: Math.min(clipDuration, totalDur),
      });
      setInputUrl('');
    } catch (err: any) {
      setFetchError(err.message || 'Failed to extract audio from URL');
    } finally {
      setFetchingUrl(false);
    }
  };

  // Upload custom file
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopPlayback();
    setFetchError(null);
    setUploadingFile(true);

    try {
      const formData = new FormData();
      formData.append('audio', file);

      const res = await fetch('/api/audio/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to upload audio');
      }

      const totalDur = data.audio.duration || 60;
      onChange({
        ...value,
        audioId: data.audio.id,
        audioTitle: data.audio.title,
        audioUrl: data.audio.url,
        totalDuration: totalDur,
        startTime: 0,
        selectionDuration: Math.min(clipDuration, totalDur),
      });
    } catch (err: any) {
      setFetchError(err.message || 'Failed to upload audio');
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Remove audio
  const handleRemoveAudio = () => {
    stopPlayback();
    onChange({
      ...value,
      audioId: undefined,
      audioTitle: undefined,
      audioUrl: undefined,
      totalDuration: 0,
      startTime: 0,
    });
  };

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const currentSelectionDuration = value.selectionDuration || clipDuration;
  const maxStartTime = Math.max(0, value.totalDuration - currentSelectionDuration);
  const startPct = value.totalDuration > 0 ? (value.startTime / value.totalDuration) * 100 : 0;
  const widthPct =
    value.totalDuration > 0
      ? Math.min(100 - startPct, (currentSelectionDuration / value.totalDuration) * 100)
      : 100;

  return (
    <div className="bg-[#121622]/80 border border-white/[0.08] rounded-xl overflow-hidden transition-all">
      {/* Hidden Audio Player for Preview */}
      {value.audioUrl && (
        <audio
          ref={audioRef}
          src={value.audioUrl}
          preload="auto"
          onPause={() => setIsPlaying(false)}
        />
      )}

      {/* Accordion Header */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between p-3.5 cursor-pointer hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] flex items-center justify-center text-white shadow-md shadow-[#dc2743]/20">
            <Music className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <span>Background Music & Audio Trimmer</span>
              {value.audioId && (
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-medium">
                  Song Attached
                </span>
              )}
              {value.muteVideo && (
                <span className="text-[10px] bg-rose-500/20 text-rose-400 px-2 py-0.5 rounded-full font-medium">
                  Video Muted
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-400 mt-0.5">
              {value.audioTitle
                ? `Attached: ${value.audioTitle.slice(0, 36)}...`
                : 'Add trending TikTok/YouTube songs, select drop & adjust volume'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {value.audioId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleRemoveAudio();
              }}
              className="p-1 rounded-md text-stone-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
              title="Remove song"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="text-stone-400 text-xs">{isOpen ? '▲' : '▼'}</span>
        </div>
      </div>

      {/* Expanded Trimmer & Mixer Panel */}
      {isOpen && (
        <div className="p-4 border-t border-white/[0.08] space-y-4 bg-black/30">
          {/* Section 1: Attached Song & Instagram-style Trimmer */}
          {value.audioId ? (
            <div className="p-4 bg-[#090C14] border border-[#dc2743]/30 rounded-xl space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="w-8 h-8 rounded-full bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] flex items-center justify-center text-white shadow-md hover:scale-105 transition-all"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                  </button>
                  <div>
                    <div className="text-xs font-bold text-white leading-tight">
                      {value.audioTitle || 'Background Audio'}
                    </div>
                    <div className="text-[10px] text-stone-400 font-mono mt-0.5">
                      Total: {formatTime(value.totalDuration)} · Sequence: {formatTime(value.startTime)} -{' '}
                      {formatTime(value.startTime + currentSelectionDuration)} ({Math.round(currentSelectionDuration)}s)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRemoveAudio}
                    className="text-[11px] text-stone-400 hover:text-rose-400 px-2 py-1 bg-white/[0.04] rounded-lg border border-white/[0.06] transition-colors"
                  >
                    Change Song
                  </button>
                </div>
              </div>

              {/* Instagram-style Draggable Waveform & Sequence Scrubber */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-stone-400">
                  <span className="flex items-center gap-1">
                    <Scissors className="w-3 h-3 text-[#dc2743]" />
                    <span>Drag scrubber to choose which part to attach (Drop / Chorus):</span>
                  </span>
                  <span className="font-mono text-[#f09433] font-semibold">
                    Start: {formatTime(value.startTime)}
                  </span>
                </div>

                {/* Timeline Bar with Simulated Audio Waveform */}
                <div className="relative h-12 bg-black/60 rounded-xl border border-white/10 overflow-hidden select-none">
                  {/* Waveform Bars Background */}
                  <div className="absolute inset-0 flex items-center justify-between px-2 opacity-30 pointer-events-none">
                    {Array.from({ length: 48 }).map((_, i) => (
                      <div
                        key={i}
                        className="w-1 bg-white rounded-full"
                        style={{
                          height: `${Math.sin(i * 0.4) * 35 + 45}%`,
                        }}
                      />
                    ))}
                  </div>

                  {/* Active Highlight Window (The Instagram sequence box) */}
                  <div
                    className="absolute top-0 bottom-0 bg-gradient-to-r from-[#f09433]/30 via-[#dc2743]/40 to-[#bc1888]/30 border-y-2 border-x-4 border-[#dc2743] rounded-lg transition-all"
                    style={{
                      left: `${startPct}%`,
                      width: `${Math.max(8, widthPct)}%`,
                    }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-[10px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded shadow">
                        {Math.round(currentSelectionDuration)}s clip
                      </span>
                    </div>
                  </div>

                  {/* Range Slider Overlay */}
                  <input
                    type="range"
                    min={0}
                    max={maxStartTime}
                    step={0.5}
                    value={value.startTime}
                    onChange={(e) => {
                      const newStart = parseFloat(e.target.value);
                      onChange({ ...value, startTime: newStart });
                      if (audioRef.current) {
                        audioRef.current.currentTime = newStart;
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                  />
                </div>

                {/* Quick Sequence Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[10px] text-stone-500">Jump to:</span>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ ...value, startTime: 0 });
                      if (audioRef.current) audioRef.current.currentTime = 0;
                    }}
                    className="px-2 py-0.5 bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-stone-300 rounded border border-white/[0.06] transition-colors"
                  >
                    0:00 (Intro)
                  </button>
                  {value.totalDuration > 30 && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = Math.min(maxStartTime, 30);
                        onChange({ ...value, startTime: target });
                        if (audioRef.current) audioRef.current.currentTime = target;
                      }}
                      className="px-2 py-0.5 bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-stone-300 rounded border border-white/[0.06] transition-colors"
                    >
                      0:30 (Drop/Chorus)
                    </button>
                  )}
                  {value.totalDuration > 60 && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = Math.min(maxStartTime, 60);
                        onChange({ ...value, startTime: target });
                        if (audioRef.current) audioRef.current.currentTime = target;
                      }}
                      className="px-2 py-0.5 bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-stone-300 rounded border border-white/[0.06] transition-colors"
                    >
                      1:00
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const half = Math.min(maxStartTime, Math.floor(value.totalDuration / 2));
                      onChange({ ...value, startTime: half });
                      if (audioRef.current) audioRef.current.currentTime = half;
                    }}
                    className="px-2 py-0.5 bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-stone-300 rounded border border-white/[0.06] transition-colors"
                  >
                    Middle
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Section 2: Choose Audio Source (Tabs) */
            <div className="space-y-3">
              {/* Tab Selector */}
              <div className="flex bg-black/40 p-1 rounded-xl border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setActiveTab('trending')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'trending'
                      ? 'bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] text-white shadow'
                      : 'text-stone-400 hover:text-white'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>TikTok & Viral Sounds</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('youtube')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'youtube'
                      ? 'bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] text-white shadow'
                      : 'text-stone-400 hover:text-white'
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>YouTube / TikTok URL</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    activeTab === 'upload'
                      ? 'bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] text-white shadow'
                      : 'text-stone-400 hover:text-white'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload MP3</span>
                </button>
              </div>

              {/* Error banner */}
              {fetchError && (
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300">
                  {fetchError}
                </div>
              )}

              {/* Tab 1: Trending TikTok Presets */}
              {activeTab === 'trending' && (
                <div className="space-y-2">
                  <div className="text-[11px] text-stone-400 flex items-center justify-between">
                    <span>Click any sound to apply & trim:</span>
                    <span className="text-[10px] text-emerald-400">100% Royalty-Free</span>
                  </div>

                  {loadingPresets ? (
                    <div className="flex items-center justify-center py-6 text-xs text-stone-500 gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-brand" />
                      <span>Loading viral sounds...</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                      {presets.map((preset) => (
                        <div
                          key={preset.id}
                          onClick={() => handleSelectPreset(preset)}
                          className="flex items-center justify-between p-2.5 bg-[#090C14] hover:bg-[#141824] border border-white/[0.06] hover:border-[#dc2743]/50 rounded-xl cursor-pointer group transition-all"
                        >
                          <div className="flex items-center gap-2 overflow-hidden">
                            <div className="w-7 h-7 rounded-lg bg-white/[0.05] group-hover:bg-[#dc2743]/20 flex items-center justify-center text-stone-400 group-hover:text-white shrink-0 transition-colors">
                              <Music className="w-3.5 h-3.5" />
                            </div>
                            <div className="truncate">
                              <div className="text-xs font-semibold text-white group-hover:text-[#f09433] truncate transition-colors">
                                {preset.title}
                              </div>
                              <div className="text-[10px] text-stone-500 truncate">
                                {preset.author} · {preset.tags[0]}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] text-stone-500 font-mono shrink-0 ml-1">
                            {formatTime(preset.duration)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: URL Input */}
              {activeTab === 'youtube' && (
                <div className="space-y-2.5 p-3 bg-[#090C14] rounded-xl border border-white/[0.06]">
                  <div className="text-[11px] text-stone-300 font-medium">
                    Paste any YouTube, YouTube Shorts, or TikTok link:
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={inputUrl}
                      onChange={(e) => setInputUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... or tiktok.com/..."
                      className="flex-1 bg-[#141824] border border-white/[0.08] focus:border-[#dc2743] rounded-lg px-3 py-2 text-xs text-white placeholder-stone-600 focus:outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleFetchUrl}
                      disabled={fetchingUrl || !inputUrl.trim()}
                      className="px-4 py-2 bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] hover:opacity-95 disabled:opacity-40 text-white font-bold text-xs rounded-lg transition-all shrink-0 flex items-center gap-1.5 disabled:cursor-not-allowed"
                    >
                      {fetchingUrl ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Extracting...</span>
                        </>
                      ) : (
                        <span>Attach Song</span>
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-stone-500">
                    Extracts high-quality audio in seconds so you can choose your favorite segment.
                  </p>
                </div>
              )}

              {/* Tab 3: Upload MP3 */}
              {activeTab === 'upload' && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-6 border-2 border-dashed border-white/10 hover:border-[#dc2743]/50 rounded-xl bg-[#090C14] flex flex-col items-center justify-center cursor-pointer group transition-all"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.ogg"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  {uploadingFile ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-brand" />
                      <span className="text-xs text-stone-300">Uploading audio file...</span>
                    </div>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-full bg-white/[0.04] group-hover:bg-[#dc2743]/20 flex items-center justify-center text-stone-400 group-hover:text-white mb-2 transition-colors">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-semibold text-white group-hover:text-[#f09433] transition-colors">
                        Click or Drop MP3 / Audio File
                      </div>
                      <div className="text-[10px] text-stone-500 mt-1">
                        Supports MP3, WAV, M4A, OGG up to 50MB
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Section 3: Audio Volume Mixing Controls */}
          <div className="p-3.5 bg-[#090C14] rounded-xl border border-white/[0.06] space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#f09433]" />
              <span>Volume & Audio Balance</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Original Video Volume */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-stone-300 font-medium">Original Video Audio:</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChange({ ...value, muteVideo: !value.muteVideo })}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 transition-colors ${
                        value.muteVideo
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-white/[0.04] text-stone-400 hover:text-white'
                      }`}
                    >
                      {value.muteVideo ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      <span>{value.muteVideo ? 'Muted' : 'Mute'}</span>
                    </button>
                    <span className="font-mono text-white text-[10px]">
                      {value.muteVideo ? '0%' : `${value.videoVolume}%`}
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  disabled={value.muteVideo}
                  value={value.muteVideo ? 0 : value.videoVolume}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      videoVolume: parseInt(e.target.value, 10),
                      muteVideo: false,
                    })
                  }
                  className="w-full accent-[#dc2743] h-1.5 bg-white/10 rounded-lg cursor-pointer disabled:opacity-30"
                />
              </div>

              {/* Added Music Volume */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-stone-300 font-medium">Added Music Volume:</span>
                  <span className="font-mono text-white text-[10px]">
                    {value.audioId ? `${value.musicVolume}%` : 'No song'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!value.audioId}
                  value={value.musicVolume}
                  onChange={(e) => {
                    const newVol = parseInt(e.target.value, 10);
                    onChange({ ...value, musicVolume: newVol });
                    if (audioRef.current) {
                      audioRef.current.volume = newVol / 100;
                    }
                  }}
                  className="w-full accent-[#f09433] h-1.5 bg-white/10 rounded-lg cursor-pointer disabled:opacity-30"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
