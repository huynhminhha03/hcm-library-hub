import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserCodeReader, BrowserMultiFormatReader, IScannerControls } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Camera,
  Flashlight,
  ImagePlus,
  QrCode,
  RefreshCw,
  AlertCircle,
  Check,
  X,
  Layers,
  Trash2,
} from "lucide-react";

export interface ScannedItemPreview {
  label: string;
  sublabel?: string;
  valid?: boolean;
}

interface BookQrScannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onScanned?: (rawValue: string) => void;
  onBatchScanned?: (rawValues: string[]) => void;
  defaultBatchMode?: boolean;
  allowBatchToggle?: boolean;
  resolveLabel?: (rawValue: string) => ScannedItemPreview;
  title?: string;
  description?: string;
}

function createBookCodeReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
  ]);
  return new BrowserMultiFormatReader(hints);
}

function stopVideoElementStream(video: HTMLVideoElement | null) {
  if (!video) return;
  const stream = video.srcObject as MediaStream | null;
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
}

const DUPLICATE_COOLDOWN_MS = 2000;

export function BookQrScannerDialog({
  open,
  onOpenChange,
  onScanned,
  onBatchScanned,
  defaultBatchMode = false,
  allowBatchToggle = true,
  resolveLabel,
  title = "Quét mã QR / Barcode sách",
  description = "Đưa mã QR hoặc mã vạch trên sách vào khung camera để tự động điền thông tin sách.",
}: BookQrScannerDialogProps) {
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(undefined);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [imageError, setImageError] = useState<string | null>(null);
  const [batchMode, setBatchMode] = useState(defaultBatchMode);
  const [batchQueue, setBatchQueue] = useState<string[]>([]);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);

  const controlsRef = useRef<IScannerControls | null>(null);
  const handledRef = useRef(false);
  const batchModeRef = useRef(batchMode);
  const cooldownMapRef = useRef<Map<string, number>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onScannedRef = useRef(onScanned);
  const onBatchScannedRef = useRef(onBatchScanned);
  const onOpenChangeRef = useRef(onOpenChange);
  const resolveLabelRef = useRef(resolveLabel);

  onScannedRef.current = onScanned;
  onBatchScannedRef.current = onBatchScanned;
  onOpenChangeRef.current = onOpenChange;
  resolveLabelRef.current = resolveLabel;
  batchModeRef.current = batchMode;

  useEffect(() => {
    if (open) {
      setBatchMode(defaultBatchMode);
      setBatchQueue([]);
      setLastFeedback(null);
      cooldownMapRef.current.clear();
    }
  }, [open, defaultBatchMode]);

  const stopCamera = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    BrowserCodeReader.releaseAllStreams();
    stopVideoElementStream(videoEl);
  }, [videoEl]);

  const triggerHaptic = () => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(50);
      } catch {
        // Ignore vibrate errors on unsupported browsers.
      }
    }
  };

  const handleDetectedValue = useCallback(
    (value: string, fromManual = false) => {
      const trimmed = value.trim();
      if (!trimmed) return;

      if (batchModeRef.current) {
        const now = Date.now();
        const lastSeen = cooldownMapRef.current.get(trimmed) ?? 0;
        if (!fromManual && now - lastSeen < DUPLICATE_COOLDOWN_MS) {
          return;
        }
        cooldownMapRef.current.set(trimmed, now);
        triggerHaptic();
        setBatchQueue((prev) => [...prev, trimmed]);
        const preview = resolveLabelRef.current?.(trimmed);
        setLastFeedback(preview ? preview.label : trimmed);
        return;
      }

      if (handledRef.current) return;
      handledRef.current = true;
      triggerHaptic();
      stopCamera();
      onOpenChangeRef.current(false);
      if (onScannedRef.current) {
        onScannedRef.current(trimmed);
      } else {
        onBatchScannedRef.current?.([trimmed]);
      }
    },
    [stopCamera],
  );

  const handleConfirmBatch = () => {
    if (batchQueue.length === 0) {
      onOpenChange(false);
      return;
    }
    stopCamera();
    onOpenChange(false);
    if (onBatchScanned) {
      onBatchScanned(batchQueue);
    } else if (onScanned) {
      batchQueue.forEach((code) => onScanned(code));
    }
  };

  useEffect(() => {
    if (!open) {
      handledRef.current = false;
      setCameraError(null);
      setImageError(null);
      setTorchOn(false);
      setTorchSupported(false);
      setManualCode("");
      stopCamera();
      return;
    }

    if (!videoEl) return;

    let cancelled = false;
    handledRef.current = false;
    setCameraError(null);
    setIsStarting(true);

    const startScanner = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCameraError(
            "Trình duyệt không hỗ trợ truy cập camera trực tiếp (hoặc trang chưa chạy qua HTTPS). Bạn có thể chụp/chọn ảnh mã QR hoặc nhập mã thủ công bên dưới.",
          );
          setIsStarting(false);
        }
        return;
      }

      const reader = createBookCodeReader();

      try {
        const handleDecode = (
          result: { getText: () => string } | undefined,
          _err: unknown,
          controls: IScannerControls,
        ) => {
          if (cancelled) {
            controls.stop();
            return;
          }
          if (result) {
            handleDetectedValue(result.getText());
          }
        };

        const controls = selectedDeviceId
          ? await reader.decodeFromVideoDevice(selectedDeviceId, videoEl, handleDecode)
          : await reader.decodeFromConstraints(
              {
                video: {
                  facingMode: { ideal: "environment" },
                },
              },
              videoEl,
              handleDecode,
            );

        if (cancelled) {
          controls.stop();
          BrowserCodeReader.releaseAllStreams();
          stopVideoElementStream(videoEl);
          return;
        }

        controlsRef.current = controls;
        setTorchSupported(typeof controls.switchTorch === "function");
        setIsStarting(false);

        try {
          const videoDevices = await BrowserCodeReader.listVideoInputDevices();
          if (!cancelled && videoDevices.length > 0) {
            setDevices(videoDevices);
          }
        } catch {
          // Ignore device enumeration failure when active stream already works.
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          if (message.toLowerCase().includes("permission") || message.includes("NotAllowedError")) {
            setCameraError(
              "Chưa được cấp quyền camera. Vui lòng cho phép quyền camera hoặc dùng tùy chọn chụp ảnh / nhập mã bên dưới.",
            );
          } else {
            setCameraError(
              "Không thể khởi động camera trên thiết bị này. Bạn có thể chụp ảnh mã QR hoặc nhập mã sách thủ công bên dưới.",
            );
          }
          setIsStarting(false);
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, videoEl, selectedDeviceId, handleDetectedValue, stopCamera]);

  const handleSwitchCamera = () => {
    if (devices.length <= 1) return;
    setTorchOn(false);
    const currentIndex = selectedDeviceId
      ? devices.findIndex((d) => d.deviceId === selectedDeviceId)
      : 0;
    const nextIndex = (Math.max(0, currentIndex) + 1) % devices.length;
    setSelectedDeviceId(devices[nextIndex]?.deviceId);
  };

  const handleToggleTorch = async () => {
    if (!controlsRef.current?.switchTorch) return;
    const next = !torchOn;
    try {
      await controlsRef.current.switchTorch(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImageError(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const reader = createBookCodeReader();
      const result = await reader.decodeFromImageUrl(objectUrl);
      handleDetectedValue(result.getText(), true);
    } catch {
      setImageError("Không đọc được mã QR/barcode từ ảnh đã chọn. Vui lòng thử ảnh rõ nét hơn.");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDetectedValue(manualCode, true);
    setManualCode("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[calc(100vw-1rem)] p-4 sm:p-6 max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg pr-6">
            <QrCode className="h-5 w-5 text-primary shrink-0" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* Mode Toggle: Single vs Batch */}
          {allowBatchToggle && (
            <div className="grid grid-cols-2 rounded-lg border bg-muted/60 p-1 gap-1">
              <Button
                type="button"
                variant={!batchMode ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs font-semibold"
                onClick={() => setBatchMode(false)}
              >
                <QrCode className="mr-1.5 h-3.5 w-3.5" />
                Quét 1 mã
              </Button>
              <Button
                type="button"
                variant={batchMode ? "default" : "ghost"}
                size="sm"
                className="h-8 text-xs font-semibold"
                onClick={() => setBatchMode(true)}
              >
                <Layers className="mr-1.5 h-3.5 w-3.5" />
                Quét hàng loạt
              </Button>
            </div>
          )}

          {/* Camera Preview */}
          <div className="relative overflow-hidden rounded-xl border bg-black aspect-[4/3] flex items-center justify-center">
            <video
              ref={setVideoEl}
              className="h-full w-full object-cover"
              autoPlay
              muted
              playsInline
            />

            {/* Viewfinder Frame */}
            {!cameraError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative h-44 w-44 sm:h-48 sm:w-48 rounded-lg border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
                  <span className="absolute -top-0.5 -left-0.5 h-5 w-5 border-t-4 border-l-4 border-primary rounded-tl-md" />
                  <span className="absolute -top-0.5 -right-0.5 h-5 w-5 border-t-4 border-r-4 border-primary rounded-tr-md" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 border-b-4 border-l-4 border-primary rounded-bl-md" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 border-b-4 border-r-4 border-primary rounded-br-md" />
                </div>
              </div>
            )}

            {batchMode && lastFeedback && !cameraError && (
              <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex justify-center">
                <Badge className="bg-emerald-600/95 text-white shadow-md text-xs py-1 px-2.5 max-w-full truncate">
                  <Check className="mr-1 h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Vừa quét: {lastFeedback}</span>
                </Badge>
              </div>
            )}

            {isStarting && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white text-xs">
                <Camera className="h-6 w-6 animate-pulse text-primary" />
                <span>Đang mở camera...</span>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/95 p-4 text-center">
                <AlertCircle className="h-7 w-7 text-destructive" />
                <p className="text-xs text-foreground leading-relaxed">{cameraError}</p>
              </div>
            )}
          </div>

          {/* Camera Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {devices.length > 1 && !cameraError && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1 text-xs"
                onClick={handleSwitchCamera}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Đổi camera
              </Button>
            )}
            {torchSupported && !cameraError && (
              <Button
                type="button"
                variant={torchOn ? "default" : "outline"}
                size="sm"
                className="flex-1 text-xs"
                onClick={handleToggleTorch}
              >
                <Flashlight className="mr-1.5 h-3.5 w-3.5" />
                {torchOn ? "Tắt đèn" : "Bật đèn"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 text-xs"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
              Chụp / chọn ảnh
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleImageUpload}
            />
          </div>

          {imageError && (
            <p className="text-xs text-destructive flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{imageError}</span>
            </p>
          )}

          {/* Manual Fallback Input */}
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1 border-t">
            <Input
              placeholder="Hoặc nhập mã số sách / barcode (vd: MS-001)..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              className="h-9 text-xs"
            />
            <Button type="submit" size="sm" className="h-9 px-3 text-xs shrink-0">
              {batchMode ? "Thêm" : "Áp dụng"}
            </Button>
          </form>

          {/* Batch Scanned Queue */}
          {batchMode && (
            <div className="rounded-lg border bg-muted/30 p-2.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Danh sách vừa quét ({batchQueue.length})
                </span>
                {batchQueue.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      setBatchQueue([]);
                      setLastFeedback(null);
                      cooldownMapRef.current.clear();
                    }}
                  >
                    <Trash2 className="mr-1 h-3 w-3" />
                    Xoá hết
                  </Button>
                )}
              </div>

              {batchQueue.length === 0 ? (
                <p className="text-[11px] text-muted-foreground text-center py-2">
                  Quét liên tiếp nhiều mã sách — camera sẽ giữ mở để bạn quét tiếp.
                </p>
              ) : (
                <div className="max-h-32 overflow-y-auto space-y-1 pr-0.5">
                  {batchQueue.map((code, idx) => {
                    const preview = resolveLabel?.(code);
                    const isValid = preview ? preview.valid !== false : true;
                    return (
                      <div
                        key={`${code}-${idx}`}
                        className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-xs bg-background ${
                          !isValid ? "border-destructive/40 bg-destructive/5" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">
                            {idx + 1}. {preview ? preview.label : code}
                          </div>
                          {preview?.sublabel && (
                            <div className="text-[10px] text-muted-foreground truncate">
                              {preview.sublabel}
                            </div>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            setBatchQueue((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}

              <Button
                type="button"
                className="w-full h-9 text-xs font-semibold"
                disabled={batchQueue.length === 0}
                onClick={handleConfirmBatch}
              >
                <Check className="mr-1.5 h-4 w-4" />
                Xác nhận danh sách ({batchQueue.length} mã)
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
