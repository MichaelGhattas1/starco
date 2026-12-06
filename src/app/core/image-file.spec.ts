import { describe, expect, it } from 'vitest';
import { firstLogoProblem, firstPhotoProblem } from './image-file';

describe('image file validation', () => {
  it('does not reject a photo or logo for type, size, or dimensions', async () => {
    const file = new File([new Uint8Array([1])], 'wide-logo.gif', { type: 'image/gif' });

    await expect(firstLogoProblem([file])).resolves.toBeNull();
    await expect(firstPhotoProblem([file])).resolves.toBeNull();
  });
});
