import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  SlideAnswersDto,
  SlideDto,
  SlideOrderDto,
  StoryCreateDto,
  StoryTitleDto,
} from './stories.dto.js';

describe('story DTOs', () => {
  it('limits story titles', async () => {
    expect(
      await validate(Object.assign(new StoryTitleDto(), { title: '' })),
    ).not.toHaveLength(0);
    expect(
      await validate(
        Object.assign(new StoryTitleDto(), { title: 'A'.repeat(81) }),
      ),
    ).not.toHaveLength(0);
    expect(
      await validate(Object.assign(new StoryTitleDto(), { title: '   ' })),
    ).not.toHaveLength(0);
  });

  it('requires all three trip answers to create a story', async () => {
    const trip = {
      destination: 'Rio',
      highlight: 'o Cristo',
      special: 'o mar',
    };
    const create = (body: object) =>
      validate(plainToInstance(StoryCreateDto, { title: 'Rio', ...body }));
    expect(await create({ trip })).toHaveLength(0);
    expect(await create({})).not.toHaveLength(0);
    expect(await create({ trip: { ...trip, special: '  ' } })).not.toHaveLength(
      0,
    );
    expect(
      await create({ trip: { ...trip, highlight: 'x'.repeat(101) } }),
    ).not.toHaveLength(0);
  });

  it('accepts the two slide answers blank or short, but not too long', async () => {
    const valid = Object.assign(
      new SlideDto(),
      slideBody({ experience: 'a', special: '' }),
    );
    expect(await validate(valid)).toHaveLength(0);
    const blank = Object.assign(
      new SlideDto(),
      slideBody({ experience: '', special: '   ' }),
    );
    expect(await validate(blank)).toHaveLength(0);
    const invalid = Object.assign(
      new SlideDto(),
      slideBody({ experience: '', special: 'x'.repeat(121) }),
    );
    expect(await validate(invalid)).not.toHaveLength(0);
  });

  it('allows a blank text while the story is put together', async () => {
    const dto = Object.assign(
      new SlideDto(),
      slideBody({ experience: '', special: '' }),
      { text: '' },
    );
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects whitespace-only required slide content', async () => {
    const dto = Object.assign(
      new SlideDto(),
      slideBody({ experience: 'feliz', special: '' }),
      { title: ' ' },
    );
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('only accepts UUIDs in an order', async () => {
    const order = Object.assign(new SlideOrderDto(), { ids: ['not-an-id'] });
    expect(await validate(order)).not.toHaveLength(0);
    const tooMany = Object.assign(new SlideOrderDto(), {
      ids: Array.from(
        { length: 31 },
        (_, index) =>
          `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      ),
    });
    expect(await validate(tooMany)).not.toHaveLength(0);
  });
});

function slideBody(answers: { experience: string; special: string }) {
  return {
    title: 'Chegada',
    place: 'Condado',
    lng: -46.6,
    lat: -23.5,
    text: 'Uma aventura.',
    answers: Object.assign(new SlideAnswersDto(), answers),
  };
}
