// Sending, with what to say when the link was only copied. True once it's on its way.
import { useToast } from '../../ui/useToast';
import { shareIt, type Parcel } from './share';

export function useShare(): (parcel: Parcel) => Promise<boolean> {
  const toast = useToast();
  return async (parcel) => {
    const done = await shareIt(parcel);
    if (done === 'copied') toast('Link copied.');
    if (done === 'failed') toast('Couldn’t copy the link.');
    return done === 'shared' || done === 'copied';
  };
}
