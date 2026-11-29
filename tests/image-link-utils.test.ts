import { describe, expect, it } from 'vitest';
import {
  resizeAndPadBox,
  sliceTensor,
} from '../packages/image-link/src/imageutils';

describe('@hyperlink-experiments/image-link imageutils', () => {
  it('resizeAndPadBox fits square, portrait, and landscape boxes preserving aspect ratio', () => {
    expect(resizeAndPadBox({ w: 500, h: 500 }, { w: 1024, h: 1024 })).toEqual({
      x: 0,
      y: 0,
      w: 1024,
      h: 1024,
    });

    expect(resizeAndPadBox({ w: 500, h: 1000 }, { w: 1024, h: 1024 })).toEqual({
      x: 256,
      y: 0,
      w: 512,
      h: 1024,
    });

    expect(resizeAndPadBox({ w: 1000, h: 500 }, { w: 1024, h: 1024 })).toEqual({
      x: 0,
      y: 256,
      w: 1024,
      h: 512,
    });
  });

  it('sliceTensor extracts the requested mask plane by stride', () => {
    const cpuData = new Float32Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const tensor = { dims: [1, 2, 2, 2], cpuData };

    expect(Array.from(sliceTensor(tensor, 0))).toEqual([1, 2, 3, 4]);
    expect(Array.from(sliceTensor(tensor, 1))).toEqual([5, 6, 7, 8]);
  });
});
