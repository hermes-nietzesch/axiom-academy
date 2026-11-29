import { Fragment, Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  ExternalLink,
  Eye,
  Lightbulb,
  Maximize2,
  Target,
} from 'lucide-react';
import type { LessonPack } from '@curriculum/schemas/lesson.schema';
import { useProgress } from '@/features/progress/ProgressContext';
import { getEffectiveObjectiveStatus } from '@/features/review/scheduler';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import { PredictionChallenge } from '@/components/lesson/PredictionChallenge';
import { MisconceptionQuiz } from '@/components/lesson/MisconceptionQuiz';
import { EditableExperiment } from '@/components/lesson/EditableExperiment';
import { UnderstandingCheck } from '@/components/lesson/UnderstandingCheck';
import { PythonLabWorkspace } from '@/components/labs/PythonLabWorkspace';
import {
  resolveLessonBlocks,
  type BlockType,
  type GuidedScaffoldBlock,
  type InstructionalBlock,
  type LessonPackWithBlocks,
  type MechanismStepperBlock,
  type MissionHookBlock,
  type ObjectiveCardBlock,
  type QuickReferenceBlock,
  type TransferProblemBlock,
} from './registry';

const NameBindingStepper = lazy(() =>
  import('@/components/visuals/NameBindingStepper').then((m) => ({
    default: m.NameBindingStepper,
  })),
);
const TypeConversionPlayground = lazy(() =>
  import('@/components/visuals/TypeConversionPlayground').then((m) => ({
    default: m.TypeConversionPlayground,
  })),
);
const ProgramExecutionVisualizer = lazy(() =>
  import('@/components/visuals/ProgramExecutionVisualizer').then((m) => ({
    default: m.ProgramExecutionVisualizer,
  })),
);
const VariableMemoryVisualizer = lazy(() =>
  import('@/components/visuals/VariableMemoryVisualizer').then((m) => ({
    default: m.VariableMemoryVisualizer,
  })),
);
const ExecutionTraceStepper = lazy(() =>
  import('@/components/visuals/ExecutionTraceStepper').then((m) => ({
    default: m.ExecutionTraceStepper,
  })),
);

export interface BlockRendererProps {
  lesson: LessonPackWithBlocks;
  blockIds?: string[];
  narrativeBlockIds?: string[];
  excludeTypes?: BlockType[];
  onlyTypes?: BlockType[];
  showNarrativeBlocks?: boolean;
}

function MissionHookView({ block }: { block: MissionHookBlock }) {
  return (
    <section
      id={block.id}
      className="panel block-reading-measure"
      data-block-type={block.type}
      data-activity="understand"
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-2)',
        }}
      >
        <span className="activity-eyebrow">Understand</span>
        <span className="badge badge-accent">Mission Hook</span>
      </div>
      <h2 style={{ marginBottom: '0.35rem' }}>{block.title}</h2>
      <p className="prose" style={{ fontSize: '1rem', color: 'var(--text-primary)', marginBottom: 'var(--space-3)' }}>
        <InlineCodeText text={block.subtitle} />
      </p>

      <div className="prose" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {block.narrative.map((para, idx) => (
          <p key={idx} style={{ marginBottom: idx === block.narrative.length - 1 ? 0 : 'var(--space-2)' }}>
            <InlineCodeText text={para} />
          </p>
        ))}
      </div>

      {block.scenarioCode && (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <pre tabIndex={0} aria-label={`${block.title} Python scenario code`}>
            <code>{block.scenarioCode}</code>
          </pre>
          {block.expectedShockOutput && (
            <div className="panel-recessed" style={{ marginTop: 'var(--space-2)', padding: '0.55rem 0.8rem' }}>
              <span className="telemetry-label">Observed Output: </span>
              <code>{block.expectedShockOutput}</code>
            </div>
          )}
        </div>
      )}

      {block.tracebackPreview && (
        <div className="callout callout-caution" style={{ marginTop: 'var(--space-4)' }}>
          <div
            className="callout-title"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <AlertTriangle size={14} aria-hidden="true" />
            <span>Reading a Traceback</span>
          </div>
          <pre
            tabIndex={0}
            aria-label="Traceback code example"
            style={{ marginTop: '0.4rem', marginBottom: '0.5rem' }}
          >
            <code>{block.tracebackPreview.code}</code>
          </pre>
          <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--fail)', marginBottom: '0.35rem' }}>
            {block.tracebackPreview.errorLine}
          </div>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            <InlineCodeText text={block.tracebackPreview.explanation} />
          </p>
        </div>
      )}
    </section>
  );
}

function ObjectiveCardView({
  block,
  lesson,
}: {
  block: ObjectiveCardBlock;
  lesson: LessonPack;
}) {
  const { state } = useProgress();
  const targetObjectives =
    block.objectivesRef.length > 0
      ? lesson.objectives.filter((o) => block.objectivesRef.includes(o.id))
      : lesson.objectives;
  const displayList = targetObjectives.length > 0 ? targetObjectives : lesson.objectives;

  return (
    <section
      id={block.id}
      className="panel block-reading-measure"
      data-block-type={block.type}
      data-activity="understand"
      aria-label={block.title}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-3)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <span className="activity-eyebrow">Understand</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Target size={16} color="var(--accent-indigo)" aria-hidden="true" />
            <h2 style={{ margin: 0 }}>{block.title}</h2>
          </div>
        </div>
        <span className="badge">{displayList.length} Observable Objectives</span>
      </div>

      <ul
        style={{
          listStyle: 'none',
          padding: 0,
          margin: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
        }}
      >
        {displayList.map((obj) => {
          const status = getEffectiveObjectiveStatus(state.objectives[obj.id]);
          const badgeCls =
            status === 'demonstrated'
              ? 'badge-pass'
              : status === 'review_due'
                ? 'badge-amber'
                : status === 'learning'
                  ? 'badge-accent'
                  : '';
          return (
            <li
              key={obj.id}
              className="panel-recessed"
              style={{
                padding: '0.6rem 0.8rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 'var(--space-3)',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: '1 1 280px' }}>
                <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  {obj.id}
                </span>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                  <InlineCodeText text={obj.observableSkill} />
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
                <span className={`badge ${badgeCls}`}>{status.replace('_', ' ')}</span>
                {state.objectives[obj.id]?.historicalAttainment && (
                  <span className="badge badge-pass">historical attainment</span>
                )}
                {state.objectives[obj.id]?.legacyUnverified && (
                  <span className="badge badge-amber">legacy unverified</span>
                )}
                {state.objectives[obj.id]?.needsReview && (
                  <span className="badge badge-fail">revision recommended</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function VisualInstrumentFallback({ title }: { title: string }) {
  return (
    <div
      className="panel-recessed"
      role="status"
      aria-live="polite"
      style={{ padding: 'var(--space-4)', color: 'var(--text-muted)', fontSize: '0.88rem' }}
    >
      Loading interactive visual instrument: {title}...
    </div>
  );
}

function MechanismStepperView({ block }: { block: MechanismStepperBlock }) {
  return (
    <section id={block.id} data-block-type={block.type} aria-label={block.title}>
      <div className="block-reading-measure" style={{ marginBottom: 'var(--space-3)' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--space-2)',
            marginBottom: '0.2rem',
          }}
        >
          <span className="activity-eyebrow" style={{ color: 'var(--accent-indigo)' }}>
            Understand · Interactive Mechanism
          </span>
          <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
            {block.objectiveIds.join(' · ')}
          </span>
        </div>
        <h2 style={{ marginBottom: '0.25rem' }}>{block.title}</h2>
        <p className="prose" style={{ margin: 0, fontSize: '0.92rem' }}>
          <InlineCodeText text={block.instructions} />
        </p>
      </div>

      <Suspense fallback={<VisualInstrumentFallback title={block.title} />}>
        {block.component === 'name_binding_stepper' && (
          <NameBindingStepper defaultScenarioId={block.defaultScenarioId} />
        )}
        {block.component === 'type_conversion_playground' && (
          <TypeConversionPlayground defaultScenarioId={block.defaultScenarioId} />
        )}
        {block.component === 'program_execution_visualizer' && (
          <ProgramExecutionVisualizer defaultScenarioId={block.defaultScenarioId} />
        )}
        {block.component === 'variable_memory_visualizer' && (
          <VariableMemoryVisualizer defaultScenarioId={block.defaultScenarioId} />
        )}
        {block.component === 'execution_trace_stepper' && (
          <ExecutionTraceStepper defaultScenarioId={block.defaultScenarioId} />
        )}
      </Suspense>
    </section>
  );
}

function NarrativeBlockList({
  blocks,
  sectionId,
}: {
  blocks: LessonPack['narrativeBlocks'];
  sectionId?: string;
}) {
  if (blocks.length === 0) return null;

  return (
    <section
      id={sectionId}
      className="panel block-reading-measure"
      data-activity="understand"
      aria-label="Conceptual explanations"
    >
      <div style={{ marginBottom: 'var(--space-3)' }}>
        <span className="activity-eyebrow">Understand</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
        {blocks.map((nb) => (
          <div key={nb.id} id={nb.id} className="prose">
            <h2>{nb.heading}</h2>
            {nb.paragraphs.map((p, idx) => (
              <p key={idx}>
                <InlineCodeText text={p} />
              </p>
            ))}
            {nb.codeSnippet && (
              <figure style={{ margin: '0 0 var(--space-4)' }}>
                <figcaption
                  className="mono"
                  style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}
                >
                  {nb.codeSnippet.caption}
                </figcaption>
                <pre tabIndex={0} aria-label={nb.codeSnippet.caption || 'Code snippet'}>
                  <code>{nb.codeSnippet.code}</code>
                </pre>
              </figure>
            )}
            {nb.callout && (
              <div className={`callout ${nb.callout.tone === 'caution' ? 'callout-caution' : 'callout-note'}`}>
                <div className="callout-title">{nb.callout.title}</div>
                <p style={{ margin: 0, fontSize: '0.9rem' }}>
                  <InlineCodeText text={nb.callout.body} />
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function WorkedExampleView({
  id,
  example,
}: {
  id: string;
  example: LessonPack['workedExample'];
}) {
  return (
    <section
      id={id}
      className="panel block-reading-measure"
      data-block-type="worked_example"
      data-activity="understand"
      aria-label={example.title}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'var(--space-2)',
          marginBottom: '0.4rem',
        }}
      >
        <span className="activity-eyebrow">Understand</span>
        <span className="badge badge-indigo">Worked Example</span>
      </div>
      <h2>{example.title}</h2>
      <p className="prose">
        <InlineCodeText text={example.context} />
      </p>
      <pre
        tabIndex={0}
        aria-label={`${example.title} code`}
        style={{ marginBottom: 'var(--space-3)' }}
      >
        <code>{example.code}</code>
      </pre>
      <div className="panel-recessed" style={{ marginBottom: 'var(--space-4)' }}>
        <span className="telemetry-label">Verified Output: </span>
        <code>{example.expectedOutput}</code>
      </div>

      <h3>Line-by-Line Walkthrough</h3>
      <div
        className="data-table-wrap"
        tabIndex={0}
        role="region"
        aria-label={`${example.title} line-by-line walkthrough table`}
      >
        <table className="data-table">
          <thead>
            <tr>
              <th>Lines</th>
              <th>Code</th>
              <th>Mechanism</th>
            </tr>
          </thead>
          <tbody>
            {example.lineExplanations.map((le) => (
              <tr key={le.lines}>
                <td className="mono">{le.lines}</td>
                <td>
                  <code>{le.codeExcerpt}</code>
                </td>
                <td>
                  <InlineCodeText text={le.explanation} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GuidedScaffoldView({
  block,
  practice,
}: {
  block: GuidedScaffoldBlock;
  practice: LessonPack['guidedPractice'][number];
}) {
  const [revealedCheckpoints, setRevealedCheckpoints] = useState(0);
  const [blankInputs, setBlankInputs] = useState<Record<number, string>>({});
  const [showReference, setShowReference] = useState(false);

  const blankMatches = practice.incompleteCode.match(/___/g) ?? [];

  return (
    <section
      id={block.id}
      className="panel block-reading-measure"
      data-block-type={block.type}
      data-activity="practice"
      aria-label={practice.title}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
          marginBottom: '0.4rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <span className="activity-eyebrow">Practice</span>
          <span className="badge badge-amber">Guided Scaffold (Faded Practice)</span>
        </div>
        <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          {practice.objectiveIds.join(' · ')}
        </span>
      </div>

      <h3>{practice.title}</h3>
      <p className="prose" style={{ fontSize: '0.9rem' }}>
        <InlineCodeText text={practice.instructions} />
      </p>

      <pre
        tabIndex={0}
        aria-label={`${practice.title} starter code`}
        style={{ marginBottom: 'var(--space-4)' }}
      >
        <code>{practice.incompleteCode}</code>
      </pre>

      {blankMatches.length > 0 && (
        <div
          className="panel-recessed"
          style={{ marginBottom: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
        >
          <div className="telemetry-label">Fill-In Drafts (Optional before comparing)</div>
          <div className="grid-2">
            {blankMatches.map((_, idx) => (
              <div key={idx}>
                <label
                  htmlFor={`${block.id}-blank-${idx}`}
                  className="mono"
                  style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}
                >
                  Blank #{idx + 1} (___)
                </label>
                <input
                  id={`${block.id}-blank-${idx}`}
                  type="text"
                  className="text-input mono"
                  style={{ fontSize: '0.84rem' }}
                  placeholder="Type your Python expression..."
                  value={blankInputs[idx] ?? ''}
                  onChange={(e) =>
                    setBlankInputs((prev) => ({ ...prev, [idx]: e.target.value }))
                  }
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Progressively faded checkpoints */}
      <div style={{ marginBottom: 'var(--space-3)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 'var(--space-2)',
            marginBottom: 'var(--space-2)',
          }}
        >
          <span className="telemetry-label">
            Checkpoints ({revealedCheckpoints}/{practice.checkpoints.length} revealed)
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={revealedCheckpoints >= practice.checkpoints.length}
            onClick={() =>
              setRevealedCheckpoints((c) => Math.min(practice.checkpoints.length, c + 1))
            }
          >
            <Lightbulb size={13} aria-hidden="true" />
            <span>
              {revealedCheckpoints >= practice.checkpoints.length
                ? 'All Checkpoints Shown'
                : 'Reveal Next Checkpoint'}
            </span>
          </button>
        </div>

        {revealedCheckpoints > 0 && (
          <ol
            style={{
              margin: 0,
              paddingLeft: '1.25rem',
              fontSize: '0.88rem',
              color: 'var(--text-secondary)',
            }}
          >
            {practice.checkpoints.slice(0, revealedCheckpoints).map((cp, idx) => (
              <li key={idx} style={{ marginBottom: '0.3rem' }}>
                <InlineCodeText text={cp} />
              </li>
            ))}
          </ol>
        )}
      </div>

      <button
        type="button"
        className="btn btn-sm btn-primary"
        onClick={() => setShowReference((s) => !s)}
      >
        <Eye size={14} aria-hidden="true" />
        <span>
          {showReference ? 'Hide Reference Completion' : 'Compare With Reference Completion'}
        </span>
      </button>

      {showReference && (
        <div className="panel-recessed" style={{ marginTop: 'var(--space-3)' }} aria-live="polite">
          <pre
            tabIndex={0}
            aria-label={`${practice.title} reference completion`}
            style={{ marginBottom: 'var(--space-2)' }}
          >
            <code>{practice.completedReference}</code>
          </pre>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            <InlineCodeText text={practice.explanation} />
          </p>
        </div>
      )}
    </section>
  );
}

function TransferProblemView({
  block,
  lesson,
  alreadyRenderedLabBlockId,
}: {
  block: TransferProblemBlock;
  lesson: LessonPack;
  alreadyRenderedLabBlockId?: string;
}) {
  const transfer = lesson.transferChallenge;
  const linkedLab = lesson.independentExercise.find((l) => l.id === transfer.linkedLabId);

  return (
    <section
      id={block.id}
      className="panel block-reading-measure"
      data-block-type={block.type}
      data-activity="demonstrate"
      aria-label={transfer.title}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
          marginBottom: '0.4rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <span className="activity-eyebrow">Demonstrate</span>
          <span className="badge badge-sage">
            <Compass size={12} aria-hidden="true" />
            Transfer Challenge
          </span>
        </div>
        {linkedLab && (
          <Link to={`/lab/${linkedLab.id}`} className="btn btn-sm">
            <Maximize2 size={13} aria-hidden="true" />
            <span>Open Linked Lab in Split Studio</span>
          </Link>
        )}
      </div>

      <h3>{transfer.title}</h3>
      <p className="prose" style={{ fontSize: '0.92rem' }}>
        <InlineCodeText text={transfer.scenario} />
      </p>
      <p className="prose" style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-primary)' }}>
        <InlineCodeText text={transfer.deliverablePrompt} />
      </p>

      <div className="panel-recessed" style={{ marginBottom: linkedLab && !alreadyRenderedLabBlockId ? 'var(--space-4)' : 0 }}>
        <div className="telemetry-label" style={{ marginBottom: '0.35rem' }}>
          Transfer Success Criteria
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
          {transfer.successCriteria.map((sc, i) => (
            <li key={i} style={{ marginBottom: '0.2rem' }}>
              <InlineCodeText text={sc} />
            </li>
          ))}
        </ul>
        {alreadyRenderedLabBlockId && (
          <div style={{ marginTop: 'var(--space-3)' }}>
            <a href={`#${alreadyRenderedLabBlockId}`} className="btn btn-sm btn-primary">
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>Jump to Transfer Lab Workspace</span>
            </a>
          </div>
        )}
      </div>

      {linkedLab && !alreadyRenderedLabBlockId && (
        <PythonLabWorkspace lab={linkedLab} />
      )}
    </section>
  );
}

function QuickReferenceView({
  block,
  lesson,
}: {
  block: QuickReferenceBlock;
  lesson: LessonPack;
}) {
  return (
    <section
      id={block.id}
      className="panel block-reading-measure"
      data-block-type={block.type}
      data-activity="remember"
      aria-label="Summary, quick reference, and sources"
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'var(--space-2)',
          marginBottom: '0.4rem',
        }}
      >
        <span className="activity-eyebrow">Remember</span>
        <span className="badge badge-amber">Quick Reference &amp; Transfer Summary</span>
      </div>
      <h2 id="reference-heading">{block.title || 'Key Takeaways'}</h2>

      <ul style={{ paddingLeft: '1.25rem', color: 'var(--text-secondary)' }}>
        {lesson.summary.keyTakeaways.map((tk, i) => (
          <li key={i} style={{ marginBottom: '0.35rem' }}>
            <InlineCodeText text={tk} />
          </li>
        ))}
      </ul>

      <div
        className="data-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Lesson quick reference table"
        style={{ marginTop: 'var(--space-4)', marginBottom: 'var(--space-5)' }}
      >
        <table className="data-table">
          <thead>
            <tr>
              <th>Syntax</th>
              <th>Meaning</th>
              <th>Example</th>
            </tr>
          </thead>
          <tbody>
            {lesson.summary.quickReference.map((qr) => (
              <tr key={qr.syntax}>
                <td>
                  <code>{qr.syntax}</code>
                </td>
                <td>
                  <InlineCodeText text={qr.meaning} />
                </td>
                <td>
                  <code>{qr.example}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Primary Documentation &amp; Sources</h3>
      <ul
        style={{
          listStyle: 'none',
          padding: 0,
          margin: '0 0 var(--space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.45rem',
          fontSize: '0.86rem',
        }}
      >
        {lesson.references.map((ref) => (
          <li key={ref.url} className="panel-recessed" style={{ padding: '0.55rem 0.75rem' }}>
            <a
              href={ref.url}
              target="_blank"
              rel="noreferrer"
              style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
            >
              <span>{ref.title}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              Accessed {ref.accessDate} · {ref.licenseNotes}
            </div>
          </li>
        ))}
      </ul>

      {block.nextLessonPreview && (
        <div className="callout callout-note" style={{ marginBottom: 'var(--space-4)' }}>
          <div className="callout-title">
            Next Up: {block.nextLessonPreview.lessonId} — {block.nextLessonPreview.title}
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            <InlineCodeText text={block.nextLessonPreview.teaser} />
          </p>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
        <Link to="/review" className="btn btn-primary">
          <span>Check Review Schedule</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
        <Link to={`/exam/${lesson.moduleId}`} className="btn">
          <span>Try {lesson.moduleId} Exam Demo &amp; Export Brief</span>
        </Link>
      </div>
    </section>
  );
}

function getBlockNarrativeIds(block: InstructionalBlock): string[] {
  if (
    block.type === 'mission_hook' ||
    block.type === 'mechanism_stepper' ||
    block.type === 'editable_experiment'
  ) {
    return block.narrativeBlockIds ?? [];
  }
  return [];
}

export function BlockRenderer({
  lesson,
  blockIds,
  narrativeBlockIds,
  excludeTypes,
  onlyTypes,
  showNarrativeBlocks,
}: BlockRendererProps) {
  const allBlocks = resolveLessonBlocks(lesson);

  const orderedBlocks = (() => {
    if (!blockIds) return allBlocks;
    const byId = new Map(allBlocks.map((b) => [b.id, b]));
    return blockIds
      .map((id) => byId.get(id))
      .filter((b): b is InstructionalBlock => b !== undefined);
  })();

  const filteredBlocks = orderedBlocks.filter((b) => {
    if (onlyTypes && !onlyTypes.includes(b.type)) return false;
    if (excludeTypes && excludeTypes.includes(b.type)) return false;
    return true;
  });

  // Collect all narrative block IDs explicitly claimed by blocks in the lesson
  const claimedNarrativeIds = new Set<string>();
  for (const b of allBlocks) {
    for (const nId of getBlockNarrativeIds(b)) {
      claimedNarrativeIds.add(nId);
    }
  }

  const narrativeById = new Map(lesson.narrativeBlocks.map((nb) => [nb.id, nb]));
  const renderedInlineIds = new Set<string>();
  for (const b of filteredBlocks) {
    for (const nId of getBlockNarrativeIds(b)) {
      renderedInlineIds.add(nId);
    }
  }

  const explicitPropNarratives = narrativeBlockIds
    ? narrativeBlockIds
        .filter((id) => !renderedInlineIds.has(id))
        .map((id) => narrativeById.get(id))
        .filter((nb): nb is LessonPack['narrativeBlocks'][number] => nb !== undefined)
    : [];

  const unclaimedNarratives = lesson.narrativeBlocks.filter(
    (nb) => !claimedNarrativeIds.has(nb.id) && !renderedInlineIds.has(nb.id),
  );

  // Backward-compatible default: render unclaimed narrativeBlocks when not scoped to blockIds
  const shouldShowLegacyNarrative =
    showNarrativeBlocks ?? (!onlyTypes && !blockIds && unclaimedNarratives.length > 0);

  // Map labId -> rendered independent_lab block ID to avoid duplicating workspace in transfer_problem
  const labBlockIdByLabId = new Map<string, string>();
  for (const b of filteredBlocks) {
    if (b.type === 'independent_lab') {
      labBlockIdByLabId.set(b.labId, b.id);
    }
  }

  // Insert legacy narrativeBlocks after prediction_commit (or before first mechanism_stepper)
  const narrativeAnchorIndex = (() => {
    const predIdx = filteredBlocks.findIndex((b) => b.type === 'prediction_commit');
    if (predIdx !== -1) return predIdx;
    const mechIdx = filteredBlocks.findIndex((b) => b.type === 'mechanism_stepper');
    if (mechIdx !== -1) return mechIdx - 1;
    return 0;
  })();

  const renderSingleBlock = (block: InstructionalBlock) => {
    const scopedIds = getBlockNarrativeIds(block);
    const scopedNarratives = scopedIds
      .map((id) => narrativeById.get(id))
      .filter((nb): nb is LessonPack['narrativeBlocks'][number] => nb !== undefined);

    const wrapWithScopedNarratives = (node: React.ReactNode, placeAfter: boolean) => {
      if (scopedNarratives.length === 0) return node;
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
          {!placeAfter && <NarrativeBlockList blocks={scopedNarratives} />}
          {node}
          {placeAfter && <NarrativeBlockList blocks={scopedNarratives} />}
        </div>
      );
    };

    switch (block.type) {
      case 'mission_hook':
        return wrapWithScopedNarratives(<MissionHookView block={block} />, true);

      case 'objective_card':
        return <ObjectiveCardView block={block} lesson={lesson} />;

      case 'prediction_commit':
        return (
          <div id={block.id} className="block-reading-measure" data-block-type={block.type}>
            <PredictionChallenge challenge={lesson.predictionChallenge} />
          </div>
        );

      case 'mechanism_stepper':
        return wrapWithScopedNarratives(<MechanismStepperView block={block} />, false);

      case 'editable_experiment':
        return wrapWithScopedNarratives(
          <div className="block-reading-measure">
            <EditableExperiment
              id={block.id}
              title={block.title}
              objectiveIds={block.objectiveIds}
              prompt={block.prompt}
              presets={block.presets}
              starterCode={block.starterCode}
            />
          </div>,
          false,
        );

      case 'worked_example':
        return <WorkedExampleView id={block.id} example={lesson.workedExample} />;

      case 'guided_scaffold': {
        const gp =
          lesson.guidedPractice.find((g) => g.id === block.practiceId) ?? lesson.guidedPractice[0];
        if (!gp) return null;
        return <GuidedScaffoldView block={block} practice={gp} />;
      }

      case 'independent_lab': {
        const lab = lesson.independentExercise.find((l) => l.id === block.labId);
        if (!lab) {
          return (
            <div id={block.id} className="panel-recessed block-reading-measure" data-block-type={block.type}>
              Lab <code>{block.labId}</code> is not present in this lesson pack.
            </div>
          );
        }
        return (
          <div id={block.id} className="block-reading-measure" data-block-type={block.type}>
            <PythonLabWorkspace lab={lab} />
          </div>
        );
      }

      case 'misconception_check': {
        const filteredChecks =
          block.checkIds.length > 0
            ? lesson.misconceptionChecks.filter((c) => block.checkIds.includes(c.id))
            : lesson.misconceptionChecks;
        const checksToRender =
          filteredChecks.length > 0 ? filteredChecks : lesson.misconceptionChecks;
        return (
          <div id={block.id} className="block-reading-measure" data-block-type={block.type}>
            <MisconceptionQuiz checks={checksToRender} />
          </div>
        );
      }

      case 'transfer_problem':
        return (
          <TransferProblemView
            block={block}
            lesson={lesson}
            alreadyRenderedLabBlockId={labBlockIdByLabId.get(lesson.transferChallenge.linkedLabId)}
          />
        );

      case 'retrieval_prompt':
        return (
          <div className="block-reading-measure">
            <UnderstandingCheck
              id={block.id}
              lessonId={lesson.lessonId}
              title={block.title}
              objectiveId={block.objectiveId}
              prompt={block.prompt}
              codeSnippet={block.codeSnippet}
              expectedConcepts={block.expectedConcepts}
              rubricHint={block.rubricHint}
              mechanismCheck={block.mechanismCheck}
            />
          </div>
        );

      case 'quick_reference':
        return <QuickReferenceView block={block} lesson={lesson} />;
    }
  };

  return (
    <div className="block-list-stack">
      {explicitPropNarratives.length > 0 && (
        <NarrativeBlockList blocks={explicitPropNarratives} />
      )}
      {shouldShowLegacyNarrative && narrativeAnchorIndex < 0 && (
        <NarrativeBlockList blocks={unclaimedNarratives} sectionId="concepts-heading" />
      )}
      {filteredBlocks.map((block, idx) => (
        <Fragment key={block.id}>
          {renderSingleBlock(block)}
          {shouldShowLegacyNarrative && idx === narrativeAnchorIndex && (
            <NarrativeBlockList blocks={unclaimedNarratives} sectionId="concepts-heading" />
          )}
        </Fragment>
      ))}
    </div>
  );
}
