// The loading animation, in the style of Windows: five small dots glide across, speed up through the middle and
// slow down at the ends, one after another. Pure CSS (transform and opacity only), so it stays smooth on a busy
// computer, and it shows still dots for people who asked their system for reduced motion.
export function DotsLoader({ label }: { label?: string }) {
  return (
    <div className="win-dots-wrap" aria-hidden={label ? undefined : true}>
      <div className="win-dots">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</div>
      {label ? <p className="win-dots-label">{label}</p> : null}
    </div>
  );
}
