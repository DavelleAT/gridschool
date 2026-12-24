// The mark: a number (the ink square) that sees along its row and column, and the open square (pink). Its own colors,
// the same in light and dark; public/icons/mark.svg is the same drawing.
export const Logo = () => (
  <svg viewBox="0 0 90 90" aria-hidden="true" focusable="false">
    <path fill="#22cb90" d="M0 0h90v90H0z" />
    <path fill="#b9f0d7" d="M0 15h90v22H0zM15 0h22v90H15z" />
    <path fill="#08221a" d="M15 15h22v22H15z" />
    <path fill="#e0116b" d="M53 53h22v22H53z" />
  </svg>
);
