// Another tab has Gridschool open, and saves: this one can still be read, but it doesn't save until it's asked to.
import { RESTORE_MESSAGES, useSaveStatus } from '../save';
import { Note } from '../ui/Note';

export function OtherTab({ className }: { className?: string }) {
  const { writer, takeOver } = useSaveStatus();
  if (writer !== 'elsewhere') return null;
  return (
    <Note action={{ label: 'Use this tab', onClick: takeOver }} {...(className ? { className } : {})}>
      {RESTORE_MESSAGES.otherTab}
    </Note>
  );
}
