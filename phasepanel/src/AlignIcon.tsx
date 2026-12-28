const shapes = {
  left: 'M3 2v16M6 5h11v3.5H6zM6 11.5h7V15H6z',
  right: 'M17 2v16M3 5h11v3.5H3zM7 11.5h7V15H7z',
  top: 'M2 3h16M5 6h3.5v11H5zM11.5 6H15v7h-3.5z',
  bottom: 'M2 17h16M5 3h3.5v11H5zM11.5 7H15v7h-3.5z',
  horizontal: 'M2 2v16M18 2v16M5 6h3v8H5zM12 6h3v8h-3z',
  vertical: 'M2 2h16M2 18h16M6 5h8v3H6zM6 12h8v3H6z',
};

/** Pictograms for arranging tiles; the button around it carries the name. */
export function AlignIcon({ shape }: { shape: keyof typeof shapes }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d={shapes[shape]} />
    </svg>
  );
}
