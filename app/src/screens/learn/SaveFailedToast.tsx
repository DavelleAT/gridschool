// saveFailed: the device refused the latest changes (they're only in memory). A calm toast, once each time it starts.
import { useEffect } from 'react';
import { useSaveStatus } from '../../save';
import { IconOffline } from '../../ui/icons';
import { useToast } from '../../ui/useToast';

export function SaveFailedToast() {
  const { saveFailed } = useSaveStatus();
  const toast = useToast();
  useEffect(() => {
    if (saveFailed)
      toast('Couldn’t save on this device. Your progress is kept while this tab is open.', <IconOffline />);
  }, [saveFailed, toast]);
  return null;
}
