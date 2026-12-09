import { IconButton } from '../../ui/IconButton';
import { IconBack } from '../../ui/icons';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { settingsHref } from '../links';

/** A Settings page's header: Back to Settings and the page's title. */
export function SubHeader({ title }: { title: string }) {
  return (
    <ScreenHeader
      title={title}
      leading={
        <IconButton label="Back to Settings" href={settingsHref()}>
          <IconBack />
        </IconButton>
      }
    />
  );
}
