import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MAX_SLIDE_ANSWER_CHARS, SlideDraftDto } from './assistant.dto.js';

describe('SlideDraftDto', () => {
  const makeDto = (answers: { experience: string; special: string }) =>
    plainToInstance(SlideDraftDto, { title: 'Chegada', answers });

  it('accepts the two named answers when at least one is nonblank', async () => {
    await expect(
      validate(makeDto({ experience: '', special: 'A trilha' })),
    ).resolves.toHaveLength(0);
  });

  it('rejects two blank answers', async () => {
    await expect(
      validate(makeDto({ experience: ' ', special: '\t' })),
    ).resolves.not.toHaveLength(0);
  });

  it('rejects an answer longer than 120 characters', async () => {
    await expect(
      validate(
        makeDto({
          experience: 'x'.repeat(MAX_SLIDE_ANSWER_CHARS + 1),
          special: '',
        }),
      ),
    ).resolves.not.toHaveLength(0);
  });

  it('rejects missing named answer fields', async () => {
    const dto = plainToInstance(SlideDraftDto, {
      title: 'Chegada',
      answers: { experience: 'feliz' },
    });
    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
