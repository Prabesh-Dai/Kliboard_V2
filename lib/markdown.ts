const MD_PATTERNS = [
  /^#{1,6}\s/m,
  /\*\*.+?\*\*/,
  /\[.+?\]\(.+?\)/,
  /^[-*+]\s/m,
  /^\d+\.\s/m,
  /^```/m,
  /^>\s/m,
  /^---$/m,
  /!\[.*?\]\(.*?\)/,
  /\|.+\|.+\|/,
];

export function hasMarkdown(text: string): boolean {
  return MD_PATTERNS.some((pattern) => pattern.test(text));
}
