import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DEFAULT_LOOK } from '../users/user.js';
import { UpdateLookDto } from './look.dto.js';

async function errors(input: unknown) {
  return validate(plainToInstance(UpdateLookDto, input), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

describe('UpdateLookDto', () => {
  it('accepts a complete look from the fixed palettes', async () => {
    await expect(errors({ look: DEFAULT_LOOK })).resolves.toEqual([]);
  });

  it('rejects arbitrary colors', async () => {
    const result = await errors({
      look: { ...DEFAULT_LOOK, shirt: '#abcdef' },
    });
    expect(result[0].children?.[0].property).toBe('shirt');
  });

  it('requires the look object', async () => {
    const result = await errors({});
    expect(result[0].property).toBe('look');
  });
});
