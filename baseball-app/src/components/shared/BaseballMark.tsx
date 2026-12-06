/** App mark: a baseball in the same line style as the Lucide icons. */
export function BaseballMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="9.25" />
      <path d="M6.2 4.8c1.9 2 3 4.5 3 7.2s-1.1 5.2-3 7.2" />
      <path d="M17.8 4.8c-1.9 2-3 4.5-3 7.2s1.1 5.2 3 7.2" />
      <path d="M7.4 7.6l1.4-.6M8.6 10.4l1.5-.2M8.6 13.6l1.5.2M7.4 16.4l1.4.6" />
      <path d="M16.6 7.6l-1.4-.6M15.4 10.4l-1.5-.2M15.4 13.6l-1.5.2M16.6 16.4l-1.4.6" />
    </svg>
  );
}
