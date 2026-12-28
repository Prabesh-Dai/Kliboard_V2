import { TiltSurface } from "@/components/space/tilt-surface";
import { Skeleton } from "@/components/ui/skeleton";

interface ImageViewProps {
  src: string;
  filename: string;
  loaded: boolean;
  onLoad: () => void;
}

export function ImageView({ src, filename, loaded, onLoad }: ImageViewProps) {
  return (
    <div className="relative flex items-center justify-center [perspective:1200px]">
      {!loaded && <Skeleton className="absolute size-48 rounded-lg" />}
      <TiltSurface
        className={`rounded-lg transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-0"}`}
      >
        <img
          src={src}
          alt={filename}
          draggable={false}
          onLoad={onLoad}
          className="block max-h-[calc(100dvh-10rem)] max-w-[calc(100vw-3rem)] object-contain md:max-w-[calc(100vw-10rem)]"
        />
      </TiltSurface>
    </div>
  );
}
