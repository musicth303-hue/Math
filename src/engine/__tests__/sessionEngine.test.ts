import { describe, expect, it } from 'vitest';
import {
  applyRatingDelta,
  calculateQuestionScore,
  calculateRatingDelta,
  checkAnswer,
  summarizeSession,
} from '../sessionEngine';
import type { MathQuestion } from '../types';

const sampleQuestion: MathQuestion = {
  id: 'q1',
  mode: 'arithmetic',
  level: 10,
  prompt: '19 × 6',
  inputType: 'number',
  answer: '114',
  explain: '19 × 6 = 20 × 6 − 6 = 114',
};

describe('sessionEngine', () => {
  it('checks numeric answers forgiving whitespace and unicode minus', () => {
    expect(checkAnswer(sampleQuestion, '114')).toBe(true);
    expect(checkAnswer(sampleQuestion, ' 114 ')).toBe(true);
    expect(checkAnswer({ ...sampleQuestion, answer: '-12' }, '−12')).toBe(true);
    expect(checkAnswer(sampleQuestion, '115')).toBe(false);
    expect(checkAnswer(sampleQuestion, '')).toBe(false);
  });

  it('scores faster and higher-combo correct answers higher, zero on wrong', () => {
    expect(
      calculateQuestionScore({ correct: false, combo: 5, responseMs: 900, level: 20 })
    ).toBe(0);

    const slow = calculateQuestionScore({
      correct: true,
      combo: 1,
      responseMs: 9000,
      level: 10,
    });
    const fastCombo = calculateQuestionScore({
      correct: true,
      combo: 6,
      responseMs: 1800,
      level: 10,
    });
    expect(slow).toBeGreaterThan(0);
    expect(fastCombo).toBeGreaterThan(slow);
  });

  it('increases rating on high accuracy + fast reflex and decreases on low accuracy', () => {
    const up = calculateRatingDelta({
      mode: 'arithmetic',
      currentRating: 12,
      accuracy: 92,
      avgResponseMs: 2500,
      totalAnswered: 12,
    });
    expect(up).toBeGreaterThan(0);

    const down = calculateRatingDelta({
      mode: 'arithmetic',
      currentRating: 12,
      accuracy: 40,
      avgResponseMs: 7000,
      totalAnswered: 10,
    });
    expect(down).toBeLessThan(0);

    const tooShort = calculateRatingDelta({
      mode: 'arithmetic',
      currentRating: 12,
      accuracy: 100,
      avgResponseMs: 1000,
      totalAnswered: 1,
    });
    expect(tooShort).toBe(0);
  });

  it('clamps rating between 0 and 40', () => {
    expect(applyRatingDelta(1, -5)).toBe(0);
    expect(applyRatingDelta(39, 5)).toBe(40);
    expect(applyRatingDelta(15, 2)).toBe(17);
  });

  it('summarizes session stats and captures wrong or slow questions for review', () => {
    const q2: MathQuestion = {
      ...sampleQuestion,
      id: 'q2',
      prompt: '14 + 9',
      answer: '23',
      explain: '14 + 10 − 1 = 23',
    };
    const q3: MathQuestion = {
      ...sampleQuestion,
      id: 'q3',
      prompt: '25 × 8',
      answer: '200',
      explain: '25 × 4 × 2 = 200',
    };

    const summary = summarizeSession({
      mode: 'arithmetic',
      ratingBefore: 10,
      durationSec: 60,
      attempts: [
        { question: sampleQuestion, userAnswer: '114', correct: true, responseMs: 2000, score: 120 },
        { question: q2, userAnswer: '24', correct: false, responseMs: 3000, score: 0 },
        { question: q3, userAnswer: '200', correct: true, responseMs: 8500, score: 100 },
      ],
    });

    expect(summary.totalCount).toBe(3);
    expect(summary.correctCount).toBe(2);
    expect(summary.accuracy).toBe(67);
    expect(summary.avgResponseMs).toBe(4500);
    expect(summary.totalScore).toBe(220);
    expect(summary.maxCombo).toBe(1);
    expect(summary.reviewItems.map((r) => r.question.id)).toEqual(['q2', 'q3']);
  });
});
