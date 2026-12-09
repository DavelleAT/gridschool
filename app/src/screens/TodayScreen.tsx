import { hrefFor } from '../shell/router';
import { IconButton } from '../ui/IconButton';
import { IconGear } from '../ui/icons';
import { Placeholder } from '../ui/Placeholder';
import { ScreenHeader } from '../ui/ScreenHeader';

export default function TodayScreen() {
  return (
    <>
      <ScreenHeader
        title="Today"
        action={
          <IconButton label="Settings" href={hrefFor('settings')} className="screen-action-phone">
            <IconGear />
          </IconButton>
        }
      />
      <Placeholder>Today’s three and your next lesson will show up here.</Placeholder>
    </>
  );
}
