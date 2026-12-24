// Note style: two tiles, each a square drawn the way it will look, both holding the same four numbers. The chosen one is
// outlined in ink with a filled green square; the other's square is hollow.
import { CornerCenterNotes, FullNotes } from '../../ui/board/Notes';
import '../../ui/board/Board.css';
import type { NoteStyle } from '../../save';
import { PictureTiles } from '../../ui/Switch';

const FULL = new Set([1, 2, 5, 8]);

export function NoteStylePick({ value, onChange }: { value: NoteStyle; onChange: (value: NoteStyle) => void }) {
  return (
    <div className="settings-notes">
      <h3>Note style</h3>
      <PictureTiles
        label="Note style"
        value={value}
        onChange={onChange}
        choices={[
          {
            value: 'full',
            label: 'Full',
            art: (
              <span className="settings-notes-sq">
                <FullNotes has={(d) => FULL.has(d)} />
              </span>
            ),
          },
          {
            value: 'marks',
            label: 'Corner and center',
            art: (
              <span className="settings-notes-sq">
                <CornerCenterNotes corner={[2, 5]} center={[1, 8]} />
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
