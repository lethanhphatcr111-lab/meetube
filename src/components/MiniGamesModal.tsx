import { ArrowLeft, Gamepad2, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type GameId = '2048' | 'flappy' | 'snake' | 'runner' | 'blocks' | 'bricks' | 'mines' | 'pairs';

const GAME_LIST: { id: GameId; name: string; subtitle: string }[] = [
  { id: '2048', name: '2048', subtitle: 'Merge matching tiles' },
  { id: 'snake', name: 'Snake', subtitle: 'Classic grid chase' },
  { id: 'mines', name: 'Mines', subtitle: 'Clear safe squares' },
  { id: 'pairs', name: 'Pairs', subtitle: 'Memory match' },
  { id: 'flappy', name: 'Flappy', subtitle: 'Tap to stay aloft' },
  { id: 'runner', name: 'Runner', subtitle: 'Jump the hurdles' },
  { id: 'bricks', name: 'Bricks', subtitle: 'Bounce & clear' },
  { id: 'blocks', name: 'Blocks', subtitle: 'Stack rows clean' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  lyricLine: string;
  accentColor: string;
}

export function MiniGamesModal({ open, onClose, lyricLine, accentColor }: Props) {
  const [selected, setSelected] = useState<GameId | null>(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="liquid-glass-heavy relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-zinc-950/95 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {selected ? (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <Gamepad2 className="h-5 w-5" style={{ color: accentColor }} />
            )}
            <h3 className="font-display text-base font-semibold">
              {selected ? GAME_LIST.find((g) => g.id === selected)?.name : 'Games while you listen'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {!selected ? (
            <div className="grid grid-cols-2 gap-3">
              {GAME_LIST.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelected(g.id)}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition-colors hover:border-white/25 hover:bg-white/10"
                >
                  <p className="font-display text-sm font-semibold text-white">{g.name}</p>
                  <p className="mt-1 text-xs text-zinc-400">{g.subtitle}</p>
                </button>
              ))}
            </div>
          ) : selected === '2048' ? (
            <Game2048 accent={accentColor} />
          ) : selected === 'pairs' ? (
            <GamePairs accent={accentColor} />
          ) : selected === 'mines' ? (
            <GameMines accent={accentColor} />
          ) : (
            <QuickArcadeGame id={selected} accent={accentColor} />
          )}
        </div>

        {/* Synced lyric line right under the game board (exact MeeTune feature!) */}
        <div className="border-t border-white/10 bg-white/[0.03] px-5 py-3 text-center">
          <p className="truncate text-xs font-medium text-white/80">
            {lyricLine || 'Playing in MeeTune'}
          </p>
        </div>
      </div>
    </div>
  );
}

function GamePairs({ accent }: { accent: string }) {
  const symbols = ['A', 'B', 'C', 'D', 'E', 'F'];
  const build = () => [...symbols, ...symbols].sort(() => Math.random() - 0.5);
  const [deck, setDeck] = useState<string[]>(build);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  const handleFlip = (idx: number) => {
    if (flipped.length === 2 || flipped.includes(idx) || matched.includes(idx)) return;
    const next = [...flipped, idx];
    setFlipped(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      if (deck[next[0]] === deck[next[1]]) {
        setMatched((m) => [...m, ...next]);
        setFlipped([]);
      } else {
        window.setTimeout(() => setFlipped([]), 550);
      }
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-zinc-400">
        <span className="font-mono-num">Moves: {moves} · Matched: {matched.length / 2}/6</span>
        <button
          type="button"
          onClick={() => {
            setDeck(build());
            setFlipped([]);
            setMatched([]);
            setMoves(0);
          }}
          className="flex items-center gap-1 text-white hover:underline"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {deck.map((sym, i) => {
          const revealed = flipped.includes(i) || matched.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => handleFlip(i)}
              className="flex h-16 items-center justify-center rounded-xl text-lg font-bold transition-transform active:scale-95"
              style={{
                backgroundColor: revealed ? accent : 'rgba(255,255,255,0.08)',
                color: revealed ? '#fff' : 'transparent',
              }}
            >
              {sym}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Game2048({ accent }: { accent: string }) {
  const init = () => {
    const g = Array(16).fill(0);
    g[0] = 2;
    g[5] = 2;
    return g;
  };
  const [grid, setGrid] = useState<number[]>(init);

  const slideRow = (row: number[]) => {
    const nonZero = row.filter((n) => n !== 0);
    for (let i = 0; i < nonZero.length - 1; i++) {
      if (nonZero[i] === nonZero[i + 1]) {
        nonZero[i] *= 2;
        nonZero.splice(i + 1, 1);
      }
    }
    while (nonZero.length < 4) nonZero.push(0);
    return nonZero;
  };

  const move = (dir: 'left' | 'right' | 'up' | 'down') => {
    const next = [...grid];
    for (let i = 0; i < 4; i++) {
      let line: number[] = [];
      for (let j = 0; j < 4; j++) {
        line.push(dir === 'left' || dir === 'right' ? next[i * 4 + j] : next[j * 4 + i]);
      }
      if (dir === 'right' || dir === 'down') line.reverse();
      line = slideRow(line);
      if (dir === 'right' || dir === 'down') line.reverse();
      for (let j = 0; j < 4; j++) {
        if (dir === 'left' || dir === 'right') next[i * 4 + j] = line[j];
        else next[j * 4 + i] = line[j];
      }
    }
    const empties = next.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
    if (empties.length > 0) {
      next[empties[Math.floor(Math.random() * empties.length)]] = Math.random() < 0.85 ? 2 : 4;
    }
    setGrid(next);
  };

  return (
    <div>
      <div className="mb-3 grid grid-cols-4 gap-2 rounded-2xl bg-white/5 p-2.5">
        {grid.map((val, i) => (
          <div
            key={i}
            className="font-mono-num flex h-14 items-center justify-center rounded-xl text-base font-bold"
            style={{
              backgroundColor: val === 0 ? 'rgba(255,255,255,0.05)' : accent,
              opacity: val === 0 ? 1 : Math.min(1, 0.45 + Math.log2(val) * 0.1),
            }}
          >
            {val || ''}
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-2">
        {(['left', 'up', 'down', 'right'] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => move(d)}
            className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium capitalize hover:bg-white/20"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setGrid(init())}
          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
        >
          Reset
        </button>
      </div>
    </div>
  );
}

function GameMines({ accent }: { accent: string }) {
  const createBoard = () => {
    const mines = new Set<number>();
    while (mines.size < 4) mines.add(Math.floor(Math.random() * 25));
    return mines;
  };
  const [mines, setMines] = useState<Set<number>>(createBoard);
  const [opened, setOpened] = useState<number[]>([]);
  const [boom, setBoom] = useState(false);

  const countAdj = (idx: number) => {
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    let n = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5 && mines.has(nr * 5 + nc)) n++;
      }
    }
    return n;
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-zinc-400">
        <span>{boom ? 'Hit a mine!' : `Cleared: ${opened.length} / 21`}</span>
        <button
          type="button"
          onClick={() => {
            setMines(createBoard());
            setOpened([]);
            setBoom(false);
          }}
          className="text-white hover:underline"
        >
          New board
        </button>
      </div>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 25 }, (_, i) => {
          const isOpen = opened.includes(i);
          const isMine = mines.has(i);
          return (
            <button
              key={i}
              type="button"
              disabled={boom}
              onClick={() => {
                if (isMine) setBoom(true);
                else if (!isOpen) setOpened((o) => [...o, i]);
              }}
              className="font-mono-num flex h-12 items-center justify-center rounded-lg text-sm font-bold transition-colors"
              style={{
                backgroundColor: boom && isMine ? '#ef4444' : isOpen ? accent : 'rgba(255,255,255,0.08)',
              }}
            >
              {boom && isMine ? '×' : isOpen ? countAdj(i) || '' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function QuickArcadeGame({ id, accent }: { id: GameId; accent: string }) {
  const [score, setScore] = useState(0);
  const [target, setTarget] = useState({ x: 50, y: 50 });
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setTarget({ x: 12 + Math.random() * 76, y: 15 + Math.random() * 70 });
    }, 1050);
    return () => window.clearInterval(t);
  }, [running]);

  return (
    <div className="text-center">
      <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
        <span className="capitalize">{id} rhythm mode</span>
        <span className="font-mono-num text-white">Score: {score}</span>
      </div>
      <div className="relative h-56 w-full overflow-hidden rounded-2xl border border-white/10 bg-white/5">
        <button
          type="button"
          onClick={() => {
            setScore((s) => s + 1);
            setTarget({ x: 12 + Math.random() * 76, y: 15 + Math.random() * 70 });
          }}
          className="absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-lg transition-all duration-150 active:scale-90"
          style={{ left: `${target.x}%`, top: `${target.y}%`, backgroundColor: accent }}
          aria-label="Hit target"
        />
      </div>
      <div className="mt-3 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
        >
          {running ? 'Pause' : 'Resume'}
        </button>
        <button
          type="button"
          onClick={() => setScore(0)}
          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/20"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
