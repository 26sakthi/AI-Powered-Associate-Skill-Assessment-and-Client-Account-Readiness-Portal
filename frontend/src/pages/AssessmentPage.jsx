import { ArrowRight, Loader2, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  EmptyLine,
  Notice,
  PageHeader,
  ResourceList,
  SectionHeading,
  TopicBarRow,
} from '../components/ui';
import { api } from '../lib/api';
import { describeError, formatScore, generateUuid } from '../lib/utils';

const LETTERS = 'ABCDEFGH';

export function AssessmentPage({ selectedAccount, selectedAssociate, onNavigate }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [answers, setAnswers] = useState({});
  const [skillFilter, setSkillFilter] = useState('ALL');
  const [requestId, setRequestId] = useState(() => generateUuid());

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    setAnswers({});
    setResult(null);
    setSubmitError('');
    setSkillFilter('ALL');
    setRequestId(generateUuid());

    if (!selectedAccount || !selectedAssociate) {
      setQuestions([]);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    api
      .getQuestions(selectedAssociate.selected_account_id)
      .then((data) => {
        if (!cancelled) setQuestions(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setQuestions([]);
          setLoadError(err);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedAssociate?.id, selectedAssociate?.selected_account_id, selectedAccount?.id]);

  const groupedBySkill = useMemo(() => {
    const map = new Map();
    for (const q of questions) {
      if (!map.has(q.skill)) map.set(q.skill, []);
      map.get(q.skill).push(q);
    }
    return Array.from(map.entries());
  }, [questions]);

  const skills = useMemo(() => groupedBySkill.map(([skill]) => skill), [groupedBySkill]);
  const answeredCount = useMemo(
    () => questions.filter((q) => answers[q.id] !== undefined).length,
    [questions, answers]
  );

  const visibleGroups =
    skillFilter === 'ALL' ? groupedBySkill : groupedBySkill.filter(([skill]) => skill === skillFilter);

  const handleSelectOption = (questionId, optionIndex) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
    if (submitError) setSubmitError('');
  };

  const handleSubmit = async () => {
    if (!selectedAssociate) return;
    setSubmitting(true);
    setSubmitError('');

    const payload = {
      request_id: requestId,
      associate_id: selectedAssociate.id,
      account_id: selectedAssociate.selected_account_id,
      answers: questions
        .filter((q) => answers[q.id] !== undefined)
        .map((q) => ({ question_id: q.id, selected_option: answers[q.id] })),
    };

    try {
      const saved = await api.submitAssessment(payload);
      setResult(saved);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSubmitError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleNewAttempt = () => {
    setAnswers({});
    setResult(null);
    setSubmitError('');
    setRequestId(generateUuid());
  };

  if (!selectedAssociate || !selectedAccount) {
    return (
      <div>
        <PageHeader
          eyebrow="Evaluation · 60% weight"
          title="MCQ assessment"
          description="Auto-graded technical test covering each required skill of the target account."
        />
        <EmptyLine
          title="Select an associate first"
          description="Choose an associate from the sidebar or Associates page to load their account's question set."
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
    <div className="max-w-3xl">
      <PageHeader
        eyebrow="Evaluation · 60% weight"
        title="MCQ assessment"
        description={`${selectedAssociate.name} · ${selectedAccount.account_name}`}
        actions={
          result && (
            <>
              <Button variant="secondary" onClick={handleNewAttempt}>
                <RotateCcw className="h-3.5 w-3.5" />
                New attempt
              </Button>
              <Button onClick={() => onNavigate('interview')}>
                Mock interview
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </>
          )
        }
      />

      {loading && (
        <div className="flex items-center gap-2 py-12 font-mono text-xs text-ink-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" />
          loading questions…
        </div>
      )}

      {loadError && !loading && (
        <Notice tone="warning" title="Assessment unavailable">
          {describeError(loadError)}
        </Notice>
      )}

      {/* Results Sheet */}
      {result && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">
                Saved · Attempt #{result.id}
              </p>
              <p className="mt-1 text-sm text-ink-secondary">
                Contributes 60% to the final readiness score.
              </p>
            </div>
            <p className="font-mono text-4xl font-medium tabular-nums tracking-[-0.03em] text-ink">
              {formatScore(result.score)}
            </p>
          </div>

          <section>
            <SectionHeading title="Topic breakdown" meta="ticks at 50% and 60%" />
            <div className="divide-y divide-line border-b border-line">
              {Object.entries(result.topic_scores || {}).map(([skill, score]) => (
                <TopicBarRow key={skill} label={skill} score={score} />
              ))}
            </div>
          </section>

          <section>
            <SectionHeading
              title="Weak topics"
              meta={`${result.weak_topics.length} flagged`}
            />
            {result.weak_topics.length === 0 ? (
              <p className="text-[13px] text-[#166534]">
                None flagged — all required skills are present and scored 60% or above.
              </p>
            ) : (
              <p className="text-[13px] text-ink">{result.weak_topics.join(', ')}</p>
            )}
          </section>

          {Object.keys(result.recommended_resources || {}).length > 0 && (
            <section>
              <SectionHeading title="Recommended revision" />
              <ResourceList resources={result.recommended_resources} />
            </section>
          )}
        </div>
      )}

      {/* Exam Paper View */}
      {!loading && !loadError && !result && questions.length > 0 && (
        <div>
          {/* Filter Tabs + Progress */}
          <div className="mb-6 space-y-3 border-b border-line pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  onClick={() => setSkillFilter('ALL')}
                  className={`pb-0.5 transition ${
                    skillFilter === 'ALL'
                      ? 'border-b border-ink font-medium text-ink'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  All ({questions.length})
                </button>
                {skills.map((skill) => {
                  const list = groupedBySkill.find(([s]) => s === skill)?.[1] || [];
                  const done = list.filter((q) => answers[q.id] !== undefined).length;
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => setSkillFilter(skill)}
                      className={`pb-0.5 transition ${
                        skillFilter === skill
                          ? 'border-b border-ink font-medium text-ink'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {skill} <span className="font-mono text-[10.5px] text-ink-muted">{done}/{list.length}</span>
                    </button>
                  );
                })}
              </div>
              <span className="font-mono text-xs tabular-nums text-ink">
                {answeredCount}/{questions.length} answered
              </span>
            </div>

            <div className="h-[2px] w-full bg-surface-rail">
              <div
                className="h-full bg-ink transition-all duration-200"
                style={{ width: `${(answeredCount / questions.length) * 100}%` }}
              />
            </div>
          </div>

          {submitError && (
            <Notice tone="error" className="mb-6">
              {submitError}
            </Notice>
          )}

          <div className="space-y-10">
            {visibleGroups.map(([skill, items]) => (
              <section key={skill}>
                <SectionHeading
                  title={skill}
                  meta={`${items.filter((q) => answers[q.id] !== undefined).length}/${items.length}`}
                />
                <div className="divide-y divide-line">
                  {items.map((question, idx) => {
                    const selected = answers[question.id];
                    return (
                      <div key={question.id} className="py-5">
                        <p className="text-[14px] font-medium leading-snug text-ink">
                          <span className="mr-2.5 font-mono text-xs font-normal text-ink-muted">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {question.question_text}
                        </p>
                        <div className="mt-3.5 space-y-1.5 pl-7">
                          {question.options.map((option, optIdx) => {
                            const checked = selected === optIdx;
                            return (
                              <label
                                key={`${question.id}-${optIdx}`}
                                className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-[13px] transition-colors ${
                                  checked
                                    ? 'border-ink bg-surface-subtle font-medium text-ink'
                                    : 'border-line bg-white text-ink-secondary hover:border-line-strong hover:text-ink'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`q-${question.id}`}
                                  checked={checked}
                                  onChange={() => handleSelectOption(question.id, optIdx)}
                                  className="sr-only"
                                />
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono text-[10.5px] ${
                                    checked
                                      ? 'border-ink bg-ink text-white'
                                      : 'border-line-strong text-ink-muted'
                                  }`}
                                >
                                  {LETTERS[optIdx] || optIdx + 1}
                                </span>
                                <span>{option}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
            <p className="text-xs text-ink-secondary">
              {answeredCount < questions.length
                ? `${questions.length - answeredCount} unanswered ${
                    questions.length - answeredCount === 1 ? 'question' : 'questions'
                  } will be marked incorrect.`
                : 'All questions answered.'}
            </p>
            <Button onClick={handleSubmit} loading={submitting} size="lg">
              Submit assessment
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
