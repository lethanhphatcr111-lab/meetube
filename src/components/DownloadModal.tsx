import { Check, Copy, Download, ExternalLink, Film, Loader2, Music, X } from 'lucide-react';
import { useState } from 'react';
import { requestRealDownload, type DownloadResult } from '../services/youtubeApi';
import { useApp } from '../store/AppContext';
import type { VideoItem } from '../types';

interface Props {
  video: VideoItem | null;
  open: boolean;
  onClose: () => void;
}

function isSafeDownloadUrl(raw?: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/api/yt/stream/')) return true;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function DownloadModal({ video, open, onClose }: Props) {
  const { showToast, addLocalDownloadRecord } = useApp();
  const [format, setFormat] = useState<'mp4' | 'mp3'>('mp4');
  const [quality, setQuality] = useState('720');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DownloadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open || !video) return null;

  const videoId = video.youtubeId;

  const handleRequest = async () => {
    if (!videoId) {
      if (video.externalVideoUrl) {
        const a = document.createElement('a');
        a.href = video.externalVideoUrl;
        a.download = `${video.title}.${format}`;
        a.click();
        showToast('Đang tải tệp cục bộ...');
      }
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await requestRealDownload(videoId, format, quality);
      setResult(res);
      if (res.status === 'direct' && isSafeDownloadUrl(res.url)) {
        const sizeMb = res.sizeBytes ? Math.round((res.sizeBytes / (1024 * 1024)) * 10) / 10 : 0;
        addLocalDownloadRecord({
          id: `dl-${Date.now()}`,
          videoId: video.id,
          quality: res.qualityLabel || (format === 'mp3' ? 'Audio' : `${quality}p`),
          format: format === 'mp3' ? (res.mimeType?.includes('webm') ? 'WEBM' : 'MP3') : 'MP4',
          sizeMb,
          savedAt: 'Vừa tải',
          includeSubtitles: false,
          progress: 100,
          status: 'complete',
        });
        const a = document.createElement('a');
        a.href = res.url!;
        a.download = res.filename || `meetube-${videoId}.${format === 'mp3' ? 'm4a' : 'mp4'}`;
        a.rel = 'noopener noreferrer';
        a.click();
        showToast('Bắt đầu tải file trực tiếp qua Piped / Invidious!');
      }
    } catch (err) {
      setError((err as Error).message || 'Không thể xử lý yêu cầu tải.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(key);
    showToast('Đã sao chép lệnh!');
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm md:items-center md:p-4">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="liquid-glass-heavy relative z-10 w-full max-w-lg rounded-t-3xl border border-zinc-200 bg-white/95 p-6 shadow-2xl md:rounded-2xl dark:border-white/10 dark:bg-zinc-950/95">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-[var(--accent-start)]" />
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              Tải video / âm thanh (Piped / Invidious)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200 dark:hover:bg-white/10"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 flex items-center gap-3 rounded-xl bg-zinc-100 p-2.5 dark:bg-zinc-900/80">
          <img
            src={video.thumbnail}
            alt={video.title}
            referrerPolicy="no-referrer"
            className="h-12 w-20 shrink-0 rounded-lg object-cover"
          />
          <div className="min-w-0">
            <p className="line-clamp-1 text-sm font-semibold text-zinc-900 dark:text-white">{video.title}</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{video.author}</p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setFormat('mp4')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors ${
              format === 'mp4'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <Film className="h-4 w-4" /> Video MP4
          </button>
          <button
            type="button"
            onClick={() => setFormat('mp3')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors ${
              format === 'mp3'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <Music className="h-4 w-4" /> Âm thanh
          </button>
        </div>

        {format === 'mp4' && (
          <div className="mb-5 flex flex-wrap gap-2">
            {['360', '480', '720', '1080', '2160'].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuality(q)}
                className={`font-mono-num rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  quality === q
                    ? 'accent-gradient-bg text-white'
                    : 'bg-zinc-200/75 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                {q === '2160' ? '4K' : `${q}p`}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleRequest}
          disabled={loading}
          className="accent-gradient-bg flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white shadow-lg transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {loading
            ? 'Đang trích xuất luồng tải…'
            : `Tải ${format === 'mp3' ? 'âm thanh' : 'MP4'}${format === 'mp4' ? ` (${quality === '2160' ? '4K' : quality + 'p'})` : ''}`}
        </button>

        {error && <p className="mt-3 text-xs text-red-500">{error}</p>}

        {result?.status === 'direct' && isSafeDownloadUrl(result.url) && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
            <p className="font-semibold">
              Sẵn sàng tải trực tiếp ({result.qualityLabel || format.toUpperCase()})!
            </p>
            <a
              href={result.url}
              download={result.filename}
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 font-semibold underline"
            >
              Nhấn vào đây nếu trình duyệt chưa tự tải <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {result?.status === 'handoff' && (
          <div className="mt-4 space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-white/10 dark:bg-zinc-900/70">
            <p className="leading-relaxed text-zinc-600 dark:text-zinc-300">{result.message}</p>

            {result.reason && (
              <p className="font-mono-num text-[11px] text-amber-600 dark:text-amber-400">
                Phản hồi YouTube: {result.reason}
              </p>
            )}

            {result.ytdlpCmd && (
              <div className="rounded-lg bg-zinc-900 p-2.5 text-zinc-200">
                <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Lệnh yt-dlp tải trực tiếp trên máy:</span>
                  <button
                    type="button"
                    onClick={() => copyText('cmd', result.ytdlpCmd!)}
                    className="flex items-center gap-1 text-white hover:underline"
                  >
                    {copiedKey === 'cmd' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'cmd' ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>
                <code className="font-mono-num block break-all text-[11px] text-emerald-300">
                  {result.ytdlpCmd}
                </code>
              </div>
            )}

            {isSafeDownloadUrl(result.watchUrl) && (
              <a
                href={result.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-200 px-3.5 py-2 font-medium text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
              >
                Mở trên YouTube <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
