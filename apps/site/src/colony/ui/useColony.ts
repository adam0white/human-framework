/**
 * Owns the simulation worker. Frames land in a ref for the canvas loops (no React churn per animation
 * frame) and in state for the React chrome (cards, goals, inspector), at most once per worker frame.
 * Everything the worker sends passes through `contract.ts` first, so the rest of the UI reads one shape.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bindCastWorker, fileSession, postCastMessage } from '../../shared/cast-runtime.ts';
import { gameLabs } from '../../shared/lab.tsx';
import type { PlaytestStatus } from '../../shared/PlaytestMenu.tsx';
import {
  downloadJson,
  fetchBuild,
  fetchPlaytestText,
  PLAYTEST_FILE_NAME,
  type PlaytestFile,
  replayParam,
} from '../../shared/playtest.ts';
import { startTickLoop } from '../../shared/tick-loop.ts';
import { trackWorkerRun } from '../../shared/worker-telemetry.ts';
import type { FileSessionRequest, WorkerToMain } from '../protocol.ts';
import { DEFAULT_SEED, SCENARIO_VERSION } from '../sim/game.ts';
import type { Prediction, WhyBreakdown } from '../sim/human-side.ts';
import type { PlaceId } from '../sim/map.ts';
import type { OrderInput } from '../sim/orders.ts';
import type { Village } from '../sim/village.ts';
import type { VillagerId } from '../sim/world-types.ts';
import type { EndSummary, Frame, OutMsg, PlaybackState, Speed } from './contract.ts';

export interface FrameStore {
  prev: Frame | null;
  curr: Frame | null;
  /** performance.now() when `curr` arrived. */
  at: number;
  /** Smoothed real ms between frames, for interpolation. */
  interval: number;
}

export interface Colony {
  store: React.RefObject<FrameStore>;
  frame: Frame | null;
  playback: PlaybackState;
  why: WhyBreakdown | null;
  prediction: { input: OrderInput; prediction: Prediction } | null;
  suggestionPrediction?: { input: OrderInput; prediction: Prediction } | null;
  scenePredictions?: Partial<Record<PlaceId, { input: OrderInput; prediction: Prediction }>>;
  /** End-of-day reports, by day (Day 2, then Day 3 after "Another day"). */
  summaries: Partial<Record<2 | 3, EndSummary>>;
  error: string | null;
  /** The last playtest export or load. */
  playtest: PlaytestStatus;
  actions: ColonyActions;
}

/** Stable action functions (same identities for the life of the hook). */
export interface ColonyActions {
  cancelFileLoad(): void;
  order(input: OrderInput, nudgeId?: string): void;
  cancel(orderId: string): void;
  dismissNudge(id: string): void;
  setSpeed(speed: Speed): void;
  setPace?(pace: Speed | 'auto'): void;
  setContext?(context: {
    buildingDetails?: boolean;
    person?: VillagerId | null;
    reading?: boolean;
    info?: boolean;
  }): void;
  getRun(): Promise<PlaytestFile>;
  /** Manual pause or resume (Space, the pause button, Play on the goal card). */
  setPaused(paused: boolean): void;
  /** UI clock hold; never changes playback state or the input log. */
  setMenuOpen(open: boolean): void;
  /** Pause for the inspector (the worker keeps any pause already in place). */
  pauseForInspector(): void;
  /** Resume after the inspector, only if its pause is still the current one. */
  resumeFromInspector(): void;
  setAutoPause(on: boolean): void;
  continueDay(): void;
  requestWhy(personId: VillagerId, decisionId?: string): void;
  clearWhy(): void;
  predict(input: OrderInput | null): void;
  predictPlaces?(inputs: OrderInput[]): void;
  predictSuggestion?(input: OrderInput | null): void;
  restart(village?: Village): void;
  /** Download this run as a playtest file. */
  exportPlaytest(): void;
  sendPlaytest(): void;
  /** Replay a playtest file's text in the worker; it replaces this run only if it is valid. */
  loadPlaytest(text: string, local?: boolean): void;
  clearPlaytest(): void;
  playtestError(message: string): void;
}

const AUTO_PAUSE_KEY = 'colony.autoPause';

function readAutoPause(): boolean {
  if (fileSession) return true;
  try {
    return localStorage.getItem(AUTO_PAUSE_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeAutoPause(on: boolean): void {
  if (fileSession) return;
  try {
    localStorage.setItem(AUTO_PAUSE_KEY, on ? '1' : '0');
  } catch {
    // Storage may be blocked; the toggle then resets to on next visit.
  }
}

const emptyStore = (): FrameStore => ({ prev: null, curr: null, at: 0, interval: 62 });

const START_PLAYBACK = (autoPause: boolean): PlaybackState => ({
  paused: true,
  pause: { kind: 'start', text: '', minute: 0 },
  speed: 1,
  autoPause,
  slowMo: false,
});

export function useColony(seed = DEFAULT_SEED): Colony {
  const menuOpen = useRef(false);
  const worker = useRef<Worker | null>(null);
  const store = useRef<FrameStore>(emptyStore());
  const [frame, setFrame] = useState<Frame | null>(null);
  const [autoPauseInit] = useState(readAutoPause);
  const [playback, setPlayback] = useState<PlaybackState>(() => START_PLAYBACK(autoPauseInit));
  const [why, setWhy] = useState<WhyBreakdown | null>(null);
  const [summaries, setSummaries] = useState<Colony['summaries']>({});
  const [error, setError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<Colony['prediction']>(null);
  const [scenePredictions, setScenePredictions] = useState<NonNullable<Colony['scenePredictions']>>({});
  const [suggestionPrediction, setSuggestionPrediction] = useState<Colony['suggestionPrediction']>(null);
  const suggestionRequest = useRef<{ id: number; input: OrderInput } | null>(null);
  const sceneRequests = useRef(new Map<number, { input: OrderInput; batch: number }>());
  const sceneBatch = useRef(0);
  const sceneRequestId = useRef(0);
  const [playtest, setPlaytest] = useState<PlaytestStatus>(null);
  const runWaiters = useRef(
    new Map<number, { resolve(file: PlaytestFile): void; reject(error: Error): void }>(),
  );
  const exportRequest = useRef(0);
  const sendToLab = useRef(false);
  const exportPending = useRef(false);
  /** The run number a playtest load will use; its replies count once the worker says it replayed. */
  const pendingLoad = useRef(0);
  const predictSeq = useRef(0);
  const predictInputs = useRef(new Map<number, OrderInput>());
  /** Run number: replies from an earlier run (queued before a restart) are dropped. */
  const gen = useRef(0);
  /** The why the page is waiting for; replies for another person or decision are dropped. */
  const whyWant = useRef<{ personId: VillagerId; decisionId?: string } | null>(null);
  const autoPause = useRef(autoPauseInit);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;

  const send = useCallback(
    (msg: OutMsg) =>
      worker.current &&
      postCastMessage(worker.current, 'well', {
        ...msg,
        castRunGeneration: 'gen' in msg ? msg.gen : gen.current,
      }),
    [],
  );

  const requestRun = useCallback(
    () =>
      new Promise<PlaytestFile>((resolve, reject) => {
        exportRequest.current += 1;
        runWaiters.current.set(exportRequest.current, { resolve, reject });
        send({
          type: 'exportPlaytest',
          requestId: exportRequest.current,
          ...(fileSession ? { full: true } : {}),
        });
      }),
    [send],
  );

  const init = useCallback(
    (w: Worker | null, village: Village = 'default', castPreview = false) => {
      if (fileSession) throw new Error('A file session cannot start a native village.');
      gen.current = Math.max(gen.current, pendingLoad.current) + 1;
      setPlayback(START_PLAYBACK(autoPause.current));
      const msg: OutMsg = {
        type: 'init',
        castPreview,
        village,
        seed,
        scenarioVersion: SCENARIO_VERSION,
        gen: gen.current,
        autoPause: autoPause.current,
      };
      if (w) postCastMessage(w, 'well', msg);
    },
    [seed],
  );

  useEffect(() => {
    const w = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    const stopCast = bindCastWorker(w, 'well', gameLabs.well, (failure) => {
      if (failure.gen === pendingLoad.current) setPlaytest({ error: failure.message });
    });
    w.addEventListener('message', (e: MessageEvent<WorkerToMain>) => {
      const msg = e.data;
      if (msg.gen === pendingLoad.current && msg.gen !== gen.current) {
        if (msg.type === 'replayed') {
          gen.current = msg.gen;
          setSummaries({});
          setWhy(null);
          setPrediction(null);
          setSuggestionPrediction(null);
          suggestionRequest.current = null;
          setError(null);
          whyWant.current = null;
          predictInputs.current.clear();
          store.current = emptyStore();
          setPlaytest({ result: msg.result });
        } else if (msg.type === 'playtestError') setPlaytest({ error: msg.message });
        return;
      }
      if (msg.gen !== gen.current) return;
      switch (msg.type) {
        case 'playtest': {
          if (msg.requestId !== undefined) {
            runWaiters.current.get(msg.requestId)?.resolve(msg.file);
            runWaiters.current.delete(msg.requestId);
          }
          return;
        }
        case 'playtestError':
          if (msg.requestId !== undefined) {
            runWaiters.current.get(msg.requestId)?.reject(new Error(msg.message));
            runWaiters.current.delete(msg.requestId);
            return;
          }
          exportPending.current = false;
          sendToLab.current = false;
          setPlaytest({ error: msg.message });
          return;
        case 'replayed':
          return;
        case 'frame': {
          const f = msg.frame;
          const s = store.current;
          const now = performance.now();
          if (s.curr && f.minute !== s.curr.minute) {
            const gap = now - s.at;
            s.interval = Math.max(24, Math.min(400, s.interval * 0.8 + gap * 0.2));
            s.prev = s.curr;
            s.at = now;
          } else if (!s.curr) {
            s.at = now;
          }
          s.curr = f;
          setFrame(f);
          // Playback changes only on a pause, speed or toggle: keep the old object so its readers see no change.
          const pb = msg.playback;
          if (JSON.stringify(pb) !== JSON.stringify(playbackRef.current)) setPlayback(pb);
          return;
        }
        case 'why': {
          const want = whyWant.current;
          if (!want || want.personId !== msg.personId || want.decisionId !== msg.decisionId) return;
          setWhy(msg.why);
          return;
        }
        case 'predicted': {
          const suggestion = suggestionRequest.current;
          if (suggestion?.id === msg.requestId) {
            setSuggestionPrediction({ input: suggestion.input, prediction: msg.prediction });
            return;
          }
          const scene = sceneRequests.current.get(msg.requestId);
          if (scene) {
            sceneRequests.current.delete(msg.requestId);
            if (scene.batch === sceneBatch.current)
              setScenePredictions((previous) => ({
                ...previous,
                [scene.input.placeId]: { input: scene.input, prediction: msg.prediction },
              }));
            return;
          }
          const input = predictInputs.current.get(msg.requestId);
          predictInputs.current.delete(msg.requestId);
          if (input && msg.requestId === predictSeq.current)
            setPrediction({ input, prediction: msg.prediction });
          return;
        }
        case 'ended': {
          const sum = msg.summary;
          setSummaries((cur) => ({ ...cur, [sum.day]: sum }));
          return;
        }
        case 'error':
          setError(msg.message);
          return;
      }
    });
    w.addEventListener('error', (e) =>
      setError(`The simulation failed to load: ${e.message || 'worker error'}`),
    );
    w.addEventListener('messageerror', () =>
      setError('The simulation sent a message the page could not read.'),
    );
    if (fileSession) w.postMessage({ type: 'fileSession' } satisfies FileSessionRequest);
    else init(w, 'default', true);
    const replayUrl = fileSession ? null : replayParam();
    if (replayUrl) {
      setPlaytest({ busy: 'load' });
      fetchPlaytestText(replayUrl)
        .then((text) => {
          pendingLoad.current = gen.current + 1;
          postCastMessage(w, 'well', {
            type: 'loadPlaytest',
            gen: pendingLoad.current,
            text,
          } satisfies OutMsg);
        })
        .catch((err: unknown) => setPlaytest({ error: err instanceof Error ? err.message : String(err) }));
    }

    const stopTelemetry = trackWorkerRun(w, gameLabs.well, () => gen.current);
    const stopTicks = startTickLoop((dtMs) => {
      if (!menuOpen.current) w.postMessage({ type: 'tick', dtMs } satisfies OutMsg);
    });
    return () => {
      stopTicks();
      stopTelemetry();
      stopCast();
      w.terminate();
      worker.current = null;
      store.current = emptyStore();
    };
  }, [init]);

  const actions = useMemo<ColonyActions>(
    () => ({
      cancelFileLoad: () => {
        if (!fileSession) throw new Error('File cancellation requires a file session.');
        setPlaytest(null);
        pendingLoad.current = Math.max(gen.current, pendingLoad.current) + 1;
        worker.current?.postMessage({ type: 'cancelFileLoad' } satisfies FileSessionRequest);
      },
      order: (input, nudgeId) => send(nudgeId ? { type: 'order', input, nudgeId } : { type: 'order', input }),
      cancel: (orderId) => send({ type: 'cancel', orderId }),
      dismissNudge: (id) => send({ type: 'dismissNudge', id }),
      setSpeed: (s) => send({ type: 'setSpeed', speed: s }),
      setPace: (pace) => send({ type: 'setPace', pace }),
      setContext: (context) => send({ type: 'setContext', context }),
      getRun: requestRun,
      setMenuOpen: (open) => {
        menuOpen.current = open;
        send({ type: 'setContext', context: { menu: open } });
      },
      setPaused: (p) => {
        send(p ? { type: 'pause', cause: 'manual' } : { type: 'resume' });
      },
      // The worker keeps an existing pause when the inspector opens, so closing it cannot resume a manual pause.
      pauseForInspector: () => send({ type: 'pause', cause: 'inspector' }),
      resumeFromInspector: () => {
        const pb = playbackRef.current;
        if (pb.paused && pb.pause?.kind === 'inspector') send({ type: 'resume' });
      },
      setAutoPause: (on) => {
        autoPause.current = on;
        writeAutoPause(on);
        setPlayback((pb) => ({ ...pb, autoPause: on }));
        send({ type: 'setAutoPause', on });
      },
      continueDay: () => send({ type: 'continue' }),
      requestWhy: (personId, decisionId) => {
        const cur = whyWant.current;
        if (cur?.personId !== personId || cur.decisionId !== decisionId) setWhy(null);
        whyWant.current = decisionId ? { personId, decisionId } : { personId };
        send(decisionId ? { type: 'why', personId, decisionId } : { type: 'why', personId });
      },
      clearWhy: () => {
        whyWant.current = null;
        setWhy(null);
      },
      predict: (input) => {
        predictSeq.current += 1;
        if (!input) {
          setPrediction(null);
          return;
        }
        predictInputs.current.set(predictSeq.current, input);
        send({ type: 'predict', requestId: predictSeq.current, input });
      },
      predictSuggestion: (input) => {
        if (!input) {
          suggestionRequest.current = null;
          setSuggestionPrediction(null);
          return;
        }
        if (JSON.stringify(suggestionRequest.current?.input) !== JSON.stringify(input))
          setSuggestionPrediction(null);
        // Share the negative id allocator with scene forecasts, keeping both separate from the composer.
        sceneRequestId.current -= 1;
        suggestionRequest.current = { id: sceneRequestId.current, input };
        send({ type: 'predict', requestId: sceneRequestId.current, input });
      },
      predictPlaces: (inputs) => {
        sceneBatch.current += 1;
        sceneRequests.current.clear();
        for (const input of inputs) {
          sceneRequestId.current -= 1;
          sceneRequests.current.set(sceneRequestId.current, { input, batch: sceneBatch.current });
          send({ type: 'predict', requestId: sceneRequestId.current, input });
        }
        if (!inputs.length) setScenePredictions({});
      },
      restart: (village) => {
        for (const waiter of runWaiters.current.values()) waiter.reject(new Error('The run was replaced.'));
        runWaiters.current.clear();
        exportPending.current = false;
        sendToLab.current = false;
        setSummaries({});
        setWhy(null);
        setPrediction(null);
        setSuggestionPrediction(null);
        suggestionRequest.current = null;
        setError(null);
        whyWant.current = null;
        predictInputs.current.clear();
        store.current = emptyStore();
        init(worker.current, village);
      },
      sendPlaytest: () => {
        void requestRun()
          .then((file) =>
            (fileSession ? Promise.resolve(file.build) : fetchBuild()).then((build) => {
              gameLabs.well.openSendDialog({ getRun: () => ({ ...file, build }) });
            }),
          )
          .catch((err) => setPlaytest({ error: String(err) }));
      },
      exportPlaytest: () => {
        if (exportPending.current) return;
        exportPending.current = true;
        void requestRun()
          .then((file) =>
            (fileSession ? Promise.resolve(file.build) : fetchBuild()).then((build) => {
              downloadJson(PLAYTEST_FILE_NAME.colony, { ...file, build });
            }),
          )
          .catch((err) => setPlaytest({ error: `The download failed: ${String(err)}` }))
          .finally(() => {
            exportPending.current = false;
          });
      },
      loadPlaytest: (text, local = false) => {
        if (fileSession && local) throw new Error('A file session cannot restore local ownership.');
        for (const waiter of runWaiters.current.values()) waiter.reject(new Error('The run was replaced.'));
        runWaiters.current.clear();
        exportPending.current = false;
        sendToLab.current = false;
        setPlaytest({ busy: 'load' });
        pendingLoad.current = Math.max(gen.current, pendingLoad.current) + 1;
        send({ type: 'loadPlaytest', gen: pendingLoad.current, text, local });
      },
      clearPlaytest: () => setPlaytest(null),
      playtestError: (message) => setPlaytest({ error: message }),
    }),
    [send, init, requestRun],
  );

  return {
    store,
    frame,
    playback,
    why,
    prediction,
    scenePredictions,
    suggestionPrediction,
    summaries,
    error,
    playtest,
    actions,
  };
}
