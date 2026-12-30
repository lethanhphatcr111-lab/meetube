import { ChevronDown, Heart, Loader2, MessageSquare, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MediaCard } from '../components/MediaCard';
import { CHANNELS } from '../data/catalog';
import { formatDuration } from '../data/constants';
import { fetchChannelInfo, type RealChannelProfile } from '../services/youtubeApi';
import { useApp } from '../store/AppContext';
import type { VideoItem } from '../types';

export function ChannelView() {
  const {
    selectedChannelId,
    allVideos,
    subscribedIds,
    toggleSubscribe,
    blockedChannelIds,
    toggleBlockChannel,
    openVideo,
    showToast,
  } = useApp();

  const isRealChannelId = Boolean(selectedChannelId && /^UC[a-zA-Z0-9_-]{22}$/.test(selectedChannelId));
  const [realChannel, setRealChannel] = useState<RealChannelProfile | null>(null);
  const [realChannelVideos, setRealChannelVideos] = useState<VideoItem[]>([]);
  const [realChannelShorts, setRealChannelShorts] = useState<VideoItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [totalResults, setTotalResults] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const fallbackChannel = CHANNELS.find((c) => c.id === selectedChannelId) ?? CHANNELS[0];

  useEffect(() => {
    if (!isRealChannelId || !selectedChannelId) {
      setRealChannel(null);
      setRealChannelVideos([]);
      setRealChannelShorts([]);
      setNextPageToken(null);
      setTotalResults(0);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setNextPageToken(null);
    setTotalResults(0);
    fetchChannelInfo(selectedChannelId)
      .then((res) => {
        if (cancelled || !res) return;
        setRealChannel(res.channel);
        setRealChannelVideos(res.videos);
        setRealChannelShorts(res.shorts);
        setNextPageToken(res.nextPageToken || null);
        setTotalResults(Number(res.totalResults) || Number(res.channel.videoCount) || res.videos.length + res.shorts.length);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isRealChannelId, selectedChannelId]);

  const handleLoadMore = useCallback(async () => {
    if (!selectedChannelId || !nextPageToken || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchChannelInfo(selectedChannelId, nextPageToken);
      if (!res) return;
      setRealChannelVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...res.videos.filter((v) => !seen.has(v.id))];
      });
      setRealChannelShorts((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...res.shorts.filter((v) => !seen.has(v.id))];
      });
      setNextPageToken(res.nextPageToken || null);
      if (res.totalResults) setTotalResults(res.totalResults);
    } catch {
      showToast('Không thể tải thêm video.');
    } finally {
      setLoadingMore(false);
    }
  }, [selectedChannelId, nextPageToken, loadingMore, showToast]);

  const channel = useMemo(() => {
    if (realChannel) {
      return {
        id: realChannel.id,
        name: realChannel.name,
        handle: realChannel.handle,
        subscribers: realChannel.subscriberCount || '',
        avatarColor: '#ff453a',
        avatarUrl: realChannel.avatarUrl,
        bannerGradient: 'from-zinc-800 via-zinc-900 to-black',
        bannerUrl: realChannel.bannerUrl,
        description: realChannel.description || 'Kênh này chưa có mô tả giới thiệu.',
        posts: [],
      };
    }
    return fallbackChannel;
  }, [realChannel, fallbackChannel]);

  const [tab, setTab] = useState<'videos' | 'shorts' | 'posts' | 'about'>('videos');
  const [filterText, setFilterText] = useState('');
  const [likedPosts, setLikedPosts] = useState<string[]>([]);
  const [voted, setVoted] = useState<Record<string, number>>({});

  const videos = useMemo(() => {
    const source = isRealChannelId
      ? tab === 'shorts'
        ? realChannelShorts
        : realChannelVideos
      : allVideos.filter((v) => v.channelId === channel.id && (tab === 'shorts' ? v.isShorts : !v.isShorts));
    if (!filterText.trim()) return source;
    const q = filterText.toLowerCase();
    return source.filter((v) => v.title.toLowerCase().includes(q));
  }, [isRealChannelId, realChannelVideos, realChannelShorts, allVideos, channel.id, tab, filterText]);

  const isSubbed = subscribedIds.includes(channel.id);
  const isBlocked = blockedChannelIds.includes(channel.id);

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-4 pb-28 lg:px-8">
      {/* Banner */}
      <div className={`relative h-40 w-full overflow-hidden rounded-3xl bg-gradient-to-r ${channel.bannerGradient} sm:h-52`}>
        {channel.bannerUrl && (
          <img
            src={channel.bannerUrl}
            alt={channel.name}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {/* Header */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-6 dark:border-white/10">
        <div className="flex items-center gap-4">
          <span
            className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full text-2xl font-bold text-white shadow-lg sm:h-20 sm:w-20"
            style={{ backgroundColor: channel.avatarColor }}
          >
            {channel.avatarUrl ? (
              <img
                src={channel.avatarUrl}
                alt={channel.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              channel.name.slice(0, 1).toUpperCase()
            )}
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white">
              {loading && !realChannel ? 'Đang tải kênh…' : channel.name}
            </h1>
            <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
              {channel.handle}
              {channel.subscribers ? ` · ${channel.subscribers}` : ''}
              {isRealChannelId && (totalResults > 0 || realChannel?.videoCount)
                ? ` · ${totalResults || realChannel?.videoCount} video`
                : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleSubscribe(channel.id)}
            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
              isSubbed ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-white' : 'accent-gradient-bg text-white'
            }`}
          >
            {isSubbed ? 'Đã đăng ký' : 'Đăng ký'}
          </button>
          <button
            type="button"
            onClick={() => toggleBlockChannel(channel.id)}
            className="rounded-full border border-zinc-300 px-4 py-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-200 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10"
          >
            {isBlocked ? 'Bỏ chặn' : 'Chặn'}
          </button>
        </div>
      </div>

      {/* Tabs & Channel search */}
      <div className="my-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 rounded-xl bg-zinc-200/75 p-1 dark:bg-zinc-900">
          {(['videos', 'shorts', 'posts', 'about'] as const).map((t) => {
            const count = isRealChannelId
              ? t === 'videos'
                ? realChannelVideos.length
                : t === 'shorts'
                ? realChannelShorts.length
                : null
              : null;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  tab === t ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {t === 'about' ? 'Giới thiệu' : t}
                {count !== null && count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {(tab === 'videos' || tab === 'shorts') && (
          <div className="flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 dark:border-white/10 dark:bg-zinc-900">
            <Search className="h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Tìm trong kênh…"
              className="w-44 bg-transparent text-xs outline-none dark:text-white"
            />
          </div>
        )}
      </div>

      {(tab === 'videos' || tab === 'shorts') && (
        loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-start)]" />
            Đang tải toàn bộ video từ danh sách Uploads…
          </div>
        ) : (
          <div className="space-y-6">
            {tab === 'shorts' ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {videos.length === 0 ? (
                  <p className="col-span-full py-12 text-center text-sm text-zinc-500">
                    Chưa có Shorts trong các video đã tải.
                    {nextPageToken ? ' Bấm "Xem thêm" bên dưới để tải thêm.' : ''}
                  </p>
                ) : (
                  videos.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => openVideo(v, 0)}
                      className="group text-left"
                    >
                      <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl bg-zinc-900 shadow-md ring-1 ring-white/10">
                        <img
                          src={v.thumbnail}
                          alt={v.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-3 text-white">
                          <p className="line-clamp-2 text-xs font-semibold leading-snug">{v.title}</p>
                          <p className="mt-1 font-mono-num text-[10px] text-white/80">
                            {v.views} lượt xem{v.durationSec > 0 ? ` · ${formatDuration(v.durationSec)}` : ''}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {videos.length === 0 ? (
                  <p className="col-span-full py-12 text-center text-sm text-zinc-500">
                    Chưa có video dài trong các mục đã tải.
                    {nextPageToken ? ' Bấm "Xem thêm" bên dưới để tải thêm.' : ''}
                  </p>
                ) : (
                  videos.map((v) => <MediaCard key={v.id} video={v} />)
                )}
              </div>
            )}

            {isRealChannelId && nextPageToken && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-6 py-2.5 text-sm font-semibold text-zinc-900 shadow-sm transition-colors hover:bg-zinc-100 disabled:opacity-60 dark:border-white/15 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang tải thêm…
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4" />
                      Xem thêm video ({realChannelVideos.length + realChannelShorts.length}
                      {totalResults > 0 ? ` / ${totalResults}` : ''})
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )
      )}

      {tab === 'posts' && (
        <div className="max-w-2xl space-y-5">
          {channel.posts.length === 0 ? (
            <p className="py-12 text-center text-sm text-zinc-500">Chưa có bài đăng cộng đồng.</p>
          ) : (
            channel.posts.map((post) => {
              const liked = likedPosts.includes(post.id);
              const myVote = voted[post.id];
              const totalVotes = post.poll ? post.poll.options.reduce((s, o) => s + o.votes, 0) + (myVote !== undefined ? 1 : 0) : 0;
              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-white/10 dark:bg-zinc-900/70"
                >
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span className="font-semibold text-zinc-900 dark:text-white">{post.author}</span>
                    <span>·</span>
                    <span>{post.timeAgo}</span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">{post.text}</p>

                  {post.poll && (
                    <div className="mt-4 space-y-2 rounded-xl bg-zinc-100 p-3.5 dark:bg-zinc-950/60">
                      <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">{post.poll.question}</p>
                      {post.poll.options.map((opt, idx) => {
                        const votes = opt.votes + (myVote === idx ? 1 : 0);
                        const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setVoted((v) => ({ ...v, [post.id]: idx }))}
                            className="relative w-full overflow-hidden rounded-lg border border-zinc-200 px-3 py-2 text-left text-xs dark:border-white/10"
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-[var(--accent-start)]/20 transition-all"
                              style={{ width: myVote !== undefined ? `${pct}%` : '0%' }}
                            />
                            <div className="relative flex justify-between font-medium text-zinc-900 dark:text-zinc-100">
                              <span>{opt.label}</span>
                              {myVote !== undefined && <span className="font-mono-num">{pct}%</span>}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-4 text-xs text-zinc-500">
                    <button
                      type="button"
                      onClick={() => {
                        setLikedPosts((prev) =>
                          prev.includes(post.id) ? prev.filter((x) => x !== post.id) : [...prev, post.id]
                        );
                        showToast(liked ? 'Unliked post' : 'Liked post');
                      }}
                      className={`flex items-center gap-1.5 ${liked ? 'text-[var(--accent-start)]' : ''}`}
                    >
                      <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">{post.likes + (liked ? 1 : 0)}</span>
                    </button>
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <MessageSquare className="h-4 w-4" />
                      {post.replies.length} replies
                    </span>
                  </div>

                  {post.replies.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-zinc-200 pt-3 dark:border-white/10">
                      {post.replies.map((r) => (
                        <div key={r.id} className="text-xs text-zinc-700 dark:text-zinc-300">
                          <span className="mr-2 font-semibold text-zinc-900 dark:text-white">{r.author}</span>
                          {r.text}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === 'about' && (
        <div className="max-w-2xl whitespace-pre-line rounded-2xl border border-zinc-200 bg-white p-6 text-sm leading-relaxed text-zinc-700 dark:border-white/10 dark:bg-zinc-900/70 dark:text-zinc-300">
          {channel.description}
        </div>
      )}
    </div>
  );
}
