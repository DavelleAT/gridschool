// Sits in the shell and watches the address. React calls getSnapshotBeforeUpdate with the old screen still on the page:
// that's when a motion takes its picture. The new screen then mounts as it always did.
import { Component } from 'react';
import type { Route } from '../shell/router';
import { arrive, leave } from './index';
import type { Trip } from './trip';

interface Props {
  to: Route;
  /** the address without a sheet over it: a sheet is no trip */
  page: string;
}

export class Travel extends Component<Props> {
  override getSnapshotBeforeUpdate(was: Readonly<Props>): Trip | null {
    return was.page === this.props.page ? null : leave(was.to, this.props.to);
  }
  override componentDidUpdate(was: Readonly<Props>, _state: unknown, trip: Trip | null): void {
    if (was.page !== this.props.page) arrive(trip);
  }
  override render() {
    return null;
  }
}
