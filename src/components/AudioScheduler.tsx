import { useState, useEffect, useRef, createContext, useContext } from "react";
import { getAllFromStore } from "@/lib/db";
import { resolveBroadcastAudioUrl } from "@/lib/audio-storage";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Radio, Volume2, VolumeX, Play, Pause, Square, Clock, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export type AudioTrack = {
  id: string;
  tieu_de: string;
  file_url: string;
  file_name?: string | null;
  gio_phat?: string | null;
  ghi_chu?: string | null;
  isAutoTriggered?: boolean;
};

type AudioSchedulerContextType = {
  playTrack: (track: AudioTrack) => void;
  stopPlayback: () => void;
  currentTrack: AudioTrack | null;
  isPlaying: boolean;
};

const AudioSchedulerContext = createContext<AudioSchedulerContextType>({
  playTrack: () => {},
  stopPlayback: () => {},
  currentTrack: null,
  isPlaying: false,
});

export const useAudioScheduler = () => useContext(AudioSchedulerContext);

export function AudioSchedulerProvider({ children }: { children: React.ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<AudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTimeStr, setCurrentTimeStr] = useState("00:00");
  const [durationStr, setDurationStr] = useState("00:00");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playedRegistryRef = useRef<Record<string, string>>({}); // key: trackId_date_time -> dateString
  const pendingUnlockPlayRef = useRef<AudioTrack | null>(null);

  // Initialize audio element
  useEffect(() => {
    const audio = new Audio();
    audioRef.current = audio;

    const onPlay = () => {
      setIsPlaying(true);
      setAutoplayBlocked(false);
      pendingUnlockPlayRef.current = null;
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setAutoplayBlocked(false);
      setProgress(0);
    };

    const onTimeUpdate = () => {
      if (audio.duration) {
        const pct = (audio.currentTime / audio.duration) * 100;
        setProgress(pct);
        setCurrentTimeStr(formatTime(audio.currentTime));
        setDurationStr(formatTime(audio.duration));
      }
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("timeupdate", onTimeUpdate);

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.pause();
    };
  }, []);

  // Unlock pending scheduled audio on first user interaction with the page
  useEffect(() => {
    const resumePendingOnInteraction = () => {
      const pending = pendingUnlockPlayRef.current;
      const audio = audioRef.current;
      if (!pending || !audio) return;
      pendingUnlockPlayRef.current = null;
      audio
        .play()
        .then(() => {
          setAutoplayBlocked(false);
          setIsPlaying(true);
        })
        .catch(() => {
          // Keep player visible so user can click Play manually if still blocked
          setAutoplayBlocked(true);
        });
    };

    window.addEventListener("pointerdown", resumePendingOnInteraction, { passive: true });
    window.addEventListener("keydown", resumePendingOnInteraction, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", resumePendingOnInteraction);
      window.removeEventListener("keydown", resumePendingOnInteraction);
    };
  }, []);

  function formatTime(secs: number) {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
  }

  const playTrack = (track: AudioTrack) => {
    if (!audioRef.current || !track.file_url) return;
    try {
      audioRef.current.src = track.file_url;
      audioRef.current.currentTime = 0;
      audioRef.current.volume = isMuted ? 0 : volume;
      setCurrentTrack(track);
      setAutoplayBlocked(false);

      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
          pendingUnlockPlayRef.current = null;
          if (track.isAutoTriggered) {
            window.electronAPI?.notifyBroadcast?.(track.tieu_de, track.gio_phat);
            toast.success(`🔊 Đang tự động phát: "${track.tieu_de}"`, {
              description: `Đã đến giờ phát lên lịch (${track.gio_phat})`,
              duration: 6000,
            });
          } else {
            toast.info(`🔊 Đang phát: "${track.tieu_de}"`);
          }
        })
        .catch((err) => {
          const isNotAllowed = err instanceof DOMException && err.name === "NotAllowedError";
          if (isNotAllowed) {
            setIsPlaying(false);
            setAutoplayBlocked(true);
            pendingUnlockPlayRef.current = track;
            toast.info(`⏰ Đã đến giờ phát: "${track.tieu_de}"`, {
              description:
                "Trình duyệt cần bạn chạm/nhấn vào trang hoặc bấm Phát ngay để bật âm thanh.",
              duration: 10000,
              action: {
                label: "Phát ngay",
                onClick: () => {
                  audioRef.current?.play().catch(() => {});
                },
              },
            });
            return;
          }
          console.error("[AudioScheduler] Error playing track:", err);
          toast.error(`Không thể phát bản tin "${track.tieu_de}"`);
        });
    } catch (err) {
      console.error("[AudioScheduler] Error setting source:", err);
    }
  };

  const stopPlayback = () => {
    pendingUnlockPlayRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setAutoplayBlocked(false);
    setCurrentTrack(null);
    setProgress(0);
  };

  const togglePlayPause = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current
        .play()
        .then(() => {
          setAutoplayBlocked(false);
          pendingUnlockPlayRef.current = null;
        })
        .catch((err) => {
          console.error("[AudioScheduler] Error resuming track:", err);
          toast.error("Không thể phát tệp âm thanh này.");
        });
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    audioRef.current.volume = newMuted ? 0 : volume;
  };

  const handleVolumeChange = (v: number) => {
    setVolume(v);
    setIsMuted(v === 0);
    if (audioRef.current) {
      audioRef.current.volume = v;
    }
  };

  interface BroadcastScheduleRecord {
    id: string;
    tieu_de: string;
    file_url: string;
    file_name: string | null;
    storage_path?: string | null;
    gio_phat?: string | null;
    kich_hoat_tu_dong?: boolean | null;
    ghi_chu?: string | null;
  }
  useEffect(() => {
    const checkSchedule = async () => {
      const d = new Date();
      const hours = String(d.getHours()).padStart(2, "0");
      const mins = String(d.getMinutes()).padStart(2, "0");
      const currentHHmm = `${hours}:${mins}`; // e.g. "07:30"
      const dateKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}_${currentHHmm}`;

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return;

        const records = await getAllFromStore<BroadcastScheduleRecord>("phat_thanh");
        if (!records || records.length === 0) return;

        for (const item of records) {
          const gioPhat = item.gio_phat ? String(item.gio_phat).trim() : "";
          const isAutoEnabled = item.kich_hoat_tu_dong !== false; // default true if set

          if (gioPhat && isAutoEnabled && gioPhat === currentHHmm) {
            const registryKey = `${item.id}_${dateKey}`;
            if (!playedRegistryRef.current[registryKey]) {
              playedRegistryRef.current[registryKey] = new Date().toISOString();
              const resolvedUrl = await resolveBroadcastAudioUrl(item.storage_path, item.file_url);
              playTrack({
                id: item.id,
                tieu_de: item.tieu_de,
                file_url: resolvedUrl,
                file_name: item.file_name,
                gio_phat: item.gio_phat,
                ghi_chu: item.ghi_chu,
                isAutoTriggered: true,
              });
            }
          }
        }
      } catch (err) {
        console.error("[AudioScheduler] Schedule check error:", err);
      }
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AudioSchedulerContext.Provider value={{ playTrack, stopPlayback, currentTrack, isPlaying }}>
      {children}

      {/* Floating Bottom Broadcast Player Notification Bar */}
      {currentTrack && (
        <div className="fixed bottom-4 right-4 z-[9999] w-[92vw] max-w-md rounded-xl border border-primary/30 bg-card/95 p-3.5 shadow-2xl backdrop-blur-md animate-in slide-in-from-bottom-5 duration-300">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-border/60">
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-md">
                <Radio className={`h-4 w-4 ${isPlaying ? "animate-pulse" : ""}`} />
                {isPlaying && (
                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    {autoplayBlocked
                      ? "Nhấn Phát để nghe bản tin"
                      : currentTrack.isAutoTriggered
                        ? "Tự động phát thanh"
                        : "Đang phát sóng"}
                  </span>
                  {currentTrack.gio_phat && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                      ⏰ {currentTrack.gio_phat}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-bold text-foreground truncate max-w-[220px]">
                  {currentTrack.tieu_de}
                </h4>
              </div>
            </div>

            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
              onClick={stopPlayback}
              title="Tắt phát thanh"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1 pt-2">
            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-primary via-emerald-500 to-amber-500 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
              <span>{currentTimeStr}</span>
              <span>{durationStr}</span>
            </div>
          </div>

          {/* Player Control Toolbar */}
          <div className="flex items-center justify-between pt-1.5">
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3 text-xs font-semibold"
                onClick={togglePlayPause}
              >
                {isPlaying ? (
                  <>
                    <Pause className="mr-1.5 h-3.5 w-3.5 text-amber-600 fill-amber-600" />
                    Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="mr-1.5 h-3.5 w-3.5 text-emerald-600 fill-emerald-600" />
                    {autoplayBlocked ? "Phát ngay" : "Tiếp tục"}
                  </>
                )}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs text-destructive hover:bg-destructive/10"
                onClick={stopPlayback}
              >
                <Square className="mr-1 h-3.5 w-3.5 fill-destructive" />
                Dừng
              </Button>
            </div>

            {/* Mute & Volume */}
            <div className="flex items-center gap-1.5">
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground"
                onClick={toggleMute}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-destructive" />
                ) : (
                  <Volume2 className="h-4 w-4 text-primary" />
                )}
              </Button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-16 h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
          </div>
        </div>
      )}
    </AudioSchedulerContext.Provider>
  );
}
