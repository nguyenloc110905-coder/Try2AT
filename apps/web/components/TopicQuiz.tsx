'use client';

import { useEffect, useState } from 'react';
import type { AcademyQuizQuestion } from '../lib/academy-types';
import { changeTopicProgress, type TopicProgressEntry } from '../lib/topic-progress';

interface TopicQuizProps {
  slug: string;
  uid?: string;
  questions: AcademyQuizQuestion[];
  previouslyMastered?: boolean;
  onResultSaved?: (entry: TopicProgressEntry) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function TopicQuiz({
  slug,
  uid,
  questions,
  previouslyMastered = false,
  onResultSaved,
}: TopicQuizProps) {
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [savedMastery, setSavedMastery] = useState(previouslyMastered);
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelected({});
    setSaveError(false);
  }, [slug, uid]);

  useEffect(() => {
    setSavedMastery(previouslyMastered);
  }, [previouslyMastered]);

  const answeredCount = Object.keys(selected).length;
  const total = questions.length;
  const correctCount = questions.reduce(
    (sum, q) => (selected[q.id] === q.correctIndex ? sum + 1 : sum),
    0,
  );
  const allAnswered = answeredCount === total && total > 0;
  const isPerfect = allAnswered && correctCount === total;

  function chooseOption(questionId: string, optionIndex: number) {
    if (selected[questionId] !== undefined) return;
    const next = { ...selected, [questionId]: optionIndex };
    setSelected(next);

    if (Object.keys(next).length === total) {
      const score = questions.reduce(
        (sum, q) => (next[q.id] === q.correctIndex ? sum + 1 : sum),
        0,
      );
      void saveResult(score);
    }
  }

  async function saveResult(score: number) {
    if (!uid || saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      const entry = await changeTopicProgress(uid, slug, { kind: 'quiz', score, total });
      setSavedMastery(Boolean(entry.quizMastered));
      onResultSaved?.(entry);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  function resetQuiz() {
    setSelected({});
    setSaveError(false);
  }

  return (
    <div
      style={{
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--card)',
        overflow: 'hidden',
      }}
    >
      {saveError && (
        <p className="form-err" role="alert">
          Could not save the quiz result.{' '}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void saveResult(correctCount)}
          >
            Retry save
          </button>
        </p>
      )}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          padding: '14px 18px',
          borderBottom: '1px solid var(--line)',
          background: 'var(--bg2)',
        }}
      >
        <div>
          <strong style={{ fontSize: '0.96rem', color: 'var(--fg)' }}>
            Interactive Knowledge Check
          </strong>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--muted)' }}>
            Answer all {total} code-review questions correctly to master this topic.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {savedMastery && (
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 7,
                fontSize: '0.76rem',
                fontWeight: 700,
                background: 'var(--success-bg)',
                color: 'var(--success)',
                border: '1px solid rgba(74, 222, 128, 0.35)',
              }}
            >
              ✓ Quiz Mastered
            </span>
          )}
          <span
            style={{
              fontFamily: 'var(--mono)',
              fontSize: '0.82rem',
              fontWeight: 600,
              color: 'var(--muted)',
            }}
          >
            Score: {correctCount}/{total}
          </span>
        </div>
      </div>

      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {questions.map((q, qIdx) => {
          const picked = selected[q.id];
          const isAnswered = picked !== undefined;
          const isCorrect = picked === q.correctIndex;

          return (
            <div
              key={q.id}
              style={{
                padding: 16,
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--line)',
                background: 'var(--bg2)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <p style={{ margin: 0, fontWeight: 600, fontSize: '0.94rem', lineHeight: 1.5 }}>
                  <span
                    style={{ color: 'var(--accent)', fontFamily: 'var(--mono)', marginRight: 8 }}
                  >
                    Q{qIdx + 1}.
                  </span>
                  {q.question}
                </p>
                {isAnswered && (
                  <span
                    style={{
                      flexShrink: 0,
                      padding: '2px 8px',
                      borderRadius: 7,
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      background: isCorrect ? 'var(--success-bg)' : 'var(--danger-bg)',
                      color: isCorrect ? 'var(--success)' : 'var(--danger)',
                    }}
                  >
                    {isCorrect ? 'Correct' : 'Review'}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {q.options.map((opt, optIdx) => {
                  const isPicked = picked === optIdx;
                  const isRightOption = optIdx === q.correctIndex;
                  let borderColor = 'var(--line)';
                  let bg = 'var(--card)';
                  if (isAnswered && isRightOption) {
                    borderColor = 'var(--success)';
                    bg = 'var(--success-bg)';
                  } else if (isAnswered && isPicked && !isRightOption) {
                    borderColor = 'var(--danger)';
                    bg = 'var(--danger-bg)';
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={!uid || isAnswered || saving}
                      onClick={() => chooseOption(q.id, optIdx)}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 10,
                        width: '100%',
                        minWidth: 0,
                        overflowWrap: 'anywhere',
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${borderColor}`,
                        background: bg,
                        color: 'var(--fg)',
                        cursor: isAnswered ? 'default' : 'pointer',
                        fontSize: '0.88rem',
                        lineHeight: 1.45,
                        transition: 'border-color 140ms ease, background 140ms ease',
                      }}
                    >
                      <span
                        style={{
                          flexShrink: 0,
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          fontFamily: 'var(--mono)',
                          border: `1px solid ${borderColor}`,
                          background: 'var(--bg2)',
                          color:
                            isAnswered && isRightOption
                              ? 'var(--success)'
                              : isAnswered && isPicked
                                ? 'var(--danger)'
                                : 'var(--muted)',
                        }}
                      >
                        {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                      </span>
                      <span style={{ minWidth: 0 }}>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div
                  role="status"
                  style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    borderLeft: `3px solid ${isCorrect ? 'var(--success)' : 'var(--danger)'}`,
                    background: 'var(--card)',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                    color: 'var(--fg)',
                  }}
                >
                  <strong style={{ color: isCorrect ? 'var(--success)' : 'var(--danger)' }}>
                    {isCorrect ? 'Correct: ' : 'Explanation: '}
                  </strong>
                  {q.explanation}
                </div>
              )}
            </div>
          );
        })}

        {allAnswered && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              border: `1px solid ${isPerfect ? 'var(--success)' : 'var(--warn)'}`,
              background: isPerfect ? 'var(--success-bg)' : 'var(--bg2)',
            }}
          >
            <div>
              <strong style={{ color: isPerfect ? 'var(--success)' : 'var(--fg)' }}>
                {isPerfect
                  ? `Perfect score (${correctCount}/${total}) — Topic quiz mastered!`
                  : `You scored ${correctCount}/${total}. Review the explanations above and retry to master this topic.`}
              </strong>
            </div>
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={resetQuiz}>
              Retake quiz
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
