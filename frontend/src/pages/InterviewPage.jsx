import { ArrowRight, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Button,
  EmptyLine,
  FieldLabel,
  Notice,
  PageHeader,
  SectionHeading,
} from '../components/ui';
import { api } from '../lib/api';
import { describeError, formatScore, formatTimestamp, generateUuid } from '../lib/utils';

const EMPTY_QA = () => [{ question: '', answer: '' }];

export function InterviewPage({ selectedAccount, selectedAssociate, onNavigate }) {
  const [qaLog, setQaLog] = useState(EMPTY_QA);
  const [trainerScore, setTrainerScore] = useState(75);
  const [feedback, setFeedback] = useState('');
  const [requestId, setRequestId] = useState(() => generateUuid());

  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setError('');
    setSuccess('');
    setRequestId(generateUuid());

    if (!selectedAssociate || !selectedAccount) {
      setLatest(null);
      return;
    }

    let cancelled = false;
    setLoadingLatest(true);

    api
      .getInterview(selectedAssociate.id, selectedAssociate.selected_account_id)
      .then((data) => {
        if (!cancelled) setLatest(data);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 404) setLatest(null);
        else setError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingLatest(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedAssociate?.id, selectedAssociate?.selected_account_id, selectedAccount?.id]);

  const updateRow = (index, field, value) => {
    setQaLog((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const addRow = () => {
    if (qaLog.length >= 30) return;
    setQaLog((prev) => [...prev, { question: '', answer: '' }]);
  };

  const removeRow = (index) => {
    if (qaLog.length <= 1) return;
    setQaLog((prev) => prev.filter((_, i) => i !== index));
  };

  const handleResetNew = () => {
    setQaLog(EMPTY_QA());
    setTrainerScore(75);
    setFeedback('');
    setError('');
    setSuccess('');
    setRequestId(generateUuid());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanedQa = qaLog
      .map((row) => ({ question: row.question.trim(), answer: row.answer.trim() }))
      .filter((row) => row.question || row.answer);

    if (cleanedQa.length === 0) {
      setError('Add at least one question and answer.');
      return;
    }
    if (cleanedQa.some((row) => !row.question || !row.answer)) {
      setError('Each Q&A entry requires both a question and an answer.');
      return;
    }
    const scoreNum = Number(trainerScore);
    if (!Number.isInteger(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      setError('Trainer score must be a whole number from 0 to 100.');
      return;
    }
    if (!feedback.trim()) {
      setError('Add trainer feedback before saving.');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await api.saveInterview({
        request_id: requestId,
        associate_id: selectedAssociate.id,
        account_id: selectedAssociate.selected_account_id,
        qa_log: cleanedQa,
        trainer_score: scoreNum,
        feedback: feedback.trim(),
      });
      setLatest(saved);
      setSuccess(`Saved mock interview #${saved.id}.`);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!selectedAssociate || !selectedAccount) {
    return (
      <div>
        <PageHeader
          eyebrow="Evaluation · 40% weight"
          title="Mock interview"
          description="Record trainer Q&A notes, score, and qualitative feedback."
        />
        <EmptyLine
          title="Select an associate first"
          description="Choose an associate to record or inspect their trainer mock interview."
          action={
            <Button onClick={() => onNavigate('associates')}>
              Go to associates
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Evaluation · 40% weight"
        title="Mock interview"
        description={`${selectedAssociate.name} · ${selectedAccount.account_name}`}
        actions={
          <>
            <Button variant="secondary" onClick={handleResetNew}>
              <RotateCcw className="h-3.5 w-3.5" />
              New entry
            </Button>
            <Button onClick={() => onNavigate('readiness')}>
              Readiness report
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </>
        }
      />

      <form onSubmit={handleSubmit} className="grid gap-10 lg:grid-cols-[1fr_320px]">
        {/* Left: Q&A Notepad */}
        <div className="space-y-6">
          {error && <Notice tone="error">{error}</Notice>}
          {success && <Notice tone="success">{success}</Notice>}

          <section>
            <SectionHeading
              title="Q&A transcript"
              meta={`${qaLog.length}/30 entries`}
              action={
                <button
                  type="button"
                  onClick={addRow}
                  disabled={qaLog.length >= 30}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                  Add entry
                </button>
              }
            />

            <div className="divide-y divide-line border-b border-line">
              {qaLog.map((row, idx) => (
                <div key={idx} className="space-y-2.5 py-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-ink-muted">
                      Q{String(idx + 1).padStart(2, '0')}
                    </span>
                    {qaLog.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[#991b1b] hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={2000}
                    value={row.question}
                    onChange={(e) => updateRow(idx, 'question', e.target.value)}
                    placeholder="Question asked"
                    className="h-9 w-full rounded-md border border-line-strong bg-white px-3 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={row.answer}
                    onChange={(e) => updateRow(idx, 'answer', e.target.value)}
                    placeholder="Associate response summary"
                    className="w-full rounded-md border border-line-strong bg-white px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Scoring Rail + Latest Saved Record */}
        <div className="space-y-8">
          <section className="border border-line bg-surface-subtle p-5 space-y-4">
            <SectionHeading title="Scoring" />

            <div>
              <FieldLabel htmlFor="trainer-score" meta={`${trainerScore}%`}>
                Trainer score
              </FieldLabel>
              <div className="flex items-center gap-3">
                <input
                  id="trainer-score"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={trainerScore}
                  onChange={(e) => setTrainerScore(Number(e.target.value))}
                  className="hairline-range flex-1"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={trainerScore}
                  onChange={(e) =>
                    setTrainerScore(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="h-8 w-16 rounded border border-line-strong bg-white px-2 text-center font-mono text-xs tabular-nums text-ink focus:border-ink"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="trainer-feedback">Feedback</FieldLabel>
              <textarea
                id="trainer-feedback"
                rows={4}
                maxLength={2000}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Strengths, gaps, and readiness notes…"
                className="w-full rounded-md border border-line-strong bg-white px-3 py-2 text-[13px] text-ink placeholder:text-ink-muted focus:border-ink"
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              Save interview
            </Button>
          </section>

          <section>
            <SectionHeading
              title="Latest saved"
              meta={latest ? `#${latest.id}` : 'none'}
            />
            {loadingLatest ? (
              <div className="flex items-center gap-2 py-4 font-mono text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" />
                loading…
              </div>
            ) : !latest ? (
              <p className="text-[12.5px] text-ink-muted">
                No mock interview logged for {selectedAssociate.name} yet.
              </p>
            ) : (
              <div className="space-y-4 text-[12.5px]">
                <div className="flex items-baseline justify-between border-b border-line pb-2.5">
                  <span className="font-mono text-[11px] text-ink-muted">
                    {formatTimestamp(latest.created_at)}
                  </span>
                  <span className="font-mono text-lg font-medium tabular-nums text-ink">
                    {formatScore(latest.trainer_score)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed text-ink-secondary">
                  {latest.feedback}
                </p>
                <div className="divide-y divide-line border-t border-line">
                  {(latest.qa_log || []).map((entry, idx) => (
                    <div key={idx} className="py-2.5">
                      <p className="font-medium text-ink">{entry.question}</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-ink-secondary">
                        {entry.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </form>
    </div>
  );
}
