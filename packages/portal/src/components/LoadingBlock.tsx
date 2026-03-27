/**
 * Brutalist loading indicator — pulsing blocks with bold text.
 *
 * No generic spinners. Raw, on-brand loading states that feel like
 * the system is working hard, not politely waiting.
 */

interface LoadingBlockProps {
  /** The message to display while loading */
  message: string;
}

export function LoadingBlock({ message }: LoadingBlockProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-16">
      {/* Pulsing blocks */}
      <div className="flex gap-2">
        <div
          className="h-4 w-4 bg-accent-red"
          style={{ animation: 'brutal-pulse 1.2s ease-in-out infinite' }}
        />
        <div
          className="h-4 w-4 bg-accent-yellow"
          style={{ animation: 'brutal-pulse 1.2s ease-in-out 0.2s infinite' }}
        />
        <div
          className="h-4 w-4 bg-accent-blue"
          style={{ animation: 'brutal-pulse 1.2s ease-in-out 0.4s infinite' }}
        />
      </div>

      {/* Message */}
      <p
        className="text-lg font-bold uppercase tracking-widest text-brutal-muted"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {message}
      </p>
    </div>
  );
}
