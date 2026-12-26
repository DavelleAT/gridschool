// The name that goes with a puzzle you send: how it's shown, the box it's typed in, and its row in Settings.
import { useState } from 'react';
import { inOurFonts, typedName } from '../../engine';
import { readDares, setDareName, useSave, useSaveActions } from '../../save';
import { Dialog } from '../../ui/Dialog';
import { LinkRow } from '../../ui/Rows';
import './dare.css';

/** Somebody's name. One letter the app's fonts lack, and all of it is in the phone's own font. */
export const Name = ({ name }: { name: string }) =>
  inOurFonts(name) ? name : <span className="dare-other-font">{name}</span>;

/** `slot`: the empty place where the name goes, on your own time. */
export function NameField({
  value,
  onChange,
  slot = false,
}: {
  value: string;
  onChange: (name: string) => void;
  slot?: boolean;
}) {
  const label = 'Your name';
  return (
    <input
      className={`dare-name ${slot ? 'is-slot' : 'is-box'}${inOurFonts(value) ? '' : ' dare-other-font'}`}
      type="text"
      value={value}
      placeholder={label}
      aria-label={label}
      autoComplete="given-name"
      autoCapitalize="words"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      size={slot ? Math.max(label.length + 1, value.length) : 1}
      onChange={(e) => {
        // a letter still being put together on the keyboard is left alone until it's whole
        const making = (e.nativeEvent as Partial<InputEvent>).isComposing;
        onChange(making ? e.target.value.slice(0, 40) : typedName(e.target.value));
      }}
      onCompositionEnd={(e) => {
        onChange(typedName(e.currentTarget.value));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
      }}
    />
  );
}

export function NameRow() {
  const { name } = useSave(readDares);
  const { update } = useSaveActions();
  const [typed, setTyped] = useState<string | null>(null);
  const close = () => {
    if (typed !== null && typed !== name) update(setDareName(typed));
    setTyped(null);
  };
  return (
    <>
      <LinkRow
        title="Your name"
        sub={name ? <Name name={name} /> : 'None'}
        onClick={() => {
          setTyped(name);
        }}
      />
      <Dialog open={typed !== null} title="Your name" onClose={close} actions={[{ label: 'Done', onClick: close }]}>
        <p>Goes with a puzzle you send.</p>
        <NameField value={typed ?? ''} onChange={setTyped} />
      </Dialog>
    </>
  );
}
