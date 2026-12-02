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
import { Camera, Flashlight, ImagePlus, QrCode, RefreshCw, AlertCircle } from "lucide-react";

interface BookQrScannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onScanned: (rawValue: string) => void;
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

export function BookQrScannerDialog({
  open,
  onOpenChange,
  onScanned,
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

  const controlsRef = useRef<IScannerControls | null>(null);
  const handledRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onScannedRef = useRef(onScanned);
  const onOpenChangeRef = useRef(onOpenChange);

  onScannedRef.current = onScanned;
  onOpenChangeRef.current = onOpenChange;

  const completeScan = useCallback(
    (value: string) => {
      const trimmed = value.trim();
      if (!trimmed || handledRef.current) return;
      handledRef.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(50);
        } catch {
          // Ignore vibrate errors on unsupported browsers.
        }
      }
      controlsRef.current?.stop();
      controlsRef.current = null;
      BrowserCodeReader.releaseAllStreams();
      stopVideoElementStream(videoEl);
      onOpenChangeRef.current(false);
      onScannedRef.current(trimmed);
    },
    [videoEl],
  );

  useEffect(() => {
    if (!open) {
      handledRef.current = false;
      setCameraError(null);
      setImageError(null);
      setTorchOn(false);
      setTorchSupported(false);
      setManualCode("");
      controlsRef.current?.stop();
      controlsRef.current = null;
      BrowserCodeReader.releaseAllStreams();
      stopVideoElementStream(videoEl);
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
            completeScan(result.getText());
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
      controlsRef.current?.stop();
      controlsRef.current = null;
      BrowserCodeReader.releaseAllStreams();
      stopVideoElementStream(videoEl);
    };
  }, [open, videoEl, selectedDeviceId, completeScan]);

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
      completeScan(result.getText());
    } catch {
      setImageError("Không đọc được mã QR/barcode từ ảnh đã chọn. Vui lòng thử ảnh rõ nét hơn.");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    completeScan(manualCode);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[calc(100vw-1.5rem)] p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <QrCode className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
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
                <div className="relative h-48 w-48 rounded-lg border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
                  <span className="absolute -top-0.5 -left-0.5 h-5 w-5 border-t-4 border-l-4 border-primary rounded-tl-md" />
                  <span className="absolute -top-0.5 -right-0.5 h-5 w-5 border-t-4 border-r-4 border-primary rounded-tr-md" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 border-b-4 border-l-4 border-primary rounded-bl-md" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 border-b-4 border-r-4 border-primary rounded-br-md" />
                </div>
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
              Áp dụng
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
