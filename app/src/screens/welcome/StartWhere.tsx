// "Start where?" (C3, approved mock 15 Dec): Welcome's "I know sudoku" opens one short choice of level, in Play's own
// level rows. Basics starts at Scanning (no "How sudoku works"); a later level is reached by passing the check from the
// level before it (all but one right). Missing it starts the player on that level instead, losing nothing.
import { useState } from 'react';
import { CHECKPOINTS, GROUPS } from '../../engine';
import { markIntro, useSaveActions } from '../../save';
import { hrefFor } from '../../shell/router';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { OptionTiles } from '../../ui/Switch';
import { lessonHref } from '../links';
import { idOf, nameOf } from '../learn/model';
import '../play/Play.css';
import './StartWhere.css';

/** The levels a player can start at: the four with a check before the next (Final step comes after Expert). */
const LEVELS = CHECKPOINTS.map((c) => GROUPS[c.level]?.[0] ?? '');

/** The check a level is reached by: the one from the level before it. */
const checkTo = (level: number) => CHECKPOINTS[level - 1];

export function StartWhere() {
  const save = useSaveActions();
  const [pick, setPick] = useState(0);
  const check = checkTo(pick);
  const from = check ? (LEVELS[check.level] ?? '') : '';
  const n = check?.plan.length ?? 0;
  const first = GROUPS[0]?.[2][0];
  const go = (href: string) => {
    save.update(markIntro('skipped'));
    window.location.hash = href;
  };
  return (
    <div className="play-setup welcome-where">
      <ScreenHeader
        title="Start where?"
        leading={
          <IconButton label="Back" href={hrefFor('welcome')}>
            <IconBack />
          </IconButton>
        }
      />
      <p className="welcome-where-lead">To skip ahead, pass a short check from the level before.</p>
      <Card as="section" className="play-setup-card">
        <OptionTiles
          label="Start at"
          className="play-levels"
          choices={LEVELS.map((name, k) => ({
            value: String(k),
            label: name,
            sub: k === 0 ? 'Start from the first lesson' : `Pass the ${LEVELS[k - 1] ?? ''} check first`,
          }))}
          value={String(pick)}
          onChange={(v) => {
            setPick(Number(v));
          }}
        />
      </Card>
      <p className="welcome-where-what" aria-live="polite">
        {check ? (
          <>
            <b>{n} questions</b> on the {from} skills. Get {n - 1} right and {LEVELS[pick]} opens. If not, you start
            with {from}.
          </>
        ) : (
          <>
            Five short lessons, starting with <b>{first !== undefined ? nameOf(first) : 'Scanning'}</b>. Good if it’s
            been a while.
          </>
        )}
      </p>
      {check ? (
        <>
          <Button
            className="play-start"
            onClick={() => {
              go(hrefFor('learn', 'checkpoint', check.id, 'start'));
            }}
          >
            Take the {from} check
          </Button>
          <p className="play-setup-note">You can take any level’s check later, from Learn.</p>
        </>
      ) : (
        <Button
          className="play-start"
          onClick={() => {
            go(lessonHref(first !== undefined ? idOf(first) : 'scan'));
          }}
        >
          Start with Basics
        </Button>
      )}
    </div>
  );
}
