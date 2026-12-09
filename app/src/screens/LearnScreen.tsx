import { hrefFor } from '../shell/router';
import { IconButton } from '../ui/IconButton';
import { IconGear } from '../ui/icons';
import { Placeholder } from '../ui/Placeholder';
import { ScreenHeader } from '../ui/ScreenHeader';

export default function LearnScreen() {
  return (
    <>
      <ScreenHeader
        title="Your path"
        action={
          <IconButton label="Settings" href={hrefFor('settings')} className="screen-action-phone">
            <IconGear />
          </IconButton>
        }
      />
      <Placeholder>Your path through every skill will show up here.</Placeholder>
    </>
  );
}
