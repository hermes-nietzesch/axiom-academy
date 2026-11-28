import React from 'react';

function renderBackticks(segment: string, keyPrefix: string) {
  const codeParts = segment.split(/(`[^`]+`)/g);
  return codeParts.map((cp, i) => {
    if (cp.startsWith('`') && cp.endsWith('`') && cp.length >= 2) {
      return <code key={`${keyPrefix}-${i}`}>{cp.slice(1, -1)}</code>;
    }
    return <React.Fragment key={`${keyPrefix}-${i}`}>{cp}</React.Fragment>;
  });
}

/**
 * Safely renders lightweight inline `code` and **bold** spans (including `code` inside **bold**)
 * from curriculum text without raw HTML injection.
 */
export function InlineCodeText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
          return <strong key={idx}>{renderBackticks(part.slice(2, -2), `b-${idx}`)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
          return <code key={idx}>{part.slice(1, -1)}</code>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}
