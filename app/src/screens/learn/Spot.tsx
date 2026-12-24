// Spot practice, #/learn/<id>/spot: one skill's stream of boards, against the clock.
import { hrefFor } from '../../shell/router';
import { spotEndWords } from '../../engine';
import type { StageProps } from './Lesson';
import { RestPage } from './RestPage';
import { SpotStream } from './SpotStream';

export default function Spot({ t, readOnly }: StageProps) {
  const [, line = ''] = spotEndWords(t);
  return (
    <SpotStream
      t={t}
      readOnly={readOnly}
      ended={
        <RestPage
          t={t}
          title="Nothing left to spot"
          line={line}
          main={{ label: 'Back to Learn', href: hrefFor('learn') }}
        />
      }
    />
  );
}
