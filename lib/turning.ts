export interface PolarPoint {
  angle: number;
  distance: number;
}

export function fromCentre(element: Element, clientX: number, clientY: number): PolarPoint {
  const rect = element.getBoundingClientRect();
  const x = clientX - rect.left - rect.width / 2;
  const y = clientY - rect.top - rect.height / 2;
  return {
    angle: (Math.atan2(y, x) * 180) / Math.PI,
    distance: Math.hypot(x, y) / (rect.width / 2),
  };
}

export function shortestTurn(from: number, to: number): number {
  return ((((to - from + 180) % 360) + 360) % 360) - 180;
}
