/** Render the fox head from the phone app's mascot as a decorative web avatar. */
export function MentorAvatar() {
  return (
    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-flame-soft">
      <svg viewBox="22 9 82 82" width="36" height="36" aria-hidden="true">
        <path d="M32 48 34 14 53 30Q67 25 79 30L95 16 94 51Q98 70 81 81L61 87Q39 83 30 68Z" fill="#ec7000" />
        <path d="M38 37V22L48 32ZM83 32 91 23 90 39Z" fill="#9e4d27" />
        <path d="M31 58Q42 65 54 62Q66 68 79 61L95 55Q94 75 76 81L61 85Q39 81 31 68Z" fill="#f9e8d3" />
        <path d="M70 68Q78 72 85 67" fill="none" stroke="#493a39" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M89 59 96 57Q97 62 91 63Z" fill="#493a39" />
        <circle cx="53" cy="54" r="2.3" fill="#34313c" />
        <circle cx="77" cy="52" r="2.3" fill="#34313c" />
      </svg>
    </span>
  );
}
