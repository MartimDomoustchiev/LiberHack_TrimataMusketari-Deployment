import { describe, expect, it, vi } from 'vitest';
import {
  idle, lessonVoiceItems, nextUtterance, parseVoicePosition, pickVoice, positionFor, questionVoiceItem,
  reducePlayback, resumeCursor, sentenceStart, shouldSave, type VoiceItem,
} from '../src/features/learn/voice/model';
import { createPlayer } from '../src/features/learn/voice/useLessonVoice';

// Exercise the hook's playback driver in Node with a fake speech adapter.
vi.mock('expo-router', () => ({}));
vi.mock('expo-speech', () => ({}));
vi.mock('react-native', () => ({}));
vi.mock('../src/features/learn/voice/api', () => ({}));

const items = lessonVoiceItems([
  { id: 'sec1', heading: 'Layout', body: 'Formatting <code>', speakable: 'First sentence. Second sentence.' },
  { id: 'sec2', heading: 'Applied', body: 'Body from an older lesson.', speakable: '' },
]);

describe('lesson voice text', () => {
  it('reads the heading, followed by speakable text or the original body when speakable is empty', () => {
    expect(items).toEqual([
      { mode: 'lesson', id: 'sec1', heading: 'Layout', text: 'First sentence. Second sentence.' },
      { mode: 'lesson', id: 'sec2', heading: 'Applied', text: 'Body from an older lesson.' },
    ]);
    const playing = reducePlayback(idle, { type: 'play', saved: null }, items);
    expect(nextUtterance(items, playing, 4000)?.text).toBe('Layout');
    const headingDone = reducePlayback(playing, { type: 'done', end: null }, items);
    expect(nextUtterance(items, headingDone, 4000)?.text).toBe('First sentence. Second sentence.');
  });

  it('speaks only the prompt and labelled options, using the spoken blank from the lesson language', () => {
    const question = {
      id: 'ex-7', prompt: 'A ___ is a box.', options: ['Div', 'Span', 'List'], answer: 0,
      explain: 'Div is the correct answer.', concept: 'html',
    };
    expect(questionVoiceItem(question, 0, 'en')).toEqual({
      mode: 'exercise', id: 'ex-7', heading: '', text: 'A blank is a box.\nA) Div, B) Span, C) List',
    });
    expect(questionVoiceItem({ prompt: 'Това е ___.', options: ['Да', 'Не'] }, 2, 'bg')).toEqual({
      mode: 'exercise', id: 'q3', heading: '', text: 'Това е празно място.\nА) Да, Б) Не',
    });
  });

  it('prefers the exact locale, then a voice for the same language', () => {
    const voices = [
      { identifier: 'gb', language: 'en-GB' },
      { identifier: 'bg', language: 'bg' },
      { identifier: 'us', language: 'EN_us' },
    ];
    expect(pickVoice(voices, 'en')).toBe(voices[2]);
    expect(pickVoice(voices, 'bg')).toBe(voices[1]);
    expect(pickVoice(voices.slice(0, 1), 'bg')).toBeNull();
  });

  it('splits long utterances at a sentence boundary within the platform limit', () => {
    const long: VoiceItem[] = [{ mode: 'lesson', id: 's1', heading: '', text: 'First. Second. Third.' }];
    const state = reducePlayback(idle, { type: 'play', saved: null }, long);
    const first = nextUtterance(long, state, 11);
    expect(first).toEqual({ text: 'First. ', start: 0, end: 7 });
    const second = reducePlayback(state, { type: 'done', end: first!.end }, long);
    expect(nextUtterance(long, second, 11)).toEqual({ text: 'Second. ', start: 7, end: 15 });
  });
});

describe('voice positions', () => {
  it('uses the section ID for reading and includes the question ID for an exercise', () => {
    expect(positionFor(items[0], 0)).toEqual({ mode: 'lesson', sectionId: 'sec1', charIndex: 0 });
    const question = questionVoiceItem({ id: 'quiz-1', prompt: 'Ready?', options: ['Yes', 'No'] }, 0, 'en');
    expect(positionFor(question, 4)).toEqual({
      mode: 'exercise', sectionId: 'quiz-1', questionId: 'quiz-1', charIndex: 4,
    });
    expect(positionFor({ ...items[0], id: '' }, 0)).toBeNull();
    expect(positionFor(items[0], -1)).toBeNull();
  });

  it('rejects bad IDs, offsets and modes from the bridge', () => {
    const valid = { mode: 'lesson', sectionId: 'sec1', charIndex: 3 };
    expect(parseVoicePosition(valid)).toEqual(valid);
    for (const change of [
      { sectionId: ' ' }, { sectionId: 0 }, { sectionId: 'x'.repeat(21) }, { charIndex: -1 }, { charIndex: 1.5 },
      { charIndex: 100_001 }, { charIndex: '3' }, { mode: 'exercise' }, { mode: 'other' }, { unrelated: true },
      { mode: 'exercise', questionId: '' },
    ]) {
      expect(parseVoicePosition({ ...valid, ...change })).toBeNull();
    }
  });

  it('resumes inside a section, advances from its end, and falls back from a removed or finished section', () => {
    expect(sentenceStart(items[0].text, 14)).toBe(0); // punctuation stays with the first sentence
    expect(resumeCursor(items, positionFor(items[0], 22))).toEqual({ index: 0, charIndex: 16 });
    expect(resumeCursor(items, positionFor(items[0], items[0].text.length))).toEqual({ index: 1, charIndex: 0 });
    expect(resumeCursor(items, positionFor(items[1], items[1].text.length))).toBeNull();
    const old = positionFor({ ...items[0], id: 'removed' }, 22);
    expect(resumeCursor(items, old)).toBeNull();
    expect(reducePlayback(idle, { type: 'play', saved: old }, items))
      .toMatchObject({ cursor: { index: 0, charIndex: 0 }, headingPending: true });
  });

  it('uses an exercise position only for the matching question', () => {
    const question = questionVoiceItem({ id: 'quiz-1', prompt: 'Ready?', options: ['Yes', 'No'] }, 0, 'en');
    const position = positionFor(question, 9);
    expect(resumeCursor(items, position)).toBeNull();
    expect(resumeCursor([{ ...question, id: 'quiz-2' }], position)).toBeNull();
    expect(resumeCursor([question], position)).toEqual({ index: 0, charIndex: 7 });
  });

  it('throttles periodic saves at the four-second boundary and allows immediate checkpoints', () => {
    expect(shouldSave(100, 4099)).toBe(false);
    expect(shouldSave(100, 4100)).toBe(true);
    expect(shouldSave(100, 4101)).toBe(true);
    expect(shouldSave(100, 101, true)).toBe(true);
  });
});

describe('speech playback', () => {
  const voice = { identifier: 'en', language: 'en_US' };

  function playerFor(segments = items) {
    type Options = Parameters<Parameters<typeof createPlayer>[1]['speak']>[1];
    const speak = vi.fn<(text: string, options: Options) => void>();
    const stop = vi.fn(async () => {});
    const publish = vi.fn<Parameters<typeof createPlayer>[3]>();
    const save = vi.fn<Parameters<typeof createPlayer>[4]>();
    const player = createPlayer(segments, {
      speak, stop, maxSpeechInputLength: 4000, getAvailableVoicesAsync: async () => [voice],
    }, { current: Promise.resolve() }, publish, save);
    const callbacks = () => speak.mock.lastCall![1];
    return { player, speak, stop, publish, save, callbacks };
  }

  it('goes from idle to speaking, pauses at the latest boundary, and continues at the sentence start', async () => {
    const { player, speak, stop, publish, save, callbacks } = playerFor();
    player.halt('stop');
    expect(stop).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();

    await player.play(voice, null);
    expect(speak).toHaveBeenLastCalledWith('Layout', expect.objectContaining({ voice: 'en', language: 'en-US' }));
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'speaking' }));
    callbacks().onDone();
    const old = callbacks();
    old.onBoundary({ charIndex: 22 });
    player.halt('pause');
    expect(stop).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'paused' }));
    expect(save).toHaveBeenLastCalledWith({ mode: 'lesson', sectionId: 'sec1', charIndex: 22 });

    old.onDone();
    old.onBoundary({ charIndex: 24 });
    expect(speak).toHaveBeenCalledTimes(2);
    await player.play(voice, null); // Continue uses the in-memory cursor even if saving failed.
    expect(speak).toHaveBeenLastCalledWith('Second sentence.', expect.anything());
    callbacks().onBoundary({ charIndex: 7 });
    player.halt('stop');
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'stopped' }));
    expect(save).toHaveBeenLastCalledWith({ mode: 'lesson', sectionId: 'sec1', charIndex: 23 });
  });

  it('continues with the first body sentence if the heading already finished and no boundaries arrived', async () => {
    const { player, speak, callbacks } = playerFor();
    await player.play(voice, null);
    callbacks().onDone();
    player.halt('pause');
    await player.play(voice, null);
    expect(speak).toHaveBeenLastCalledWith(items[0].text, expect.anything());
  });

  it('automatically starts the next section and checkpoints both ends without any word boundaries', async () => {
    const { player, speak, publish, save, callbacks } = playerFor();
    await player.play(voice, null);
    callbacks().onDone(); // heading one
    callbacks().onDone(); // body one
    expect(save).toHaveBeenLastCalledWith(positionFor(items[0], items[0].text.length));
    expect(speak).toHaveBeenLastCalledWith('Applied', expect.anything());
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'speaking', cursor: { index: 1, charIndex: 0 } }));
    callbacks().onDone(); // heading two
    callbacks().onDone(); // body two
    expect(save).toHaveBeenLastCalledWith(positionFor(items[1], items[1].text.length));
    expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'finished' }));
    expect(speak).toHaveBeenCalledTimes(4);
  });

  it('ignores stale speech callbacks and waits for a native stop before restarting', async () => {
    const { player, speak, stop, callbacks } = playerFor();
    let finishedStopping!: () => void;
    stop.mockImplementationOnce(() => new Promise<void>(resolve => { finishedStopping = resolve; }));
    await player.play(voice, null);
    callbacks().onDone();
    const stale = callbacks();
    stale.onBoundary({ charIndex: 22 });
    player.halt('pause');
    const continued = player.play(voice, null);
    stale.onDone();
    stale.onStopped();
    expect(speak).toHaveBeenCalledTimes(2);
    finishedStopping();
    await continued;
    expect(speak).toHaveBeenLastCalledWith('Second sentence.', expect.anything());
  });

  it('throttles boundary checkpoints while retaining the latest word for a stop', async () => {
    const now = vi.spyOn(Date, 'now');
    try {
      const { player, save, callbacks } = playerFor();
      await player.play(voice, null);
      callbacks().onDone();
      now.mockReturnValue(100);
      callbacks().onBoundary({ charIndex: 6 });
      now.mockReturnValue(4099);
      callbacks().onBoundary({ charIndex: 16 });
      expect(save).toHaveBeenCalledTimes(1);
      now.mockReturnValue(4100);
      callbacks().onBoundary({ charIndex: 23 });
      expect(save).toHaveBeenCalledTimes(2);
      callbacks().onBoundary({ charIndex: 25 });
      player.halt('stop');
      expect(save).toHaveBeenCalledTimes(3);
      expect(save).toHaveBeenLastCalledWith(positionFor(items[0], 25));
    } finally {
      now.mockRestore();
    }
  });
});
