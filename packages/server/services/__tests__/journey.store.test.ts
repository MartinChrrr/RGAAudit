import { beforeEach, describe, expect, it, vi } from 'vitest';
import { appendJourneyObservationEvidence, type JourneyDefinition, type JourneyEvidenceDecision, type JourneyRunState, type JourneyStepObservation } from '../../../core/journey/journey';

const fsMock = vi.hoisted(() => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  writeFile: vi.fn().mockResolvedValue(undefined),
  rename: vi.fn().mockResolvedValue(undefined),
  stat: vi.fn(),
  readFile: vi.fn(),
  readdir: vi.fn(),
}));

vi.mock('node:fs/promises', () => fsMock);

import {
  getMissingSensitiveStepIds,
  MAX_JOURNEY_SCREENSHOT_BYTES,
  migrateJourneyRunState,
  loadJourneyRunsForSession,
  readJourneyScreenshot,
  redactJourney,
  redactJourneyForEditor,
  saveJourney,
  saveJourneyEvidenceDecision,
} from '../journey.store';

const journey: JourneyDefinition = {
  id: 'journey-001',
  name: 'Secret',
  startUrl: 'https://example.com',
  createdAt: new Date().toISOString(),
  steps: [{ id: 'step-1', action: 'fill', selector: '#password', value: 'secret-token', sensitive: true }],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('journey store', () => {
  it('relie les observations legacy sans déplacer les preuves ou décisions historiques', () => {
    const step: JourneyStepObservation = {
      stepId: 'legacy-step', action: 'press', url: 'https://example.com', observedAt: '2026-12-02T10:00:00Z', title: '', result: null,
      evidence: [0, 1].map((index) => ({ selector: '#button', html: '<button>Suite</button>', resultId: 'legacy-result', proofId: `legacy-proof-${index}`, criterionIds: ['8.7'], elementIndex: index })),
      keyboard: { key: 'Shift+Tab', componentSelector: '#button', before: null, after: null, entered: false, exited: false, focusVisible: false, blocked: true, criterionIds: ['12.9'], requiresHumanReview: true },
      context: { trigger: { stepId: 'legacy-step', action: 'press' }, urlBefore: 'https://example.com/?token=secret', urlAfter: 'https://example.com/?token=secret', titleBefore: '', titleAfter: '', changed: true, changeTypes: ['live-region'], disruptions: [], criterionIds: ['7.5'], requiresHumanReview: true },
    };
    const previous: JourneyEvidenceDecision = { stepId: 'legacy-step', evidenceIndex: 1, criterionId: '8.7', status: 'compliant', comment: 'Décision legacy', reviewedAt: null };
    const legacy = { runId: 'run-legacy-proof', journeyId: 'journey-1', status: 'completed', startedAt: step.observedAt, run: { steps: [step], decisions: [previous], decisionHistory: [previous] } };
    const migrated = migrateJourneyRunState(legacy, legacy.runId)!;
    const observation = migrated.run!.steps[0];
    expect(observation.evidence.slice(0, 2)).toEqual(step.evidence);
    expect(observation.evidence.slice(2)).toMatchObject([
      { source: 'context', selector: 'document', criterionIds: ['7.5'] },
      { source: 'keyboard', criterionIds: ['12.9', '12.8'] },
    ]);
    expect(JSON.stringify(observation.evidence)).not.toContain('secret');
    expect(migrated.run!.decisions).toEqual([previous]);
    expect(migrated.run!.decisionHistory).toEqual([previous]);
    expect(appendJourneyObservationEvidence(observation)).toEqual(observation);
    expect(migrateJourneyRunState(migrated, legacy.runId)).toEqual(migrated);
  });
  it('ne persiste pas les valeurs sensibles en clair', async () => {
    await saveJourney(journey);

    const persisted = JSON.parse(fsMock.writeFile.mock.calls[0][1] as string) as JourneyDefinition;
    expect(JSON.stringify(persisted)).not.toContain('secret-token');
    expect(persisted.steps[0]).not.toHaveProperty('value');
    expect(persisted.steps[0].secretRef).toBeTypeOf('string');
  });

  it('retire la valeur et la référence secrète des réponses publiques', () => {
    const publicJourney = redactJourney({
      ...journey,
      steps: [{ ...journey.steps[0], secretRef: 'secret-ref' }],
    });

    expect(JSON.stringify(publicJourney)).not.toContain('secret-token');
    expect(JSON.stringify(publicJourney)).not.toContain('secret-ref');
    expect(publicJourney.requiresSecretInput).toBe(false);
  });

  it('conserve les URL complètes uniquement pour la vue explicite de l’éditeur', () => {
    const configured = {
      ...journey,
      startUrl: 'https://example.com/start?token=private',
      steps: [{ ...journey.steps[0], url: 'https://example.com/next?state=private' }],
    };

    const editorJourney = redactJourneyForEditor(configured);
    const publicJourney = redactJourney(configured);

    expect(editorJourney.startUrl).toContain('?token=private');
    expect(editorJourney.steps[0]?.url).toContain('?state=private');
    expect(publicJourney.startUrl).toBe('https://example.com/start');
    expect(publicJourney.steps[0]?.url).toBe('https://example.com/next');
  });

  it('signale une réinjection requise quand une valeur sensible manque', () => {
    const missing = { ...journey, steps: [{ ...journey.steps[0], value: undefined }] };

    expect(getMissingSensitiveStepIds(missing)).toEqual(['step-1']);
    expect(redactJourney(missing).requiresSecretInput).toBe(true);
  });

  it('refuse une capture qui dépasse la limite de taille', async () => {
    fsMock.stat.mockResolvedValue({ size: MAX_JOURNEY_SCREENSHOT_BYTES + 1 });

    await expect(readJourneyScreenshot('run-001', 'capture.png')).rejects.toThrow('volumineuse');
    expect(fsMock.readFile).not.toHaveBeenCalled();
  });

  it('remplace une décision de preuve et conserve sa version précédente', async () => {
    const previous: JourneyEvidenceDecision = {
      stepId: 'step-1',
      evidenceIndex: 0,
      criterionId: '1.1',
      status: 'not_tested',
      comment: '',
      reviewedAt: null,
    };
    const next: JourneyEvidenceDecision = {
      ...previous,
      status: 'compliant',
      comment: 'Vérifié',
      reviewedAt: new Date().toISOString(),
    };
    const run: JourneyRunState = {
      schemaVersion: 1,
      runId: 'run-001',
      journeyId: 'journey-001',
      journeyDefinitionHash: 'hash-run-001',
      status: 'completed',
      startedAt: new Date().toISOString(),
      run: {
        runId: 'run-001',
        journeyId: 'journey-001',
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        steps: [],
        decisions: [previous],
      },
    };
    fsMock.readFile.mockResolvedValueOnce(JSON.stringify(run));

    const updated = await saveJourneyEvidenceDecision('run-001', next);

    expect(updated?.run?.decisions).toEqual([next]);
    expect(updated?.run?.decisionHistory).toEqual([previous]);
    const persisted = JSON.parse(fsMock.writeFile.mock.calls[0][1] as string) as JourneyRunState;
    expect(persisted.run?.decisionHistory).toEqual([previous]);
  });

  it('migre une exécution legacy et rejette une structure corrompue', () => {
    const legacy = migrateJourneyRunState({
      runId: 'run-legacy',
      journeyId: 'journey-001',
      status: 'completed',
      startedAt: new Date().toISOString(),
      run: { steps: [] },
    }, 'run-legacy');

    expect(legacy).toMatchObject({
      schemaVersion: 1,
      journeyDefinitionHash: 'legacy',
      runId: 'run-legacy',
    });
    expect(migrateJourneyRunState({ runId: 'run-legacy', status: 'completed' }, 'run-legacy')).toBeNull();
  });

  it('charge uniquement les exécutions rattachées à une session', async () => {
    fsMock.readdir.mockResolvedValue([
      { name: 'run-one.json', isFile: () => true },
      { name: 'run-two.json', isFile: () => true },
      { name: 'journey-001.json', isFile: () => true },
    ]);
    fsMock.readFile
      .mockResolvedValueOnce(JSON.stringify({
        runId: 'one', journeyId: 'journey-001', sessionId: 'session-1', status: 'completed', startedAt: '2026-10-20T00:00:02.000Z', run: { steps: [] },
      }))
      .mockResolvedValueOnce(JSON.stringify({
        runId: 'two', journeyId: 'journey-001', sessionId: 'session-2', status: 'completed', startedAt: '2026-10-20T00:00:01.000Z', run: { steps: [] },
      }));

    await expect(loadJourneyRunsForSession('session-1')).resolves.toEqual([
      expect.objectContaining({ runId: 'one', sessionId: 'session-1' }),
    ]);
  });
});
