/** Three dots that bounce one after the other: someone (the tutor, the interviewer) is writing. Decorative. */
export function TypingDots({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`g-dots ${className}`}>
      <i /><i /><i />
    </span>
  );
}
