// Draws the sounds away from the page, so a finger never waits for one.
import { draw, type Ask } from './tune';

self.onmessage = ({ data }: MessageEvent<{ id: number; ask: Ask; rate: number }>) => {
  const samples = draw(data.ask, data.rate);
  self.postMessage({ id: data.id, samples }, { transfer: [samples.buffer] });
};
