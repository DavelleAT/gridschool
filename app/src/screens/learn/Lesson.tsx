export default function Lesson({ id, step }: { id: string; step?: string | undefined }) {
  return <h1 id="screen-title">{id + (step ?? '')}</h1>;
}
