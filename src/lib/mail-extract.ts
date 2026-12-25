// Pulls the things a person needs out of an email body: links to open and short numeric codes to type.
// Used by the demo mailbox so the Super Admin can click the link or copy the code without reading the whole message.

const LINK = /https?:\/\/[^\s<>"']+/g;
const CODE = /(?<![\w.-])\d{4,8}(?![\w-])(?!\.\d)/g;

export function extractLinks(text: string): string[] {
  const found = (text.match(LINK) ?? []).map((l) => l.replace(/[.,;:!?)\]]+$/, ""));
  return [...new Set(found)];
}

/** Standalone 4 to 8 digit numbers, such as a one-time code. Digits inside links, dates or longer numbers are ignored. */
export function extractCodes(text: string): string[] {
  const withoutLinks = text.replace(LINK, " ");
  return [...new Set(withoutLinks.match(CODE) ?? [])];
}
