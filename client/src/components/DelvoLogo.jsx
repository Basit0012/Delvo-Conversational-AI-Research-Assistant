/**
 * Delvo mark: a citation bracket "[" and a bowl ")" that together read as a D,
 * with one square ink dot inside: the source an answer points back to.
 *
 * variant="tile"  (default) the mark on a rounded tile. Colours follow the theme:
 *                 --color-primary for the tile, --color-on-primary for the ink,
 *                 --logo-dot for the dot (defaults to the ink colour).
 * variant="glyph" the bare mark in currentColor, for places that already have a frame.
 */
const MARK_PATHS = {
  bracket: 'M13 9.5H9.5V22.5H13',
  bowl: 'M16 9.5H16.5A6.5 6.5 0 0 1 16.5 22.5H16',
  dot: { x: 15.5, y: 14.5, size: 3 },
};

function Glyph({ ink, dot }) {
  return (
    <>
      <path d={MARK_PATHS.bracket} fill="none" stroke={ink} strokeWidth="3" strokeLinejoin="miter" />
      <path d={MARK_PATHS.bowl} fill="none" stroke={ink} strokeWidth="3" />
      <rect x={MARK_PATHS.dot.x} y={MARK_PATHS.dot.y} width={MARK_PATHS.dot.size} height={MARK_PATHS.dot.size} fill={dot} />
    </>
  );
}

export const DelvoLogo = ({ size = 32, variant = 'tile', className = '' }) => {
  if (variant === 'glyph') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="6 6 20 20"
        width={size}
        height={size}
        className={`delvo-brand-logo ${className}`}
        aria-hidden="true"
      >
        <Glyph ink="currentColor" dot="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={`delvo-brand-logo ${className}`}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="var(--color-primary, #0075DE)" />
      <Glyph
        ink="var(--color-on-primary, #FFFFFF)"
        dot="var(--logo-dot, var(--color-on-primary, #FFFFFF))"
      />
    </svg>
  );
};

export default DelvoLogo;
