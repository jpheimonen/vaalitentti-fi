/**
 * Candidate photo with fallback placeholder.
 * No layout breakage when the photo is missing — a brutalist placeholder
 * with the candidate's initials is shown instead.
 */
export interface CandidatePhotoProps {
  /** URL of the candidate's photo, or undefined for placeholder. */
  photoUrl?: string;
  /** Full name of the candidate (used for alt text and initials). */
  name: string;
}

export function CandidatePhoto({ photoUrl, name }: CandidatePhotoProps) {
  const initials = name
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase()
    .slice(0, 2);

  if (photoUrl) {
    return (
      <div className="aspect-square w-full overflow-hidden border-[3px] border-brutal-gray bg-brutal-dark">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoUrl}
          alt={name}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  // Fallback placeholder — initials on a dark background
  return (
    <div className="flex aspect-square w-full items-center justify-center border-[3px] border-brutal-gray bg-brutal-dark">
      <span
        className="text-2xl font-black text-brutal-muted md:text-3xl"
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {initials}
      </span>
    </div>
  );
}
