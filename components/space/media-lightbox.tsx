"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { takeOverPlayback, type PlaybackSnapshot } from "@/hooks/use-audio-playback";
import type { FileRecord } from "@/hooks/use-file-list";
import { ImageView } from "@/components/space/image-view";
import { LightboxShell } from "@/components/space/lightbox-shell";
import { RecordPlayer } from "@/components/space/record-player";
import { screenFade } from "@/lib/animations";
import { isAudioFile } from "@/lib/utils";

export interface OpenFile extends PlaybackSnapshot {
  id: string;
}

export type ViewableFile = FileRecord & { signed_url: string };

interface MediaLightboxProps {
  files: ViewableFile[];
  openFile: OpenFile | null;
  onOpenFileChange: (file: OpenFile | null) => void;
  onDownload: (file: FileRecord) => void;
  downloadingId: string | null;
}

const STOPPED: PlaybackSnapshot = { time: 0, playing: false };

export function openViewer(file: ViewableFile): OpenFile {
  const playback = isAudioFile(file.mime_type) ? takeOverPlayback(file.signed_url) : STOPPED;
  return { id: file.id, ...playback };
}

function carryPlayback(from: ViewableFile, to: ViewableFile): PlaybackSnapshot {
  const left = isAudioFile(from.mime_type) ? takeOverPlayback(from.signed_url) : null;
  if (!isAudioFile(to.mime_type)) return STOPPED;
  if (left) return { time: 0, playing: left.playing };
  const onCard = takeOverPlayback(to.signed_url);
  return onCard.playing ? onCard : STOPPED;
}

export function MediaLightbox({
  files,
  openFile,
  onOpenFileChange,
  onDownload,
  downloadingId,
}: MediaLightboxProps) {
  const openIndex = openFile ? files.findIndex((f) => f.id === openFile.id) : -1;
  const current = openFile && openIndex >= 0 ? { file: files[openIndex], resume: openFile } : null;
  const [lastShown, setLastShown] = useState<{ file: ViewableFile; resume: OpenFile } | null>(null);
  if (current && (current.file !== lastShown?.file || current.resume !== lastShown.resume)) {
    setLastShown(current);
  }
  const shown = current ?? lastShown;
  const file = shown?.file ?? null;
  const index = file ? files.findIndex((f) => f.id === file.id) : -1;
  const isAudio = Boolean(file && isAudioFile(file.mime_type));
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (openFile && openIndex === -1) onOpenFileChange(null);
  }, [openFile, openIndex, onOpenFileChange]);

  function step(delta: number) {
    if (files.length < 2 || openIndex < 0) return;
    const from = files[openIndex];
    const next = files[(openIndex + delta + files.length) % files.length];
    const recordLeaves = isAudioFile(from.mime_type) && !isAudioFile(next.mime_type);
    if (recordLeaves && document.activeElement?.closest("[data-record]")) popupRef.current?.focus();
    onOpenFileChange({ id: next.id, ...carryPlayback(from, next) });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!isAudio || e.key !== " " || e.repeat) return;
    if ((e.target as HTMLElement).closest("button, a, [data-player-control]")) return;
    e.preventDefault();
    playButtonRef.current?.click();
  }

  return (
    <LightboxShell
      open={Boolean(current)}
      item={file}
      index={index}
      count={files.length}
      onClose={() => onOpenFileChange(null)}
      onStep={step}
      onDownload={() => file && onDownload(file)}
      downloading={file ? downloadingId === file.id : false}
      onKeyDown={handleKeyDown}
      popupRef={popupRef}
      initialFocus={isAudio ? playButtonRef : popupRef}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {shown && (
          <motion.div
            key={isAudio ? "record" : shown.file.id}
            variants={screenFade}
            initial={isAudio ? "hidden" : false}
            animate="visible"
            exit="exit"
          >
            {isAudio ? (
              <RecordPlayer
                clip={shown.file}
                src={shown.file.signed_url}
                resume={shown.resume}
                open={Boolean(current)}
                playButtonRef={playButtonRef}
                speed={speed}
                onSpeedChange={setSpeed}
              />
            ) : (
              <ImageView
                src={shown.file.signed_url}
                filename={shown.file.filename}
                loaded={loadedId === shown.file.id}
                onLoad={() => setLoadedId(shown.file.id)}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </LightboxShell>
  );
}
