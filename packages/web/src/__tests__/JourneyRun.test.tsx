import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import JourneyRun from '../pages/JourneyRun';

function renderJourney(runId = 'run-001') {
  return render(
    <MemoryRouter initialEntries={[`/journey-runs/${runId}`]}>
      <Routes>
        <Route path="/journey-runs/:runId" element={<JourneyRun />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('JourneyRun', () => {
  it('présente le contexte et la capture avec un équivalent textuel accessible', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        run: {
          runId: 'run-001',
          journeyId: 'journey-001',
          status: 'completed',
          startedAt: '2026-10-21T10:00:00.000Z',
          finishedAt: '2026-10-21T10:01:00.000Z',
          run: {
            steps: [{
              stepId: 'context-step',
              action: 'click',
              url: 'https://example.com/after',
              observedAt: '2026-10-21T10:00:30.000Z',
              title: 'Après',
              evidence: [],
              context: {
                trigger: { stepId: 'context-step', action: 'click', selector: '#open' },
                urlBefore: 'https://example.com',
                urlAfter: 'https://example.com/after',
                titleBefore: 'Avant',
                titleAfter: 'Après',
                changed: true,
                changeTypes: ['navigation', 'live-region'],
                disruptions: [{ kind: 'flash', selector: '#flash', detail: 'animation=flash' }],
                disclosures: [{ kind: 'aria-expanded', selector: '#open', detail: 'aria-expanded=true; contrôles : #panel=visible' }],
                interactions: [{
                  kind: 'complex-gesture',
                  selector: '#slider',
                  detail: 'Mouvement pointermove observé',
                  criterionIds: ['13.10'],
                  requiresHumanReview: true,
                }],
                scriptAlternatives: [{ selector: 'script#app', alternativeSelector: 'noscript', alternative: 'Version sans JavaScript', detail: 'alternative candidate observée' }],
                scriptControls: [{ selector: '#open', pointerEvents: ['pointerdown'], keyboardEvents: ['keydown'], detail: 'événements observés' }],
                criterionIds: ['7.4', '7.5', '13.7', '13.10'],
                requiresHumanReview: true,
              },
              screenshotUrl: '/api/journey-runs/run-001/screenshots/000-context-step.png',
            }],
            comparisons: [{
              before: { url: 'https://example.com', pageId: 'page-before1234', observedAt: '2026-10-21T10:00:00.000Z', stepId: 'before-step', available: true, selectors: [] },
              after: { url: 'https://example.com/after', pageId: 'page-after5678', observedAt: '2026-10-21T10:00:30.000Z', stepId: 'context-step', available: true, selectors: [] },
              changed: true,
              added: ['link:a#new'],
              removed: [],
            }],
          },
        },
      }),
    } as Response);

    renderJourney();

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Exécution du parcours' })).toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Terminée');
    expect(screen.getByText('Changement détecté — revue humaine requise.')).toBeInTheDocument();
    expect(screen.getByText('Navigation')).toBeInTheDocument();
    expect(screen.getByText('Région live')).toBeInTheDocument();
    expect(screen.getByText('Divulgations et changements d’état')).toBeInTheDocument();
    expect(screen.getByText(/#open: aria-expanded=true/)).toBeInTheDocument();
    expect(screen.getByText('Flash ou variation lumineuse candidate')).toBeInTheDocument();
    expect(screen.getByText('Geste complexe candidat')).toBeInTheDocument();
    expect(screen.getByText('Alternatives de scripts')).toBeInTheDocument();
    expect(screen.getByText('Contrôles des scripts')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Capture après l’étape context-step/i })).toBeInTheDocument();
    expect(screen.getByText(/description textuelle ci-dessus/i)).toBeInTheDocument();
    expect(screen.getByText(/Avant : Étape before-step.*Après : Étape context-step/)).toBeInTheDocument();
  });

  it('explique quand une capture est désactivée pour une étape sensible', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({
        run: {
          runId: 'run-001',
          journeyId: 'journey-001',
          status: 'completed',
          startedAt: '2026-10-21T10:00:00.000Z',
          run: {
            steps: [{
              stepId: 'secret-step',
              action: 'fill',
              url: 'https://example.com',
              observedAt: '2026-10-21T10:00:30.000Z',
              title: 'Connexion',
              evidence: [],
              screenshotSkippedReason: 'sensitive_step',
            }],
          },
        },
      }),
    } as Response);

    renderJourney();

    await waitFor(() => expect(screen.getByText(/Capture désactivée à partir d’une étape sensible/i)).toBeInTheDocument());
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('enregistre une décision humaine pour une preuve liée à un critère', async () => {
    const user = userEvent.setup();
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          run: {
            runId: 'run-001',
            journeyId: 'journey-001',
            status: 'completed',
            startedAt: '2026-10-21T10:00:00.000Z',
            finishedAt: '2026-10-21T10:01:00.000Z',
            run: {
              steps: [{
                stepId: 'step-1',
                action: 'click',
                url: 'https://example.com',
                observedAt: '2026-10-21T10:00:30.000Z',
                title: 'Accueil',
                evidence: [{ selector: 'document', context: 'Région dynamique modifiée', criterionIds: ['7.5'], source: 'context' }],
              }],
            },
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          run: {
            runId: 'run-001',
            journeyId: 'journey-001',
            status: 'completed',
            run: {
              steps: [{
                stepId: 'step-1',
                action: 'click',
                url: 'https://example.com',
                observedAt: '2026-10-21T10:00:30.000Z',
                title: 'Accueil',
                evidence: [{ selector: 'document', context: 'Région dynamique modifiée', criterionIds: ['7.5'], source: 'context' }],
              }],
              decisions: [{
                stepId: 'step-1', evidenceIndex: 0, criterionId: '7.5', status: 'compliant', comment: 'Vérifié', reviewedAt: '2026-10-21T10:02:00.000Z',
              }],
              decisionHistory: [{ stepId: 'step-1', evidenceIndex: 0, criterionId: '7.5', status: 'non_compliant', comment: 'Revue précédente', reviewedAt: '2026-10-21T10:01:00.000Z' }],
            },
          },
        }),
      } as Response);

    renderJourney();

    await waitFor(() => expect(screen.getByLabelText('Statut — étape step-1 — preuve 1 — critère 7.5')).toBeInTheDocument());
    expect(screen.getByText(/Observation de contexte de la page/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Statut — étape step-1 — preuve 1 — critère 7.5'), 'compliant');
    await user.type(screen.getByLabelText('Commentaire — étape step-1 — preuve 1 — critère 7.5'), 'Vérifié');
    await user.click(screen.getByRole('button', { name: 'Enregistrer la décision' }));

    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/journey-runs/run-001/decision', expect.objectContaining({
      method: 'PATCH',
      body: expect.stringContaining('"criterionId":"7.5"'),
    })));
    expect(await screen.findByText('Décision enregistrée.')).toBeInTheDocument();
    await user.click(screen.getByText('Historique des décisions remplacées'));
    expect(screen.getByText(/7.5 — Non conforme — 2026-10-21T10:01:00.000Z — Revue précédente/)).toBeInTheDocument();
  });
});
