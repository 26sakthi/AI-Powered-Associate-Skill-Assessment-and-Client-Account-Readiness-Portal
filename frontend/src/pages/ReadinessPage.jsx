import { ArrowRight, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  EmptyLine,
  Notice,
  PageHeader,
  ResourceList,
  SectionHeading,
  StatusDot,
  TopicBarRow,
} from '../components/ui';
import { api } from '../lib/api';
import { describeError, formatScore } from '../lib/utils';

export function ReadinessPage({ selectedAccount, selectedAssociate, onNavigate }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [tipsData, setTipsData] = useState(null);
  const [tipsLoading, setTipsLoading] = useState(false);
  const [tipsError, setTipsError] = useState('');

  const loadReport = useCallback(async () => {
    if (!selectedAssociate || !selectedAccount) {
      setReport(null);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.getReadiness(
        selectedAssociate.id,
        selectedAssociate.selected_account_id
      );
      setReport(data);
    } catch (err) {
      setReport(null);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [selectedAssociate, selectedAccount]);

  useEffect(() => {
    setTipsData(null);
    setTipsError('');
    loadReport();
  }, [loadReport]);

  const handleGenerateTips = async () => {
    if (!selectedAssociate) return;
    setTipsLoading(true);
    setTipsError('');
    try {
      const data = await api.getRevisionTips(
        selectedAssociate.id,
        selectedAssociate.selected_account_id
      );
      setTipsData(data);
    } catch (err) {
      setTipsError(describeError(err));
    } finally {
      setTipsLoading(false);
    }
  };

  if (!selectedAssociate || !selectedAccount) {
    return (
      <div>
        <PageHeader
          eyebrow="Final verdict"
          title="Readiness report"
          description="Weighted readiness scorecard, gate verification, and revision exercises."
        />
        <EmptyLine
          title="Select an associate first"
          description="Choose an associate to compute their readiness verdict."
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

  const isReady = report?.status === 'Ready';

  const gates = report
    ? [
        {
          label: 'MCQ assessment submitted',
          passed: !report.missing_evidence.includes('assessment'),
          detail: report.assessment_id ? `Attempt #${report.assessment_id}` : 'Missing',
          action: report.missing_evidence.includes('assessment')
            ? { label: 'Start', route: 'assessment' }
            : null,
        },
        {
          label: 'Mock interview logged',
          passed: !report.missing_evidence.includes('mock_interview'),
          detail: report.mock_interview_id ? `Log #${report.mock_interview_id}` : 'Missing',
          action: report.missing_evidence.includes('mock_interview')
            ? { label: 'Log', route: 'interview' }
            : null,
        },
        {
          label: 'All required topics tested',
          passed: report.uncovered_topics.length === 0,
          detail:
            report.uncovered_topics.length === 0
              ? 'Complete coverage'
              : `Untested: ${report.uncovered_topics.join(', ')}`,
        },
        {
          label: 'No core topic below 50%',
          passed: report.core_topics_below_minimum.length === 0,
          detail:
            report.core_topics_below_minimum.length === 0
              ? 'All tested ≥ 50%'
              : report.core_topics_below_minimum.join(', '),
        },
        {
          label: `Final score ≥ ${report.pass_mark}%`,
          passed: report.below_pass_mark === false,
          detail:
            report.below_pass_mark === null
              ? 'Incomplete evidence'
              : formatScore(report.final_score),
        },
      ]
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Final verdict"
        title="Readiness report"
        description={`${selectedAssociate.name} · ${selectedAccount.account_name}`}
        actions={
          <Button variant="secondary" onClick={loadReport} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {loading && !report && (
        <div className="flex items-center gap-2 py-12 font-mono text-xs text-ink-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" />
          computing report…
        </div>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      {report && (
        <div className="space-y-10">
          {/* Executive Verdict Line + Score Ledger */}
          <section className="border-b border-line pb-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <StatusDot tone={isReady ? 'ready' : 'warn'}>
                  <span className="font-mono uppercase tracking-[0.08em]">
                    {isReady ? 'Account-ready' : 'Needs improvement'}
                  </span>
                </StatusDot>
                <p className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">
                  {report.status}
                </p>
                <p className="mt-1.5 text-[13px] text-ink-secondary">
                  {isReady
                    ? 'All readiness criteria are satisfied for deployment.'
                    : 'Resolve the failed gates or weak topics below to qualify.'}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-muted">
                  Weighted score
                </p>
                <p className="mt-1 font-mono text-4xl font-medium tabular-nums tracking-[-0.03em] text-ink">
                  {formatScore(report.final_score)}
                </p>
                <p className="mt-0.5 font-mono text-xs text-ink-muted">
                  pass mark {formatScore(report.pass_mark)}
                </p>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-6 border-t border-line pt-6 sm:grid-cols-3 sm:divide-x sm:divide-line">
              <div className="sm:pr-6">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
                  Assessment × 0.6
                </p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-ink">
                  {formatScore(report.assessment_score)}
                </p>
              </div>
              <div className="sm:px-6">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
                  Mock interview × 0.4
                </p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-ink">
                  {formatScore(report.trainer_score)}
                </p>
              </div>
              <div className="sm:pl-6">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
                  Weak topics
                </p>
                <p className="mt-1 font-mono text-xl font-medium tabular-nums text-ink">
                  {report.weak_topics.length}
                </p>
              </div>
            </div>
          </section>

          {/* Two-column Gates & Topics */}
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
            <section>
              <SectionHeading title="Readiness gates" meta="5 checks" />
              <div className="divide-y divide-line border-b border-line">
                {gates.map((gate) => (
                  <div
                    key={gate.label}
                    className="flex items-start justify-between gap-3 py-3 text-[13px]"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 font-mono text-xs ${
                          gate.passed ? 'text-[#15803d]' : 'text-[#dc2626]'
                        }`}
                      >
                        {gate.passed ? '✓' : '×'}
                      </span>
                      <div>
                        <p className="font-medium text-ink">{gate.label}</p>
                        <p className="text-[11.5px] text-ink-muted">{gate.detail}</p>
                      </div>
                    </div>
                    {gate.action && (
                      <button
                        type="button"
                        onClick={() => onNavigate(gate.action.route)}
                        className="shrink-0 text-xs font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                      >
                        {gate.action.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section>
              <SectionHeading title="Topic scores" meta="ticks at 50% and 60%" />
              {Object.keys(report.topic_scores || {}).length === 0 ? (
                <p className="text-[13px] text-ink-muted">
                  Submit an assessment to populate topic mastery scores.
                </p>
              ) : (
                <div className="divide-y divide-line border-b border-line">
                  {Object.entries(report.topic_scores).map(([skill, score]) => (
                    <TopicBarRow key={skill} label={skill} score={score} />
                  ))}
                </div>
              )}

              <div className="mt-6 grid gap-4 text-[12.5px] sm:grid-cols-2">
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
                    Matched ({report.matched_skills.length})
                  </p>
                  <p className="mt-1 text-ink">
                    {report.matched_skills.length ? report.matched_skills.join(', ') : 'None'}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-muted">
                    Weak ({report.weak_topics.length})
                  </p>
                  <p className="mt-1 text-ink">
                    {report.weak_topics.length ? report.weak_topics.join(', ') : 'None'}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Revision Tips */}
          <section>
            <SectionHeading
              title="Revision notes"
              meta={
                tipsData
                  ? `source: ${tipsData.source === 'groq' ? 'groq' : 'curated'}`
                  : 'on demand · up to 3 topics'
              }
              action={
                <Button variant="secondary" size="sm" onClick={handleGenerateTips} loading={tipsLoading}>
                  {tipsData ? 'Regenerate' : 'Generate tips'}
                </Button>
              }
            />

            {tipsError && (
              <Notice tone="error" className="mb-4">
                {tipsError}
              </Notice>
            )}

            {!tipsData && !tipsLoading && !tipsError && (
              <p className="text-[13px] text-ink-secondary">
                Request focused practice exercises for up to three weak topics. Only public technology labels are sent when Groq is enabled; curated guidance is used automatically as fallback.
              </p>
            )}

            {tipsData && tipsData.tips.length === 0 && (
              <p className="text-[13px] text-[#166534]">
                No weak topics with curated resources require revision notes right now.
              </p>
            )}

            {tipsData && tipsData.tips.length > 0 && (
              <div className="divide-y divide-line border-t border-b border-line">
                {tipsData.tips.map((tip) => (
                  <div
                    key={tip.skill}
                    className="grid gap-2 py-3.5 sm:grid-cols-[160px_1fr]"
                  >
                    <span className="text-[13px] font-medium text-ink">{tip.skill}</span>
                    <p className="text-[13px] leading-relaxed text-ink-secondary">
                      {tip.suggestion}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Study Material */}
          <section>
            <SectionHeading title="Recommended study material" />
            <ResourceList
              resources={report.recommended_resources}
              emptyText="No study material required."
            />
          </section>
        </div>
      )}
    </div>
  );
}
