/** A small outlined bin, drawn in the text colour. */
export function TrashIcon() {
  return (
    <svg
      className="trash-icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9h6.6L12 4M6.7 6.5v4M9.3 6.5v4" />
    </svg>
  );
}
