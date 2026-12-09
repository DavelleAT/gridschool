// A plain card saying a screen isn't built yet. Remove each use as the real screen lands (step 5).
import './Placeholder.css';

export function Placeholder({ children }: { children: string }) {
  return (
    <section className="placeholder-card">
      <p>{children}</p>
    </section>
  );
}
