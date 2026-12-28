export function Waveform({ peaks, className }: { peaks: number[]; className?: string }) {
  const slot = 100 / peaks.length;
  const barW = slot * 0.55;
  return (
    <svg className={className} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden>
      {peaks.map((p, i) => {
        const h = Math.max(0.6, p * 24);
        const y = 12 - h / 2;
        const x = i * slot + (slot - barW) / 2;
        return <rect key={i} x={x} y={y} width={barW} height={h} rx="0.3" />;
      })}
    </svg>
  );
}
