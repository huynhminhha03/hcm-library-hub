import { useState, useEffect } from "react";

export function SplashScreen() {
  const [mounted, setMounted] = useState(false);
  const [show, setShow] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    setMounted(true);

    // Start fading out after 1.0s
    const fadeTimer = setTimeout(() => {
      setFadeOut(true);
    }, 1000);

    // Completely unmount from DOM after 1.6s
    const removeTimer = setTimeout(() => {
      setShow(false);
    }, 1600);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  // Prevent SSR rendering issues or blocking pre-hydration HTML
  if (!mounted || !show) return null;

  return (
    <div
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center overflow-hidden transition-all duration-600 ease-in-out select-none ${
        fadeOut ? "opacity-0 scale-105 pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Background image */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105"
        style={{ backgroundImage: "url('/background.png')" }}
      />
      {/* Dark vignette overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/75 to-black/85 backdrop-blur-[2px]" />

      {/* Center Content Box */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-md space-y-5">
        {/* Glowing Logo */}
        <div className="relative group">
          <div className="absolute -inset-2 rounded-full bg-gradient-to-r from-red-600 via-amber-500 to-yellow-400 opacity-80 blur-xl animate-pulse" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-black/50 p-2.5 border-2 border-amber-400/50 shadow-2xl backdrop-blur-md">
            <img
              src="/logo.png"
              alt="Logo Phòng Hồ Chí Minh"
              className="h-full w-full object-contain filter drop-shadow-2xl"
            />
          </div>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-400 drop-shadow-lg uppercase">
            PHÒNG HỒ CHÍ MINH
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-amber-100/90 tracking-wide">
            Hệ thống Quản lý Thư viện & Hoạt động Nội bộ
          </p>
        </div>

        {/* Progress Bar */}
        <div className="w-full max-w-xs space-y-2 pt-2">
          <div className="h-1.5 w-full bg-white/20 rounded-full overflow-hidden backdrop-blur-sm p-0.5 border border-white/10 shadow-inner">
            <div className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-red-500 rounded-full animate-splash-progress shadow-sm" />
          </div>
          <p className="text-[11px] font-mono text-amber-200/90 animate-pulse tracking-wide font-medium">
            Đang tải dữ liệu hệ thống…
          </p>
        </div>
      </div>
    </div>
  );
}
