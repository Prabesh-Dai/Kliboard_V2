export interface WashLine {
  text: string;
  changed: boolean;
}

export function getChangedLines(previous: string, next: string): WashLine[] {
  const before = previous.split("\n");
  const after = next.split("\n");

  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start] === after[start]
  ) {
    start++;
  }

  let endBefore = before.length - 1;
  let endAfter = after.length - 1;
  while (
    endBefore >= start &&
    endAfter >= start &&
    before[endBefore] === after[endAfter]
  ) {
    endBefore--;
    endAfter--;
  }

  return after.map((text, index) => ({
    text,
    changed: index >= start && index <= endAfter,
  }));
}
