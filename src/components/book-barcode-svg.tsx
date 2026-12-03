import { useMemo } from "react";
import { buildBarcodeRuns, encodeBarcode } from "@/lib/barcode";
import { cn } from "@/lib/utils";

interface BookBarcodeSvgProps {
  value: string;
  showText?: boolean;
  barHeight?: number;
  guardExtra?: number;
  fontSize?: number;
  className?: string;
}

/**
 * Renders a spec-compliant crisp 1D barcode (EAN-13 or Code 128) as SVG.
 */
export function BookBarcodeSvg({
  value,
  showText = true,
  barHeight = 44,
  guardExtra = 5,
  fontSize = 9,
  className,
}: BookBarcodeSvgProps) {
  const trimmed = value.trim();

  const layout = useMemo(() => {
    if (!trimmed) return null;
    const encoded = encodeBarcode(trimmed);
    const totalModules = encoded.modules.length;
    const effectiveGuardExtra = encoded.format === "EAN13" ? guardExtra : 0;
    const textAreaHeight = showText ? fontSize + 6.5 : 0;
    const totalHeight = barHeight + Math.max(effectiveGuardExtra, textAreaHeight);
    const runs = buildBarcodeRuns(encoded.modules, encoded.guardMask);
    return {
      encoded,
      totalModules,
      effectiveGuardExtra,
      totalHeight,
      runs,
    };
  }, [trimmed, showText, barHeight, guardExtra, fontSize]);

  if (!layout) return null;

  const { encoded, totalModules, effectiveGuardExtra, totalHeight, runs } = layout;
  const textY = barHeight + fontSize + 1.5;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${totalModules} ${totalHeight}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      role="img"
      aria-label={`Barcode ${encoded.displayText}`}
      className={cn("block w-full h-full bg-white select-none", className)}
    >
      <rect x={0} y={0} width={totalModules} height={totalHeight} fill="#ffffff" />
      {runs.map((run) => (
        <rect
          key={run.x}
          x={run.x}
          y={0}
          width={run.width}
          height={run.isGuard ? barHeight + effectiveGuardExtra : barHeight}
          fill="#000000"
        />
      ))}
      {showText &&
        (encoded.format === "EAN13" ? (
          <>
            <text
              x={5.5}
              y={textY}
              fontFamily="'Courier New', monospace"
              fontSize={fontSize}
              fontWeight="700"
              textAnchor="middle"
              fill="#000000"
            >
              {encoded.displayText[0]}
            </text>
            <text
              x={35}
              y={textY}
              fontFamily="'Courier New', monospace"
              fontSize={fontSize}
              fontWeight="700"
              textAnchor="middle"
              fill="#000000"
            >
              {encoded.displayText.slice(1, 7)}
            </text>
            <text
              x={82}
              y={textY}
              fontFamily="'Courier New', monospace"
              fontSize={fontSize}
              fontWeight="700"
              textAnchor="middle"
              fill="#000000"
            >
              {encoded.displayText.slice(7, 13)}
            </text>
          </>
        ) : (
          <text
            x={totalModules / 2}
            y={textY}
            fontFamily="'Courier New', monospace"
            fontSize={fontSize}
            fontWeight="700"
            textAnchor="middle"
            fill="#000000"
          >
            {encoded.displayText}
          </text>
        ))}
    </svg>
  );
}
